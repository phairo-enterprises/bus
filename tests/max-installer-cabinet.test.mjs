import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createPlateGame, PLATE_DEVICES} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {installerId,installerService,offersInstallers,maxDownloads,requestMaxDownload} from '../plate/max-installer-cabinet.js';

test('the installer service has one exhibit host and adds no World or workshop device',()=>{
  const hosts=PLATE_DEVICES.filter(offersInstallers);
  assert.deepEqual(hosts.map(d=>d.id),['subgame-6']);
  assert.equal(hosts[0].name,'Max Jump Space Masters');
  assert.equal(installerService.id,installerId);
  assert.equal(PLATE_DEVICES.some(d=>d.id===installerId),false);
  for(const edit of [{kind:'handheld'},{availability:'playable'},{targetId:'subgame-2'},{workshop:true}])
    assert.equal(offersInstallers({...hosts[0],...edit}),false);
});

for(const registered of [false,true])test('normal Use reaches the installer host on the '+(registered?'registered World':'arcade court'),t=>{
  const device=PLATE_DEVICES.find(offersInstallers);
  let found;
  const game=createPlateGame(null,{...(registered?{sharedJungleGround:sharedJungleWorld}:{}),onDevice:d=>found=d});
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  const map=game.courtyardMap,host=map.devices.find(offersInstallers);
  assert.deepEqual([host.x,host.y,host.z],registered?[-12754,430,-2907]:[-1250,430,-14]);
  assert.equal(map.devices.some(d=>d.id===installerId),false);
  assert.equal(map.space.solids.some(s=>s.deviceId===installerId),false);
  assert.equal(game.selectDevice(device.id),true);
  game.step(600);
  const state=game.getState();
  assert.equal(state.selectedDeviceId,device.id);
  assert.equal(state.nearDeviceId,device.id);
  assert.ok(state.actor.grounded);
  assert.equal(game.interact(),true);
  assert.equal(found?.id,host.id);
  assert.ok(offersInstallers(found));
});

test('three reviewed fixed entries request exact same-origin artifacts with no navigation',()=>{
 const downloads=[], page={URL:'https://backupstrats.com/plate/',createElement:tag=>{
  assert.equal(tag,'a');
  return {click(){downloads.push([this.href,this.download]);}};
 }};
 for(const row of maxDownloads){
  const bytes=readFileSync(new URL('../downloads/'+row.file,import.meta.url));
  const studio=row===maxDownloads[0];
  const receipt=studio?JSON.parse(readFileSync(new URL('../downloads/MAX-Studio-20261216.json',import.meta.url),'utf8')):row;
  assert.equal(receipt.file,row.file);
  assert.equal(bytes.length,receipt.bytes);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),receipt.sha256);
  if(studio){
    assert.match(receipt.titleBuild,/^[a-f0-9]{12}$/);
    assert.equal(receipt.signed,false);
    assert.equal(receipt.channel,'preview');
  }
  assert.ok(requestMaxDownload(page,row));
 }
 assert.equal(downloads.length,3);
 assert.deepEqual(downloads,maxDownloads.map(r=>['/downloads/'+r.file,r.file]));
 assert.equal(requestMaxDownload(page,{file:'//example.org'}),false);
 assert.equal(requestMaxDownload({...page,URL:'https://example.org'},maxDownloads[0]),false);
});
