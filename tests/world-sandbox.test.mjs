import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldSandbox} from '../plate/world-sandbox.js';
import {courtyardCadence} from '../plate/courtyard-cadence.js';
import {platesAtFixed} from '../plate/tectonic-plates.js';
import {sessionActorViews} from '../plate/session-badges.js';

function device(){
  const data=new Map([['max.sandbox.v1.seed','318']]);
  return {localStorage:{getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)}};
}

test('meal trade funds persistent walkable plates and pauses during shared play',async()=>{
  const browser=device(),sandbox=createWorldSandbox(browser),population=sandbox.population;
  const game=createPlateGame(null),{map,actor}=game.start({mode:'play'});
  try{
    sandbox.housing.attach(map);
    population.setResidents(sandbox.housing.view().residents);
    population.view(map,actor);
    population.elapsed(108000);
    await new Promise(done=>setImmediate(done));
    sandbox.step(map,null,256);
    const summary=population.market(),plots=sandbox.housing.view().fundedPlots;
    assert.ok(summary.trades>summary.purchases && summary.purchases>plots.length);
    assert.ok(plots.length>0 && plots.length<=7);
    assert.ok(plots.every(p=>[...platesAtFixed(map,p.x,p.z,1)].some(s=>s.id===p.id && s.floor===p.floor)));
    sandbox.setOnline(true);population.elapsed(48000);
    assert.deepEqual(population.market(),summary);
    const saved=JSON.parse(browser.localStorage.getItem('max.sandbox.v1.residentMarket'));
    const wallets=Object.values(saved.balances);
    assert.ok(wallets.every(v=>Number.isInteger(v)&&v>=0));
    assert.equal(wallets.reduce((a,b)=>a+b,0)+10*(1000-wallets.length)+saved.reserve,10000);
    sandbox.setOnline(false);
    const reopened=createWorldSandbox(browser);
    try{assert.deepEqual(reopened.population.market(),summary);}
    finally{reopened.housing.destroy();}
  }finally{sandbox.housing.destroy();game.destroy();}
});

test('an oversized courtyard roster keeps the nearest 99 other human identities and 1000 bot positions',()=>{
  const pos=x=>({x,y:0,z:0}),frame={actor:pos(0),app:{room:'world'}};
  const group=(kind,n)=>Array.from({length:n},(_,i)=>({...pos(n-i),kind,id:kind+i,name:kind+i}));
  const seen=sessionActorViews(frame,[...group('bot',1150),...group('player',250)],(_,p)=>p);
  assert.equal(seen.length,1099);
  assert.equal(Math.max(...seen.filter(p=>p.kind==='player').map(p=>p.x)),99);
  assert.equal(Math.max(...seen.filter(p=>p.kind==='bot').map(p=>p.x)),1000);
  assert.ok(seen.every(p=>p.name===p.id));
});

test('two device seeds return to the same hosted bot paths and preserve each private route clock',()=>{
  const left=device(),right=device();
  right.localStorage.setItem('max.sandbox.v1.seed','957');
  const sims=[left,right].map(create=>createWorldSandbox(create));
  const game=createPlateGame(null),{map,actor}=game.start({mode:'play'});
  try{
    const local=sims.map((s,i)=>{
      s.population.view(map,actor);s.population.elapsed(55+i);
      return s.population.counts().clock;
    });
    const frame={version:1,seed:318,tick:87654321};
    for(const s of sims)s.setOnline(true);
    const snapshots=sims.map(s=>s.populationForFrame(frame,frame.tick).view(map,actor));
    assert.ok(snapshots[0].length>0);
    assert.deepEqual(snapshots[0],snapshots[1]);
    for(const [i,s] of sims.entries()){
      s.setOnline(false);
      assert.equal(s.populationForFrame(null,0),s.population);
      assert.equal(s.population.counts().clock,local[i]);
    }
  }finally{for(const s of sims)s.housing.destroy();game.destroy();}
});

