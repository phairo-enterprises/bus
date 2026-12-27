import {PLATE_HZ} from './plate-movement.js';
import {acceptsJungleCheckpoint,occupiesStartingBlock,jungleSeats} from './jungle-lineup.js';

// The device clock advances in simulation frames. A reservation fixes the
// signal frame once, even after saving, switching views or reopening a file.
export const lineupTicks=30*PLATE_HZ;
export const junglePlayer='Local player';
const first='rat-001',second='rat-002';
const whole=n=>Number.isSafeInteger(n)&&n>=0;
const actorId=id=>id===junglePlayer || (typeof id==='string' && /^jungle-(?:[1-9][0-9]?|100)$/.test(id));
const starter=1;
const afterEntry=balance=>balance?balance-1:0;
const vacant=()=>({version:1,globs:starter,banked:0,claims:0,issued:0,holder:null,residents:[],away:false,winner:null,ticket:null});
const invalid=()=>{throw Error('Invalid local Jungle race save.');};
const registered=course=>course.raceRecordId==='rat-001/super-s9-r11-1';
const owners=(course,ticket)=>jungleSeats(course.lineup.seats,ticket).map(r=>r.owner);

function read(saved,course){
  if(saved===undefined)return vacant();
  const s=structuredClone(saved);
  if(s?.version!==1 || ![s.globs,s.banked,s.claims,s.issued].every(whole) || s.claims>s.issued ||
    (s.winner!==null && !actorId(s.winner)) || (s.holder!==null && !actorId(s.holder)) ||
    typeof s.away!=='boolean' || !Array.isArray(s.residents) || s.residents.length>2 ||
    !s.residents.every(actorId) || new Set(s.residents).size!==s.residents.length ||
    (s.holder===null ? s.residents.length || s.away : s.residents[0]!==s.holder))invalid();
  if(s.peaks!==undefined){
    const p=s.peaks;
    if(!p || !actorId(p.winner) || !actorId(p.holder) || typeof p.away!=='boolean' ||
        !Array.isArray(p.residents) || p.residents.length>2 || p.residents[0]!==p.holder ||
        !p.residents.every(actorId) || new Set(p.residents).size!==p.residents.length)invalid();
  }
  const t=s.ticket;
  if(t!==null){
    if(!t || t.id!==s.issued || !t.id || !whole(t.remaining) || t.remaining>lineupTicks ||
      (t.free!==undefined && (t.free!==true || t.kind!=='race')) ||
      !['race','advance','spectator'].includes(t.kind) || !acceptsJungleCheckpoint(course,t.source) ||
      t.destination!==(t.kind==='race'?first:second) || !['reserved','racing','forfeit','finished','admitted'].includes(t.phase) ||
      (t.remaining>0)!==(t.phase==='reserved') || !whole(t.number) || t.number>100 ||
      (t.kind==='race' ? !t.number || t.number>2 || t.owner!==junglePlayer || t.phase==='admitted' ||
        (t.defender!==null && !actorId(t.defender)) || typeof t.absent!=='boolean' ||
        t.number!==(t.defender && t.defender!==junglePlayer?2:1) : t.number!==0 || t.owner!==null ||
        !['reserved','admitted'].includes(t.phase) && !(t.kind==='advance' && t.phase==='finished')))invalid();
    if(t.startLock!==undefined && (t.kind!=='race' || t.phase!=='reserved' ||
        !['held','broken'].includes(t.startLock)))invalid();
    if(t.kind==='advance' && t.phase==='finished' && (!s.peaks || t.full!==true ||
        (s.peaks.winner===junglePlayer)!==(t.place===1)))invalid();
    if(t.phase==='finished' && (!whole(t.place) || t.place<1 || t.place>100 || !whole(t.ticks) || !t.ticks))invalid();
  }
  if(s.rivalGlobs!==undefined){
    const wallets=s.rivalGlobs;
    if(!wallets || Object.getPrototypeOf(wallets)!==Object.prototype || Object.keys(wallets).length<99 ||
        Object.entries(wallets).some(([id,n])=>id===junglePlayer || !actorId(id) || !whole(n)))invalid();
    if(t?.kind==='race' && registered(course) &&
        owners(course,t).some(id=>!Object.hasOwn(wallets,id)))invalid();
  }
  return s;
}

// Roles belong to the seat, including an absent titleholder represented by
// a stand-in. The race journal and all personal bests stay in World's Fastest.
export function awardJungleHouse(state,winner){
  if(!actorId(winner))invalid();
  const previous=state.holder;
  state.winner=winner;
  if(previous===winner)return;
  if(previous && state.away){
    state.residents=[previous,winner];
    return;
  }
  state.holder=winner;
  state.residents=[winner];
  state.away=false;
}

