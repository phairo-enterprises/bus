import {createPlatformerView,platformerCamera} from './card-platformer-view.js';

const keys={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',KeyZ:'jump',Space:'jump',KeyX:'run',ShiftLeft:'run',ShiftRight:'run'};
// The original arcade runs a 20 ms turn. The World 1-1 profile uses a four-turn discrete stride.
const turnMs=20,discreteStride=4;
const buttons=[['left','Left'],['right','Right'],['jump','Jump'],['run','Run']];

function drawFallback(canvas,observer,firstPerson) {
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  const {self,terrain,dynamic}=observer.perception.projection;
  const units=Number(observer.presentation.unitsPerPixel),scale=2/units;
  const left=Number(self.x)-canvas.width*0.36/scale,top=Number(self.y)-canvas.height*0.54/scale;
  ctx.fillStyle='#08101c';ctx.fillRect(0,0,canvas.width,canvas.height);
  if(firstPerson){
    const camera=platformerCamera(observer,true),focal=canvas.height/2/Math.tan(65*Math.PI/360);
    const box=r=>({r,w:Number(r.w)/units,h:Number(r.h)/units,
      depth:camera.facing*((Number(r.x)+Number(r.w)/2)/units-camera.x),
      y:-(Number(r.y)+Number(r.h)/2)/units-camera.eyeY});
    const visible=[...terrain,...dynamic].filter(r=>r.available!==false && r.phase!=='respawning' &&
      r.band!=='outside' && (r.band!=='far' || r.status==='current-visible')).map(box)
      .filter(o=>o.depth>0.05).sort((a,b)=>b.depth-a.depth);
    for(const {r,w,h,depth,y} of visible){
      const zoom=focal/depth,width=w*zoom,height=h*zoom,cy=canvas.height/2-y*zoom;
      ctx.fillStyle=r.status==='remembered'?'#4c596b':r.kind==='peer'?(r.id==='peer:a'?'#ef7b72':'#76c6df'):
        r.kind==='pickup'?'#d4ad51':'#65ad78';
      if(r.kind==='peer' || r.kind==='pickup' || r.band==='far'){
        ctx.beginPath();ctx.ellipse(canvas.width/2,cy,Math.max(1,width/2),Math.max(1,height/2),0,0,2*Math.PI);ctx.fill();
      }else ctx.fillRect((canvas.width-width)/2,cy-height/2,width,height);
    }
    return;
  }
  function position(item){return [(Number(item.x)-left)*scale,(Number(item.y)-top)*scale,Number(item.w)*scale,Number(item.h)*scale];}
  for(const part of terrain){
    ctx.fillStyle=part.status==='current-visible'?'#65ad78':'#315d4a';
    ctx.fillRect(...position(part));
  }
  for(const actor of [...dynamic,self]){
    if(actor.available===false || actor.id===self.id && actor!==self)continue;
    const [x,y,w,h]=position(actor);
    if(![x,y,w,h].every(Number.isFinite))continue;
    ctx.fillStyle=actor===self?'#76c6df':actor.kind==='pickup'?'#d4ad51':'#ef7b72';
    ctx.beginPath();ctx.ellipse(x+w/2,y+h/2,Math.max(1,w/2),Math.max(1,h/2),0,0,2*Math.PI);ctx.fill();
  }
}

export function createCardPlatformer({post,element,button,onReturn,historical}) {
  const root=element('section'),status=element('p'),controls=element('div');
  function makeCanvas(){
    const c=element('canvas');
    c.width=640;c.height=400;c.tabIndex=0;
    c.style.cssText='display:block;width:100%;height:auto;max-height:40vh;object-fit:contain';
    c.setAttribute('aria-label','World 1-1 seen by your platformer avatar');
    return c;
  }
  let canvas=makeCanvas(),graphics=createPlatformerView(canvas),firstPerson=false;
  if(!graphics)canvas=makeCanvas();
  function focusGame(){canvas.focus({preventScroll:true});}
  function fallback(){
    if(!graphics)return;
    const previous=canvas;
    previous.removeEventListener('webglcontextlost',fallback);
    graphics.dispose();graphics=null;canvas=makeCanvas();previous.replaceWith(canvas);
    if(view)drawFallback(canvas,view.observer,firstPerson);
  }
  if(graphics)canvas.addEventListener('webglcontextlost',fallback);
  function paint(){
    if(!view)return;
    if(graphics){try{graphics.draw(view.observer,firstPerson);}catch{fallback();}}
    else drawFallback(canvas,view.observer,firstPerson);
  }
  const held=new Map();
  const confirmation=button('Confirm frame',()=>{confirmFrame();focusGame();});
  const resume=button('Resume platformer',()=>{if(!running)start();});
  for(const [key,label] of buttons){
    const control=button(label,()=>{});control.style.touchAction='none';
    control.addEventListener('pointerdown',event=>{
      if(!running)return;
      event.preventDefault();control.setPointerCapture(event.pointerId);held.set(event.pointerId,key);
    });
    const release=event=>held.delete(event.pointerId);
    for(const event of ['pointerup','pointercancel','lostpointercapture'])control.addEventListener(event,release);
    controls.append(control);
  }
  const cameraButton=button('First-person view',()=>{toggleCamera();focusGame();});
  const fingerprintButton=button('Cabinet fingerprint',()=>{toggleFingerprint();focusGame();});
  function toggleCamera(){
    firstPerson=!firstPerson;cameraButton.textContent=firstPerson?'Third-person view':'First-person view';paint();
  }
  function confirmFrame(){
    if(running && view?.phase==='turn-based' && !view.waiting){confirm=true;advanceSoon();}
  }
  function toggleFingerprint(){
    if(!running || !view?.observer.cabinetControl?.cabinetId || fingerprint!==null)return;
    held.clear();confirm=false;
    fingerprint=!view.observer.cabinetControl.fingerprint;
    fingerprintButton.disabled=true;advanceSoon();
  }
  controls.append(confirmation,cameraButton,fingerprintButton,resume);
  root.append(canvas,status,element('p','Move with A/D or the arrows. Z or Space jumps. X or Shift runs. Enter confirms a turn. V changes view, F toggles the fingerprint, and L or Escape returns to Cards.'),controls,button('Return to Cards',onReturn));
  let running=false,closed=false,busy=false,generation=0,timer=null,playId=null,view=null,pending=null,confirm=false,fingerprint=null;
  function observe(result) {
    if(view && view.observer.controlledActor!==result.observer.controlledActor){held.clear();confirm=false;}
    view=result;
    const {observer,waiting,phase}=result;
    paint();
    fingerprintButton.hidden=!observer.cabinetControl?.cabinetId;
    fingerprintButton.disabled=fingerprint!==null;
    fingerprintButton.textContent=observer.cabinetControl?.fingerprint?'Disable cabinet fingerprint':'Enable cabinet fingerprint';
    status.textContent='Seat '+observer.recipient.toUpperCase()+' · Frame '+observer.tick+' · '+
      (waiting?'Waiting for the other seat':phase==='turn-based'?'Choose controls and confirm the frame':phase);
    confirmation.hidden=phase!=='turn-based' || waiting;
    resume.hidden=true;
  }
  function stop(message) {
    generation++;running=false;clearTimeout(timer);held.clear();confirm=false;fingerprint=null;pending=null;busy=false;
    if(playId){void post('smb-leave',{playId}).catch(()=>{});playId=null;}
    confirmation.hidden=true;fingerprintButton.disabled=true;resume.hidden=false;status.textContent=message;
  }
  function schedule(ms){clearTimeout(timer);if(running)timer=setTimeout(advance,ms);}
  function advanceSoon(){if(running && !busy)schedule(0);}
  async function advance(){
    if(!running || busy || !view)return;
    const when=generation,began=performance.now();busy=true;
    try {
      let result;
      if(!pending && fingerprint!==null){
        result=await post('smb-fingerprint',{playId,enabled:fingerprint});
        if(generation!==when)return;
        fingerprint=null;
      }else if(pending || (!view.waiting && (view.phase!=='turn-based' || confirm))){
        if(!pending){
          const pressed=new Set(held.values());
          const controls=Object.fromEntries(buttons.map(([key])=>[key,pressed.has(key)]));
          pending={playId,tick:view.observer.tick,requestId:crypto.randomUUID(),controls,confirm};
          confirm=false;
        }
        result=await post('smb-input',pending);
      }else result=await post('smb-state',{playId});
      if(generation!==when)return;
      pending=null;observe(result);
    }catch(error){
      if(generation!==when)return;
      if(error.status===409 && pending){
        try{const current=await post('smb-state',{playId});if(when!==generation)return;pending=null;observe(current);}
        catch{if(when===generation)stop('Your platformer seat is paused.');}
      }else if(error.status){stop(error.message);}
      else{status.textContent='Connection interrupted. Retrying the same frame.';}
      if(running){busy=false;schedule(700);}return;
    }finally{if(when===generation)busy=false;}
    const period=view.phase==='discrete'?turnMs*discreteStride:turnMs;
    schedule(fingerprint!==null || confirm?0:view.waiting || view.phase==='turn-based'?150:Math.max(1,period-(performance.now()-began)));
  }
  async function start() {
    const when=++generation;running=true;busy=true;confirm=false;pending=null;playId=crypto.randomUUID();
    resume.hidden=true;confirmation.hidden=true;status.textContent='Opening World 1-1…';
    try {
      const result=await post('smb-enter',{playId,...(historical?{checkpoint:'original-28'}:{})});
      if(when!==generation)return;
      historical=false;observe(result);focusGame();busy=false;schedule(turnMs);
    }catch(error){if(when===generation)stop(error.message);}
  }
  function key(event) {
    if(event.type==='keyup' && held.has(event.code))held.delete(event.code);
    if(closed || !root.contains(event.target) || event.altKey || event.ctrlKey || event.metaKey ||
        event.target.closest?.('input,textarea,select,[contenteditable="true"]'))return;
    const down=event.type==='keydown',code=event.code;
    if(code==='Escape' || code==='KeyL'){
      event.preventDefault();event.stopImmediatePropagation();if(down && !event.repeat)onReturn();return;
    }
    if(!running || (event.target.closest?.('button') && (code==='Enter' || code==='Space')))return;
    const action=keys[code];
    if(!action && !['Enter','NumpadEnter','KeyV','KeyF'].includes(code))return;
    event.preventDefault();event.stopImmediatePropagation();
    if(action){
      if(down)held.set(code,action);else held.delete(code);
    }else if(down && !event.repeat){
      if(code==='KeyV')toggleCamera();
      else if(code==='KeyF')toggleFingerprint();
      else confirmFrame();
    }
  }
  function pause(){if(running)stop('Platformer paused. Your completed frames are saved.');}
  function visibility(){if(document.hidden)pause();}
  root.addEventListener('focusout',event=>{
    if(event.relatedTarget && !root.contains(event.relatedTarget)){held.clear();confirm=false;}
  });
  document.addEventListener('keydown',key,true);document.addEventListener('keyup',key,true);
  document.addEventListener('visibilitychange',visibility);window.addEventListener('blur',pause);
  return {root,start,close(){
    if(closed)return;
    closed=true;stop('');canvas.removeEventListener('webglcontextlost',fallback);graphics?.dispose();graphics=null;
    document.removeEventListener('keydown',key,true);document.removeEventListener('keyup',key,true);
    document.removeEventListener('visibilitychange',visibility);window.removeEventListener('blur',pause);
  }};
}
