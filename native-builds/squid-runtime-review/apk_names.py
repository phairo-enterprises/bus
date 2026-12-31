#!/usr/bin/env python3
"""Review-only exact APK-library name adaptation; never executes ELF or creates APK."""
import argparse, hashlib, json, pathlib, re, struct, subprocess
# Names preserve byte length so no ELF section/program header or string offset
# is moved. AOSP release installer accepts lib*.so, not lib*.so.N.
NAMES={"libz.so.1":"libz_1.so","libzstd.so.1":"libzstd_1.so",
       "libnettle.so.8":"libnettle_8.so","libhogweed.so.6":"libhogweed_6.so"}
SYSTEM=frozenset(("libc.so","libm.so","libdl.so","liblog.so","libandroid.so","libz.so"))
def need(ok,msg):
    if not ok: raise ValueError(msg)
def name(s):
    if s in NAMES:return NAMES[s]
    need(re.fullmatch(r"lib[A-Za-z0-9_+.-]+\.so",s) is not None,"Unreviewed APK library name "+s)
    need(s not in NAMES.values(),"Input already uses reserved candidate name "+s)
    return s
def report(path,*args):
    return subprocess.check_output(["readelf","-W",*args,str(path)],text=True)
def get_sections(b):
    need(len(b)>=64 and b[:7]==b"\x7fELF\x02\x01\x01","Expected ELF64 little endian")
    vals=struct.unpack_from("<16sHHIQQQIHHHHHH",b)
    off,ents,n,st=vals[6],vals[11],vals[12],vals[13]
    need(ents==64 and n>0 and 0<st<n and off+n*ents<=len(b),"Unsupported section table")
    ss=[struct.unpack_from("<IIQQQQIIQQ",b,off+i*ents) for i in range(n)]
    def bytes_of(s):
        pos,size=s[4:6];need(pos+size<=len(b),"Section outside ELF")
        return b[pos:pos+size]
    strtab=bytes_of(ss[st])
    def string(tab,k):
        need(0<=k<len(tab),"String offset outside table")
        e=tab.find(b"\0",k);need(e>=k,"Unterminated string")
        return tab[k:e].decode("ascii")
    names={}
    for i,s in enumerate(ss):
        key=string(strtab,s[0])
        if key in (".dynamic",".dynstr",".gnu.version_r",".gnu.version_d"):
            need(key not in names,"Duplicate critical section");names[key]=i
    need(".dynamic" in names and ".dynstr" in names,"Missing dynamic metadata")
    return ss,names,bytes_of,string
