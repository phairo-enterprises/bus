// The manuscript describes unlocks and leaves most routes open. Every added
// action has a draft label. Never treat the two generic Temp rows as offers.
import {missionContract} from './missions.js';
import {homeballs,names,shadowSkins,trialBall} from './balls.js';
const leaf=k=>k.slice(8);
const show=k=>leaf(k).replaceAll('-',' ');
const memo=new WeakMap();
const visitable=(model,c,k)=>model.ctx.sites.has(k)&&k!==c.entry&&k!==c.terminal;
function build(model,c){
 const prime=c.routes.find(r=>r.role==='primary'),n=c.number;
 const route=n===1?c.routes.find(r=>leaf(r.id)==='long-way'):n===99?c.routes.find(r=>leaf(r.id)==='way-up'):prime;
 const main=new Set(c.routes.filter(t=>t===route||n===1&&['bank-line','first-out','rock-turn'].includes(leaf(t.id))).flatMap(t=>t.sites));
 const alt=c.routes.filter(t=>!['primary','survey','grid','approach','housing','interior','measured','world-crossing'].includes(t.role)
   &&main.has(t.sites[0])&&main.has(t.sites.at(-1))&&t.sites.length>=3)
  .map(r=>({path:r.id,site:r.sites.slice(1,-1).find(k=>!main.has(k)&&visitable(model,c,k))})).find(r=>r.site);
 const target=route.sites.slice(1,-1).filter(k=>visitable(model,c,k));
 const place=target[Math.floor(target.length*.48)]??route.sites.at(-1);
 const wood=n===1?'rat-001/cut-land':alt?.site??place;
 const item=homeballs[n-1];
 return {level:n,at:place,wood,kind:n===1||alt?'side':'leap',line:route.id,
  branch:n===1?'rat-001/high-cut':alt?.path??null,home:item.name,source:item.line,authority:item.note};
}
export function trialAtlas(model){
 if(!memo.has(model))memo.set(model,model.courses.map(c=>build(model,c)));
 return memo.get(model);
}
export function offerCard(model,key,level,form){
 const draft=trialAtlas(model)[level-1],site=key==='wooden'?draft.wood:draft.at;
 const base=missionContract(key,level,form);
 const label=show(site);
 const text=key==='wooden'?
  (draft.kind==='leap'?'Jump from '+label:'Take the side route through '+label)+' and finish in Legendary Wooden Ball.':
  key==='tech'?'Read '+label+' at a run, then roll slowly on the same landing. Finish in Tech Ball.':
  key==='camera'?'Film '+label+' and finish in Camera Ball. Keep your original stats.':base.text;
 return {...base,text,site,ball:trialBall(key),draft:draft.kind,home:draft.home,hasAssignment:!!draft.home};
}
export function rotatingPool(model,s){
 const cards=[],next=(k,level,name)=>cards.push(offerCard(model,k,level,name));
 next('jungle',1);next('neverbrake',21);
 const target=names.filter(n=>n!=='Sparkle Ball'&&!s.forms['sparkle/'+n]);
 if(target.length)next('sparkle',5,target[s.rotation%target.length]);
 const skins=shadowSkins.filter(n=>!s.forms['shadow/'+n]);
 if(skins.length)next('shadow',7,skins[s.rotation%skins.length]);
 else if(!s.forms['shadow/Shadow Shadow Ball'])next('shadow',7,'Shadow Shadow Ball');
 if(!s.forms['crazy/22'])next('crazy',22);
 for(const d of trialAtlas(model)){
  // Withhold an unresolved prize from the rotation while keeping its
  // practice test in the 100-level crosswalk.
  if(!d.home)continue;
  if(!s.forms['home/'+d.level])next('wooden',d.level,d.home);
  if(!s.forms['tech/'+d.home])next('tech',d.level,d.home);
  if(s.cameraUnlocked&&!s.forms['camera/'+d.home])next('camera',d.level,d.home);
 }
 for(const [i,form]of names.filter(name=>!homeballs.some(p=>p.name===name)).entries()){
  if(s.cameraUnlocked&&!s.forms['camera/'+form])next('camera',31,form);
 }
 return cards;
}
export function reelRack(){
 const reels=[],loose=[];
 return {
  reels,loose,
  get count(){return reels.reduce((a,b)=>a+b,0);},
  load(place,amount=15){
   if(!Number.isInteger(amount)||amount<1||amount>15||!place)return false;
   const i=reels.findIndex(v=>v<amount);
   if(i>=0){
    loose.push({where:{...place},left:reels[i],taken:false});
    reels.splice(i,1,amount);return true;
   }
   if(reels.length===2)return false;
   reels.push(amount);return true;
  },
  use(){
   if(!reels.length)return false;
   if(!--reels[0])reels.shift();
   return true;
  },
  take(item,feet){
   const p=item?.where;
   if(!p||item.taken||!feet?.grounded||Math.hypot(p.x-feet.x,p.y-feet.y,p.z-feet.z)>22)return false;
   if(!this.load(feet,item.left))return false;
   item.taken=true;return true;
  }
 };
}
