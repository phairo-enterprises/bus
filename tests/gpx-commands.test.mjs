import {createHash} from 'node:crypto';
import {readRouteEntry} from '../plate/traversal-catalog.js';
import {sampleTraversal} from '../plate/vector-traversal.js';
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
function keyboard(toast=assert.fail){
  let page,submit,picker,blob;
  const strokes=[];
  const g={fillRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},fill(){},arc(x,y){strokes.push([x,y]);}};
  globalThis.document={defaultView:{setTimeout:f=>f()},createElement(tag){
    return {style:{},append(){},setAttribute(){},getContext:()=>g,click(){
      if(tag==='input')picker=this;
      if(tag==='a')blob=resolveObjectURL(this.href);
    }};
  }};
  const app=traversalApp({show:p=>page=p,edit:(label,initial,enter)=>submit=enter,toast});
  const press=id=>page.items.find(i=>i.id===id).run();
  return {open:app.run,press,get page(){return page;},get blob(){return blob;},strokes,
    pick(file){press('import');picker.files=[file];picker.onchange();},
    async label(mover='Survey',mode='Walk'){submit(mover);await submit(mode);},enter:value=>submit(value)};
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

const hash=data=>createHash('sha256').update(data).digest('hex');
function unicodeRoute(t){
  const name='Çeşme · 水辺 🗺️';
  const source='<gpx><trk><name>'+name+'</name><trkseg><trkpt lat="4" lon="0"/></trkseg></trk></gpx>\r\n  ';
  const raw=Buffer.from('\uFEFF'+source),digest=hash(raw);
  const tree=node('gpx',[node('trk',[node('name',[],name),node('trkseg',[node('trkpt',[],'',{lat:'4',lon:'0'})])])]);
  t.mock.method(DOMParser.prototype,'parseFromString',(text,type)=>{
    assert.equal(text,source);assert.equal(type,'application/xml');
    return {documentElement:tree};
  });
  const mover='歩行者',mode='À pied',filename='河岸.gpx';
  const key=(mover,mode)=>'gpx:'+hash(JSON.stringify([digest,mover,mode]));
  const row={id:key(mover,mode),mover,mode,digest,filename,source,bytes:Uint8Array.from(raw).buffer,points:1};
  return {name,row,raw,key};
}

test('UTF-8 GPX relabels get distinct references while every export retains BOM, text and line endings',async t=>{
  const {name,row,raw,key}=unicodeRoute(t),k=keyboard();
  for(const mover of [row.mover,'Équipe']){
    await k.open();k.pick(new File([raw],row.filename));await k.label(mover,row.mode);
    const id=key(mover,row.mode),entry=await readRouteEntry('sources',id);
    assert.deepEqual(entry,{id,source:row.source,bytes:row.bytes});
    assert.equal((await readRouteEntry('routes',id)).digest,row.digest);
  }
  await storeTraversal({...row,filename:'renamed.gpx'});
  for(const mover of [row.mover,'Équipe']){
    await k.open();await k.press(key(mover,row.mode));
    assert.ok(k.page.description.includes(mover+' · '+row.mode));
    assert.ok(k.page.description.includes(name));
    k.press('export');assert.deepEqual(Buffer.from(await k.blob.arrayBuffer()),raw);
    k.press('source');assert.equal(k.page.content.textContent,row.source);
  }
  const {source,mode,mover,filename}=row,id=hash(JSON.stringify([source,mover,mode]));
  await storeTraversal({id,source,mode,mover,filename,points:1});
  await k.open();await k.press(id);
  assert.ok(!k.page.items.some(i=>i.id==='export'));
  k.press('source');assert.equal(k.page.content.textContent,source);
});

