import {MAP_CHUNKS,MAP_CATALOG} from './map-catalog.js';
import {readMapResource,readTerrainChunk} from './map-storage.js';
import {canPrefetchBytes} from './play-budget.js';
export {MAP_CATALOG};
export const canPrefetchCourse=metadata=>canPrefetchBytes(MAP_CHUNKS[metadata.chunk]?.bytes);

const pending=new Map();
export async function loadMapChunk(ref,verifyInPage=false) {
  if(!ref)throw new Error('Unknown map data');
  const key=JSON.stringify([ref.url,ref.integrity,verifyInPage]);
  let request=pending.get(key);
  if(!request){
    if(verifyInPage)request=readTerrainChunk(ref);
    else{
      const controller=navigator.serviceWorker?.controller;
      const controlled=controller && new URL(controller.scriptURL).pathname==='/map-stream-worker.js';
      request=(controlled ? fetch(ref.url+'?v='+encodeURIComponent(ref.integrity)) :
        readMapResource(ref.url,{...ref,chunk:true})).then(response=>{
        if(!response.ok)throw new Error('Course data is unavailable');
        return response.json();
      });
    }
    pending.set(key,request);
  }
  try {
    return await request;
  } finally {if(pending.get(key)===request)pending.delete(key);}
}
export async function loadCourse(metadata) {
  const maps=await loadMapChunk(MAP_CHUNKS[metadata.chunk]), course=maps.find(map=>map.id===metadata.id);
  if(!course || !Array.isArray(course.platforms) || !Array.isArray(course.spawn))throw new Error('Invalid course data');
  return course;
}
