#!/usr/bin/env python3
"""Inspect actual source-built Squid package data; no executable or APK output."""
import argparse,hashlib,json,pathlib,shutil
def need(ok,error):
    if not ok:raise ValueError(error)
def checksum(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def inventory(root):
    prefix=root/"data/data/com.termux/files/usr"
    found={}
    def take(p,n):
        need(p.is_file() and not p.is_symlink() and p.resolve().is_relative_to(root.resolve()),"unsafe package data")
        need(n not in found and p.stat().st_size>0,"duplicate/empty package data")
        found[n]=(p,checksum(p),p.stat().st_size)
    for n in ("mime.conf","errorpage.css"):take(prefix/"etc/squid"/n,n)
    for dirname,source in (("errors",prefix/"share/squid/errors/templates"),("icons",prefix/"share/squid/icons")):
        need(source.is_dir() and not source.is_symlink(),"missing data dir")
        for p in sorted(source.rglob("*")):
            if p.is_dir():need(not p.is_symlink(),"unsafe data subdir");continue
            take(p,dirname+"/"+str(p.relative_to(source)))
    need("errors/ERR_ACCESS_DENIED" in found and "errors/ERR_CONNECT_FAIL" in found,"missing expected real templates")
    return found
def stage_data(arm,x86,out):
    a,b=inventory(arm),inventory(x86)
    need({n:(h,z) for n,(p,h,z) in a.items()}=={n:(h,z) for n,(p,h,z) in b.items()},"ABI data differs")
    need(not out.exists(),"existing snapshot");out.mkdir()
    for n,(p,h,z) in sorted(a.items()):
        q=out/"data"/n;q.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(p,q)
        need(checksum(q)==h and q.stat().st_size==z,"data snapshot changed")
    (out/"data.sha256").write_text("".join(f"{h} {z} {n}\n" for n,(p,h,z) in sorted(a.items())),encoding="ascii")
    return {"status":"actual non-executable Squid package data only","files":len(a),"bytes":sum(z for p,h,z in a.values()),"manifest_sha256":checksum(out/"data.sha256")}
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("arm",type=pathlib.Path);p.add_argument("x86",type=pathlib.Path);p.add_argument("out",type=pathlib.Path);a=p.parse_args();print(json.dumps(stage_data(a.arm,a.x86,a.out),indent=2))
