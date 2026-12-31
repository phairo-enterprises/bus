#!/usr/bin/env python3
"""Create test-only asset manifest only from strict candidate51 output; no APK."""
import argparse,hashlib,json,pathlib
def need(ok,error):
    if not ok:raise ValueError(error)
def manifest(directory,receipt,abi,out):
    r=json.loads(receipt.read_text())
    need(r.get("status")=="name adaptation only, not APK/runtime acceptance" and not r.get("missing"),"incomplete/diagnostic candidate cannot authorize test native manifest")
    files=r["files"];names={x["candidate"] for x in files}
    need(len(files)==len(names)==len(list(directory.iterdir())) and names=={p.name for p in directory.iterdir()},"candidate receipt inventory changed")
    need({"libmaxsquid.so","libandroid-support.so","libz_1.so","libzstd_1.so","libnettle_8.so","libhogweed_6.so"}<=names,"missing required actual native names")
    rows=[]
    for x in sorted(files,key=lambda x:x["candidate"]):
        p=directory/x["candidate"]
        need(p.is_file() and not p.is_symlink() and p.stat().st_size==x["bytes"] and hashlib.sha256(p.read_bytes()).hexdigest()==x["candidateSha256"],"actual adaptation bytes changed")
        rows.append(f'{x["candidateSha256"]} {x["bytes"]} {p.name}\n')
    need(abi in ("arm64-v8a","x86_64"),"unexpected ABI")
    with (out/f"native-{abi}.sha256").open("x",encoding="ascii") as f:f.writelines(rows)
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("directory",type=pathlib.Path);p.add_argument("receipt",type=pathlib.Path);p.add_argument("abi");p.add_argument("out",type=pathlib.Path);a=p.parse_args();manifest(a.directory,a.receipt,a.abi,a.out)
