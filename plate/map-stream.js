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
// Several consecutive courses ship together. Keep one decoded release so a
// quota failure or a lost connection at the finish cannot strand a runner.
// Only the latest selection may replace it. The game owns its returned copy.
let recentCourses,selection=0;
function findCourse(maps,id){
  const course=Array.isArray(maps) && maps.find(map=>map?.id===id);
  return Array.isArray(course?.platforms) && Array.isArray(course?.spawn) ? course : null;
}
export async function loadCourse(metadata) {
  const ref=MAP_CHUNKS[metadata.chunk];
  if(!ref)throw new Error('Unknown map data');
  const key=JSON.stringify([ref.url,ref.integrity,ref.bytes]),request=++selection;
  const cached=recentCourses?.key===key && findCourse(recentCourses.maps,metadata.id);
  if(cached)return structuredClone(cached);
  const maps=await loadMapChunk(ref),course=findCourse(maps,metadata.id);
  if(!course)throw new Error('Invalid course data');
  if(request===selection)recentCourses={key,maps};
  return structuredClone(course);
}
