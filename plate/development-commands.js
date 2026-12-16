import {selectedScene,selectSceneFile,selectCatalogScene,downloadScene,parseSceneSnapshot} from '../world/scene-snapshots.js';
import {sceneCatalog} from '../world/scene-catalog.js';
import {openNativeRecorder} from './native-recorder-commands.js';
import {prepareSceneDependencies,resolveSceneDependencies} from './scene-dependencies.js';
import {minimapPins} from './minimap-pins.js';
import {acceptPinSet} from './minimap-pin-controls.js';

export function openDevelopmentCommands(ctx,note='',includePins=false){
  const refresh=message=>openDevelopmentCommands(ctx,message,includePins);
  const file=selectedScene();
  const scene=file && (file.branch??parseSceneSnapshot(file.text));
  const catalog=()=>sceneCatalog({storage:localStorage,validate:parseSceneSnapshot});
  function commit(operation,done){
    const current=ctx.currentVisit?.()??(()=>true);
    const accept=result=>{if(current() && selectedScene()===file)return done(result);};
    const value=operation();
    if(!value?.then)return accept(value);
    return value.then(accept,error=>{if(current())throw error;});
  }
  const capture=()=>{
    const value=ctx.world.capture({includePins});
    if(!value)throw Error('The current scene cannot be saved. Enter a local World activity.');
    const text=JSON.stringify(value);
    if(new Blob([text]).size>36e6)throw Error('The snapshot exceeds 36 MB.');
    return {text,name:'worlds-fastest-'+value.app.room+'-'+value.session.tick+'.json'};
  };
  function save(name){
    const data=capture();
    const fresh=name!==undefined || !file?.id;
    return commit(()=>catalog().save({
      ...(fresh?{name:name??('Scene '+sceneTitle(data))}:{id:file.id,version:file.version}),
      text:data.text,sourceId:file?.sourceId??null,original:file?.imported||file?.sourceId?file:null
    }),entry=>{
      const source=entry.sourceId?{filename:file.filename,text:file.text}:{filename:data.name,text:data.text};
      selectCatalogScene({...source,...entry});
      refresh('Saved '+entry.name);
    });
  }
  function sceneTitle(data){return data.name.replace(/^worlds-fastest-|\.json$/g,'');}
  const hasManifest=value=>value?.dependencyVersion!==undefined || value?.dependencies!==undefined;
  async function inspect(candidate,message='',current=ctx.currentVisit?.()??(()=>true)){
    const {openSceneDependencies}=await import('./scene-dependency-commands.js');
    if(current() && selectedScene()===file)
      openSceneDependencies(ctx,{candidate,owner:file,catalog,back:refresh,message});
  }
  function prepare(candidate,current,apply){
    if(!hasManifest(candidate.branch))return apply();
    const active=()=>current() && selectedScene()===file;
    return prepareSceneDependencies(candidate.branch).then(()=>{
      if(active())return apply();
    },error=>{
      if(active())return inspect(candidate,error.message,active);
    });
  }
  function reopen(id){
    return commit(()=>catalog().open(id),entry=>prepare(entry,ctx.currentVisit?.()??(()=>true),()=>{
      selectCatalogScene(entry);
      refresh('Opened '+entry.name+' · Resume to enter');
    }));
  }
  function importPins(){
    const packet=resolveSceneDependencies(scene).pins;
    const map=ctx.game.getState().map,layout=map?.worldLayout?.signature,room=map?.room?.signature;
    let active=ctx.currentVisit?.();
    acceptPinSet({store:ctx.minimapPins??minimapPins,mapId:packet.mapId,packet,back:()=>refresh(),done:refresh,
      isActive:()=>selectedScene()===file && (!active || active()),
      currentMap(){
        const state=ctx.game.getState();
        if(state.map!==map || state.map?.worldLayout?.signature!==layout || state.map?.room?.signature!==room)
          throw Error('Map changed. Reopen the pin set.');
        return state.mapId;
      },
      show:page=>{ctx.show(page);active=ctx.currentVisit?.();}
    });
  }
  function choose(){
    return commit(()=>catalog().list(),rows=>{
      function page(start){
        const items=rows.slice(start,start+8).map(row=>({id:'scene-'+row.id,
          label:row.name+' · '+row.tick+' · '+row.id.slice(0,6),run:()=>reopen(row.id)}));
        if(start>0)items.push({id:'previous',label:'Previous scenes',run:()=>page(start-8)});
        if(start+8<rows.length)items.push({id:'next',label:'More scenes',run:()=>page(start+8)});
        ctx.show({id:'dev-scenes',title:'Saved scenes',description:rows.length?'Choose a scene to open':'No saved scenes',items,back:()=>refresh()});
      }
      page(0);
    });
  }
  let request=0;
  function importFile(){
    const owner=++request,visit=ctx.currentVisit();
    const current=()=>request===owner && visit();
    const picker=document.createElement('input');
    picker.type='file';picker.accept='.json,application/json';
    picker.onchange=async()=>{
      try{
        const chosen=picker.files[0];
        if(!chosen || !current())return;
        if(chosen.size>36e6)throw Error('The snapshot exceeds 36 MB.');
        const text=chosen.arrayBuffer?new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await chosen.arrayBuffer()):await chosen.text();
        if(!current() || selectedScene()!==file)return;
        const branch=parseSceneSnapshot(text);
        await prepare({text,filename:chosen.name,branch,imported:true},current,()=>{
          selectSceneFile(text,chosen.name,branch);refresh();
        });
      }catch(error){if(current())ctx.toast(error.message);}
    };
    picker.click();
  }
  let savedVisit;
  const guard=run=>(...args)=>{if(savedVisit?.())return run(...args);};
  ctx.show({id:'dev-saved-work',title:'Saved work',back:ctx.back && guard(ctx.back),
    description:[note,file?.name??file?.filename,scene && 'Tick '+scene.session.tick].filter(Boolean).join(' · '),
    items:[
      {id:'save',label:file?.id?'Save to '+file.name:'Save current scene',disabled:!ctx.world.canCapture(),run:()=>save()},
      {id:'save-as',label:'Save As',disabled:!ctx.world.canCapture(),run:()=>ctx.edit('New scene name',file?.name??'',save,()=>refresh())},
      {id:'choose',label:'Choose saved scene',run:choose},
      {id:'open',label:'Open latest save',run:()=>reopen()},
      {id:'rename',label:'Rename selected scene',disabled:!file?.id,run:()=>ctx.edit('Scene name',file.name,
        name=>commit(()=>catalog().rename(file.id,name,file.version),row=>{
          selectCatalogScene({...file,...row});refresh('Renamed '+row.name);
        }),()=>refresh())},
      {id:'import',label:'Import snapshot',run:importFile},
      {id:'dependencies',label:'Inspect scene dependencies',disabled:!scene,
        run:()=>inspect({...file,branch:scene})},
      {id:'resume',label:'Resume selected scene',disabled:!scene,
        run:()=>prepare({...file,branch:scene},ctx.currentVisit?.()??(()=>true),()=>ctx.resumeSnapshot(structuredClone(scene)))},
      {id:'export',label:'Export original snapshot',disabled:!file,run:()=>downloadScene(file.text,file.filename)},
      {id:'export-current',label:'Export current scene',disabled:!ctx.world.canCapture(),run:()=>{const data=capture();downloadScene(data.text,data.name);}},
      {id:'rendering-caches',label:'Rendering caches',disabled:!ctx.renderingCache,run:async()=>{
        const current=ctx.currentVisit();
        const {openRenderingCaches}=await import('./rendering-cache-commands.js');
        if(current())return openRenderingCaches(ctx,()=>refresh());
      }},
      {id:'replay',label:'Replay selected recording',disabled:!scene,run:async()=>{
        const current=ctx.currentVisit();
        const {openRecording}=await import('./saved-scene-playback.js');
        if(current() && selectedScene()===file)openRecording(ctx,scene,refresh);
      }},
      {id:'recorder',label:'Courtyard movement recorder',disabled:!ctx.world.recorder,run:()=>openNativeRecorder(ctx,refresh)},
      ...(ctx.game?.getMovementSource?[{id:'movement-macros',label:'Gravy Guy macros',run:async()=>{
        const {openMovementMacros}=await import('./movement-macro-commands.js');
        if(savedVisit() && selectedScene()===file)openMovementMacros(ctx,()=>refresh());
      }}]:[]),
      {id:'comparison-sequences',label:'Comparison sequences',run:async()=>{
        const current=ctx.currentVisit();
        const {openComparisonSequences}=await import('./frame-comparison-sequence-commands.js');
        if(current() && selectedScene()===file)openComparisonSequences(ctx,scene,()=>refresh());
      }},
      ...(scene?.sharedPlate?.nativeRecording?.details?.length?[{
        id:'native-analysis',label:'Inspect replay divergence',run:async()=>{
          const here=ctx.currentVisit();
          const {openNativeAnalysis}=await import('./native-analysis-commands.js');
          if(here() && selectedScene()===file)openNativeAnalysis(ctx,scene,refresh,()=>selectedScene()===file);
        }
      }]:[]),
      ...(scene?.sharedPlate?.nativeRecording?.format==='wf-courtyard-movement-2'?[{
        id:'native-trials',label:'Compare movement variants',run:async()=>{
          const here=ctx.currentVisit();
          const {openNativeTrials}=await import('./native-trial-commands.js');
          if(here() && selectedScene()===file)openNativeTrials(ctx,scene,refresh,file);
        }
      }]:[]),
      ...(ctx.movementLibrary?[{id:'movement-variants',label:'Movement variants',run:async()=>{
        const current=ctx.currentVisit();
        const {openMovementVariants}=await import('./movement-variant-commands.js');
        if(current() && selectedScene()===file)openMovementVariants(ctx,refresh);
      }}]:[]),
      {id:'include-pins',label:'Include current map pins',pressed:includePins,run:()=>openDevelopmentCommands(ctx,'',!includePins)},
      ...(scene?.dependencies?.pins?[{id:'restore-pins',label:'Import selected scene pins',run:importPins}]:[]),
      ...(ctx.world.savedEnvironment?[{id:'use-device',label:'Switch to device workshop',run:()=>{
        ctx.world.useDeviceWorkshop();refresh('Device workshop active');
      }}]:[]),
      {id:'pins',label:'Edit minimap pins',disabled:!ctx.pinsAvailable(),run:()=>ctx.openPins(()=>refresh())},
      ...(ctx.workshop?.localTransfers?[{id:'workspace',label:'Development workspace',run:async()=>{
        const {openWorkspaceCommands}=await import('./workspace-commands.js');
        if(savedVisit() && selectedScene()===file)return openWorkspaceCommands(ctx,()=>refresh());
      }}]:[]),
      ...(ctx.world.rehearsals?[{id:'rehearsal',label:'Local rehearsal actor',run:async()=>{
        const {openRehearsalCommands}=await import('./rehearsal-commands.js');
        if(savedVisit())openRehearsalCommands(ctx,()=>refresh());
      }}]:[]),
      ...(ctx.movementLibrary?[{id:'max-studio',label:'MAX Studio',run:async()=>{
        const {openMaxStudio}=await import('./max-studio-commands.js');
        const {show,edit,currentVisit,toast}=ctx;
        if(!savedVisit() || selectedScene()!==file)return;
        async function flight(io,back){
          const here=currentVisit();
          const {openStudioFlight}=await import('./max-studio-flight-commands.js');
          if(here() && selectedScene()===file)openStudioFlight(ctx,io,back);
        }
        function parkSavedScenePlayback(){
          if(selectedScene()!==file || ctx.world?.live() || ctx.world?.watching ||
             ctx.world?.status?.().holdScene || ctx.world?.recorder?.frozen)
            throw Error('Return to local play and reopen Saved work before drafting.');
          return ctx.parkSavedScenePlayback();
        }
        openMaxStudio({show,edit,currentVisit,toast,flight,parkSavedScenePlayback},ctx.movementLibrary,()=>refresh());
      }}]:[])
    ].map(item=>({...item,run:guard(item.run)}))});
  savedVisit=ctx.currentVisit?.()??(()=>true);
}
