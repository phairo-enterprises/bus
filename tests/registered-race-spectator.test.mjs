import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as drain} from 'node:timers/promises';
import {raceSpectatorPanel,localRaceSnapshot} from '../plate/race-spectator-panel.js';

const start={x:-3241,y:25827,z:-236241},finish={x:-437448,y:0,z:1147310};
const gates=[{x:-191862,y:0,z:165000},{x:-145828,y:0,z:579414},{x:-437448,y:0,z:993828}];
const racer=(p,i=0)=>({...p,id:'local-'+i,name:'Runner '+i,rank:i+1,band:'front',gate:0,sampledTick:1});
const sample=(racers=[],points=gates)=>({registered:true,landmarks:{start,finish,gates:points},racers});

async function panel(t,frame,local=true){
  let reads=0;
  const circles=[],lines=[],labels=[];
  let from,to;
  const context={setTransform(){circles.length=lines.length=labels.length=0;},fillRect(){},
    beginPath(){from=to=null;},arc(x,y,r){circles.push([x,y,r]);},fill(){},
    moveTo(x,y){from=[x,y];},lineTo(x,y){to=[x,y];},stroke(){if(to)lines.push([from,to]);},
    fillText(text){labels.push(text);},strokeText(){}};
  const browser={document:{hidden:false,addEventListener(){},removeEventListener(){},
    createElement:tag=>({tagName:tag.toUpperCase(),children:[],clientWidth:480,getContext:()=>context,setAttribute(){},focus(){},
      replaceChildren(...items){this.children=items;},
      append(...items){this.children.push(...items);},appendChild(item){this.children.push(item);return item;}})},
    setTimeout:()=>1,clearTimeout(){}};
  const viewer=raceSpectatorPanel({browser,local,read:()=>{reads++;return frame;}});
  t.after(()=>viewer.stop());
  viewer.start();await drain();
  const [,status,nav,standings]=viewer.root.children;
  const capture=()=>structuredClone({circles,lines,labels});
  function select(i){nav.children[i].onclick();assert.equal(reads,1);return capture();}
  return {atStart:capture(),atFinish:select(1),back:select(0),status:status.textContent,standings};
}

test('a registered local race retains measured landmarks with zero or 100 published positions',async t=>{
  for(const count of [0,100]){
    const data=sample(Array.from({length:count},(_,i)=>racer(start,i))),copy=structuredClone(data);
    const frame=localRaceSnapshot(data);
    assert.deepEqual(frame,{version:1,room:'rat',registered:true,population:count,pollAfterMs:1000,
      landmarks:data.landmarks,racers:data.racers});
    const result=await panel(t,frame);
    assert.equal(result.atStart.circles.length,count);
    assert.equal(result.standings.hidden,count===0);
    assert.equal(result.standings.children[1].tagName,'UL');
    assert.equal(result.standings.children[1].children.length,count);
    assert.deepEqual(result.standings.children[1].children.map(row=>row.textContent),
      data.racers.map(r=>r.name+' · Gate '+r.gate+'/'+gates.length));
    assert.deepEqual(result.back,result.atStart);
    assert.deepEqual(data,copy);
  }
});

test('all three signed coordinates translate together at both ends, including gate heights',async t=>{
  const nearby={x:start.x+1200,y:start.y-300,z:start.z+3600};
  const data=sample([racer(start),racer(finish,1)],[nearby,...gates.slice(1)]);
  const base=await panel(t,localRaceSnapshot(data));
  const move=p=>({...p,x:p.x-310000,y:p.y-99000,z:p.z+1120037});
  const next=await panel(t,localRaceSnapshot({registered:true,racers:data.racers.map(move),landmarks:{
    start:move(start),finish:move(finish),gates:data.landmarks.gates.map(move)}}));
  assert.deepEqual(base.atStart,next.atStart);
  assert.deepEqual(base.atFinish,next.atFinish);
  // Local snapshot order is a slot assignment, not an observed place.
  assert.ok(base.atStart.labels.includes('Runner 0'));
  assert.ok(base.atFinish.labels.includes('Runner 1'));
  assert.ok([...base.atStart.labels,...base.atFinish.labels].every(text=>!/^#\d+ /.test(text)));
  assert.notDeepEqual(base.atStart.lines,base.atFinish.lines);
  const high=structuredClone(data);
  high.landmarks.gates[0].y+=800;
  const raised=await panel(t,localRaceSnapshot(high));
  assert.notDeepEqual(raised.atStart.lines,base.atStart.lines);
  assert.deepEqual(raised.atStart.circles,base.atStart.circles);
  high.racers[0].y+=300;
  const moved=await panel(t,localRaceSnapshot(high));
  assert.notDeepEqual(moved.atStart.circles,raised.atStart.circles);
  assert.deepEqual(moved.atStart.lines,raised.atStart.lines);
});

test('single-racer and online diagrams keep the original room, with no registered feed fallback',async t=>{
  const solo=racer({x:0,y:0,z:0});
  const old=localRaceSnapshot(solo);
  assert.deepEqual(old,{version:1,room:'rat',pollAfterMs:1000,population:1,racers:[solo],
    landmarks:{start:{x:0,z:0},finish:{x:0,z:12000}}});
  assert.equal(localRaceSnapshot(null).population,0);
  const a=await panel(t,old),b=await panel(t,{...old,registered:true},false);
  assert.equal(b.standings.children[1].tagName,'OL');
  assert.ok(b.atStart.labels.includes('#1 Runner 0'));
  assert.deepEqual(a.atStart,b.atStart);assert.deepEqual(a.atFinish,b.atFinish);
  assert.equal(a.atStart.circles.length,1);
  assert.ok(a.atStart.lines.length>50);
  for(const p of [undefined,{x:1,y:2.5,z:3},{x:1,z:3},{x:1,y:2,z:NaN}]){
    assert.equal(localRaceSnapshot(sample([], [p,...gates.slice(1)])),null);
    assert.equal(localRaceSnapshot({...sample(),landmarks:{start:p,finish,gates}}),null);
  }
  assert.equal(localRaceSnapshot(sample([],[])),null);
});
