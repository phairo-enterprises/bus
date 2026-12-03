// All mutation entry points execute in the host's single World transaction.
// A verified objective total never moves with a wallet or an exchange.
const max=(1n<<64n)-1n;
const glob='gravy-globs';
const portalNames=new Map([['portal.point.use','Point portal uses'],['portal.link.use','Link portal uses'],['portal.digital.use','Digital world portal uses']]);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const objectiveKey=s=>typeof s==='string' && /^[a-z][a-z0-9_.:-]{0,79}$/.test(s);
const amount=s=>typeof s==='string' && /^[1-9][0-9]{0,19}$/.test(s) && BigInt(s)<=max ? BigInt(s) : null;
const failure=(status,code,error)=>({status,code,error});
const invalid=()=>failure(400,'invalid_currency_command','Check the currency, objective and positive whole-unit amounts.');
const insufficient=()=>failure(409,'insufficient_balance','The spendable balance is too low.');
const pair=(a,b)=>JSON.stringify([a,b]);
function wallet(db,owner,currency){
  const id=pair(owner,currency);
  return db.currencyWallet.id.find(id)??{id,owner,currency,balance:0n};
}
function store(table,key,row){
  if(table[key].find(row[key]))table[key].update(row);else table.insert(row);
}
export function worldCurrencyBalance(db,owner,currency){
  return currency===glob ? db.globPlayer.owner.find(owner)?.balance??0n : wallet(db,owner,currency).balance;
}
function setBalance(db,owner,currency,balance){
  if(currency===glob){
    const row=db.globPlayer.owner.find(owner)??{owner,sets:0n,mined:0n,latest:'',abilities:0};
    store(db.globPlayer,'owner',{...row,balance});
  }else store(db.currencyWallet,'id',{...wallet(db,owner,currency),balance});
}
function fee(db,owner,entries,key){
  if(typeof key!=='string'||!key.length||key.length>336||!entries.length)return invalid();
  const id=pair('fee/'+owner,key),detail=JSON.stringify(entries),prior=db.currencyReceipt.id.find(id);
  if(prior)return prior.detail===detail?{ok:true}:failure(409,'fee_conflict','This receipt already records a different fee.');
  for(const [currency,units] of entries){
    if(!Number.isSafeInteger(units)||units<1)return invalid();
    if(worldCurrencyBalance(db,owner,currency)<BigInt(units))return insufficient();
  }
  for(const [currency,units] of entries)setBalance(db,owner,currency,worldCurrencyBalance(db,owner,currency)-BigInt(units));
  db.currencyReceipt.insert({id,detail});return {ok:true};
}
export function chargePlateFee(db,owner,units,key){return fee(db,owner,[[glob,units]],'plate/'+key);}
export function spendPortalUses(db,owner,amounts,key){
  const entries=Object.entries(amounts).sort(([a],[b])=>a<b?-1:a>b?1:0);
  return entries.every(([id])=>portalNames.has(id))?fee(db,owner,entries,'portal/'+key):invalid();
}

