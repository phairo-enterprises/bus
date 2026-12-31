import {privateWorkStore} from './private-work-store.js';
import {stageReplacement,resolveReplacement,mediaMatches} from './page-fork-reference.mjs';
const sha=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
const action=(id,label,run)=>({id,label,run});
const group='device-local';
const headCategory='textme-fork-head';
const key=(prefix,value)=>prefix+JSON.stringify(value);
const target=row=>({fork:row.fork,sourcePage:row.page,slot:row.slot,sourceVersion:row.sourceVersion});
export function localForkStore(browser=window){
 const storage=privateWorkStore(browser);
 return {
   async heads(){return (await storage.list(headCategory,group)).map(row=>row.replacement);},
   async commit(selection,{actor='device-local',content,mediaType,previous=null,current=()=>true}={}){
     if(actor!=='device-local'||!current())throw Error('Local fork editor closed.');
     const next=await stageReplacement({...selection,actor,content,mediaType,objectHash:await sha(content),previous,expectedParent:previous?.revision??null},sha);
     const identity=[group,next.fork,next.page,next.slot,next.sourceVersion];
     await storage.commitForkReplacement({
       head:{key:key('textme-fork-head:',identity),category:headCategory,group,replacement:next},
       revision:{key:key('textme-fork-revision:',[group,next.revision]),category:'textme-fork-revision',group,replacement:next},
       object:{key:key('textme-fork-object:',next.object.hash),category:'textme-fork-object',group,bytes:next.object.bytes,hash:next.object.hash},
       content,expectedParent:previous?.revision??null
     },current);
     return next;
   },
   async open(row){const content=await storage.get(key('textme-fork-object:',row.object.hash));
     if(!(content instanceof Uint8Array)||content.length!==row.object.bytes||await sha(content)!==row.object.hash||!mediaMatches(row.object.mediaType,content))throw Error('Stored replacement bytes unavailable or damaged.');
     return content;}
 };
}
export function openLocalForkCommands(ctx,back,selection=null){
 const browser=ctx.browser??globalThis;
 const store=localForkStore(browser);
 const current=()=>ctx.currentVisit?.()??(()=>true);
 const openWithoutSelection=()=>openLocalForkCommands(ctx,back);
 async function list(){
  const visit=current(),rows=await store.heads();if(!visit())return;
  ctx.show({id:'textme-local-forks',title:'Local forks',items:[
   action('new-fork','New replacement',()=>choosePage(selection)),
   ...rows.map(r=>action('fork:'+r.revision,r.fork+' / '+r.slot,()=>detail(r))),
   action('return','TextMe',back)
  ],back});
 }
 function choosePage(s){
  if(s)return chooseFork(s);
  ctx.edit('TextMe source page','',value=>{
   let u;try{u=new URL(value)}catch{throw Error('Enter an HTTP or HTTPS page URL.')}
   if(!['http:','https:'].includes(u.protocol)||u.username||u.password)throw Error('Invalid source page.');
   ctx.edit('TextMe source slot','media',slot=>chooseFork({sourcePage:u.href,slot,sourceVersion:null}),list,null,false);
  },list,null,false);
 }
 function chooseFork(s){
  ctx.edit('TextMe fork name','',name=>{
   const fork=name.trim();if(!fork)throw Error('Enter a fork name.');
   chooseMedia({...s,fork});
  },list,null,false);
 }
 function chooseMedia(s){
  ctx.show({id:'textme-fork-media',title:'Local replacement',items:[action('choose','Choose image or video',()=>pick(s)),action('return','Local forks',list)],back:list});
 }
 async function pick(s){
  const visit=current(),heads=await store.heads();if(!visit())return;
  const previous=resolveReplacement(heads,s);
  const picker=browser.document.createElement('input');picker.type='file';picker.accept='image/png,image/jpeg,image/gif,image/webp,video/mp4,video/webm,video/ogg';
  picker.onchange=async()=>{
   try{
    const file=picker.files?.[0];if(!file||!visit())return;
    const content=new Uint8Array(await file.arrayBuffer());
    if(!visit())return;
    const row=await store.commit(s,{content,mediaType:file.type,previous,current:visit});
    if(visit()){ctx.toast('Local fork saved. Original unchanged.');detail(row);}
   }catch(error){if(visit())ctx.toast(error.message);}
  };
  picker.click();
 }
 function detail(row){
  ctx.show({id:'textme-local-fork-detail',title:row.fork,items:[
   action('source','Source page',()=>ctx.edit('TextMe source page',row.page,()=>detail(row),()=>detail(row),null,false)),
   action('hash','Verify local bytes',async()=>{const visit=current();await store.open(row);if(visit())ctx.toast('Local replacement verified.');}),
   action('swap','Swap image/video',()=>chooseMedia(target(row))),
   action('return','Local forks',list)
  ],back:list});
 }
 if(selection)choosePage(selection);else list().catch(error=>ctx.toast(error.message));
}
