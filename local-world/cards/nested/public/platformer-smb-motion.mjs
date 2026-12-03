/** Independently authored, bounded behavioral adapter from researcher-specified
 * numeric facts. NOT a ROM oracle, full original game, map, or canonical MAX engine.
 * Reference reconstruction commit: 1cc3c92cbbe8cda44903657f3da332688e806a89.
 * Selected only by an explicitly identified reference-derived movement profile. */
import {exactGeometryRecord,geometryInteger,freezeGeometry} from './integer-geometry.mjs';
export const SMB_REFERENCE_GEAR_POLICY='smb-ordinary-rule-binding.v1';
export const SMB_REFERENCE_SCOPE='ordinary-ntsc-reconstruction-movement-candidate.v1';
const fields=['schema','scope','tick','hx','hr','xp','a','face','move','runLatch','runTicks','mode','vy','vr','yp','g','fallG','originY','lastA','allowed'];
const integers=fields.filter(k=>!['schema','scope','mode','lastA'].includes(k));
const fail=message=>{throw new TypeError(message);};
const abs=x=>x<0n?-x:x,min=(a,b)=>a<b?a:b,max=(a,b)=>a>b?a:b;
export function floorDivideReference(n,d){if(typeof n!=='bigint'||typeof d!=='bigint'||d<=0n)fail('SMB_REFERENCE_INTEGER_DIVISION');let q=n/d;if(n%d<0n)q--;return q;}
const mod=(n,d)=>n-floorDivideReference(n,d)*d;
function integer(v){const n=geometryInteger(v);if(abs(n)>(1n<<62n))fail('SMB_REFERENCE_INTEGER_BOUND');return n;}
export function validateSmbReferenceState(input){const s=exactGeometryRecord(input,fields);if(s.schema!=='smb-reference-motion.v1'||s.scope!==SMB_REFERENCE_SCOPE||!['GROUND','JUMP','FALL'].includes(s.mode)||typeof s.lastA!=='boolean')fail('SMB_REFERENCE_STATE_REQUIRED');for(const k of integers)integer(s[k]);
 const bounded=(k,a,b)=>{if(integer(s[k])<a||integer(s[k])>b)fail('SMB_REFERENCE_RANGE:'+k);};
 for(const k of ['hr','vr','a','runLatch','runTicks','g','fallG'])bounded(k,0n,255n);for(const k of ['hx','vy'])bounded(k,-128n,127n);bounded('face',1n,2n);bounded('move',0n,2n);bounded('allowed',0n,3n);bounded('tick',0n,1n<<62n);return freezeGeometry(s);
}
/** Explicit synthetic fixture only; defaults are NOT verified original spawn. */
export function createSmbReferenceState(overrides={}){if(!overrides||typeof overrides!=='object'||Reflect.ownKeys(overrides).some(k=>!fields.includes(k)))fail('SMB_REFERENCE_FIXTURE_FIELDS');return validateSmbReferenceState({schema:'smb-reference-motion.v1',scope:SMB_REFERENCE_SCOPE,tick:'0',hx:'0',hr:'0',xp:'0',a:'0',face:'1',move:'1',runLatch:'0',runTicks:'0',mode:'GROUND',vy:'0',vr:'0',yp:'51200',g:'40',fallG:'40',originY:'200',lastA:false,allowed:'3',...overrides});}
function inputRecord(input){const v=exactGeometryRecord(input,['direction','jump','run']);if(!['none','left','right'].includes(v.direction)||typeof v.jump!=='boolean'||typeof v.run!=='boolean')fail('SMB_REFERENCE_BOUNDED_INPUT');return v;}
function encode(s){return validateSmbReferenceState(Object.fromEntries(fields.map(k=>[k,typeof s[k]==='bigint'?s[k].toString():s[k]])));}
/** Pure selector over the prepared (timer/jump-init complete) reference state.
 * The returned rules are the actual operands used by advance, not display buckets. */
