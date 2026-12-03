import {quantizeInteger} from './integer-geometry.mjs';
/** Local arcade navigation review profile, NOT recovered Max Engine gears or physics.
 * Every authoritative coordinate, angle, product and collision uses BigInt.
 * The literal direction table is a declared quantized profile; no runtime trig.
 * Display and native clock conversion live outside this module. */
export const ARCADE_PROFILE=Object.freeze({id:'arcade-walk-review.v4',unitsPerSceneUnit:'1000',tickMicroseconds:'20000',angleUnitsPerTurn:'256',directionScale:'1000000',speedUnitsPerTick:'70',radiusUnits:'300',eyeHeightUnits:'1650',movementRounding:'nearest-ties-even',canonicalMaxProfile:false});
export const ARCADE_BOUNDS=Object.freeze({minX:-8000n,maxX:8000n,minZ:-10000n,maxZ:6000n});
/** Three Mario screens share one game; a fourth binds the existing card owner. Positions are explicit local arcade
 * review layout, not recovered canonical engine geometry. */
export const ARCADE_CABINETS=Object.freeze([
 Object.freeze({id:'hollow-soul-cabinet',x:0n,z:0n,screenX:0n,screenY:1750n,screenZ:670n,focusX:0n,focusY:1750n,focusZ:1500n,role:'player',game:'hollow-soul'}),
 Object.freeze({id:'platformer-cabinet',x:0n,z:-6350n,screenX:0n,screenY:1750n,screenZ:-5680n,focusX:0n,focusY:1750n,focusZ:-4850n,role:'player',game:'platformer'}),
 Object.freeze({id:'platformer-cabinet-west',x:-3500n,z:-6350n,screenX:-3500n,screenY:1750n,screenZ:-5680n,focusX:-3500n,focusY:1750n,focusZ:-4850n,role:'player',game:'platformer'}),
 Object.freeze({id:'platformer-cabinet-bot',x:3500n,z:-6350n,screenX:3500n,screenY:1750n,screenZ:-5680n,focusX:3500n,focusY:1750n,focusZ:-4850n,role:'bot',game:'platformer'}),
 Object.freeze({id:'backup-strats-cabinet-west',x:-6000n,z:-8000n,screenX:-6000n,screenY:1750n,screenZ:-7330n,focusX:-6000n,focusY:1750n,focusZ:-6500n,role:'player',game:'backup-strats'}),
 Object.freeze({id:'backup-strats-cabinet',x:6000n,z:-8000n,screenX:6000n,screenY:1750n,screenZ:-7330n,focusX:6000n,focusY:1750n,focusZ:-6500n,role:'player',game:'backup-strats'})
]);
export const ARCADE_SOLIDS=Object.freeze([
 ...ARCADE_CABINETS.map(c=>Object.freeze({id:c.id,minX:c.x-1000n,maxX:c.x+1000n,minZ:c.z-650n,maxZ:c.z+650n})),
 Object.freeze({id:'left-bench',minX:-7600n,maxX:-5900n,minZ:-5000n,maxZ:1200n}),
 Object.freeze({id:'right-bench',minX:5900n,maxX:7600n,minZ:-5000n,maxZ:1200n})
]);
const SIN=Object.freeze([0n,24541n,49068n,73565n,98017n,122411n,146730n,170962n,195090n,219101n,242980n,266713n,290285n,313682n,336890n,359895n,382683n,405241n,427555n,449611n,471397n,492898n,514103n,534998n,555570n,575808n,595699n,615232n,634393n,653173n,671559n,689541n,707107n,724247n,740951n,757209n,773010n,788346n,803208n,817585n,831470n,844854n,857729n,870087n,881921n,893224n,903989n,914210n,923880n,932993n,941544n,949528n,956940n,963776n,970031n,975702n,980785n,985278n,989177n,992480n,995185n,997290n,998795n,999699n,1000000n]);
const clamp=(v,min,max)=>v<min?min:v>max?max:v;
const wrap=v=>(v%256n+256n)%256n;
function sin(angle){const a=wrap(angle),q=a/64n,i=a%64n;return q===0n?SIN[Number(i)]:q===1n?SIN[Number(64n-i)]:q===2n?-SIN[Number(i)]:-SIN[Number(64n-i)];}
export const arcadeRoundDirection=value=>quantizeInteger(value,1000000n,'nearest-ties-even').pixel;
export function arcadeDirection(yaw){if(typeof yaw!=='bigint')throw Error('ARCADE_INTEGER_ANGLE_REQUIRED');return Object.freeze({x:sin(yaw),z:-sin(yaw+64n)});}
export function arcadeReachableCabinet(s){if(s.mode!=='walking'||arcadeDirection(s.yaw).z>=-700000n)return null;return ARCADE_CABINETS.find(c=>s.x>=c.x-1700n&&s.x<=c.x+1700n&&s.z>=c.z+950n&&s.z<=c.z+2850n)??null;}
export function arcadeCabinetReachable(s){return arcadeReachableCabinet(s)!==null;}
function moveAxis(s,axis,delta){
 const other=axis==='x'?'z':'x',lo=axis==='x'?'minX':'minZ',hi=axis==='x'?'maxX':'maxZ',otherLo=axis==='x'?'minZ':'minX',otherHi=axis==='x'?'maxZ':'maxX',r=300n;
 let next=clamp(s[axis]+delta,ARCADE_BOUNDS[lo]+r,ARCADE_BOUNDS[hi]-r);
 for(const b of ARCADE_SOLIDS){
  if(s[other]+r<=b[otherLo]||s[other]-r>=b[otherHi])continue;
  if(delta>0n&&s[axis]+r<=b[lo]&&next+r>b[lo])next=b[lo]-r;
  if(delta<0n&&s[axis]-r>=b[hi]&&next-r<b[hi])next=b[hi]+r;
 }
 s[axis]=next;
}
export function createArcadeWalk(initial=null){
 const keys=['mode','tick','x','z','yaw','pitch','cabinetId'];
 if(initial!==null){
  if(!initial||typeof initial!=='object'||Reflect.ownKeys(initial).length!==keys.length||keys.some(k=>{const d=Object.getOwnPropertyDescriptor(initial,k);return !d?.enumerable||!Object.hasOwn(d,'value');}))throw Error('ARCADE_RESTORE_STATE');
  if(!['walking','cabinet'].includes(initial.mode)||['tick','x','z','yaw','pitch'].some(k=>typeof initial[k]!=='bigint')||initial.tick<0n||initial.yaw<0n||initial.yaw>255n||initial.pitch< -48n||initial.pitch>48n)throw Error('ARCADE_RESTORE_STATE');
  const {x,z}=initial,r=300n;
  if(x<ARCADE_BOUNDS.minX+r||x>ARCADE_BOUNDS.maxX-r||z<ARCADE_BOUNDS.minZ+r||z>ARCADE_BOUNDS.maxZ-r||ARCADE_SOLIDS.some(b=>x+r>b.minX&&x-r<b.maxX&&z+r>b.minZ&&z-r<b.maxZ))throw Error('ARCADE_RESTORE_POSITION');
  const near=arcadeReachableCabinet({...initial,mode:'walking'});
  if(initial.mode==='walking'?initial.cabinetId!==null:!near||initial.cabinetId!==near.id)throw Error('ARCADE_RESTORE_CABINET');
 }
 const s=initial===null?{mode:'walking',tick:0n,x:0n,z:3000n,yaw:0n,pitch:0n,cabinetId:null}:{...initial};let disposed=false;
 const snapshot=()=>{const near=arcadeReachableCabinet(s);return Object.freeze({...s,profile:ARCADE_PROFILE.id,nearCabinet:near!==null,nearCabinetId:near?.id??null});};
 return Object.freeze({snapshot,
  step(input={}){if(disposed||s.mode!=='walking')return snapshot();
   const {forward=0n,strafe=0n,turn=0n}=input;if([forward,strafe,turn].some(v=>typeof v!=='bigint'||v< -1n||v>1n))throw Error('ARCADE_EXACT_CONTROL_REQUIRED');
   s.yaw=wrap(s.yaw+turn);const d=arcadeDirection(s.yaw),speed=forward&&strafe?49n:70n;
   moveAxis(s,'x',arcadeRoundDirection((d.x*forward-d.z*strafe)*speed));
   moveAxis(s,'z',arcadeRoundDirection((d.z*forward+d.x*strafe)*speed));s.tick++;return snapshot();},
  look(yaw,pitch=0n){if(disposed||s.mode!=='walking')return false;if([yaw,pitch].some(v=>typeof v!=='bigint'||v< -256n||v>256n))throw Error('ARCADE_INTEGER_LOOK_REQUIRED');s.yaw=wrap(s.yaw+yaw);s.pitch=clamp(s.pitch+pitch,-48n,48n);return true;},
  enter(){const cabinet=arcadeReachableCabinet(s);if(disposed||!cabinet)return false;s.mode='cabinet';s.cabinetId=cabinet.id;return true;},
  exit(){if(disposed||s.mode!=='cabinet')return false;s.mode='walking';s.cabinetId=null;return true;},
  dispose(){if(disposed)return;disposed=true;s.mode='closed';}
 });
}
/** Native timestamps must already be integer microseconds at this boundary. */
export function createArcadeClock(){let last=null,carry=0n;return Object.freeze({
 reset(){last=null;carry=0n;},
 advance(now){if(typeof now!=='bigint'||now<0n)throw Error('ARCADE_INTEGER_CLOCK_REQUIRED');if(last===null||now<last){last=now;carry=0n;return 0;}carry+=now-last;last=now;const ready=carry/20000n;carry%=20000n;return Number(ready>5n?5n:ready);}
});}
