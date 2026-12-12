import test from 'node:test';
import assert from 'node:assert/strict';
import {createViewPrediction,VIEW_LEAD_MS} from '../plate/view-prediction.js';
import {createTurnRendering} from '../plate/turn-rendering.js';

const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' differs from '+b);

test('scores mature at 140 ms using the interpolated angle, including across the seam',()=>{
  const model=createViewPrediction();
  const feed=t=>model.observe(t,wrap(3+.002*t),wrap(3-.001*t));
  feed(0);feed(20);feed(100);feed(159);
  assert.equal(model.inspect().evaluated,0);
  const lead=feed(200),result=model.inspect();
  assert.equal(result.evaluated,1);
  near(result.yaw.errors[0],.28);near(result.pitch.errors[0],.14);
  near(result.yaw.errors[1],0);near(result.pitch.errors[1],0);
  near(lead.yaw,.28);near(lead.pitch,-.14);
  const next=createViewPrediction();
  next.observe(0,-3.12,3.12);
  const seam=next.observe(16,wrap(-3.16),wrap(3.16));
  near(seam.yaw,-.35);near(seam.pitch,.35);
});

test('stops, reversals, cuts, long gaps and reset cannot carry an old rotation',()=>{
  const model=createViewPrediction();
  for(let t=0;t<=300;t+=20)model.observe(t,.002*t,.001*t);
  const turn=model.observe(320,.56,.28);
  near(turn.yaw,-.28);near(turn.pitch,-.14);
  const still=model.observe(340,.56,.28);
  assert.deepEqual(still,{active:false,yaw:0,pitch:0});
  assert.equal(model.observe(360,2,1).active,false);
  assert.equal(model.inspect().pending,0);
  model.observe(380,2.1,1.1);
  assert.equal(model.observe(700,2.2,1.2).active,false);
  assert.equal(model.inspect().evaluated,0);
  for(let t=701;t<1100;t++){
    const lead=model.observe(t,2.2+.002*(t-700),1.2-.002*(t-700));
    assert.ok(Math.abs(lead.yaw)<=.650001 && Math.abs(lead.pitch)<=.350001);
    assert.ok(model.inspect().pending<=48);
  }
  assert.ok(model.inspect().evaluated>0);
  model.reset();assert.equal(model.inspect().pending,0);
  assert.equal(model.observe(1100,0,0).active,false);
  assert.equal(model.observe(1120,NaN,0).active,false);
});

for(const [axis,step] of [['yaw',-.008],['pitch',.006]]){
  test('slow pointer motion outlasting the prediction window releases the previous '+axis+' rate',()=>{
    const model=createViewPrediction();
    let angle=0;
    const feed=(frame,pixels)=>{
      angle=wrap(angle+step*pixels);
      return model.observe(frame*16,axis==='yaw'?angle:0,axis==='pitch'?angle:0);
    };
    feed(0,0);
    for(let i=1;i<=110;i++)feed(i,5+Math.round(3*Math.sin(i*2.6)));
    // A one-pixel drift stays below the idle-work threshold without
    // producing the exact zero of a parked pointer.
    for(let i=111;i<=124;i++)assert.equal(feed(i,1).active,false);
    const before=model.inspect();
    assert.equal(before.pending,0);
    assert.ok(before.evaluated>90);
    for(let i=125;i<=132;i++)near(feed(i,2)[axis],step*2*VIEW_LEAD_MS/16);
    assert.equal(model.inspect().evaluated,before.evaluated);
  });
}

