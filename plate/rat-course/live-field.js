// Drivers choose inputs. The cabinet's one live heat is the sole writer of
// motion, pickups, fees, gate receipts and places for everyone on the field.
import {raceDriver} from '../rat-race-steering.js';
import {feet} from '../runner-forecast.js';
import {levelOneFormation,levelOneId} from './level-one-stage.js';
import {levelOneLines} from './level-one-lines.js';

export function liveField(heat,driver,size,control){
  const {map,rules}=heat;
  if(rules.id!==levelOneId || map.sharedJungle.lineup.formation!==levelOneFormation ||
     ![1,5,100].includes(size) || heat.players.get(driver.owner)!==driver)throw Error('Incompatible opening field.');
  const racers=size===1?[]:size===5?[26,51,75,100,1].filter(n=>n!==driver.number).slice(0,4):
    rules.seats.map(s=>s.number).filter(n=>n!==driver.number);
  const roster=racers.map(number=>{
    const r=heat.enroll({owner:'Seat '+number,number,carry:driver.carry});
    if(!r)throw Error('Practice seat unavailable.');
    return r;
  });
  const navigation=raceDriver(map);
  const sites=map.ratWorld.courses[0].sites;
  const steering=[driver,...roster].map(r=>({r,body:r.body,path:navigation.route(r.seat),
    stage:0,air:-5000,last:-5000,stuck:0,previous:null}));

  // When a preceding racer has collected a branch, choose another actual
  // branch at the fork. A hint never authorizes a pickup or clears a gate.
  function chooseLine(q){
    const {r,path}=q;
    if(q.stage!==path.first || q.chosen)return;
    q.chosen=true;
    const value=key=>rules.coins.reduce((n,p)=>n+(levelOneLines[key].some(k=>sites[k].id===p.id)
      && !heat.taken.has(p.id)?p.value:0),0);
    const next=rules.checkpoints[0].requiredCoins-r.bank;
    if(next<=0)return;
    const planned=['inside','fern','bank','bank'][r.number%4];
    // The current field can see which paths have already been chosen.
    // Two racers can still race for the same pickup. No coin is reserved.
    const lines=[...new Set([planned,'inside','fern','bank'])].filter(k=>value(k)>=next);
    const count=k=>steering.filter(s=>s.line===k&&s.r.phase==='running'&&!s.r.gate).length;
    const alternate=lines.sort((a,b)=>count(a)-count(b))[0]??planned;
    q.line=alternate;q.flare=path.first+levelOneLines[alternate].length;
    if(alternate!==planned)path.targets.splice(path.first,levelOneLines[planned].length,
      ...levelOneLines[alternate].map(k=>[sites[k].x,sites[k].z]));
  }
  // A spent approach is never a pass. Collect on the existing cut, turn
  // back over the same lip and re-enter the first gate from its legal side.
  // The heat still has to admit every contact in both directions.
  function returnForGold(q,tick){
    const {r,path}=q;
    if(r.gate||!q.flare||q.stage<q.flare)return;
    const point=k=>[sites[k].x,sites[k].z];
    const cut=levelOneLines.cut;
    if(!q.detour){
      q.detour=true;
      if(!cut.some(k=>rules.coins.some(p=>sites[k].id===p.id&&!heat.taken.has(p.id))))return;
      path.targets.splice(q.flare,0,...cut.map(point));
      q.hunting=true;
    }
    if(!q.hunting)return;
    const past=q.stage-q.flare;
    if(!q.reverse&&past>=cut.indexOf('outer-rail')+1&&
       (r.bank>=rules.checkpoints.at(-1).requiredCoins||past===cut.length)){
      const [x,z]=point('first-gold');
      const back=cut.slice(0,past-1).reverse().map(point);
      path.targets.splice(q.stage,cut.length-past,...back,point('flare'),[x,z-124],[x,z+76],point('flare'));
      q.reverse=true;
    }
    const p=feet(r.body);
    if(!q.reverse&&p.z>=11400&&p.z<11430&&p.grounded&&tick>q.air+180)q.air=tick;
    if(q.reverse&&p.z<=11668&&p.z>11630&&p.grounded&&tick>q.air+180)q.air=tick;
  }
  function fill(inputs,ticks,bases){
    for(const q of steering){
      const {r,path}=q;
      if(r.phase!=='running'){inputs.delete(r.owner);continue;}
      if(r===driver&&!control)continue;
      const controlled=r===driver;
      const act=controlled?control.read(inputs.get(r.owner)):null;
      if(act?.manual){q.previous=null;inputs.set(r.owner,act.input);continue;}
      if(q.previous)navigation.observe(q,q.previous);
      q.previous=feet(r.body);
      chooseLine(q);returnForGold(q,ticks+1);
      if(q.stage>=path.targets.length){
        if(r.gate<rules.checkpoints.length){
          // An unpaid exit cannot give a place. Leave the selected racer
          // available for human recovery and retire a spent rival normally.
          if(controlled)control.recover(r.gate);
          else heat.retire(r);
        }
        inputs.set(r.owner,act?.input??{});continue;
      }
      const input=navigation.intent(q,path,ticks+1);
      if(q.hunting&&q.air===ticks+1)input.jump=true;
      if(controlled){
        if(act?.input)Object.assign(input,act.input);
        bases.delete(r.owner);
      }
      inputs.set(r.owner,input);
    }
  }
  return {roster,fill};
}
