/** Exact Max impulse continuation, separate from SMB compatibility registers.
 * Velocity numerator units: 1/4096 px * fixed denominator. Position remainder
 * denominator: 16 * fixed denominator in finest 1/256px coordinates. */
import {exactGeometryRecord,geometryInteger,freezeGeometry} from './integer-geometry.mjs';
import {roundPressureRatio} from './platformer-limit-break.mjs';
export const MAX_IMPULSE_POLICY_ID='exact-subsubpixel-impulse.v1';
const fail=m=>{throw new TypeError(m);},abs=x=>x<0n?-x:x,min=(a,b)=>a<b?a:b,max=(a,b)=>a>b?a:b;
const n=v=>{const x=geometryInteger(v);if(abs(x)>(1n<<62n))fail('MAX_IMPULSE_INTEGER_BOUND');return x;};
const zero=()=>({x:'0',y:'0'});
function vec(v){const r=exactGeometryRecord(v,['x','y']);n(r.x);n(r.y);return r;}
function floor(a,b){let q=a/b;if(a%b<0n)q--;return q;}
const blankStep=()=>({advanced:false,requestedNumerator:zero(),previousRemainder:zero(),emittedDelta:zero(),retainedRemainder:zero(),appliedForceNumerator:zero(),resetReason:'none',resetVelocityNumerator:zero(),resetRemainderNumerator:zero()});
export function createMaxImpulseState(denominator){const d=n(denominator);if(d<1n||d>64n)fail('MAX_IMPULSE_DENOMINATOR');return freezeGeometry({schema:'max-impulse-state.v1',policyId:MAX_IMPULSE_POLICY_ID,active:false,denominator:d.toString(),velocityNumerator:zero(),positionRemainderNumerator:zero(),step:blankStep()});}
export function validateMaxImpulseState(value){const s=exactGeometryRecord(value,['schema','policyId','active','denominator','velocityNumerator','positionRemainderNumerator','step']);if(s.schema!=='max-impulse-state.v1'||s.policyId!==MAX_IMPULSE_POLICY_ID||typeof s.active!=='boolean'||n(s.denominator)<1n||n(s.denominator)>64n)fail('MAX_IMPULSE_STATE');s.velocityNumerator=vec(s.velocityNumerator);s.positionRemainderNumerator=vec(s.positionRemainderNumerator);const half=n(s.denominator)*8n;if(Object.values(s.positionRemainderNumerator).some(v=>abs(n(v))>half))fail('MAX_IMPULSE_RESIDUAL_BOUND');s.step=exactGeometryRecord(s.step,['advanced','requestedNumerator','previousRemainder','emittedDelta','retainedRemainder','appliedForceNumerator','resetReason','resetVelocityNumerator','resetRemainderNumerator']);if(typeof s.step.advanced!=='boolean'||!['none','collision-x','collision-y','collision-xy','respawn'].includes(s.step.resetReason))fail('MAX_IMPULSE_STEP');for(const k of ['requestedNumerator','previousRemainder','emittedDelta','retainedRemainder','appliedForceNumerator','resetVelocityNumerator','resetRemainderNumerator'])s.step[k]=vec(s.step[k]);return freezeGeometry(s);}
export function idleMaxImpulseStep(value){const s=validateMaxImpulseState(value);return validateMaxImpulseState({...s,step:{...blankStep(),previousRemainder:s.positionRemainderNumerator,retainedRemainder:s.positionRemainderNumerator}});}
function boost(d,value){const b=n(value);if(b!==1n&&b!==d)fail('MAX_IMPULSE_BOOST_FACTOR');return b;}
/** An integer finest-unit velocity is installed exactly. The fixed denominator
 * makes both permitted star transitions (1 and profile multiplier) exact. */
