// Historical audit only. Decode into isolated bodies, never a practice heat.
// --native checks each decoded position and contact against its original inputs.
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {createCourtyardMap} from '../plate/plate-runtime.js';
import {spawnPlateBody,stepPlateBody,compileMovement,MOVEMENT_COMPONENTS,
 PLATE_SCALE as S,BASIS_SCALE} from '../plate/plate-movement.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {practiceArchive,pilot} from '../plate/rat-course/recorded.js';
import {practiceGround} from '../plate/rat-course/ground.js';
import {surveyWindow} from '../plate/rat-course/survey-window.js';

const table=await practiceArchive(),hash=createHash('sha256'),frame=Buffer.alloc(13);
const native=process.argv.includes('--native');
const map=native?practiceGround(sharedJungleWorld(createCourtyardMap(null,true))):null;
if(native){
 assert.equal(map.sharedJungle.raceRecordId,table.course,'Native comparison requires the original course revision');
 assert.equal(map.ratWorld.geometry.digest,table.bank);
}
const survey=native?surveyWindow(map):null;
const plan=compileMovement(MOVEMENT_COMPONENTS.gravy),front={rightX:BASIS_SCALE,rightZ:0,invertedPitch:false};
const skills={groundJump:true,airJump:true,groundDash:true,airDash:true};
let frames=0;
for(let number=1;number<=table.count;number++){
 const copy=table.passenger(number),body=copy.body,inputs=pilot(number);
 const live=native?spawnPlateBody(body.x/S,body.y/S,{...map,space:{...map.space,spawnZ:body.z/S}}):null;
 for(let tick=1;tick<=inputs.duration;tick++){
  copy.advance(tick);frames++;
  if(live){
   stepPlateBody(live,{...inputs.next(),teleport:false},plan,survey(live),map.space.width*S,skills,front,tick-1,tick);
   if(live.x!==body.x||live.y!==body.y||live.z!==body.z||live.grounded!==body.grounded)
    assert.fail('Archive mismatch at seat '+number+' tick '+tick);
  }
  frame.writeInt32LE(body.x,0);frame.writeInt32LE(body.y,4);frame.writeInt32LE(body.z,8);
  frame[12]=Number(body.grounded);hash.update(frame);
 }
 assert(copy.complete);if(live)assert(inputs.complete);
}
assert.equal(table.count,100);assert.equal(frames,2434039);
assert.equal(hash.digest('hex'),table.checksum);
assert.equal(table.checksum,'9348b109977290ddc451df49ec94db82b009ecc786c1680906cd5bb4b13bffa9');
console.log(JSON.stringify({archive:table.course,seats:table.count,frames,native,checksum:table.checksum}));
