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
      transform:translate(-50%,-50%);pointer-events:none;border:0;padding:0;background:transparent;box-shadow:none}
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
    .single-shell #max-mouse .mouse-case{bottom:auto;top:max(90px,calc(env(safe-area-inset-top) + 64px))}
    .single-shell #max-mouse .mouse-pad{width:clamp(116px,28vw,180px);height:clamp(60px,11dvh,92px)}
    @media(max-height:470px){
      .single-shell #max-mouse .mouse-case{top:max(8px,env(safe-area-inset-top))}
      .single-shell:not(.playing) #max-mouse .mouse-case{left:max(8px,env(safe-area-inset-left));right:auto}
    }
    #max-mouse button:focus-visible{outline:2px solid #fff;outline-offset:-3px;border-radius:6px}
  `;
  const overlay = create('div', '', document.body);
  overlay.id = 'max-mouse';
  overlay.hidden = true;
  const popover = typeof overlay.showPopover === 'function';
  if (popover) overlay.setAttribute('popover', 'manual');
  const cursor = create('div', '', overlay);
  cursor.className = 'mouse-point';
  cursor.setAttribute('aria-hidden', 'true');
  const controls = create('div', '', overlay);
  controls.className = 'mouse-case';
  const pad = create('button', 'Trackpad', controls);
  pad.className = 'mouse-pad';
  pad.setAttribute('aria-label','Trackpad surface');
  create('span', 'Slide to point · tap to click', pad);
  create('span', 'Hold to drag', pad);
  const close = create('button', 'Hide', controls);
  close.className = 'mouse-close';
  close.setAttribute('aria-label', 'Hide trackpad');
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
  }
  function hide() {
    cancelPads();
    directId=null;
    active=false;
    if(popover && overlay.matches(':popover-open')) overlay.hidePopover();
    overlay.hidden=true;
  }
  // The crosshair is paint only. Direct presses use the real target and the
  // browser's native capture, focus, form control and activation semantics.
  let directId=null;
  document.addEventListener('pointerdown',event=>{
    if (!active || document.pointerLockElement || event.button!==0 || directId!==null || !event.isTrusted ||
        event.target.closest?.('.cave-bumper,.mouse-case') || Math.hypot(event.clientX-x,event.clientY-y)>22) return;
    directId=event.pointerId;
    place(event.clientX,event.clientY);
  },true);
  document.addEventListener('pointermove',event=>{
    if (event.isTrusted && directId===event.pointerId) place(event.clientX,event.clientY);
  },true);
  for (const type of ['pointerup','pointercancel','lostpointercapture']) document.addEventListener(type,event=>{
    if (!event.isTrusted || directId!==event.pointerId) return;
    if (type==='pointerup') place(event.clientX,event.clientY);
    directId=null;
  },true);

  const hitTarget=()=>document.elementsFromPoint(x,y).find(node=>!overlay.contains(node));
  const activator=node=>node?.closest('button,a[href],input,textarea,select,label,[role="button"],[tabindex]') || node;
  const padStops=new Set();
  const cancelPads=()=>{for (const cancel of padStops) cancel();};
  function bindPad(surface,{tap,unlocked=()=>false,moveUnlocked,savePosition,onStart}) {
    const listeners=new AbortController(),signal=listeners.signal;
    let contact=null,ignoreClick=false;
    function send(type,c=contact) {
      const {target,id,pointerType,shiftKey,ctrlKey,altKey,metaKey}=c;
      const down=type==='pointerdown' || type==='pointermove';
      return target.dispatchEvent(new PointerEvent(type,{
        view:window,bubbles:true,cancelable:true,composed:true,pointerId:id,pointerType,isPrimary:true,
        clientX:x,clientY:y,button:type==='pointermove'?-1:0,buttons:down?1:0,
        pressure:down ? 0.5 : 0,shiftKey,ctrlKey,altKey,metaKey
      }));
    }
    function startTarget() {
      const c=contact;
      if (!c || c.target || c.placing) return;
      if (!active) show();
      const target=hitTarget(),control=activator(target);
      if (!target || surface.contains(target) || control?.disabled || control?.closest('[inert],[data-loadout-off],[aria-disabled="true"]')) return;
      c.target=target;
      const focus=send('pointerdown');
      if (contact!==c) return;
      // Application handlers may request capture of this active pointer.
      // Its physical stream still belongs to the pad until release.
      try {surface.setPointerCapture(c.id);} catch {}
      if (focus) control?.focus?.({preventScroll:true});
    }
    function finish(cancelled) {
      const c=contact;
      if (!c) return;
      clearTimeout(c.timer);
      contact=null;
      if (c.target) {
        const target=c.target;
        const click=!cancelled && !c.draggedTarget && target.isConnected && !target.closest?.('[inert],[data-loadout-off]') && activator(hitTarget())===activator(target);
        // Clear ownership before a click opens another context or hides the pad.
        send(cancelled?'pointercancel':'pointerup',c);
        if (click) {
          const control=activator(target);
          if (control instanceof HTMLSelectElement && control.showPicker) {
            try {control.showPicker();return;} catch {}
          }
          target.dispatchEvent(new PointerEvent('click',{view:window,bubbles:true,cancelable:true,composed:true,
            pointerId:c.id,pointerType:c.pointerType,isPrimary:true,clientX:x,clientY:y,button:0,detail:1}));
        }
      } else {
        if (cancelled) return;
        if (c.moved && c.placing) savePosition?.();
        else if (!c.moved) tap(c.origin);
      }
    }
    const cancel=()=>finish(true);
    padStops.add(cancel);
    surface.addEventListener('pointerdown',event=>{
      if (event.button!==0 || contact) return;
      event.preventDefault();event.stopPropagation();
      ignoreClick=true;
      surface.setPointerCapture(event.pointerId);
      contact={id:event.pointerId,pointerType:event.pointerType,origin:event.target,x:event.clientX,y:event.clientY,
        lastX:event.clientX,lastY:event.clientY,placing:unlocked(),moved:false,draggedTarget:false,target:null,
        shiftKey:event.shiftKey,ctrlKey:event.ctrlKey,altKey:event.altKey,metaKey:event.metaKey};
      onStart?.();
      if (!contact.placing) contact.timer=setTimeout(startTarget,300);
    },{signal});
    function moveContact(event) {
      const c=contact;
      if(c?.id!==event.pointerId) return;
      event.preventDefault();event.stopPropagation();
      const dx=event.clientX-c.x,dy=event.clientY-c.y;
      if (!c.moved && Math.hypot(dx,dy)<3) return;
      if (event.clientX===c.lastX && event.clientY===c.lastY) return;
      c.moved=true;clearTimeout(c.timer);
      if (c.placing) moveUnlocked(dx,dy);
      else {
        if (!active) show();
        place(x+event.clientX-c.lastX,y+event.clientY-c.lastY);
        if (c.target) {
          c.draggedTarget=true;
          send('pointermove');
        }
      }
      c.lastX=event.clientX;c.lastY=event.clientY;
    }
    surface.addEventListener('pointermove',moveContact,{signal});
    function upContact(event) {
      if (contact?.id!==event.pointerId) return;
      event.preventDefault();event.stopPropagation();
      moveContact(event);
      if (!contact) return;
      if (surface===pad && !contact.moved && !contact.target) startTarget();
      finish(false);
    }
    surface.addEventListener('pointerup',upContact,{signal});
    for (const type of ['pointercancel','lostpointercapture']) surface.addEventListener(type,event=>{
      if(contact?.id===event.pointerId) finish(true);
    },{signal});
    // Fullscreen layout changes can retarget the next hardware event even
    // after capture was accepted. Finish the same gesture at its owner.
    for (const [type,handle] of [['pointermove',moveContact],['pointerup',upContact],['pointercancel',()=>finish(true)]]) {
      window.addEventListener(type,event=>{
        if (!event.isTrusted || event.pointerId!==contact?.id || surface.contains(event.target)) return;
        event.stopPropagation();
        handle(event);
      },{capture:true,signal});
    }
    surface.addEventListener('click',event=>{
      event.preventDefault();event.stopPropagation();
      if (event.detail===0 || !ignoreClick) tap(event.target);
      ignoreClick=false;
    },{signal});
    return ()=>{cancel();listeners.abort();padStops.delete(cancel);};
  }
  // Remote quick taps and long presses end at the displayed cursor.
  bindPad(pad,{tap:()=>activator(hitTarget())?.click?.()});
  window.addEventListener('blur',()=>{cancelPads();directId=null;});
  window.addEventListener('pagehide',()=>{cancelPads();directId=null;});
  function syncLookLock() {
    const locked=Boolean(document.pointerLockElement);
    overlay.style.visibility=locked?'hidden':'';
    if(locked){cancelPads();directId=null;}
  }
  document.addEventListener('pointerlockchange',syncLookLock);
  syncLookLock();
  document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelPads();directId=null;}});
  document.addEventListener('shellstatechange',()=>{cancelPads();directId=null;});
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
  // The archived handle has a 100 × 20 face and a centered 28-unit ring.
  // Project its prism and raised polygon onto a single small canvas.
  const wire=bar.querySelector('canvas');
  if(!wire)return;
  const width=112,height=44;
  const face=[[-50,-10],[50,-10],[50,10],[-50,10]];
  const rim=Array.from({length:32},(_,i)=>{
    const angle=2*Math.PI*i/32;
    return [14*Math.cos(angle),14*Math.sin(angle)];
  });
  function drawBumper(){
    const density=window.devicePixelRatio || 1;
    wire.width=Math.ceil(width*density);
    wire.height=Math.ceil(height*density);
    const ink=wire.getContext('2d');
    if(!ink)return;
    ink.setTransform(wire.width/width,0,0,wire.height/height,wire.width/2,wire.height/2);
    ink.strokeStyle='#00ffff';
    ink.fillStyle='#00ffff';
    // Oblique projection keeps the original face dimensions on screen.
    const project=([x,y],z)=>[x+0.6*z,y-0.5*z];
    function polygon(vertices,z,fill,stroke){
      ink.beginPath();
      ink.moveTo(...project(vertices[0],z));
      for(let i=1;i<vertices.length;i++)ink.lineTo(...project(vertices[i],z));
      ink.closePath();
      ink.globalAlpha=fill;ink.fill();
      ink.globalAlpha=stroke;ink.stroke();
    }
    polygon(face,-3,0,.35);
    ink.beginPath();
    for(const v of face){ink.moveTo(...project(v,-3));ink.lineTo(...project(v,0));}
    ink.stroke();
    polygon(face,0,.1,.70);
    polygon(rim,0,0,.35);
    polygon(rim,1.5,.4,1);
  }
  let fallbackKeyboard,loadingKeyboard;
  const keySwitch=bar.querySelector('[data-bumper-action=keys]')||bar;
  const syncKeyboard=()=>keySwitch.setAttribute('aria-expanded',String(document.body.classList.contains('qwerty-visible') ||
    document.body.classList.contains('game-keyboard-visible') || !!fallbackKeyboard?.visible));
  function getSoftwareKeyboard(){
    if(window.MAXTouchDeck?.keyboard)return Promise.resolve();
    if(!loadingKeyboard)loadingKeyboard=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='/plate/plate-touch.js?v=void-20261202-1';
      script.onload=()=>window.MAXTouchDeck?.keyboard?resolve():reject(new Error('Keyboard unavailable'));
      script.onerror=()=>{script.remove();loadingKeyboard=null;reject(new Error('Keyboard unavailable'));};
      document.head.append(script);
    });
    return loadingKeyboard;
  }
  async function toggleKeyboard(target){
    const action=target?.closest?.('[data-bumper-action]')?.dataset.bumperAction;
    if(window.MAXCommandBoard && action){
      document.dispatchEvent(new Event(action==='back'?'shellbumperback':'shellbumperkeys'));
      return;
    }
    if(document.body.classList.contains('single-shell') && document.body.classList.contains('playing')){
      if(!document.body.classList.contains('paused'))document.dispatchEvent(new Event('shellgamekeyboard'));
      return;
    }
    // A renderer failure still leaves the shared entrance keyboard operational.
    if(!document.dispatchEvent(new Event('shellkeyboardtoggle',{cancelable:true})))return;
    if(window.MAXCommandBoard)return;
    if(fallbackKeyboard?.visible){fallbackKeyboard.close();syncKeyboard();return;}
    // Older shells without the command board can still open their software keyboard.
    try{await getSoftwareKeyboard();}
    catch{const status=document.getElementById('entry-status');if(status)status.textContent='Keyboard could not load. Tap Keyboard to retry.';return;}
    if(document.body.classList.contains('paused') || document.body.classList.contains('playing') ||
        !(document.body.classList.contains('single-shell') || document.body.classList.contains('launched')))return;
    if(!fallbackKeyboard){
      const host=create('div','',document.body),entry=document.getElementById('immersion-prompt');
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
  let releaseBar,barOrigin,owner;
  function syncBumper(){
    const registry=window.MAXCommandBoard;
    const enabled=registry?.loadoutVisible('bumper')!==false;
    const nextOwner=bar.dataset.loadout;
    if(releaseBar && (!enabled||owner!==nextOwner)){
      releaseBar();releaseBar=null;
      window.removeEventListener('resize',drawBumper);
    }
    owner=nextOwner;
    if(!enabled||releaseBar)return;
    drawBumper();window.addEventListener('resize',drawBumper);
    releaseBar=bindPad(bar,{
      tap:toggleKeyboard,unlocked:()=>true,onStart:()=>{barOrigin=bar.getBoundingClientRect();},
      moveUnlocked:(dx,dy)=>{
        const x=clamp(barOrigin.left+dx,0,Math.max(0,innerWidth-barOrigin.width))+barOrigin.width/2;
        const y=clamp(barOrigin.top+dy,0,Math.max(0,innerHeight-barOrigin.height))+barOrigin.height/2;
        registry?.changeLoadout('bumper',{x:x/innerWidth,y:y/innerHeight},false);
      },
      savePosition:()=>registry?.changeLoadout('bumper',{})
    });
  }
  window.addEventListener('max:toggle-bumper-lock',()=>document.dispatchEvent(new Event('shellcontrollayout')));
  document.addEventListener('maxloadoutchange',syncBumper);
  syncBumper();syncKeyboard();
  new MutationObserver(syncKeyboard).observe(document.body,{attributes:true,attributeFilter:['class']});
})();
