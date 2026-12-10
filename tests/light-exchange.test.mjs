import {strict as assert} from 'node:assert';
import test from 'node:test';
import {exchangeLighting} from '../spacetimedb/src/world-lighting.mjs';
import {createLightExchange} from '../plate/light-exchange.js';
import {lightRevision} from '../plate/light-revision.js';
import {encodeLightVotes,decodeLightVotes} from '../plate/light-votes.js';
import {publicLighting} from '../edge/world-lighting.mjs';
import {worldSpace} from '../plate/world-landmarks.js';
import {createTutorialMap} from '../plate/tutorial-rooms.js';
import {EngineLessons} from '../tutorial-catalog.js';
import {lightHubCatalog} from '../tools/light-hub-catalog.mjs';

const plate=(id,x=0)=>({id,region:'courtyard',minX:x,maxX:x+2,minZ:0,maxZ:2,floor:0,thickness:3});
function store(){
  const rows=new Map();
  return {id:{find:id=>rows.get(id),update:r=>rows.set(r.id,structuredClone(r))},
    insert:r=>rows.set(r.id,structuredClone(r)),iter:()=>rows.values()};
}
const packed=0x1543;
test('partial saved lighting and offline observations agree on a minority wall, isolated hits, open sky and the directional coverage threshold',async()=>{
  const p=plate('wall'),id=p.id,revision=lightRevision(p),catalog=new Map([[id,p]]),table=store(),saved=new Map();
  const send=(_url,packet)=>exchangeLighting(table,JSON.stringify(packet),10,catalog);
  const target={plateId:id,revision},red=5;
  const ray=d=>[d<3||d>=27?red:0,d===31?red:0,0,d>=26?red:0];
  const packet=(direction)=>({id,revision,cycle:0,direction,ink:ray(direction).reduce((v,n,q)=>v|(n<<(4*q)),0)});
  const seed=send('',{read:[],observations:Array.from({length:24},(_,d)=>packet(d))});
  assert.equal(seed.tiles[0].ink,0);
  assert.equal(seed.tiles[0].evidence,undefined);
  const client=()=>createLightExchange({browser:{localStorage:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)}},
    endpoint:()=>'/api/world/lighting',send,defer:()=>1,cancel:()=>{}});
  const reader=client();reader.see(target);
  const {tiles:[partial]}=await reader.flush();
  assert.ok(partial.evidence.length<=48);reader.dispose();
  const offline=client();offline.setMode('contribute');
  for(let direction=24;direction<32;direction++)assert.ok(offline.observe({...target,direction,quadrants:ray(direction)}));
  const expected=[red,0,0,red];
  assert.deepEqual(offline.lookup(id,revision).quadrants,expected);offline.dispose();
  const resumed=client();resumed.setMode('contribute');
  assert.deepEqual(resumed.lookup(id,revision).quadrants,expected);
  const {tiles:[settled]}=await resumed.flush();
  assert.equal(settled.evidence,undefined);assert.equal(settled.samples,32);
  assert.deepEqual(resumed.lookup(id,revision).quadrants,expected);
  const blank=client();blank.setMode('contribute');
  const fresh={...target,plateId:'offline-only'};
  for(let direction=0;direction<32;direction++)blank.observe({...fresh,direction,quadrants:ray(direction)});
  assert.deepEqual(blank.lookup(fresh.plateId,revision).quadrants,expected);
});

test('optional preview evidence fits 48 characters even for dense or repeatedly verified lighting',()=>{
  for(const count of [0,1,23,24,48]){
    const votes=Uint8Array.from({length:48},(_,i)=>i<count?63-i:0);
    const encoded=encodeLightVotes(votes);
    assert.equal(encoded.length,Math.min(48,count*2));
    assert.deepEqual(decodeLightVotes(encoded),votes);
  }
});

test('every stable courtyard and tutorial receiver resolves at its rendered revision, including spawn and museum exhibits',()=>{
  const table=store();
  const specimens=[...worldSpace.plates.filter(p=>!p.drifting).map(p=>({id:p.id,revision:lightRevision(p)})),
    ...createTutorialMap(EngineLessons).space.plates.map(p=>({id:'engine-tutorial/'+p.id,revision:lightRevision(p,'engine-tutorial')}))];
  for(let i=0;i<specimens.length;i+=24){
    const group=specimens.slice(i,i+24),r=exchangeLighting(table,JSON.stringify({read:group.map(p=>p.id),observations:[]}),10);
    assert.deepEqual(r.missing,[]);assert.deepEqual(r.tiles.map(({id,revision})=>({id,revision})),group);
  }
  const seen=['backup-strats','spiral','spiral-board-1','museum-dark-souls-shrine-court'];
  const observations=seen.map(id=>({...specimens.find(p=>p.id===id),ink:packed,cycle:0,direction:31}));
  const r=exchangeLighting(table,JSON.stringify({read:[],observations}),10);
  assert.equal(r.tiles.length,4);assert.ok(r.tiles.every(t=>t.samples===1 && t.ink===packed));
});

