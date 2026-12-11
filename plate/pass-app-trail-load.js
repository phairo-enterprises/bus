import {readDriveObservations} from './pass-app-observations.js';
import {readDrivingPages} from './comma-replay-client.js';
import {MAX_CHUNK_SAMPLES} from './comma-trail-store.js';

export async function readSavedDrive({observed,replay},signal,visit){
  function checkOpen(){
    signal?.throwIfAborted();
    if(visit && !visit())throw new DOMException('Saved-drive page closed.','AbortError');
  }
  const {trip,segment}=observed??replay;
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
