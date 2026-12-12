import {decodeTextMe,encodeTextMe} from './textme-records.js';
import {fingerprint} from './textme-package.js';
import {textMeStore} from './textme-store.js';
import {worldDatabaseTarget} from './spacetime-world.js';

const item=(id,label,run)=>({id,label,run});
const address=(record,seat)=>record.kind==='invoice'?'Seat · '+seat:'Invoice · '+record.invoiceId+' · '+record.invoiceHash;
const validBinding=value=>typeof value==='string' && /^sha256:[a-f0-9]{64}$/.test(value);
const status={queued:'Requested · no transmission recorded',uncertain:'Acknowledgment uncertain',confirmed:'Delivery confirmed'};

export function textMeDelivery(ctx,{home,call,shared,preview}) {
  const browser=window,store=textMeStore(browser);
  const target=()=>browser.location && worldDatabaseTarget(browser)?.base;
  function visit(row){
    const current=ctx.currentVisit(),scope=ctx.world?.plateScope;
    return ()=>{
      if(!current())return false;
      if(!ctx.world?.live() || scope!==ctx.world.plateScope || row.target!==target())
        throw Error('Reconnect to the original shared World before checking delivery.');
      return true;
    };
  }
  async function check(row,first,active){
    const r=decodeTextMe(row.markdown);
    if(encodeTextMe(r)!==row.markdown || await fingerprint(r)!==row.fingerprint ||
       row.id!==JSON.stringify([row.target,r.id]))throw Error('Retained delivery fingerprint mismatch.');
    if(!active())return;
    let result;
    try {
      result=await call({op:'delivery',id:r.id,kind:r.kind,issuer:r.issuer,recipient:r.recipient,
        recipientSeat:row.recipientSeat,invoiceId:r.invoiceId,invoiceHash:r.invoiceHash,fingerprint:row.fingerprint});
    }catch(error){
      // Earlier hosts support a first transmission only. An uncertain delivery
      // cannot be replayed from a name or mailbox copy alone.
      if(first && error.status===400 && error.message==='Unknown TextMe operation.')return {legacy:true};
      throw error;
    }
    if(!validBinding(result?.binding) || row.binding && row.binding!==result.binding)
      throw Error('Original delivery address unavailable or changed.');
    if(result.state==='delivered' && Number.isSafeInteger(result.sentAt))
      return {binding:result.binding,sentAt:result.sentAt,state:'confirmed'};
    if(result.state!=='absent' || (!row.binding && row.attempts.length))
      throw Error('Original delivery could not be verified. Retry unavailable.');
    return {binding:result.binding};
  }

  async function inspect(row,{transmit=false,first=false}={}) {
    const current=ctx.currentVisit(),active=visit(row);
    try {
      if(!active())return;
      const checked=await check(row,first,active);
      if(!active())return;
      if(checked.state==='confirmed'){
        row=await store.saveDelivery({...row,...checked});
      }else if(!transmit){
        if(!row.binding)row=await store.saveDelivery({...row,binding:checked.binding});
        if(active())detail(row,'No matching delivery recorded by the original host.',true);
        return;
      }else{
        const r=decodeTextMe(row.markdown);
        row=await store.saveDelivery({...row,state:'uncertain',binding:checked.binding,
          attempts:[...row.attempts,{id:crypto.randomUUID(),at:Date.now()}]});
        if(!active())return;
        const ack=await call({op:'send',id:r.id,markdown:row.markdown,recipientSeat:row.recipientSeat,binding:row.binding});
        if(ack?.outgoing!==true || ack.markdown!==row.markdown || !Number.isSafeInteger(ack.sentAt))
          throw Error('Original acknowledgment unavailable.');
        row=await store.saveDelivery({...row,state:'confirmed',sentAt:ack.sentAt});
      }
      if(first && active())return await shared(decodeTextMe(row.markdown).id,row);
      if(current())detail(row);
    }catch(error){if(current())detail(row,error.message);}
  }

  function detail(row,message='',retry=false) {
    const record=decodeTextMe(row.markdown),actions=[];
    if(row.state==='confirmed')actions.push(item('open','Open shared document',()=>{
      if(visit(row)())return shared(record.id,row);
    }));
    else {
      actions.push(item('check','Check original delivery',()=>inspect(row)));
      if(retry)actions.push(item('retry','Transmit exact document',()=>inspect(row,{transmit:true})));
      if(!ctx.world?.live() && ctx.openConnection)actions.push(item('connect','Connect to shared World',()=>ctx.openConnection(()=>detail(row))));
    }
    const lines=[status[row.state],message,row.target,record.issuer+' → '+record.recipient,address(record,row.recipientSeat),
      'Request · '+row.requestId+' · '+new Date(row.requestedAt).toLocaleString(),
      ...row.attempts.map(a=>'Attempt · '+a.id+' · '+new Date(a.at).toLocaleString())];
    if(row.state==='confirmed')lines.push('Host confirmation · '+new Date(row.sentAt).toLocaleString());
    ctx.show({id:'textme-delivery',title:'Document delivery',items:actions,back:list,
      description:lines.filter(Boolean).join('\n'),content:preview(row.markdown)});
  }

  async function list() {
    const current=ctx.currentVisit(),rows=await store.deliveries();
    if(!current())return;
    const items=rows.map((row,i)=>{
      const record=decodeTextMe(row.markdown);
      return item('delivery-'+i,[status[row.state],record.id,record.recipient].join(' · '),()=>detail(row));
    });
    ctx.show({id:'textme-deliveries',title:'Delivery requests',items,back:home,
      description:items.length?'Checking delivery never transmits a document.':'No requested deliveries.'});
  }

  function confirm(record,recipientSeat,back){
    const markdown=encodeTextMe(record),host=target(),scope=ctx.world?.plateScope;
    async function request(){
      const current=ctx.currentVisit();
      const ready=()=>{
        if(!current())return false;
        if(!host || target()!==host || scope!==ctx.world?.plateScope || !ctx.world?.live())
          throw Error('Connect to the original shared World and reopen the document.');
        return true;
      };
      if(!ready())return;
      const id=JSON.stringify([host,record.id]);
      const existing=await store.delivery(id);
      if(!ready())return;
      if(existing){
        if(existing.markdown!==markdown || existing.recipientSeat!==recipientSeat)
          throw Error('A different retained request uses the document ID. Inspect Delivery requests.');
        return detail(existing);
      }
      const digest=await fingerprint(record);
      if(!ready())return;
      const row=await store.saveDelivery({id,revision:0,requestId:crypto.randomUUID(),requestedAt:Date.now(),
        state:'queued',target:host,recipientSeat,markdown,fingerprint:digest,attempts:[]});
      if(ready())return inspect(row,{transmit:true,first:true});
    }
    ctx.show({id:'textme-confirm',title:'Transmit '+record.kind,items:[item('send','Transmit document',request)],back,
      description:[record.issuer+' → '+record.recipient,address(record,recipientSeat),host||'No shared host selected.'].join('\n'),
      content:preview(markdown)});
  }
  return {confirm,list};
}
