// Reconstruct the local R10 field from measured starts and accepted inputs.
// Run from the repository root. The output contains no human records.
import {readFile,writeFile} from 'node:fs/promises';
import {gzipSync,gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {createCourtyardMap} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {PLATE_SCALE as scale,spawnPlateBody,compileMovement,MOVEMENT_COMPONENTS} from '../plate/plate-movement.js';
import {acceptedInput} from '../plate/native-movement-history.js';
import {stepBot,steerBot} from '../plate/native-bot-controller.js';
import {occupiesStartingBlock} from '../plate/jungle-lineup.js';
import {crossSection} from '../plate/survey-support.js';

const map=sharedJungleWorld(createCourtyardMap(null,true));
const course=map.sharedJungle,seats=course.lineup.seats;
assert.equal(course.raceRecordId,'rat-001/super-s9-r10-1');
assert.equal(seats.length,100);
const runner=compileMovement(MOVEMENT_COMPONENTS.runner);
const max=map.space.width*scale;
const inputs=Array.from({length:64},(_,m)=>acceptedInput([0,0,0,0,0,0,0,0,0,m,0,0,0]));
const mask=({left,right,forward,backward,jump})=>
  (left?1:0)|(right?2:0)|(forward?4:0)|(backward?8:0)|(jump?48:0);
// The common recorded leg from the turn below the green line. The last
// interval stops at the first real exit contact, including for offset starts.
const route=[[9,501],[1,13],[9,112],[1,10],[9,204],[8,110],[9,727],[1,619],[9,418],
  [1,190],[8,3642],[10,685],[8,4209],[9,458],[1,2022],[9,1030],[8,3076]];
const openings=[[[10,44]],[[2,8],[10,53]],[[8,45],[10,40]]];
const crossFirst=new Set([31,32,50,52,54,56,58,63]);
const line=seats[0];
const lineBody=spawnPlateBody(line.x,line.y,{...map,space:{...map.space,spawnZ:line.z}});
for(let i=0;i<44;i++)stepBot(lineBody,inputs[10],runner,map,max,false,i,0);
const corner={x:lineBody.x/scale,z:lineBody.z/scale};
const vectors=[],lookup=new Map();
function vector(values){
  const key=values.join(',');
  if(!lookup.has(key)){lookup.set(key,vectors.length);vectors.push(values);}
  return lookup.get(key);
}
// Store only consecutive identical native displacements as a single leg.
// Sampling any integer step of a leg is lossless at plate precision.
function pack(number,steps,commands,events){
  const legs=[];
  let prev;
  for(let i=3;i<steps.length;i+=3){
    const dx=steps[i]-steps[i-3],dy=steps[i+1]-steps[i-2],dz=steps[i+2]-steps[i-1];
    if(prev && prev[1]===dx && prev[2]===dy && prev[3]===dz)prev[0]++;
    else{
      if(prev)legs.push(vector(prev));
      prev=[1,dx,dy,dz];
    }
  }
  if(prev)legs.push(vector(prev));
  return {number,start:steps.slice(0,3),commands,legs,events,finish:steps.length/3-1};
}

function simulate(seat){
  const {number,x,y,z}=seat;
  const b=spawnPlateBody(x,y,{...map,space:{...map.space,spawnZ:z}});
  assert.ok(occupiesStartingBlock(map.space,seat,{x,y,z,grounded:b.grounded}));
  const positions=[b.x,b.y,b.z],commands=[],events=[],found=new Set();
  const near=(px,py,pz,rx,ry)=>Math.abs(b.z-pz*scale)<=20*scale &&
      Math.abs(b.x-px*scale)<=rx*scale && Math.abs(b.y-py*scale)<=ry*scale;
  let tick=0,blocked=0,gate=0,coins=0,finished=false;
  function step(m){
    const last=commands.at(-1);
    if(last?.[0]===m)last[1]++;
    else commands.push([m,1]);
    blocked=stepBot(b,inputs[m],runner,map,max,false,tick++,blocked);
    positions.push(b.x,b.y,b.z);
    const faces=crossSection(map.space,b.x/scale,b.z/scale);
    assert.ok(!faces.some(f=>f.top*scale<b.y && f.bottom*scale>b.y-32*scale),
      'Body overlap at block '+number+', frame '+tick);
    for(const [i,p] of course.coins.entries()){
      if(!found.has(i)&&near(p.x,p.y,p.z,22,22)){
        found.add(i);coins+=p.value;events.push([tick,'c',i]);
      }
    }
    const g=course.checkpoints[gate];
    if(g && coins>=g.requiredCoins && near(g.x,g.y,g.z,28,78))events.push([tick,'g',++gate]);
    if(gate===course.checkpoints.length && near(...course.exit,32,60))finished=true;
  }
  function hold(plan){
    for(const [m,duration] of plan)for(let i=0;i<duration && !finished;i++)step(m);
  }
  if(number<=3)hold(openings[number-1]);
  else{
    const side=number===65 || number===67;
    if((number>=33 && number<=49) || (number>=50 && number<=61 && number%2) || crossFirst.has(number)){
      while(b.x<220*scale && blocked<160 && tick<1400)step(blocked===120?50:2);
    }
    const points=side?[{x:220,z:z+100},line,corner]:[line,corner];
    for(const goal of points){
      while(Math.hypot(b.x/scale-goal.x,b.z/scale-goal.z)>2.3 && blocked<160 && tick<1400){
        const key=mask(steerBot(map,b,goal,blocked,runner,{groundJump:true}));
        step(side && tick===0?(key|48):key);
      }
    }
    assert.ok(Math.hypot(b.x/scale-corner.x,b.z/scale-corner.z)<=2.3,'Missed turn '+number);
  }
  hold(route);
  assert.ok(finished && coins===75 && gate===3,'Unfinished route '+number);
  return pack(number,positions,commands,events);
}

const runs=[];
for(const seat of seats){
  runs.push(simulate(seat));
  if(seat.number%10===0)console.log('Checked '+seat.number+' registered starts.');
}
const record=JSON.stringify({course:course.raceRecordId,terrain:map.space.terrainRevision,
  component:runner.id,origin:'synthetic',vectors,runs});
const digest=createHash('sha256').update(record).digest('hex');
const file=new URL('../plate/jungle-field-data.js',import.meta.url);
if(process.argv.includes('--check')){
  const stored=(await readFile(file,'utf8')).match(/export const data='([A-Za-z0-9+/=]+)'/);
  assert.ok(stored);
  const actual=gunzipSync(Buffer.from(stored[1],'base64')).toString();
  assert.equal(createHash('sha256').update(actual).digest('hex'),digest);
}else{
  const bytes=gzipSync(record,{level:9}).toString('base64');
  await writeFile(file,'// Generated by tools/build-jungle-field.mjs from synthetic native inputs.\n'+
    '// Unpacked SHA-256 '+digest+'\n'+"export const data='"+bytes+"';\n");
}
console.log(runs.length,'starts ·',runs.reduce((n,r)=>n+r.finish,0),'native steps ·',vectors.length,'distinct leg values ·',digest);