def convert(raw,out):
    need(raw.is_file() and not raw.is_symlink() and not out.exists(),"Existing/symlink candidate")
    b=raw.read_bytes(); ss,n,bytes_of,string=get_sections(b)
    dyn=ss[n[".dynamic"]]; ds=ss[n[".dynstr"]]
    need(dyn[1]==6 and ds[1]==3 and dyn[6]==n[".dynstr"] and dyn[9]==16,"Unexpected dynamic links")
    db=bytes_of(dyn); table=bytes_of(ds); need(len(db)%16==0,"Unaligned dynamic table")
    slots={}; tags={}; dynnames=[]
    def slot(offset,which):
        s=string(table,offset);new=name(s)
        if which in ("SONAME","NEEDED"):dynnames.append((which,s,new))
        if new!=s:
            a=s.encode("ascii");z=new.encode("ascii")
            need(len(a)==len(z),"Name width changed")
            old=slots.get(offset);need(old is None or old==(a,z),"Conflicting string-slot map")
            slots[offset]=(a,z)
    for offset in range(0,len(db),16):
        tag,val=struct.unpack_from("<qQ",db,offset)
        if tag==0:break
        if tag in (5,10,0x6ffffffe,0x6fffffff,0x6ffffffc,0x6ffffffd):
            need(tag not in tags,"Duplicate metadata tag");tags[tag]=val
        if tag in (1,14):slot(val,"NEEDED" if tag==1 else "SONAME")
    else:raise ValueError("Missing dynamic terminator")
    need(tags.get(5)==ds[3] and tags.get(10)==ds[5],"Dynamic string table address/size differs")
    if ".gnu.version_r" in n:
        sec=ss[n[".gnu.version_r"]]; v=bytes_of(sec)
        need(sec[1]==0x6ffffffe and sec[6]==n[".dynstr"] and tags.get(0x6ffffffe)==sec[3] and tags.get(0x6fffffff)==sec[7],"Version-needs metadata differs")
        off=0; count=sec[7]
        need(count>0,"Empty version-needs section")
        for i in range(count):
            need(off+16<=len(v),"Truncated version-needs")
            ver,cnt,file,aux,nxt=struct.unpack_from("<HHIII",v,off)
            need(ver==1 and cnt>0 and aux>=16 and off+aux+16<=len(v),"Invalid version-needs")
            slot(file,"VERNEED")
            if i+1<count:
                need(nxt>=16 and off+nxt>off and off+nxt<len(v),"Bad next version-needs");off+=nxt
            else:need(nxt==0,"Unexpected trailing version-needs")
    else:need(0x6ffffffe not in tags and 0x6fffffff not in tags,"Version-needs tags lack section")
    sons=[s for t,s,z in dynnames if t=="SONAME"]
    need(sons==([] if raw.name=="libmaxsquid.so" else [raw.name]),"Unexpected raw SONAME")
    # GNU version-definition BASE record may share the SONAME dynstr slot.
    # Keep non-base symbol versions byte-identical; for the exact BASE record
    # update its SysV ELF hash when and only when its own SONAME is renamed.
    def elf_hash(v):
        h=0
        for c in v.encode("ascii"):
            h=(h<<4)+c;g=h&0xf0000000
            if g:h^=g>>24
            h&=~g
        return h
    base_patch=[]
    if ".gnu.version_d" in n:
        sec=ss[n[".gnu.version_d"]]; v=bytes_of(sec)
        need(sec[1]==0x6ffffffd and sec[6]==n[".dynstr"] and tags.get(0x6ffffffc)==sec[3] and tags.get(0x6ffffffd)==sec[7],"Version-definition metadata differs")
        off=0; count=sec[7];need(count>0,"Empty version definitions")
        for i in range(count):
            need(off+20<=len(v),"Truncated version-definition")
            ver,flags,ndx,cnt,oldhash,aux,nxt=struct.unpack_from("<HHHHIII",v,off)
            need(ver==1 and cnt>0 and aux>=20 and off+aux+8<=len(v),"Invalid version-definition")
            a=off+aux
            for k in range(cnt):
                need(a+8<=len(v),"Truncated version-definition aux")
                nm,an=struct.unpack_from("<II",v,a); oldname=string(table,nm)
                if nm in slots:
                    need(flags==1 and ndx==1 and cnt==1 and k==0 and sons==[oldname] and oldhash==elf_hash(oldname),"Name edit overlaps non-base or invalid symbol version")
                    base_patch.append((sec[4]+off+8,oldhash,elf_hash(NAMES[oldname])))
                if k+1<cnt: need(an>=8 and a+an<len(v),"Bad next version-definition aux");a+=an
                else:need(an==0,"Trailing version-definition aux")
            if i+1<count:need(nxt>=20 and off+nxt<len(v),"Bad next version-definition");off+=nxt
            else:need(nxt==0,"Trailing version-definition")
    else:need(0x6ffffffc not in tags and 0x6ffffffd not in tags,"Version definition tags lack section")
    patches=sorted(slots.items()); data=bytearray(b)
    for offset,old_hash,new_hash in base_patch:
        need(struct.unpack_from("<I",b,offset)[0]==old_hash,"Version hash mismatch")
        struct.pack_into("<I",data,offset,new_hash)
    for i,(k,(old,new)) in enumerate(patches):
        need(i==0 or patches[i-1][0]+len(patches[i-1][1][0])+1<=k,"Overlapping shared strings")
        absolute=ds[4]+k
        need(b[absolute:absolute+len(old)+1]==old+b"\0","Exact string mismatch")
        data[absolute:absolute+len(old)]=new
    # Prove independent readelf interpretations: exact program/section headers,
    # all dynamic metadata except the known SONAME/NEEDED strings, symbol names,
    # and version records except the explicit version-needs provider filenames.
    out.parent.mkdir(parents=True,exist_ok=True);out.write_bytes(data)
    try:
        for args in [("-h","-l","-S"),("--dyn-syms",)]:
            need(report(raw,*args)==report(out,*args),"Non-name metadata or dynamic symbols changed")
        expect=report(raw,"-d")
        expect=re.sub(r"(\((?:NEEDED|SONAME)\).*?\[)([^\]]+)(\])",lambda m:m[1]+NAMES.get(m[2],m[2])+m[3],expect)
        need(report(out,"-d")==expect,"Unexpected dynamic metadata change")
        expect=report(raw,"--version-info")
        expect=re.sub(r"(\bFile: )(\S+)",lambda m:m[1]+NAMES.get(m[2],m[2]),expect)
        if base_patch:
            expect=re.sub(r"(Flags: BASE\s+Index: 1\s+Cnt: 1\s+Name: )(\S+)",lambda m:m[1]+NAMES.get(m[2],m[2]),expect)
        need(report(out,"--version-info")==expect,"Unexpected version metadata change")
    except Exception:
        out.unlink();raise
    return dict(raw=raw.name,candidate=out.name,rawSha256=hashlib.sha256(b).hexdigest(),candidateSha256=hashlib.sha256(data).hexdigest(),
                bytes=len(b),changedOffsets=[ds[4]+k for k,_ in patches],baseVersionHashOffsets=[a for a,_,_ in base_patch],needed=[z for t,s,z in dynnames if t=="NEEDED"])