function preparedRules(s,i,direction,jumpBand=null){
 const running=s.mode==='GROUND'?direction===s.move&&(i.run||s.runTicks>0n):s.a>=25n;
 const horizontalRule=running?'run':s.runLatch!==0n||s.a>=33n?'fast-walk':'walk';
 const cap=running?40n:24n,base=running?228n:horizontalRule==='fast-walk'?208n:152n,coefficient=base*(s.face!==s.move?2n:1n);
 const falling=s.mode==='FALL'||s.vy>=0n||(!(i.jump&&s.lastA)&&mod(s.originY-floorDivideReference(s.yp,256n),256n)>=1n);
 const gravity=s.mode==='GROUND'?0n:falling?s.fallG:s.g;
 return freezeGeometry({policyId:SMB_REFERENCE_GEAR_POLICY,horizontalRule,cap:cap.toString(),coefficient:coefficient.toString(),jumpBand,
  nextRunTicks:(s.mode==='GROUND'&&direction===s.move&&i.run?10n:s.runTicks).toString(),gravityNumerator:gravity.toString(),verticalRule:s.mode==='GROUND'?'ground':gravity===s.fallG?'released-or-falling':'ascending',
  context:{mode:s.mode,absoluteSpeedCache:s.a.toString(),face:s.face.toString(),moving:s.move.toString(),runLatch:s.runLatch.toString(),runTicks:s.runTicks.toString(),direction:direction.toString(),runButton:i.run,lastJump:s.lastA,jumpButton:i.jump}});
}
export function selectPreparedSmbReferenceRules(state,input){const s={...validateSmbReferenceState(state)},i=inputRecord(input);for(const k of integers)s[k]=integer(s[k]);return preparedRules(s,i,i.direction==='right'?1n:i.direction==='left'?2n:0n);}
export function validateSmbReferenceSelection(value){const r=exactGeometryRecord(value,['policyId','horizontalRule','cap','coefficient','jumpBand','nextRunTicks','gravityNumerator','verticalRule','context']);if(r.policyId!==SMB_REFERENCE_GEAR_POLICY||!['run','walk','fast-walk'].includes(r.horizontalRule)||!['ground','ascending','released-or-falling'].includes(r.verticalRule)||r.jumpBand!==null&&!['0','1','2','3','4'].includes(r.jumpBand))fail('SMB_REFERENCE_RULE_SELECTION');for(const k of ['cap','coefficient','nextRunTicks','gravityNumerator'])integer(r[k]);r.context=exactGeometryRecord(r.context,['mode','absoluteSpeedCache','face','moving','runLatch','runTicks','direction','runButton','lastJump','jumpButton']);for(const k of ['absoluteSpeedCache','face','moving','runLatch','runTicks','direction'])integer(r.context[k]);for(const k of ['runButton','lastJump','jumpButton'])if(typeof r.context[k]!=='boolean')fail('SMB_REFERENCE_RULE_CONTEXT');if(!['GROUND','JUMP','FALL'].includes(r.context.mode))fail('SMB_REFERENCE_RULE_CONTEXT');return freezeGeometry(r);}
/** Free-motion phase only. Contact must be supplied explicitly afterwards through
 * applySmbReferenceContact; retaining ground is an explicit test boundary, not an
 * implicit collision engine. All state coordinates/residues use BigInt. */
export function advanceSmbReferenceMotion(state,input){const valid=validateSmbReferenceState(state),i=inputRecord(input),s={...valid};for(const k of integers)s[k]=integer(s[k]);const direction=i.direction==='right'?1n:i.direction==='left'?2n:0n;let jumpBand=null;
 if(s.runTicks>0n)s.runTicks--;
 if(i.jump&&!s.lastA&&s.mode==='GROUND'){
  let band=0;for(const threshold of [9n,16n,25n,28n])if(s.a>=threshold)band++;
  jumpBand=String(band);s.vy=[-4n,-4n,-4n,-5n,-5n][band];s.vr=0n;s.yp=floorDivideReference(s.yp,256n)*256n;s.originY=floorDivideReference(s.yp,256n);s.g=[32n,32n,30n,40n,40n][band];s.fallG=[112n,112n,96n,144n,144n][band];s.mode='JUMP';
 }
 const selection=preparedRules(s,i,direction,jumpBand),cap=BigInt(selection.cap),coefficient=BigInt(selection.coefficient);s.runTicks=BigInt(selection.nextRunTicks);
 const friction=()=>{const effective=direction&s.allowed;let accelerationSign;if(effective&1n)accelerationSign=1n;else if(effective&2n)accelerationSign=-1n;else{if(s.hx===0n){s.a=0n;return;}accelerationSign=s.hx>0n?-1n:1n;}
  const raw=s.hx*256n+s.hr+accelerationSign*coefficient;s.hx=floorDivideReference(raw,256n);s.hr=mod(raw,256n);s.hx=accelerationSign>0n?min(s.hx,cap):max(s.hx,-cap);s.a=abs(s.hx);
 };
 if(s.mode==='GROUND'){
  if(s.a>=28n)s.runLatch=s.a;
  else if(i.run||direction!==0n){if(direction===s.move)s.runLatch=0n;else if(s.a<11n){s.move=s.face;s.hx=0n;s.hr=0n;}}
  if(direction!==0n)s.face=direction;friction();s.xp+=16n*s.hx;
 }else{
  s.g=BigInt(selection.gravityNumerator);
  if(direction!==0n)friction();s.xp+=16n*s.hx;
  s.yp+=256n*s.vy+s.vr;const nextVelocity=256n*s.vy+s.vr+s.g;s.vy=floorDivideReference(nextVelocity,256n);s.vr=mod(nextVelocity,256n);
  if(s.vy>=4n&&s.vr>=128n){s.vy=4n;s.vr=0n;}
 }
 if(s.hx>0n)s.move=1n;else if(s.hx<0n)s.move=2n;s.lastA=i.jump;s.tick++;
 return freezeGeometry({state:encode(s),selection:validateSmbReferenceSelection(selection)});
}
/** Explicit bounded contact consequences only. No original contact eligibility,
 * probe geometry, block effects, or simultaneous-player response is asserted. */
export function applySmbReferenceContact(state,event){const s={...validateSmbReferenceState(state)};if(event?.type==='land'){
  const e=exactGeometryRecord(event,['type','pixelY']),y=integer(e.pixelY);if(mod(y,16n)!==0n)fail('SMB_REFERENCE_LANDING_TILE_BOUNDARY');s.yp=(y*256n+mod(integer(s.yp),256n)).toString();s.vy='0';s.vr='0';s.mode='GROUND';
 }else{const e=exactGeometryRecord(event,['type']);if(e.type==='ceiling')s.vy='1';else if(e.type==='no-support'){if(s.mode==='GROUND')s.mode='FALL';}else if(e.type!=='retain')fail('SMB_REFERENCE_CONTACT_TYPE');}
 return validateSmbReferenceState(s);
}
export function serializeSmbReferenceState(state){return JSON.stringify(validateSmbReferenceState(state));}
