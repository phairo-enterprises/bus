import {MAP_CHUNKS,MAP_CATALOG} from './map-catalog.js';
import {readMapResource} from './map-storage.js';
export {MAP_CATALOG};

const pending=new Map();
export async function loadCourse(metadata) {
  const ref=MAP_CHUNKS[metadata.chunk];
  if(!ref)throw new Error('Unknown course data');
  let request=pending.get(ref.url);
  if(!request){
    const controlled=navigator.serviceWorker?.controller?.scriptURL===new URL('/map-stream-worker.js',location.origin).href;
    request=(controlled ? fetch(ref.url+'?v='+encodeURIComponent(ref.integrity)) :
      readMapResource(ref.url,{...ref,chunk:true})).then(async response=>{
        if(!response.ok)throw new Error('Course data is unavailable');
        return response.json();
      });
    pending.set(ref.url,request);
  }
  try {
    const maps=await request, course=maps.find(map=>map.id===metadata.id);
    if(!course || !Array.isArray(course.platforms) || !Array.isArray(course.spawn))throw new Error('Invalid course data');
    return course;
  } finally {if(pending.get(ref.url)===request)pending.delete(ref.url);}
}
