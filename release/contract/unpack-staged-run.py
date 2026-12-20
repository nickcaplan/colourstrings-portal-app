"""Unpack only the named artifacts and static tree, into an empty review directory."""
import hashlib
import json
import re
import shutil
import sys
import tarfile
import zipfile
from pathlib import Path


def require(ok, message):
    if not ok:
        raise ValueError(message)


def unpack(directory):
    for alias, name, cap in [
        ('checked-portal-release', 'portal-release.tar.gz', 20_000_000),
        ('staging-proof', 'staging-proof.json', 4096),
    ]:
        with zipfile.ZipFile(directory / f'{alias}.zip') as outer:
            members = outer.infolist()
            require(len(members) == 1 and members[0].filename == name
                    and 0 < members[0].file_size <= cap, 'Unexpected GitHub ZIP contents')
            with outer.open(members[0]) as body, (directory / name).open('xb') as target:
                shutil.copyfileobj(body, target)
    archive = directory / 'portal-release.tar.gz'
    proof = json.loads((directory / 'staging-proof.json').read_text())
    require(hashlib.sha256(archive.read_bytes()).hexdigest() == proof.get('archive'), 'Staging archive digest mismatch')
    seen = set()
    total = 0
    with tarfile.open(archive, 'r:gz') as tar:
        for member in tar:
            name = member.name
            parts = name.split('/')
            require(0 < len(name) <= 240 and all(re.fullmatch(r'[a-zA-Z0-9_][a-zA-Z0-9_.-]*', p) for p in parts)
                    and parts[0] == 'deploy' and name not in seen and len(seen) < 1000, 'Invalid/duplicate tar path')
            seen.add(name)
            known_file = (len(parts) == 2 and parts[1] in {'_headers', '_redirects', '404.html', 'demo-data.js', 'favicon.ico'}) or (
                len(parts) >= 3 and parts[1] == 'explore' and not parts[-1] in {'_headers', '_redirects', '_routes.json', 'portal-runtime.json', '_worker.js'}
                and re.search(r'\.(?:html|js|mjs|css|jpg|svg|json|png|pdf|ico|wasm|webmanifest|webp|woff2)$', parts[-1]))
            if len(parts) >= 3 and parts[1] == 'guide':
                known_file = bool(re.fullmatch(
                    r'(?:[a-z0-9-]+\.html|guide-coverage\.json|assets/[a-z0-9-]+\.(?:css|js|jpg|png)|assets/shots/(?:current/)?[a-z0-9-]+\.(?:webp|png))',
                    '/'.join(parts[2:])))
            known_dir = len(parts) == 1 or (parts[1] == 'explore' and all(not p.startswith('_') for p in parts[1:])) or name in {
                'deploy/guide', 'deploy/guide/assets', 'deploy/guide/assets/shots', 'deploy/guide/assets/shots/current'}
            target = directory / name
            if member.isdir() and known_dir:
                target.mkdir(parents=True, exist_ok=False)
                continue
            require(member.isfile() and known_file and 0 <= member.size <= 10_000_000, 'Unsupported artifact entry')
            total += member.size
            require(total <= 40_000_000, 'Oversized artifact')
            with tar.extractfile(member) as body, target.open('xb') as out:
                shutil.copyfileobj(body, out)
    require(all(f'deploy/{path}' in seen for path in ['404.html','_headers','_redirects','explore/index.html',
            'explore/admissions/index.html','explore/admissions/guide/index.html','guide/index.html','guide/guide-coverage.json']), 'Incomplete Portal payload')


if __name__ == '__main__':
    unpack(Path(sys.argv[1]))
