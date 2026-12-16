// Lines 1411–1449. Only these two canopy races have this service.
// A save is spent by this heat. A missed entrance has to be driven.
import {PLATE_SCALE as S,teleportBody,resetPlateMotion,restsOnSurface} from '../../plate-movement.js';
const price=5;
const point=b=>[b.x/S,b.y/S,b.z/S];
const close=(b,p,d)=>b.grounded&&Math.hypot(b.x/S-p.x,b.y/S-p.y,b.z/S-p.z)<=d;
export function canopyStage(world,level,book){
 const blocks=world.ratWorld.ctx.blocks,b=blocks.get(level),sky=level===24;
 const entrance=world.ratWorld.ctx.sites.get(b.entry),garage=blocks.get(24).axis('garage');
 const prize=blocks.get(23).axis('understory');
 const index=new Map(b.routes.flatMap(q=>['primary','skill'].includes(q.role)?q.sites:[])
  .map(id=>world.ratWorld.ctx.sites.get(id)).map(p=>[p.support,p]));
 let cache=true;
 const owner=r=>book&&r.owner===book.owner;
 const save=r=>owner(r)?book.state.skyway:null;
 function init(r){
  const bank=save(r);
  r.canopy={marker:entrance,separated:false,returned:0,spent:0,awarded:false,
   service:sky?!!bank?.active:true,opening:sky?(bank?.available??0):Math.floor(r.bank/price),spare:0};
 }
 const pending=r=>{
  const a=r.canopy;
  return sky?(save(r)?.available??0):Math.floor(r.bank/price)+a.spare;
 };
 const use=r=>r.canopy.separated&&close(r.body,garage,124);
 function send(r,site,reason,log){
  const v=r.body,a=r.canopy,from=point(v);
  // Do not change the race owner, ticket, clock, eye or object identity.
  teleportBody(v,site.x*S,site.y*S);v.z=site.z*S;
  resetPlateMotion(v);v.vy=0;v.airDashing=false;v.airJumpSpent=false;v.airDashSpent=false;
  v.airJumpsUsed=0;v.coyote=0;v.voidTrail=null;v.inVoid=false;
  v.grounded=restsOnSurface(world,v);
  if(!v.grounded)throw Error('Canopy return lost its support');
  a.marker=site;a.separated=false;
  log(r,'canopy-return',{reason,from,to:site.id,bank:r.bank,reserve:pending(r)});
 }
 function recover(r,input,log,t){
  const a=r.canopy,v=r.body;
  if(input.garage){
   if(use(r)){
    a.returned++;r.goal.step=0;
    send(r,entrance,'garage',log);return;
   }
   log(r,'garage-refused',{at:point(v)});
  }
  // A full jump and the crown's lower retries use the ordinary step.
  // At larger depths, protection is automatic when it was committed.
  if(!a.separated&&v.y/S>a.marker.y+340&&v.vy>0){
   if(a.service&&pending(r)){
    let reason;
    if(sky){save(r).available--;reason='reserve';}
    else if(a.spare){a.spare--;reason='cache';}
    else{r.bank-=price;reason='coins';}
    a.spent++;send(r,a.marker,reason,log);
   }else{
    a.separated=true;log(r,'canopy-miss',{from:a.marker.id,at:point(v),depth:v.y/S-a.marker.y});
   }
  }
 }
 function step(r,input,log){
  const a=r.canopy,p=index.get(r.support);
  if(!sky&&cache&&a.separated&&close(r.body,prize,82)){
   a.spare++;cache=false;log(r,'lower-bonus',{at:point(r.body)});
  }
  // Climbing back by hand remains legal. A mere visit to the tree does
  // not count as a scoring gate, or as a garage return.
  if(p&&r.body.grounded&&(!a.separated||p.y<=a.marker.y+250)){
   if(a.separated)log(r,'canopy-saved',{on:p.id});
   a.marker=p;a.separated=false;
  }
 }
 function settle(r){
  const bank=save(r),a=r.canopy;
  if(!sky||!bank||!a||a.awarded||r.phase!=='finished')return;
  // Draft stock rule. Replays and aborted starts cannot earn extra stock.
  a.awarded=true;bank.finishes++;
  if(!a.spent)bank.available++;
 }
 function label(r){
  const a=r.canopy;
  if(use(r))return 'MAP   Garage return';
  if(a.separated)return 'Reach the lower garage'+(!sky&&cache?'   Bonus in the Jungle':'');
  return (a.service?'Auto':'Saved')+'   '+pending(r)+'   '+(sky?'Skyway':'Tree   5 coins per save');
 }
 function directions(r){
  if(!r.canopy.separated)return;
  return sky||!cache?[garage]:[garage,prize];
 }
 return {init,recover,step,settle,label,directions,use,price,pending,garage,prize};
}
