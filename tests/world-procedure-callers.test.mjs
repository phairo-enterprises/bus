import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {setImmediate as settle} from 'node:timers/promises';
import {runInNewContext} from 'node:vm';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {createCityAttention} from '../plate/city-attention.js';

const reply=data=>Response.json(JSON.stringify(data));
for(const lost of [true,false]){
  test('a held rejoin isolates a '+(lost?'lost':'late')+' city visit',async t=>{
    const gate=Promise.withResolvers(),timers=new Set(),visits=[];
    const ok=()=>reply({ok:true,scope:'shared',rows:[]});
    const frame=actor=>({actor,app:{room:'world'},tick:1});
    let serial=0,pose;
    const browser={
      location:new URL('http://127.0.0.1:3181'),document:{cookie:''},performance,crypto:{randomUUID:()=>String(++serial)},
      setTimeout(fn,ms){if(ms===0)timers.add(fn);return fn;},clearTimeout(fn){timers.delete(fn);},
      async fetch(url,{body}){
        const name=new URL(url).pathname.split('/').pop();
        if(name==='identity')return Response.json({token:'fixture'});
        const [id,packet,coords]=JSON.parse(body);
        if(name==='world_join'){
          if(coords)pose=JSON.parse(coords);
          return reply({id:packet,courtyardPose:1,admissionPose:pose,frame:frame(pose),catalog:{version:0,linkPlates:[],support:{halo:3,gears:2}}});
        }
        if(name==='world_work_record')return reply({error:'Seat expired',status:401});
        if(name==='world_sync')return reply({accepted:JSON.parse(packet).seq,frame:frame(pose)});
        if(name==='world_axiom_gauge'){visits.push(id);return visits.length===1?gate.promise:ok();}
        assert.equal(name,'world_leave');return reply({ok:true});
      }
    };
    const game=createPlateGame(null);game.start({mode:'play'});
    const world=createWorldPlay(game,()=>null,()=>{},browser);
    async function join(resume=false){
      await world.join('Indigo',{resume,manual:resume});
      const [next]=timers;assert.equal(timers.size,1);timers.delete(next);await next();
      assert.equal(world.status().connection,'connected');
    }
    const attention=createCityAttention({browser,getScope:()=>world.live()?world.plateScope:null,callShared:p=>world.axiomGauge(p)});
    t.after(()=>{attention.close();world.disconnect();});
    await join();
    const origin=world.plateScope;
    assert.ok(origin);
    const result=attention.visit('halo','museum-halo','00000000-0000-4000-8000-000000000001').then(()=>true,()=>false);
    await assert.rejects(world.workRecord({op:'contacts'}),{status:401});
    assert.equal(world.status().mode,'interrupted');await join(true);
    if(lost)gate.reject(TypeError('Lost response'));else gate.resolve(ok());
    assert.deepEqual([await result,visits.length],[false,1]);
    assert.notEqual(world.plateScope,origin);
  });
}

// Exercise the title callbacks with isolated data and inert controls.
const ui=readFileSync(new URL('../plate/plate-ui.js',import.meta.url),'utf8');
const wallet=ui.slice(ui.indexOf('function watchRatRace('),ui.indexOf('function openHost('));
const run={id:'one',level:'lost-heartway',count:8,proof:{},ticks:904};
const claim={completionId:'fixture/one',runId:'one',levelId:run.level,status:'awaiting_reserve'};
const mined={...claim,status:'mined',minedUnits:'4'};
const view={pending:[claim],balance:'718',completedSets:'1',minedSets:'0'};
function panel(){
  const nodes=[],buttons=new Map(),records=new Map();
  const world={live:()=>true,plateScope:{},globEconomy:async()=>view};
  function tex(tag,textContent){
    const node={tag,textContent,append(){},replaceWith(){},isConnected:true};
    nodes.push(node);return node;
  }
  let exchange,opens=0;
  const api=runInNewContext(wallet+'\n;({recordGlobSet,openGlobs})',{
    world,game:{getState:()=>({})},tex,globPracticeFile:null,knownMaps:new Map(),
    openDialog(){opens++;},button(label,click){buttons.set(label,click);return {};},
    creatorCurrencyPanel(call){exchange=call;},toast(){},raceTime:String,globPersonalBest:async()=>null,
    keepGlobSet:async row=>records.set(row.id,row),latestGlobSets:async()=>[...records.values()].slice(-12)
  });
  return {...api,world,nodes,records,buttons,get exchange(){return exchange;},get opens(){return opens;}};
}

test('an old wallet cannot present its balance or collection actions',async()=>{
  const p=panel();p.openGlobs();p.world.plateScope={};await settle();
  assert.equal(p.nodes.some(n=>n.textContent.includes('718')),false);
  assert.equal(p.buttons.has('Collect Gravy Globs'),false);
});

test('currency callbacks cannot refresh or submit again under a different seat',async()=>{
  const p=panel(),gate=Promise.withResolvers(),calls=[];
  p.world.creatorCurrency=packet=>{calls.push(packet);return gate.promise;};
  p.openGlobs();p.buttons.get('Creator currencies and exchange')();
  const prior=p.exchange({action:'view'});p.world.plateScope={};gate.resolve({balances:[]});
  await assert.rejects(prior,/session changed/);
  await assert.rejects(p.exchange({action:'view'}),/session changed/);
  assert.equal(calls.length,1);
});

for(const outcome of ['paid after departure','paid before older proof']){
  test('device history keeps the mining confirmation when '+outcome,async()=>{
    const p=panel(),proof=Promise.withResolvers(),collect=Promise.withResolvers();
    p.world.completeGlobRun=()=>proof.promise;
    p.world.collectGlobSet=()=>collect.promise;
    const recording=p.recordGlobSet(run);await settle();
    p.openGlobs();await settle();
    const payment=p.buttons.get('Collect Gravy Globs')();
    if(outcome==='paid after departure')p.world.plateScope={};
    collect.resolve(mined);await payment;
    assert.equal(p.opens,outcome==='paid after departure'?1:2);
    proof.resolve({...claim,status:'awaiting_human_proof'});await recording;
    assert.equal(p.records.get(run.id).receipt,mined);
  });
}

test('a pending upload keeps its collection even after leaving the recent history list',async()=>{
  const p=panel(),proof=Promise.withResolvers();
  p.world.completeGlobRun=()=>proof.promise;
  p.world.collectGlobSet=async()=>mined;
  const recording=p.recordGlobSet(run);await settle();
  for(let i=0;i<13;i++)p.records.set('other-'+i,{...run,id:'other-'+i,status:'local'});
  p.openGlobs();await settle();
  await p.buttons.get('Collect Gravy Globs')();
  proof.resolve({...claim,status:'awaiting_human_proof'});await recording;
  assert.equal(p.records.get(run.id).receipt,mined);
  assert.equal(p.records.get('other-12').status,'local');
});