// Trusted simulation and verifier calls only. Labels, balance transfers and
// client coordinates have no path into objective progress.
export function addSimulatedTravel(db,owner,travel){
  // The seat's advanced tick commits alongside these totals, so a retried sync
  // cannot reapply any interval. Keeping one row per mode avoids a row per metre.
  for(const objective of ['walking','running']){
    if(!travel[objective])continue;
    const id=pair(owner,objective),total=(db.currencyObjective.id.find(id)?.total??0n)+BigInt(travel[objective]);
    if(total>max)throw Error('Movement total exceeds capacity.');
    store(db.currencyObjective,'id',{id,owner,objective,total});
  }
}
export function recordWorldObjective(db,owner,objective,proofId,units){
  const n=amount(String(units));
  if(!objectiveKey(objective)||!n||!owner||typeof proofId!=='string'||!proofId||proofId.length>320)return invalid();
  const id=pair('proof/'+objective,proofId),detail=pair(owner,String(n)),prior=db.currencyReceipt.id.find(id);
  if(prior)return prior.detail===detail?{ok:true}:failure(409,'proof_conflict','This evidence has already been used.');
  const k=pair(owner,objective),total=(db.currencyObjective.id.find(k)?.total??0n)+n;
  if(total>max)return failure(409,'capacity','Objective total exceeds capacity.');
  if(portalNames.has(objective)){
    const balance=worldCurrencyBalance(db,owner,objective)+n;
    if(balance>max)return failure(409,'capacity','Portal wallet exceeds capacity.');
    setBalance(db,owner,objective,balance);
  }
  store(db.currencyObjective,'id',{id:k,owner,objective,total});
  db.currencyReceipt.insert({id,detail});return {ok:true};
}
export function attestWorldObjective(tx,raw){
  const issuer=tx.env.WORLD_OBJECTIVE_VERIFIER;
  if(!issuer||issuer.toLowerCase()!==tx.sender.toHexString().toLowerCase())return failure(403,'verifier_required','A World objective verifier is required.');
  const p=parse(raw);
  if(!p||!/^([0-9a-f]{64})$/i.test(p.owner)||!objectiveKey(p.objective)||portalNames.has(p.objective)||
      ['subgame-zero.set','subgame-zero.all-globs'].includes(p.objective)||p.objective.startsWith('subgame-zero.level:')||!amount(p.units)||
      typeof p.proofId!=='string'||!p.proofId||p.proofId.length>240)return invalid();
  return recordWorldObjective(tx.db,p.owner.toLowerCase(),p.objective,'verified/'+p.proofId,p.units);
}
function parse(raw){
  if(typeof raw!=='string'||raw.length>2048)return null;
  try{return JSON.parse(raw);}catch{return null;}
}
const known=(db,id)=>typeof id==='string' && (id===glob||portalNames.has(id)||db.creatorCurrency.id.find(id));
function page(table,offset){
  const rows=[];let i=0;
  for(const row of table.iter()){if(i++<offset)continue;if(rows.length===24)return {rows,more:true};rows.push(row);}
  return {rows,more:false};
}
function remainingProgress(db,owner,rule){
  const earned=db.currencyObjective.id.find(pair(owner,rule.objective))?.total??0n;
  return earned-(db.currencyClaim.id.find(pair(owner,rule.id))?.used??0n);
}
function view(db,owner,offset){
  const currencies=page(db.creatorCurrency,offset),offers=page(db.currencyOffer,offset);
  const balances=[glob,...portalNames.keys()].map(id=>({id,name:portalNames.get(id)??'Gravy Globs',balance:String(worldCurrencyBalance(db,owner,id))}));
  for(const row of db.currencyWallet.owner.filter(owner)){
    if(portalNames.has(row.currency))continue;
    const c=db.creatorCurrency.id.find(row.currency);
    if(c)balances.push({id:c.id,name:c.name,balance:String(row.balance)});
  }
  return {owner,offset,more:currencies.more||offers.more,balances,
    currencies:currencies.rows.map(c=>({id:c.id,name:c.name,mine:c.owner===owner,printed:String(c.printed),reserve:String(c.reserve),
      rules:Array.from(db.currencyReward.currency.filter(c.id),rule=>({objective:rule.objective,required:String(rule.required),
        reward:String(rule.reward),progress:String(remainingProgress(db,owner,rule))}))})),
    offers:offers.rows.map(o=>({...o,mine:o.owner===owner,giveUnits:String(o.giveUnits),takeUnits:String(o.takeUnits)}))};
}
function mutate(db,owner,p){
  if(p.action==='create'){
    const name=typeof p.name==='string'?p.name.normalize('NFKC').trim():'',required=amount(p.required),reward=amount(p.reward),printed=amount(p.units);
    if(!name||name.length>64||/[\u0000-\u001f\u007f]/.test(name)||!objectiveKey(p.objective)||!required||!reward||!printed||reward>printed)return invalid();
    const id='creator-'+p.request;
    if(db.creatorCurrency.id.find(id))return failure(409,'id_conflict','Currency identifier already exists.');
    db.creatorCurrency.insert({id,owner,name,objective:p.objective,printed,reserve:printed});
    db.currencyReward.insert({id:pair(id,p.objective),currency:id,objective:p.objective,required,reward});
    return {ok:true,currency:id};
  }
  if(['print','mine','addObjective'].includes(p.action)){
    const c=typeof p.currency==='string'&&db.creatorCurrency.id.find(p.currency);
    if(!c)return failure(404,'unknown_currency','Choose a creator currency.');
    if(p.action==='addObjective'){
      if(c.owner!==owner)return failure(403,'owner_required','Only the issuer can add an objective.');
      const required=amount(p.required),reward=amount(p.reward);
      if(!objectiveKey(p.objective)||!required||!reward)return invalid();
      const id=pair(c.id,p.objective);
      if(db.currencyReward.id.find(id))return failure(409,'existing_rule','This currency already rewards that objective.');
      db.currencyReward.insert({id,currency:c.id,objective:p.objective,required,reward});return {ok:true};
    }
    if(p.action==='print'){
      if(c.owner!==owner)return failure(403,'owner_required','Only the issuer can print this currency.');
      const n=amount(p.units);
      if(!n||c.printed+n>max)return invalid();
      db.creatorCurrency.id.update({...c,printed:c.printed+n,reserve:c.reserve+n});
      return {ok:true};
    }
    const rule=db.currencyReward.id.find(pair(c.id,p.objective??c.objective));
    if(!rule)return failure(404,'unknown_rule','The issuer has not selected that objective.');
    const completed=remainingProgress(db,owner,rule)/rule.required,funded=c.reserve/rule.reward,sets=completed<funded?completed:funded;
    if(!sets)return failure(409,'not_earned','More verified objective progress or printed reserve is required.');
    const payout=sets*rule.reward,id=pair(owner,rule.id),used=(db.currencyClaim.id.find(id)?.used??0n)+sets*rule.required;
    store(db.currencyClaim,'id',{id,used});
    setBalance(db,owner,c.id,worldCurrencyBalance(db,owner,c.id)+payout);
    db.creatorCurrency.id.update({...c,reserve:c.reserve-payout});
    return {ok:true,mined:String(payout)};
  }
  if(p.action==='offer'){
    const give=amount(p.giveUnits),take=amount(p.takeUnits);
    if(!known(db,p.give)||!known(db,p.take)||p.give===p.take||!give||!take)return invalid();
    const balance=worldCurrencyBalance(db,owner,p.give);
    if(balance<give)return insufficient();
    if(db.currencyOffer.id.find(p.request))return failure(409,'id_conflict','Offer identifier already exists.');
    setBalance(db,owner,p.give,balance-give);
    db.currencyOffer.insert({id:p.request,owner,give:p.give,take:p.take,giveUnits:give,takeUnits:take});
    return {ok:true,offer:p.request};
  }
  if(p.action==='accept'||p.action==='cancel'){
    if(!uuid.test(p.offer))return invalid();
    const o=db.currencyOffer.id.find(p.offer);
    if(!o)return failure(404,'closed_offer','This offer is already closed.');
    if((p.action==='cancel')!==(o.owner===owner))return failure(403,'offer_owner','Only another player can accept an offer. Its owner can cancel it.');
    const proceeds=worldCurrencyBalance(db,owner,o.give)+o.giveUnits;
    if(proceeds>max)return invalid();
    if(p.action==='accept'){
      const available=worldCurrencyBalance(db,owner,o.take),seller=worldCurrencyBalance(db,o.owner,o.take)+o.takeUnits;
      if(available<o.takeUnits)return insufficient();
      if(seller>max)return invalid();
      setBalance(db,owner,o.take,available-o.takeUnits);setBalance(db,o.owner,o.take,seller);
    }
    setBalance(db,owner,o.give,proceeds);db.currencyOffer.id.delete(o.id);
    return {ok:true};
  }
  return invalid();
}
export function currencyCommand(tx,session,raw,printGlobs){
  const p=parse(raw),owner=tx.sender.toHexString();
  if(!uuid.test(session)||!p)return invalid();
  const admission=tx.db.worldAdmission.sessionKey.find(owner+'/'+session.toLowerCase());
  const seat=admission&&tx.db.worldSeat.id.find(admission.serial.toString(16).padStart(16,'0'));
  if(!seat||Number(tx.timestamp.microsSinceUnixEpoch/1000n)-JSON.parse(seat.body).lastSeen>=30000)return failure(401,'seat_expired','An active World seat is required.');
  if(p.action==='view')return {...view(tx.db,owner,Number.isSafeInteger(p.offset)&&p.offset>=0?p.offset:0),
    globIssuer:tx.env?.GLOB_PRINT_ISSUER?.toLowerCase()===owner.toLowerCase()};
  if(!uuid.test(p.request))return invalid();
  // Earlier creator panels used this shorthand for the same collection set.
  if(p.objective==='subgame-zero.set')p.objective='subgame-zero.all-globs';
  const id=pair('command/'+owner,p.request),prior=tx.db.currencyReceipt.id.find(id);
  if(prior){const saved=JSON.parse(prior.detail);return saved.raw===raw?saved.result:failure(409,'request_conflict','This request already has a different instruction.');}
  const result=p.action==='printGlobs'&&printGlobs?printGlobs(tx,JSON.stringify({reference:p.request,units:p.units,unitsPerSet:p.reward})):mutate(tx.db,owner,p);
  if(result.ok)tx.db.currencyReceipt.insert({id,detail:JSON.stringify({raw,result})});
  return result;
}
