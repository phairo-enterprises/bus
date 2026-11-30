// Relative touch input for the shell and its game documents.
(() => {
  if (document.getElementById('max-mouse')) return;
  const create = (tag, label, parent) => {
    const el = document.createElement(tag);
    if (label) el.textContent = label;
    if (tag === 'button') el.type = 'button';
    if (parent) parent.append(el);
    return el;
  };
  const style = create('style', '', document.head);
  style.textContent = `
    #max-mouse{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;box-sizing:border-box;
      border:0;padding:0;margin:0;z-index:2147483646;background:transparent;color:#edf5f3;
      pointer-events:none;font:14px/1.25 system-ui;overflow:visible;touch-action:auto}
    #max-mouse[hidden]{display:none!important}
    #max-mouse button{color:inherit;max-width:none;min-width:0;min-height:44px;margin:0;text-transform:none;
      letter-spacing:normal;font:inherit;cursor:pointer;touch-action:none}
    #max-mouse .mouse-point{position:absolute;left:50%;top:45%;width:44px;height:44px;min-height:44px;
      transform:translate(-50%,-50%);pointer-events:auto;border:0;padding:0;background:transparent;box-shadow:none}
    #max-mouse .mouse-point::before{content:"";position:absolute;left:50%;top:50%;width:15px;height:15px;
      transform:translate(-50%,-50%);border:2px solid #fff;border-radius:100%;background:transparent;
      box-shadow:0 0 0 1.5px #152526,inset 0 0 0 1px #152526}
    #max-mouse .mouse-point::after{content:"";position:absolute;left:50%;top:50%;width:4px;height:4px;
      transform:translate(-50%,-50%);border-radius:50%;background:#fff;box-shadow:0 0 0 1px #152526}
    #max-mouse .mouse-case{position:absolute;right:max(8px,env(safe-area-inset-right));bottom:max(8px,env(safe-area-inset-bottom));
      display:flex;align-items:stretch;pointer-events:auto;overflow:hidden;border-radius:9px;
      border:1px solid #9aa9a6;background:#142022f0;box-shadow:0 2px 7px #0007;user-select:none}
    #max-mouse .mouse-pad{width:clamp(92px,24vw,158px);height:clamp(62px,11vh,95px);border:0;
      display:grid;align-content:center;justify-items:center;gap:3px;padding:5px;background:transparent}
    #max-mouse .mouse-pad span{font-size:11px;line-height:1.2;color:#d2e0dd}
    #max-mouse .mouse-close{display:block;width:44px;border:0;border-left:1px solid #91a2a177;
      background:transparent;padding:4px;font-size:12px}
    #max-mouse button:focus-visible{outline:2px solid #fff;outline-offset:-3px;border-radius:6px}
  `;
  const overlay = create('div', '', document.body);
  overlay.id = 'max-mouse';
  overlay.hidden = true;
  const popover = typeof overlay.showPopover === 'function';
  if (popover) overlay.setAttribute('popover', 'manual');
  const cursor = create('button', '', overlay);
  cursor.className = 'mouse-point';
  cursor.setAttribute('aria-label', 'Mouse pointer. Drag to move, tap to click');
  const controls = create('div', '', overlay);
  controls.className = 'mouse-case';
  const pad = create('button', 'Trackpad', controls);
  pad.className = 'mouse-pad';
  create('span', 'Slide · tap to click', pad);
  const close = create('button', 'Hide', controls);
  close.className = 'mouse-close';
  close.setAttribute('aria-label', 'Hide trackpad mouse');
  const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
  let x=innerWidth/2, y=innerHeight*.45, active=false;
  function place(nextX, nextY) {
    x=clamp(nextX, 0, Math.max(0, innerWidth-1));
    y=clamp(nextY, 0, Math.max(0, innerHeight-1));
    cursor.style.left=x+'px';
    cursor.style.top=y+'px';
  }
  function mount() {
    // A native modal makes elements outside its subtree inert, even at a
    // higher z-index. Move the pointer into the current dialog when needed.
    const dialogs=[...document.querySelectorAll('dialog[open]')];
    const owner=dialogs.reverse().find(d=>d.matches(':modal')) || document.body;
    if (overlay.parentNode!==owner) owner.append(overlay);
    if (popover && !overlay.matches(':popover-open')) overlay.showPopover();
  }
  const modals=new MutationObserver(()=>{if(active)mount()});
  modals.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});
  function show() {
    active=true;overlay.hidden=false;mount();place(x,y);
    document.getElementById('shell-mouse')?.setAttribute('aria-pressed','true');
  }
  function hide() {
    active=false;
    if(popover && overlay.matches(':popover-open')) overlay.hidePopover();
    overlay.hidden=true;
    document.getElementById('shell-mouse')?.setAttribute('aria-pressed','false');
  }
  function activate(pointerId) {
    // The arcade owns its return button above the game's iframe. Direct
    // touch already reaches it; use the same visible target for the mouse.
    const frame=window.frameElement;
    if(frame?.id==='game-frame'){
      const bounds=frame.getBoundingClientRect(), parentDoc=frame.ownerDocument;
      const above=parentDoc.elementFromPoint(bounds.left+x,bounds.top+y);
      const back=parentDoc.getElementById('close-game');
      if(back && back.contains(above)){back.click();return;}
    }
    const node=document.elementsFromPoint(x,y).find(el=>!overlay.contains(el));
    if(!node)return;
    const target=node.closest('button,a[href],input,textarea,select,label,[role="button"],[tabindex]')||node;
    if(target.disabled || target.closest('[inert],[aria-disabled="true"]')) return;
    if (target.matches('canvas,[data-key],[data-hold]')) {
      const init={bubbles:true,cancelable:true,composed:true,clientX:x,clientY:y,button:0,pointerId,pointerType:'mouse',isPrimary:true};
      // A held gameplay button still uses direct touch. A cursor tap is a
      // single press and release through the game's normal input handlers.
      if(target.id==='nexus-canvas' || target.hasAttribute('data-key') || target.hasAttribute('data-hold')){
        target.dispatchEvent(new PointerEvent('pointerdown',{...init,buttons:1}));
        target.dispatchEvent(new MouseEvent('mousedown',{...init,buttons:1}));
        target.dispatchEvent(new PointerEvent('pointerup',{...init,buttons:0}));
        target.dispatchEvent(new MouseEvent('mouseup',{...init,buttons:0}));
      }
      target.focus?.({preventScroll:true});
      target.dispatchEvent(new MouseEvent('click',init));
      return;
    }
    if(target instanceof HTMLElement){
      target.focus({preventScroll:true});
      if(target instanceof HTMLSelectElement && target.showPicker){
        try {target.showPicker();return;} catch {}
      }
      target.click();
    }
  }
  function dragSurface(el, multiplier) {
    let gesture=null;
    el.addEventListener('pointerdown',e=>{
      if(e.button!==0 || gesture)return;
      e.preventDefault();e.stopPropagation();el.setPointerCapture(e.pointerId);
      gesture={id:e.pointerId,originX:e.clientX,originY:e.clientY,initialX:x,initialY:y,moved:false};
    });
    el.addEventListener('pointermove',e=>{
      if(gesture?.id!==e.pointerId)return;
      const dx=e.clientX-gesture.originX,dy=e.clientY-gesture.originY;
      if(Math.hypot(dx,dy)>3)gesture.moved=true;
      if(gesture.moved)place(gesture.initialX+dx*multiplier,gesture.initialY+dy*multiplier);
    });
    el.addEventListener('pointerup',e=>{
      if(gesture?.id!==e.pointerId)return;
      const tap=!gesture.moved;
      gesture=null;e.preventDefault();e.stopPropagation();
      if(tap)activate(e.pointerId);
    });
    for(const type of ['pointercancel','lostpointercapture'])el.addEventListener(type,()=>{gesture=null});
    el.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();if(e.detail===0)activate(-1)});
    el.addEventListener('keydown',e=>{
      const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if(delta){e.preventDefault();e.stopPropagation();const step=e.shiftKey?16:2;place(x+delta[0]*step,y+delta[1]*step);}
    });
  }
  dragSurface(cursor,1);dragSurface(pad,1.5);
  close.addEventListener('click',hide);
  window.addEventListener('max:toggle-pointer',()=>active?hide():show());
  window.addEventListener('resize',()=>{if(active)place(x,y)});
  document.addEventListener('shellstatechange',()=>{
    if(document.body.classList.contains('single-shell')){
      if(document.body.classList.contains('paused'))hide();
    }else if(!document.body.classList.contains('launched') || document.body.classList.contains('playing'))hide();
  });

  const bar=document.querySelector('.cave-bumper');
  if(!bar)return;
  const keys=bar.querySelector('#pointer-temp'), mouse=bar.querySelector('#shell-mouse'), lock=bar.querySelector('#shell-position');
  const hint=keys.querySelector('small');
  let fallbackKeyboard,loadingKeyboard;
  const syncKeyboard=()=>keys.setAttribute('aria-pressed',String(document.body.classList.contains('qwerty-visible') ||
    document.body.classList.contains('game-keyboard-visible') || !!fallbackKeyboard?.visible));
  function getSoftwareKeyboard(){
    if(window.MAXTouchDeck?.keyboard)return Promise.resolve();
    if(!loadingKeyboard)loadingKeyboard=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='/plate/plate-touch.js';
      script.onload=()=>window.MAXTouchDeck?.keyboard?resolve():reject(new Error('Keyboard unavailable'));
      script.onerror=()=>{script.remove();loadingKeyboard=null;reject(new Error('Keyboard unavailable'));};
      document.head.append(script);
    });
    return loadingKeyboard;
  }
  async function toggleKeyboard(){
    if(document.body.classList.contains('single-shell') && document.body.classList.contains('playing')){
      if(!document.body.classList.contains('paused'))document.dispatchEvent(new Event('shellgamekeyboard'));
      return;
    }
    if(!window.backupStratsRendererUnavailable){
      document.dispatchEvent(new Event('shellkeyboardtoggle'));
      return;
    }
    if(fallbackKeyboard?.visible){fallbackKeyboard.close();syncKeyboard();return;}
    // The original cave keyboard is part of its 3D scene. Reuse the game's
    // software keyboard for browsers that cannot create the cave WebGL context.
    try{await getSoftwareKeyboard();}
    catch{const status=document.getElementById('entry-status');if(status)status.textContent='Keyboard could not load. Tap Keyboard to retry.';return;}
    if(document.body.classList.contains('paused') || document.body.classList.contains('playing') ||
        !(document.body.classList.contains('single-shell') || document.body.classList.contains('launched')))return;
    if(!fallbackKeyboard){
      const host=create('div','',document.body),entry=document.getElementById('open-game');
      host.className='cave-keyboard-fallback';
      fallbackKeyboard=window.MAXTouchDeck.keyboard(host,{getGameTarget:()=>entry,onClose:syncKeyboard});
      entry?.addEventListener('keydown',e=>{
        if(fallbackKeyboard.visible && !e.isTrusted && e.key==='Enter'){e.preventDefault();entry.click();}
      });
    }
    fallbackKeyboard.open();
    syncKeyboard();
  }
  document.addEventListener('shellstatechange',()=>{
    if(!document.body.classList.contains('launched') || document.body.classList.contains('playing'))fallbackKeyboard?.close();
  });
  let unlocked=false,drag=null,skipClick=false,placement=null;
  const positionKey='backup-strats.cave-bumper.v1';
  try{const saved=JSON.parse(localStorage.getItem(positionKey));if(saved?.length===2 && saved.every(Number.isFinite))placement=saved;}catch{}
  function moveBar(left,top) {
    const maxX=Math.max(0,innerWidth-bar.offsetWidth),maxY=Math.max(0,innerHeight-bar.offsetHeight);
    left=clamp(left,0,maxX);top=clamp(top,0,maxY);
    Object.assign(bar.style,{left:left+'px',top:top+'px',bottom:'auto',transform:'none'});
    placement=[left/Math.max(1,maxX),top/Math.max(1,maxY)];
  }
  function restore(){if(placement && bar.offsetWidth) moveBar(placement[0]*(innerWidth-bar.offsetWidth),placement[1]*(innerHeight-bar.offsetHeight));}
  window.addEventListener('resize',restore);document.addEventListener('shellstatechange',restore);
  mouse.addEventListener('click',()=>active?hide():show());
  lock.addEventListener('click',()=>{
    unlocked=!unlocked;lock.setAttribute('aria-pressed',String(unlocked));
    lock.textContent=unlocked?'Lock bar':'Move bar';
    hint.textContent=unlocked?'drag to place':'drag for mouse';
  });
  keys.addEventListener('pointerdown',e=>{
    if(e.button!==0 || drag)return;
    const rect=bar.getBoundingClientRect();keys.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,cursorX:x,cursorY:y,left:rect.left,top:rect.top,moved:false};
    skipClick=false;
  });
  keys.addEventListener('pointermove',e=>{
    if(drag?.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(Math.hypot(dx,dy)>4)drag.moved=true;
    if(!drag.moved)return;
    if(unlocked)moveBar(drag.left+dx,drag.top+dy);
    else{if(!active)show();place(drag.cursorX+dx*1.5,drag.cursorY+dy*1.5);}
  });
  keys.addEventListener('pointerup',e=>{
    if(drag?.id!==e.pointerId)return;
    skipClick=drag.moved;drag=null;
    if(skipClick && unlocked)try{localStorage.setItem(positionKey,JSON.stringify(placement));}catch{}
  });
  for(const type of ['pointercancel','lostpointercapture'])keys.addEventListener(type,()=>{drag=null;});
  keys.addEventListener('click',e=>{
    if(skipClick && e.detail!==0){skipClick=false;return;}
    toggleKeyboard();
  });
  new MutationObserver(syncKeyboard).observe(document.body,{attributes:true,attributeFilter:['class']});
})();
