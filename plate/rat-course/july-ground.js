// Unscored opening in the existing shared World. Both the cabinet and
// the connected walk consume this same registration and these same seats.
import {standingOn} from '../survey-support.js';
import {jungleModel,mountJungleWorld} from './ground.js';
import {housingLandings,residence,residentHub} from './july-housing.js';
import {julyId,julySurvey} from './july.js';
import {numberedStart} from './july-start.js';

const open='s9-basin-01-001',turns='s9-basin-02-001',upright='s9-basin-03-001';
const worlds=new WeakMap();
function fixed(geometry,id,x,z){
 const foot=standingOn(geometry.space,x,z,id);
 if(!foot)throw Error('Unoccupied July surface '+id+' at '+x+','+z);
 return {x,y:foot[1],z,support:id};
}
function floor(geometry,x,z){
 for(const id of [upright,turns,open]){
  const p=standingOn(geometry.space,x,z,id);
  if(p)return {x,y:p[1],z,support:id};
 }
 throw Error('Outside the surveyed clearing at '+x+','+z);
}
// Existing MAX race sites remain game placements. The footage does not
// supply coin denominations, gate numbers or a completed finish.
function schedule(original,geometry){
 const checkpoints=original.checkpoints.map(q=>({...q,...floor(geometry,q.x,q.z),course:original.id}));
 const coins=original.coins.map((q,i)=>({...q,...floor(geometry,q.x,q.z),
  id:original.id+'/july-'+(i+1),course:original.id,area:1+Math.floor(i/9)}));
 return {checkpoints,coins,exit:original.exit.slice()};
}
function connect(level,geometry,lineup,original){
 const race=schedule(original,geometry);
 const place=(name,p,role='approach')=>{
  const existing=level.sites[name];
  if(existing)return existing;
  return level.site(name,p,p.support,role,{placement:'native-contact'});
 };
 const stage=place('stage',fixed(geometry,'s9-tee-01-005',506,-6531),'spawn');
 const first=place('starting-line',lineup.seats[0],'start');
 for(const [name,id,x,z] of [
  ['deck','s9-tee-02-001',1228,-6992],
  ['july-board-3','s9-basin-04-003',166,-4544],['july-board-2','s9-basin-04-002',121,-4040],
  ['pair-3','s9-basin-05-007',-20,-3812],['green-out','s9-basin-05-004',-420,-3290]
 ])place(name,fixed(geometry,id,x,z));
 place('hook',floor(geometry,-548,-2878));
 place('sprint-foot',floor(geometry,-4964,-1160));
 for(const [i,p]of race.checkpoints.entries())place('gate-'+(i+1),p,'game-gate');
 const finish=place('finish',floor(geometry,race.exit[0],race.exit[2]),'game-finish');
 // A numbered trail behind the line is a guide. Only its front is on
 // this course line. The route itself creates no geometry over a jump.
 const approach=[];
 for(const n of [25,17,9]){
  const s=lineup.seats[n-1];
  approach.push(place('front-'+n,s).id);
 }
 const names=[stage.id,...approach,first.id,...['july-board-3','july-board-2','pair-3','green-out',
  'hook','sprint-foot','gate-1','gate-2','gate-3','finish'].map(k=>level.axis(k).id)];
 for(const r of level.routes)if(r.role==='primary')r.role='survey';
 level.path('july-opening',names.map(k=>level.context.sites.get(k)),{role:'primary',step:'measured'});
 level.entry=stage.id;level.terminal=finish.id;level.endpoint='ordered-finish';
 level.source='July 7 camera survey and registered MAX race locations';
 level.open='Numbered placements follow the reviewed route. The far course and finish remain game placements.';
 // Keep the two established connections. Both land on the actual open
 // clearing, with no replacement valley floor and no bridge over the tower.
 level.ground('canopy-return',-15135,-430,28340,open,420,288,'through',{placement:'junction'});
 level.ground('lower-exit',-3320,-430,23200,open,630,400,'low-stair',{placement:'junction'});
 level.path('river-return',['lower-exit','gate-3','finish'],{role:'recovery',step:'shared'});
 housingLandings(level,geometry);
 return race;
}
export function julyGround(hub){
 if(worlds.has(hub))return worlds.get(hub);
 if(!hub?.worldFoundation||!hub.jungleGround||!hub.sharedJungle||hub.ratWorld)
  throw Error('The July course needs the resident Jungle');
 const geometry=julySurvey(residence(hub)),lineup=numberedStart(geometry.space);
 const resident=residentHub(hub,geometry);
 const model=jungleModel(hub.sharedJungle,geometry,lineup,null,connect);
 const world=mountJungleWorld(resident,model,julyId);
 worlds.set(hub,world);
 return world;
}
