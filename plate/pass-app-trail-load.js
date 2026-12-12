import {readDriveObservations,readObservationWindow} from './pass-app-observations.js';
import {readDrivingPages} from './comma-replay-client.js';
import {MAX_CHUNK_SAMPLES} from './comma-trail-store.js';

export const rangeThreshold=4*MAX_CHUNK_SAMPLES;
export const longSegment=({observed,replay})=>Math.max(observed?.count??0,replay?.next??0)>rangeThreshold;

export async function readSavedDrive({observed,replay},signal,visit,range){
  function checkOpen(){
    signal?.throwIfAborted();
    if(visit && !visit())throw new DOMException('Saved-drive page closed.','AbortError');
  }
  const {trip,segment}=observed??replay;
  if(range){
    checkOpen();
    if(!observed){
      // Never turn an interior page into a new seed. Read an aligned window
      // through the existing replay chain verifier, including the predecessor.
      const offset=range.offset??0,last=replay.next-1;
      if(!Number.isSafeInteger(offset)||offset<0||offset>last)throw Error('Fitted offset outside the retained segment.');
      const start=Math.floor(offset/MAX_CHUNK_SAMPLES)*MAX_CHUNK_SAMPLES;
      const count=Math.min(MAX_CHUNK_SAMPLES,replay.next-start);
      const replayPages=await readDrivingPages(trip,segment,start,count);
      checkOpen();
      return {observationRows:[],replayPages,window:{fitted:true,start,end:start+count-1,
        first:0,last,total:replay.next,offset}};
    }
    const {offset=observed.firstIndex,reverse=false,exact=false}=range;
    if(!Number.isSafeInteger(offset) || offset<observed.firstIndex || offset>observed.lastIndex)
      throw Error('Observation offset outside the retained segment.');
    const observationRows=await readObservationWindow(observed,offset,reverse,MAX_CHUNK_SAMPLES,checkOpen);
    checkOpen();
    if(!observationRows.length || exact && (reverse?observationRows.at(-1):observationRows[0]).index!==offset)
      throw Error('No original observation at offset '+offset+'.');
    return {observationRows,replayPages:[],window:{start:observationRows[0].index,end:observationRows.at(-1).index,
      first:observed.firstIndex,last:observed.lastIndex,total:observed.count}};
  }
  const replayPages=[], observationRows=[];
  let replayError;
  // Reading an older replay first migrates the source observations into the independent store.
  try{
    for(let start=0;start<(replay?.next??0);start+=MAX_CHUNK_SAMPLES){
      checkOpen();
      const count=Math.min(MAX_CHUNK_SAMPLES,replay.next-start);
      const pages=await readDrivingPages(trip,segment,start,count);
      replayPages.push(...pages);
    }
  }catch(error){
    checkOpen();
    replayPages.length=0;
    replayError=error;
  }

  // Query by key after the last actual row. Sparse offsets need no empty-window scans.
  const migratedEnd=(replay?.replayNext??0)<(replay?.next??0)?replay.next:0;
  const lastIndex=Math.max(observed?.lastIndex??-1,migratedEnd-1);
  let index=migratedEnd?0:(observed?.firstIndex??0);
  while(index<=lastIndex){
    checkOpen();
    const batch=await readDriveObservations(trip,segment,index,lastIndex-index+1,MAX_CHUNK_SAMPLES);
    observationRows.push(...batch);
    if(batch.length<MAX_CHUNK_SAMPLES)break;
    index=batch.at(-1).index+1;
  }
  checkOpen();
  if(replayError && !observationRows.length)throw replayError;
  return {observationRows,replayPages,replayError:replayError?.message};
}
