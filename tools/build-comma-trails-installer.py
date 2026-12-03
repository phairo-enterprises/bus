#!/usr/bin/env python3
"""Reproduce the comma 4 trail installer in a separate output file."""
import argparse
import hashlib
from pathlib import Path
import runpy

ROOT = Path(__file__).resolve().parents[1]
TARGET_BRANCH = 'comma4-trails-v1'
EXPECTED_SHA256 = '43993714830e3e330ad7347f0e8aa7a51d9a48a8acfdd34172b096e9d4af9200'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path, help='new output file, or existing candidate with --check')
    parser.add_argument('--check', action='store_true', help='verify an existing installer without writing')
    options = parser.parse_args()
    # The existing installer recipe verifies c4's SHA, slot and terminating byte.
    derive = runpy.run_path(str(ROOT / 'INSTALLER-VARIANTS.py'))['derive']
    candidate = derive((ROOT / 'c4').read_bytes(), TARGET_BRANCH)
    if hashlib.sha256(candidate).hexdigest() != EXPECTED_SHA256:
        parser.exit(1, 'Unexpected derived installer digest.\n')
    if options.check:
        if options.output.read_bytes() != candidate:
            parser.exit(1, 'Candidate differs from the verified derivation.\n')
    else:
        with options.output.open('xb') as output:
            output.write(candidate)
    print(f'{EXPECTED_SHA256}  {options.output}')


if __name__ == '__main__':
    main()
