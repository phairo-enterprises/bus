(() => {
// The full keyboard is optional. Text editing and game key holds use different
// browser paths, just as they do with a physical keyboard.
function createFullKeyboard(host, {getField, getGameTarget, onClose, onSubmit, keyGrid} = {}) {
  const doc = host.ownerDocument;
  const win = doc.defaultView;
  const listeners = new AbortController();
  const signal = listeners.signal;
  const layout = win.MAXKeyboardLayout;
  const standalone=!keyGrid&&layout.surface(doc);
  const panel=keyGrid||standalone.panel;
  let standaloneControls;
  if (!keyGrid) {
    panel.className = 'command-board cb-expanded';
    panel.dataset.view = 'field';
    panel.setAttribute('aria-label','Keyboard');
    panel.hidden = true;
    const {grid,caps}=standalone;
    let compact=true;
    if(!layout.phone(win)){
      try{compact=JSON.parse(win.localStorage.getItem('max.command-board.v1'))?.extended!==true;}catch{}
    }
    let expanded=false;
    const display=layout.controls(grid,null,()=>{releaseAll();expanded=!expanded;paint(!!field);});
    function paint(editing){
      const small=compact&&!expanded;
      layout.compactGrid(grid,caps,small);
      for(const [code,{cap}] of caps){
        cap.hidden=cap.disabled=code==='Escape'||small&&!layout.essentials.has(code);
        if(cap.hidden){delete cap.dataset.qkey;continue;}
        if(code==='Backspace'){
          cap.dataset.dismiss='';cap.setAttribute('aria-label','Backspace · Back');
        }else cap.dataset.qkey=layout.fieldKey(code)||(/^Meta(Left|Right)$/.test(code)?'Meta':code);
      }
      display(editing,editing,null,editing,small,compact);
    }
    standaloneControls=editing=>{expanded=false;paint(editing);};
    paint(false);
    host.append(panel);
  }
  const shifts = new Map(Object.values(layout.punctuation));
  for (const [i,digit] of Array.from('1234567890').entries()) shifts.set(digit,'!@#$%^&*()'[i]);
  const textSelector = 'textarea,input:not([type]),input[type=text],input[type=search],input[type=tel],input[type=url],input[type=email],input[type=password]';
  const held = new Map();
  const toggles = new Set();
  const segmenter = typeof win.Intl?.Segmenter === 'function' ? new win.Intl.Segmenter(undefined,{granularity:'grapheme'}) : null;
  let field = null, previousMode = null;

  function editable(el) {
    return el?.matches?.(textSelector) && !el.readOnly && !el.disabled && !!el.getClientRects().length;
  }
  function restoreField() {
    if (field) {
      if (previousMode === null) field.removeAttribute('inputmode');
      else field.setAttribute('inputmode',previousMode);
    }
    field = null;
  }
  function setField(el) {
    if (field && field === el) return;
    for (const [token,h] of held) if (h.timer) release(token,false);
    restoreField();
    if (editable(el)) {
      field = el;
      previousMode = field.getAttribute('inputmode');
      field.setAttribute('inputmode','none');
      win.navigator.virtualKeyboard?.hide?.();
    }
    standaloneControls?.(!!field);
  }
  // A background WebView can change activeElement without delivering
  // focusin. Never carry a pending edit or repeat into a different field.
  function followFocus() {
    const current=doc.activeElement;
    if (field && current!==field && editable(current)) setField(current);
  }
  function placeStandalone() {
    if (panel.hidden) return;
    const width=host.clientWidth || win.innerWidth, height=host.clientHeight || win.innerHeight;
    const box=layout.defaultBox(width,height);
    const dock=win.MAXBumper?.dock(box.width,box.height);
    const hostRect=dock && host.getBoundingClientRect();
    Object.assign(panel.style,{width:box.width+'px',height:box.height+'px',bottom:'auto',transform:'none',
      left:(dock?dock.left-hostRect.left:box.left)+'px',top:(dock?dock.top-hostRect.top:box.top)+'px'});
  }
  function active(id) {
    return toggles.has(id) || [...held.values()].some(h=>h.id===id);
  }
  function keyOf(id) {
    if (/^[a-z]$/.test(id)) return active('Shift') !== toggles.has('CapsLock') ? id.toUpperCase() : id;
    if (active('Shift') && shifts.has(id)) return shifts.get(id);
    return id === 'Space' ? ' ' : id;
  }
  function updateKeys() {
    for (const key of panel.querySelectorAll('[data-qkey]')) {
      const id = key.dataset.qkey;
      if (['Shift','Alt','Control','CapsLock'].includes(id)) key.setAttribute('aria-pressed',String(active(id)));
      key.toggleAttribute('data-down',[...held.values()].some(h=>h.id===id));
    }
  }
  function boundary(value, pos, forward) {
    const segment = segmenter?.segment(value).containing(forward?pos:pos-1);
    if (segment) return forward ? segment.index+segment.segment.length : segment.index;
    const chars = Array.from(forward?value.slice(pos):value.slice(0,pos));
    return forward ? pos+(chars[0]?.length||0) : pos-(chars.at(-1)?.length||0);
  }
  function vertical(value,caret,up) {
    // Match horizontal navigation's grapheme boundaries, including its code point fallback.
    const lineStart=pos=>pos>0?value.lastIndexOf('\n',pos-1)+1:0;
    const start=lineStart(caret),end=value.indexOf('\n',caret);
    if (up && !start) return 0;
    if (!up && end<0) return value.length;
    let next=up?lineStart(start-1):end+1;
    const prefix=value.slice(start,caret),tail=value.slice(next);
    let column=Array.from(segmenter?.segment(prefix)??prefix).length;
    for (const part of segmenter?.segment(tail)??tail) {
      const text=part.segment??part;
      if (!column || text==='\n') break;
      next+=text.length;
      column--;
    }
    return next;
  }
  function edit(kind, value) {
    const el=field,original=el.value;
    let start=el.selectionStart ?? el.value.length, end=el.selectionEnd ?? start;
    if (kind==='deleteContentBackward' && start===end) start=boundary(el.value,start,false);
    if (kind==='deleteContentForward' && start===end) end=boundary(el.value,end,true);
    if (!value && start===end) return;
    if (value && el.maxLength>=0 && value.length>el.maxLength-(original.length-end+start)) return;
    const data = kind.startsWith('delete') ? null : value;
    const accepted=el.dispatchEvent(new win.InputEvent('beforeinput',{inputType:kind,data,bubbles:true,cancelable:true}));
    // A beforeinput listener can synchronously replace the field or its contents.
    followFocus();
    if (!accepted || el!==field || el.value!==original || !editable(el)) return;
    if (el.selectionStart!=null) el.setRangeText(value,start,end,'end');
    else el.value = el.value.slice(0,start)+value+el.value.slice(end);
    el.dispatchEvent(new win.InputEvent('input',{inputType:kind,data,bubbles:true}));
  }
  function textKey(id) {
    const el=field;
    if (id==='Erase'||id==='Delete') {edit(id==='Erase'?'deleteContentBackward':'deleteContentForward','');return;}
    if (id==='Tab') {
      const fields=[...doc.querySelectorAll(textSelector)].filter(editable);
      const next=fields[(fields.indexOf(el)+(active('Shift')?-1:1)+fields.length)%fields.length];
      if (next) {setField(next);next.focus({preventScroll:true});}
      return;
    }
    if (id==='Enter') {
      if(onSubmit){onSubmit(el);return;}
      if (el.tagName==='TEXTAREA') {edit('insertLineBreak','\n');return;}
      const form=el.form;
      if (form && !form.reportValidity()) return;
      dismiss();
      form?.requestSubmit();
      return;
    }
    if (active('Control') && id==='a') {el.select();return;}
    if (active('Control')||active('Alt')) return;
    if (['Home','End','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(id)) {
      if (el.selectionStart==null) return;
      const start=el.selectionStart,end=el.selectionEnd;
      const backwards=el.selectionDirection==='backward';
      const caret=backwards?start:end, anchor=backwards?end:start;
      let next=caret;
      if (id==='Home') next=0;
      if (id==='End') next=el.value.length;
      if (id==='ArrowLeft') next=!active('Shift') && start!==end?start:boundary(el.value,caret,false);
      if (id==='ArrowRight') next=!active('Shift') && start!==end?end:boundary(el.value,caret,true);
      if (id==='ArrowUp'||id==='ArrowDown') next=vertical(el.value,caret,id==='ArrowUp');
      if (active('Shift')) el.setSelectionRange(Math.min(anchor,next),Math.max(anchor,next),next<anchor?'backward':'forward');
      else el.setSelectionRange(next,next);
      return;
    }
    const key=keyOf(id);
    if (Array.from(key).length===1) edit('insertText',key);
  }
  function gameEvent(type, h) {
    h.target?.dispatchEvent(new win.KeyboardEvent(type,{key:h.key,code:h.code,bubbles:true,cancelable:true,
      shiftKey:active('Shift'),ctrlKey:active('Control'),altKey:active('Alt')}));
  }
  function press(id,code,token) {
    if (held.has(token) || panel.hidden) return;
    followFocus();
    if (id==='CapsLock') {if(toggles.has(id))toggles.delete(id);else toggles.add(id);updateKeys();return;}
    if (keyGrid && !editable(field)) {dismiss();return;}
    if (field && !editable(field)) setField(null);
    const mod=['Shift','Control','Alt'].includes(id);
    const target=field?null:(getGameTarget?.()||doc.querySelector('canvas')||doc.body);
    const h={id,code,key:keyOf(id),target,mod,used:false,timer:0};
    if (!mod) for (const prior of held.values()) if(prior.mod) prior.used=true;
    held.set(token,h);
    if (target) {
      target.focus?.({preventScroll:true});
      if (![...held.values()].some(prior=>prior!==h && prior.target===target && prior.code===code)) gameEvent('keydown',h);
    } else if (!mod) {
      const owner=field;
      textKey(id);
      if (field===owner && held.get(token)===h && ['Erase','Delete','ArrowLeft','ArrowRight'].includes(id)) {
        const repeat=()=>{
          if (held.get(token)!==h) return;
          followFocus();
          if (field!==owner || !editable(owner)) {release(token,false);return;}
          textKey(id);
          if (held.get(token)===h) h.timer=win.setTimeout(repeat,65);
        };
        h.timer=win.setTimeout(repeat,440);
      }
    }
    if (!mod) for(const toggle of ['Shift','Control','Alt'])toggles.delete(toggle);
    updateKeys();
  }
  function release(token, completed) {
    const h=held.get(token);
    if (!h) return;
    held.delete(token);
    win.clearTimeout(h.timer);
    if (h.target && ![...held.values()].some(other=>other.code===h.code && other.target===h.target)) gameEvent('keyup',h);
    if (h.mod && completed && !h.used) {
      if(toggles.has(h.id)) toggles.delete(h.id); else toggles.add(h.id);
    }
    updateKeys();
  }
  function releaseAll() {
    for (const token of [...held.keys()]) release(token,false);
    toggles.clear();
    updateKeys();
  }
  function hide() {
    if (panel.hidden) return;
    releaseAll();
    if(!keyGrid)panel.hidden=true;
    restoreField();
  }
  function dismiss() {const target=field;hide();onClose?.(target);}
  panel.addEventListener('pointerdown',event=>{
    const key=event.target.closest('[data-qkey]');
    if (!key || event.button!==0) return;
    event.preventDefault();
    // A synchronous submit can turn this same cap into a command before the event bubbles.
    if (keyGrid) event.stopPropagation?.();
    key.setPointerCapture(event.pointerId);
    press(key.dataset.qkey,key.dataset.code,event.pointerId);
  },{signal});
  for (const type of ['pointerup','pointercancel','lostpointercapture']) panel.addEventListener(type,e=>release(e.pointerId,type==='pointerup'),{signal});
  panel.addEventListener('click',event=>{
    if (event.target.closest('[data-dismiss]')) {dismiss();return;}
    const key=event.target.closest('[data-qkey]');
    if (key && event.detail===0 && !event.pointerType) {
      if (keyGrid) event.stopPropagation?.();
      press(key.dataset.qkey,key.dataset.code,'keyboard');release('keyboard',true);
    }
  },{signal});
  panel.addEventListener('keydown',e=>{if(e.isTrusted)e.stopPropagation();},{signal});
  panel.addEventListener('keyup',e=>{if(e.isTrusted)e.stopPropagation();},{signal});
  doc.addEventListener('focusin',e=>{
    if (panel.hidden)return;
    if(editable(e.target))setField(e.target);
    else if(e.target===getGameTarget?.())setField(null);
  },{signal});
  if (!keyGrid) {
    win.addEventListener('keydown',e=>{
      if(panel.hidden||e.isComposing||e.ctrlKey||e.altKey||e.metaKey||(e.code!=='Backspace'&&e.key!=='Backspace'))return;
      e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)dismiss();
    },{signal,capture:true});
    win.addEventListener('resize',placeStandalone,{signal});
    win.addEventListener('max:bumper-layout',placeStandalone,{signal});
  }
  win.addEventListener('blur',releaseAll,{signal});
  doc.addEventListener('visibilitychange',()=>{if(doc.hidden)releaseAll();},{signal});
  return {
    open(target) {
      const desired=target===undefined?(getField?.()||doc.activeElement):target;
      if(!keyGrid && panel.hidden){panel.hidden=false;placeStandalone();}
      setField(editable(desired)?desired:null);
      (field||getGameTarget?.())?.focus({preventScroll:true});
    },
    close:hide,
    refreshKeys:updateKeys,releaseInputs:releaseAll,
    destroy(){
      hide();listeners.abort();
      if(!keyGrid)panel.remove();
    },
    get field(){return field;},
    get visible(){return !panel.hidden;}
  };
}

window.MAXTouchDeck={keyboard:createFullKeyboard};
})();
