"""Purge des anciens essais du lab : ce qui part, ce qui reste, et les refus."""

import environments_test as fixtures
from environments_test import FTP
from environments import make_sandbox
from ftps import deploy, purge, remove_build
from datetime import datetime, timedelta, timezone
import unittest, json, ftplib


class PurgeFTP(FTP):
    def __init__(self):
        super().__init__()
        self.deleted = []
        self.links = set()

    def mlsd(self, path, facts=()):
        base = path.strip('/') + '/'
        names = {}
        for key in self.files:
            if key.startswith(base):
                head, _, rest = key[len(base) :].partition('/')
                names[head] = 'dir' if rest else 'file'
        if not names:
            raise ftplib.error_perm('550 No such directory')
        for name, kind in sorted(names.items()):
            yield name, {'type': 'OS.unix=symlink' if base + name in self.links else kind}

    def delete(self, path):
        self.deleted.append(path)
        del self.files[path.strip('/')]

    def rmd(self, path):
        if any(k.startswith(path.strip('/') + '/') for k in self.files):
            raise ftplib.error_perm('550 Directory not empty')

    def voidcmd(self, command):
        raise ftplib.error_perm('500 Unknown command')


class PurgeTests(unittest.TestCase):
    def setUp(self):
        fixtures.EnvironmentTests.setUp(self)
        self.ftp = PurgeFTP()
        self.ids = []
        for number in range(1, 7):
            (self.source / 'app.js').write_text(f'// essai {number}')
            archive, meta = make_sandbox(
                self.source,
                number,
                f'{number:x}' * 40,
                self.ledger,
                self.pending,
                self.root / f'out{number}',
            )
            deploy(self.ftp, archive, meta, 'sandbox')
            self.ids.append(meta['build_id'])
        self.later = datetime.now(timezone.utc) + timedelta(days=30)
        self.live = dict((k, v) for k, v in self.ftp.files.items() if not k.startswith('lab/'))
        self.lab = dict(
            (k, v)
            for k, v in self.ftp.files.items()
            if k.startswith('lab/')
            and not k.startswith('lab/builds/')
            and not k.startswith('lab/versions.')
        )

    def history(self):
        return {
            x['build_id']: x.get('status')
            for x in json.loads(self.ftp.files['lab/versions.json'])['builds']
        }

    def remaining(self, build_id):
        return [k for k in self.ftp.files if k.startswith('lab/builds/' + build_id + '/')]

    def test_dry_run_plans_the_oldest_trials_and_removes_nothing(self):
        before = dict(self.ftp.files)
        report = purge(self.ftp, keep=2, days=7, limit=3, now=self.later)
        self.assertEqual(report['planned'], self.ids[:3])
        self.assertEqual(report['removed'], [])
        self.assertEqual(self.ftp.files, before)

    def test_apply_removes_only_old_trial_folders(self):
        report = purge(self.ftp, apply=True, keep=2, days=7, limit=3, now=self.later)
        self.assertEqual(report['removed'], self.ids[:3])
        for build_id in self.ids[:3]:
            self.assertEqual(self.remaining(build_id), [])
            self.assertEqual(self.history()[build_id], 'purged')
        for build_id in self.ids[3:]:
            self.assertIn('lab/builds/' + build_id + '/application.zip', self.ftp.files)
            self.assertEqual(self.history()[build_id], 'ready')
        self.assertTrue(all(p.startswith('/lab/builds/b') for p in self.ftp.deleted))
        for name, data in {**self.live, **self.lab}.items():
            self.assertEqual(self.ftp.files[name], data)
        page = self.ftp.files['lab/versions.html'].decode()
        self.assertNotIn(self.ids[0], page)
        self.assertIn(self.ids[5], page)

    def test_recent_trials_are_kept_whatever_their_rank(self):
        report = purge(self.ftp, apply=True, keep=0, days=7, limit=10)
        self.assertEqual(report['planned'], [])

    def test_a_trial_without_a_known_date_is_kept(self):
        raw = json.loads(self.ftp.files['lab/versions.json'])
        for item in raw['builds']:
            item.pop('published_at', None)
        self.ftp.files['lab/versions.json'] = json.dumps(raw).encode()
        report = purge(self.ftp, apply=True, keep=0, days=7, limit=10, now=self.later)
        self.assertEqual(report['planned'], [])

    def test_current_lab_and_live_source_are_never_removed(self):
        self.ftp.files['promotion-receipt.json'] = json.dumps(
            {'promoted_from': self.ids[0]}
        ).encode()
        report = purge(self.ftp, apply=True, keep=0, days=7, limit=10, now=self.later)
        self.assertEqual(report['removed'], self.ids[1:5])
        self.assertTrue(self.remaining(self.ids[0]))
        self.assertTrue(self.remaining(self.ids[5]))

    def test_an_interrupted_purge_is_finished_on_the_next_run(self):
        original = self.ftp.delete
        calls = []

        def failing(path):
            calls.append(path)
            if len(calls) == 3:
                raise ConnectionError('coupure simulée')
            original(path)

        self.ftp.delete = failing
        with self.assertRaises(ConnectionError):
            purge(self.ftp, apply=True, keep=2, days=7, limit=1, now=self.later)
        self.assertEqual(self.history()[self.ids[0]], 'purging')
        self.assertNotIn(self.ids[0], self.ftp.files['lab/versions.html'].decode())
        self.ftp.delete = original
        report = purge(self.ftp, apply=True, keep=2, days=7, limit=1, now=self.later)
        self.assertEqual(report['removed'], [self.ids[0]])
        self.assertEqual(self.remaining(self.ids[0]), [])

    def test_unexpected_entries_stop_before_any_removal(self):
        self.ftp.links.add('lab/builds/' + self.ids[0] + '/index.html')
        with self.assertRaises(ValueError):
            remove_build(self.ftp, self.ids[0])
        self.assertEqual(self.ftp.deleted, [])
        for bad in ['../..', 'lab', '', 'b000001-zz', self.ids[0] + '/..']:
            with self.assertRaises(ValueError):
                remove_build(self.ftp, bad)
        self.assertEqual(self.ftp.deleted, [])

    def test_a_server_that_cannot_list_changes_nothing(self):
        def refused(path, facts=()):
            raise ftplib.error_perm('500 Unknown command')

        self.ftp.mlsd = refused
        before = dict(self.ftp.files)
        with self.assertRaises(ftplib.error_perm):
            purge(self.ftp, apply=True, keep=2, days=7, limit=3, now=self.later)
        self.assertEqual(self.ftp.files, before)

    def test_unreadable_history_stops_without_removal(self):
        self.ftp.files['lab/versions.json'] = b'{"schema":2}'
        with self.assertRaises(ValueError):
            purge(self.ftp, apply=True, keep=0, days=0, limit=10, now=self.later)
        self.assertEqual(self.ftp.deleted, [])


PurgeTests.build = fixtures.EnvironmentTests.build

if __name__ == '__main__':
    unittest.main()
