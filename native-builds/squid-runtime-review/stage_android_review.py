#!/usr/bin/env python3
"""Stage only a disposable debug review copy from exact recovered Android source.
No release build, no signing key or user device. Both actual ABI inputs required.
"""
import argparse, hashlib, json, pathlib, shutil, re
PIN={
 'build.gradle':'c3c0cf04da0fc239f391c774554d97d890018ab6e37e87cc62f6070d0c8c9909',
 'settings.gradle':'2760e42a23a027f3e85722309dcf82c73f26e3f36d531eb37225a29a7b686e77',
 'app/build.gradle':'8f166da237a3833e4be706bcc6c8b3c7cf948e7d63abf4e3ecf96e6f580741cd',
 'app/src/main/AndroidManifest.xml':'d4a4bbc66fc396bbc044fd80dece67fee13cb6a95303d028984934958d433aaf'}
ABIS={'arm64-v8a':'aarch64','x86_64':'x86_64'}
def need(ok,error):
 if not ok:raise ValueError(error)
def digest(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def entries(manifest):
 rows={}
 for line in manifest.read_text(encoding='ascii').splitlines():
  h,n,name=line.split(' ',2)
  need(re.fullmatch('[0-9a-f]{64}',h) is not None and n.isdecimal() and int(n)>0 and re.fullmatch(r'[A-Za-z0-9_+./-]+',name) is not None and not name.startswith('/') and '..' not in name and name not in rows,'invalid expected file')
  rows[name]=(h,int(n))
 need(bool(rows),'no manifest files')
 return rows
def verify(path,h,n):need(path.is_file() and not path.is_symlink() and path.stat().st_size==n and digest(path)==h,'actual bytes differ: '+path.name)
def stage(base,closure,assets,manifests,testsource,out):
 need(not out.exists(),'test stage already exists')
 for n,h in PIN.items():need(digest(base/n)==h,'original recovered source differs: '+n)
 allnative={}
 for abi,arch in ABIS.items():
  manifest=manifests/f'native-{abi}.sha256';source=closure/arch/'apk-candidate'
  need(manifest.is_file() and source.is_dir(),'both actual reviewed ABI inputs required: '+abi)
  rows=entries(manifest);need(set(rows)=={p.name for p in source.iterdir()},'native inventory differs')
  for name,(h,n) in rows.items():
   need(re.fullmatch(r'lib[A-Za-z0-9_+.-]+\.so',name) is not None,'unsupported installer name')
   verify(source/name,h,n)
  allnative[abi]=rows
 data=entries(assets/'data.sha256')
 for name,(h,n) in data.items():verify(assets/'data'/name,h,n)
 need(not (base/'app/src/debug/jniLibs').exists() and not (base/'app/src/main/jniLibs').exists(),'existing production native files must not be overwritten')
 shutil.copytree(base,out,ignore=shutil.ignore_patterns('.gradle','build','__pycache__','*.apk'))
 gradle=out/'app/build.gradle';s=gradle.read_text()
 old="testInstrumentationRunner 'com.backupstrats.telemetry.StorageUpgradeCheck'"
 need(s.count(old)==1 and "versionName '0.7.1'" in s and 'targetSdk 35' in s and 'minSdk 29' in s,'unexpected original instrumentation or SDK')
 s=s.replace(old,"testInstrumentationRunner 'com.backupstrats.telemetry.SquidCacheInstrumentation'")
 s+='''\n// Disposable debug review copy only. Never use to produce a release APK.
android {
    buildTypes {
        debug { versionNameSuffix '-squid-runtime-review' }
    }
    packaging {
        jniLibs {
            useLegacyPackaging = true
            keepDebugSymbols += ['**/*.so']
        }
    }
}
'''
 gradle.write_text(s)
 target=out/'app/src/androidTest/java/com/backupstrats/telemetry'
 for name in ('SquidCacheProof.java','SquidCacheInstrumentation.java'):
  need(not (target/name).exists(),'test source collision')
  shutil.copyfile(testsource/name,target/name)
 review=out/'app/src/androidTest/assets/max-squid-review'
 review.mkdir(parents=True)
 shutil.copytree(assets/'data',review/'data')
 shutil.copyfile(assets/'data.sha256',review/'data.sha256')
 for abi,arch in ABIS.items():
  dest=out/'app/src/debug/jniLibs'/abi
  dest.mkdir(parents=True)
  for name,(h,n) in allnative[abi].items():
   shutil.copyfile(closure/arch/'apk-candidate'/name,dest/name);verify(dest/name,h,n)
  shutil.copyfile(manifests/f'native-{abi}.sha256',review/f'native-{abi}.sha256')
 # Production manifest and all source inputs remain untouched except disposable
 # build.gradle; compare actual original manifest bytes after staging.
 need(digest(out/'app/src/main/AndroidManifest.xml')==PIN['app/src/main/AndroidManifest.xml'],'manifest changed')
 return {'status':'disposable debug review source only','nativeFiles':{k:len(v) for k,v in allnative.items()},'dataFiles':len(data)}
if __name__=='__main__':
 p=argparse.ArgumentParser()
 for arg in ('base','closure','assets','manifests','testsource','out'):p.add_argument(arg,type=pathlib.Path)
 a=p.parse_args();print(json.dumps(stage(a.base,a.closure,a.assets,a.manifests,a.testsource,a.out),indent=2))
