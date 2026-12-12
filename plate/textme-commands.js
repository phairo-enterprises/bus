import {decodeTextMe,encodeTextMe,MAX_TEXTME_BYTES} from './textme-records.js';
import {textMeStore} from './textme-store.js';
import {linkedRecords,MAX_TEXTME_PACKAGE_BYTES,readTextMePackage,writeTextMePackage} from './textme-package.js';
import {reconcileTextMe,reconciliationView} from './textme-reconciliation.js';
import {textMeDelivery} from './textme-delivery.js';
import {textMeDrafts} from './textme-drafts.js';
import {openTextmeStandards} from './textme-standards-commands.js';

export function textMeApp(ctx) {
  const title='TextMe', page='textme', item=(id,label,run)=>({id,label,run});
  const call=packet=>ctx.world.workRecord({...packet,category:page});
  const browser=globalThis.window,store=()=>textMeStore(browser);
  const show=(id,caption,items,back,description,content)=>ctx.show({id,title:caption,items,back,description,content});
  // Back can spend time reading the previous page while this keyboard is still
  // mounted. Retire both its pending lookups and keys released during that read.
  let departure=0;
  function visit(){
    const current=ctx.currentVisit(),token=departure;
    return ()=>token===departure&&current();
  }
  function review(id,caption,items,back,description,content){
    let leaving=false;
    const actions=items.map(action=>({...action,run:()=>{
      if(!leaving)return action.run();
    }}));
    show(id,caption,actions,async()=>{
      if(leaving)return;
      leaving=true;departure++;
      const current=visit();
      try{return await back();}
      catch(error){if(current())ctx.toast(error.message);}
      finally{leaving=false;}
    },description,content);
  }
  async function save(record) {
    const result=await store().add(record);
    if (!result.persistent) throw Error('Device storage is unavailable. The document is only in browser memory.');
  }
  const delivery=()=>textMeDelivery(ctx,{home,call,shared,preview});
  const send=(...args)=>delivery().confirm(...args);
  function preview(text) {
    const pre=document.createElement('pre');pre.textContent=text;return pre;
  }
  function download(text,name,type) {
    const address=browser.URL.createObjectURL(new Blob([text],{type}));
    const link=browser.document.createElement('a');
    link.href=address;link.download=name;
    try {link.click();} finally {browser.setTimeout(()=>browser.URL.revokeObjectURL(address),10000);}
  }
  function exportDocument(record) {
    download(encodeTextMe(record),'TextMe-'+record.kind+'-'+record.id+'.txt','text/plain;charset=utf-8');
  }
  async function packagePreview(record,back) {
    const current=visit(),{rows}=await store().history();
    const records=await linkedRecords(record,rows);
    if(!current())return;
    const description=records.map(r=>[r.kind,r.id,r.issuedAt,r.amount,r.unit].join(' · '));
    if(record.kind==='receipt' && records.length===1)description.push('No verified invoice included. Source reference preserved.');
    description.push('Includes original document text, standards and proof references.');
    review('textme-package','Selected document and verified links',[
      item('export','Export linked package',async()=>{
        const current=visit(),text=await writeTextMePackage(records);
        if(current())download(text,'TextMe-'+record.id+'.textme.json','application/json');
      })],back,description.join('\n'));
  }
  const drafts=()=>textMeDrafts({...ctx,currentVisit:visit},{home,local,send,review});
  async function people(choose,back) {
    if (!ctx.world.live() && ctx.openConnection) return ctx.openConnection(()=>people(choose,back));
    const current=ctx.currentVisit(),{contacts,name}=await call({op:'contacts'});
    if(!current())return;
    show('textme-addresses','Choose recipient',contacts.map(contact=>item(contact.id,contact.name,()=>choose(contact,name))),
      back,contacts.length ? '' : 'The intended recipient must connect to the shared World.');
  }
  function compose(contact,issuer) {
    return drafts().start({contact,issuer,shared:true,back:()=>people(compose,home)});
  }
  async function shared(id,delivery) {
    const current=ctx.currentVisit(),{markdown,sentAt,outgoing}=await call({op:'open',id});
    if(!current())return;
    if(delivery && (outgoing!==true || delivery.markdown!==markdown || delivery.sentAt!==sentAt))
      throw Error('The shared document differs from the retained delivery.');
    const record=decodeTextMe(markdown);
    const actions=[item('copy','Save a device copy',async()=>{
      const current=ctx.currentVisit();await save(record);if(current())ctx.toast('Document saved on this device.');
    }),
      item('export','Export .txt',()=>exportDocument(record))];
    if (record.kind==='invoice' && outgoing) actions.push(item('receipt','Issue a separate receipt',()=>receipt(record)));
    show('textme-delivered',record.kind==='invoice'?'Transmitted invoice':'Transmitted receipt',actions,mailbox,
      record.issuer+' → '+record.recipient+' · '+new Date(sentAt).toLocaleString(),preview(markdown));
  }
  function receipt(invoice) {
    return drafts().start({invoice,shared:true,back:()=>shared(invoice.id)});
  }
  async function mailbox(after=null) {
    if (!ctx.world.live() && ctx.openConnection) return ctx.openConnection(()=>mailbox(after));
    const current=ctx.currentVisit(),result=await call({op:'list',after});
    if(!current())return;
    const items=result.records.map(r=>item(r.id,r.kind+' · '+r.issuer+' → '+r.recipient+' · '+new Date(r.sentAt).toLocaleDateString(),()=>shared(r.id)));
    if (result.after) items.push(item('more','Next documents',()=>mailbox(result.after)));
    items.push(item('refresh','Refresh mailbox',()=>mailbox(after)));
    show('textme-mail','Shared mailbox',items,after?()=>mailbox():home,result.records.length?'':'The mailbox is empty.');
  }
  async function reconcile(record,back) {
    const current=visit(),{rows}=await store().history();
    const view=reconciliationView(await reconcileTextMe(record,rows));
    const actions=view.rows.map(({record:r},i)=>item('inspect-'+i,(i+1)+'. '+r.kind+' · '+r.id,()=>local(r)));
    if(current())review('textme-reconcile','Invoice and receipt evidence',actions,back,view.description);
  }
  async function local(record) {
    const current=visit();
    const back=()=>local(record);
    const actions=[item('send','Transmit document',()=>{
      if(record.kind==='receipt')return send(record,undefined,back);
      return people((contact,name)=>{
        if(contact.name!==record.recipient || name!==record.issuer)throw Error('Choose the addressed recipient and sign in as the issuer.');
        return send(record,contact.id,back);
      },back);
    }),item('export','Export .txt',()=>exportDocument(record)),
      item('package','Export linked package…',()=>packagePreview(record,back)),
      item('reconcile','Inspect reported amounts',()=>reconcile(record,back))];
    const {rows}=await store().history();
    if(!current())return;
    const [, ...linked]=await linkedRecords(record,rows);
    const same=rows.find(row=>row.record.id===record.id&&encodeTextMe(row.record)===encodeTextMe(record));
    let summary='Device copy'+(same?.conflict?' · Conflicting ID':'')+(same?.copies>1?' · '+same.copies+' exact copies':'');
    if(record.kind==='invoice'){
      actions.push(item('receipt','Record separate receipt',()=>drafts().start({invoice:record,back})));
      for(const receipt of linked){
        actions.push(item('receipt-'+actions.length,'Receipt · '+receipt.id+' · '+receipt.amount+' '+receipt.unit,()=>local(receipt)));
      }
    }else{
      const [invoice]=linked;
      summary+=' · '+(invoice?'Invoice source verified':rows.some(({record:r})=>r.id===record.invoiceId)?'Invoice source conflict':'Matching invoice unavailable');
      if(invoice)actions.push(item('invoice','Matching invoice',()=>local(invoice)));
    }
    if(current())review('textme-device-record',record.kind,actions,()=>device(),summary,preview(encodeTextMe(record)));
  }
  async function device(report) {
    const current=ctx.currentVisit(),{rows,persistent}=await store().history();
    const lines=report?['New IDs · '+report.added+' · Exact duplicates · '+report.duplicates+' · Conflicting variants · '+report.conflicts]:[];
    if(!persistent)lines.push('Browser memory only.');
    if(!rows.length)lines.push('No saved documents.');
    const actions=rows.map(({record:r,copies,conflict},i)=>item(conflict?'variant/'+i:r.id,
      r.kind+' · '+r.id+(conflict?' · Conflict '+(i+1):'')+(copies>1?' × '+copies:''),()=>local(r)));
    if(current())show('textme-device','Device documents',actions,home,lines.join('\n'));
  }
  function importDocument(linked=false) {
    const current=ctx.currentVisit();
    const file=document.createElement('input');file.type='file';
    file.accept=linked?'.json,application/json':'.txt,.md,text/plain,text/markdown';
    file.onchange=async()=>{
      try {
        const selected=file.files[0];
        if(!selected||!current())return;
        if(selected.size>(linked?MAX_TEXTME_PACKAGE_BYTES:MAX_TEXTME_BYTES))
          throw Error(linked?'TextMe package exceeds 8 MiB.':'The TextMe document exceeds 64 KiB.');
        const text=await selected.text();
        if(!current())return;
        const records=linked?await readTextMePackage(text):[decodeTextMe(text)];
        if(!current())return;
        const report=await store().importRecords(records);
        if(current())await (linked||report.conflicts||report.duplicates?device(report):local(records[0]));
      }catch(error){if(current())ctx.toast(error.message);}
    };
    file.click();
  }
  function home() {
    show(page,title,[item('compose','Create shared invoice',()=>people(compose,home)),item('draft','Create device invoice',()=>drafts().start()),item('drafts','Resume draft',()=>drafts().resume()),item('mail','Shared mailbox',()=>mailbox()),
      item('deliveries','Delivery requests',()=>delivery().list()),item('device','Device documents',()=>device()),item('import','Import TextMe Markdown',()=>importDocument()),
      item('import-package','Import linked package',()=>importDocument(true)),
      item('competition','Standards & Gauge',()=>openTextmeStandards(ctx,home))],ctx.back);
  }
  return {...item(page,title,home),keywords:'invoice receipt documents Markdown standards Axiom Gauge ballot'};
}
