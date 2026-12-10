import {selectedScene,selectSceneFile,readDeviceScene,writeDeviceScene,downloadScene,parseSceneSnapshot} from '../world/scene-snapshots.js';
import {readClassicRecorder} from '../world/classic-recorder.js';
import {nativeInputNames,nativeMovementHistory} from './native-movement-history.js';

// Replay the retained observations at their original 120 Hz timestamps, including gaps.
function openRecording(ctx,scene,back){
  const source=scene.sharedPlate?.nativeRecording;
  const saved=source && nativeMovementHistory(source).save();
  const samples=new Map();
  for(const row of [...(saved?.checkpoints??[]),...(saved?.details??[])])samples.set(row[0],row);
  const ticks=[...samples.keys()].sort((a,b)=>a-b);
  const classic=scene.format==='wf-local-scene-1'?readClassicRecorder(scene):null;
  if(!ticks.length && !classic)throw Error('No retained recorder data in the selected scene.');
  const first=ticks[0]??0,last=ticks.at(-1)??classic.lastTick;
  let tick=first, timer=null;
  const output=document.createElement('p');
  function paint(){
    if(!ticks.length){
      const {actor,mode}=classic.inspect(tick);
      output.textContent='Tick '+tick+' · '+mode+' · '+[actor.x,actor.y,actor.z].join(', ')+' mm';
      return;
    }
    const row=samples.get(tick);
    output.textContent='Tick '+tick+' · '+(row?'Position '+row.slice(1,4).join(', ')+' · '+
      (row.length===9?'checkpoint':nativeInputNames(row).join(', ')||'no input'):'No sample retained.');
  }
  function stop(){clearInterval(timer);timer=null;}
  function draw(){
    paint();
    ctx.show({id:'dev-scene-replay',title:'Scene replay',content:output,back,onClose:stop,items:[
      {id:'play',label:'Play recording',run:()=>{
        if(timer!==null)return;
        if(tick>=last)tick=first;
        const start=performance.now(),from=tick;
        timer=setInterval(()=>{
          try{
            tick=Math.min(last,from+Math.floor((performance.now()-start)*.12));paint();
            if(tick===last)stop();
          }catch(error){stop();ctx.toast(error.message);}
        },32);
      }},
      {id:'pause',label:'Pause recording',run:stop},
      {id:'seek',label:'Inspect tick',run:()=>ctx.edit('Recorded tick',String(tick),value=>{
        if(!/^\d+$/.test(value) || Number(value)<first || Number(value)>last)throw Error('Choose a tick from '+first+' to '+last+'.');
        tick=Number(value);draw();
      },draw)}
    ]});
  }
  draw();
}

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
      {id:'replay',label:'Replay selected recording',disabled:!scene,run:()=>openRecording(ctx,scene,()=>refresh())},
      {id:'pins',label:'Edit minimap pins',disabled:!ctx.pinsAvailable(),run:()=>ctx.openPins(()=>refresh())}
    ]});
}