export function installMaxImpulse(value,idealWorldVelocity,boostFactor){const s=validateMaxImpulseState(value),ideal=vec(idealWorldVelocity),d=n(s.denominator),b=boost(d,boostFactor),x=n(ideal.x)*16n*d;if(x%b!==0n)fail('MAX_IMPULSE_EXACT_INSTALL');return validateMaxImpulseState({...s,active:true,velocityNumerator:{x:(x/b).toString(),y:(n(ideal.y)*16n*d).toString()}});}
/** Inspect exact effective world velocity and its nearest finest-unit projection.
 * Projection is a boundary value, not the stored future authoritative velocity. */
export function inspectMaxImpulseVelocity(value,boostFactor){const s=validateMaxImpulseState(value),d=n(s.denominator),b=boost(d,boostFactor),den=d*16n,numerator={x:(n(s.velocityNumerator.x)*b).toString(),y:s.velocityNumerator.y};return freezeGeometry({numerator,denominator:den.toString(),nearest:{x:roundPressureRatio(n(numerator.x),den).toString(),y:roundPressureRatio(n(numerator.y),den).toString()}});}
/** After an impulse, actual selected gear coefficients evolve exact Max velocity.
 * The ordinary source path is unchanged while inactive. Ground friction clamps
 * exact velocity at zero; air release coasts. Jump changes vertical velocity but
 * never erases the Max position remainder. Vertical integration precedes gravity. */
export function advanceMaxImpulse(value,{selection,direction,allowed='3',boostFactor}){
 const s=validateMaxImpulseState(value);if(!s.active)fail('MAX_IMPULSE_ACTIVE_REQUIRED');const d=n(s.denominator),b=boost(d,boostFactor),den=16n*d,c=n(selection.coefficient)*d,cap=n(selection.cap)*256n*d,dir=n(direction);if(![-1n,0n,1n].includes(dir))fail('MAX_IMPULSE_DIRECTION');
 let x=n(s.velocityNumerator.x),y=n(s.velocityNumerator.y);const oldX=x,oldY=y,bits=(dir>0n?1n:dir<0n?2n:0n)&n(allowed),ground=selection.context.mode==='GROUND';
 if(ground||dir!==0n){if(bits&1n)x=min(cap,x+c);else if(bits&2n)x=max(-cap,x-c);else x=x>0n?max(0n,x-c):min(0n,x+c);}
 if(selection.jumpBand!==null)y=([-4n,-4n,-4n,-5n,-5n][Number(selection.jumpBand)])*4096n*d;
 if(ground)y=0n;
 const requestedNumerator={x:(x*b).toString(),y:y.toString()},previous=s.positionRemainderNumerator,emitted={},retained={};for(const axis of ['x','y']){const raw=n(requestedNumerator[axis])+n(previous[axis]),delta=roundPressureRatio(raw,den);emitted[axis]=delta.toString();retained[axis]=(raw-delta*den).toString();}
 if(!ground){y+=n(selection.gravityNumerator)*16n*d;const whole=floor(y,4096n*d),fraction=y-whole*4096n*d;if(whole>=4n&&fraction>=2048n*d)y=16384n*d;}
 return validateMaxImpulseState({...s,velocityNumerator:{x:x.toString(),y:y.toString()},positionRemainderNumerator:retained,step:{...blankStep(),advanced:true,requestedNumerator,previousRemainder:previous,emittedDelta:emitted,retainedRemainder:retained,appliedForceNumerator:{x:(x-oldX).toString(),y:(y-oldY).toString()}}});
}
/** Projection for legacy selector/animation inputs only. Never integrate these
 * approximated registers back into Max velocity or its position remainder. */