// Both the device schedule and a World owner must use the registered grid.
// Inspecting it does not start a countdown or create a local ticket.
export function jungleGrid(course){
  if(course?.id!==first || course.next!==second || course.lineup?.seats?.length!==100 || !course.raceRecordId)
    throw Error('Unregistered Jungle starting grid.');
  return course.lineup.seats;
}
export function createJungleSchedule(course,saved){
  jungleGrid(course);
  const state=read(saved,course);
  const snapshot=()=>structuredClone(state);
  // The reservation owns the opening amounts until settlement. Legacy fields
  // started at zero. Reading one must never grant, spend or change the file.
  function rivalBalances(){
    const t=state.ticket;
    if(!registered(course) || t?.kind!=='race' || !['reserved','racing'].includes(t.phase))return new Map();
    return new Map(owners(course,t).map(id=>[id,state.rivalGlobs?.[id]??0]));
  }
  function updateHouse({houseOwner,housing}){
    if(!actorId(houseOwner) || !Array.isArray(housing?.residents) || housing.residents[0]!==houseOwner)return;
    state.holder=houseOwner;
    state.away=housing.away===true;
    state.residents=[...new Set(housing.residents.filter(actorId))].slice(0,2);
  }
  function request(kind){
    if(!['race','advance','spectator'].includes(kind) || ['reserved','racing'].includes(state.ticket?.phase) ||
       !whole(state.issued+1))return false;
    let number=0,owner=null;
    const free=kind==='race' && state.globs===0;
    if(kind==='race'){
      number=state.holder && state.holder!==junglePlayer?2:1;
      owner=junglePlayer;
      // A spent starter or a banked wallet still allows a new start.
      // Issue a distinct ticket without crediting the wallet or bank.
      state.globs=afterEntry(state.globs);
    }else if(kind==='advance'){
      if(!state.claims)return false;
      state.claims--;
    }
    state.ticket={id:++state.issued,source:course.raceRecordId,kind,number,owner,...(free?{free}:{}),
      ...(kind==='race'?{defender:state.holder,absent:state.away}:{}),
      destination:kind==='race'?first:second,remaining:lineupTicks,phase:'reserved'};
    if(kind==='race' && registered(course)){
      const wallets=state.rivalGlobs??={};
      for(const id of owners(course,state.ticket))wallets[id]=afterEntry(wallets[id]??starter);
    }
    return {...state.ticket};
  }
  function onBlock(t,space,actor){
    const seat=course.lineup.seats[t.number-1];
    return seat.number===t.number && occupiesStartingBlock(space,seat,actor);
  }
  function lockStart(id,space,actor){
    const t=state.ticket;
    if(t?.kind!=='race' || t.phase!=='reserved' || t.id!==id || t.startLock || !onBlock(t,space,actor))return false;
    t.startLock='held';
    return true;
  }
  function advance(space,actor){
    const t=state.ticket;
    if(t?.phase!=='reserved')return;
    // A committed departure cannot be undone by returning to the mark.
    // Unlocked reservations keep the original signal-only contact rule.
    if(t.startLock==='held' && !onBlock(t,space,actor))t.startLock='broken';
    if(--t.remaining)return;
    if(t.kind==='race'){
      const admitted=t.startLock ? t.startLock==='held' : onBlock(t,space,actor);
      delete t.startLock;
      t.phase=admitted?'racing':'forfeit';
    }else{
      if(t.kind==='advance'){
        if(!whole(state.banked+state.globs))invalid();
        state.banked+=state.globs;state.globs=0;
      }
      t.phase='admitted';
    }
    return {...t};
  }
  // The caller owns native gate and pickup contact, and supplies the actual
  // ordered finishers. A forecast or a server receipt cannot finish a race.
  function finish({ticks,gateIndex,coins,order,entries,balances}){
    const t=state.ticket;
    if(t?.phase!=='racing')return false;
    const available=course.coins.reduce((n,p)=>n+p.value,0);
    if(!whole(ticks) || !ticks || gateIndex!==course.checkpoints.length ||
       !whole(coins) || state.globs+coins<course.checkpoints.at(-1).requiredCoins || coins>available ||
       !Array.isArray(order) || !order.length || order.at(-1)!==t.owner || !order.every(actorId) ||
       !whole(entries) || entries<order.length || entries>100 || new Set(order).size!==order.length)return false;
    const place=order.length,full=entries===100;
    // Accept only this grid's owners and actual totals. A pickup cannot also
    // fund another racer. Preserve an owner who sat this registration out.
    if(balances!==undefined){
      if(!registered(course) || !full || !(balances instanceof Map) || balances.size!==99 ||
          order.slice(0,-1).some(id=>!balances.has(id)))return false;
      let remaining=available-coins;
      for(const [id,opening] of rivalBalances()){
        const amount=balances.get(id);
        if(!whole(amount) || amount<opening || amount-opening>remaining)return false;
        remaining-=amount-opening;
      }
    }
    const prize=n=>n===1?0:n===2?50:n===3?25:n<=10?18:n<=49?8:0;
    const extra=prize(place);
    if(!whole(state.globs+coins+extra))invalid();
    if(balances!==undefined){
      // Check the shared pickups first. Only the owners ahead of the ticket
      // holder have finished. Keep the field's raw balances unchanged.
      const wallets={...state.rivalGlobs,...Object.fromEntries(balances)};
      for(let i=0;i<place-1;i++){
        const id=order[i];
        wallets[id]+=prize(i+1);
        if(!whole(wallets[id]))invalid();
      }
      state.rivalGlobs=wallets;
    }
    state.globs+=coins+extra;
    if(full){
      awardJungleHouse(state,order[0]);
      if(order[0]===junglePlayer)state.claims++;
    }
    Object.assign(t,{phase:'finished',place,ticks,full,coins,extra});
    return {...t};
  }
  function finishPeaks({ticks,entries,order}){
    const t=state.ticket;
    if(t?.kind!=='advance' || t.phase!=='admitted' || entries!==100 || !whole(ticks) || !ticks ||
       !Array.isArray(order) || order.length>entries || order.at(-1)!==junglePlayer ||
       !order.every(actorId) || new Set(order).size!==order.length)return false;
    // Separate titles. Banking happened once, at admission. A Peaks
    // finish cannot spend another claim or award a second Jungle payout.
    state.peaks??={holder:null,winner:null,residents:[],away:false};
    awardJungleHouse(state.peaks,order[0]);
    Object.assign(t,{phase:'finished',place:order.length,ticks,full:true});
    return {...t};
  }
  return {snapshot,request,lockStart,rivalBalances,advance,finish,finishPeaks,updateHouse,
    get startLock(){return state.ticket?.startLock;},
    get ticket(){return state.ticket?{...state.ticket}:null;}};
}
