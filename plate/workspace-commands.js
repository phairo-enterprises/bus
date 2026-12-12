import {downloadScene,selectedScene} from '../world/scene-snapshots.js';
import {createWorkspace,workspaceFileLimit} from './development-workspace.js';
import {plateWorkspaceOwners} from './workspace-plates.js';
import {sceneWorkspaceOwners} from './workspace-scenes.js';
import {movementWorkspaceOwners} from './workspace-movement.js';
import {challengeWorkspaceOwners} from './workspace-challenges.js';
import {pinWorkspaceOwners} from './workspace-pins.js';
import {trialWorkspaceOwners} from './workspace-trials.js';
import {comparisonWorkspaceOwners} from './workspace-comparisons.js';
import {rehearsalWorkspaceOwners} from './workspace-rehearsals.js';

const key=(id,label,run,disabled=false)=>({id,label,run,disabled});
const names={plate:'Plate and draft',scene:'Scene','movement-variant':'Movement variant','movement-macro':'Macro',
  rehearsal:'Rehearsal',challenge:'Dev Spiral',pins:'Pin set','native-trial':'Trial',comparison:'Image pair','comparison-sequence':'Sequence'};
const decisions={keep:'Keep current',copy:'Restore as a copy',replace:'Replace current'};
const size=8;
const describe=row=>row.label.startsWith(names[row.kind]+' · ')?row.label:names[row.kind]+' · '+row.label;
const numbered=(index,text)=>(index+1)+' · '+text;
const caption=value=>value.replace(/[\x00-\x1f]/g,' ').trim();

function reviewLabel(kind,id,value){
  if(value.occupied)return 'Occupied · '+id.slice(-12);
  if(kind==='plate'){
    const draft=value.vertexDraft?.name;
    return [value.plate.document.name,draft&&'Draft '+draft,'r'+value.plate.source.revision].filter(Boolean).map(caption).join(' · ');
  }
  if(kind==='pins')return id+' · '+value.pins.length+' pins · '+value.angle;
  if(kind==='native-trial'){
    const [,source,span]=id.split('/'),[first,last,digest]=span.split('-');
    return 'Ticks '+first+'–'+last+' · '+source.slice(0,12)+' · '+digest.slice(-8);
  }
  const revision=kind==='scene'?value.version:value.revision;
  return caption(value.name)+(revision?' · r'+revision:'');
}
const progress=s=>s.done+' of '+(s.total-s.skipped)+' writes confirmed · '+s.skipped+' unchanged or kept';

export function savedWorkspace(ctx,browser=globalThis){
  const storage=browser.localStorage,factory=browser.indexedDB,options={storage,factory};
  return createWorkspace({...options,reviewLabel,owners:[
    ...plateWorkspaceOwners(ctx.workshop),...sceneWorkspaceOwners(options),...movementWorkspaceOwners(storage),
    ...rehearsalWorkspaceOwners(ctx.world.rehearsals),...challengeWorkspaceOwners(storage),
    ...pinWorkspaceOwners({store:ctx.minimapPins,currentMapId:()=>ctx.game.getState().mapId}),
    ...trialWorkspaceOwners(options),...comparisonWorkspaceOwners({browser,factory})
  ]});
}