def verify_relocated(source,closure_path,relocation_path):
    # Strict mode accepts only the preceding collector's real, complete
    # closure and relocation receipts, not arbitrary ELF or debug artifacts.
    need(closure_path is not None and relocation_path is not None,"Complete collector receipts required")
    closure=json.loads(closure_path.read_text()); reloc=json.loads(relocation_path.read_text())
    need(closure.get("status")=="exact recursive DT_NEEDED structural closure; not Android runtime or dlopen proof","Unexpected closure state")
    need(reloc.get("status")=="structural dependency closure only; device load/cache/dlopen unverified","Unexpected relocation state")
    raws=closure["raw"]; receipts=reloc["files"]
    c={r["name"]:r for r in raws}; r={e["candidate"]["name"]:e for e in receipts}
    need(len(c)==len(raws)==len(r)==len(receipts),"Duplicate collector names")
    need(set(c)==set(r)=={p.name for p in source.iterdir()}==set(closure["edges"]),"Incomplete/mismatched collector inventory")
    machine={"aarch64":"AArch64","x86_64":"Advanced Micro Devices X86-64"}.get(closure["architecture"])
    need(machine is not None,"Unknown architecture")
    for file in source.iterdir():
        need(file.is_file() and not file.is_symlink(),"Invalid candidate object")
        x=r[file.name]; before=x["raw"]; after=x["candidate"]; raw=c[file.name]
        need(before["name"]==file.name and before["bytes"]==raw["bytes"] and before["sha256"]==raw["sha256"],"Raw receipt mismatch")
        need(after["bytes"]==file.stat().st_size and after["sha256"]==hashlib.sha256(file.read_bytes()).hexdigest(),"Candidate bytes mismatch")
        rep=report(file,"-h","-d")
        need(re.search(r"^\s*Machine:\s+"+re.escape(machine)+r"\s*$",rep,re.M),"Wrong architecture")
        dep=re.findall(r"\(NEEDED\).*?\[([^\]]+)\]",rep)
        need(dep==x["needed"]==closure["edges"][file.name],"Actual dependency list differs")
        paths=re.findall(r"\((?:RUNPATH|RPATH)\).*?\[([^\]]*)\]",rep)
        need(paths==x["relocatedRunpath"] and (not paths or (paths==["$ORIGIN"] and "(RUNPATH)" in rep and "(RPATH)" not in rep)),"Candidate not safely relocated")
def adapt(source,stage,allow_incomplete=False,closure_path=None,relocation_path=None):
    need(source.is_dir() and not stage.exists(),"Invalid source or existing stage")
    if not allow_incomplete:verify_relocated(source,closure_path,relocation_path)
    raws=sorted(source.iterdir()); need(raws and any(p.name=="libmaxsquid.so" for p in raws),"No real Squid executable")
    names={p.name:name(p.name) for p in raws}
    need(len(set(names.values()))==len(names) and not set(names.values())&SYSTEM,"APK name collision/system replacement")
    stage.mkdir();receipts=[]
    try:
        for raw in raws:receipts.append(convert(raw,stage/names[raw.name]))
        missing=sorted({v for r in receipts for v in r["needed"] if v not in names.values() and v not in SYSTEM})
        # The diagnostic flag does not create a package-ready output claim.
        need(not missing or allow_incomplete,"Incomplete actual library closure: "+", ".join(missing))
        result={"status":"incomplete diagnostic name adaptation" if missing else ("diagnostic name adaptation, not collector-verified" if allow_incomplete else "name adaptation only, not APK/runtime acceptance"),
                "missing":missing,"files":receipts}
        return result
    except Exception:
        for p in stage.iterdir():p.unlink()
        stage.rmdir();raise
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("source",type=pathlib.Path);p.add_argument("stage",type=pathlib.Path);p.add_argument("--diagnostic-incomplete",action="store_true");p.add_argument("--closure",type=pathlib.Path);p.add_argument("--relocation",type=pathlib.Path)
    a=p.parse_args();print(json.dumps(adapt(a.source,a.stage,a.diagnostic_incomplete,a.closure,a.relocation),indent=2))