// #194 finite difference and 180 ms hold. Compare look angles at the same
// lead time, independent of camera conversion, GPU, terrain or CPU speed.
function trial(path,intervals=[16]){
  const model=createViewPrediction();
  let previous,yawLead=0,pitchLead=0,until=0,baseline=0,candidate=0,frames=0;
  for(let time=0,i=0;time<5500;time+=intervals[i++%intervals.length]){
    const [yaw,pitch]=path(time).map(angle=>angle%(Math.PI*2));
    const guess=model.observe(time,yaw,pitch);
    if(previous){
      const dt=time-previous.time,dy=wrap(yaw-previous.yaw),dp=pitch-previous.pitch;
      if(dt<150 && Math.hypot(dy,dp)/dt>.0006){
        yawLead=Math.max(-.65,Math.min(.65,dy*140/dt));
        pitchLead=Math.max(-.35,Math.min(.35,dp*140/dt));until=time+180;
      }
      const target=path(time+VIEW_LEAD_MS);
      const error=(y,p)=>Math.hypot(wrap(yaw+y-target[0]),wrap(pitch+p-target[1]));
      baseline+=time<until?error(yawLead,pitchLead):error(0,0);
      candidate+=error(guess.yaw,guess.pitch);frames++;
    }
    previous={yaw,pitch,time};
  }
  const degrees=180/(Math.PI*frames);
  return {old:baseline*degrees,current:candidate*degrees,frames};
}
test('causal angular traces compare against the release look-ahead',t=>{
  const sweep=t=>[.75*Math.sin(t*.003),.35*Math.cos(t*.005)];
  const trials=[
    ['steady',t=>[t*.002,t*.001]],
    ['stop/start',t=>[Math.min(500,t%1000)*.002+Math.floor(t/1000),0]],
    ['reversals',t=>[Math.abs(t%1000-500)*.003,0]],
    ['sweep',sweep],
    ['noisy pan',t=>[t*.002+.02*Math.sin(t*.15),.0008*t+.012*Math.cos(t*.2)]],
    ['uneven frames',t=>[t*.002+.013*Math.sin(t*.15),.0008*t+.018*Math.cos(t*.2)],[8,14,25,32,8,10,12,18]],
    ['low cadence',sweep,[80,65,90,55]]
  ];
  let oldSum=0,newSum=0,count=0;
  for(const [name,path,frames] of trials){
    const result=trial(path,frames);
    assert.ok(result.current<=result.old+1e-7,name);
    t.diagnostic(name+' '+result.frames+' samples, mean degrees '+result.old.toFixed(3)+' → '+result.current.toFixed(3));
    oldSum+=result.old*result.frames;newSum+=result.current*result.frames;count+=result.frames;
  }
  assert.ok(newSum<.8*oldSum);
  t.diagnostic(count+' samples, mean degrees '+(oldSum/count).toFixed(3)+' → '+(newSum/count).toFixed(3));
});

function scheduler(t){
  let now=0,state,starts=0,look=['follow',0,0];
  t.mock.method(performance,'now',()=>now);
  const queued=[],cancelled=[],views=[],terrain=[],observed=[],finished=[];
  const ownerDocument={hidden:false,createElement:()=>({style:{},setAttribute(){}}),defaultView:{
    requestIdleCallback(fn,options){queued.push({fn,options});return queued.length;},
    cancelIdleCallback(id){cancelled.push(id);}
  }};
  const renderer={frameSource:()=>({style:{},ownerDocument}),cameraInputRevision:0,viewAngles:()=>look,
    warmView(point,actor,deadline){views.push({point,actor,budget:deadline-now});return true;}};
  const game={predictionRevision:0,playTurn:null,
    *turnPredictions(){
      const {x}=state.actor;starts++;
      for(let i=1;i<=40;i++){
        yield null;
        yield {choice:'continue',seconds:i/8,x:x+15*i,y:0,z:0};
        yield {choice:'reverse',seconds:i/8,x:x-15*i,y:0,z:0};
      }
    },
    warmTerrain:p=>terrain.push(p),finishPreparation:id=>finished.push(id)};
  const turns=createTurnRendering(renderer,p=>{observed.push(p);now+=game.observerCost??0;});
  const map={};
  function frame(time,x=0,vx=1,extra={}){
    now=time;
    state={map,actor:Object.freeze({x,y:0,z:0,vx,vy:0,vz:0}),...extra};
    return turns.prepare(state,time,game);
  }
  function idle(index=queued.length-1,remaining=8){queued[index].fn({timeRemaining:()=>remaining});}
  return {frame,idle,queued,cancelled,views,terrain,finished,observed,turns,game,renderer,ownerDocument,
    look(y,p){look=['follow',y,p];},get starts(){return starts;},advance(ms){now+=ms;}};
}

test('late cancelled work cannot erase a newer job, and queued work reads the latest pose',t=>{
  const s=scheduler(t);
  s.frame(0);s.game.predictionRevision++;s.frame(16,3);
  assert.deepEqual(s.cancelled,[1]);
  s.idle(0);assert.equal(s.views.length,0);
  s.look(.04,.02);s.frame(32,8);
  assert.equal(s.queued.length,2);
  s.idle(1);
  assert.equal(s.views.length,1);
  const {point,actor,budget}=s.views[0];
  assert.equal(actor.x,8);assert.equal(point.x,23);assert.equal(budget,2);
  near(point.yawDelta,.35);near(point.pitchDelta,-.175);
  s.frame(48,10);s.advance(150);s.idle();
  assert.equal(s.views.length,1);
  s.frame(208,14);assert.equal(s.queued.length,3);
  s.frame(224,16);s.renderer.cameraInputRevision++;s.idle();
  assert.equal(s.views.length,1);
});

