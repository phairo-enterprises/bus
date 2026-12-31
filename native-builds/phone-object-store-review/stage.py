#!/usr/bin/env python3
"""Stage isolated debug source and companion assets from exact public checkout."""
import base64,hashlib,json,pathlib,shutil,sys
P=pathlib.Path
base,release,source,out=map(P,sys.argv[1:])
pin='16051ecf3787303fb2862e6118e2e05e6ab59158b2dd6c704288092079e5f5de'
def need(ok,msg):
    if not ok:raise ValueError(msg)
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
pins={'build.gradle':'c3c0cf04da0fc239f391c774554d97d890018ab6e37e87cc62f6070d0c8c9909','settings.gradle':'2760e42a23a027f3e85722309dcf82c73f26e3f36d531eb37225a29a7b686e77','app/build.gradle':'8f166da237a3833e4be706bcc6c8b3c7cf948e7d63abf4e3ecf96e6f580741cd','app/src/main/AndroidManifest.xml':'d4a4bbc66fc396bbc044fd80dece67fee13cb6a95303d028984934958d433aaf'}
for n,h in pins.items():need(sha(base/n)==h,'original source differs: '+n)
need(not out.exists(),'review stage exists')
need(sha(release/'map-stream-manifest.json')==pin,'public manifest differs')
# Recreate from exact public manifest, compare the independently executed
# TextMe adapter's canonical index SHA. Do not publish private manifest bytes.
files=json.loads((release/'map-stream-manifest.json').read_bytes())['files']
index=''.join(f"{path}\t{base64.b64decode(entry['integrity'][7:],validate=True).hex()}\t{entry['bytes']}\n" for path,entry in sorted(files.items())).encode()
need(len(files)==837 and hashlib.sha256(index).hexdigest()=='5672d433552b138b30c4429c9965306ad9086dbdff617e4245f8d470b3dea322','independent public index differs')
rows={}
for row in (source/'inventory.tsv').read_text().splitlines():
    h,n,relative=row.split('\t'); p=release/relative.lstrip('/')
    need(relative.startswith('/') and p.resolve().is_relative_to(release.resolve()) and p.is_file() and not p.is_symlink() and p.stat().st_size==int(n) and sha(p)==h,'public object differs: '+relative)
    need(h not in rows,'duplicate object hash');rows[h]=p
need(len(rows)==10 and sum(p.stat().st_size for p in rows.values())==73333,'inventory differs')
shutil.copytree(base,out,ignore=shutil.ignore_patterns('.gradle','build','*.apk'))
gradle=out/'app/build.gradle'; text=gradle.read_text()
old="testInstrumentationRunner 'com.backupstrats.telemetry.StorageUpgradeCheck'"
need(text.count(old)==1 and 'minSdk 29' in text and 'targetSdk 35' in text,'unexpected original build')
gradle.write_text(text.replace(old,"testInstrumentationRunner 'com.backupstrats.telemetry.ObjectStoreInstrumentation'")+"\nandroid { buildTypes { debug { versionNameSuffix '-object-store-review' } } }\n")
dest=out/'app/src/androidTest/java/com/backupstrats/telemetry'
for name in ('VersionedObjectStore.java','ObjectStoreInstrumentation.java'):
    need(not (dest/name).exists(),'test source collision');shutil.copyfile(source/name,dest/name)
assets=out/'app/src/androidTest/assets/max-object-review'; assets.mkdir(parents=True); (assets/'objects').mkdir()
shutil.copyfile(release/'map-stream-manifest.json',assets/'manifest.json')
(assets/'public-index.tsv').write_bytes(index);shutil.copyfile(source/'inventory.tsv',assets/'inventory.tsv')
for h,p in rows.items():shutil.copyfile(p,assets/'objects'/h)
need(sha(out/'app/src/main/AndroidManifest.xml')==pins['app/src/main/AndroidManifest.xml'],'original app manifest changed')
print('Exact original Android source; 837 public paths, 10 actual objects, 73333 bytes; test companion only.')