test('moving or repainting a nearby fixed cabinet changes its lighting revision, distant sectors stay reusable',()=>{
  const near=plate('near'),far=plate('distant',50_000),cabinet={id:'game',x:10,y:20,z:4,color:0x551100};
  const source={cellSize:4096,cells:{},chunks:{}};
  const derive=d=>lightHubCatalog([near,far],[],[d],[],source).rows.map(row=>row[4]);
  const original=derive(cabinet),painted=derive({...cabinet,color:0x555588}),moved=derive({...cabinet,x:60});
  assert.notEqual(original[0],painted[0]);assert.notEqual(original[0],moved[0]);
  assert.equal(original[1],painted[1]);assert.equal(original[1],moved[1]);
});

test('direction votes survive retries and revisions and the quest giver directs independent checks',()=>{
  const a=plate('a'),b=plate('b',40),c={...plate('c'),drifting:true};
  const catalog=new Map([a,b,c].map(p=>[p.id,p])),table=store();
  const run=(data,now=100)=>exchangeLighting(table,JSON.stringify({read:[],observations:[],...data}),now,catalog);
  const ask=(ticket,now)=>run({ticket,quest:{x:0,z:0}},now).assignment?.plateId;
  assert.equal(ask('ticket-one'),'a');assert.equal(ask('ticket-two'),'b');
  assert.equal(ask('ticket-three'),undefined);
  const o={id:'a',revision:lightRevision(a),cycle:0,direction:31,ink:packed};
  assert.equal(run({observations:[o,o],ticket:'ticket-one'}).completed,'a');
  assert.equal(run({observations:[o]}).tiles[0].samples,1);
  assert.equal(run({read:['a']}).tiles[0].directions,0x80000000);
  for(let i=0;i<31;i++)run({observations:[{...o,direction:i,ink:i===0?0x9999:packed}]});
  assert.equal(run({read:['a']}).tiles[0].ink,packed);
  assert.equal(run({read:['a']}).tiles[0].directions,0xffffffff);
  assert.equal(ask('ticket-four'),undefined);
  const tomorrow=100+86400001;
  assert.equal(ask('ticket-recheck',tomorrow),'a');
  assert.equal(run({observations:[o]},tomorrow).tiles[0].samples,32);
  assert.equal(run({observations:[{...o,cycle:1}]},tomorrow).tiles[0].samples,33);
  const changed={...b,lightingRevision:'paint-change'};
  catalog.set(b.id,changed);
  assert.equal(ask('changed-sector',tomorrow),'b');
  assert.equal(run({observations:[{...o,id:'b',revision:lightRevision(b)}]},tomorrow).tiles[0].samples,0);
  assert.deepEqual(run({read:['c','absent']}).missing,['c','absent']);
  assert.equal(run({observations:[{...o,ink:0xffff}]}).status,400);
});

test('a lost acknowledgement is retried on restart, and a receive-only client fetches the same two-byte lighting record',async()=>{
  const a=plate('floor'),tiles=store(),catalog=new Map([[a.id,a]]),saved=new Map(),sent=[];
  const storage={getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)};
  const contribution={plateId:a.id,revision:lightRevision(a),direction:0,quadrants:[3,4,5,1]};
  let lose=true;
  const send=async(_url,packet)=>{
    sent.push(packet);
    const data=exchangeLighting(tiles,JSON.stringify(packet),5,catalog);
    if(lose){lose=false;throw Error('lost acknowledgement');}
    return data;
  };
  const client=localStorage=>createLightExchange({browser:{localStorage,crypto},endpoint:()=>'/api/world/lighting',
    send,now:()=>10,defer:()=>1,cancel:()=>{}});
  const first=client(storage);first.setMode('contribute');assert.ok(first.observe(contribution));
  await assert.rejects(first.flush(),/lost acknowledgement/);first.dispose();
  const retry=client(storage);retry.setMode('contribute');await retry.flush();
  assert.deepEqual(sent[0].observations,sent[1].observations);
  assert.equal(retry.lookup(a.id,contribution.revision).samples,1);
  const low=client({getItem:()=>null,setItem(){}});
  assert.equal(low.observe({...contribution,direction:1}),false);
  low.see(contribution);await low.flush();
  assert.deepEqual(sent.at(-1).observations,[]);
  assert.deepEqual(low.lookup(a.id,contribution.revision).quadrants,[3,4,5,1]);
  low.setMode('off');low.see(contribution);await low.flush();assert.equal(sent.length,3);
});

test('the public lighting path forwards only compact JSON packets to the configured game service',async()=>{
  let forwarded;
  const env={MAX_GAME:{async fetch(request){
    forwarded=[new URL(request.url).pathname,await request.json()];
    return Response.json({tiles:[],missing:[]});
  }}};
  const packet={read:['court-link'],observations:[]};
  const make=(origin,body)=>new Request('https://backupstrats.com/api/world/lighting',{
    method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body});
  assert.equal((await publicLighting(make('https://backupstrats.com',JSON.stringify(packet)),env)).status,200);
  assert.deepEqual(forwarded,['/first-party/v1/api/world/lighting',packet]);
  assert.equal((await publicLighting(make('https://other.example','{}'),env)).status,403);
  assert.equal((await publicLighting(make('https://backupstrats.com',' '.repeat(16001)),env)).status,413);
});