export function openWorkspaceCommands(ctx,back,browser=globalThis){
  const app=savedWorkspace(ctx,browser);
  let request=0;
  const selected=new Set();
  function page(id,title,description,items,exit){
    let current;
    function guarded(run){
      return (...args)=>{if(current?.())return run(...args);};
    }
    ctx.show({id:'workspace-'+id,title,description,items:items.map(i=>({...i,run:guarded(i.run)})),
      back:guarded(async()=>{try{await exit();}catch(error){if(current())ctx.toast(error.message);}})});
    current=ctx.currentVisit();
  }
  // A retired picker or read cannot take over another feature. A restore
  // already accepted by the player can still finish its journaled writes.
  async function read(operation,accept){
    const at=++request,visit=ctx.currentVisit();
    const active=()=>at===request&&visit();
    try{
      const result=await operation();
      if(active())return accept(result);
    }catch(error){if(active())throw error;}
  }
  function pages(items,rows,at,render){
    if(at)items.push(key('previous','Previous',()=>render(at-size)));
    if(at+size<rows.length)items.push(key('next','More',()=>render(at+size)));
  }
  function select(rows,source){
    function show(at=0,note=''){
      const visible=rows.slice(at,at+size);
      const items=visible.map((row,i)=>({
        ...key('item-'+(at+i),numbered(at+i,describe(row)),()=>{
          if(selected.has(row.key))selected.delete(row.key);
          else selected.add(row.key);
          show(at);
        }),pressed:selected.has(row.key)
      }));
      pages(items,rows,at,show);
      items.push(key('export','Export selected · '+selected.size,()=>{
        const pick=[...selected];
        return read(()=>app.exportText(pick),text=>{
          if(selectedScene()!==source)throw Error('Selected scene changed. Reopen the workspace.');
          downloadScene(text,'MAX-selected-workspace.json');
          show(at,'Partial workspace · '+pick.length+' selected for download.');
        });
      },!selected.size));
      page('selection','Choose saved work',[note,rows.length?selected.size+' selected · '+rows.length+' available':'No retained entries.',
        ...visible.map((row,i)=>numbered(at+i,(selected.has(row.key)?'✓ ':'')+describe(row))),
        'Pins use the current map. Trials need the selected scene and original recording.'].filter(Boolean).join('\n'),
        items,()=>home());
    }
    selected.clear();show();
  }
  function restore(action){
    return read(async()=>{
      try{return {result:await action()};}
      catch(error){return {error};}
    },({result,error})=>home(error?error.message:'Partial workspace restored · '+progress(result)+'.'));
  }
  function preview(review){
    const {rows}=review,choices=Object.create(null);
    const conflicts=rows.filter(r=>r.status==='conflict');
    const summary=row=>row.status==='conflict'?decisions[choices[row.key]]??'Choose':row.status==='same'?'Unchanged':'Add';
    function choose(row,at){
      const items=row.choices.map(choice=>({...key(choice,decisions[choice],()=>{
        choices[row.key]=choice;show(at);
      }),pressed:choices[row.key]===choice}));
      page('conflict','Resolve conflict',[names[row.kind],'File · '+row.label,'Local · '+row.currentLabel,row.id].join('\n'),
        items,()=>show(at));
    }
    function show(at=0){
      const pending=conflicts.filter(row=>!choices[row.key]);
      // The mounted board deliberately hides disabled actions. Retain all
      // eight names and decisions in the page, including unchanged records.
      const lines=rows.slice(at,at+size).map((row,i)=>numbered(at+i,summary(row)+' · '+describe(row)));
      const items=lines.map((line,i)=>key('row-'+(at+i),line,()=>choose(rows[at+i],at),
        rows[at+i].status!=='conflict'));
      pages(items,rows,at,show);
      if(pending.length)items.push(key('resolve','Next unresolved conflict',()=>{
        const row=pending[0];choose(row,Math.floor(rows.indexOf(row)/size)*size);
      }));
      items.push(key('restore','Restore reviewed selection',()=>restore(()=>app.restore(review,choices)),!!pending.length));
      page('review','Review partial workspace',rows.length+' items · '+conflicts.length+' conflicts · '+pending.length+
        ' unresolved.\n'+lines.join('\n')+'\nNo automatic playback or publication.',items,()=>home());
    }
    show();
  }
  function chooseFile(){
    const at=++request,current=ctx.currentVisit(),active=()=>at===request&&current();
    const input=browser.document.createElement('input');
    input.type='file';input.accept='.json,application/json';
    input.onchange=async()=>{
      const file=input.files?.[0];
      if(!file||!active())return;
      try{
        if(file.size>workspaceFileLimit)throw Error('Choose a workspace file up to 96 MB.');
        const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
        if(!active())return;
        const review=await app.preview(text);
        if(active())preview(review);
      }catch(error){if(active())ctx.toast(error.message);}
    };
    input.click();
  }
  function home(note=''){
    return read(()=>app.pending(),pending=>{
      const items=[key('choose','Choose work to export',()=>{
          const source=selectedScene();
          return read(()=>app.list(),rows=>{
            if(selectedScene()!==source)throw Error('Selected scene changed. Reopen the workspace.');
            select(rows,source);
          });
        }),
        key('import','Review workspace file',chooseFile,!!pending)];
      if(pending)items.push(key('resume','Resume reviewed restore',()=>restore(()=>app.resume(pending))),
        key('discard','Discard remaining steps',()=>page('discard','Discard remaining steps?',
          progress(pending)+'. Completed writes stay on the device.',[
            key('confirm','Discard remaining steps',()=>read(()=>app.discard(pending),()=>home('Restore stopped. Completed writes retained.')))
          ],()=>home())));
      page('home','Development workspace',[note,pending?'Interrupted restore · '+progress(pending):
        'Partial catalog · choose specific saved work. Review all conflicts before restoring.'].filter(Boolean).join('\n'),items,back);
    });
  }
  return home();
}
