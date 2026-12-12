import {selectedScene,selectSceneFile,readDeviceScene,writeDeviceScene,downloadScene,parseSceneSnapshot} from '../world/scene-snapshots.js';

export function openDevelopmentCommands(ctx,note=''){
  const refresh=message=>openDevelopmentCommands(ctx,message);
  const file=selectedScene();
  const scene=file && (file.branch??parseSceneSnapshot(file.text));
  const capture=()=>{
    const value=ctx.world.capture();
    if(!value)throw Error('The current scene cannot be saved. Enter a local World activity.');
    const text=JSON.stringify(value);
    if(new Blob([text]).size>36e6)throw Error('The snapshot exceeds 36 MB.');
    return {text,name:'worlds-fastest-'+value.app.room+'-'+value.session.tick+'.json'};
  };
  function importFile(){
    const picker=document.createElement('input');
    picker.type='file';picker.accept='.json,application/json';
    picker.onchange=async()=>{
      try{
        const chosen=picker.files[0];
        if(!chosen)return;
        if(chosen.size>36e6)throw Error('The snapshot exceeds 36 MB.');
        const text=await chosen.text();
        if(!ctx.isPage('dev-saved-work'))return;
        selectSceneFile(text,chosen.name);refresh();
      }catch(error){ctx.toast(error.message);}
    };
    picker.click();
  }
  ctx.show({id:'dev-saved-work',title:'Saved work',back:ctx.back,
    description:[note,file && file.filename,scene && 'Tick '+scene.session.tick].filter(Boolean).join(' · '),
    items:[
      {id:'save',label:'Save current scene',disabled:!ctx.world.canCapture(),run:()=>{
        const data=capture();
        writeDeviceScene(localStorage,data.text);
        if(!file)selectSceneFile(data.text,data.name);
        refresh('Saved '+data.name+' on this device');
      }},
      {id:'open',label:'Open device save',run:()=>{readDeviceScene(localStorage);refresh();}},
      {id:'import',label:'Import snapshot',run:importFile},
      {id:'resume',label:'Resume selected scene',disabled:!scene,run:()=>ctx.resumeSnapshot(structuredClone(scene))},
      {id:'export',label:'Export original snapshot',disabled:!file,run:()=>downloadScene(file.text,file.filename)},
      {id:'export-current',label:'Export current scene',disabled:!ctx.world.canCapture(),run:()=>{const data=capture();downloadScene(data.text,data.name);}},
      {id:'replay',label:'Replay selected recording',disabled:!scene,run:async()=>{
        const current=ctx.currentVisit();
        const {openRecording}=await import('./saved-scene-playback.js');
        if(current() && selectedScene()===file)openRecording(ctx,scene,refresh);
      }},
      {id:'comparison-sequences',label:'Comparison sequences',run:async()=>{
        const current=ctx.currentVisit();
        const {openComparisonSequences}=await import('./frame-comparison-sequence-commands.js');
        if(current() && selectedScene()===file)openComparisonSequences(ctx,scene,()=>refresh());
      }},
      {id:'pins',label:'Edit minimap pins',disabled:!ctx.pinsAvailable(),run:()=>ctx.openPins(()=>refresh())}
    ]});
}
