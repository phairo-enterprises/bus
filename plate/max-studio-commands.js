import {PLATE_HZ} from './plate-movement.js';
import {paintMovementTrial} from './tutorial-movement.js';
import {studioExample,studioByteLimit,readStudioSource,readOperand,sourceDigest,studioTrial} from './max-studio.js';

const key=(id,label,run)=>({id,label,run});
const json=JSON.stringify;
const amount=value=>Number(value.toFixed(3));
const instructions=source=>source.script.map((pair,i)=>(i+1)+'  '+json(pair)).join('\n');
const result=trace=>amount(trace.distance)+' px right · '+(trace.peakTick===null?'stayed on floor':
  'high '+amount(trace.peak)+' px at tick '+trace.peakTick+' · '+
  (trace.landing?'landed '+trace.landing:'still airborne at '+PLATE_HZ));

// The host supplies only the existing Nested QWERTY surfaces and movement
// library. There is no game, World connection or Workshop publisher here.
export function openMaxStudio(ctx,library,back,browser=window){
  const doc=browser.document;
  let original,text,saved,picker=0;
  const source=()=>readStudioSource(text);
  const dirty=()=>original!==text;
  function page(id,title,description,items,exit,extra={}){
    let here;
    const guard=run=>(...args)=>{if(here?.())return run(...args);};
    ctx.show({id:'max-studio'+id,title,description,back:guard(exit),
      items:items.map(item=>({...item,run:guard(item.run)})),...extra});
    here=ctx.currentVisit();
    return here;
  }
  function edit(label,initial,accept,cancel,multiline=false,onClose){
    let here;
    ctx.edit(label,initial,value=>{if(here?.())return accept(value);},
      ()=>{if(here?.())cancel();},onClose,true,{multiline});
    here=ctx.currentVisit();
  }
  function download(data,filename,type='application/json'){
    const url=browser.URL.createObjectURL(new Blob([data],{type}));
    try{
      const a=doc.createElement('a');
      a.href=url;a.download=filename;a.click();
    }finally{browser.setTimeout(()=>browser.URL.revokeObjectURL(url),1000);}
  }
  function pick(accept,limit=studioByteLimit){
    const current=ctx.currentVisit(),at=++picker,active=()=>current() && at===picker;
    const input=doc.createElement('input');
    input.type='file';input.accept='.json,application/json';
    input.onchange=async()=>{
      const file=input.files?.[0];
      if(!file||!active())return;
      try{
        if(file.size>limit)throw Error('Choose JSON up to '+limit/1024+' KiB.');
        const data=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
        if(active())accept(data);
      }catch(error){if(active())ctx.toast(limit===studioByteLimit?error.message:'Choose UTF-8 JSON up to '+limit/1024+' KiB.');}
    };
    input.click();
  }
  function select(value,row=null,note=''){
    const next=readStudioSource(value);
    original=text=json(next);
    saved=row;
    home(note);
  }
  function discard(then){
    if(!dirty())return then();
    page('-discard','Unsaved changes','Save a copy to keep this draft on this device.',[
      key('keep','Keep editing',()=>home()),key('drop','Discard edits',then)
    ],()=>home());
  }
  function save(){
    const current=source();
    edit('Name this local copy',current.name,name=>{
      if(!name.trim()||name.length>64||/[\x00-\x1f\x7f]/.test(name))throw Error('Enter a name of 1–64 characters.');
      const origin=saved?.origin??(current.id+'@'+sourceDigest(readStudioSource(original)));
      const row=library.saveVariant({source:current,name,origin},'fork');
      select(json(row.source),row,'Saved a local copy. Equipped movement unchanged.');
    },()=>home());
  }
  function open(){
    const rows=library.variants().filter(row=>{
      if(row.preset)return false;
      try{readStudioSource(json(row.source));return true;}catch{return false;}
    });
    function choose(at){
      const items=[key('example','Reed Step example',()=>discard(()=>select(studioExample))),
        key('file','Open source JSON',()=>pick(data=>{
          readStudioSource(data);
          discard(()=>select(data,null,'Opened a local file. No changes saved.'));
        }))];
      for(const [i,row] of rows.slice(at,at+8).entries()){
        items.push(key('saved-'+i,row.name+' · r'+row.revision+' · '+row.id.slice(-6),()=>discard(()=>{
          if(json(library.openVariant(row.id))!==json(row))throw Error('Project changed. Reopen the list.');
          select(json(row.source),row);
        })));
      }
      if(at)items.push(key('previous','Previous',()=>choose(at-8)));
      if(at+8<rows.length)items.push(key('next','More',()=>choose(at+8)));
      page('-open','Open a script',rows.length+' compatible local variants · opening does not equip a script.',items,()=>home());
    }
    choose(0);
  }
  function change(value){
    text=value;
    home('Draft only. Validate or playtest before saving.');
  }
  function operand(){
    const current=source();
    page('-operand','Edit one instruction',instructions(current),current.script.map(([op,arg],i)=>
      key('line-'+i,op+' · '+(typeof arg==='number'?arg:'JSON'),()=>edit(op+' · JSON operand',json(arg),value=>{
        const next=structuredClone(current);
        next.script[i][1]=readOperand(value);
        const candidate=json(next);
        readStudioSource(candidate);
        change(candidate);
      },operand,true))),()=>home());
  }
  function trial(warp=false){
    const paths=[studioTrial(readStudioSource(original),warp),studioTrial(source(),warp)];
    const extent=Math.max(1,...paths.flatMap(path=>path.points.flatMap(p=>[Math.abs(p.x),Math.abs(p.y)])));
    const canvas=doc.createElement('canvas');
    canvas.style.width='100%';
    canvas.setAttribute('aria-label','Opened source above and draft below, on the same scale.');
    let frame,closed=false,start;
    function draw(now){
      if(closed)return;
      start??=now;
      const tick=Math.min(PLATE_HZ-1,Math.floor((now-start)*PLATE_HZ/1000));
      paintMovementTrial(canvas,paths.map(({points},i)=>{
        const raw=points[tick];
        return {raw,x:raw.x/extent,y:raw.y/extent,z:raw.z/extent,color:i?'#ffbd77':'#7ce3bf'};
      }),warp?'blink':'leap');
      if(tick<PLATE_HZ-1)frame=browser.requestAnimationFrame(draw);
    }
    page('-trial','Playtest · level ground',[
      (warp?'Warp right once':'Hold right and jump on tick 1')+' · '+PLATE_HZ+' ticks in 1 s',
      'Opened · '+result(paths[0]),'Draft · '+result(paths[1])
    ].join('\n'),[
      key('replay','Replay',()=>trial(warp)),key('switch',warp?'Jump trial':'Warp trial',()=>trial(!warp))
    ],()=>home(),{content:canvas,onClose(){closed=true;if(frame!=null)browser.cancelAnimationFrame(frame);}});
    if(!closed)frame=browser.requestAnimationFrame(draw);
  }
  function home(note=''){
    let current,error;
    try{current=source();}catch(e){error=e.message;}
    const status=(saved?saved.name+' · r'+saved.revision:'Local draft')+(dirty()?' · edited':'');
    const items=[key('edit','Edit source',()=>edit('MAX movement JSON · Enter to finish',text,change,()=>home(),true))];
    if(current?.script.length)items.push(key('operand','Edit instruction',operand));
    items.push(key('validate','Validate',()=>home(current?'MAX compiled '+current.script.length+' instructions.':'')));
    if(current)items.push(key('playtest','Playtest',()=>trial()),key('save','Save a copy',save),
      key('export','Export source',()=>download(json(current,null,2)+'\n',current.id+'.json')));
    items.push(key('open','Open script',open));
    if(dirty())items.push(key('reset','Restore opened',()=>discard(()=>{text=original;home();})));
    const display=current?[current.name+' · '+current.id,current.color,instructions(current) || 'Empty script'].filter(Boolean).join('\n'):
      text.slice(0,1024)+(text.length>1024?'…':'');
    page('-scripts','Movement scripts',[error||note,status,display].filter(Boolean).join('\n'),items,()=>discard(launch));
  }
  function launch(){
    page('','MAX Studio','Record and replay timed flight in local World play, edit a movement script or review a loading game before you play it.',[
      key('flight','Flight',()=>ctx.flight({page,edit,download,pick},launch)),
      key('scripts','Movement scripts',()=>select(studioExample)),
      key('brief','Game brief',async()=>{
        const here=ctx.currentVisit();
        const {openBrief}=await import('./brief-commands.js');
        if(here())openBrief({page,edit,pick,park:ctx.parkSavedScenePlayback},launch,browser);
      })
    ],back);
  }
  launch();
}
