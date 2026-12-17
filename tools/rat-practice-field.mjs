// Historical audit only. Decode into isolated bodies, never a practice heat.
// --native checks each decoded position and contact against its original inputs.
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {createCourtyardMap} from '../plate/plate-runtime.js';
import {spawnPlateBody,stepPlateBody,compileMovement,MOVEMENT_COMPONENTS,
 PLATE_SCALE as S,BASIS_SCALE} from '../plate/plate-movement.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {prepareField} from '../plate/rat-course/recorded.js';
import {practiceGround} from '../plate/rat-course/ground.js';
import {pilot} from '../plate/rat-course/field.js';
import {surveyWindow} from '../plate/rat-course/survey-window.js';

const map=practiceGround(sharedJungleWorld(createCourtyardMap(null,true)));
const table=await prepareField(map),hash=createHash('sha256'),frame=Buffer.alloc(13);
const {seats}=map.sharedJungle.lineup;
const native=process.argv.includes('--native'),survey=surveyWindow(map);
const plan=compileMovement(MOVEMENT_COMPONENTS.gravy),front={rightX:BASIS_SCALE,rightZ:0,invertedPitch:false};
const skills={groundJump:true,airJump:true,groundDash:true,airDash:true};
let frames=0;
for(const {number,x,y,z} of seats){
 const body=spawnPlateBody(x,y,{...map,space:{...map.space,spawnZ:z}});
 const copy=table.passenger({number,body}),inputs=pilot(number),live=native?structuredClone(body):null;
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
assert.equal(seats.length,100);assert.equal(frames,2434039);
assert.equal(hash.digest('hex'),table.checksum);
assert.equal(table.checksum,'9348b109977290ddc451df49ec94db82b009ecc786c1680906cd5bb4b13bffa9');
console.log(JSON.stringify({archive:map.sharedJungle.raceRecordId,seats:seats.length,frames,native,checksum:table.checksum}));
