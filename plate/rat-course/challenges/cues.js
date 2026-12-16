// The bright path describes the chosen move. Crossing a drawn line cannot
// grant credit. Adjudication reads the native body, not this display.
import {PLATE_SCALE as S} from '../../plate-movement.js';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const closest=(a,list)=>list.slice().sort((p,q)=>dist(a,p)-dist(a,q));
export function challengeCues(model){
 const {sites}=model.ctx,first=model.courses[0],main=model.atlas.table[0].path;
 const route=k=>first.routes.find(p=>p.id==='rat-001/'+k).sites.map(id=>sites.get(id));
 const shortcut=route('high-cut').concat(route('against-flow').slice(1));
 const cut=main.slice(0,main.findIndex(p=>p.id==='rat-001/flare')).concat(shortcut,route('rock-turn'));
 const start=first.sites['cut-land'];
 const prison=model.courses[91],climb=id=>prison.routes.find(p=>p.id==='rat-092/'+id).sites.map(k=>sites.get(k));
 const forge=climb('final'),shaft=climb('shaft');
 return ({heat,r,selected,book,roadRoute,objective,monkey,plan,primed,slot})=>{
  const trial=r?.attempt??book.trying;
  let path=roadRoute?.plan??(trial?.key==='jungle'?cut:model.atlas.table[selected-1].path);
  if(!book.road&&r?.level===92&&heat.objectives.field.relay.advancing===r.goal.team)
   path=r.goal.ever.has('spark')?shaft:forge;
  const make=(message,targets=[],hint,short=message)=>({message,targets,hint,short,path});
  if(!r){
   const text=trial?.text??plan.description;
   const name=trial?.method==='draft'?'Draft mission':trial?'Mission':'Practice';
   return make(text,[],undefined,name+'   •   Seat '+slot+'   •   '+book.ball);
  }
  const feet={x:r.body.x/S,y:r.body.y/S,z:r.body.z/S};
  const road=book.road;
  if(road){
   if(road.blocked)return make('Tunnel taken. Close at origin.',[],'Map   •   Actions');
   if(road.number)return make('Seat '+road.number+'   •   Map to register',[road.target.seats[road.number-1]]);
   const seats=closest(feet,road.target.seats),near=dist(feet,seats[0])<590;
   const target=near?seats[0]:roadRoute.target??road.target.start;
   return make(near?'Stop on seat '+seats[0].number:'On foot to '+road.level+'   •   Avoid tunnels',[target]);
  }
  if(r.raiding)return make('Tower spoils   '+r.spoils,closest(feet,heat.rules.coins.filter(p=>!heat.taken.has(p.id))));
  if(r.garage)return make('No coins   •   Map for results');
  if(r.phase==='finished'){
   const label='Place '+r.place+'   •   '+(r.elapsed/120).toFixed(2)+' s';
   const winner=r.place>1?'First   '+heat.order[0]:null;
   return make(winner??(book.last||label),[],winner??(book.last||'Map for results'),label+'   •   Map');
  }
  if(r.phase!=='running')return make(({void:'Outside the course',forfeit:'Off the start',eliminated:'Eliminated'})[r.phase]+'   •   Map');
  const targets=closest(feet,objective.targets);
  if(r.level===92&&heat.objectives.field.relay.advancing===r.goal.team)
   return make(objective.label,targets,'Individual climb   •   Reach the summit first');
  if(primed&&r.level===8&&heat.players.size>1)return make(objective.label,targets,'Map   •   Actions','At court   •   Map to take the flag');
  if(primed)return make(trial?.text??plan.description,targets,objective.label,'Move to start   •   Seat '+r.number);
  if(monkey?.canUse&&(monkey.phase!=='owned'||!trial&&r.mission.ball==='Gravy'))
   return make(monkey.prompt,targets,'Map   •   Actions','Map   •   Talk to the monkey');
  if(monkey?.boosted)return make('Monkey Ball   •   Burst',targets);
  if(r.level===1&&trial?.key==='jungle'&&r.gate===1){
   const m=r.mission;
   if(!m.cut){
    const next=shortcut.find(site=>site.z>feet.z+26&&site.z<=start.z)??start;
    return make('Take the high cut   •   Jump the lip',[next]);
   }
   if(!m.farPick){
    const goal=heat.rules.checkpoints[1];
    const gold=heat.rules.coins.filter(p=>p.z>goal.z&&p.area===2&&!heat.taken.has(p.id));
    return make('Take gold beyond Gate 2',closest(feet,gold).slice(0,3));
   }
   return make('Gate 2   •   Cross from behind',targets);
  }
  if(trial&&['wooden','tech','camera'].includes(trial.key)){
   const site=sites.get(trial.site),seen=k=>r.mission.seen.includes(k);
   const desired=trial.key==='tech'?seen('fast-read')?seen('slow-read')?'':'Slow to a roll':'Run through the mark':
    trial.key==='camera'?seen('filmed')?'':'Map   •   Film this landing':
    seen('wood-clear')?'':trial.draft==='side'?'Take the side path':'Jump from the mark';
   if(desired&&site)return make(desired,[site,...targets],trial.text);
  }
  if(r.slipstream?.ticks)return make('Passing boost   '+(r.slipstream.ticks/120).toFixed(1)+' s',targets);
  if(r.drag)return make('Cross traffic',targets);
  const short=objective.label.length<=41?objective.label:
   (r.level===25?'Cave   '+r.goal.zones.size+'/10   •   Map for actions':targets[0]?.id?
    'Next   '+targets[0].id.slice(8).replaceAll('-',' '):'Map for actions');
  const lead=heat.order[0];
  return make(objective.label,targets,lead?'First   '+lead:r.kit?.ticker||trial?.text||undefined,
    lead&&heat.players.size===2?'Rival finished   •   '+short:short);
 };
}
