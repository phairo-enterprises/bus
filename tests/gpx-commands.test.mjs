import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import {IDBObjectStore} from 'fake-indexeddb';
import {resolveObjectURL} from 'node:buffer';
import {traversalApp,storeTraversal} from '../plate/traversal-commands.js';
import {parseGpx} from '../plate/route-import-panel.js';
import {projectSegment} from '../plate/gpx-view.js';

const node=(localName,children=[],textContent='',attrs={},namespaceURI=null)=>
  ({localName,children,textContent,namespaceURI,getAttribute:k=>attrs[k]});
const point=(lon,value,ns='https://backupstrats.com/')=>node('trkpt',[
  node('ele',[],'42'),node('extensions',[node('accuracyMetres',[],value,{},ns)])],'',{lat:'4',lon});
const root=node('gpx',[node('trk',[
  node('trkseg',[point('179.999','2'),point('-179.999','10'),point('-179.998','0','foreign')]),
  node('trkseg',[point('0','1')])])]);
globalThis.DOMParser=class{parseFromString(){return {documentElement:root};}};
const labels={mover:'Survey',mode:'Walk'};
function keyboard(){
  let page,submit,picker,blob;
  const strokes=[];
  const g={fillRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},fill(){},arc(x,y){strokes.push([x,y]);}};
  globalThis.document={defaultView:{setTimeout:f=>f()},createElement(tag){
    return {style:{},append(){},setAttribute(){},getContext:()=>g,click(){
      if(tag==='input')picker=this;
      if(tag==='a')blob=resolveObjectURL(this.href);
    }};
  }};
  const app=traversalApp({show:p=>page=p,edit:(label,initial,enter)=>submit=enter,toast:assert.fail});
  const press=id=>page.items.find(i=>i.id===id).run();
  return {open:app.run,press,get page(){return page;},get blob(){return blob;},strokes,
    pick(file){press('import');picker.files=[file];picker.onchange();},
    async label(){submit('Survey');await submit('Walk');},enter:value=>submit(value)};
}
test('east across antimeridian, no invented accuracy or filtered renumbering',()=>{
  const data=parseGpx('fixture',labels);
  assert.equal(data.segments.length,2);
  const seg=data.segments[0],a=projectSegment(seg);
  assert.ok(a.selected[1].x>220 && a.selected[1].x<224);
  assert.deepEqual(projectSegment(seg,3).selected,[a.selected[0]]);
  assert.equal(seg.route.points[2].accuracyMetres,undefined);
  assert.equal(seg.route.points.length,3);
});

test('keyboard reopens exact bytes, shows legacy limitations and isolates segments',async()=>{
  const bytes=Buffer.from('\uFEFF<gpx/>\r\n  ');
  const k=keyboard();await k.open();k.pick(new File([bytes],'source.gpx'));await k.label();
  assert.equal(k.page.id,'traversal-record');
  const start=k.strokes.at(-1);
  k.press('next');assert.notDeepEqual(k.strokes.at(-1),start);
  k.press('accuracy');k.enter('2');assert.match(k.page.description,/1 of 3/);
  k.press('next-segment');assert.match(k.page.description,/segment 2/);
  k.press('source');assert.equal(k.page.content.textContent,'<gpx/>\r\n  ');
  await storeTraversal({...labels,id:'legacy',source:'fixture',points:4,filename:'older.gpx'});
  const again=keyboard();await again.open();await again.press('legacy');
  assert.ok(!again.page.items.some(i=>i.id==='export'));
  await again.open();await again.press(again.page.items.find(i=>i.id.startsWith('gpx:')).id);
  again.press('export');assert.deepEqual(Buffer.from(await again.blob.arrayBuffer()),bytes);
});

test('browser fix survives reload, aborted write and retry, separate import and promotion',async t=>{
  let timestamp=100;
  Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition(resolve){
    resolve({timestamp:++timestamp,coords:{latitude:2,longitude:3,altitude:4,accuracy:5}});
  }}});
  const k=keyboard();await k.open();await k.press('capture');await k.press('sample');
  assert.match(k.page.description,/1 saved · 0 unsaved/);
  const put=IDBObjectStore.prototype.put;
  const fault=t.mock.method(IDBObjectStore.prototype,'put',function(...args){
    const req=put.apply(this,args);req.onsuccess=()=>this.transaction.abort();return req;
  });
  await k.press('sample');assert.match(k.page.description,/1 saved · 1 unsaved/);
  fault.mock.restore();
  const other=keyboard();await other.open();await other.press('capture');
  assert.match(other.page.description,/1 saved · 0 unsaved/);
  await k.press('retry-capture');assert.match(k.page.description,/2 saved · 0 unsaved/);
  await other.press('sample');assert.match(other.page.description,/separate tab/);
  await other.open();other.pick(new File(['fixture'],'import.gpx'));await other.label();
  const again=keyboard();await again.open();await again.press('capture');
  assert.match(again.page.description,/2 saved · 0 unsaved/);
  again.press('save');await again.label();again.press('export');
  assert.match(await again.blob.text(),/<ele>4<\/ele>.*00:00:00.101Z.*accuracyMetres>5.*00:00:00.102Z/);
  await again.open();await again.press('capture');assert.match(again.page.description,/0 saved · 0 unsaved/);
});

test('captured coordinates, elevations and accuracy use exact GPX decimals even close to zero',async()=>{
  const fixes=[
    {timestamp:1600000000011,coords:{latitude:1.5e-7,longitude:179.999999,altitude:-3e-7,accuracy:2.5}},
    {timestamp:1600000000311,coords:{latitude:-1e-8,longitude:-179.999999,altitude:null,accuracy:null}},
    {timestamp:1600000000511,coords:{latitude:0,longitude:-179.999995,altitude:5.125,accuracy:8e-7}}
  ];
  let index=0;
  Object.defineProperty(navigator,'geolocation',{configurable:true,value:{
    getCurrentPosition:resolve=>resolve(fixes[index++])
  }});
  const k=keyboard();await k.open();await k.press('capture');
  for(const fix of fixes)await k.press('sample');
  k.press('save');await k.label();k.press('export');
  const xml=await k.blob.text();
  assert.ok(xml.includes('lat="0.00000015" lon="179.999999"><ele>-0.0000003</ele>'));
  assert.ok(xml.includes('lat="-0.00000001" lon="-179.999999"><time>2020-09-13T12:26:40.311Z</time></trkpt>'));
  assert.ok(xml.includes('<max:accuracyMetres>0.0000008</max:accuracyMetres>'));
});
