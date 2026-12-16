import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {PLATE_SCALE as S} from '../plate/plate-movement.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {occupiesStartingBlock} from '../plate/jungle-lineup.js';
import {openRatLens} from '../plate/rat-course/cabinet.js';
import {trialBots} from '../plate/rat-course/challenges/trial-bots.js';
import {botSteps,createBotThoughts} from '../plate/bot-thoughts.js';
import {movementMacros,newMovementMacro} from '../plate/movement-macro.js';
import {openBotMenu} from '../plate/bot-play-commands.js';

const step=(action,ticks=1)=>[{action,ticks}];
const mind=()=>createBotThoughts({owner:'Mica',game:'race',allows:n=>['race','trial'].includes(n)});

test('arbitrary numeric urgency, manual holds and action cleanup share one decision',()=>{
  const b=mind();
  for(const n of [-1,Infinity,NaN,'51',null])assert.equal(b.request('trial',n),false);
  assert.equal(b.request('other',200),false);
  assert.ok(b.request('trial',42.75));
  assert.equal(b.decide().kind,'play');
  assert.deepEqual(b.decide({},true),{kind:'game',target:'trial',urgency:42.75,immediate:false});
  assert.ok(b.command(step('left',360)));
  assert.equal(b.decide().input.left,true);
  assert.ok(b.request('trial',50.25));
  assert.equal(b.status().actions,0);
  assert.equal(b.status().game,'race');
  assert.ok(b.pilot(true));
  assert.equal(b.decide({right:true}).input.right,true);
  assert.equal(b.decide({}).kind,'control');
  b.pilot(false);
  assert.equal(b.decide().immediate,true);
  assert.ok(b.entered('trial'));
  assert.equal(b.status().game,'trial');
  assert.equal(b.decide().kind,'play');
  b.close();
  assert.equal(b.command(step('left')),false);
  assert.equal(b.decide(),null);
});

test('suggestions stay separate, can be adopted, followed or reversed and cannot inject commands',()=>{
  const b=mind(),request=step('left',2);
  assert.ok(b.suggest(request));request[0].action='right';
  assert.equal(b.decide().kind,'play');
  assert.ok(b.accept());
  assert.ok(b.decide().input.left);assert.ok(b.decide().input.left);
  assert.equal(b.decide().kind,'play');
  assert.ok(b.respond('command'));assert.ok(b.suggest(step('right')));
  assert.ok(b.decide().input.right);
  assert.ok(b.respond('opposite'));assert.ok(b.suggest(step('right')));
  assert.ok(b.decide().input.left);
  assert.ok(b.suggest(step('jump')));assert.equal(b.decide().kind,'play');
  assert.equal(b.status().suggestions.length,1);
  assert.equal(b.respond('arbitrary'),false);
  for(const action of ['teleport-forward','publish','seat','script','leave','__proto__'])
    assert.throws(()=>botSteps(step(action)));
  for(const ticks of [0,1.5,361,Infinity])assert.throws(()=>b.command(step('jump',ticks)));
  assert.throws(()=>b.suggest(Array.from({length:17},()=>step('wait')[0])));
  b.pilot(true);assert.equal(b.command(step('left')),false);
});

async function play(t){
  const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
  game.start({mode:'play'});game.setRatRaceActive(true);
  const state=game.getState(),lens=openRatLens(state,'drive-rat-race',{seatView:true});
  let admitted=true;
  const bots=trialBots('Ada',()=>admitted);
  t.after(()=>{lens.close();game.destroy();});
  assert.ok(await lens.playBots(bots));
  const ticks=n=>{while(n-->0)lens.tick();};
  return {game,lens,bots,ticks,state,deny(){admitted=false;}};
}

test('two admitted heats, six real finishes, both walks and two new starts retain one native body',async t=>{
  const {lens,game,bots,state}=await play(t);
  const body=lens.trial.r.body;
  assert.ok(bots.rest(true));
  const checks=[];
  for(const [from,to,priority] of [[21,57,1.25],[57,21,50]]){
    const heat=lens.heat,r=lens.trial.r;
    assert.ok(bots.request(to,priority));
    assert.equal(bots.status().game,from);assert.equal(heat.level,from);
    const at=new Map([...heat.players].map(([k,v])=>[k,v.body.x]));
    let distance=0,walked=false,rest=0,tick=0,overworld=false;
    while(lens.heat===heat&&tick++<44000){
      const x=body.x,z=body.z,after=r.phase==='finished';
      lens.tick();
      if(tick===80)for(const entrant of heat.players.values())
        assert.notEqual(entrant.body.x,at.get(entrant.owner));
      if(!after)continue;
      const d=Math.hypot(x-body.x,z-body.z)/S;
      assert.ok(d<96,'continuous movement on the road');
      distance+=d;
      if(r.travelClock)walked=true;
      if(r.physical===87)overworld=true;
      if(bots.status(false).thought==='action')rest++;
    }
    assert.ok(walked&&overworld&&distance>0&&rest>0);
    assert.equal(heat.players.size,3);assert.equal(heat.order.length,3);
    assert.equal(heat.journal.filter(e=>e.kind==='finish').length,3);
    assert.equal(heat.journal.some(e=>e.kind==='retired'),false);
    assert.equal(r.phase,'finished');
    assert.equal(lens.heat.level,to);assert.equal(bots.status().game,to);
    assert.equal(lens.trial.r.body,body);
    const p={x:body.x/S,y:body.y/S,z:body.z/S,grounded:body.grounded};
    assert.ok(occupiesStartingBlock(lens.heat.map.space,lens.trial.r.seat,p));
    checks.push({from,to,finish:r.elapsed,place:r.place,walkTicks:r.travelClock-r.elapsed,
      order:heat.order,arrival:lens.trial.r.support});
  }
  const records=lens.trial.book.shared.records;
  assert.equal(records.length,6);
  assert.ok(records.every(v=>v.practice&&!v.eligible));
  assert.equal(lens.trial.book.runs.length,2);
  assert.deepEqual(game.getState().actor,state.actor);
  t.diagnostic(JSON.stringify(checks));
});

