"""Two sandbox iterations update independently while keeping the candidate release unchanged."""

from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright
import sys, json, zipfile

ROOT = Path.cwd()
sys.path.insert(0, str(ROOT / 'tools'))
from environments import make_sandbox, files_from_zip, environment, load_pending

out = ROOT / 'work/sandbox'
out.mkdir(parents=True, exist_ok=True)
ledger = json.loads((ROOT / 'release-ledger.json').read_text())
pending = load_pending(ROOT)
folders = []
for number in [101, 102]:
    archive, meta = make_sandbox(
        ROOT / 'dist', number, 'a' * 40, ledger, pending, out / 'update-artifacts'
    )
    folder = out / ('iteration-' + str(number))
    folder.mkdir(exist_ok=True)
    files = files_from_zip(archive)
    # Legacy numbering must still upgrade into the release-based trial numbering.
    if number == 101:
        files = environment(
            files, 'sandbox', pending['target_release'], '0.0.101', meta['build_id'], ledger
        )
    for name, data in files.items():
        f = folder / name
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_bytes(data)
    folders.append(folder)
new_version = '.'.join(pending['target_release'].split('.')[:2]) + '.102'
root = folders[0]
requests = []


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(root), **kw)

    def log_message(self, *a):
        pass

    def do_GET(self):
        requests.append(self.path)
        super().do_GET()

    def end_headers(self):
        self.send_header('Cache-Control', 'public,max-age=86400')
        super().end_headers()


server = ThreadingHTTPServer(('127.0.0.1', 4183), Handler)
Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    c = b.new_context()
    q = c.new_page()
    errors = []
    q.on('pageerror', lambda e: errors.append(str(e)))
    q.goto('http://127.0.0.1:4183/')
    q.evaluate('navigator.serviceWorker.ready')
    q.wait_for_function('navigator.serviceWorker.controller!==null')
    q.evaluate(
        """async()=>{const {storageService}=await import('./services/storage-service.js'),{initialState}=await import('./state.js'),{makeProfile}=await import('./core.js'),{initialPilotStore}=await import('./pilot.js');const profile=makeProfile('guitar6');storageService.saveSettings({...initialState(),profile,sound:false,beginnerGuide:true});const s=initialPilotStore();s.profiles[profile.key]={profile,attempts:[],later:[],navigation:{branch:'targeted',route:'z1',chapter:null}};storageService.savePilot(s);localStorage.setItem('fretboard-trainer:settings','LIVE-SETTINGS');localStorage.setItem('fretboard-trainer:pilot:stable','LIVE-PROGRESS');}"""
    )
    q.reload()
    # Précache en deux temps : le jeu d'abord, puis les images lourdes en fond. Attendre le
    # jeu complet, pour vérifier ensuite que la mise à jour le reprend sans le retélécharger.
    heavy = sum(
        1
        for folder in ('achievement-art/raster', 'instruments')
        for f in (folders[0] / folder).iterdir()
        if f.is_file()
    )
    held = "async()=>{const r=await navigator.serviceWorker.ready,key=(await caches.keys()).find(k=>k.endsWith(':'+r.scope));return (await (await caches.open(key)).keys()).filter(x=>/\\/(achievement-art\\/raster|instruments)\\//.test(new URL(x.url).pathname)).length}"
    assert heavy > 50, heavy
    for _ in range(240):
        if q.evaluate(f'({held})()') == heavy:
            break
        q.wait_for_timeout(250)
    assert q.evaluate(f'({held})()') == heavy
    before = q.evaluate('localStorage.getItem("fretboard-trainer:sandbox:pilot:stable")')
    update_start = len(requests)
    root = folders[1]
    q.reload()
    q.wait_for_selector('.update-dialog[open]')
    q.locator('[data-update=later]').click()
    assert q.evaluate('import("./release.js").then(m=>m.UPDATE_VERSION)') == '0.0.101'
    q.close()
    q = c.new_page()
    q.goto('http://127.0.0.1:4183/')
    q.wait_for_selector('.update-dialog[open]')
    q.locator('[data-update=now]').click()
    q.wait_for_function(
        'version=>import("./release.js").then(m=>m.UPDATE_VERSION===version)', arg=new_version
    )
    assert q.evaluate('localStorage.getItem("fretboard-trainer:sandbox:pilot:stable")') == before
    assert q.evaluate('localStorage.getItem("fretboard-trainer:settings")') == 'LIVE-SETTINGS'
    assert q.evaluate('localStorage.getItem("fretboard-trainer:pilot:stable")') == 'LIVE-PROGRESS'
    assert q.evaluate('import("./release.js").then(m=>m.RELEASE)') == pending['target_release']
    assert not any('/latest.json' in path for path in requests)
    reused_fonts = not any(
        path.split('?')[0].endswith(('/fonts/jost.ttf',)) for path in requests[update_start:]
    )
    assert reused_fonts
    heavy_reused = q.evaluate(f'({held})()') == heavy and not any(
        '/achievement-art/raster/' in path or '/instruments/' in path
        for path in requests[update_start:]
    )
    assert heavy_reused
    assert not any('sw.js?' in path and 'repair=' in path for path in requests[update_start:])
    # Reproduce an already-installed worker containing an old release.js. Repair must
    # replace this stale offline copy without deleting any browser storage.
    q.evaluate(
        """async old=>{const r=await navigator.serviceWorker.ready;const key=(await caches.keys()).find(k=>k.endsWith(':'+r.scope));const cache=await caches.open(key);await cache.put(new URL('./release.js',location.href),new Response(old,{headers:{'Content-Type':'text/javascript'}}));}""",
        (folders[0] / 'release.js').read_text(),
    )
    q.goto('http://127.0.0.1:4183/repair.html')
    q.wait_for_url('http://127.0.0.1:4183/')
    q.wait_for_function(
        'version=>import("./release.js").then(m=>m.UPDATE_VERSION===version)', arg=new_version
    )
    assert q.evaluate('localStorage.getItem("fretboard-trainer:sandbox:pilot:stable")') == before
    assert not q.locator('.update-dialog[open]').count()
    assert not errors, errors
    (out / 'sandbox-update.json').write_text(
        json.dumps(
            {
                'from': '0.0.101',
                'to': new_version,
                'unchanged_fonts_reused_from_verified_cache': reused_fonts,
                'heavy_images_carried_over_without_download': heavy_reused,
                'no_duplicate_repair_install': True,
                'same_candidate_release': True,
                'refusal_and_next_launch': True,
                'sandbox_progress_preserved': True,
                'live_settings_and_progress_untouched': True,
                'no_parent_update_check': True,
                'long_lived_http_cache': True,
                'stale_active_worker_repaired': True,
                'errors': errors,
            },
            indent=2,
        )
    )
    b.close()
server.shutdown()
print('Sandbox iteration update passed without touching live data.')
