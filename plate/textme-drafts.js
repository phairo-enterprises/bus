import {encodeTextMe} from './textme-records.js';
import {sha256} from './source-receipt.js';
import {draftInvoice,textMeStore} from './textme-store.js';
import {listTextmeStandards} from './textme-standards.js';
import {openTextmeStandards} from './textme-standards-commands.js';

const item=(id,label,run)=>({id,label,run});
const stamp=row=>new Date(row.updatedAt).toLocaleString();
// Reopening TextMe creates a new command context on the same device store.
const pendingDrafts=new WeakMap();

export function textMeDrafts(ctx,{home,local,send,review}) {
  const browser=window,store=textMeStore(browser);
  if(!pendingDrafts.has(store))pendingDrafts.set(store,new Map());
  const saves=pendingDrafts.get(store);
  const show=(id,title,items,back,description,content)=>ctx.show({id,title,items,back,description,content});

  async function resume() {
    const current=ctx.currentVisit();
    if(saves.size)await Promise.all(saves.values());
    if(!current())return;
    const rows=await store.drafts();
    if(!current())return;
    const actions=rows.map((row,i)=>item('draft-'+i,
      (row.source?'Receipt':'Invoice')+' · '+(row.form.recipient||'Unaddressed')+' · '+stamp(row),async()=>{
        const active=ctx.currentVisit(),invoice=await draftInvoice(row);
        if(!active())return;
        const [saved]=await store.drafts(row.id);
        if(!active())return;
        if(JSON.stringify(saved)!==JSON.stringify(row)){
          ctx.toast('Draft changed. Reopen the saved revision.');
          return resume();
        }
        open(saved,invoice,resume);
      }));
    const details=rows.map((r,i)=>[i+1,stamp(r),r.id,r.form.description].join(' · '));
    show('textme-drafts','Unissued drafts',actions,home,details.join('\n')||'No saved drafts.');
  }

  async function start({invoice=null,contact,issuer,shared=false,back=home}={}) {
    const current=ctx.currentVisit(),source=invoice?encodeTextMe(invoice):null;
    const sourceHash=source?'sha256:'+await sha256(source):null;
    if(!current())return;
    open({id:crypto.randomUUID(),revision:0,source,sourceHash,shared,recipientSeat:contact?.id,
      form:{issuer:invoice?.issuer??issuer??'',recipient:invoice?.recipient??contact?.name??'',
        unit:invoice?.unit??'',description:invoice?.description??'',amount:'',proofs:[],standards:[]},
      unfinishedProof:''},invoice,back);
  }

  function open(row,invoice,back) {
    const form=row.form,locked=invoice||row.shared;
    const fields=[...(!locked?[['issuer','Issued by'],['recipient','Issued to']]:[]),
      ['description','Description'],['amount',invoice?'Amount actually received':'Amount due'],
      ...(!invoice?[['unit','Unit']]:[])];
    let pending=Promise.resolve(),sequence=0,failure='',saving=false,issuing=false,status;
    function report(){
      if(status)status.textContent=(failure?'Latest changes in memory only. '+failure:
        saving?'Saving draft…':'')+(row.revision?' Last confirmed draft · '+stamp(row):' No confirmed draft.');
    }
    // Commit accepted edits and unfinished input. Intermediate keystrokes can be
    // coalesced, but a confirmed revision only advances after transaction completion.
    function retain() {
      if(issuing)throw Error('Document issuance in progress.');
      const version=++sequence;
      saving=true;failure='';report();
      pending=pending.then(async()=>{
        if(version!==sequence)return;
        try {
          const saved=await store.saveDraft(row);
          row.revision=saved.revision;row.updatedAt=saved.updatedAt;
        } catch(error) {if(version===sequence)failure=error.message;}
        if(version===sequence){saves.delete(row);saving=false;report();}
      });
      saves.set(row,pending);
      return pending;
    }
    function field(label,target,key,done,validate=()=>{}) {
      const previous=target[key];
      ctx.edit(label,previous,value=>{
        value=value.trim();validate(value);
        target[key]=value;done();retain();
      },()=>{target[key]=previous;retain();edit();},undefined,value=>{target[key]=value;retain();});
    }
    function references(){
      const actions=form.proofs.map((proof,i)=>item('remove-'+i,'Remove '+proof,()=>{
        form.proofs.splice(i,1);retain();references();
      }));
      if(row.unfinishedProof)actions.push(item('clear-proof','Clear unfinished proof',()=>{row.unfinishedProof='';retain();references();}));
      if(form.proofs.length<32)actions.push(item('add',row.unfinishedProof?'Resume proof reference':'Add proof reference',
        ()=>field('Proof reference',row,'unfinishedProof',()=>{
          form.proofs.push(row.unfinishedProof);row.unfinishedProof='';references();
        },value=>{if(!value||value.length>2048)throw Error('Enter a proof reference of 1–2,048 characters.');})));
      show('textme-proof-refs','Encyclopedia of Proofs',actions,edit,form.proofs.join('\n'));
    }
    async function standards(){
      const current=ctx.currentVisit(),choices=await listTextmeStandards(browser);
      if(!current())return;
      const lines=[];
      const actions=choices.map(({kind,id,version,name},i)=>{
        const selected=form.standards.some(ref=>ref.kind===kind && ref.id===id && ref.version===version);
        const label=(i+1)+'. '+(selected?'Remove ':'Use ');
        lines.push(label+[kind,id,version,name].join(' · '));
        return item('standard-'+i,label+name+' · '+version,()=>{
          form.standards=form.standards.filter(ref=>ref.kind!==kind);
          if(!selected)form.standards.push({kind,id,version});retain();edit();
        });
      });
      actions.push(item('competition','Standards & Gauge',()=>openTextmeStandards(ctx,standards)));
      show('textme-select-standard','Protocol and software',actions,edit,lines.join('\n')||'No standards registered on the device.');
    }
    async function issue(){
      if(row.unfinishedProof)throw Error('Finish or clear the incomplete proof reference.');
      const current=ctx.currentVisit(),version=sequence;
      await pending;
      if(!current()||version!==sequence||issuing)return;
      if(failure)throw Error('Retry draft storage before issuing.');
      issuing=true;
      show('textme-issuing','Saving document',[],home,'Waiting for device confirmation…');
      const active=ctx.currentVisit();
      let record;
      try {record=await store.issue(row);}
      catch(error){issuing=false;if(active()){edit();ctx.toast(error.message);}return;}
      if(active())return row.shared?send(record,row.recipientSeat,()=>local(record)):local(record);
    }
    function edit(){
      status=document.createElement('p');status.setAttribute('role','status');report();
      const actions=fields.map(([key,label])=>item(key,label,()=>field(label,form,key,edit)));
      actions.push(item('proofs','Proof references',references),item('standards','Protocol and software',standards),
        item('keep','Save or retry draft',async()=>{
          const current=ctx.currentVisit();
          await retain();
          if(current()&&!failure)ctx.toast('Draft saved on device.');
        }),item('save',invoice?'Save separate receipt':'Save device invoice',issue),
        item('discard','Discard draft…',()=>show('textme-discard','Discard unissued draft?',[
          item('confirm','Discard draft',async()=>{
            const current=ctx.currentVisit();await pending;
            if(!current())return;
            if(row.revision)await store.discardDraft(row);
            if(current())return back();
          })],edit,row.id)));
      const values=fields.filter(([key])=>form[key]).map(([key,label])=>label+' · '+form[key]);
      if(locked)values.unshift(form.issuer+' → '+form.recipient+' · '+form.unit);
      if(invoice)values.push('Source invoice · '+invoice.id+' · '+row.sourceHash);
      if(row.unfinishedProof)values.push('Unfinished proof · '+row.unfinishedProof);
      values.push(...form.proofs,...form.standards.map(ref=>[ref.kind,ref.id,ref.version].join(' · ')));
      (review??show)('textme-device-draft',invoice?'Record separate receipt':'Device invoice',
        actions,back,values.join('\n'),status);
    }
    edit();
  }
  return {start,resume};
}
