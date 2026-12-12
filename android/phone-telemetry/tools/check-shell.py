#!/usr/bin/env python3
"""Check the exact native payload boundary on the packaged Android applications."""
import argparse
from pathlib import Path
import re
from zipfile import ZipFile


def inspect(apk):
    with ZipFile(apk) as archive:
        names = archive.namelist()
        if len(set(names)) != len(names):
            raise ValueError(f"{apk}: duplicate package entries")
        # No website in assets, res/raw, arbitrary archive paths or native code.
        allowed = re.compile(r"AndroidManifest\.xml|resources\.arsc|classes\d*\.dex|"
                             r"res/(?:drawable/|mipmap-anydpi-v26/|xml/)?[\w-]+\.xml|"
                             r"META-INF/(?:com/android/build/gradle/app-metadata\.properties|"
                             r"version-control-info\.textproto|MANIFEST\.MF|[\w.-]+\.(?:SF|RSA|DSA|EC))")
        extras = [name for name in names if not allowed.fullmatch(name)]
        if extras:
            raise ValueError(f"{apk}: unexpected Android shell files: {extras[:10]}")
        dex = b"".join(archive.read(name) for name in names if name.endswith(".dex"))
        for token in (b"https://backupstrats.com", b"max.android.v1", b"/__android/atlas/"):
            if token not in dex:
                raise ValueError(f"{apk}: missing native endpoint {token!r}")
        # The legacy origin appears only as the base for an empty, network-
        # blocked data migration. No asset paths, loaders or packaged pages.
        for token in (b"assets/max/", b"max-current.apk", b"appassets.androidplatform.net/assets",
                      b"map-stream-manifest.json", b"EngineStore;", b"api.github.com/repos/"):
            if token in dex:
                raise ValueError(f"{apk}: bundled game loader found: {token!r}")
        print(f"{apk}: {len(names)} native entries, {apk.stat().st_size} bytes, no bundled website")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("apk", nargs="+", type=Path)
    for package in parser.parse_args().apk:
        inspect(package)