test('native pilot changes a live course, releases on cancel, and cannot carry a command into another visit',async t=>{
  const {lens,bots,ticks,deny}=await play(t);
  const r=lens.trial.r,h=lens.heat,b=r.body;
  ticks(100);assert.ok(r.goal.active);
  assert.ok(bots.pilot(true));assert.ok(lens.trial.toggleNeverbrake());
  lens.hold('left',true);ticks(14);
  assert.equal(r.goal.active,false);assert.notEqual(b.vz,0);
  const turn=b.lookX;
  lens.turn(17,0,0);lens.clear();ticks(1);
  assert.ok(b.lookX!==turn||b.lookZ!==0);
  lens.analog(.75,0);ticks(12);lens.clear();
  const prior=h.clock;
  lens.refresh(0);lens.refresh(1000,true);assert.equal(h.clock,prior);
  assert.ok(bots.pilot(false));ticks(3);
  assert.ok(r.goal.active);assert.equal(r.body,b);
  assert.ok(bots.act(step('left',60)));ticks(1);
  assert.ok(bots.request(57,99.3));ticks(1);
  assert.equal(r.phase,'retired');assert.equal(lens.heat.level,57);
  assert.equal(bots.status().actions,0);assert.equal(bots.status().manual,false);
  const next=lens.heat;
  deny();assert.equal(bots.pilot(true),false);assert.equal(bots.act(step('jump')),false);
  assert.equal(bots.request(21,100),false);ticks(3);assert.equal(next.clock,0);
  lens.close();assert.equal(bots.allowed(),false);assert.equal(lens.active,false);
});

function pages(){
  let current;
  const ctx={show:page=>{current=page;},currentVisit(){const active=current;return ()=>active===current;}};
  function item(id){
    const button=current.items.find(b=>b.id==='bot-'+id);
    assert.ok(button&&!button.disabled,id+' on '+current.id);
    return button.run;
  }
  return {ctx,item,tap:id=>item(id)(),get page(){return current;}};
}

// Delayed cabinet attachment and cancellation use the single destination
// picker in game-entry.test.mjs. There is no separate bot sign-in page.

test('an explicitly reviewed Gravy action becomes live input once, with no replay, write or cross-game approval',async t=>{
  const {lens,bots,ticks,game}=await play(t);
  const ui=pages(),files=new Map(),storage={get length(){return files.size;},key:i=>[...files.keys()][i],
    getItem:k=>files.get(k)??null,setItem:(k,v)=>files.set(k,v)};
  const browser={localStorage:storage};
  const original=newMovementMacro('One jump',game.getMovementSource());
  const book=movementMacros(storage),row=book.save({...original,sequence:step('jump')});
  const blocked=book.save({...newMovementMacro('Travel','gravy'),sequence:step('teleport-forward')});
  const inspect=()=>{
    openBotMenu(ui.ctx,lens,{resume:()=>ui.ctx.show(null),leave:assert.fail},browser);
    ui.tap('actions');ui.tap('library');
  };
  ticks(120);inspect();
  assert.throws(()=>ui.tap('action-'+blocked.id),/ordinary movement/);
  ui.tap('action-'+row.id);
  assert.match(ui.page.description,/jump × 1/);
  const stale=ui.item('approve');
  ui.tap('reject');stale();ticks(1);
  assert.equal(lens.trial.r.body.vy,0);assert.equal(bots.status().actions,0);
  ui.tap('action-'+row.id);
  const changed=book.save({...row,sequence:step('left')},'replace',row);
  assert.throws(()=>ui.tap('approve'),/changed/);
  assert.equal(bots.status().actions,0);
  book.save(row,'replace',changed);
  const before=[...files];inspect();ui.tap('action-'+row.id);ui.tap('approve');
  assert.equal(bots.status().actions,1);ticks(1);
  assert.ok(lens.trial.r.body.vy<0);assert.equal(bots.status().actions,0);
  inspect();ui.tap('action-'+row.id);
  assert.ok(bots.request(57,80));ticks(1);
  assert.throws(()=>ui.tap('approve'),/unavailable/);
  assert.equal(bots.status().actions,0);
  assert.deepEqual([...files],before);
});