test('the resident register follows hosted, missing and resumed population samples',()=>{
  const sandbox=createWorldSandbox(device()),local=sandbox.population;
  const game=createPlateGame(null),{map,actor}=game.start({mode:'play'});
  try{
    local.view(map,actor);
    const wallet=local.economy(),privateMeal=local.residentDining('bot',736);
    const receipt={version:1,seed:123,tick:800};
    sandbox.setOnline(true);
    for(const sample of [null,receipt,null,receipt,{...receipt,version:2},receipt]){
      const drawn=sandbox.populationForFrame(sample,sample?.tick);
      const nearby=drawn.view(map,actor);
      assert.equal(sandbox.visiblePopulation,drawn);
      if(sample===receipt){
        const diner=nearby.find(p=>p.bot && p.dining?.activity==='Eating');
        assert.ok(diner,'a visible hosted diner is eating');
        assert.equal(diner.dining.activity,'Eating');
        assert.deepEqual(sandbox.visiblePopulation.residentDining('bot',diner.ordinal),diner.dining);
        assert.notDeepEqual(diner.dining,local.residentDining('bot',diner.ordinal));
      }else assert.equal(drawn,local);
    }
    // A held or corrected receipt still supplies the routes drawn at that tick.
    for(const tick of [920,920,800]){
      const drawn=sandbox.populationForFrame(receipt,tick);
      drawn.view(map,actor);
      assert.equal(sandbox.visiblePopulation,drawn);
      assert.equal(drawn.counts().clock,tick);
    }
    sandbox.setOnline(false);
    assert.equal(sandbox.visiblePopulation,local);
    assert.deepEqual(local.residentDining('bot',736),privateMeal);
    assert.deepEqual(local.economy(),wallet);
  }finally{sandbox.housing.destroy();game.destroy();}
});

test('residents at the public spawn yield to a visiting player and fill the vacancy after departure',()=>{
  const sandbox=createWorldSandbox(device());
  const game=createPlateGame(null,{stepSandbox:sandbox.step}),{map,actor}=game.start({mode:'play'});
  let previous=new Set(),rapidReturns=0,arrivals=0,lastArrival=-Infinity;
  const lastSeen=new Map();
  try{
    sandbox.housing.attach(map);
    for(let t=0;t<=1200;t+=4){
      if(t)game.step(4);
      sandbox.population.setResidents(sandbox.housing.view().residents);
      const peer={id:'visitor',kind:'player',x:actor.x+800,y:actor.y,z:actor.z};
      const peers=t>=360 && t<720?[peer]:[];
      const visible=new Set(sandbox.population.view(map,actor,peers).map(p=>p.id));
      assert.ok(visible.size+peers.length<=4);
      if(t===0 || t===1200)assert.equal(visible.size,4);
      if(t===360)assert.equal(visible.size,3);
      for(const id of visible){
        if(t && !previous.has(id)){
          arrivals++;
          assert.ok(t-lastArrival>=240,'arrivals should be spaced at the stationary spawn');
          lastArrival=t;
          if(t-lastSeen.get(id)<120)rapidReturns++;
        }
        lastSeen.set(id,t);
      }
      previous=visible;
    }
    assert.ok(arrivals>0 && arrivals<=5,'residents can leave and arrive individually');
    assert.equal(rapidReturns,0);
  }finally{sandbox.housing.destroy();game.destroy();}
});

test('two visible household residents can pass each other without blinking out',()=>{
  const sandbox=createWorldSandbox(device()),game=createPlateGame(null);
  const {map,actor}=game.start({mode:'play'}),population=sandbox.population;
  try{
    const [first,second]=population.view(map,actor).filter(body=>body.bot);
    for(const offset of [-48,-24,-12,0,12,24,48]){
      const center={x:actor.x+160,y:actor.y,z:actor.z};
      population.setResidents([
        {...first,...center,z:center.z+offset},
        {...second,...center,z:center.z-offset}
      ]);
      const bodies=population.view(map,actor);
      for(const resident of [first,second])assert.ok(bodies.some(body=>body.id===resident.id));
    }
  }finally{sandbox.housing.destroy();game.destroy();}
});

