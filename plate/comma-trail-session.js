import {createTrailPlayback,motionReading} from './comma-trail-view.js';
import {createCommaTrailPanel} from './comma-trail-panel.js';
import {createPhoneHandoffLink} from './comma-phone-handoff.js';

export function vehicleDetailText(data, {pedals = true, reverse = true} = {}) {
  if (!pedals && !reverse) return '';
  if (!data) return 'Vehicle data unavailable';
  const labels=[];
  if (pedals) {
    for (const [name,state] of [['Gas pedal',data.gasPressed],['Brake pedal',data.brakePressed]]) {
      labels.push(name + (state===true?' pressed':state===false?' released':' unavailable'));
    }
    if (Number.isInteger(data.commandAccelMmps2)) {
      const request=data.commandAccelMmps2<0?'Decel request':'Accel request';
      const precision=data.commandAccelMmps2%10===0?2:3;
      labels.push(request+' '+(Math.abs(data.commandAccelMmps2)/1000).toFixed(precision)+' m/s²');
    }
  }
  if (reverse) {
    if (data.speedMmps<0) labels.push('Moving in reverse');
    else if(data.gear==='reverse') labels.push('Reverse gear selected');
    else if(Number.isInteger(data.speedMmps)) labels.push('Reverse motion off');
    else labels.push('Reverse motion unavailable');
  }
  return labels.join(' · ');
}

export function liveMotionReading(sample) {
  if(!sample)return '';
  const controls=sample.telemetry?vehicleDetailText(sample.telemetry):'';
  return [motionReading(sample),controls].filter(Boolean).join(' · ');
}

export function createDrivingSession() {
  const playback=createTrailPlayback(), element=document.createElement('section');
  const source=document.createElement('details'), summary=document.createElement('summary');
  summary.textContent='Connection and saved runs';source.open=true;
  const controls=document.createElement('div'), toggle=document.createElement('button');
  const seek=document.createElement('input'), clock=document.createElement('output'), options=document.createElement('details');
  toggle.type='button';toggle.className='panel-option';toggle.onclick=()=>playback.toggle();
  seek.type='range';seek.step='1';seek.setAttribute('aria-label','Time in recorded run');
  seek.oninput=()=>playback.seek(Number(seek.value));
  controls.className='comma-playback';controls.hidden=true;controls.append(toggle,seek,clock);
  const optionsTitle=document.createElement('summary');
  optionsTitle.textContent='Display options';
  options.className='comma-options';options.hidden=true;options.append(optionsTitle);
  function option(text) {
    const label=document.createElement('label'), box=document.createElement('input');
    label.className='field-label';
    box.type='checkbox';box.onchange=()=>{revision++;};
    label.append(box,' '+text);options.append(label);
    return box;
  }
  const road=option('Road lines'), pedals=option('Gas and brake'), reverse=option('Reverse state');
  function received(event) {
    playback.receive(event.detail);
    if(!event.detail?.append)source.open=!event.detail?.samples?.length;
    revision++;
  }
  let revision=0, painted=null;
  document.addEventListener('wf-comma-view',received);
  source.append(summary,createCommaTrailPanel());
  element.append(source,controls,options,createPhoneHandoffLink(document));
  function stamp(ms) {
    const sec=Math.floor(ms/1000);
    return Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');
  }
  return {element, suspend(){playback.suspend();painted=null;},
    draw(now,renderer,canvas) {
      const view=playback.frame(now);
      controls.hidden=!view;
      options.hidden=!view?.live;
      if(!view)return false;
      if(view.nextPart)document.dispatchEvent(new Event('wf-comma-next'));
      toggle.hidden=seek.hidden=view.live;
      if(!view.live) {
        toggle.textContent=view.playing?'Pause':view.time>=view.end?'Replay':'Play';
        toggle.disabled=view.start===view.end;
        seek.min=String(view.start);seek.max=String(view.end);seek.value=String(Math.round(view.time));
        seek.disabled=view.start===view.end;
      }
      const elapsed=stamp(view.time-view.start);
      const status=view.live?(view.stale?'Waiting for motion data':'Live')+' · '+elapsed:elapsed+' / '+stamp(view.end-view.start);
      const detail=view.live ? vehicleDetailText(view.stale?null:view.telemetry,{pedals:pedals.checked,reverse:reverse.checked}) : '';
      const reading=detail?status+' · '+detail:status;
      if(clock.textContent!==reading)clock.textContent=reading;
      const w=canvas.clientWidth,h=canvas.clientHeight,dpr=window.devicePixelRatio;
      if(!painted || w!==painted.w || h!==painted.h || dpr!==painted.dpr ||
          (now-painted.now>=1000/30 && (view.time!==painted.time || view.stale!==painted.stale || revision!==painted.revision))) {
        renderer.drawDrivingTrail({...view,showRoad:view.live && road.checked});
        painted={w,h,dpr,now,time:view.time,stale:view.stale,revision};
      }
      return true;
    }};
}
