import {MOVEMENT_COMPONENTS,compileMovement} from './plate-movement.js';
import {createMovementExperiment} from './tutorial-movement-model.js';
import {paintMovementTrial} from './tutorial-movement.js';
import {replayDigest} from './replay-digest.js';

const action=(id,label,run,disabled=false)=>({id,label,run,disabled});
const digest=source=>replayDigest(JSON.stringify(source));
const definition=source=>typeof source==='string'?MOVEMENT_COMPONENTS[source]:source;
const reference=source=>compileMovement(definition(source)).id+'@'+digest(definition(source));

export function openMovementVariants(ctx,back,browser=window,inspectSource){
  const {game,movementLibrary:library}=ctx,doc=browser.document;
  let source,origin,lab,row,live,sessionNote='',request=0;
  // A reopened page can now point at a different proposal or saved revision.
  function visit(present){
    let current;
    const guard=run=>(...args)=>{if(current?.())return run(...args);};
    present(guard);
    current=ctx.currentVisit();
  }
  function showPage(page){
    visit(guard=>ctx.show({...page,back:guard(page.back),
      items:page.items.map(item=>({...item,run:guard(item.run)}))}));
  }
  function edit(label,value,submit,cancel){
    visit(guard=>ctx.edit(label,value,guard(submit),guard(cancel)));
  }
  function select(component,saved=null,note=''){
    source=structuredClone(component);
    live=digest(game.getMovementSource());
    origin=saved?.origin??reference(source);
    row=saved;
    lab=createMovementExperiment({
      getMovementSource:()=>source,
      setMovement:next=>{
        if(!game.setMovement(next))return false;
        source=structuredClone(next);
        return true;
      }
    });
    lab.sync();
    show(note);
  }
  function choose(id,title,items,offset=0){
    const page=items.slice(offset,offset+8);
    if(offset)page.push(action('prev','Previous',()=>choose(id,title,items,offset-8)));
    if(offset+8<items.length)page.push(action('next','More',()=>choose(id,title,items,offset+8)));
    showPage({id:'movement-'+id,title,items:page,back:()=>show()});
  }
  function components(){
    const files=library.list(),owned=new Set(files.map(entry=>entry.source));
    const presets=Object.keys(MOVEMENT_COMPONENTS).filter(id=>!['dicey','janky'].includes(id)||owned.has(id));
    const rows=library.variants();
    const stored=new Set(rows.map(v=>digest(v.source)));
    choose('sources','Choose movement component',[
      action('equipped','Equipped component',()=>select(game.getMovementSource())),
      ...rows.map(v=>action('variant-'+v.id,v.name+' · r'+v.revision+' · '+v.id.slice(-8),()=>select(v.preset??v.source,v))),
      ...presets.map(id=>action('preset-'+id,MOVEMENT_COMPONENTS[id].name,()=>select(id))),
      ...files.filter(e=>typeof e.source==='object'&&!stored.has(digest(e.source)))
        .map((e,i)=>action('legacy-'+i,e.name,()=>select(e.source)))
    ]);
  }
  function apply(){
    const state=game.getState();
    if(state.map.componentRoute || state.bonus || (state.mapId!=='backup-strats'&&state.map.campaign!=='Dev Spiral'))
      throw Error('Apply movement in the courtyard or Dev Spiral outside a component race.');
    if(digest(game.getMovementSource())!==live)throw Error('Equipped component changed. Reopen the component list.');
    const values=lab.state().values,changed=values[1]!==values[2];
    if(!(changed?lab.apply():game.setMovement(source)))throw Error('Movement is locked here.');
    live=digest(game.getMovementSource());
    sessionNote=changed?'Applied for this session only.':'Equipped '+lab.state().name+'.';
    show();
  }
  function confirmed(saved){
    const packet=library.exportVariant(saved.id);
    if(JSON.stringify(packet)!==JSON.stringify(saved))throw Error('Saved revision changed. Reopen the variant.');
    return packet;
  }
  function retain(operation){
    function commit(choice,revision){
      let saved;
      try{saved=operation(choice,revision);}
      catch(error){
        if(error.code!=='conflict')throw error;
        const existing=error.existing;
        showPage({id:'movement-conflict',title:'Movement identity already saved',
          description:existing.name+' · revision '+existing.revision,back:()=>show(),items:[
            action('replace','Replace saved revision',()=>{confirmed(existing);commit('replace',existing.revision);}),
            action('fork','Save a separate copy',()=>commit('fork'))
          ]});
        return;
      }
      select(saved.preset??saved.source,saved,'Saved '+saved.name+' · r'+saved.revision+'. Equipped component unchanged.');
    }
    commit();
  }
  function save(){
    // A preview expands legacy operands and derived gears. An unchanged
    // save must retain the original source and ordered source digest.
    const {values}=lab.state();
    const proposal=values[1]===values[2]?definition(source):lab.proposal();
    edit('Variant name',row?.name??proposal.name,name=>{
      const data={name,source:proposal,origin,...(row?{id:row.id,revision:row.revision}:{})};
      if(proposal===MOVEMENT_COMPONENTS.gravy)data.preset='gravy';
      retain(choice=>library.saveVariant(data,choice));
    },()=>show());
  }
  function pick(){
    const here=ctx.currentVisit(),serial=++request,input=doc.createElement('input');
    const current=()=>here() && serial===request;
    input.type='file';input.accept='.json,application/json';
    input.onchange=async()=>{
      try{
        const file=input.files?.[0];
        if(!current()||!file)return;
        if(file.size>2*65536)throw Error('The movement package exceeds 128 KB.');
        const text=await file.text();
        if(!current())return;
        const data=JSON.parse(text.replace(/^\uFEFF/,''));
        const size=data?.format==='max-movement-variant'?new Blob([JSON.stringify(data.source)]).size:file.size;
        if(size>65536)throw Error('The script exceeds 64 KB.');
        retain((choice,revision)=>library.importVariant(data,choice,revision));
      }catch(error){if(current())ctx.toast(error.message);}
    };
    input.click();
  }
  function download(){
    const packet=confirmed(row);
    const url=browser.URL.createObjectURL(new Blob([JSON.stringify(packet)],{type:'application/json'}));
    try{
      const a=doc.createElement('a');
      a.href=url;a.download='movement-variant.json';a.click();
    }finally{browser.setTimeout(()=>browser.URL.revokeObjectURL(url),1000);}
  }
  function show(note=''){
    const s=lab.state(),field=s.properties.find(p=>p.id===s.selected);
    const canvas=doc.createElement('canvas');
    canvas.setAttribute('aria-label','Previous, current and proposed movement on level ground');
    canvas.style.width='100%';
    let frame,closed=false;
    function draw(){
      if(closed)return;
      paintMovementTrial(canvas,lab.sample(),s.selected);
      frame=browser.requestAnimationFrame(draw);
    }
    showPage({id:'movement-variants',title:s.name+(row?' · saved r'+row.revision:''),
      description:[note,sessionNote,field.label+' · Previous / Current / Proposed '+s.values.join(' / '),
        field.description,'Level ground trial · '+s.action,
        s.linkedHistory?'Previous uses the earlier gear table.':'',
        s.identical&&s.values[1]!==s.values[2]?'Identical paths and gears in the level trial.':''].filter(Boolean).join('\n'),
      content:canvas,back,onClose(){closed=true;if(frame!=null)browser.cancelAnimationFrame(frame);},
      items:[
        action('components','Choose component or saved variant',components),
        action('property','Select property',()=>choose('properties','Movement property',
          s.properties.map(p=>action(p.id,p.label+' · '+p.value,()=>{lab.select(p.id);show();})))),
        action('propose','Propose value',()=>edit(field.label+' · '+field.min+'–'+field.max,String(s.values[2]),text=>{
          if(!/^\d+$/.test(text.trim()))throw Error('Enter a whole number.');
          lab.propose(Number(text));show();
        },()=>show()),field.min===field.max),
        action('replay','Replay trial',()=>lab.replay()),
        action('apply','Apply to player',apply,s.values[1]===s.values[2]&&digest(source)===live),
        action('save','Save variant',save),
        action('import','Import movement JSON',pick),
        ...(row?[action('export','Export saved variant',download)]:[])
      ].filter(item=>inspectSource===undefined || item.id==='property' || item.id==='replay')});
    if(!closed)frame=browser.requestAnimationFrame(draw);
  }
  select(inspectSource??game.getMovementSource());
}
