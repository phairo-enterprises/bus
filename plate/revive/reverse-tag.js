// Rules-only layer. The host supplies validated, in-order outcomes from movement/projectile resolution.
const ids = n => Array.from({length:n},(_,i)=>i+1);
export function start(count,it,{stunTicks,originalWeaponLockTicks=0}){
 if(!Number.isInteger(count)||count<2||count>100||!Number.isInteger(it)||it<1||it>count||!Number.isInteger(stunTicks)||stunTicks<1||!Number.isSafeInteger(originalWeaponLockTicks)||originalWeaponLockTicks<0)throw RangeError('match configuration');
 return {count,it,tick:0,stunTicks,originalWeaponLockTicks,players:[null,...ids(count).map(id=>({id,role:id===it?'chaser':'runner',stunUntil:0,gear:[],kits:[],ammo:0,placed:null}))],captures:[],drops:[],winner:null};
}
export function apply(s,e){
 if(s.winner!==null||!Number.isSafeInteger(e.tick)||e.tick<s.tick||!Number.isInteger(e.actor)||!s.players[e.actor])return false;
 const a=s.players[e.actor],b=Number.isInteger(e.target)?s.players[e.target]:null;
 if(e.type==='pickup'){
  // Input from an adjudicated pickup; quantity is scenario data, not final equipment canon.
  if(typeof e.item!=='string'||!e.item||!Number.isSafeInteger(e.ammo)||e.ammo<0||!Number.isSafeInteger(a.ammo+e.ammo)||s.players.some(p=>p?.gear.includes(e.item)))return false;
  if(s.drops.some(d=>d.item===e.item)||!['weapon','gear'].includes(e.kind??(e.ammo?'weapon':'gear'))||(e.kind==='gear'&&e.ammo))return false;
  a.gear.push(e.item);a.kits.push({item:e.item,kind:e.kind??(e.ammo?'weapon':'gear'),ammo:e.ammo});a.ammo+=e.ammo;
 }else if(e.type==='recover-drop'){
  const drop=s.drops.find(d=>d.item===e.item);
  if(!drop||!Number.isSafeInteger(a.ammo+drop.ammo)||e.tick<=drop.tick||(drop.from===a.id&&e.tick<drop.reclaimAt)||s.players.some(p=>p?.gear.includes(drop.item)))return false;
  const {item,kind,ammo}=drop;
  a.gear.push(item);a.kits.push({item,kind,ammo});a.ammo+=ammo;
  s.drops.splice(s.drops.indexOf(drop),1);
 }else if(e.type==='fire'){
  const kit=a.kits.find(k=>k.kind==='weapon'&&k.ammo>0);
  if(!kit)return false;
  kit.ammo--; a.ammo--;
 }else if(e.type==='headshot'){
  if(!b||a.role===b.role||!Number.isSafeInteger(e.tick+Math.max(s.stunTicks,s.originalWeaponLockTicks)))return false;
  b.gear.length=0;
  const moved=b.kits.splice(0);
  for(const kit of moved)s.drops.push({...kit,from:b.id,tick:e.tick,reclaimAt:e.tick+(b.role==='runner'&&kit.kind==='weapon'?s.originalWeaponLockTicks:0)});
  b.ammo=0;
  b.stunUntil=Math.max(b.stunUntil,e.tick+s.stunTicks);
 }else if(e.type==='validated-tag'){
  if(!b||a.role!=='chaser'||b.role!=='runner')return false;
  // Immediate conversion and sequential tag order are provisional fixture policies.
  const place=s.count-1-s.captures.length;
  b.role='chaser';b.placed=place;
  s.captures.push({tick:e.tick,by:a.id,runner:b.id,place});
  if(place===1)s.winner=b.id;
 }else return false;
 s.tick=e.tick; return true;
}
export function movementStatus(s,id,tick=s.tick){
 const p=s.players[id];
 return {stunned:tick<p.stunUntil,sprintAllowed:tick>=p.stunUntil,jumpReduced:tick<p.stunUntil};
}
// Historical score-sheet lookup only. Not the July narrated payouts. Never applied to a match.
const pts=[5000,3000,2800,2600,2400,2200,2000,1800,1600,1500,1400,1300,1200,1100,1000,900,800,700,600,500,400,300,200,100];
export function historicalReviveQuote(place){
 if(!Number.isInteger(place)||place<2||place>98)return null;
 if(place>=26)return {points:90,milliseconds:5500};
 return {points:pts[place-2],milliseconds:place===24?5700:place===25?5600:10000-(place-2)*200};
}
