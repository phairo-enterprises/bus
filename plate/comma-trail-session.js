import {createTrailPlayback} from './comma-trail-view.js';
import {createCommaTrailPanel} from './comma-trail-panel.js';

export function createDrivingSession() {
  const playback=createTrailPlayback(), element=document.createElement('section');
  const source=document.createElement('details'), summary=document.createElement('summary');
  summary.textContent='Connection and saved runs';source.open=true;
  const controls=document.createElement('div'), toggle=document.createElement('button');
  const seek=document.createElement('input'), clock=document.createElement('output'), legend=document.createElement('p');
  toggle.type='button';toggle.className='panel-option';toggle.onclick=()=>playback.toggle();
  seek.type='range';seek.step='1';seek.setAttribute('aria-label','Time in recorded run');
  seek.oninput=()=>playback.seek(Number(seek.value));
  controls.className='comma-playback';controls.hidden=true;controls.append(toggle,seek,clock);
  legend.className='comma-legend';legend.hidden=true;
  legend.textContent='Teal · driven trail　Amber · predicted path　Gray · lane lines';
  function received(event) {
    playback.receive(event.detail);
    if(!event.detail?.append)source.open=!event.detail?.samples?.length;
    revision++;
  }
  let revision=0, painted=null;
  document.addEventListener('wf-comma-view',received);
  source.append(summary,createCommaTrailPanel());
  element.append(source,controls,legend);
  function stamp(ms) {
    const sec=Math.floor(ms/1000);
    return Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');
  }
  return {element, suspend(){playback.suspend();painted=null;},
    draw(now,renderer,canvas) {
      const view=playback.frame(now);
      controls.hidden=legend.hidden=!view;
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
      const data=view.stale?null:view.telemetry, measured=[];
      if(Number.isInteger(data?.speedMmps))measured.push((data.speedMmps*0.00223694).toFixed(1)+' mph');
      if(data?.gear)measured.push(String(data.gear));
      const reading=[status,...measured].join(' · ');
      if(clock.textContent!==reading)clock.textContent=reading;
      const w=canvas.clientWidth,h=canvas.clientHeight,dpr=window.devicePixelRatio;
      if(!painted || w!==painted.w || h!==painted.h || dpr!==painted.dpr ||
          (now-painted.now>=1000/30 && (view.time!==painted.time || view.stale!==painted.stale || revision!==painted.revision))) {
        renderer.drawDrivingTrail(view);
        painted={w,h,dpr,now,time:view.time,stale:view.stale,revision};
      }
      return true;
    }};
}
