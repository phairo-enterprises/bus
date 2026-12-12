import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

test('native port isolates live frames from the recorder and rejects child window handoffs',async()=>{
  const script=await readFile(new URL('../android/phone-telemetry/app/src/main/assets/native-max.js',import.meta.url),'utf8');
  const browser=new EventTarget();browser.top=browser;browser.location=new URL('https://appassets.androidplatform.net');
  const port={sent:[],postMessage(msg){this.sent.push(msg);}};
  vm.runInNewContext(script,{window:browser,location:browser.location,CustomEvent});
  function offer(source){browser.dispatchEvent(Object.assign(new Event('message'),{source,data:'max.android.v1',ports:[port]}));}
  offer({});assert.deepEqual(port.sent,[]);
  offer(null);assert.deepEqual(port.sent,['ready']);
  let observed;
  browser.addEventListener('max-android-car',event=>observed=event.detail);
  port.onmessage({data:JSON.stringify({car:{state:'waiting'}})});
  assert.equal(observed.state,'waiting');
  assert.equal(browser.maxAndroid.state.car,undefined);
  assert.equal(browser.maxAndroid.directCar,true);
});