test('a GPX reference cannot be reopened under changed labels, detached bytes or a missing receipt',async t=>{
  const {row}=unicodeRoute(t),errors=[],k=keyboard(message=>errors.push(message));
  const bytes=new TextEncoder().encode(row.source).buffer;
  const legacy=hash(JSON.stringify([row.source,row.mover,row.mode]));
  const opened=[];
  for(const [caseName,change] of [
    ['mover',{mover:'Other'}],['mode',{mode:'Run'}],
    ['different file',{bytes,digest:hash(new Uint8Array(bytes))}],
    ['missing digest',{bytes,digest:undefined}],
    ['missing receipt',{bytes:undefined,digest:undefined}],
    ['changed legacy label',{id:legacy,bytes:undefined,digest:undefined,mode:'Run'}]
  ]){
    const record={...row,...change};
    await storeTraversal(record);
    await k.open();await k.press(record.id);
    if(k.page.id!=='vector-traversal'||!errors.pop()?.includes('GPX'))opened.push(caseName);
  }
  assert.deepEqual(opened,[]);
});

test('the GPX evidence, immediate export and reopen all use the same input snapshot',async t=>{
  const {row,raw}=unicodeRoute(t),k=keyboard(),file=new File([raw],row.filename);
  const shared=Uint8Array.from(raw),at=raw.indexOf('lon="0"');
  assert.ok(at>=0);
  t.mock.method(file,'arrayBuffer',async()=>shared.buffer);
  await k.open();k.pick(file);
  const saving=k.label(row.mover,row.mode);
  await Promise.resolve();
  shared[at+5]='9'.charCodeAt(0);
  await saving;
  k.press('export');
  assert.deepEqual(Buffer.from(await k.blob.arrayBuffer()),raw);
  assert.deepEqual((await readRouteEntry('sources',row.id)).bytes,row.bytes);
  await k.open();await k.press(row.id);k.press('source');
  assert.equal(k.page.content.textContent,row.source);
});

test('sparse GPX filtering keeps original offsets and rejects nested or unrelated accuracy readings',async t=>{
  const nested=node('accuracyMetres',[node('vertical',[],'3',{},'foreign')],'3',{},'https://backupstrats.com/');
  const track=node('trkseg',[
    node('trkpt',[node('hdop',[],'1')],'',{lat:'4',lon:'179.998'}),
    point('179.999','0'),
    node('trkpt',[node('extensions',[nested])],'',{lat:'4',lon:'179.999'}),
    point('-179.999','1','foreign'),point('-179.998','2.5')
  ]);
  const tree=node('gpx',[node('trk',[track,node('trkseg'),node('trkseg',[point('0','12')])])]);
  t.mock.method(DOMParser.prototype,'parseFromString',()=>({documentElement:tree}));
  const data=parseGpx('sparse fixture',labels),[segment,other]=data.segments;
  assert.equal(data.pointCount,6);assert.equal(data.segments.length,2);
  assert.equal(other.label,'Track · segment 3');
  const original=structuredClone(segment.route);
  const all=projectSegment(segment),kept=projectSegment(segment,3);
  assert.deepEqual(kept.selected,[all.selected[1],all.selected[4]]);
  assert.equal(kept.scale,all.scale);
  assert.deepEqual(segment.route.points.map(p=>p.accuracyMetres),[undefined,0,undefined,undefined,2.5]);
  assert.ok(!('accuracyMetres' in sampleTraversal(segment.route,1,8)));
  const k=keyboard();await k.open();k.pick(new File(['sparse fixture'],'sparse.gpx'));await k.label();
  k.press('accuracy');k.enter('3');
  assert.match(k.page.description,/Point 2 of 5.*\n.*accuracy 0 m/);
  k.press('point');assert.throws(()=>k.enter('3'),/visible point/);k.enter('5');
  assert.match(k.page.description,/Point 5 of 5.*\n.*accuracy 2.5 m/);
  k.press('prev');assert.match(k.page.description,/Point 2 of 5/);
  k.press('next-segment');assert.match(k.page.description,/No matching points/);
  assert.ok(!k.page.items.some(i=>['point','prev','next'].includes(i.id)));
  k.press('clear');assert.match(k.page.description,/Point 1 of 1.*\n.*accuracy 12 m/);
  k.press('prev-segment');k.press('point');k.enter('3');assert.match(k.page.description,/Accuracy unknown/);
  assert.deepEqual(segment.route,original);
});
