/** Small pairwise finite receiver operation. It never selects a story outcome
 * from a repaired boolean: the same sweep and overlap evaluator handles both
 * displaced and seated stop poses. All external state remains untouched. */
import {decodeLocalBody,encodeLocalBody,vectorToBits,fp32ToBits} from './fp32-wire.mjs';
import {moveLocalBody} from './motion.mjs';
import {RETURN_REPAIR_T2,RETURN_REPAIR_JAW,RETURN_REPAIR_STOP,RETURN_REPAIR_STOP_PLACEMENTS,RETURN_REPAIR_STROKE} from './return-repair-data.mjs';
import {RETURN_WORKS_PIECE} from './return-works-content.mjs';
const copy=v=>structuredClone(v),need=(v,c)=>{if(!v)throw Error(c);};
const same=(a,b)=>{if(a===null||b===null||typeof a!=='object'||typeof b!=='object')return Object.is(a,b);const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&same(a[k],b[k]));};
function identity(body,expected){need(body.id===expected.id&&body.universeId===expected.universeId&&body.numericProfileId===expected.numericProfileId&&same(encodeLocalBody(body).footprintBits,encodeLocalBody({schema:'experimental-object-local-body.v1',...copy(expected)}).footprintBits),'RETURN_REPAIR_CONTACT_IDENTITY');}
const rect=(body,offset={u:0,v:0})=>({minU:body.position.u+offset.u+body.footprint.minU,maxU:body.position.u+offset.u+body.footprint.maxU,minV:body.position.v+offset.v+body.footprint.minV,maxV:body.position.v+offset.v+body.footprint.maxV});
const bits=r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,fp32ToBits(v)]));
export function evaluateReceiverStroke({pieceBody,jawBody,stopBody,stopPlacement,numeric}){
 const piece=decodeLocalBody(pieceBody),jaw=decodeLocalBody(jawBody),stop=decodeLocalBody(stopBody);
 identity(jaw,RETURN_REPAIR_JAW);identity(stop,RETURN_REPAIR_STOP);
 identity(piece,piece.id===RETURN_WORKS_PIECE.id?RETURN_WORKS_PIECE:RETURN_REPAIR_T2);
 need(['return-works-T1','return-works-T2'].includes(piece.id)&&same(piece.position,{u:0,v:0})&&same(piece.footprint,{minU:-.5,minV:-.5,maxU:.5,maxV:.5}),'RETURN_REPAIR_RECEIVING_PIECE');
 need(same(jaw.position,RETURN_REPAIR_JAW.position)&&same(stop.position,{u:0,v:0}),'RETURN_REPAIR_RECEIVER_NOT_RETRACTED');
 need(Object.hasOwn(RETURN_REPAIR_STOP_PLACEMENTS,stopPlacement),'RETURN_REPAIR_STOP_PLACEMENT');
 need(numeric?.id===jaw.numericProfileId&&typeof numeric.roundNearestSubsubpixel==='function','RETURN_REPAIR_NUMERIC_BINDING');
 const stopRect=rect(stop,RETURN_REPAIR_STOP_PLACEMENTS[stopPlacement]),pieceRect=rect(piece);
 const span={id:stop.id+':receiving-face',a:{u:stopRect.minU,v:stopRect.maxV},b:{u:stopRect.maxU,v:stopRect.maxV}};
 const moved=moveLocalBody(jaw,RETURN_REPAIR_STROKE,{numeric,encounter:{
  staticObject:{id:stop.id,kind:'static-world'},
  project:({actor,delta})=>{const r=rect(actor);return {body:{u:r.minU,v:r.minV,width:r.maxU-r.minU,depth:r.maxV-r.minV},delta:copy(delta),barriers:[copy(span)]};},
  returnDelta:({resolvedDelta})=>copy(resolvedDelta)
 }});
 const jawRect=rect(moved.state),overlapU=Math.min(jawRect.maxU,pieceRect.maxU)-Math.max(jawRect.minU,pieceRect.minU),overlapV=Math.min(jawRect.maxV,pieceRect.maxV)-Math.max(jawRect.minV,pieceRect.minV),contact=overlapU>0&&overlapV>0;
 const resultBody=encodeLocalBody(moved.state);
 return {jawBody:resultBody,condition:contact?'damaged':'intact',receipt:{
  schema:'unselected-receiver-stroke-receipt.v1',pieceId:piece.id,jawId:jaw.id,stopId:stop.id,stopPlacement,
  jawBeforeBits:copy(jawBody.positionBits),jawAfterBits:copy(resultBody.positionBits),requestedDeltaBits:vectorToBits(RETURN_REPAIR_STROKE),acceptedDeltaBits:vectorToBits(moved.receipt.localDelta),
  stoppedByBlock:moved.receipt.hitAxes.includes('v'),hitAxes:[...moved.receipt.hitAxes],pieceRectBits:bits(pieceRect),jawRectBits:bits(jawRect),stopRectBits:bits(stopRect),
  plateContact:contact,overlapUBits:fp32ToBits(Math.max(0,overlapU)),overlapVBits:fp32ToBits(Math.max(0,overlapV)),condition:contact?'damaged':'intact'
 }};
}
