import {createInvoice,createReceipt,decodeTextMe,encodeTextMe,receiptLink,MAX_TEXTME_BYTES} from './textme-records.js';
import {textMeStore} from './textme-store.js';
import {listTextmeStandards} from './textme-standards.js';

export function textMeApp(ctx) {
  const title='TextMe', page='textme', item=(id,label,run)=>({id,label,run});
  const call=packet=>ctx.world.workRecord({...packet,category:page});
  const store=()=>textMeStore(window);
  const show=(id,caption,items,back,description,content)=>ctx.show({id,title:caption,items,back,description,content});
  async function save(record) {
    const result=await store().add(record);
    if (!result.persistent) throw Error('Device storage is unavailable. The document is only in browser memory.');
  }
  async function send(record,recipientSeat,back) {
    const markdown=encodeTextMe(record);
    const submit=async()=>{
      const ack=await call({op:'send',id:record.id,markdown,recipientSeat});
      if (ack.markdown!==markdown || !Number.isSafeInteger(ack.sentAt)) throw Error('Document delivery acknowledgement unavailable.');
      await shared(record.id);
    };
    show('textme-confirm','Transmit '+record.kind,[item('send','Transmit document',submit)],back,record.issuer+' → '+record.recipient,preview(markdown));
  }
  function preview(text) {
    const pre=document.createElement('pre');pre.textContent=text;return pre;
  }
  function exportDocument(record) {
    const address=URL.createObjectURL(new Blob([encodeTextMe(record)],{type:'text/plain;charset=utf-8'}));
    const link=document.createElement('a');
    link.href=address;link.download='TextMe-'+record.kind+'-'+record.id+'.txt';
    try {link.click();} finally {setTimeout(()=>URL.revokeObjectURL(address),10000);}
  }
  function draft(invoice=null) {
    const form={issuer:invoice?.issuer||'',recipient:invoice?.recipient||'',unit:invoice?.unit||'',
      description:invoice?.description||'',amount:'',proofs:[],standards:[]};
    const back=invoice?()=>local(invoice):home;
    const fields=[...(!invoice?[['issuer','Issued by'],['recipient','Issued to']]:[]),
      ['description','Description'],['amount',invoice?'Amount actually received':'Amount due'],...(!invoice?[['unit','Unit']]:[])];
    function references(){
      const actions=form.proofs.map((proof,i)=>item('remove-'+i,'Remove '+proof,()=>{form.proofs.splice(i,1);references();}));
      if(form.proofs.length<32)actions.push(item('add','Add proof reference',()=>ctx.edit('Proof reference','',value=>{
        if(!value.trim()||value.trim().length>2048)throw Error('Enter a proof reference of 1–2,048 characters.');
        form.proofs.push(value.trim());references();
      },references)));
      show('textme-proof-refs','Encyclopedia of Proofs',actions,edit,form.proofs.join('\n'));
    }
    async function standards(){
      const choices=await listTextmeStandards(window),actions=choices.map(({kind,id,version,name},i)=>{
        const selected=form.standards.some(ref=>ref.kind===kind && ref.id===id && ref.version===version);
        return item('standard-'+i,(selected?'Remove ':'Use ')+name+' · '+version,()=>{
          form.standards=form.standards.filter(ref=>ref.kind!==kind);
          if(!selected)form.standards.push({kind,id,version});edit();
        });
      });
      show('textme-select-standard','Protocol and software',actions,edit,choices.length?'':'No standards registered on the device.');
    }
    function edit(){
      const actions=fields.map(([key,label])=>item(key,label,()=>ctx.edit(label,form[key],value=>{form[key]=value.trim();edit();},edit)));
      actions.push(item('proofs','Proof references',references),item('standards','Protocol and software',standards),
        item('save',invoice?'Save separate receipt':'Save device invoice',async()=>{
          const document=invoice?await createReceipt(invoice,form):createInvoice(form);
          await save(document);await local(document);
        }));
      const values=fields.filter(([key])=>form[key]).map(([key,label])=>label+' · '+form[key]);
      if(invoice)values.unshift(invoice.issuer+' → '+invoice.recipient+' · '+invoice.unit);
      values.push(...form.proofs,...form.standards.map(ref=>ref.id+' · '+ref.version));
      show('textme-device-draft',invoice?'Record separate receipt':'Device invoice',actions,back,values.join('\n'));
    }
    edit();
  }
  async function people(choose,back) {
    if (!ctx.world.live() && ctx.openConnection) return ctx.openConnection(()=>people(choose,back));
    const {contacts,name}=await call({op:'contacts'});
    show('textme-addresses','Choose recipient',contacts.map(contact=>item(contact.id,contact.name,()=>choose(contact,name))),
      back,contacts.length ? '' : 'The intended recipient must connect to the shared World.');
  }
  function compose(contact,issuer) {
    const values={};
    const fields=[['description','Invoice description'],['amount','Amount due'],['unit','Amount unit']];
    function next(index) {
      if (index===fields.length) {
        const record=createInvoice({...values,issuer,recipient:contact.name});
        return save(record).then(()=>send(record,contact.id,()=>local(record)));
      }
      const [key,label]=fields[index];
      ctx.edit(label,values[key]??'',value=>{values[key]=value;return next(index+1);},
        index?()=>next(index-1):()=>people(compose,home));
    }
    next(0);
  }
  async function shared(id) {
    const {markdown,sentAt,outgoing}=await call({op:'open',id});
    const record=decodeTextMe(markdown);
    const actions=[item('copy','Save a device copy',async()=>{await save(record);ctx.toast('Document saved on this device.');}),
      item('export','Export .txt',()=>exportDocument(record))];
    if (record.kind==='invoice' && outgoing) actions.push(item('receipt','Issue a separate receipt',()=>receipt(record)));
    show('textme-delivered',record.kind==='invoice'?'Transmitted invoice':'Transmitted receipt',actions,mailbox,
      record.issuer+' → '+record.recipient+' · '+new Date(sentAt).toLocaleString(),preview(markdown));
  }
  function receipt(invoice) {
    const back=()=>shared(invoice.id);
    ctx.edit('Amount actually received','',amount=>ctx.edit('Receipt description or evidence','',async description=>{
      if (!description.trim()) throw Error('Describe the observed receipt.');
      const record=await createReceipt(invoice,{amount,description});
      if (await receiptLink([invoice],record)!=='linked') throw Error('The receipt could not be linked to the invoice.');
      await save(record);
      return send(record,undefined,back);
    },()=>receipt(invoice)),back);
  }
  async function mailbox(after=null) {
    if (!ctx.world.live() && ctx.openConnection) return ctx.openConnection(()=>mailbox(after));
    const result=await call({op:'list',after});
    const items=result.records.map(r=>item(r.id,r.kind+' · '+r.issuer+' → '+r.recipient+' · '+new Date(r.sentAt).toLocaleDateString(),()=>shared(r.id)));
    if (result.after) items.push(item('more','Next documents',()=>mailbox(result.after)));
    items.push(item('refresh','Refresh mailbox',()=>mailbox(after)));
    show('textme-mail','Shared mailbox',items,after?()=>mailbox():home,result.records.length?'':'The mailbox is empty.');
  }
  async function local(record) {
    const back=()=>local(record);
    const actions=[item('send','Transmit document',()=>{
      if(record.kind==='receipt')return send(record,undefined,back);
      return people((contact,name)=>{
        if(contact.name!==record.recipient || name!==record.issuer)throw Error('Choose the addressed recipient and sign in as the issuer.');
        return send(record,contact.id,back);
      },back);
    }),item('export','Export .txt',()=>exportDocument(record))];
    const {records}=await store().read();
    let summary='Device copy';
    if(record.kind==='invoice'){
      actions.push(item('receipt','Record separate receipt',()=>draft(record)));
      for(const receipt of records.filter(entry=>entry.kind==='receipt' && entry.invoiceId===record.id)){
        actions.push(item(receipt.id,'Receipt · '+receipt.amount+' '+receipt.unit,()=>local(receipt)));
      }
    }else{
      const match=await receiptLink(records,record);
      summary+=' · '+(match==='linked'?'Invoice source verified':match==='conflict'?'Invoice source conflict':'Matching invoice unavailable');
      if(match==='linked')actions.push(item('invoice','Matching invoice',()=>local(records.find(entry=>entry.id===record.invoiceId))));
    }
    show('textme-device-record',record.kind,actions,device,summary,preview(encodeTextMe(record)));
  }
  async function device() {
    const {records,persistent}=await store().read();
    show('textme-device','Device documents',records.map(r=>item(r.id,r.kind+' · '+r.id,()=>local(r))),
      home,persistent?(records.length?'':'No saved documents.'):'Browser memory only.');
  }
  function importDocument() {
    const file=document.createElement('input');file.type='file';file.accept='.txt,.md,text/plain,text/markdown';
    file.onchange=async()=>{
      try {
        const selected=file.files[0];
        if(!selected)return;
        if(selected.size>MAX_TEXTME_BYTES)throw Error('The TextMe document exceeds 64 KiB.');
        const record=decodeTextMe(await selected.text());
        await save(record);
        if(ctx.isPage(page))local(record);
      }catch(error){ctx.toast(error.message);}
    };
    file.click();
  }
  function home() {
    show(page,title,[item('compose','Create shared invoice',()=>people(compose,home)),item('draft','Create device invoice',()=>draft()),item('mail','Shared mailbox',()=>mailbox()),
      item('device','Device documents',device),item('import','Import TextMe Markdown',importDocument)],ctx.back);
  }
  return {...item(page,title,home),keywords:'invoice receipt documents Markdown'};
}
