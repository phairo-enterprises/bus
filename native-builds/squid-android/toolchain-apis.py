#!/usr/bin/env python3
"""Check the actual pinned non-fast dependency graph before mounting NDKs."""
import json
import os
import pathlib
import re
import subprocess
import sys

root = pathlib.Path(sys.argv[1]).resolve()
arch = sys.argv[2]
assert arch in {"aarch64", "x86_64"}
assert subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=root, text=True).strip() == "cf263f833188fc7421eded4149fee617c0aad55b"
channels = sorted(set(json.loads((root / "repo.json").read_text())) - {"pkg_format"})
assert '"${TERMUX_PKG_API_LEVEL:="24"}"' in (root / "scripts/build/termux_step_setup_variables.sh").read_text()
env = {**os.environ, "TERMUX_ARCH": arch, "TERMUX_PACKAGE_LIBRARY": "bionic"}
graph = subprocess.check_output([sys.executable, "scripts/buildorder.py", "packages/squid", *channels], cwd=root, env=env, text=True)
paths = [line.split(None, 1)[1] for line in graph.splitlines() if line.strip()]
paths.append("packages/squid")
assert len(paths) > 70, "unexpectedly incomplete dependency graph"
levels = {24}
print(f"{arch}: {len(paths)-1} dependency paths, inherited API 24")
for path in paths:
    directory = root / path
    assert directory.is_relative_to(root) and (directory / "build.sh").is_file()
    for source in [directory / "build.sh", *sorted(directory.glob("*.subpackage.sh"))]:
        for i, line in enumerate(source.read_text().splitlines(), 1):
            if line.lstrip().startswith("#"):
                continue
            m = re.search(r"(?:^|\s)TERMUX_PKG_API_LEVEL\s*=\s*([^\s;]+)", line)
            if m:
                raw = m.group(1).strip("\"'")
                if not raw.isdecimal():
                    raise ValueError(f"nonliteral API override at {source.relative_to(root)}:{i}")
                levels.add(int(raw))
                print(f"{source.relative_to(root)}:{i}: API {raw}")
assert levels == {24, 28, 29}, f"required APIs changed: {sorted(levels)}"
print("Verified toolchain mount set:", *sorted(levels))