export function maxImpulseCompatibility(value){const s=validateMaxImpulseState(value),d=n(s.denominator),qx=roundPressureRatio(n(s.velocityNumerator.x),d),vyUnits=roundPressureRatio(n(s.velocityNumerator.y),16n*d),hx=floor(qx,256n),vy=floor(vyUnits,256n);return freezeGeometry({hx:hx.toString(),hr:(qx-hx*256n).toString(),a:abs(hx).toString(),vy:vy.toString(),vr:(vyUnits-vy*256n).toString(),residualNumerator:{x:(n(s.velocityNumerator.x)-qx*d).toString(),y:(n(s.velocityNumerator.y)-vyUnits*16n*d).toString()}});}
/** Contact is an explicit external constraint; its discarded velocity/remainder
 * is recorded separately from the exact quantization conservation step. */
export function constrainMaxImpulse(value,{hitX=false,hitY=false,grounded=false,ceiling=false}){const s=validateMaxImpulseState(value);if([hitX,hitY,grounded,ceiling].some(v=>typeof v!=='boolean')||ceiling&&!hitY)fail('MAX_IMPULSE_CONTACT_FLAGS');if(!s.active)return s;let x=n(s.velocityNumerator.x),y=n(s.velocityNumerator.y),rx=n(s.positionRemainderNumerator.x),ry=n(s.positionRemainderNumerator.y),resetX=hitX,resetY=hitY||grounded;const beforeX=x,beforeY=y,beforeRx=rx,beforeRy=ry,d=n(s.denominator);
 if(resetX){x=0n;rx=0n;}
 if(grounded){y=0n;ry=0n;}else if(ceiling){const unit=4096n*d,fraction=y-floor(y,unit)*unit;y=unit+fraction;ry=0n;}else if(hitY){y=0n;ry=0n;}
 const reason=resetX&&resetY?'collision-xy':resetX?'collision-x':resetY?'collision-y':'none';return validateMaxImpulseState({...s,velocityNumerator:{x:x.toString(),y:y.toString()},positionRemainderNumerator:{x:rx.toString(),y:ry.toString()},step:{...s.step,resetReason:reason,resetVelocityNumerator:{x:(beforeX-x).toString(),y:(beforeY-y).toString()},resetRemainderNumerator:{x:(beforeRx-rx).toString(),y:(beforeRy-ry).toString()}}});}

/** Explicit game lifecycle reset; never a silent rounding loss. */
export function resetMaxImpulseState(value){const old=validateMaxImpulseState(value),fresh=createMaxImpulseState(old.denominator);return validateMaxImpulseState({...fresh,step:{...blankStep(),previousRemainder:old.positionRemainderNumerator,retainedRemainder:old.positionRemainderNumerator,resetReason:'respawn',resetVelocityNumerator:old.velocityNumerator,resetRemainderNumerator:old.positionRemainderNumerator}});}
/** Initial handoff preserves the source acceleration residue as well as speed. */
export function promoteReferenceMaxImpulse(value,{horizontalQ,verticalUnits}){const s=validateMaxImpulseState(value);if(s.active)return s;const d=n(s.denominator);return validateMaxImpulseState({...s,active:true,velocityNumerator:{x:(n(horizontalQ)*d).toString(),y:(n(verticalUnits)*16n*d).toString()}});}
/** Compare/clamp the true rational vector. Already-sub-bound velocity is retained
 * exactly; above-bound components get ONE final nearest-even target rounding. */
export function dampMaxImpulseVelocity(value,limit,boostFactor){const s=validateMaxImpulseState(value),source=inspectMaxImpulseVelocity(s,boostFactor),l=n(limit);if(l<0n)fail('MAX_IMPULSE_DAMP_LIMIT');const magnitude=max(abs(n(source.numerator.x)),abs(n(source.numerator.y)));if(magnitude<=l*n(source.denominator))return freezeGeometry({state:s,source,ideal:source.nearest,continuation:'retained-exact'});const ideal={x:roundPressureRatio(n(source.numerator.x)*l,magnitude).toString(),y:roundPressureRatio(n(source.numerator.y)*l,magnitude).toString()};return freezeGeometry({state:installMaxImpulse(s,ideal,boostFactor),source,ideal,continuation:'installed-exact'});}
