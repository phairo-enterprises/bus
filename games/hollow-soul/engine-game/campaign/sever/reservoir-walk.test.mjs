import assert from 'node:assert/strict';
import test from 'node:test';
import {reservoirWalk} from './reservoir-walk.mjs';
import {SEVER_LOCAL_SPURS_V2} from './multi-room-data.mjs';

function prepared() {
  return {
    mode:'on-foot', pocket:{phase:'outside'}, testSled:{verified:true},
    campaign:{tokens:['PUBLIC_FEED_ISOLATED']}, bodies:{avatar:{id:'operator'}},
    travel:{avatar:{objectId:'campaign:reservoir'}}, publicInlet:{junction:null,outlet:null},
    maintenanceBars:{closed:Object.fromEntries(SEVER_LOCAL_SPURS_V2.map(spur=>[spur.objectId,true]))}
  };
}
const empty=()=>[];
const trace='TRACE_INLET_JUNCTION', observe='OBSERVE_PUBLIC_OUTLET';
const offers=()=>[{type:trace},{type:observe}];

test('the reservoir walk requires three closed bars, the verified sled and the isolated feed',()=>{
  for(const change of [
    r=>{r.mode='riding';}, r=>{r.pocket.phase='inside';},
    r=>{r.campaign.tokens=[];}, r=>{r.campaign.tokens.push('FINAL_PRESERVE_COMMITTED');},
    r=>{r.testSled.verified=false;},
    ...SEVER_LOCAL_SPURS_V2.map(spur=>r=>{r.maintenanceBars.closed[spur.objectId]=false;})
  ]){
    const r=prepared();
    change(r);
    assert.equal(reservoirWalk(r,{u:216,v:280},empty,offers),null);
  }
});

test('each observation belongs to the protagonist and requires a local offer',()=>{
  const r=prepared();
  r.publicInlet.junction={actorID:'counterpart'};
  r.publicInlet.outlet={actorID:'counterpart'};
  assert.equal(reservoirWalk(r,{u:216,v:280},empty,offers).command,trace);
  assert.equal(reservoirWalk(r,{u:216,v:280},empty,empty).command,undefined);
  r.publicInlet.junction={actorID:'operator'};
  assert.equal(reservoirWalk(r,{u:216,v:280},empty,offers).heading,'east');
  assert.equal(reservoirWalk(r,{u:224,v:280},empty,offers).command,observe);
});

test('an existing firsthand outlet check leads back across an available contact to Crane Shelf',()=>{
  const r=prepared(), position={u:220,v:244};
  r.publicInlet.outlet={actorID:'operator'};
  r.travel.avatar.objectId='campaign:gauge-stair';
  assert.equal(reservoirWalk(r,position,empty,empty).contact,undefined);
  const contactId='campaign:crane-gauge';
  assert.equal(reservoirWalk(r,position,()=>[{contactId}],empty).contact,contactId);
  r.travel.avatar.objectId='campaign:crane';
  assert.equal(reservoirWalk(r,position,empty,empty).arrived,true);
  r.travel.avatar.objectId='campaign:highfold';
  assert.equal(reservoirWalk(r,position,empty,empty),null);
});
