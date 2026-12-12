import {MAP_CHUNKS,MAP_CATALOG} from './map-catalog.js';
import {readMapResource} from './map-storage.js';
import {canPrefetchBytes} from './play-budget.js';
export {MAP_CATALOG};
export const canPrefetchCourse=metadata=>canPrefetchBytes(MAP_CHUNKS[metadata.chunk]?.bytes);

const pending=new Map();
export async function loadMapChunk(ref,verifyInPage=false) {
  if(!ref)throw new Error('Unknown map data');
  let request=pending.get(ref.url);
  if(!request){
    const controller=navigator.serviceWorker?.controller;
    const controlled=controller && new URL(controller.scriptURL).pathname==='/map-stream-worker.js';
    request=(controlled && !verifyInPage ? fetch(ref.url+'?v='+encodeURIComponent(ref.integrity)) :
      readMapResource(ref.url,{...ref,chunk:true},verifyInPage,{earlyChunk:verifyInPage})).then(async response=>{
        if(!response.ok)throw new Error('Course data is unavailable');
        return response.json();
      });
    pending.set(ref.url,request);
  }
  try {
    return await request;
  } finally {if(pending.get(ref.url)===request)pending.delete(ref.url);}
}
export async function loadCourse(metadata) {
  const maps=await loadMapChunk(MAP_CHUNKS[metadata.chunk]), course=maps.find(map=>map.id===metadata.id);
  if(!course || !Array.isArray(course.platforms) || !Array.isArray(course.spawn))throw new Error('Invalid course data');
  return course;
}
