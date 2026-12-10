(() => {
// The full keyboard is optional. Text editing and game key holds use different
// browser paths, just as they do with a physical keyboard.
function createFullKeyboard(host, {getField, getGameTarget, onClose, keyGrid} = {}) {
  const doc = host.ownerDocument;
  const win = doc.defaultView;
  const listeners = new AbortController();
  const signal = listeners.signal;
  const style = keyGrid ? null : doc.createElement('style');
  if(style)style.textContent = `
    .max-qwerty[hidden]{display:none!important}
    .max-qwerty{position:fixed;inset:auto 0 0;z-index:75;display:grid;gap:3px;pointer-events:auto;
      box-sizing:border-box;max-height:66vh;max-height:66dvh;overflow-y:auto;overscroll-behavior:contain;
      border-top:1px solid #70908e;background:#102226;color:#eff8f4;font:14px/1.2 system-ui,sans-serif;
      padding:5px max(4px,env(safe-area-inset-right)) max(5px,env(safe-area-inset-bottom)) max(4px,env(safe-area-inset-left))}
    .max-qwerty .qk-row{display:flex;gap:3px;max-width:850px;width:100%;margin:auto}
    .max-qwerty .qk-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
    .max-qwerty button{box-sizing:border-box;flex:1 1 0;min-width:0;padding:2px 0;color:inherit;
      border:1px solid #476363;background:#233b3f;border-radius:4px;font:inherit;line-height:1;cursor:pointer;
      min-height:clamp(29px,5.6vh,45px);touch-action:none;user-select:none;-webkit-tap-highlight-color:transparent}
    .max-qwerty button.qk-wide{flex-grow:1.65}.max-qwerty button.qk-space{flex-grow:4}
    .max-qwerty .qk-letters{display:grid;grid-template-columns:repeat(48,minmax(0,1fr));gap:0}
    .max-qwerty .qk-letters button{grid-column:span 4;margin-inline:1px}
    .max-qwerty .qk-letters[data-key-row="0"] button:first-child{grid-column:2 / span 4}
    .max-qwerty .qk-letters[data-key-row="1"] button:first-child{grid-column:4 / span 4}
    .max-qwerty .qk-letters button[data-qkey="Backspace"]{grid-column:span 7}
    .max-qwerty .qk-letters button[data-qkey="Enter"]{grid-column:span 8}
    .max-qwerty .qk-letters button[data-qkey="Shift"]{grid-column:span 6}
    .max-qwerty .qk-head button{flex:none;min-height:32px;padding:3px 10px}
    .max-qwerty button[aria-pressed=true],.max-qwerty button:active,.max-qwerty button[data-down]{background:#46675d;border-color:#9ef4d2}
    .max-qwerty button:focus-visible{outline:2px solid #b4f6e2;outline-offset:-2px}
    @media(max-height:430px){.max-qwerty{gap:2px;padding-top:2px}.max-qwerty button,.max-qwerty .qk-head button{min-height:28px}}
  `;
  const panel = keyGrid || doc.createElement('section');
  if(!keyGrid){
    panel.className = 'max-qwerty';
    panel.setAttribute('role','group');
    panel.setAttribute('aria-label','Full keyboard');
    panel.hidden = true;
    host.append(style, panel);
  }

  const shifts = new Map(Array.from("1234567890-=[]\\;',./`", (c,i) => [c, Array.from('!@#$%^&*()_+{}|:"<>?~')[i]]));
  const symbolCodes = {'-':'Minus','=':'Equal','[':'BracketLeft',']':'BracketRight','\\':'Backslash',
    ';':'Semicolon',"'":'Quote',',':'Comma','.':'Period','/':'Slash','`':'Backquote'};
  const labels = {Backspace:'⌫',Enter:'Enter',Shift:'Shift',CapsLock:'Caps',Control:'Ctrl',Alt:'Alt',
    ArrowLeft:'←',ArrowRight:'→',ArrowUp:'↑',ArrowDown:'↓',PageUp:'PgUp',PageDown:'PgDn',Delete:'Del',Space:'Space'};
  const alphaRows = [
    [...'1234567890','Backspace'], [...'qwertyuiop'], ['CapsLock',...'asdfghjkl','Enter'],
    ['Shift',...'zxcvbnm',',','.'], ['More','Tab','Control','Alt','Space','ArrowLeft','ArrowDown','ArrowUp','ArrowRight']
  ];
  const moreRows = [
    Array.from({length:12},(_,i)=>'F'+(i+1)), [..."`-=[]\\;',./",'Backspace'], ['Shift','Home','End','PageUp','PageDown','Delete','Enter'],
    ['More','Tab','Control','Alt','Space','ArrowLeft','ArrowDown','ArrowUp','ArrowRight']
  ];
  const textSelector = 'textarea,input:not([type]),input[type=text],input[type=search],input[type=tel],input[type=url],input[type=email],input[type=password]';
  const held = new Map();
  const toggles = new Set();
  const segmenter = typeof win.Intl?.Segmenter === 'function' ? new win.Intl.Segmenter(undefined,{granularity:'grapheme'}) : null;
  let field = null, previousMode = null, more = false, status;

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
    if (field === el) return;
    restoreField();
    if (editable(el)) {
      field = el;
      previousMode = field.getAttribute('inputmode');
      field.setAttribute('inputmode','none');
      win.navigator.virtualKeyboard?.hide?.();
    }
    if (status) status.textContent = field ? (field.labels?.[0]?.textContent.trim() || field.getAttribute('aria-label') || 'Text entry') : 'Full keyboard';
  }
  function codeOf(id) {
    if (/^[a-z]$/.test(id)) return 'Key'+id.toUpperCase();
    if (/^\d$/.test(id)) return 'Digit'+id;
    return symbolCodes[id] || ({Control:'ControlLeft',Shift:'ShiftLeft',Alt:'AltLeft'})[id] || id;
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
      if(!keyGrid)key.firstElementChild.textContent = id === 'More' ? (more?'ABC':'123 / #') : labels[id] || keyOf(id);
      if (['Shift','Alt','Control','CapsLock'].includes(id)) key.setAttribute('aria-pressed',String(active(id)));
      key.toggleAttribute('data-down',[...held.values()].some(h=>h.id===id));
    }
  }
  function build() {
    const header = doc.createElement('div');
    header.className = 'qk-row qk-head';
    status = doc.createElement('span');
    status.textContent = 'Full keyboard';
    const close = doc.createElement('button');
    close.type = 'button';
    close.dataset.dismiss = '';
    close.textContent = 'Close keyboard';
    header.append(status,close);
    panel.replaceChildren(header);
    for (const [index,ids] of (more ? moreRows : alphaRows).entries()) {
      const row = doc.createElement('div');
      row.className = 'qk-row';
      if(!more && index<4){row.classList.add('qk-letters');row.dataset.keyRow=String(index);}
      for (const id of ids) {
        const b = doc.createElement('button');
        b.type = 'button';
        b.dataset.qkey = id;
        if (labels[id] || id==='More') b.setAttribute('aria-label',id==='More'?(more?'Letters':'Symbols and function keys'):id);
        if (['Shift','CapsLock','Backspace','Enter','More'].includes(id)) b.className = 'qk-wide';
        if (id==='Space') b.className = 'qk-space';
        b.append(doc.createElement('span'));
        if(win.MAXKeyboardLayout?.keycapFace)b.append(win.MAXKeyboardLayout.keycapFace(doc));
        row.append(b);
      }
      panel.append(row);
    }
    if (field) status.textContent = field.labels?.[0]?.textContent.trim() || 'Text entry';
    updateKeys();
  }
  function boundary(value, pos, forward) {
    const segment = segmenter?.segment(value).containing(forward?pos:pos-1);
    if (segment) return forward ? segment.index+segment.segment.length : segment.index;
    const chars = Array.from(forward?value.slice(pos):value.slice(0,pos));
    return forward ? pos+(chars[0]?.length||0) : pos-(chars.at(-1)?.length||0);
  }
  function edit(kind, value) {
    const el=field;
    let start=el.selectionStart ?? el.value.length, end=el.selectionEnd ?? start;
    if (kind==='deleteContentBackward' && start===end) start=boundary(el.value,start,false);
    if (kind==='deleteContentForward' && start===end) end=boundary(el.value,end,true);
    if (el.maxLength>=0 && value.length>el.maxLength-(el.value.length-end+start)) return;
    const data = kind.startsWith('delete') ? null : value;
    if (!el.dispatchEvent(new win.InputEvent('beforeinput',{inputType:kind,data,bubbles:true,cancelable:true}))) return;
    if (el.selectionStart!=null) el.setRangeText(value,start,end,'end');
    else el.value = el.value.slice(0,start)+value+el.value.slice(end);
    el.dispatchEvent(new win.InputEvent('input',{inputType:kind,data,bubbles:true}));
  }
  function textKey(id) {
    const el=field;
    if (id==='Backspace'||id==='Delete') {edit(id==='Backspace'?'deleteContentBackward':'deleteContentForward','');return;}
    if (id==='Tab') {
      const fields=[...doc.querySelectorAll(textSelector)].filter(editable);
      const next=fields[(fields.indexOf(el)+(active('Shift')?-1:1)+fields.length)%fields.length];
      if (next) {setField(next);next.focus({preventScroll:true});}
      return;
    }
    if (id==='Enter') {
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
      if (id==='ArrowUp'||id==='ArrowDown') {
        const line=el.value.lastIndexOf('\n',caret-1)+1, column=caret-line;
        const endLine=el.value.indexOf('\n',caret);
        if (id==='ArrowUp') next=line?Math.min(line-1,el.value.lastIndexOf('\n',Math.max(0,line-2))+1+column):0;
        else if (endLine===-1) next=el.value.length;
        else { const nextEnd=el.value.indexOf('\n',endLine+1);next=Math.min(nextEnd<0?el.value.length:nextEnd,endLine+1+column); }
      }
      if (active('Shift')) el.setSelectionRange(Math.min(anchor,next),Math.max(anchor,next),next<anchor?'backward':'forward');
      else el.setSelectionRange(next,next);
      return;
    }
    const key=keyOf(id);
    if (Array.from(key).length===1) edit('insertText',key);
  }
  function gameEvent(type, h) {
    h.target?.dispatchEvent(new win.KeyboardEvent(type,{key:h.key,code:codeOf(h.id),bubbles:true,cancelable:true,
      shiftKey:active('Shift'),ctrlKey:active('Control'),altKey:active('Alt')}));
  }
  function press(id,token) {
    if (held.has(token) || panel.hidden) return;
    if(keyGrid&&!editable(field)){onClose?.();return;}
    if (id==='More') {releaseAll();more=!more;build();return;}
    if (id==='CapsLock') {if(toggles.has(id))toggles.delete(id);else toggles.add(id);updateKeys();return;}
    if (field && !editable(field)) setField(null);
    const mod=['Shift','Control','Alt'].includes(id);
    const target=field?null:(getGameTarget?.()||doc.querySelector('canvas')||doc.body);
    const h={id,key:keyOf(id),target,mod,used:false,timer:0};
    if (!mod) for (const prior of held.values()) if(prior.mod) prior.used=true;
    held.set(token,h);
    if (target) {
      target.focus?.({preventScroll:true});
      if (![...held.values()].some(prior=>prior!==h && prior.target===target && prior.id===id)) gameEvent('keydown',h);
    } else if (!mod) {
      textKey(id);
      if (field && ['Backspace','Delete','ArrowLeft','ArrowRight'].includes(id)) {
        const repeat=()=>{if(held.has(token)&&field){textKey(id);h.timer=win.setTimeout(repeat,65);}};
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
    if (h.target && ![...held.values()].some(other=>other.id===h.id && other.target===h.target)) gameEvent('keyup',h);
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
    panel.hidden=true;
    restoreField();
    more=false;
  }
  function dismiss() {hide();onClose?.();}
  // The command board owns the physical keycaps and pointer dispatch. Share
  // text editing and repeat timing without installing a second input owner.
  if(keyGrid){
    const ids=new Map(Object.entries(symbolCodes).map(([id,code])=>[code,id]));
    const idFor=code=>ids.get(code) || (/^Key[A-Z]$/.test(code)?code.slice(3).toLowerCase():
      /^Digit\d$/.test(code)?code.slice(5):code.replace(/^(Control|Shift|Alt)(Left|Right)$/,'$1'));
    for(const cap of panel.querySelectorAll('[data-code]'))cap.dataset.qkey=idFor(cap.dataset.code);
    return {open:target=>{setField(target);field?.focus({preventScroll:true});return Boolean(field);},
      press:(code,token)=>press(idFor(code),token),release,releaseAll,
      close(){releaseAll();restoreField();}};
  }
  panel.addEventListener('pointerdown',event=>{
    const key=event.target.closest('[data-qkey]');
    if (!key || event.button!==0) return;
    event.preventDefault();
    key.setPointerCapture(event.pointerId);
    press(key.dataset.qkey,event.pointerId);
  },{signal});
  for (const type of ['pointerup','pointercancel','lostpointercapture']) panel.addEventListener(type,e=>release(e.pointerId,type==='pointerup'),{signal});
  panel.addEventListener('click',event=>{
    if (event.target.closest('[data-dismiss]')) {dismiss();return;}
    const key=event.target.closest('[data-qkey]');
    if (key && event.detail===0 && !event.pointerType) {
      press(key.dataset.qkey,'keyboard');release('keyboard',true);
    }
  },{signal});
  panel.addEventListener('keydown',e=>{if(e.isTrusted)e.stopPropagation();},{signal});
  panel.addEventListener('keyup',e=>{if(e.isTrusted)e.stopPropagation();},{signal});
  doc.addEventListener('focusin',e=>{
    if (panel.hidden||panel.contains(e.target))return;
    if(editable(e.target))setField(e.target);
    else if(e.target===getGameTarget?.())setField(null);
  },{signal});
  win.addEventListener('blur',releaseAll,{signal});
  doc.addEventListener('visibilitychange',()=>{if(doc.hidden)releaseAll();},{signal});
  return {
    open(target) {
      const desired=target===undefined?(getField?.()||doc.activeElement):target;
      if(panel.hidden){panel.hidden=false;build();}
      setField(editable(desired)?desired:null);
      (field||getGameTarget?.())?.focus({preventScroll:true});
    },
    close:hide,
    destroy(){hide();listeners.abort();panel.remove();style.remove();},
    get visible(){return !panel.hidden;}
  };
}

const cardinalKeys = ['up','down','left','right'];
const diagonalKeys = {
  upLeft:['up','left','↖'], upRight:['up','right','↗'],
  downLeft:['down','left','↙'], downRight:['down','right','↘']
};
const movementModes = [['buttons','Direction keys'],['stick','Stick'],['both','Both']];

function createTouchDeck({root, canvas, readContext, actions, presets, prepare, getField,
  defaultShown, onKeyboardChange, isActive=()=>true, sharedPointer=false,
  onStick, onMovementChange, movementOnly=false, allowKeyboard=true}) {
  const doc = root.ownerDocument;
  const coarse = matchMedia('(any-pointer: coarse)');
  const storageKey = movementOnly ? 'max.plate-movement-controls.v1' : 'max.touch-controls.v2';
  const loadMemory = () => {
    try {
      const value = JSON.parse(localStorage.getItem(storageKey));
      return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    } catch { return {}; }
  };
  const memory=loadMemory();
  function persist(layoutKey,slot) {
    try {
      const latest=loadMemory();
      latest.shown=memory.shown;
      latest.movementMode=memory.movementMode;
      if(layoutKey) {
        if(!latest.layouts || typeof latest.layouts!=='object' || Array.isArray(latest.layouts)) latest.layouts={};
        latest.layouts[layoutKey]={...latest.layouts[layoutKey],slot,[slot]:memory.layouts[layoutKey][slot]};
      }
      localStorage.setItem(storageKey, JSON.stringify(latest));
      Object.assign(memory,latest);
      return true;
    }
    catch { return false; }
  }
  const el = (tag, text, cls) => {
    const node=doc.createElement(tag);
    if (text) node.textContent=text;
    if (cls) node.className=cls;
    return node;
  };
  const button = (name, fn) => {
    const node=el('button',name);
    node.type='button';
    node.addEventListener('click',fn);
    return node;
  };
  const stage=el('div','','max-key-layer');
  stage.setAttribute('role','group');
  stage.setAttribute('aria-label','Game keys');
  const menu=el('dialog','','max-key-menu');
  const menuTitle=movementOnly?'Touch movement':'Touch controls';
  menu.setAttribute('aria-label',menuTitle);
  const editor=el('section','','max-key-editor');
  editor.setAttribute('aria-label','Edit touch layout');
  editor.hidden=true;
  root.append(stage,menu,editor);
  let fullKeyboard;
  const getQwerty = () => fullKeyboard ||= createFullKeyboard(root, {
    getField, getGameTarget:()=>canvas, onClose:()=>{onKeyboardChange?.(false);refresh(true);}
  });
  const stash=new Map(), active=new Map(), members=new Map();
  let mode='', keyList=[], contextId='', editing=false, selected='', draft=null, drag=null;
  let shown=typeof memory.shown==='boolean'?memory.shown:(defaultShown ?? coarse.matches);
  let hasExplicitShown=typeof memory.shown==='boolean';
  let lastField=null, lastTrigger=null;
  let stickPointer=null;
  const currentMovementMode=()=>movementModes.some(([id])=>id===memory.movementMode) ? memory.movementMode : 'both';
  const labels={up:'forward',down:'back',left:'left',right:'right'};
  if (onStick) {
    actions={...actions};
    for (const [id,[vertical,horizontal,short]] of Object.entries(diagonalKeys)) {
      actions[id]={label:`Move ${labels[vertical]} and ${labels[horizontal]}`,short,
        down:()=>{actions[vertical].down(id);actions[horizontal].down(id);},
        up:()=>{actions[vertical].up(id);actions[horizontal].up(id);}};
    }
    actions.stick={label:'Move with touch stick',stick:true};
    actions.moveMode={label:'Change touch movement controls',short:'Mode',down:()=>openMenu()};
  }
  const supportsMovement=keys=>Boolean(onStick && cardinalKeys.every(id=>keys.includes(id)));
  function adaptKeys(keys, editingLayout=false) {
    if (!supportsMovement(keys)) return keys;
    const mode=currentMovementMode();
    return [...keys.filter(id=>mode!=='stick' || editingLayout || !cardinalKeys.includes(id)),
      ...(mode!=='stick' || editingLayout ? Object.keys(diagonalKeys) : []),
      ...(mode!=='buttons' || editingLayout ? ['stick'] : []),'moveMode'];
  }
  let orientation=innerWidth<innerHeight?'portrait':'landscape';
  const appKey=canvas.id==='scene'?'plate':'world';
  const shape=()=>appKey+'/'+(editing?contextId:readContext().id)+'/'+orientation;
  const savedLayouts=()=> {
    if (!memory.layouts || typeof memory.layouts!=='object' || Array.isArray(memory.layouts)) memory.layouts={};
    return memory.layouts;
  };
  const record=()=>savedLayouts()[shape()] || {};
  function currentConfig() {
    const data=record();
    return editing?draft:(data[data.slot || '1']||{});
  }
  function resolved(id) {
    const config=currentConfig()||{};
    const mode=supportsMovement(readContext().keys)?currentMovementMode():undefined;
    const all=presets(config.preset || 'split', innerWidth,innerHeight,mode);
    const [x,y]=all[id]||[innerWidth*.5,innerHeight*.6];
    const individual=config.keys?.[id]||{};
    const stick=id==='stick';
    const size=Math.max(stick?72:38,Math.min(stick?144:96,Number(individual.size)||(stick?96:all[id]?.[2]||48)));
    const alpha=Number.isFinite(individual.alpha)?Math.max(0,Math.min(1,individual.alpha)):.86;
    const clamp=(n,total)=>Math.max(size/2+3,Math.min(total-size/2-3,n));
    return {x:clamp(Number.isFinite(individual.x)?individual.x*innerWidth:x,innerWidth),
      y:clamp(Number.isFinite(individual.y)?individual.y*innerHeight:y,innerHeight),size,alpha};
  }
  function place(id,node) {
    const {x,y,size,alpha}=resolved(id);
    node.style.left=x+'px'; node.style.top=y+'px';
    node.style.width=size+'px'; node.style.height=size+'px';
    node.style.opacity=editing?Math.max(.45,alpha):alpha;
    node.classList.toggle('max-key-selected',editing && selected===id);
  }
  function fieldNow() {
    const f=doc.activeElement;
    return f && (f.matches('textarea,input:not([type]),input[type=text],input[type=search],input[type=email],input[type=url],input[type=tel],input[type=password]')||f.isContentEditable)?f:null;
  }
  doc.addEventListener('focusin',()=>{const f=fieldNow();if(f)lastField=f;});
  const relevantField=()=> {
    const f=fieldNow() || getField?.() || lastField;
    return f?.isConnected && f.getClientRects().length && !f.disabled && !f.readOnly?f:null;
  };
  function release(pointer) {
    const held=active.get(pointer);
    if (!held) return;
    active.delete(pointer);
    if (![...active.values()].includes(held)) {
      members.get(held)?.classList.remove('max-key-held');
      actions[held].up?.(held);
    }
  }
  function releaseStick() {
    if (stickPointer===null) return;
    stickPointer=null;
    const node=members.get('stick');
    node?.classList.remove('max-key-held');
    node?.style.setProperty('--stick-x','0px');
    node?.style.setProperty('--stick-y','0px');
    onStick(0,0);
  }
  function clear() {for(const pointer of [...active.keys()])release(pointer);releaseStick();drag=null;}
  function capture(node,id) {try {node.setPointerCapture(id);} catch {}}
  function updatePoint(e) {
    const {id,dx,dy}=drag;
    const item=(draft.keys ||= {})[id] ||= {};
    const b=stage.getBoundingClientRect();
    item.x=Math.max(0,Math.min(1,(e.clientX-b.left-dx)/b.width));
    item.y=Math.max(0,Math.min(1,(e.clientY-b.top-dy)/b.height));
    place(id,members.get(id));
  }
  function useKey(id,token) {
    if (active.has(token)) return;
    const already=[...active.values()].includes(id);
    active.set(token,id);
    if(!already) {
      members.get(id)?.classList.add('max-key-held');
      canvas.focus({preventScroll:true});
      actions[id].down(id);
    }
  }
  function moveStick(node,event) {
    const bounds=node.getBoundingClientRect();
    const radius=bounds.width*.34;
    const x=(event.clientX-bounds.left-bounds.width/2)/radius;
    const y=(event.clientY-bounds.top-bounds.height/2)/radius;
    const length=Math.hypot(x,y), limit=Math.max(1,length);
    node.style.setProperty('--stick-x',x/limit*radius+'px');
    node.style.setProperty('--stick-y',y/limit*radius+'px');
    const strength=Math.max(0,Math.min(1,(length-.14)/.86));
    onStick(length?x/length*strength:0,length?y/length*strength:0);
  }
  function connect(id) {
    const action=actions[id];
    const node=action.node || action.nodeCreated || el('button');
    if(!stash.has(id)) {
      if(action.node) {
        const marker=doc.createComment('game key '+id);
        node.before(marker); stash.set(id,{marker,label:node.getAttribute('aria-label'),text:node.textContent});
      } else stash.set(id,{});
      node.type='button';
      // Capture before native per-button handlers. Hardware input remains on the game's own handlers.
      const events=['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture','click'];
      for(const type of events)node.addEventListener(type,event=>{
        if(!stage.contains(node))return;
        event.stopImmediatePropagation();
        if(event.cancelable)event.preventDefault();
        if(type==='click'){
          if(!event.detail && !event.pointerType && !editing && !action.stick){useKey(id,'activate');release('activate');}
          else if(editing)selectKey(id);
          return;
        }
        if(type==='pointerdown'){
          if(event.button!==0)return;
          capture(node,event.pointerId);
          if(editing) {
            selectKey(id);
            const r=node.getBoundingClientRect();
            drag={id,pointer:event.pointerId,dx:event.clientX-r.left-r.width/2,dy:event.clientY-r.top-r.height/2};
          } else if (action.stick) {
            if (stickPointer!==null) return;
            stickPointer=event.pointerId;
            canvas.focus({preventScroll:true});
            node.classList.add('max-key-held');
            moveStick(node,event);
          } else useKey(id,event.pointerId);
        } else if(type==='pointermove' && editing && drag?.pointer===event.pointerId) updatePoint(event);
        else if (type==='pointermove' && action.stick && stickPointer===event.pointerId) moveStick(node,event);
        else if(type!=='pointermove') {
          if(drag?.pointer===event.pointerId)drag=null;
          if(action.stick && stickPointer===event.pointerId)releaseStick();
          release(event.pointerId);
        }
      },true);
    }
    if(!action.node)action.nodeCreated=node;
    node.hidden=false;
    node.classList.add('max-game-key');
    node.classList.toggle('max-game-stick',Boolean(action.stick));
    node.setAttribute('aria-label',action.label);
    node.textContent=action.stick?'':action.short || action.label;
    if(!action.stick && doc.defaultView.MAXKeyboardLayout?.keycapFace)node.append(doc.defaultView.MAXKeyboardLayout.keycapFace(doc));
    stage.append(node); members.set(id,node); place(id,node);
  }
  function removeKeys() {
    clear();
    for(const [id,node] of members){
      const saved=stash.get(id);
      node.classList.remove('max-game-key','max-key-held','max-key-selected');
      for(const k of ['left','top','width','height','opacity'])node.style.removeProperty(k);
      if(saved.marker){
        saved.marker.after(node);
        if(saved.label)node.setAttribute('aria-label',saved.label);else node.removeAttribute('aria-label');
        node.textContent=saved.text;
      } else node.remove();
    }
    members.clear();
  }
  function refresh(force=false) {
    if(editing && !force)return;
    const context=readContext();
    const visible=editing || (shown && !context.blocked && !menu.open && !fullKeyboard?.visible);
    const list=editing?keyList:adaptKeys(context.keys);
    const signature=[visible,context.id,list.join(','),editing,orientation,currentMovementMode()].join('|');
    if(signature===mode && !force)return;
    mode=signature;
    if(!editing){contextId=context.id;keyList=list;}
    removeKeys();
    if (!movementOnly) root.classList.toggle('max-touch-managed',coarse.matches || shown || hasExplicitShown || editing);
    if(visible)for(const id of list)connect(id);
    stage.classList.toggle('max-key-editing',editing);
    stage.hidden=!visible||!list.length;
  }
  const closeMenu=()=>{if(menu.open)menu.close();};
  function closeFull() {
    if (!fullKeyboard?.visible) return;
    fullKeyboard.close();
    onKeyboardChange?.(false);
    refresh(true);
  }
  function openFull() {
    if (!isActive()) return;
    const target=relevantField();
    closeMenu(); prepare?.();
    clear();
    getQwerty().open(target || undefined);onKeyboardChange?.(true);refresh(true);
  }
  function openMenu(trigger) {
    if (!isActive()) return;
    lastField=relevantField();
    lastTrigger=trigger?.nodeType===1?trigger:doc.activeElement;
    prepare?.();closeFull();clear();
    const title=el('h2',menuTitle);
    const close=button('Close',()=>{closeMenu();lastTrigger?.focus({preventScroll:true});});
    const head=el('header');head.append(title,close);
    const show=button(shown?'Hide game keys':'Show game keys',()=>{
      shown=!shown;hasExplicitShown=true;memory.shown=shown;persist();closeMenu();refresh(true);
      onMovementChange?.();
    });
    const arrange=button('Resize and move keys',beginEdit);
    const full=button('Full keyboard',openFull);
    const pointer=button('Trackpad mouse',()=>{closeMenu();prepare?.();window.dispatchEvent(new Event('max:toggle-pointer'));});
    menu.replaceChildren(head);
    if(supportsMovement(readContext().keys)) {
      const styles=el('div','','max-key-movement-modes');
      styles.setAttribute('role','group');styles.setAttribute('aria-label','Movement control style');
      for(const [id,label] of movementModes) {
        const option=button(label,()=>{
          shown=true;hasExplicitShown=true;memory.shown=true;memory.movementMode=id;
          persist();closeMenu();refresh(true);onMovementChange?.();canvas.focus({preventScroll:true});
        });
        option.setAttribute('aria-pressed',String(id===currentMovementMode()));
        styles.append(option);
      }
      menu.append(styles);
    }
    menu.append(show,arrange);
    if (allowKeyboard) menu.append(full);
    if (!sharedPointer) menu.append(pointer);
    if(!menu.open)menu.showModal();
    refresh(true);
  }
  // Modal and editor keydown events still perform their native UI actions.
  // Keep them out of the game's window bindings. Keyup can release held motion.
  doc.addEventListener('keydown',event=>{
    if(event.code==='KeyM' && !event.repeat && menu.open) {event.preventDefault();closeMenu();}
    if(menu.open || editing) event.stopPropagation();
  });
  function selectKey(id) {
    selected=id;
    for(const [key,node] of members)place(key,node);
    editor.querySelector('[data-key-choice]').value=id;
    const resolvedKey=resolved(id);
    for(const [name,v] of [['size',resolvedKey.size],['alpha',Math.round(resolvedKey.alpha*100)]]){
      const inp=editor.querySelector('[data-tune='+name+']');
      if(name==='size'){inp.min=id==='stick'?72:38;inp.max=id==='stick'?144:96;}
      inp.value=v;inp.nextElementSibling.value=v+(name==='size'?' px':'%');
    }
  }
  function beginEdit() {
    closeMenu();prepare?.();clear();
    const context=readContext();
    contextId=context.id;keyList=adaptKeys(context.keys.length?context.keys:context.editKeys||[],true);
    if(!keyList.length){if(allowKeyboard)openFull();return;}
    editing=true;selected=keyList[0];const data=record();
    let slot=data.slot||'1';
    const copy=(value)=>JSON.parse(JSON.stringify(value||{}));
    draft=copy(data[slot]);
    const label=(text,node)=>{const wrap=el('label',text);node.setAttribute('aria-label',text);wrap.append(node);return wrap;};
    const select=(opts)=>{const n=el('select');for(const [v,t] of opts)n.add(new Option(t,v));return n;};
    const slotSelect=select([['1','1'],['2','2'],['3','3']]);slotSelect.value=slot;
    const preset=select([['split','Split'],['left','Left-handed'],['compact','Compact']]);
    preset.value=draft.preset||'split';
    const pick=select(keyList.map(id=>[id,actions[id].label]));pick.dataset.keyChoice='';
    pick.onchange=()=>selectKey(pick.value);
    const sliders=['size','alpha'].map(name=>{
      const range=el('input');range.type='range';range.dataset.tune=name;
      range.min=name==='size'?38:0;range.max=name==='size'?96:100;
      const output=el('output');
      range.oninput=()=>{
        const s=(draft.keys ||= {})[selected] ||= {};
        s[name]=Number(range.value)/(name==='alpha'?100:1);
        place(selected,members.get(selected));output.value=range.value+(name==='size'?' px':'%');
      };
      const l=label(name==='size'?'Size':'Visibility',range);l.append(output);return l;
    });
    const save=button('Save',()=>{
      savedLayouts()[shape()]={...record(),slot,[slot]:draft};
      memory.shown=true;shown=true;hasExplicitShown=true;
      if(!persist(shape(),slot)){message.textContent='Storage unavailable. This layout will last for this visit.';return;}
      finishEdit();onMovementChange?.();
    });
    const message=el('p','Drag a game key to move it.');
    const cancel=button('Done without saving',finishEdit);
    function finishEdit(){editing=false;editor.hidden=true;draft=null;refresh(true);canvas.focus({preventScroll:true});}
    slotSelect.onchange=()=>{slot=slotSelect.value;draft=copy(record()[slot]);preset.value=draft.preset||'split';arrange();};
    preset.onchange=()=>{draft={preset:preset.value};arrange();};
    function arrange(){for(const [key,node] of members)place(key,node);selectKey(selected);}
    const controls=el('div','','max-key-tools');
    controls.append(label('Layout',slotSelect),label('Preset',preset),label('Key',pick),...sliders);
    const center=button('Center selected key',()=>{
      const override=(draft.keys ||= {})[selected] ||= {};
      override.x=.5;override.y=.59;place(selected,members.get(selected));
    });
    const foot=el('div','','max-key-footer');foot.append(center,save,cancel);
    editor.replaceChildren(message,controls,foot);editor.hidden=false;
    refresh(true);selectKey(selected);
  }
  function sizeChanged(){
    const next=innerWidth<innerHeight?'portrait':'landscape';
    if(editing && next!==orientation){editing=false;editor.hidden=true;draft=null;}
    orientation=next;
    refresh(true);
  }
  addEventListener('resize',sizeChanged);
  addEventListener('blur',clear);
  doc.addEventListener('visibilitychange',()=>{if(doc.hidden)clear();});
  menu.addEventListener('close',()=>refresh(true));
  coarse.addEventListener('change',()=>{if(!hasExplicitShown)shown=defaultShown ?? coarse.matches;refresh(true);onMovementChange?.();});
  if (!movementOnly) {
    addEventListener('max:show-controls',()=>openMenu());
    addEventListener('max:show-keyboard',openFull);
  }
  menu.addEventListener('cancel',event=>event.preventDefault());
  function suspend() {
    closeMenu();
    editing=false;editor.hidden=true;draft=null;
    closeFull();clear();refresh(true);
  }
  return {openMenu,openFull,refresh,suspend,editKeys:beginEdit,toggleFull:()=>fullKeyboard?.visible?closeFull():openFull(),
    get movementShown(){return shown && supportsMovement(readContext().keys);},
    get blocking(){return menu.open || editing;}};
}

// Layout coordinates are viewport pixels until a player saves a normalized position.
function directionalKeyPositions(preset,w,h,mode) {
  const near=(x,y,size)=>[preset==='left'?w-x:x,y,size];
  const gap=preset==='compact'?42:48;
  const cx=gap+27, cy=h-(h<520?127:200);
  const key=(x,y)=>near(cx+x*gap,cy+y*gap,gap-4);
  const showBoth=mode!=='stick';
  return {
    upLeft:key(-1,-1),up:key(0,-1),upRight:key(1,-1),
    left:key(-1,0),right:key(1,0),
    downLeft:key(-1,1),down:key(0,1),downRight:key(1,1),
    moveMode:showBoth?key(0,0):near(cx+gap+27,cy,gap-5),
    stick:near(showBoth?w-58:cx,cy)
  };
}
function defaultKeyPositions(preset,w,h,mode) {
  const gap=preset==='compact'?47:55;
  const cx=gap+30, cy=h-(h<520?105:155);
  const item=(x,y)=>[preset==='left'?w-x:x,y];
  const onPlate=document.querySelector('#plate')!==null;
  if (mode) {
    const stride=Math.min(49,Math.floor((w-6)/7));
    const actionKeys=['lookL','warp','dash','jump','use','camera','lookR'];
    const actionPositions=Object.fromEntries(actionKeys.map((id,index)=>[id,[...item(w/2+(index-3)*stride,h-80),stride-3]]));
    actionPositions.recall=actionPositions.warp;
    actionPositions.shoot=[...item(w/2+stride,h-80-stride),stride-3];
    actionPositions.switchMode=[...item(w/2+2*stride,h-80-stride),stride-3];
    actionPositions.dive=[...item(w/2,h-80-stride),stride-3];
    actionPositions.clutch=[...item(w/2-stride,h-80-stride),stride-3];
    return {...directionalKeyPositions(preset,w,h,mode),...actionPositions};
  }
  return {
    left:item(cx-gap,cy),right:item(cx+gap,cy),up:item(cx,cy-gap),down:item(cx,cy+gap),
    jump:item(w-32,cy),use:item(w-32,cy-gap),warp:item(w-32-gap,cy),dash:item(w-32-gap,cy-gap),
    recall:item(w-32-gap,cy),dive:item(w-32-2*gap,cy-gap),
    shoot:item(w-32-gap,cy-2*gap),switchMode:item(w-32,cy-2*gap),
    clutch:item(w-32-2*gap,cy-2*gap),
    camera:item(w-32,cy+gap),lookL:item(w-32-2*gap,cy+(onPlate?0:gap)),lookR:item(w-32-gap,cy+gap),
    west:item(cx-gap,cy),north:item(cx,cy-gap),south:item(cx,cy+gap),east:item(cx+gap,cy),
    wait:item(w-32,cy),previous:item(34,Math.round(h*.56)),launch:item(w-34,Math.round(h*.56)),next:item(34+gap,Math.round(h*.56))
  };
}
function gameKey(canvas,code,label,short,node){
  const key={Space:' ',ArrowLeft:'ArrowLeft',ArrowRight:'ArrowRight',ArrowUp:'ArrowUp',ArrowDown:'ArrowDown',ShiftLeft:'Shift',Enter:'Enter'}[code]||code.replace(/^Key/,'').toLowerCase();
  const fire=type=>canvas.dispatchEvent(new KeyboardEvent(type,{key,code,bubbles:true,cancelable:true}));
  return {label,short,node,down:()=>fire('keydown'),up:()=>fire('keyup')};
}
function touchCommand(label,short,down){return {label,short,down};}
window.MAXTouchDeck={create:createTouchDeck,keyboard:createFullKeyboard,positions:defaultKeyPositions,
  directionPositions:directionalKeyPositions,gameKey,command:touchCommand};


})();
