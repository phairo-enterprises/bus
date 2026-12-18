// Historical input compiler. A changed course cannot overwrite its archive.
import {packField} from './pack-jungle-practice.mjs';
import {createHash} from 'node:crypto';
import {writeFile,readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createCourtyardMap} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {practiceGround} from '../plate/rat-course/ground.js';
import {pilot,practiceArchive} from '../plate/rat-course/recorded.js';
import {practiceRace} from '../plate/rat-course/race.js';
import {PLATE_SCALE as S,PLATE_HZ,BASIS_SCALE,compileMovement,MOVEMENT_COMPONENTS,
 stepPlateBody,bodyInVoid} from '../plate/plate-movement.js';
import {surveyWindow} from '../plate/rat-course/survey-window.js';
const map=practiceGround(sharedJungleWorld(createCourtyardMap(null,true)));
const course=map.sharedJungle;
const sourceArchive=await practiceArchive();
assert.equal(course.raceRecordId,sourceArchive.course,'The archived inputs require their original course revision');
assert.equal(map.ratWorld.geometry.digest,sourceArchive.bank);
const h=practiceRace(map,'practice-field');
const plan=compileMovement(MOVEMENT_COMPONENTS.gravy),front={rightX:BASIS_SCALE,rightZ:0,invertedPitch:false};
const skills={groundJump:true,airJump:true,groundDash:true,airDash:true};
const survey=surveyWindow(map),dict=new Map(),vectors=[],runs=[];
const out=new URL('../plate/rat-course/field-vectors.js',import.meta.url);
const hash=createHash('sha256');
for(let n=1;n<=100;n++){
 const r=h.enroll({owner:'Seat '+n,number:n}),b=r.body,p=pilot(n);
 const start=[b.x,b.y,b.z],legs=[];
 let count=0,last=null;
 function flush(){
  if(!last)return;
  const key=count+','+last.join(',');
  let id=dict.get(key);
  if(id===undefined){id=vectors.length;vectors.push([count,...last]);dict.set(key,id);}
  legs.push(id);count=0;
 }
 const frame=Buffer.alloc(13);
 for(let t=0;t<p.duration;t++){
  const {x,y,z}=b;
  stepPlateBody(b,{...p.next(),teleport:false},plan,survey(b),map.space.width*S,skills,front,t,t+1);
  assert(!b.warpSequence&&!bodyInVoid(map,b),'Unexpected void at seat '+n+' tick '+t);
  const dx=b.x-x,dy=b.y-y,dz=b.z-z,g=Number(b.grounded);
  if(!last||dx!==last[0]||dy!==last[1]||dz!==last[2]||g!==last[3]){
   flush();last=[dx,dy,dz,g];
  }
  count++;
  frame.writeInt32LE(b.x,0);frame.writeInt32LE(b.y,4);frame.writeInt32LE(b.z,8);
  frame[12]=g;hash.update(frame);
 }
 flush();assert(p.complete,'Unconsumed inputs at '+n);
 runs.push([n,start,p.duration,legs]);
 if(n%25===0)console.log('Native control sequences',n,'vectors',vectors.length);
}
const data={course:course.raceRecordId,bank:map.ratWorld.geometry.digest,unit:S,hz:PLATE_HZ,
 checksum:hash.digest('hex'),vectors,runs};
const source=packField(data);
console.log('Fixed-point steps',runs.reduce((n,r)=>n+r[2],0),'bytes',source.length,'checksum',data.checksum);
if(process.argv.includes('--check'))assert.equal((await readFile(out,'utf8'))===source,true,'Rebuild the practice motion table');
else await writeFile(out,source);
