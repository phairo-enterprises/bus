import {fitLiveCarClip,fitOriginalCarClip} from './comma-replay-client.js';
import {liveCarWindow} from './comma-car-fit.js';
import {createSpacetimeWorld} from './spacetime-world.js';
import {carPose,CAR_LIMITS} from '../spacetimedb/src/world/car-movement.mjs';
import {replayCarTape} from '../spacetimedb/src/world/car-tape.mjs';

export function playCarInputs(tape) {
  const samples=[];
  const receipt=replayCarTape(tape,(state,tick)=>{
    samples.push({...carPose(state),tMs:tick*1000/CAR_LIMITS.tickHz});
  });
  return {samples,receipt};
}

export function createCarFitPanel(emit) {
  const panel=document.createElement('details'), summary=document.createElement('summary');
  summary.textContent='Fit a car input clip';
  const status=document.createElement('output');
  status.setAttribute('aria-live','polite');
  function field(label,type,value) {
    const wrap=document.createElement('label'),input=document.createElement('input');
    wrap.className='field-label';input.type=type;
    if (type==='number') {input.min='0'; input.step='1';input.value=String(value);}
    wrap.append(label+' ',input);panel.append(wrap);return input;
  }
  let tape=null,working=false,loadedBase=null,revision='0';
  const windowed=liveCarWindow(),transport=createSpacetimeWorld(window),buttons=[];
  document.addEventListener('wf-comma-observations',event=>windowed.add(event.detail));
  panel.append(summary);
  const file=field('Original Comma capture','file');
  file.accept='.json,application/json';
  const segment=field('Segment number (first is 1)','number',1); segment.min='1';
  const offset=field('Seconds from the first observation in the file segment','number',0);
  const duration=field('Clip length in seconds','number',60);duration.min='0.001';duration.max='60';duration.step='0.001';
  function action(label,fn) {
    const button=document.createElement('button');button.type='button';
    button.textContent=label;button.className='panel-option';buttons.push(button);
    button.addEventListener('click',async()=>{
      if (working) return;
      working=true;buttons.forEach(b=>{b.disabled=true;});
      try {await fn();}
      catch(e){status.textContent=e.message;}
      finally {working=false;buttons.forEach(b=>{b.disabled=false;});save.disabled=!tape;}
    });
    panel.append(button);return button;
  }
  function play(candidate) {
    const {samples,receipt}=playCarInputs(candidate);
    emit({trip:'car-input-clip',segment:0,samples,live:false,append:false,more:false});
    return receipt;
  }
  function fitted(result) {
    if (!result.ok) {
      const s=result.stats;
      status.textContent='No accepted input clip: '+result.reason+
        (result.index===undefined?'':' at observation '+(result.index+1))+
        '. Maximum errors through that point: '+Math.ceil(s.maxHorizontalMm)+' mm horizontal, '+
        Math.ceil(s.maxVerticalMm)+' mm vertical, '+s.maxHeadingMrad.toFixed(1)+' mrad heading.';
      return;
    }
    play(result.tape);tape=result.tape;
    const s=result.stats;
    status.textContent=(result.endMs-result.startMs)/1000+' s fitted from '+s.observations+
      ' observations. '+tape.runs.length+' input runs. Maximum errors: '+Math.ceil(s.maxHorizontalMm)+
      ' mm horizontal, '+Math.ceil(s.maxVerticalMm)+' mm vertical, '+s.maxHeadingMrad.toFixed(1)+
      ' mrad heading. Initial road grade '+result.gradePermille+'‰, changing '+
      result.gradeChangePer100m+'‰ per 100 m ('+result.gradeSource+').';
  }
  action('Fit capture and replay',async()=>{
    tape=null;
    if (!file.files[0]) throw Error('Choose the original Comma capture file.');
    status.textContent='Fitting measured positions…';
    fitted(await fitOriginalCarClip(file.files[0],segment.valueAsNumber-1,
      Math.round(offset.valueAsNumber*1000),Math.round(duration.valueAsNumber*1000)));
  });
  action('Fit recent live motion',async()=>{
    tape=null;
    const points=windowed.read();
    if (points.length<2) throw Error('Waiting for two consecutive device observations.');
    status.textContent='Fitting recent motion…';
    fitted(await fitLiveCarClip(points));
  });
  const save=action('Save clip on server',async()=>{
    const store=await transport.carReplayStore();
    try {
      const receipt=await store.save(store.base===loadedBase?revision:'0',tape);
      loadedBase=store.base;revision=receipt.revision;
      save.textContent='Replace saved server clip';
      status.textContent='Server replayed '+receipt.ticks+' ticks. Saved revision '+revision+'.';
    } catch(e) {
      if (e.status===409) throw Error('The stored clip changed. Load that revision before replacing it.');
      throw e;
    }
  });
  save.disabled=true;
  action('Load and replay server clip',async()=>{
    const store=await transport.carReplayStore();
    const stored=await store.read();
    if (stored.tape) play(stored.tape);
    loadedBase=store.base;revision=stored.revision;
    save.textContent=stored.tape?'Replace saved server clip':'Save clip on server';
    status.textContent=stored.tape?'Playing server revision '+revision+' from its inputs.':'No car clip saved on this host.';
  });
  panel.append(status);return panel;
}
