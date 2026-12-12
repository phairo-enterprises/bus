import {encodeComparison} from '../plate/frame-comparison-record.js';
import {decodeSequence} from '../plate/frame-comparison-sequence.js';

export {sample,original,sequence};

function sample(tick=21,index=null,id='sequence-A'){
  const camera={view:'follow',near:.05,far:1500,fov:55,aspect:2,projectionX:1.1,projectionY:1.2,offsetX:0,offsetY:0};
  for(const [i,name] of ['eye','right','up','forward'].entries()){
    for(const [j,axis] of [...'XYZ'].entries())camera[name+axis]=i?Number(i===j+1):tick+j;
  }
  const effective=index===null?{quality:'test'}:{sequenceId:id,sequenceIndex:index,
    sequenceTicks:'21,7,19',sceneSha256:'a'.repeat(64),poseSha256:'b'.repeat(64),replaySource:'native',
    replayMode:'detail',replayRoom:'rat',replayFormat:'wf-plate-scene-1',replayHz:120,replayLayout:'room at tick '+tick};
  return {width:2,height:1,metadata:{capturedAt:'2026-12-12T10:00:00.000Z',tick,mapId:'world-rat',
    environmentRevision:'old revision',titleBuild:'earlier title',plateBuild:'earlier plate',renderer:'fixture',
    camera,configured:{center:15},effective},
    fields:Uint8ClampedArray.of(tick,240,83,255,22,180,54,255),
    sphere:Uint8ClampedArray.of(tick+1,220,90,255,20,198,52,255),
    difference:Uint8ClampedArray.of(1,20,7,255,2,18,2,255)};
}
// A valid proof with whitespace in its manifest cannot be reproduced by
// re-encoding decoded pixels, even if every image and metadata field agrees.
async function original(pair=sample()){
  const encoded=await encodeComparison(pair),old=new DataView(await encoded.slice(0,4).arrayBuffer()).getUint32(0,true);
  const manifest=new TextEncoder().encode(' '+await encoded.slice(36,36+old).text()+'\n');
  const prefix=new DataView(new ArrayBuffer(4));prefix.setUint32(0,manifest.length,true);
  return new Blob([prefix,await crypto.subtle.digest('SHA-256',manifest),manifest,encoded.slice(36+old)],
    {type:'application/x-maxframe'});
}
async function sequence(id){
  return decodeSequence(await Promise.all([21,7,19].map((tick,index)=>original(sample(tick,index,id)))));
}