test('only selected, future terrain and near poses warm during movement',t=>{
  const s=scheduler(t);
  for(let i=0;i<50;i++){s.frame(i*16,i*2,1,{tick:2*i});s.idle();}
  assert.ok(s.observed.some(p=>p.choice==='reverse'));
  assert.ok(s.terrain.length>3 && s.terrain.every(p=>p.choice==='continue'));
  assert.ok(s.views.every(({point,actor})=>point.x>actor.x && point.x-actor.x<35));
  assert.equal(s.starts,1);
  s.look(.05,.02);s.frame(800,99,1,{warpSequence:1,tick:100});s.idle();
  assert.equal(s.starts,2);
  assert.equal(s.views.at(-1).point.x,114);
  assert.equal(s.views.at(-1).point.yawDelta,undefined);
  s.frame(816,500,1,{warpSequence:1,tick:102});s.idle();
  assert.equal(s.views.at(-1).point.x,515);
});

test('steady 120 px/s travel warms ahead through competing stop and reverse futures',t=>{
  const s=scheduler(t);
  s.game.turnPredictions=function*(){
    const origin=s.tick;
    for(let i=1;i<=40;i++){
      for(const [choice,velocity] of [['continue',1],['stop',0],['reverse',-1]]){
        yield null;yield null;
        yield {choice,seconds:i/8,x:origin+velocity*15*i,y:0,z:0};
      }
    }
  };
  for(let frame=0;frame<300;frame++){
    s.tick=frame*2;
    s.frame(frame*1000/60,s.tick,1,{tick:s.tick});s.idle();
  }
  assert.equal(s.views.length,300);
  assert.ok(s.views.every(({point,actor})=>point.x>actor.x));
  const errors=s.views.map(({point,actor})=>Math.abs(point.x-actor.x-VIEW_LEAD_MS*.12));
  const mean=errors.reduce((sum,n)=>sum+n,0)/errors.length;
  assert.ok(mean<4);
  assert.ok(s.terrain.every(p=>p.choice==='continue') && s.terrain.length<100);
  t.diagnostic('300 warm poses, mean target error '+mean.toFixed(3)+' px, '+s.terrain.length+' selected terrain hints');
});

test('stationary looks use the current pose and drop stale work on stop, hidden or reset',t=>{
  const s=scheduler(t);
  s.frame(0,0,0);s.look(.06,.03);s.frame(20,0,0);s.idle();
  assert.equal(s.views.length,1);assert.equal(s.starts,0);
  s.frame(40,0,0);assert.equal(s.queued.length,1);
  s.frame(60,0);s.ownerDocument.hidden=true;s.idle();
  s.ownerDocument.hidden=false;s.frame(80,0);s.turns.reset();s.idle();
  assert.equal(s.views.length,1);
  s.frame(100,0);s.idle(undefined,.2);assert.equal(s.views.length,1);
});

test('held network work respects its budget, round and terrain ownership',t=>{
  const s=scheduler(t);
  s.game.playTurn={source:'network',phase:'planning',round:1,turnSizeMs:500};
  s.frame(0);s.idle();
  assert.equal(s.views[0].budget,4);assert.deepEqual(s.queued[0].options,{timeout:120});
  s.frame(30);s.game.playTurn.round++;s.idle();
  assert.equal(s.views.length,1);
  s.frame(50);s.idle();assert.equal(s.starts,2);
  assert.equal(s.terrain.length,0);
});

test('slow held preparation completes the selected path after deferred terrain work',t=>{
  const s=scheduler(t);
  s.game.playTurn={source:'rendering',phase:'planning',round:7,turnSizeMs:500,
    recovery:{planningMs:30000,local:true}};
  s.game.observerCost=9;
  for(let i=0;i<7;i++){s.frame(180*i);s.idle();}
  assert.equal(s.starts,1);assert.equal(s.finished.length,0);
  assert.deepEqual(s.terrain.map(p=>p.seconds),[.125,.25,.375]);
  s.frame(1260);s.idle();
  assert.deepEqual(s.finished,[7]);
  assert.equal(s.terrain.at(-1).seconds,.5);
  assert.equal(s.views.at(-1).point.seconds,.5);
  assert.equal(s.views.at(-1).budget,8);
});

