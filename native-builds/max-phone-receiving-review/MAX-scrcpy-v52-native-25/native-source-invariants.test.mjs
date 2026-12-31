import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {ScrcpyVideoParser} from '../MAX-scrcpy-v52-transport-24/scrcpy-v52-wire.mjs';
const manager=readFileSync(new URL('./ScrcpyViewTransport.cs',import.meta.url),'utf8');
const adapter=readFileSync(new URL('./WindowsAdbOperations.cs',import.meta.url),'utf8');
const harness=readFileSync(new URL('./MockLifecycleTests.cs',import.meta.url),'utf8');
test('native adapter is gated, version preflighted and pins the exact two packaged binaries',()=>{
  assert.match(adapter,/separatelyReviewedNativeStart=false/);
  assert.match(adapter,/850de62ff164027a78f23f4ff3e38b1c0b697d84b3271e72f27c345aac02bb5a/);
  assert.match(adapter,/24c077cb675b72adfa759e9d46a561585201a999fba172e196de85c71aae7e56/);
  assert.match(adapter,/000chost:version/);assert.match(adapter,/"0029"/);
  assert.match(adapter,/new\[\]\{"-H","127.0.0.1","-P","5037"\}/);
  assert.match(adapter,/IPAddress\.Loopback/);assert.match(adapter,/listeners\.All\(p=>IPAddress\.IsLoopback/);
  assert.doesNotMatch(manager+adapter,/"kill-server"|"--remove-all"|"tcpip"|"connect",/);
});
test('selected USB record and native consent dominate every mutating startup operation',()=>{
  assert.match(manager,/ConsumeGesture\(offerId\)/);
  assert.match(manager,/await authority\.ConfirmViewAsync\(s\.Device\.Label,start\.Token\)/);
  const consent=manager.indexOf('await authority.ConfirmViewAsync');
  for(const fragment of ['s.PushAttempted=true','s.ForwardAttempted=true','s.Child=await ops.LaunchAsync']){
    assert(manager.indexOf(fragment)>consent);
  }
  assert.match(manager,/usb=UsbPath\(\(await ops\.RunAsync\(new\[\]\{"-s",serial,"get-devpath"\}/);
  assert.match(manager,/d\.Serial==selected\.Serial&&d\.TransportId==selected\.TransportId/);
  assert.match(manager,/DeviceOffer\(id,device.Label\)/);
});
test('launch matches v5.2 view-only video and metadata flags, no control and no native player window',()=>{
  const launch=manager.slice(manager.indexOf('string[] LaunchArgs'),manager.indexOf('internal async Task<ViewReceipt> StartViewAsync'));
  for(const flag of ['com.genymobile.scrcpy.Server','5.2','video=true','video_codec=h264','audio=false','control=false','tunnel_forward=true','clipboard_autosync=false','power_on=false','send_device_meta=false','send_dummy_byte=true','send_frame_meta=true','send_stream_meta=true'])assert(launch.includes('"'+flag+'"'));
  assert.match(manager,/RandomNumberGenerator\.Create\(\)/);
  assert.match(manager,/0x7fffffffu/);
  assert.match(manager,/localabstract:scrcpy_/);
  assert.match(manager,/forward","--no-rebind","tcp:0"/);
  assert.match(manager,/dummy\[0\]!=0/);
  assert.doesNotMatch(manager+adapter,/SetParent\(|FormBorderStyle|WindowState|--fullscreen|scrcpy\.exe/);
});
test('ownership-scoped cleanup source and mock cases are preserved, no broad deletion',()=>{
  assert.match(manager,/words\[0\]!=s\.Device\.Serial\|\|words\[2\]!=s\.SocketName/);
  assert.match(manager,/owned\.Length!=1\|\|\(s\.Port!=0&&s\.Port!=owned\[0\]\)/);
  assert.match(manager,/"forward","--remove","tcp:"\+owned\[0\]/);
  assert.match(manager,/"shell","rm","-f",s\.RemotePath/);
  assert.match(manager,/s\.Child\.KillOwned\(\)/);
  assert.match(manager,/s\.Video\.Dispose\(\)/);
  assert.match(manager,/s\.Reader\.WaitAsync\(0\)/);
  assert.match(manager,/CancelAfter\(ReadWindowMs\)/);
  assert.match(harness,/foreign forward preserved/);
  assert.match(harness,/B untouched/);
  assert.match(harness,/close during consent no mutation/);
});
test('the pinned transport chunk boundary is directly consumable by previous protocol parser',()=>{
  const id='a'.repeat(32),p=new ScrcpyVideoParser({sessionId:id}),events=[];
  // Deliberately deterministic byte fixture, not a captured phone stream:
  // dummy is consumed in native transport; device meta disabled; next
  // bytes are codec prefix, session header and media packet.
  const bytes=Buffer.from('006832363480000000000004380000096020000000000000010000000165','hex');
  assert.equal(bytes[0],0);
  for(const byte of bytes.subarray(1))p.feed(Uint8Array.of(byte),event=>events.push(event));
  assert.equal(p.finish(),'eos');
  assert.equal(events[0].codec,'h264');assert.equal(events[1].height,2400);
  assert.equal(events[2].ptsUs,1n);assert.deepEqual([...events[2].data],[0x65]);
});
