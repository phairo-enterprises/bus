import {PLATE_HZ} from './plate-movement.js';
import {drawTutorialMacro,tutorialMacroRules,validateTutorialMacro} from './tutorial-macro.js';
import {macroName,movementMacros,newMovementMacro,playMovementMacro,readMovementMacro} from './movement-macro.js';

const {maxSteps,maxTicks,options}=tutorialMacroRules(),labels=new Map(options);
const key=(id,label,run)=>({id,label,run});
const ticks=text=>{
  if(!/^\d+$/.test(text.trim()))throw Error('Enter whole ticks.');
  return Number(text);
};

export function openMovementMacros(ctx,back,browser=globalThis){
  const book=()=>movementMacros(browser.localStorage);
  let draft,saved,request=0;
  // The same page id can host several drafts. Bind keyboard callbacks to
  // this page or text field, including Back and delayed confirmations.
  function visit(present){
    let current;
    const guard=run=>(...args)=>{if(current?.())return run(...args);};
    present(guard);
    current=ctx.currentVisit();
  }
  function show(id,title,description,items,goBack=home,extra={}){
    visit(guard=>ctx.show({id:'macro-'+id,title,description,back:guard(goBack),...extra,
      items:items.map(item=>({...item,run:guard(item.run)}))}));
  }
  function edit(label,value,submit,cancel){
    visit(guard=>ctx.edit(label,value,guard(submit),guard(cancel)));
  }
  const source=()=>ctx.game.getMovementSource();
  function select(row){
    if(!row)throw Error('Saved macro unavailable.');
    if(row.version!==1)throw Error('Open flight macros in MAX Studio.');
    saved=row;draft=structuredClone(row);home();
  }
  function retain(row,choice,previous){
    try{
      const retained=book().save(row,choice,previous);
      if(!choice && saved && JSON.stringify(saved)===JSON.stringify(retained))return;
      select(retained);
    }
    catch(error){
      if(!error.conflict)throw error;
      const old=error.conflict;
      show('conflict','Macro identity conflict','Saved · '+old.name+'\nIncoming · '+row.name,[
        key('replace','Replace saved macro',()=>retain(row,'replace',old)),
        key('fork','Fork as a new macro',()=>retain(row,'fork')),key('cancel','Cancel',home)]);
    }
  }
  function choose(){
    const store=book(),rows=store.list().filter(row=>row.version!==2);
    show('choose','Saved Gravy macros',rows.length?'Choose a saved sequence.':'No saved macros.',
      rows.map(row=>key('open-'+row.id,row.name+' · '+row.id.slice(0,8),()=>select(store.open(row.id)))));
  }
  function importFile(){
    const visit=ctx.currentVisit(),serial=++request;
    const current=()=>visit()&&request===serial;
    const picker=browser.document.createElement('input');
    picker.type='file';picker.accept='.json,application/json';
    picker.onchange=async()=>{
      if(!current())return;
      const file=picker.files?.[0];
      if(!file)return;
      try{
        if(file.size>65536)throw Error('The macro exceeds 64 KB.');
        const text=await file.text();
        if(!current())return;
        const row=readMovementMacro(text);
        if(row.version===2)throw Error('Open flight macros in MAX Studio.');
        retain(row);
      }catch(error){if(current())ctx.toast(error.message);}
    };
    picker.click();
  }
  function exportFile(){
    const row=readMovementMacro(draft),a=browser.document.createElement('a');
    const url=browser.URL.createObjectURL(new Blob([JSON.stringify(row)],{type:'application/json'}));
    a.href=url;a.download='gravy-'+row.id+'.json';
    try{a.click();}finally{browser.setTimeout(()=>browser.URL.revokeObjectURL(url),1000);}
  }
  function editStep(index){
    const step=draft.sequence[index],cancel=()=>step?editStep(index):home();
    function commit(action,duration){
      const sequence=draft.sequence.slice();
      sequence[index]={action,ticks:duration};
      validateTutorialMacro(sequence);
      draft={...draft,sequence};home();
    }
    const duration=action=>edit('Duration · 1–'+maxTicks+' ticks',String(step?.ticks??''),
      text=>commit(action,ticks(text)),cancel);
    const actions=()=>show('action','Step '+(index+1),'Gravy Guy practice',
      options.map(([action,label])=>key(action,label,()=>step?commit(action,step.ticks):duration(action))),cancel);
    if(!step)return actions();
    const items=[key('action','Edit action',actions),key('ticks','Edit duration',()=>duration(step.action))];
    if(draft.sequence.length>1)items.push(key('remove','Remove step',()=>{
      draft.sequence.splice(index,1);home();
    }));
    show('step','Step '+(index+1),labels.get(step.action)+' · '+step.ticks+' ticks',items);
  }
  function replay(){
    ctx.releaseInputs();
    const tape=playMovementMacro(draft,source()),end=tape.frames.length-1;
    function preview(tick,playing){
      const content=browser.document.createElement('div'),canvas=browser.document.createElement('canvas');
      const readout=browser.document.createElement('p');
      canvas.style.cssText='position:static;display:block;width:100%;height:114px;pointer-events:none';
      canvas.setAttribute('aria-label','Gravy Guy practice replay');
      content.append(canvas,readout);
      let frame=null,closed=false;
      function stop(){
        if(closed)return;
        closed=true;
        if(frame!==null)browser.cancelAnimationFrame(frame);
        ctx.releaseInputs();
      }
      function draw(n){
        tick=n;
        const pose=tape.frames[n],action=n?labels.get(draft.sequence[pose.index].action):'Start';
        readout.textContent='Tick '+n+' / '+end+' · '+action+' · x '+pose.x.toFixed(1)+
          ' · height '+(-pose.y).toFixed(1)+' · z '+pose.z.toFixed(1);
        drawTutorialMacro(canvas,tape,n);
      }
      const seek=()=>edit('Seek to tick · 0–'+end,String(tick),text=>{
        const n=ticks(text);
        if(!Number.isSafeInteger(n)||n>end)throw Error('Choose a tick in the sequence.');
        preview(n,false);
      },()=>preview(tick,false));
      show('preview',draft.name,'Gravy Guy practice · '+PLATE_HZ+' Hz · level ground',[
        playing?key('pause','Pause',()=>preview(tick,false)):
          tick===end?key('replay','Replay',replay):key('resume','Resume',()=>preview(tick,true)),
        key('seek','Seek',seek),key('return','Return to macro',home)
      ],home,{content,onClose:stop});
      if(closed)return;
      const here=ctx.currentVisit(),initial=tick;
      let start;
      function paint(now){
        frame=null;
        if(closed)return;
        if(!here()){stop();return;}
        try{
          const n=Math.min(end,initial+Math.max(0,Math.floor((now-start)*PLATE_HZ/1000)));
          if(n===end)return preview(end,false);
          draw(n);
          frame=browser.requestAnimationFrame(paint);
        }catch(error){stop();home();ctx.toast(error.message);}
      }
      try{
        draw(tick);
        if(playing){start=browser.performance.now();frame=browser.requestAnimationFrame(paint);}
      }
      catch(error){stop();home();throw error;}
    }
    preview(0,true);
  }
  function home(){
    const items=[key('create','Create macro',()=>edit('Gravy Guy macro name','',name=>{
      draft=newMovementMacro(name,source());saved=null;home();
    },home)),key('choose','Choose saved macro',choose),key('import','Import macro',importFile)];
    const lines=['Authored inputs · built-in Gravy Guy · '+PLATE_HZ+' Hz · level practice ground'];
    if(draft){
      const retained=JSON.stringify(draft)===JSON.stringify(saved);
      lines.push(draft.name+' · '+(retained?'Saved':'Unsaved draft')+' · revision '+draft.component.revision);
      items.push(key('name','Edit name',()=>edit('Macro name',draft.name,name=>{draft.name=macroName(name);home();},home)));
      draft.sequence.forEach(({action,ticks},index)=>{
        const label=(index+1)+' · '+labels.get(action)+' · '+ticks+' ticks';
        lines.push(label);items.push(key('step-'+index,label,()=>editStep(index)));
      });
      if(draft.sequence.length<maxSteps)items.push(key('add','Add step',()=>editStep(draft.sequence.length)));
      if(draft.sequence.length){
        if(!retained)items.push(key('save','Save macro',()=>retain(draft,saved?'replace':undefined,saved)));
        items.push(key('play','Replay macro',replay),key('export','Export macro',exportFile));
      }
    }
    show('home','Gravy Guy macros',lines.join('\n'),items,back);
  }
  home();
}
