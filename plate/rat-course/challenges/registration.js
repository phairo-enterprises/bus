// A single native registration contract for the cabinet and practice heat.
// The seven-column pack transport trial uses millimetres and stays separate.
import {openingId} from '../stage.js';
import {levelOneId,levelOneFormation} from '../level-one-stage.js';
import {practiceCoins} from './treasury.js';
import {standingOn} from '../../survey-support.js';
const memo=new WeakMap();
const point=([x,y,z])=>({x,y,z});
const axis=(a,b)=>{
 const x=b.x-a.x,z=b.z-a.z,d=Math.hypot(x,z);
 return d?[x/d,0,z/d]:[0,0,-1];
};
function seat(number,p,forward){
 return {number,x:p.x,y:p.y,z:p.z,support:p.support,surface:[p.x,p.y,p.z],
  normal:[0,-1,0],forward,width:30,depth:30,draft:true};
}
function drafting(map,b,origin){
 const {ctx}=map.ratWorld,n=b.number,places=[];
 const route=b.routes.find(k=>n===99?k.id==='rat-099/way-up':k.role==='primary');
 const initial=ctx.sites.get(route.sites[1]);
 const heading=axis(origin,initial);
 if(n===98){
  // Seats 50 onward actually turn at the block and the back is parallel.
  for(let number=1;number<=100;number++){
   const a=b.axis('seat-'+String(number).padStart(3,'0'));
   const facing=number<26?[0,0,-1]:number<50?axis(a,b.axis('right')):
    number<56?[0,0,-1]:number<83?[-1,0,0]:[0,0,1];
   places.push(seat(number,a,facing));
  }
  return places;
 }
 if(n===40){
  const heads=Object.values(b.sites).filter(v=>v.id.endsWith('-sky')&&v!==origin);
  const order=[origin,...heads];
  // Allow every rail a first entrant before assigning a second rider.
  for(let i=0;i<100;i++){
   const a=order[i%order.length],next=ctx.sites.get(b.routes.find(r=>r.sites[0]===a.id).sites[1]);
   const x=a.x-Math.floor(i/order.length)*39;
   places.push(seat(i+1,{...a,x},axis(a,next)));
  }
  return places;
 }
 const patches=[origin.support,b.apron].filter(Boolean).map(id=>map.space.residentSupport.get(id));
 const positions=[];
 const add=(x,z)=>{
  const p=patches.find(k=>k&&k.minX+16<=x&&x<=k.maxX-16&&k.minZ+16<=z&&z<=k.maxZ-16);
  if(!p)return;
  const dx=x-origin.x,dz=z-origin.z;
  const along=dx*heading[0]+dz*heading[2],across=dx*heading[2]-dz*heading[0];
  positions.push({x,y:origin.y,z,support:p.id,
   order:Math.hypot(across,along*.65)+Math.max(0,along)*2.2});
 };
 // Native Gravy diameter is 32. Do not admit a seat on a vertical face.
 // Start the first rider at the entrance used to prove the physical path.
 for(let k=-20;k<=20;k++)for(let j=-16;j<=16;j++)add(origin.x+k*34,origin.z+j*34);
 positions.sort((a,b)=>a.order-b.order);
 for(const p of positions){
  if(standingOn(map.space,p.x,p.z,p.support)?.[1]!==origin.y)continue;
  places.push(seat(places.length+1,p,heading));
  if(places.length===100)break;
 }
 return places;
}
export function registration(map,level){
 const g=map.ratWorld?.ctx.blocks.get(level),c=map.sharedJungle;
 if(!g)throw Error('Unknown registered course');
 if(level===1){
  const race=map.ratWorld.race;
  const paid=c.raceRecordId===levelOneId&&c.lineup.formation===levelOneFormation&&
   [levelOneId,levelOneId+'/atlas-1'].includes(map.space.terrainRevision)&&race.entryFee===1;
  if(!paid&&(c.raceRecordId!==openingId||race.entryFee!==undefined))throw Error('Incompatible native registration');
  if(c.coins!==race.coins||c.exit!==race.exit||c.checkpoints!==race.checkpoints||
     c.lineup.seats.length!==100||c.lineup!==map.ratWorld.lineup||
     c.lineup.seats.some((s,i)=>s.number!==i+1))throw Error('Incompatible native registration');
  return {course:g.id,level,id:c.raceRecordId,...(paid?{entryFee:race.entryFee}:{}),seats:c.lineup.seats,start:point(c.lineup.start),
   coins:c.coins,checkpoints:c.checkpoints,exit:point(c.exit),source:'Super S9 start and lower planks / Jungle Cliffside ¶274–306'};
 }
 if(!memo.has(map))memo.set(map,new Map());
 const existing=memo.get(map);
 if(existing.has(level))return existing.get(level);
 const entry=map.ratWorld.ctx.sites.get(g.entry);
 const rules={course:g.id,level,id:g.id+'/'+map.space.terrainRevision,seats:drafting(map,g,entry),start:entry,
  coins:practiceCoins(map.ratWorld,g),checkpoints:g.checkpoints??[],exit:g.exit??null,source:g.source,provisional:true};
 existing.set(level,rules);
 return rules;
}
