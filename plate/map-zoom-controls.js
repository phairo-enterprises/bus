const minScale=.35,maxScale=2.5;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const key='max.observation-map.manual-scale';

export function createMapZoomControls(map,group,camera) {
  const lock=group.querySelector('[data-map-lock]'),smaller=group.querySelector('[data-map-smaller]'),
    larger=group.querySelector('[data-map-larger]');
  // The drawing canvas also contains the transparent main-body outline. Only
  // the projected frame should intercept world input when map zoom is unlocked.
  const input=map.ownerDocument.createElement('div');
  input.className='map-zoom-input';input.setAttribute('aria-hidden','true');input.hidden=true;
  map.after(input);
  const portraitPhone=window.matchMedia('(pointer:coarse) and (orientation:portrait) and (max-width:600px)');
  const landscapePhone=window.matchMedia('(pointer:coarse) and (orientation:landscape) and (max-height:600px)');
  let chosenScale,locked=true,focused=false,lastPosition='';
  function scale(){
    if(chosenScale!==undefined)return chosenScale;
    if(portraitPhone.matches)return 1.35;
    return landscapePhone.matches?1.25:1;
  }
  let keyboard=null,revision=0,lastRegion='',keyBounds=null;
  const invalidate=()=>{revision++;keyBounds=null;};
  const keyboardChanges=new MutationObserver(invalidate),resizes=new ResizeObserver(invalidate);
  resizes.observe(group.parentElement);
  try{
    // Older builds saved their neutral 1x even when the lock was only toggled.
    const manual=localStorage.getItem(key),legacy=localStorage.getItem('max.observation-map.scale');
    const saved=Number(manual??legacy);
    if(saved>=minScale && saved<=maxScale && (manual!==null || saved!==1))chosenScale=saved;
  }catch{}
  const placementModes=['auto','aligned','beside'];
  const visionButton=map.ownerDocument.createElement('button');
  visionButton.type='button';visionButton.dataset.mapVision='';group.append(visionButton);
  let placementMode='auto',overview=false;
  try{
    const stored=localStorage.getItem('max.observation-map.vision');
    if(placementModes.includes(stored))placementMode=stored;
  }catch{}
  function setVisionPlacement(value){
    if(!placementModes.includes(value))return;
    placementMode=value;
    try{localStorage.setItem('max.observation-map.vision',value);}catch{}
    invalidate();showState();
  }
  visionButton.addEventListener('click',()=>setVisionPlacement(placementModes[(placementModes.indexOf(placementMode)+1)%3]));
  const touches=new Map();
  let gesture;
  function showState(){
    lock.setAttribute('aria-pressed',String(locked));
    lock.title=locked?'Unlock minimap zoom':'Lock minimap zoom';
    smaller.hidden=larger.hidden=locked && !focused && !overview;
    const {zoom,minZoom}=camera.viewState();
    smaller.disabled=zoom<=minZoom;larger.disabled=zoom>=5;
    visionButton.hidden=!overview && !focused;
    visionButton.textContent={auto:'A',aligned:'⊙',beside:'◧'}[placementMode];
    visionButton.title=visionButton.ariaLabel='Vision placement: '+placementMode+'. Cycle placement';
    input.hidden=(locked && !focused) || group.hidden;
  }
  function buttonZoom(ratio){camera.setZoom(camera.viewState().zoom*ratio);showState();}
  function resetGesture(){touches.clear();gesture=null;}
  // Mark the exposed map surface as a tap target. Otherwise Chromium can
  // redirect one finger of a pinch to a nearby key even inside the rim.
  input.addEventListener('click',event=>event.stopPropagation());
  lock.addEventListener('click',()=>{
    locked=!locked;resetGesture();showState();
  });
  smaller.addEventListener('click',()=>buttonZoom(1/1.2));
  larger.addEventListener('click',()=>buttonZoom(1.2));
  group.addEventListener('keydown',e=>{
    if(['Enter',' '].includes(e.key)){e.stopPropagation();return;}
    if((focused || !locked) && ['+','=','-','ArrowUp','ArrowDown'].includes(e.key)){
      e.preventDefault();e.stopPropagation();buttonZoom(['-','ArrowDown'].includes(e.key)?1/1.2:1.2);
    }
  });
  // A movement key can be released over the map even when its press belonged to the game.
  group.addEventListener('keyup',e=>{if(['Enter',' '].includes(e.key))e.stopPropagation();});
  function wheel(e){
    if(locked && !focused)return;
    e.preventDefault();e.stopPropagation();
    const units=e.deltaMode===1?16:e.deltaMode===2?map.clientHeight:1;
    buttonZoom(Math.exp(-clamp(e.deltaY*units,-400,400)*.0025));
  }
  input.addEventListener('wheel',wheel,{passive:false});group.addEventListener('wheel',wheel,{passive:false});
  function distance(){const [a,b]=touches.values();return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));}
  input.addEventListener('pointerdown',e=>{
    if((locked && !focused) || e.pointerType==='mouse' || touches.size===2)return;
    e.preventDefault();touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
    try{input.setPointerCapture(e.pointerId);}catch{}
    if(touches.size===2)gesture={distance:distance(),zoom:camera.viewState().zoom};
  });
  input.addEventListener('pointermove',e=>{
    if(!touches.has(e.pointerId))return;
    touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(gesture && touches.size===2)camera.setZoom(gesture.zoom*distance()/gesture.distance);
  });
  function release(e){if(touches.delete(e.pointerId) && gesture){gesture=null;}}
  for(const name of ['pointerup','pointercancel','lostpointercapture'])input.addEventListener(name,release);
  window.addEventListener('blur',resetGesture);showState();
  return {
    get scale(){return scale();},get locked(){return locked;},get visionPlacement(){return placementMode;},setVisionPlacement,
    setFocused(value){focused=Boolean(value);invalidate();showState();},
    layout(projected,canvas){
      const width=canvas.clientWidth,height=canvas.clientHeight;
      if(!keyboard?.isConnected){
        const board=canvas.ownerDocument.querySelector('.command-board');
        if(board!==keyboard){
          if(keyboard){keyboard.removeEventListener('scroll',invalidate,true);resizes.unobserve(keyboard);}
          keyboardChanges.disconnect();keyboard=board;invalidate();
          if(board){
            keyboardChanges.observe(board,{subtree:true,attributes:true,childList:true,
              attributeFilter:['class','hidden','style','data-view','data-size','data-concealed']});
            board.addEventListener('scroll',invalidate,true);
            resizes.observe(board);
          }
        }
      }
      return {anchor:projected,available:{left:0,top:0,right:width,bottom:height}};
    },
    update(placement,width,height){
      if(!placement){
        if(!group.hidden){group.hidden=true;input.hidden=true;resetGesture();}
        return;
      }
      const nextOverview=placement.progress>=.95;
      if(nextOverview!==overview){overview=nextOverview;invalidate();showState();}
      if(group.hidden){group.hidden=false;showState();invalidate();}
      if(!smaller.hidden){
        const {zoom,minZoom}=camera.viewState();
        smaller.disabled=zoom<=minZoom;larger.disabled=zoom>=5;
      }
      if(!input.hidden && lastRegion!==placement.hitRegion){
        input.style.clipPath=lastRegion=placement.hitRegion;
      }
      const {x,y,radius,ballRadius,lockPoint}=placement;
      const socket=lockPoint && Number.isFinite(lockPoint.x) && Number.isFinite(lockPoint.y)?lockPoint:null;
      const state=[x,y,radius,ballRadius,width,height,socket?.x??-1,socket?.y??-1,socket?.radius??0].map(Math.round).join('/')+'/'+locked+'/'+revision;
      if(state===lastPosition)return;lastPosition=state;
      const box=group.parentElement.getBoundingClientRect(),half=lock.offsetWidth/2;
      // The five hit-test points below can all miss the corner of a key.
      // Cache visible key rectangles across camera frames, clipped to the scrollable board.
      if(keyBounds===null){
        keyBounds=[];
        if(keyboard){
          const clip=keyboard.getBoundingClientRect();
          for(const key of keyboard.querySelectorAll('.cb-key:not([data-concealed])')){
            const rect=key.getBoundingClientRect();
            const left=Math.max(rect.left,clip.left),right=Math.min(rect.right,clip.right);
            const top=Math.max(rect.top,clip.top),bottom=Math.min(rect.bottom,clip.bottom);
            if(right>left && bottom>top)keyBounds.push({left,right,top,bottom});
          }
        }
      }
      const inner=Math.max(half+3,ballRadius+half),outer=Math.max(inner,radius-half-2);
      const selected=[],candidates=[];
      for(const f of [.5,.75,.25,1,0])for(let a=0;a<360;a+=12){
        const theta=a*Math.PI/180,r=inner+(outer-inner)*f;
        candidates.push({x:x+r*Math.sin(theta),y:y+r*Math.cos(theta)});
      }
      function clear(p){
        if(p.x<half || p.x>width-half || p.y<half || p.y>height-half ||
          Math.hypot(p.x-x,p.y-y)<ballRadius+half ||
          selected.some(q=>Math.hypot(p.x-q.x,p.y-q.y)<half*2+2))return false;
        const cx=box.left+Math.round(p.x),cy=box.top+Math.round(p.y);
        if(keyBounds.some(r=>{
          const dx=cx-clamp(cx,r.left,r.right),dy=cy-clamp(cy,r.top,r.bottom);
          return dx*dx+dy*dy<half*half;
        }))return false;
        // Hit-test the actual top element. Empty spaces inside the command
        // keyboard pass through while its keys and open panels retain input.
        for(const [dx,dy] of [[0,0],[.8,0],[-.8,0],[0,.8],[0,-.8]]){
          const el=document.elementFromPoint(box.left+p.x+dx*half,box.top+p.y+dy*half);
          if(!el || (!group.contains(el) && el.closest('.command-board,button,dialog,input,select,a')))return false;
        }
        return true;
      }
      function place(button,ideal,snap=false){
        const order=(a,b)=>(a.x-ideal.x)**2+(a.y-ideal.y)**2-((b.x-ideal.x)**2+(b.y-ideal.y)**2);
        const onSocket=snap && clear(ideal);
        if(button===lock)button.toggleAttribute('data-at-socket',onSocket);
        let p=onSocket?ideal:candidates.sort(order).find(clear);
        if(!p){
          const beside=[];
          for(let v=half;v<=height-half;v+=half*1.5)for(let u=half;u<=width-half;u+=half*1.5)beside.push({x:u,y:v});
          p=beside.sort(order).find(clear)??{x:clamp(ideal.x,half,width-half),y:clamp(ideal.y,half,height-half)};
        }
        selected.push(p);
        button.style.transform='translate('+Math.round(p.x)+'px,'+Math.round(p.y)+'px) translate(-50%,-50%)';
        return p;
      }
      const point=place(lock,socket??{x,y:y+(inner+outer)*.5},Boolean(socket));
      if(!visionButton.hidden)place(visionButton,{x:point.x,y:point.y-half*2-4});
      if(!smaller.hidden){place(smaller,{x:point.x-half*2-4,y:point.y});place(larger,{x:point.x+half*2+4,y:point.y});}
    }
  };
}
