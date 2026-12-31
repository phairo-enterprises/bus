#!/usr/bin/env python3
"""Reuse only the actual complete source-build artifacts from the pinned review."""
import argparse,hashlib,json,pathlib,subprocess,sys,zipfile,stat
from apk_names import adapt
from prepare_data import stage_data
from prepare_native_manifest import manifest
from stage_android_review import stage
def need(ok,error):
 if not ok:raise ValueError(error)
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def run_json(*args):return json.loads(subprocess.check_output(args,text=True))
def download(meta,work):
 repo=meta['repo'];run=meta['run']
 need(repo=='phairo-enterprises/bus' and run==52944241269 and meta['attempt']==1,'unexpected source review')
 actual=run_json('gh','api',f'repos/{repo}/actions/runs/{run}')
 need(actual['id']==run and actual['head_sha']==meta['head'] and actual['run_attempt']==1 and actual['status']=='completed' and actual['conclusion']=='success','source run is not exact successful review')
 for arch,names in meta['artifacts'].items():
  for kind,(id,size,h) in names.items():
   expected=f'squid-native-{"selected-packages" if kind=="packages" else kind}-{arch}-attempt-1'
   a=run_json('gh','api',f'repos/{repo}/actions/artifacts/{id}')
   need(a['id']==id and a['name']==expected and not a['expired'] and a['size_in_bytes']==size and a['digest']=='sha256:'+h and a['workflow_run']['id']==run,'artifact metadata differs')
   path=work/arch/(kind+'.zip');path.parent.mkdir(parents=True,exist_ok=True)
   with path.open('xb') as out:subprocess.run(['gh','api',f'repos/{repo}/actions/artifacts/{id}/zip'],stdout=out,check=True)
   need(path.stat().st_size==size and sha(path)==h,'actual artifact archive digest differs')
   dest=work/arch/kind;dest.mkdir()
   with zipfile.ZipFile(path) as z:
    items=z.infolist();need(len({x.filename for x in items})==len(items) and z.testzip() is None,'artifact archive rejected')
    for x in items:
      n=pathlib.PurePosixPath(x.filename)
      need(not n.is_absolute() and '..' not in n.parts and not stat.S_ISLNK(x.external_attr>>16),'unsafe artifact member')
    z.extractall(dest)
def verify_abi(collect,work,arch):
 d=work/arch
 c=json.loads((d/'receipts/runtime-closure.json').read_text());r=json.loads((d/'receipts/squid-relocation.json').read_text())
 need(c['architecture']==arch and len(c['raw'])==len(r['files'])==15,'unexpected ABI closure')
 inventory={x['name']:x for x in json.loads((d/'receipts/package-hashes.json').read_text())}
 need(len(inventory)==168,'unexpected build graph')
 selected={x['name']:x for x in c['selectedPackages']}
 need(set(selected)=={p.name for p in (d/'packages').iterdir()} and len(selected)==14,'provider set changed')
 for p in (d/'packages').iterdir():
  need(collect.digest(p)==inventory[p.name]==selected[p.name],'provider bytes differ')
  dest=d/'extract'/p.stem;dest.mkdir(parents=True);subprocess.run(['dpkg-deb','-x',str(p),str(dest)],check=True)
 metas={a['name']:a for a in c['raw']}
 for x in r['files']:
  raw=d/'runtime/runtime-raw'/x['raw']['name'];candidate=d/'runtime/runtime-relocated'/x['candidate']['name'];m=metas[raw.name]
  need(collect.digest(raw)==x['raw'] and collect.digest(candidate)==x['candidate'],'runtime bytes differ')
  package=d/'extract'/pathlib.Path(m['package']).stem;provider=package/m['source']
  need(provider.resolve().is_relative_to(package.resolve()) and sha(provider)==x['raw']['sha256'],'provider bytes differ')
  before,after=collect.elf_report(raw),collect.elf_report(candidate)
  need(collect.needed(before)==collect.needed(after)==x['needed']==c['edges'][raw.name],'dependency edges changed')
  if x['rawRunpath']!=x['relocatedRunpath']:collect.validate_relocation(raw,candidate,before,after,arch,raw.name=='libmaxsquid.so')
  else:
   need(raw.read_bytes()==candidate.read_bytes(),'unmodified ELF differs');collect.validate_elf(after,arch,raw.name=='libmaxsquid.so')
 result=adapt(d/'runtime/runtime-relocated',d/'apk-candidate',closure_path=d/'receipts/runtime-closure.json',relocation_path=d/'receipts/squid-relocation.json')
 (d/'apk-names-receipt.json').write_text(json.dumps(result,indent=2)+'\n')
def prepare(repo,base,work,local_artifacts=False):
 here=pathlib.Path(__file__).parent
 meta=json.loads((here/'prior-run.json').read_text());source=repo/'native-builds/squid-android'
 sys.path.insert(0,str(source));import collect
 need(not work.exists(),'review staging already exists');work.mkdir()
 if local_artifacts:raise ValueError('CI must fetch actual authenticated artifact receipts')
 download(meta,work)
 m=work/'strict-manifests';m.mkdir()
 for arch,abi in [('aarch64','arm64-v8a'),('x86_64','x86_64')]:
  verify_abi(collect,work,arch);d=work/arch
  manifest(d/'apk-candidate',d/'apk-names-receipt.json',abi,m)
 data=work/'current-data-both'
 stage_data(work/'aarch64/extract/squid_7.8_aarch64',work/'x86_64/extract/squid_7.8_x86_64',data)
 result=stage(base,work,data,m,here,work/'review-project');print(json.dumps(result))
if __name__=='__main__':
 p=argparse.ArgumentParser()
 for arg in ('repo','base','work'):p.add_argument(arg,type=pathlib.Path)
 a=p.parse_args();prepare(a.repo.resolve(),a.base.resolve(),a.work.resolve())
