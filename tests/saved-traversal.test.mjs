import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import {storeTraversal, traversalApp} from '../plate/traversal-commands.js';

test('the route keyboard reopens retained route metadata with an independent, unmodified GPX source',async()=>{
  const source='<gpx><trk><trkseg><trkpt lat="1" lon="2"><time>2020-01-01T00:00:00Z</time></trkpt></trkseg></trk></gpx>';
  const row={id:'track-digest',source,mover:'Survey',mode:'walk',filename:'survey.gpx',savedAt:1,points:1,metres:0};
  await storeTraversal(row);
  await storeTraversal(row);
  const independent=await new Promise((resolve,reject)=>{
    const request=indexedDB.open('max-vector-traversal',1);
    request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
  });
  const read=store=>new Promise((resolve,reject)=>{
    const request=independent.transaction(store).objectStore(store).getAll();
    request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
  });
  assert.deepEqual(await read('sources'),[{id:row.id,source}]);
  assert.equal((await read('routes')).length,1);
  independent.close();
  let shown;
  await traversalApp({show:page=>{shown=page;}}).run();
  assert.equal(shown.id,'vector-traversal');
  assert.equal(shown.items.filter(item=>item.id===row.id).length,1);
  assert.match(shown.items.at(-1).label,/survey.gpx/);
});
