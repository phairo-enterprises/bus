import {chatEntry} from './chat-entry.js';
import {flightActions,flightLimits,forkFlightMacro,macroReference,movementMacros} from './movement-macro.js';
import {createStudioFlight} from './max-studio-flight.js';

const key=(id,label,run)=>({id,label,run});
const amount=n=>Number(n.toFixed(3));
const steps=row=>row.sequence.map(({action,ticks})=>flightActions[action]+' × '+ticks).join(' → ');
const total=row=>row.sequence.reduce((n,s)=>n+s.ticks,0);
const label=row=>row.name+' · '+total(row)+' ticks · '+macroReference(row).revision.slice(0,10);
function duration(value){
  const n=Number(value);
  if(!/^\d+$/.test(value.trim()) || !Number.isSafeInteger(n) || n<1 || n>flightLimits.ticks)
    throw Error('Enter 1–'+flightLimits.ticks+' whole ticks.');
  return n;
}

export function openStudioFlight(ctx,io,back,browser=window){
  const flight=createStudioFlight(ctx),doc=browser.document;
  const book=()=>movementMacros(browser.localStorage);
  let closed=false,generation=0,frame,selected,saved=false,target=null,ticks=12;
  const pause=()=>flight.stop();
  const hide=event=>event.persisted?pause():close();
  function cancelFrame(){
    if(frame!=null)browser.cancelAnimationFrame(frame);
    frame=null;
  }
  function close(){
    if(closed)return;
    closed=true;
    cancelFrame();
    browser.removeEventListener('pagehide',hide);
    browser.removeEventListener('blur',pause);
    doc.removeEventListener('visibilitychange',pause);
    flight.close();
  }
  // The shared keyboard closes its last page whenever it shows another one.
  // Transfer ownership across internal visits. Any external exit restores play.
  function retire(){
    const at=++generation;
    return ()=>{if(generation===at)close();};
  }
  function page(suffix,title,description,items,exit,content){
    return io.page('-flight'+suffix,title,description,items,exit,{onClose:retire(),content});
  }
  function edit(title,initial,accept,cancel,multiline=false){
    io.edit(title,initial,accept,cancel,multiline,retire());
  }
  function position(){
    const {actor,map}=ctx.game.getState();
    return (map.name||map.id)+' · X '+amount(actor.x)+' · Y '+amount(-actor.y)+' · Z '+amount(actor.z);
  }
  function sameSaved(row){
    if(JSON.stringify(book().open(row.id))!==JSON.stringify(row))
      throw Error('A saved flight changed. Open the flight again.');
    return row;
  }
  const current=()=>flight.validate(saved?sameSaved(selected):selected);
  function select(row,note='',stored=true){
    selected=row;saved=stored;home(note);
  }
  function discard(then){
    if(!flight.recording && (!selected||saved))return then();
    page('-discard','Unsaved flight','Finish and save a flight before leaving to keep a copy on this device.',[
      key('keep','Keep editing',()=>home()),key('drop','Discard flight',then)
    ],()=>home());
  }
  function exit(){
    discard(()=>{close();back();});
  }
  async function run(title,execute){
    const progress=doc.createElement('p');
    const stop=()=>flight.progress?pause():home('Control paused.');
    const here=page('-running',title,'Private flight · Stop releases the held control.',[
      key('stop','Stop',stop)
    ],stop,progress);
    function update(){
      if(closed || !here() || !flight.available() || doc.hidden){
        pause();return;
      }
      const next=flight.progress;
      if(next)progress.textContent=flightActions[next.action]+' · '+next.remaining+' ticks left · '+position();
      frame=browser.requestAnimationFrame(update);
    }
    try{
      if(doc.hidden)throw Error('Return to the visible World to fly.');
      const pending=execute(here);
      update();
      const result=await pending;
      if(!here() || closed)return;
      const decision=result.label?result.label+' '+amount(result.value)+' < '+result.threshold+' is '+
        result.taken+' → '+result.name:'';
      const match=result.matches==null?'':result.matches?'Recorded trace matched.':'Trace differs from the recording.';
      home([(result.stopped?'Stopped after ':'Completed ')+result.ticks+' ticks.',decision,match,
        result.trace?'Trace '+result.trace.slice(0,12):''].filter(Boolean).join(' '));
    }catch(error){
      if(here() && !closed)home(error.message);
    }finally{cancelFrame();}
  }
  function replay(){
    const row=current();
    return run('Replay · '+row.name,here=>flight.replay(row,here));
  }
  function move(action,count=ticks){
    return run(flightActions[action],here=>flight.move(action,count,here));
  }
  function typeControl(){
    edit('One flight control · e.g. rise 12','',value=>{
      const match=/^([a-z]+)(?:\s+(\d+))?$/i.exec(value.trim());
      const action=match && Object.keys(flightActions).find(key=>flightActions[key].toLowerCase()===match[1].toLowerCase());
      if(!action)throw Error('Type one visible flight control and optional ticks.');
      return move(action,match[2]?duration(match[2]):ticks);
    },()=>home());
  }
  function choose(title,accept,cancel){
    const rows=book().list().filter(row=>row.version===2);
    function show(at){
      const items=rows.slice(at,at+8).map((row,i)=>key('saved-'+i,label(row),()=>accept(flight.validate(sameSaved(row)))));
      if(at)items.push(key('previous','Previous',()=>show(at-8)));
      if(at+8<rows.length)items.push(key('next','More',()=>show(at+8)));
      page('-choose',title,rows.length+' local flights. Only compatible World revisions can run.',items,cancel);
    }
    show(0);
  }
  function exchange(){
    function review(data){
      const row=flight.validate(data);
      const reject=()=>home('Declined the incoming flight. No changes.');
      page('-receive','Review private fork',label(row)+'\n'+steps(row)+'\nSource revision '+macroReference(row).revision+
        '\nThe revision describes content. Verify the sender separately. Accept saves a new identity without running it.',[
        key('reject','Reject',reject),key('accept','Accept private fork',()=>discard(()=>{
          select(book().save(flight.validate(row),'fork'),'Fork saved. No replay yet.');
        }))
      ],reject);
    }
    const items=[
      key('file','Open flight JSON',()=>io.pick(review)),
      key('paste','Paste flight JSON',()=>edit('Flight macro JSON','',review,exchange,true))
    ];
    if(selected)items.unshift(key('export','Export flight JSON',()=>{
      const row=current(),text=JSON.stringify(row,null,2)+'\n';
      if(!chatEntry({kind:'script',text}))throw Error('Flight exceeds the script sharing limit.');
      io.download(text,'MAX-Flight-'+row.id+'.json');
    }));
    page('-exchange','Exchange one flight',[
      selected?label(selected)+'\n'+steps(selected):'Choose a file or paste an incoming flight.',
      'Export stays on this device. To offer a file later, use Wait 4 Me → Choose script file. Check the audience and speaking permission before Send. The recipient reviews a private fork here.'
    ].join('\n'),items,()=>home());
  }
  function fork(){
    const row=current();
    page('-fork','Change a step',label(row)+'\nKeep the original. Editing creates a separate draft.',row.sequence.map(({action,ticks},i)=>
      key('step-'+i,(i+1)+' · '+flightActions[action]+' × '+ticks,()=>edit('New duration in ticks',String(ticks),value=>{
        const sequence=structuredClone(current().sequence);
        sequence[i].ticks=duration(value);
        if(sequence[i].ticks===ticks)throw Error('Choose a different duration.');
        select(forkFlightMacro(row,sequence),'Edited a private fork. Record again for a new reference trace.',false);
      },fork))),()=>home());
  }
  function inspect(id,step=0,query=''){
    const row=flight.inspect(id,step,query);
    const items=[key('sphere','Use sphere rise',()=>{target=null;home('Using rise from the parked sphere.');})];
    if(row?.identity)items.push(key('object','Use this object',()=>{
      flight.measure(row);target=row;home('Using '+row.identity);
    }));
    if(row?.count>1){
      items.push(key('previous','Previous object',()=>inspect(row.id,-1,query)),key('next','Next object',()=>inspect(row.id,1,query)));
    }
    items.push(key('find','Find object',()=>edit('Plate, landmark or object ID',query,
      value=>inspect(undefined,0,value.trim()),()=>inspect(row?.id,0,query))));
    if(query)items.push(key('clear','Clear search',()=>inspect()));
    const info=row?.identity?row.identity+' · XZ distance '+amount(flight.measure(row).value):'No visible mesh at this selection.';
    page('-inspect','Inspect the map',position()+'\nSphere rise '+amount(flight.measure(null).value)+'\n'+info,items,()=>home());
  }
  // Store the authored branch separately from its three source flight macros.
  // A later edit of any source is not silently substituted for the saved one.
  const procedureKey=id=>'max.studio.flight-procedure.v1/'+id;
  function savedProcedureRaw(id){
    try{return browser.localStorage.getItem(procedureKey(id));}
    catch{return null;}
  }
  function exactFlight(ref){
    if(typeof ref?.id!=='string' || !/^[a-f0-9-]{32,36}$/.test(ref.id) ||
       typeof ref.revision!=='string' || !/^[a-f0-9]{64}$/.test(ref.revision))
      throw Error('Invalid saved flight reference.');
    const row=book().open(ref.id);
    if(!row || macroReference(row).revision!==ref.revision)
      throw Error('A source flight changed or is missing. Set up the procedure again.');
    return flight.validate(row);
  }
  function openSavedProcedure(){
    const first=current(),raw=savedProcedureRaw(first.id);
    if(!raw || raw.length>4096)throw Error('No readable procedure is saved for this flight.');
    const row=JSON.parse(raw);
    if(row?.version!==1 || row.metric!=='sphere-rise' || row.first?.id!==first.id ||
       !Number.isFinite(row.threshold) || Math.abs(row.threshold)>1e7)
      throw Error('Invalid saved procedure. Set it up again.');
    reviewProcedure({first:exactFlight(row.first),then:exactFlight(row.then),
      otherwise:exactFlight(row.otherwise),target:null,threshold:row.threshold});
  }
  function reviewProcedure(plan,editable=false){
    const {first,then,otherwise,target,threshold}=plan;
    const metric=flight.measure(target),canSave=editable&&target===null;
    const prior=canSave?savedProcedureRaw(first.id):null;
    const check=()=>{
      if(current().id!==first.id)throw Error('The starting flight changed. Open the procedure again.');
      [first,then,otherwise].forEach(row=>flight.validate(sameSaved(row)));
      flight.measure(target);
    };
    const items=[key('run','Run procedure',()=>{
      check();
      return run('Procedure · '+first.name,here=>flight.procedure(plan,here));
    })];
    if(canSave)items.push(key('save-procedure',prior===null?'Save procedure':'Replace saved procedure',()=>{
      check();
      const storage=browser.localStorage,slot=procedureKey(first.id);
      if(storage.getItem(slot)!==prior)throw Error('The saved procedure changed. Open it again before replacing it.');
      const row={version:1,metric:'sphere-rise',first:macroReference(first),then:macroReference(then),
        otherwise:macroReference(otherwise),threshold};
      const raw=JSON.stringify(row);
      if(raw.length>4096)throw Error('This procedure is too large to save.');
      storage.setItem(slot,raw);
      if(storage.getItem(slot)!==raw)throw Error('The procedure could not be retained.');
      home('Procedure saved locally. It has not run.');
    }));
    page('-procedure','Review procedure',[
      'Play '+label(first), 'If '+metric.label+' < '+threshold,
      'Then '+label(then),'Otherwise '+label(otherwise),
      'Only the first call rewinds. The second continues from that sphere.',
      target?'Object selections last for this visit. Choose sphere rise to save a procedure.':''
    ].filter(Boolean).join('\n'),items,()=>home());
  }
  function procedure(){
    const first=current(),chosenTarget=target,metric=flight.measure(chosenTarget);
    edit('After '+first.name+' · if '+metric.label+' <','80',text=>{
      const threshold=Number(text);
      if(!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(text.trim()) || !Number.isFinite(threshold) || Math.abs(threshold)>1e7)
        throw Error('Enter a finite distance up to 10,000,000 plate units.');
      const cancel=()=>home();
      choose('Then play',then=>choose('Otherwise play',otherwise=>{
        reviewProcedure({first,then,otherwise,target:chosenTarget,threshold},true);
      },cancel),cancel);
    },()=>home());
  }
  function home(note=''){
    if(!flight.available()){
      close();back();ctx.toast('Flight closed because the World changed.');return;
    }
    const recording=flight.recording,count=recording?.sequence.length??0;
    const items=[];
    if(recording){
      if(count)items.push(key('finish','Finish recording',()=>select(flight.finish(),'Recorded on this device. Save to keep it.',false)));
    }else{
      items.push(key('record','Record',()=>discard(()=>edit('Name this flight','',name=>{
        flight.record(name);selected=null;saved=false;home('Starting at your parked origin.');
      },()=>home()))));
    }
    if(count<flightLimits.steps){
      items.push(key('duration','Duration · '+ticks,()=>edit('Control duration · 1–'+flightLimits.ticks+' ticks',String(ticks),
        value=>{ticks=duration(value);home();},()=>home())));
      for(const [action,name] of Object.entries(flightActions))items.push(key(action,name,()=>move(action)));
      items.push(key('type','Type a control',typeControl));
    }
    items.push(key('inspect','Inspect map',()=>inspect()));
    if(!recording){
      if(selected){
        if(!saved)items.push(key('save','Save flight',()=>select(book().save(current()),'Saved locally.')));
        items.push(key('replay','Replay',replay));
        if(saved){
          items.push(key('procedure','Procedure',procedure),key('fork','Edit a fork',fork));
          if(savedProcedureRaw(selected.id)!==null)items.push(key('open-procedure','Open saved procedure',openSavedProcedure));
        }
      }
      items.push(key('open','Open flight',()=>choose('Open a flight',row=>discard(()=>select(sameSaved(row))),()=>home())),
        key('exchange','Exchange',exchange));
    }
    const status=recording?'Recording '+recording.name+' · '+count+'/'+flightLimits.steps:
      selected?(saved?'Saved · ':'Draft · ')+label(selected):'Private branch · Back restores your player.';
    page('','Flight',[note,status,steps(recording||selected||{sequence:[]}),position(),
      'Each key holds for '+ticks+' ticks at 120 Hz.'].filter(Boolean).join('\n'),items,exit);
  }
  try{
    browser.addEventListener('pagehide',hide);
    browser.addEventListener('blur',pause);
    doc.addEventListener('visibilitychange',pause);
    home();
  }catch(error){close();throw error;}
}
