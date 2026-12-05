// Deterministic room logic. Coordinates are fixed-point integers (64 units per CSS unit).
export const S=64, W=640*S, H=400*S, R=12*S, LIMIT=8;
const CARDINAL=3*S, DIAG=136, P=8*S, PD=362, FIRE=12;
export function room(){return {tick:0,nextShot:1,players:{},shots:[],events:[]};}
export function join(s,id){if(Object.keys(s.players).length>=LIMIT || !/^[1-8]$/.test(id) || s.players[id])return false;
 const n=Number(id)-1;s.players[id]={x:(n%2?510:130)*S,y:(100+Math.floor(n/2)*65)*S,dx:n%2?-1:1,dy:0,hp:100,cool:0,last:0};return true;}
export function leave(s,id){delete s.players[id];s.shots=s.shots.filter(x=>x.owner!==id);}
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
const ok=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
export function validInput(v,round=false){const grab=round&&v!==null&&typeof v==='object'&&Object.hasOwn(v,'grab');return v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===(grab?7:6)&&(!grab||ok(v.grab,0,1))&&ok(v.seq,1,2147483647)&&ok(v.x,-1,1)&&ok(v.y,-1,1)&&ok(v.dx,-1,1)&&ok(v.dy,-1,1)&&(v.fire===0||v.fire===1);}
export function step(s,commands={},mode=null){
 s.tick++;s.events=[];
 for(const id of Object.keys(s.players).sort()){
  const a=s.players[id],c=commands[id];
  if(a.cool>0)a.cool--;
  if(!validInput(c,mode!==null)||c.seq<=a.last)continue;
  a.last=c.seq;
  if(a.hp===0)continue;
  if(c.dx||c.dy){a.dx=c.dx;a.dy=c.dy;}
  const diagonal=c.x!==0&&c.y!==0;
  const speed=mode?.moveSpeed?.(id,diagonal)??(diagonal?DIAG:CARDINAL);
  const x=clamp(a.x+c.x*speed,R,W-R), y=clamp(a.y+c.y*speed,R,H-R);
  if(!Object.entries(s.players).some(([other,b])=>id!==other&&b.hp>0&&(b.x-x)**2+(b.y-y)**2<(2*R)**2)){a.x=x;a.y=y;}
  if(c.fire&&a.cool===0&&(mode?.mayFire?.(id)??true)){a.cool=FIRE;const speed=a.dx&&a.dy?PD:P;
   const shot={id:s.nextShot++,owner:id,x:a.x,y:a.y,vx:a.dx*speed,vy:a.dy*speed};
   if(mode?.shotDamage)shot.damage=mode.shotDamage(id);
   s.shots.push(shot);}
 }
 const rest=[];
 const hitRadius=mode?.hitRadius??R;
 for(const shot of s.shots){
  shot.x+=shot.vx;shot.y+=shot.vy;
  if(shot.x<0||shot.x>W||shot.y<0||shot.y>H)continue;
  const id=Object.keys(s.players).sort().find(id=>{
   const target=s.players[id];
   return id!==shot.owner&&target.hp>0&&(mode?.canHit?.(shot.owner,id)??true)&&
    (target.x-shot.x)**2+(target.y-shot.y)**2<=hitRadius**2;
  });
  if(!id){rest.push(shot);continue;}
  if(mode?.onHit){mode.onHit(s,shot,id);continue;}
  const a=s.players[id];a.hp=Math.max(0,a.hp-(shot.damage??25));
  s.events.push({tick:s.tick,type:a.hp?'hit':'down',shot:shot.id,from:shot.owner,to:id,hp:a.hp});
 }
 s.shots=rest;return s;
}
