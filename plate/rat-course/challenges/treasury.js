// These are local practice placements. Jungle values and the three gates
// come from its own registration. Other venues do not inherit that economy.
const memo=new WeakMap();
const eligible=p=>p.role!=='grid-candidate'&&!/apron|return-|seat-|landing-strip/.test(p.id);
function tokens(course,sites,value){
 const list=[],taken=new Set();
 for(const q of sites){
  const key=[q.x,q.y,q.z].join('/');
  if(taken.has(key))continue;
  taken.add(key);
  list.push({id:course+'/token/'+q.id,course,support:q.support,x:q.x,y:q.y,z:q.z,
   value:typeof value==='function'?value(q):value,placement:'proposed'});
 }
 return list;
}
function build(model,b){
 const n=b.number;
 if(n===99){
  // The lower heat's own caches can physically overlap a local race. The
  // same site in two heat inventories still has two different ownership keys.
  const pool=model.courses.filter(c=>![1,87,99].includes(c.number)).flatMap(c=>
   Object.values(c.sites).filter(p=>eligible(p)&&p.id!==c.entry&&p.support.startsWith('rat-')));
  const piles=tokens(b.id,pool,10);
  const lane=b.routes.find(t=>t.id===b.id+'/way-up').sites.slice(0,-1);
  const lower=[...lane,b.id+'/plank-bottom'].map(key=>{
   const {id,x,y,z,support}=model.ctx.sites.get(key);
   return {id:id+'/own',course:b.id,value:5,x,y,z,support,placement:'proposed'};
  });
  return lower.concat(piles);
 }
 if(b.coins)return b.coins;
 const route=keys=>keys.map(k=>b.axis(k));
 if(n===55){
  const values={wall:12,rich:18,far:20,lip:14,up:8,'near-wall':5,corner:5,'last-wall':5,inner:4,arch:2,edge:1};
  return tokens(b.id,route(Object.keys(values)),p=>values[p.id.slice(8)]);
 }
 if(n===60){
  // One opening cache. The first qualified body takes it for this heat.
  const q=b.axis('wall-0'),start={...q,id:b.id+'/first',x:q.x+181,z:q.z-110};
  return tokens(b.id,[start,...route(['wall-1','wall-2','wall-4','wall-5','coin-throat','launch','lip-end'])],
   p=>p===start?9:p.id.endsWith('/wall-2')?7:5);
 }
 if(n===15)return tokens(b.id,route(['cross','tomb','crypt','raiders']),p=>p.id.endsWith('/crypt')?20:5);
 if(n===16||n===64)return tokens(b.id,route(['side-cache','ledge','low-canyon','escape']),5);
 if(n===30)return tokens(b.id,Object.values(b.sites).filter(p=>p.id!==b.entry),p=>p.role==='safe-spot'?150:250);
 if(n===56)return tokens(b.id,Object.values(b.sites).filter(p=>/bowl-[12]$|west-[12]$|rim-6|walkback|east$|fork|pocket|crook|west$|under$|far$|turn$|bowl-[78]|landing$/.test(p.id)),p=>/bowl-[78]|landing$/.test(p.id)?75:5);
 if(n===97)return tokens(b.id,Object.values(b.sites).filter(p=>/bridge|coin|pillar|token/.test(p.id)),5);
 if(n===36||n===9||n===46||n===40||n===73){
  const selected=b.routes.filter(r=>/rail|bridge|cache|upper|descend|ridge|treasure/.test(r.id));
  return tokens(b.id,selected.flatMap(r=>r.sites.slice(1,-1).map(id=>model.ctx.sites.get(id))),5);
 }
 return [];
}
export function practiceCoins(model,b){
 if(!memo.has(b))memo.set(b,build(model,b));
 return memo.get(b);
}
