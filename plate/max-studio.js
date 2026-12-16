import {BASIS_SCALE,PLATE_HZ,PLATE_SCALE,compileMovement,spawnPlateBody,stepPlateBody} from './plate-movement.js';
import {replayDigest} from './replay-digest.js';

export const studioByteLimit=65536;
export const studioExample=JSON.stringify({id:'reed-step',name:'Reed Step',
  script:[['stride',32],['leap',96],['gravity',3],['blink',80]]});
export const sourceDigest=source=>replayDigest(JSON.stringify(source));
const invalid=message=>{throw Error(message);};
const record=value=>value && typeof value==='object' && !Array.isArray(value);
const only=(value,fields)=>record(value) && Object.keys(value).every(key=>fields.includes(key));
const safeLabel=(value,max)=>typeof value==='string' && value.length<=max && value.trim() &&
  !/[\x00-\x1f\x7f-\x9f\u2028-\u202e\u2066-\u2069]/u.test(value);

export function studioId(){
  return Array.from(crypto.getRandomValues(new Uint8Array(16)),byte=>byte.toString(16).padStart(2,'0')).join('');
}

function parse(text,kind){
  if(typeof text!=='string' || text.length>studioByteLimit || new TextEncoder().encode(text).length>studioByteLimit)
    invalid(kind+' exceeds 64 KiB.');
  try{return JSON.parse(text.replace(/^\uFEFF/,''));}
  catch(error){
    const where=error.message.match(/line \d+ column \d+|position \d+/)?.[0];
    invalid('Invalid '+kind.toLowerCase()+' JSON'+(where?' at '+where:'')+'.');
  }
}

// The plate compiler owns behavior and ranges. Close the data shape here
// because the legacy importer also accepts records carrying unrelated fields.
function compile(source){
  if(!only(source,['id','name','color','script']) || typeof source.id!=='string' ||
     !/^[A-Za-z0-9_-]{1,64}$/.test(source.id) || !safeLabel(source.name,64) ||
     !Array.isArray(source.script) || source.script.length>8)
    invalid('Use an id, name, optional color and up to eight script instructions.');
  if(Object.hasOwn(source,'color') && (typeof source.color!=='string'||!/^#[0-9a-f]{6}$/i.test(source.color)))
    invalid('Color must be a six-digit hex value such as #82bde6.');
  const seen=new Set();
  for(const [i,pair] of source.script.entries()){
    const line='Instruction '+(i+1)+' · ';
    if(!Array.isArray(pair)||pair.length!==2||typeof pair[0]!=='string')
      invalid(line+'expected an opcode and operand.');
    const [op,arg]=pair;
    if(seen.has(op))invalid(line+'duplicate movement instruction.');
    seen.add(op);
    const shape=op==='gears'?Array.isArray(arg)&&arg.every(row=>only(row,['at','add','limit','coast','brake','every'])):
      op==='handling'?only(arg,['turnTicks','carryDescent','ledgeSpeed','clutch']):
      op==='retain'?only(arg,['maxSpeed','holdTicks']):Number.isSafeInteger(arg);
    if(!shape)invalid(line+'unsupported operand or extra fields.');
    if(op!=='retain'){
      try{compileMovement({...source,script:[pair]});}
      catch(error){invalid(line+error.message+'.');}
    }
  }
  return compileMovement(source);
}

export function readStudioSource(text){
  const source=parse(text,'Source');
  compile(source);
  return source;
}

export function readOperand(text){return parse(text,'Operand');}

// Use the movement lab's level-ground setup. Each trace owns its body and
// floor, with no clock, map, actor or ability borrowed from the current game.
export function studioTrial(source,warp=false){
  const plan=compile(source),limit=100000;
  const floor={platforms:[[-limit,0,limit*2]],space:{
    minX:-limit,minZ:-limit,maxZ:limit,spawnZ:0,radius:7,floor:0,solids:[]
  }};
  const body=spawnPlateBody(0,0,floor),skills={groundJump:true},basis={rightX:BASIS_SCALE,rightZ:0};
  const points=[];
  let peak=0,peakTick=null,landing=null;
  for(let t=0;t<PLATE_HZ;t++){
    const input=warp?{right:t===0,teleport:t===0}:{right:true,jump:t===0};
    stepPlateBody(body,input,plan,floor,limit*PLATE_SCALE,skills,basis,t);
    const p={x:body.x/PLATE_SCALE,y:body.y/PLATE_SCALE,z:body.z/PLATE_SCALE,gear:body.motion?.gear??0};
    points.push(p);
    if(-p.y>peak){peak=-p.y;peakTick=t+1;}
    if(peak && body.grounded && landing===null)landing=t+1;
  }
  return {points,peak,peakTick,landing,distance:points.at(-1).x};
}