test('local recovery uses the available idle slice for the selected path and unfinished view scans',t=>{
  const s=scheduler(t);
  s.game.playTurn={source:'rendering',phase:'planning',round:9,turnSizeMs:500,
    recovery:{planningMs:30000,local:true}};
  s.game.observerCost=.125;
  const scans=[];
  s.renderer.warmView=(pose,actor,deadline,finishing)=>{
    scans.push([pose.seconds,deadline,finishing]);
    return scans.length===2;
  };
  s.frame(0);s.idle(undefined,4);
  assert.deepEqual(s.terrain.map(p=>p.seconds),[.125,.25,.375,.5]);
  assert.deepEqual(s.observed.map(p=>p.choice),['continue','reverse','continue','reverse','continue','reverse','continue']);
  assert.deepEqual(scans,[[.5,4,true]]);
  assert.deepEqual(s.finished,[]);
  s.frame(16);s.idle();
  assert.deepEqual(s.finished,[9]);
  assert.deepEqual(scans,[[.5,4,true],[.5,24,true]]);
  assert.equal(s.starts,1);
});

test('local recovery continues over idle slices while the held frame waits for a display callback',t=>{
  const s=scheduler(t);
  s.game.playTurn={source:'rendering',phase:'planning',round:11,turnSizeMs:500,
    recovery:{planningMs:30000,local:true}};
  s.game.observerCost=1;
  s.frame(0);s.idle(0,3);
  assert.equal(s.queued.length,2);
  assert.equal(s.observed.length,3);
  // A dispatched callback can arrive again after ownership changes.
  s.idle(0);assert.equal(s.observed.length,3);
  s.idle(1);
  assert.deepEqual(s.finished,[11]);
  assert.equal(s.starts,1);
  assert.equal(s.queued.length,2);
});

test('local idle continuations respect input ownership, terrain waits and visibility',t=>{
  const s=scheduler(t);
  s.game.playTurn={source:'rendering',phase:'planning',round:12,turnSizeMs:500,
    recovery:{planningMs:30000,local:true}};
  s.game.observerCost=1;
  s.frame(0);s.idle(0,3);
  s.game.predictionRevision++;
  s.idle(1);
  assert.equal(s.queued.length,2);
  assert.equal(s.observed.length,3);
  s.frame(24);s.idle(2,3);
  s.ownerDocument.hidden=true;s.idle(3);
  assert.equal(s.queued.length,4);
  assert.equal(s.observed.length,6);
  s.ownerDocument.hidden=false;s.game.preparingTerrain=true;
  s.frame(42);s.idle(4);
  assert.equal(s.queued.length,5);
  assert.deepEqual(s.finished,[]);
  s.game.preparingTerrain=false;
  s.frame(58);s.idle(5);
  assert.deepEqual(s.finished,[12]);
});

test('a revised local command cancels the rest of the current preparation slice',t=>{
  const s=scheduler(t);
  s.game.playTurn={source:'rendering',phase:'planning',round:10,turnSizeMs:500,
    recovery:{planningMs:30000,local:true}};
  const warm=s.game.warmTerrain;
  s.game.warmTerrain=pose=>{warm(pose);s.game.predictionRevision++;};
  s.frame(0);s.idle();
  assert.equal(s.observed.length,1);
  assert.equal(s.views.length,0);
  assert.equal(s.finished.length,0);
  s.game.warmTerrain=warm;
  s.frame(16);s.idle();
  assert.equal(s.starts,2);
  assert.deepEqual(s.finished,[10]);
});

test('a spent idle grant keeps only pending local preparation alive without a display tick',t=>{
  const s=scheduler(t);
  s.game.playTurn={source:'rendering',phase:'planning',round:14,turnSizeMs:500,
    recovery:{planningMs:30000,local:true}};
  s.frame(0);s.idle(0,0);
  assert.equal(s.starts,0);
  assert.equal(s.queued.length,2);
  s.idle(1,.2);
  assert.equal(s.queued.length,3);
  assert.equal(s.views.length,0);
  s.idle(2,8);
  assert.deepEqual(s.finished,[14]);
  assert.equal(s.queued.length,3);
  s.game.playTurn={source:'network',phase:'waiting',round:15,turnSizeMs:500};
  s.frame(12);s.idle(3,0);
  assert.equal(s.queued.length,4);
  assert.equal(s.starts,1);
});