test('in-place seat edits replace covered slots while pose and order changes retain membership',()=>{
  const sandbox=createWorldSandbox(device()),population=sandbox.population,game=createPlateGame(null);
  const {map,actor}=game.start({mode:'play'});
  try{
    const visitor={...actor,id:'visitor',kind:'player'},seats=[visitor,{...actor,id:'member',kind:'strawman'}];
    const occupied=()=>{
      population.view(map,actor,seats);
      return Array.from({length:99},(_,i)=>i+1).filter(i=>!population.residentDining('human',i));
    };
    const before=occupied();assert.equal(before.length,2);
    visitor.x+=128;seats.reverse();assert.deepEqual(occupied(),before);
    visitor.id='alternate';assert.notDeepEqual(occupied(),before);
    visitor.kind='bot';assert.equal(occupied().length,1);assert.equal(population.counts().networkBots,1);
    visitor.kind='plate';assert.equal(occupied().length,1);assert.equal(population.counts().networkBots,0);
    seats.length=0;assert.deepEqual(occupied(),[]);
  }finally{sandbox.housing.destroy();game.destroy();}
});

test('a changed route index, remote readers and relocated households refresh in the current cell',()=>{
  const sandbox=createWorldSandbox(device()),population=sandbox.population,game=createPlateGame(null);
  const {map,actor}=game.start({mode:'play'});
  try{
    assert.ok(population.view(map,actor).length);
    const eye={...actor,lookX:0,lookY:0,lookZ:1,fov:76},remote={...eye,x:1000000,z:1000000};
    assert.deepEqual(population.scoped(remote),[]);
    const reader={readerId:'sandbox-B0999',phase:'reading',position:{x:remote.x,y:remote.y,z:remote.z+80}};
    population.setNewsReaders([reader]);
    assert.deepEqual(population.scoped(remote).map(p=>p.id),[reader.readerId]);
    population.setNewsReaders([]);
    const resident={id:'sandbox-B0753',ordinal:752,x:remote.x,y:remote.y,z:remote.z+160};
    population.setResidents([resident]);
    assert.deepEqual(population.scoped(remote).map(p=>p.id),[resident.id]);
    population.setResidents([]);assert.deepEqual(population.scoped(remote),[]);
    assert.ok(population.scoped(eye).length);
    const empty={...map,space:{...map.space,populationSites:[]}};
    assert.deepEqual(population.view(empty,actor),[]);
    assert.ok(population.view(map,actor).length);
  }finally{sandbox.housing.destroy();game.destroy();}
});

test('the spawn also sees individual route bodies through the donut and outside it',()=>{
  const sandbox=createWorldSandbox(device()),game=createPlateGame(null);
  try{
    const {map,actor}=game.start({mode:'play'}),population=sandbox.population;
    const local=population.view(map,actor);
    const witnesses=population.counts().nearbyBots;
    const bodies=population.distant(actor);
    const distance=p=>Math.hypot(p.x-actor.x,p.y-actor.y,p.z-actor.z)/29;
    assert.ok(bodies.some(p=>distance(p)>=16 && distance(p)<29));
    assert.ok(bodies.some(p=>distance(p)>31));
    assert.ok(bodies.every(p=>p.approximate && !local.some(l=>l.id===p.id)));
    assert.equal(new Set(bodies.map(p=>p.id)).size,bodies.length);
    assert.deepEqual(population.counts().nearbyBots,witnesses);
    const walker=bodies.find(p=>p.farMotion?.status==='walking');
    assert.ok(walker);
    population.elapsed(8);
    const later=population.distant(actor);
    assert.ok(later.some(p=>bodies.some(b=>b.id===p.id && (b.x!==p.x || b.z!==p.z))));
    const same=later.find(p=>p.id===walker.id);
    assert.equal(same.farMotion,walker.farMotion);
    assert.equal(same.farClock-walker.farClock,8);
  }finally{sandbox.housing.destroy();game.destroy();}
});

