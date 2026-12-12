import {library} from './pass-app-library.js';
import {fitPhoneLegs,phoneFitParameters} from './phone-traversal.js';
import {sceneEnvironment} from './scene-environment.js';
import {sha256} from './source-receipt.js';

const unitSize=512;
// The generated revision covers plate-movement and the geometry dependencies.
// Bump this revision for changes to the fitting or continuation algorithm.
// v1 could hash and fit different bytes when the input buffer was reused.
const revision='wf.phone.runner-fit.v2';

// A unit may cross a segment boundary, but a cursor never crosses one.
function* units(segments){
  let remaining=unitSize,parts=[];
  for(const [index,{samples}] of segments.entries()){
    for(let first=1;first<samples.length;){
      const end=Math.min(first+remaining,samples.length);
      parts.push({index,first,end});
      remaining-=end-first;
      first=end;
      if(!remaining){
        yield parts;
        parts=[];
        remaining=unitSize;
      }
    }
  }
  if(parts.length)yield parts;
}

// Structured clone retains signed zero and nonfinite numbers. Plain JSON would
// conflate them with zero and null, including a missing uncertainty reading.
const digest=value=>sha256(JSON.stringify(value,(_,v)=>{
  if(typeof v==='string')return 's:'+v;
  if(typeof v==='number' && !Number.isFinite(v))throw Error('Invalid fit checkpoint number.');
  return Object.is(v,-0)?'-0':v;
}));

function compute(segments,parts,prior){
  return parts.map(({index,first,end})=>
    fitPhoneLegs(segments[index].samples,first,end,first===1?null:prior));
}

async function verified(row,identity,parts,segments){
  if(row?.identity!==identity || !Array.isArray(row.results) || row.results.length!==parts.length)return false;
  for(const [i,{index,first,end}] of parts.entries()){
    const {legs,cursor}=row.results[i]??{};
    if(!Array.isArray(legs)||legs.length!==end-first||!cursor||
       !Number.isSafeInteger(cursor.originIndex)||cursor.originIndex<0||cursor.originIndex>=end||
       !Number.isSafeInteger(cursor.localX)||!Number.isSafeInteger(cursor.localZ)||
       !Number.isFinite(cursor.maxError)||cursor.maxError<0)return false;
    const {samples}=segments[index];
    for(let n=first;n<end;n++){
      const leg=legs[n-first];
      if(leg?.t!==samples[n-1].t || leg.end!==samples[n].t || leg.mode!==samples[n].mode)return false;
    }
  }
  return row.digest===await digest([identity,row.results]);
}

// The catalog owns the exact input bytes. Checkpoints are optional derived
// results, never route evidence. A refused write cannot roll back the source.
export async function fitRetainedPhone(segments,fit,id,current){
  function check(){
    if(!current())throw new DOMException('Traversal closed.','AbortError');
  }
  check();
  const long=fit.count-fit.segments.length>unitSize;
  const dependency=long?await digest([revision,id,phoneFitParameters(),sceneEnvironment('phone-runner-plane')]):null;
  let cursor=null,unit=0,readable=long,writable=long;
  for(const parts of units(segments)){
    check();
    const key=['phone-fit',id,unit++];
    if(parts[0].first===1)cursor=null;
    const identity=long?await digest([dependency,parts,cursor]):null;
    let results;
    if(readable){
      let row;
      try{row=await library('checkpoints',key,undefined,current);}
      catch{readable=writable=false;}
      check();
      // Discard just the damaged unit. A later unit has to match the actual
      // recomputed continuation state before becoming eligible for reuse.
      try{if(await verified(row,identity,parts,segments))results=row.results;}
      catch{/* Unserializable cache entry. Refit from the verified source. */}
    }
    check();
    if(!results){
      results=compute(segments,parts,cursor);
      if(writable){
        const row={identity,results,digest:await digest([identity,results])};
        try{await library('checkpoints',key,()=>row,current);}
        catch{writable=false;}
      }
    }
    check();
    for(const [i,{index}] of parts.entries()){
      const output=fit.segments[index];
      output.legs.push(...results[i].legs);
      cursor=results[i].cursor;
      output.maxError=cursor.maxError;
    }
  }
  return fit;
}
