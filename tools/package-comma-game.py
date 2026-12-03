#!/usr/bin/env python3
"""Pack the exact public game release for the comma's direct Wi-Fi connection."""
import argparse
import base64
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]


def package(output):
    manifest = (ROOT / 'map-stream-manifest.json').read_bytes()
    version = (ROOT / 'map-stream-version.js').read_text()
    if f'export const version="{hashlib.sha256(manifest).hexdigest()}"' not in version:
        raise ValueError('Regenerate the map release before packing the comma game')
    assets = json.loads(manifest)['files']
    # The public shell, import graph, textures and streamed map chunks already
    # share one release manifest. Include its loader and bundled Three.js license.
    extra = {'/map-stream-manifest.json', '/map-stream-version.js', '/map-stream-worker.js', '/vendor/three-LICENSE.txt'}
    build = re.search(r'titleBuild="([0-9a-f]{12})"', version).group(1)
    with tempfile.NamedTemporaryFile(dir=output.parent, delete=False, suffix='.zip') as stream:
        temporary = Path(stream.name)
    try:
        with zipfile.ZipFile(temporary, 'w') as archive:
            for url in sorted(set(assets) | extra):
                name = PurePosixPath(url.removeprefix('/'))
                if name.is_absolute() or '..' in name.parts or str(name) != url[1:]:
                    raise ValueError('Invalid release asset path')
                data = (ROOT / name).read_bytes()
                if url in assets:
                    digest = base64.b64encode(hashlib.sha256(data).digest()).decode('ascii')
                    if assets[url]['integrity'] != 'sha256-' + digest or assets[url]['bytes'] != len(data):
                        raise ValueError(f'Release integrity mismatch for {url}')
                info = zipfile.ZipInfo(str(name))  # fixed date keeps repeat builds deterministic
                info.external_attr = 0o100644 << 16
                archive.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
        temporary.chmod(0o644)
        temporary.replace(output)
    finally:
        temporary.unlink(missing_ok=True)
    return build


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    target = parser.parse_args().output
    print('Packaged World’s Fastest build', package(target), 'in', target)
