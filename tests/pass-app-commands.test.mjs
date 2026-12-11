import test from 'node:test';
import assert from 'node:assert/strict';
import {appendTrailChunk,readReplayPages} from '../plate/comma-trail-store.js';
import {listDriveObservations,readDriveObservations,retainDriveObservations} from '../plate/pass-app-observations.js';
import {openPassAppCommands} from '../plate/pass-app-commands.js';
import {forecastReplayPage,replayPage} from '../plate/character-path-replay.js';
import {recentDriver} from '../plate/pass-app-driver.js';
import {openWaitRoomCommands,openWaitTextCommands} from '../plate/wait-room-commands.js';
if(!globalThis.indexedDB)await import('fake-indexeddb/auto');

test('Back from Saved drives wins over a pending read of the selected drive',async()=>{
  const trip='ab'.repeat(16);
  await retainDriveObservations([{trip,segment:0,start:0,samples:[
    {tMs:10,xMm:0,yMm:0,zMm:0,yawMrad:0}
  ]}],'navigation fixture');
  let page;
  const ctx={
    show(next){page=next;},
    currentVisit(){const origin=page;return ()=>page===origin;},
    back(){page=null;}
  };
  openPassAppCommands(ctx);
  await page.items.find(item=>item.id==='drives').run();
  assert.equal(page.id,'passapp-drives');
  const pending=page.items.find(item=>item.id===trip+'/0').run();
  page.back();
  await pending;
  assert.equal(page.id,'passapp');
});

test('a failed fit preserves the original observation and allows a correction and forecast without altering history',async()=>{
  const trip='b7'.repeat(16),point=(tMs,xMm)=>({tMs,xMm,yMm:0,zMm:0,yawMrad:0});
  const original=[point(100,0),point(200,1000000)];
  const corrected=[point(100,0),point(200,700)];
  const write=samples=>appendTrailChunk({schema:'wf.comma.trail.v1',trip,segment:1,start:0,samples});
  await assert.rejects(write(original));
  assert.deepEqual((await readDriveObservations(trip,1,0,2)).map(r=>r.point),original);
  await write(corrected);await write(corrected);
  const records=await readDriveObservations(trip,1,0,2);
  assert.equal(records[1].alternatives.length,1);assert.deepEqual(records[1].alternatives[0].point,corrected[1]);
  assert.equal((await listDriveObservations()).find(r=>r.trip===trip).count,2);
  const [page]=await readReplayPages(trip,1);
  const history=structuredClone(page),fitted=replayPage(page.artifact);
  const forecast=forecastReplayPage(page.artifact,recentDriver,1000);
  assert.equal(forecast.fromMs,200);assert.equal(forecast.predicted.tMs,1200);
  assert.equal(forecast.sourcePage,page.artifact.hash);assert.equal(forecast.provider,recentDriver.id);
  assert.deepEqual(page,history);assert.ok(fitted[1].xMm<1000);
});

test('the room directory, observation, and text view share one participant without mutating membership',()=>{
  const room={id:'cubby-1',name:'First floor',canView:true,members:[{id:'host',name:'Rosa'}],
    admission:'approval',occupancy:1,queueLength:0,queue:[],parentId:null};
  const state={version:1,currentId:null,rooms:[room],canSpeak:true};
  let page,issued=0;
  const ctx={world:{live:()=>true,status:()=>({name:'Visitor'}),chatVersion:()=>'',chatLog:()=>[],
    peerSession:{state:()=>({localSpeech:true})},
    waitRooms:{available:()=>true,scope:()=>1,state:()=>state,nearEntrance:()=>true,entranceGuidance:()=>null,
      command(){issued++;}}},
    navigation:{read:()=>({location:'Courtyard',position:{x:2,y:0,z:4},controls:[],destinations:[]}),release(){}},
    show(next){page?.onClose?.();page=next;},returnTo3D(){},back(){},isPage:id=>page?.id===id};
  try{
    openWaitRoomCommands(ctx);page.items.find(k=>k.id===room.id).run();
    assert.match(page.description,/Present · Rosa/);assert.match(page.description,/Visitor/);
    assert.equal(page.items.find(k=>k.id==='enter').label,'Request entry');
    openWaitTextCommands(ctx);assert.match(page.description,/Courtyard\nVisitor/);
    assert.equal(state.currentId,null);assert.equal(issued,0);
  }finally{page?.onClose?.();}
});
