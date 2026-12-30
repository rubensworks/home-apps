"""Fills in the service worker's file list and version so the whole site works offline.

Run by the Pages workflow on the folder it deploys: python3 tools/offline.py apps
"""
import hashlib
import json
import pathlib
import re
import sys

# Not needed offline: notes, and the big icons only Android uses when installing.
SKIP = re.compile(r'(\.md$|^icons/.*-(192|512)\.png$)')

root = pathlib.Path(sys.argv[1])
worker = root / 'sw.js'
files = sorted(
    path for path in root.rglob('*')
    if path.is_file() and path != worker and not SKIP.search(path.relative_to(root).as_posix())
)

digest = hashlib.sha256()
urls = []
for path in files:
    rel = path.relative_to(root).as_posix()
    digest.update(rel.encode() + b'\0' + path.read_bytes())
    if path.name != 'index.html':
        urls.append(rel)
        continue
    # Pages are linked as folders, so cache them under the folder URL.
    urls.append(rel.removesuffix('index.html') or './')
    html = path.read_text(encoding='utf-8')
    if 'rel="manifest"' not in html and 'http-equiv="refresh"' not in html:
        print(f'::warning file={path}::No web app manifest, so this page gets no proper home screen icon')

version = digest.hexdigest()[:12]
source = worker.read_text(encoding='utf-8')
filled, count = re.subn(r"^const VERSION = 'dev';\nconst FILES = \[\];$",
                        f"const VERSION = '{version}';\nconst FILES = {json.dumps(urls)};", source, flags=re.M)
if count != 1:
    sys.exit('sw.js: VERSION and FILES placeholders not found')
worker.write_text(filled, encoding='utf-8')
size = sum(path.stat().st_size for path in files)
print(f'Offline cache {version}: {len(urls)} files, {size / 1e6:.1f} MB')
