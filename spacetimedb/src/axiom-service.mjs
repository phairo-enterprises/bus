// Writes run inside one World transaction. An action loads its target, the
// sender's position on that target, and (for a transfer) the recipient wallet.
import {normalizeCommunityEvent,processCommunityEvent,createCommunityViewer,redirectableAmount} from '../../axiom-gauge/community.mjs';
import {recordEvidenceIndex,readEvidencePage} from './axiom-evidence.mjs';
import {cityAttentionCommand} from './city-attention.mjs';
import {networkTariff,quoteNetworkCost} from '../../plate/network-tariff.js';

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const pair=(a,b)=>JSON.stringify([a,b]);
const pageSize=24;
const u32=0xffffffff;
const u64=(1n<<64n)-1n;
const safe=BigInt(Number.MAX_SAFE_INTEGER);
const failure=(status,code,error)=>({status,code,error});
const bad=message=>failure(400,'invalid_gauge_command',message);
const unknownPrice='The host has no compatible Gravy Glob tariff with a cost measurable at viewing time.';
function save(table,key,row){
  if(table[key].find(row[key]))table[key].update(row);else table.insert(row);
}
function numberForDisplay(value){
  return value<=safe ? Number(value) : value.toString();
}
function seatExists(tx,owner,session){
  if(typeof session!=='string'||!uuid.test(session))return false;
  const admit=tx.db.worldAdmission.sessionKey.find(owner+'/'+session.toLowerCase());
  const seat=admit&&tx.db.worldSeat.id.find(admit.serial.toString(16).padStart(16,'0'));
  return seat && Number(tx.timestamp.microsSinceUnixEpoch/1000n)-JSON.parse(seat.body).lastSeen<30000;
}
function readPolicy(tx){
  try{return networkTariff(JSON.parse(tx.env?.NETWORK_COST_POLICY??'null'));}catch{return null;}
}
function price(policy,decimals){
  if(policy?.unit!=='gravy-globs')return null;
  // HTTP byte counts, host execution time, and energy cannot be measured
  // inside this committing procedure. A fixed fee can be quoted exactly.
  const quote=quoteNetworkCost({transport:'spacetimedb'},policy);
  if(!quote)return null;
  const scale=10n**BigInt(decimals),sourceScale=10n**BigInt(quote.decimals);
  const amount=BigInt(quote.subunits)*scale;
  if(amount%sourceScale || amount/sourceScale>safe)return null;
  return Number(amount/sourceScale);
}
function actorRow(db,owner){
  return db.axiomViewer.owner.find(owner)??{owner,body:'{}',change:'0',count:0,head:''};
}
function readWallet(db,owner,actor,scale){
  const globs=db.globPlayer.owner.find(owner)??{owner,balance:0n,sets:0n,mined:0n,latest:'',abilities:0};
  return {globs,total:globs.balance*scale+BigInt(actor.change)};
}
function walletChange(db,actor,scale,delta){
  const {globs,total}=readWallet(db,actor.owner,actor,scale);
  const after=total+delta;
  if(after<0n||after/scale>u64)throw Error('Gravy Glob wallet is outside the supported balance range.');
  if(globs.balance!==after/scale)save(db.globPlayer,'owner',{...globs,balance:after/scale});
  actor.change=String(after%scale);
}
function viewerState(db,actor,scale){
  const {total}=readWallet(db,actor.owner,actor,scale);
  // Single operations and model scores are limited to exact JS integers.
  // The private wallet and HTTP presentation retain the complete u64 balance.
  const available=Number(total>safe?safe:total);
  return {...createCommunityViewer(available),...JSON.parse(actor.body),available,targets:new Map()};
}
function history(db,actor,hash,payload){
  if(actor.count===u32)throw Error('Gauge receipt history is full.');
  const sequence=actor.count+1,previous=actor.head||null;
  const preimage=['wf-axiom-history/v1',actor.owner,sequence,previous,payload];
  const digest=hash(JSON.stringify(preimage));
  const record={sequence,previous,hash:digest,payload};
  db.axiomHistory.insert({id:pair(actor.owner,sequence),record:JSON.stringify(record)});
  actor.count=sequence;actor.head=digest;
  return {sequence,previous,hash:digest};
}
function group(item){
  return JSON.stringify([item.type,item.categoryId??null,item.subject.normalize('NFKC').toLowerCase()]);
}
function updateRank(db,item,count,delta){
  if(!count)return;
  const key=group(item),id=pair(key,count),old=db.axiomRank.id.find(id);
  const entries=(old?.entries??0)+delta;
  if(entries)save(db.axiomRank,'id',{id,group:key,supporters:count,entries});
  else db.axiomRank.id.delete(id);
}
function entrySummary(db,row,owner,partOffset=0,limit=pageSize){
  const entry=JSON.parse(row.body);
  let rank=null;
  if(entry.supporters){
    rank=1;
    for(const bucket of db.axiomRank.group.filter(group(entry))){
      if(bucket.supporters>entry.supporters)rank+=bucket.entries;
    }
  }
  const end=Math.min(partOffset+limit,row.parts);
  for(let i=partOffset;i<end;i++)entry.contributions.push(JSON.parse(db.axiomPart.id.find(pair(row.id,i)).body));
  return {...entry,authoredByViewer:owner===row.owner,rank,selected:rank===1,contributionCount:row.parts,nextOffset:end<row.parts?end:null};
}
function list(db,catalog,actor,scale,offset){
  const viewer=viewerState(db,actor,scale);
  const categories=[],reviews=[],targets=[];
  const end=Math.min(offset+pageSize,catalog.count);
  for(let i=offset;i<end;i++){
    const row=db.axiomEntry.ordinal.find(i),entry=entrySummary(db,row,actor.owner,0,0);
    // Catalog discovery exposes titles and support totals. The free view is
    // recorded only when the participant opens the publication itself.
    const {description,timely,timeless,source,...listing}=entry;
    (entry.type==='category'?categories:reviews).push(listing);
    const visit=db.axiomVisit.id.find(pair(actor.owner,row.id));
    if(visit)targets.push(JSON.parse(visit.body));
  }
  const {total}=readWallet(db,actor.owner,actor,scale);
  const spent=BigInt(viewer.viewingCostCovered)+BigInt(viewer.redirected)+BigInt(viewer.donations);
  return {scope:'shared',categories,reviews,nextOffset:end<catalog.count?end:null,
    viewer:{...viewer,available:numberForDisplay(total),budget:numberForDisplay(total+spent),targets,
      redirectable:redirectableAmount(viewer.available,viewer.declinedCost,viewer.redirected),
      historyCount:actor.count,historyHead:actor.head||null}};
}
function read(tx,p,catalog,actor,scale,meta){
  const offset=p.offset??0;
  if(!Number.isSafeInteger(offset)||offset<0||offset>u32)return bad('Choose a valid page offset.');
  if(p.type==='summary')return {...list(tx.db,catalog,actor,scale,offset),...meta};
  if(p.type==='inspect'){
    const row=typeof p.targetId==='string'&&tx.db.axiomEntry.id.find(p.targetId);
    if(!row)return failure(404,'unknown_entry','Choose an existing gauge entry.');
    const visit=tx.db.axiomVisit.id.find(pair(actor.owner,row.id));
    if(!visit&&row.owner!==actor.owner)return failure(409,'view_required','Open this entry with a free view first.');
    const entry=entrySummary(tx.db,row,actor.owner,offset);
    return {scope:'shared',...meta,entry,visit:visit?JSON.parse(visit.body):null,contributions:entry.contributions,nextOffset:entry.nextOffset};
  }
  const records=[],end=Math.min(offset+pageSize,actor.count);
  for(let i=offset;i<end;i++)records.push(JSON.parse(tx.db.axiomHistory.id.find(pair(actor.owner,i+1)).record));
  return {scope:'shared',owner:actor.owner,historyHead:actor.head||null,records,nextOffset:end<actor.count?end:null};
}
export function axiomCommand(tx,session,raw,hash){
  const {db}=tx,owner=tx.sender.toHexString();
  if(!seatExists(tx,owner,session))return failure(401,'seat_expired','An active World seat is required.');
  if(typeof raw!=='string'||raw.length>8192)return bad('The gauge request is too large.');
  let p;
  try{p=JSON.parse(raw);}catch{return bad('Supply a gauge request.');}
  if(!p||typeof p!=='object'||Array.isArray(p))return bad('Supply a gauge request.');
  if(['cityAttention','citySubscribe','cityVisit'].includes(p.type))return cityAttentionCommand(db,owner,p);
  const catalog=db.axiomCatalog.id.find(0)??{id:0,count:0,decimals:-1,networkFees:'0'};
  const policy=readPolicy(tx);
  const decimals=catalog.decimals>=0?catalog.decimals:(policy?.unit==='gravy-globs'?policy.decimals:0);
  const scale=10n**BigInt(decimals),quote=price(policy,decimals);
  const meta={decimals,unit:'Gravy Globs',
    viewCost:quote,costReason:quote===null?unknownPrice:'Host tariff '+policy.id};
  const actor=actorRow(db,owner);
  if(p.type==='evidence')return readEvidencePage(db,owner,p);
  if(['summary','history','inspect'].includes(p.type))return read(tx,p,catalog,actor,scale,meta);
  if(p.type==='fund'||!uuid.test(p.id))return bad('Use a fresh UUID for a community action.');
  let instruction;
  try{instruction=normalizeCommunityEvent({...p,actor:owner,...(p.type==='view'?{viewCost:null}:{})});}
  catch(error){return bad(error.message);}
  const encoded=JSON.stringify(instruction),prior=db.axiomRequest.id.find(instruction.id);
  if(prior)return prior.owner===owner&&prior.instruction===encoded?JSON.parse(prior.receipt):failure(409,'request_conflict','That receipt already identifies another action.');
  const creating=instruction.type==='category'||instruction.type==='review';
  const targetId=creating?instruction.id:instruction.targetId;
  const target=db.axiomEntry.id.find(targetId);
  if(creating&&target)return failure(409,'entry_conflict','Choose another submission ID.');
  if(target?.owner===owner && ['subscribe','super','allocate'].includes(instruction.type))
    return failure(409,'self_support','Choose a contribution from another participant.');
  if(!creating&&!target)return failure(404,'unknown_entry','Choose an existing gauge entry.');
  if(creating&&catalog.count===u32)return failure(409,'catalog_full','The gauge catalog is full.');
  const entries=new Map(),viewer=viewerState(db,actor,scale);
  let visit;
  if(target){
    entries.set(targetId,JSON.parse(target.body));
    const priorVisit=db.axiomVisit.id.find(pair(owner,targetId));
    if(priorVisit){visit=JSON.parse(priorVisit.body);viewer.targets.set(targetId,visit);}
  }
  if(instruction.type==='review'){
    const category=db.axiomEntry.id.find(instruction.categoryId);
    if(category)entries.set(category.id,JSON.parse(category.body));
  }
  const event=instruction.type==='view'?{...instruction,viewCost:visit?.viewCost??quote}:instruction;
  const priorSupporters=entries.get(targetId)?.supporters??0,priorCost=viewer.viewingCostCovered;
  const projection={entries,actors:new Map([[owner,viewer]]),authors:new Map(target?[[targetId,target.owner]]:[]),receipts:new Map(),budget:0};
  let changed;
  try{changed=processCommunityEvent(projection,event);}catch(error){return failure(409,'gauge_declined',error.message);}
  if(!changed){
    // A repeat presents the original accepted receipt. A fresh request ID
    // supplied for a semantic no-op never becomes a second issued receipt.
    const receipt=event.type==='view'?visit?.viewReceipt:visit?.subscriptionReceipt;
    return {ok:true,scope:'shared',unchanged:true,receipt:receipt??null};
  }
  if(event.type==='view'&&event.viewCost!==null&&catalog.decimals<0)catalog.decimals=decimals;
  const fee=BigInt(viewer.viewingCostCovered-priorCost);
  const contribution=event.type==='super'||event.type==='allocate'?BigInt(event.amount):0n;
  const row=target??{id:targetId,ordinal:catalog.count++,owner,parts:0,body:''};
  const item=entries.get(targetId);
  if(row.parts+item.contributions.length>u32||item.supporters>u32)return failure(409,'entry_full','This gauge entry is full.');
  // Run every remaining fallible balance check before applying any writes.
  const recipient=contribution&&row.owner!==owner?actorRow(db,row.owner):null;
  if(recipient && (readWallet(db,row.owner,recipient,scale).total+contribution)/scale>u64)
    return failure(409,'recipient_full','The recipient wallet is full.');
  if(actor.count===u32||recipient?.count===u32)return failure(409,'history_full','The account receipt history is full.');
  if(fee||contribution)walletChange(db,actor,scale,-fee-(recipient?contribution:0n));
  catalog.networkFees=String(BigInt(catalog.networkFees)+fee);
  const settlement={targetId,fee:fee.toString(),contribution:contribution.toString(),decimals,recipient:contribution?row.owner:null};
  const attestation={event,settlement,tariff:event.type==='view'&&quote!==null?policy.id:null};
  if(recipient){
    walletChange(db,recipient,scale,contribution);
    history(db,recipient,hash,{incoming:instruction.id,from:owner,settlement});
    save(db.axiomViewer,'owner',recipient);
  }
  const proof=history(db,actor,hash,attestation);
  const {targets,available,budget,...totals}=viewer;
  actor.body=JSON.stringify(totals);
  save(db.axiomViewer,'owner',actor);
  if(targets.has(targetId)){
    const position=targets.get(targetId);
    if(event.type==='view')position.viewReceipt=event.id;
    if(position.subscribed && !position.subscriptionReceipt)position.subscriptionReceipt=event.id;
    save(db.axiomVisit,'id',{id:pair(owner,targetId),body:JSON.stringify(position)});
  }
  if(item.supporters!==priorSupporters){
    updateRank(db,item,priorSupporters,-1);updateRank(db,item,item.supporters,1);
  }
  for(const part of item.contributions)db.axiomPart.insert({id:pair(row.id,row.parts++),body:JSON.stringify(part)});
  row.body=JSON.stringify({...item,contributions:[]});
  save(db.axiomEntry,'id',row);
  if(creating&&item.type==='review')recordEvidenceIndex(db,item);
  save(db.axiomCatalog,'id',catalog);
  const receipt={ok:true,scope:'shared',receipt:instruction.id,proof,settlement,...meta};
  db.axiomRequest.insert({id:instruction.id,owner,instruction:encoded,receipt:JSON.stringify(receipt)});
  return receipt;
}