test('stationary courtyard coasts while local inhabitants walk and refreshes immediately for a moving shared peer',()=>{
  const sandbox=createWorldSandbox(device());
  const game=createPlateGame(null,{mobilePlates:sandbox.mobile});
  const state=game.start({mode:'play'});
  const interval=courtyardCadence();
  const shared={...state.actor,id:'visitor',kind:'player'};
  function scene(peer){
    const locals=sandbox.population.view(state.map,state.actor,[peer]);
    return {...state,peers:[peer,...locals]};
  }
  const before=scene(shared);
  assert.equal(interval(0,before,[0,0],[]),0);
  game.step(60);
  const after=scene(shared);
  assert.ok(after.peers.length>1);
  assert.notDeepEqual(after.peers.slice(1),before.peers.slice(1));
  assert.ok(interval(500,after,[0,0],[])>0);
  assert.equal(interval(501,scene({...shared,x:shared.x+1}),[0,0],[]),0);
  game.destroy();
});

test('local slots yield to covered peers; observations and paid discoveries survive reopening',async()=>{
  const browser=device(),s=createWorldSandbox(browser),p=s.population;
  const game=createPlateGame(null,{mobilePlates:s.mobile});
  const {map,actor}=game.start({mode:'play'});
  const near=p.view(map,actor);
  assert.equal(near.length,4);
  assert.ok(near.every(e=>e.approximate && Math.hypot(e.x-actor.x,e.y-actor.y,e.z-actor.z)>=100));
  assert.equal(p.counts().localPeople,99);assert.equal(p.counts().localBots,1000);
  const bot=near.find(e=>e.bot).ordinal;
  await p.transact(bot,0,true);
  const b=p.briefing(bot);
  const owner=(Number(b.clue.match(/register (\d+)/)[1])-1)*10+Number(b.trace.match(/signature (\d+)/)[1])-1;
  await p.transact(bot,owner,false);await p.transact(bot,owner,false);
  assert.equal(p.economy().revealed,1);
  assert.equal(p.economy().locked,10);assert.equal(p.economy().credits,10);
  const real=Array.from({length:8},(_,i)=>({...actor,id:'server-'+i,kind:'player'}));
  assert.deepEqual(p.view(map,actor,real),[]);
  assert.equal(1+p.counts().localPeople+p.counts().networkPeople,100);
  assert.equal(p.counts().localPeople,91);
  p.view(map,actor,[{...actor,id:'server-bot',kind:'bot'}]);assert.equal(p.counts().localBots,999);
  game.step(1200);p.checkpoint();await Promise.resolve();
  const loaded=createWorldSandbox(browser).population;
  assert.equal(loaded.economy().receipts.length,2);
  assert.equal(loaded.economy().tasks,1);
  assert.equal(loaded.economy().survey.price,1);
  assert.equal(loaded.counts().clock,1200);
});

test('the fast mobile slab carries its rider; equal-mass duels and heavier impacts change actual bodies',()=>{
  const browser=device(),s=createWorldSandbox(browser),game=createPlateGame(null,{mobilePlates:s.mobile});
  const {map}=game.start({mode:'play'});s.mobile.attach(map);
  const p=s.mobile.bodies[0];game.placeActor({x:p.x,y:p.floor,z:p.z});
  const before=p.x;game.step();
  assert.equal(game.getState().actor.x,p.x);
  assert.ok(Math.abs(p.x-before)>2.25);
  assert.ok([...platesAtFixed(map,p.x,p.z,1)].some(s=>s.id===p.id));
  game.step(299);const stats=s.mobile.counts();
  assert.ok(stats.duels>0 && stats.impacts>0);
  assert.equal(s.mobile.bodies.find(p=>p.id==='tug').hp,100);
  assert.equal(s.mobile.bodies.find(p=>p.id==='skiff-3').hp,0);
  assert.equal(map.space.plates[0].minX,-24);
  s.mobile.checkpoint();
  const again=createWorldSandbox(browser);again.mobile.attach(map);
  assert.deepEqual(again.mobile.counts(),stats);
  assert.equal(again.mobile.bodies.find(p=>p.id==='skiff-3').hp,0);
});
