// Super Jump Ball, exported lines 575–619. State belongs to a player, not the
// physical course currently under the player. No payout touches a production save.
// Source paragraphs 272 and 326 are Temp copies. Only 305 belongs to a level.
export const missionSource=Object.freeze({
  rules:[575,576,579,580,592,598,610,611,618,619],templates:[768,890],
  jungle:{at:838,status:'draft',level:1,reward:'Jungle Cliffside · reverse gate'},
  sparkle:{at:1024,status:'outcome',level:5,reward:'Sparkle Ball pairing'},
  shadow:{at:1081,status:'outcome',level:7,reward:'Shadow Ball skin'},
  wooden:{at:1171,status:'outcome',level:11,reward:'Unlocked homeball'},
  neverbrake:{at:1379,status:'authored',level:21,reward:'Void Dragrace'},
  crazy:{at:1401,status:'authored',level:22,reward:'Crazy Ball'},
  tech:{at:1566,status:'outcome',level:29,reward:'Tech Ball homeball'},
  camera:{at:1633,status:'outcome',level:31,reward:'Camera Ball form'},
  film:{at:1643,status:'authored',level:31,reward:'Camera Ball'}
});
const valid=n=>Number.isInteger(n)&&n>=1&&n<=100;
// Both exhibitions count toward the 100-course Shadow exercise only.
export const isExhibition=n=>n===11||n===84;
const labels={
  jungle:'Pass 1, take the cut, collect on the far side and return through 2 from behind. Clear 3 and finish.',
  sparkle:'Take the high launch, pair with a different ball and finish.',
  shadow:'Climb the scaffolding, drop to the beach and finish in Shadow Ball.',
  wooden:'Take a side passage and finish in Wooden Ball.',
  tech:'Read the fast and slow lines and finish in Tech Ball.',
  neverbrake:'Defeat a rival and finish with Neverbrake active.',
  crazy:'Win all 100 levels in a row in Shadow Ball. Earn and spend limited retries.',
  camera:'Film the crossing and finish in Camera Ball.',
  film:'Find Camera Ball in the world and take first place.'
};
export function missionContract(key,level,form){
  const rule=Object.hasOwn(missionSource,key)?missionSource[key]:null;
  if(!rule?.level)throw Error('Unknown mission');
  level??=rule.level;
  if(!valid(level)||(!['wooden','tech','camera'].includes(key)&&level!==rule.level))
    throw Error('Unknown mission level');
  const target=String(form??level);
  return {key,level,target,id:key+'/'+level+'/'+target,text:labels[key],source:rule.at,
    method:rule.status==='authored'?'authored':'draft',reward:rule.reward};
}
export function missionState(){
  return {rotation:0,active:null,wins:[],awards:[],drops:[],retries:{},streak:[],receipts:[],forms:{},
    homes:{},maxBoss:false,cameraFound:false,shadowHeats:[],shadowComplete:null};
}
// Award retry stock only under the trial's own rules. The manuscript gives
// no numerical rate. Two is a practice cap, adjustable per level.
export function shadowResult(s,run,limit=2){
  const n=run.level;
  if(!valid(n)||!Number.isSafeInteger(limit)||limit<0)throw Error('Retry parameters');
  if(!run?.id||!run.host||(!run.finished&&!run.failed)||s.shadowHeats.includes(run.id))return false;
  s.shadowHeats.push(run.id);
  if(run.ball!=='Shadow Ball'){s.streak=[];s.shadowComplete=null;return false;}
  if(!run.won){
    if(run.retry===true&&s.retries[n]>0)s.retries[n]--;
    else {s.streak=[];s.shadowComplete=null;}
    return false;
  }
  if(run.earnedRetry===true)s.retries[n]=Math.min(limit,(s.retries[n]??0)+1);
  if(s.streak.includes(n))return false;
  s.streak.push(n);
  if(s.streak.length===100){s.shadowComplete=run.id;return true;}
  return false;
}
// Mission observations are reset per race. A failed gate touch never counts.
export function missionRun({id,level,host,ball}){
  if(!id||!valid(level)||!host)throw Error('Missing race identity');
  return {id,level,host,ball,won:false,finished:false,gate:0,cut:false,farPick:false,
    reverse:false,rival:false,neverbrake:false,seen:[]};
}
export function observeMission(r,e){
  if(r.finished||r.id!==e.id||r.host!==e.host||r.level!==e.level)return false;
  if(e.kind==='gate'){
    if(e.number!==r.gate+1||e.accepted!==true||e.number>3)return false;
    r.gate=e.number;
    if(e.number===2)r.reverse=r.farPick&&e.direction===-1;
  }else if(e.kind==='cut'&&r.gate===1)r.cut=true;
  else if(e.kind==='far-pick'&&r.cut&&r.gate===1)r.farPick=true;
  else if(e.kind==='rival-defeated')r.rival=true;
  else if(e.kind==='finish'){
    if(!Number.isSafeInteger(e.place)||e.place<1||e.place>100)return false;
    r.finished=true;r.won=e.place===1;r.neverbrake=e.neverbrake===true;
  }else if(e.kind==='site'&&typeof e.site==='string'){
    if(!r.seen.includes(e.site))r.seen.push(e.site);
  }else return false;
  return true;
}
function earned(s,c,r){
  if(!r.finished||c.key!=='crazy'&&c.level!==r.level)return false;
  const passed=key=>r.seen.includes(key);
  switch(c.key){
    case 'jungle':return r.reverse&&r.gate===3;
    case 'neverbrake':return r.rival&&r.neverbrake;
    case 'crazy':return r.ball==='Shadow Ball'&&r.won&&s.streak.length===100&&s.shadowComplete===r.id;
    case 'film':return s.cameraFound&&r.won;
    case 'camera':return r.ball==='Camera Ball'&&passed('filmed');
    case 'shadow':return r.ball==='Shadow Ball'&&passed('scaffold')&&passed('beach')&&
      r.seen.indexOf('scaffold')<r.seen.indexOf('beach')&&
      (c.target!=='Shadow Shadow Ball'||(r.requiredSkins?.length>0&&r.requiredSkins.every(v=>s.forms['shadow/'+v])));
    case 'wooden':return (r.ball==='Wooden Ball'||r.ball==='Legendary Wooden Ball')&&(r.trial?passed('wood-clear'):passed('side'));
    case 'tech':return r.ball==='Tech Ball'&&(r.trial?passed('fast-read')&&passed('slow-read'):passed('fast')&&passed('slow'));
    case 'sparkle':return r.ball==='Sparkle Ball'&&passed('launch')&&passed('pair');
    default:return false;
  }
}
// Offers rotate among earlier venues after a real win. Sparse source outcomes
// have proposed tests. A caller can supply a curated rotation of those contracts.
export function offerMissions(s,win,pool,finisher){
  if(!win.finished||!win.won||!valid(win.level)||isExhibition(win.level)||s.active||!win.id||!win.host||s.receipts.includes(win.id)||s.wins.includes(win.id))return null;
  if(!pool){
    pool=['jungle','sparkle','shadow','neverbrake','crazy','film'].map(k=>missionContract(k));
    for(let n=1;n<win.level;n++)pool.push(missionContract('wooden',n),missionContract('tech',n));
  }
  const choices=pool.filter((v,i)=>v.level<win.level&&!isExhibition(v.level)&&v.id&&pool.findIndex(w=>w.id===v.id)===i);
  if(choices.length<3||new Set(choices.map(v=>v.level)).size<2)return null;
  const offset=s.rotation%choices.length,ordered=choices.slice(offset).concat(choices.slice(0,offset));
  const offers=ordered.slice(0,Math.min(5,ordered.length));
  if(new Set(offers.map(v=>v.level)).size===1)offers[offers.length-1]=ordered.find(v=>v.level!==offers[0].level);
  const final=finisher??offers[s.rotation%offers.length].id;
  if(!offers.some(x=>x.id===final))throw Error('Finisher must be offered');
  s.wins.push(win.id);s.rotation++;
  return s.active={origin:win.level,opened:win.id,offers,finisher:final,held:[],cleared:[],
    sealedBy:null,travelled:false,tunnel:false,destination:null};
}
export function journey(s,kind,level){
  if(!s.active?.sealedBy)return false;
  if(kind==='tunnel'){s.active.tunnel=true;return true;}
  if(kind!=='road'||!valid(level)||isExhibition(level)||level<=s.active.origin||s.active.tunnel)return false;
  s.active.travelled=true;s.active.destination=level;
  return true;
}
export function settleMission(s,run,contractId){
  const a=s.active;
  if(!a||!run.finished||!run.id||run.id===a.opened||s.receipts.includes(run.id))return 'ineligible';
  const c=a.offers.find(v=>v.id===contractId);
  if(isExhibition(run.level)&&c?.key!=='crazy')return 'ineligible';
  if(!c||a.cleared.includes(c.id)||!earned(s,c,run))return 'outstanding';
  if(c.id===a.finisher&&!run.won)return 'needs-win';
  a.cleared.push(c.id);a.held.push({id:c.id,key:c.key,level:c.level,target:c.target,reward:c.reward,earned:run.id});
  s.receipts.push(run.id);
  if(c.id===a.finisher){a.sealedBy=run.id;a.tunnel=false;a.travelled=false;a.destination=null;}
  return 'held';
}
export function cashOut(s,run){
  const a=s.active;
  if(!a?.sealedBy||!run.finished||!run.won||!run.id||!valid(run.level)||isExhibition(run.level)||run.level<a.origin||
     s.receipts.includes(run.id)||s.wins.includes(run.id))return null;
  if(run.level>a.origin&&(!a.travelled||a.tunnel||a.destination!==run.level))return null;
  const result={origin:a.origin,level:run.level,won:run.id,items:a.held.slice(),
    bonusCount:a.cleared.length,higherBonus:run.level>a.origin};
  for(const v of result.items){
    s.forms[v.key+'/'+v.target]=true;
    if(v.key==='wooden')s.forms['home/'+v.level]='unlocked';
  }
  s.awards.push(result);s.receipts.push(run.id);s.active=null;
  return result;
}
export function dropMission(s,lot,where){
  if(!s.active||!lot||s.drops.includes(lot)||!where||![where.x,where.y,where.z].every(Number.isFinite))return null;
  const items=s.active.held.slice();
  s.drops.push(lot);s.active=null;
  return {lot,where:{...where},items,taken:false};
}
export function recoverStake(s,lot,feet){
  if(!s.active||!lot?.items.length||lot.taken||!feet||
     !(Math.hypot(feet.x-lot.where.x,feet.y-lot.where.y,feet.z-lot.where.z)<=22))return false;
  lot.taken=true;s.active.held.push(...lot.items);
  return true;
}
export function winnerResidence(home,winner,away){
  if(!winner)return home;
  if(away&&home?.owner&&winner!==home.owner)
    return {owner:home.owner,residents:[home.owner,winner],winner,challenge:true};
  return {owner:winner,winner,residents:[winner],challenge:false};
}
