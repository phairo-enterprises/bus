#!/usr/bin/env python3
"""Verify actual disposable APK bytes, never install or distribute them."""
import argparse,hashlib,json,pathlib,subprocess,xml.etree.ElementTree as ET,zipfile
from stage_android_review import entries,need,ABIS
NS='{http://schemas.android.com/apk/res/android}'
def verify(apk,test,manifests,data,apkanalyzer):
 expected={}
 for abi in ABIS:
  expected.update({f'lib/{abi}/{n}':v for n,v in entries(manifests/f'native-{abi}.sha256').items()})
 with zipfile.ZipFile(apk) as z:
  names=z.namelist();need(len(set(names))==len(names) and z.testzip() is None,'invalid main APK archive')
  actual={n for n in names if n.startswith('lib/') and not n.endswith('/')}
  need(actual==set(expected),'APK native inventory differs')
  for name,(h,n) in expected.items():
   b=z.read(name);need(len(b)==n and hashlib.sha256(b).hexdigest()==h,'packaging changed exact ELF bytes: '+name)
   need(z.getinfo(name).compress_type==zipfile.ZIP_DEFLATED,'expected legacy compressed library extraction')
  need(not any(n.startswith('assets/max-squid-review/') for n in names),'test-only assets leaked to application')
 with zipfile.ZipFile(test) as z:
  names=z.namelist();need(len(set(names))==len(names) and z.testzip() is None,'invalid instrumentation APK archive')
  need(not any(n.startswith('lib/') and not n.endswith('/') for n in names),'native code unexpectedly duplicated in test APK')
  prefix='assets/max-squid-review/'
  actual={n for n in names if n.startswith(prefix) and not n.endswith('/')}
  test_expected={prefix+'data/'+n:v for n,v in entries(data/'data.sha256').items()}
  for file in [data/'data.sha256',*[manifests/f'native-{abi}.sha256' for abi in ABIS]]:
   b=file.read_bytes();test_expected[prefix+file.name]=(hashlib.sha256(b).hexdigest(),len(b))
  need(actual==set(test_expected),'test resource inventory differs')
  for name,(h,n) in test_expected.items():
   b=z.read(name);need(len(b)==n and hashlib.sha256(b).hexdigest()==h,'test packaging changed resource bytes '+name)
 def manifest(path):return ET.fromstring(subprocess.check_output([str(apkanalyzer),'manifest','print',str(path)],text=True))
 app=manifest(apk);a=app.find('application');sdk=app.find('uses-sdk')
 need(app.get('package')=='com.backupstrats.telemetry' and app.get(NS+'versionName')=='0.7.1-squid-runtime-review','unexpected review app identity')
 need(sdk is not None and sdk.get(NS+'targetSdkVersion')=='35' and sdk.get(NS+'minSdkVersion')=='29','SDK security boundary changed')
 need(a is not None and a.get(NS+'debuggable')=='true' and a.get(NS+'extractNativeLibs')=='true','expected disposable extracted native code')
 inst=manifest(test).find('instrumentation')
 need(inst is not None and inst.get(NS+'name')=='com.backupstrats.telemetry.SquidCacheInstrumentation' and inst.get(NS+'targetPackage')=='com.backupstrats.telemetry','unexpected test entry point')
 return {'status':'actual temporary APK byte/layout proof; no process or install proof','nativeFiles':len(expected),'testFiles':len(test_expected)}
if __name__=='__main__':
 p=argparse.ArgumentParser()
 for arg in ('apk','test','manifests','data','apkanalyzer'):p.add_argument(arg,type=pathlib.Path)
 a=p.parse_args();print(json.dumps(verify(a.apk,a.test,a.manifests,a.data,a.apkanalyzer),indent=2))
