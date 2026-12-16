"""Build the Windows MAX Studio portable from the verified website, using only its public asset list."""
import base64
import hashlib
import json
import re
import sys
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

root = Path(__file__).resolve().parents[1]
output = Path(sys.argv[1]).resolve()
if not output.is_dir():
    raise SystemExit("Provide an existing output directory.")
sha = lambda b: hashlib.sha256(b).hexdigest()
manifest = (root / 'map-stream-manifest.json').read_bytes()
version = (root / 'map-stream-version.js').read_text()
title = re.search(r'titleBuild="([a-f0-9]{12})"', version)[1]
if 'version="' + sha(manifest) + '"' not in version:
    raise ValueError('Build and check the website first.')
entries = {}
for path, info in json.loads(manifest)['files'].items():
    name = path.removeprefix('/')
    if not path.startswith('/') or '..' in Path(name).parts or '\\' in name or Path(name).is_absolute():
        raise ValueError(path)
    if name.startswith('local-world/') and not name.startswith('local-world/cards/'):
        raise ValueError(name)
    if name.startswith(('tests/', 'downloads/', '.')) or name in entries:
        raise ValueError(name)
    data = (root / name).read_bytes()
    if info['bytes'] != len(data) or info['integrity'] != 'sha256-' + base64.b64encode(hashlib.sha256(data).digest()).decode():
        raise ValueError(name)
    entries[name] = data
for name in ('index.html', 'plate/index.html'):
    if ('data-title-build="' + title + '"').encode() not in entries[name]:
        raise ValueError(name)
for name in ('map-stream-manifest.json', 'map-stream-version.js', 'map-stream-worker.js',
             'vendor/three-LICENSE.txt', 'vendor/qrcode-generator-LICENSE.txt'):
    entries[name] = (root / name).read_bytes()

# Retain the reviewed Windows Node lookup. Only the static MAX host runs here.
prior = root / 'downloads/MAX-Studio-81f422d73e2a-Windows-Portable.zip'
if sha(prior.read_bytes()) != '5f903736c8df11072b957337aa6603f53358b6c7141be793296d9338be37255a':
    raise ValueError('Unexpected launcher source')
with ZipFile(prior) as z:
    entries['Start MAX Studio.cmd'] = z.read('Start MAX Studio.cmd')
entries['max-studio-start.mjs'] = (root / 'tools/max-studio-start.mjs.in').read_bytes()
entries['README.txt'] = f"""MAX Studio {title} · Windows portable preview
Extract the whole archive into its own folder. Run Start MAX Studio.cmd.
Requires Node.js 24 and Google Chrome. Keep the console open while you play.
If Chrome does not open, use the local address printed by the launcher.
Use local World play, then Saved work > MAX Studio. Choose Flight, Game brief
or a movement script. In Game brief you can draft locally and review the edits
before playing. There is no built-in connection to a live model.
Back returns to the previous page. Backspace is the keyboard shortcut.
The browser stores local work separately from the public website.
Keep the same browser profile and address to reopen local saves.
Press Ctrl+C in the console to stop. The launcher only listens on this computer.
The optional downloads in the exhibit require a connection to backupstrats.com.
This portable preview is unsigned. It does not install any prerequisites.
""".replace('\n', '\r\n').encode()
entries['SHA256SUMS'] = ''.join(sha(data) + '  ./' + name + '\n' for name, data in sorted(entries.items())).encode()
name = 'MAX-Studio-20261216-Windows-Portable.zip'
if name.encode() not in entries['plate/max-installer-cabinet.js']:
    raise ValueError('Unexpected cabinet selection')
destination = output / name
with ZipFile(destination, 'x', compression=ZIP_DEFLATED) as archive:
    for path, data in sorted(entries.items()):
        info = ZipInfo(path, (2026, 12, 16, 0, 0, 0))
        info.create_system = 3
        info.external_attr = 0o100644 << 16
        archive.writestr(info, data, compress_type=ZIP_DEFLATED, compresslevel=9)
with ZipFile(destination) as archive:
    if archive.testzip() or any(archive.read(p) != b for p, b in entries.items()):
        raise ValueError('Archive verification failed')
receipt = dict(file=name, channel='preview', signed=False, titleBuild=title,
               manifestSha256=sha(manifest), bytes=destination.stat().st_size, sha256=sha(destination.read_bytes()))
with (output / 'MAX-Studio-20261216.json').open('x', encoding='utf8', newline='\n') as detail:
    detail.write(json.dumps(receipt, indent=2) + '\n')
print(title, len(entries), receipt['bytes'], receipt['sha256'])
