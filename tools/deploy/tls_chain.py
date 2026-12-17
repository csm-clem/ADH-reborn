"""Supply missing public intermediates; retain system roots and hostname checks.

The FTPS server does not send its intermediate certificate. We therefore add it ourselves:
the Let's Encrypt intermediates pinned below, plus the issuer named in the server
certificate (Authority Information Access), so a renewal under another intermediate does
not break publication. Every added certificate must chain to a system root; nothing is
trusted on its own, and hostname checking and CERT_REQUIRED stay enabled.
"""

import ftplib, ssl, subprocess, tempfile, urllib.request
from pathlib import Path
from urllib.parse import urlparse

SYSTEM_ROOTS = '/etc/ssl/certs/ca-certificates.crt'
URLS = (
    'https://letsencrypt.org/certs/gen-y/int-yr1.pem',
    'https://letsencrypt.org/certs/gen-y/root-yr-by-x1.pem',
)
# Only public CA distribution points are accepted for issuers named by the server.
ISSUER_HOSTS = ('letsencrypt.org', '.lencr.org')


def _allowed(url):
    host = urlparse(url).hostname or ''
    return any(host == h or (h.startswith('.') and host.endswith(h)) for h in ISSUER_HOSTS)


def _fetch(url):
    if not _allowed(url):
        raise RuntimeError(f'Origine de certificat inattendue : {url}')
    with urllib.request.urlopen(url, timeout=30) as response:
        if not _allowed(response.url):
            raise RuntimeError(f'Redirection de certificat inattendue : {response.url}')
        data = response.read(65537)
    if len(data) > 65536:
        raise RuntimeError('Certificat intermédiaire trop volumineux')
    if b'-----BEGIN CERTIFICATE-----' not in data:  # AIA issuers are usually served as DER
        data = ssl.DER_cert_to_PEM_cert(data).encode()
    if data.count(b'-----BEGIN CERTIFICATE-----') != 1:
        raise RuntimeError('Certificat intermédiaire invalide')
    return data


def _server_certificate(host, port):
    """Read the FTPS leaf certificate without logging in; it is only used to locate its issuer."""
    probe = ftplib.FTP_TLS(context=ssl._create_unverified_context(), timeout=30)
    try:
        probe.connect(host, port)
        probe.auth()
        return ssl.DER_cert_to_PEM_cert(probe.sock.getpeercert(binary_form=True)).encode()
    finally:
        probe.close()


def _issuer_urls(leaf_path):
    out = subprocess.run(
        ['openssl', 'x509', '-in', str(leaf_path), '-noout', '-ext', 'authorityInfoAccess'],
        capture_output=True,
        text=True,
    ).stdout
    return [
        line.split('URI:', 1)[1].strip()
        for line in out.splitlines()
        if 'CA Issuers' in line and 'URI:' in line
    ]


def _describe(leaf_path):
    return subprocess.run(
        ['openssl', 'x509', '-in', str(leaf_path), '-noout', '-subject', '-issuer', '-enddate'],
        capture_output=True,
        text=True,
    ).stdout.strip()


def verified_context(host=None, port=21):
    context = ssl.create_default_context()
    with tempfile.TemporaryDirectory() as temp:
        temp = Path(temp)
        sources = list(URLS)
        leaf = None
        if host:
            leaf = temp / 'server.pem'
            leaf.write_bytes(_server_certificate(host, port))
            print('Certificat du serveur FTPS :', _describe(leaf).replace('\n', ' · '))
            sources += [u for u in _issuer_urls(leaf) if u not in sources]
        paths = []
        for i, url in enumerate(sources):
            path = temp / f'intermediate-{i}.pem'
            path.write_bytes(_fetch(url))
            paths.append(path)
        chain = temp / 'chain.pem'
        chain.write_bytes(b'\n'.join(p.read_bytes() for p in paths))
        # No partial-chain flag: each addition must chain to an existing system root.
        for path in paths:
            subprocess.run(
                ['openssl', 'verify', '-CAfile', SYSTEM_ROOTS, '-untrusted', str(chain), str(path)],
                check=True,
                capture_output=True,
            )
        if leaf:
            check = subprocess.run(
                ['openssl', 'verify', '-CAfile', SYSTEM_ROOTS, '-untrusted', str(chain), str(leaf)],
                capture_output=True,
                text=True,
            )
            if check.returncode:
                raise RuntimeError(
                    'Chaîne TLS du serveur FTPS non vérifiable avec les racines système : '
                    + (check.stdout + check.stderr).strip()
                )
        context.load_verify_locations(cafile=str(chain))
    if not context.check_hostname or context.verify_mode != ssl.CERT_REQUIRED:
        raise RuntimeError('Vérification TLS désactivée')
    print(
        'Intermédiaires officiels vérifiés contre les racines système ; validation TLS stricte conservée.'
    )
    return context
