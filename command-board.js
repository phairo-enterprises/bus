/* Shared pointer and physical-key dispatch for the integrated MAX game. */
(() => {
  const letterCode = letter => 'Key'+letter.toUpperCase();
  const digitCode = digit => 'Digit'+digit;
  const alphaRows = ['QWERTYUIOP','ASDFGHJKL','ZXCVBNM'].map(row=>Array.from(row,letterCode));
  const digits = Array.from('1234567890',digitCode);
  const layout = window.MAXKeyboardLayout;
  const physical = layout.rows.flat();
  const keyNames = new Map(physical.map(key=>[key.code,key.label]));
  const reserved = new Set(['Escape','F2','F3','F4','Tab','MetaLeft','MetaRight','AltLeft','AltRight','ControlLeft','ControlRight','ContextMenu','PrintScreen','ScrollLock','Pause']);
  const originalSlots = [...alphaRows.flat(),...digits,'Space','ShiftLeft','Enter','ArrowLeft','ArrowDown','ArrowUp','ArrowRight'];
  const slots = [...new Set([...originalSlots,...physical.map(key=>key.code).filter(code=>!reserved.has(code))])];
  const slotSet = new Set(slots);
  const menuSlots = [...alphaRows.flatMap(row=>row.slice(0,5)),...alphaRows.flatMap(row=>row.slice(5)),...slots.slice(alphaRows.flat().length)];
  const glyph = code => keyNames.get(code) || code.replace(/^(Key|Digit)/,'');
  const movementSlots = {launch:'Enter', up:'KeyW',down:'KeyS',left:'KeyA',right:'KeyD',use:'KeyE',
    shoot:'KeyJ',switchMode:'KeyK',clutch:'KeyG',
    warp:'KeyT',recall:'KeyT',dive:'KeyF',jump:'Space',fire:'Space',grab:'KeyE',dash:'ShiftLeft',previous:'ArrowLeft',next:'ArrowRight',camera:'KeyC',zoomIn:'Equal',zoomOut:'Minus',mapFocus:'KeyV'};
  const shortGlyph = {Escape:'⎋',Space:'␣',ShiftLeft:'⇧',ShiftRight:'⇧',Enter:'↵',Backspace:'⌫',Tab:'⇥',
    CapsLock:'⇪',MetaLeft:'◆',MetaRight:'◆',ContextMenu:'☰',ControlLeft:'Ctl',ControlRight:'Ctl',
    PageUp:'⇞',PageDown:'⇟',Home:'↖',End:'↘',Delete:'Del',Insert:'Ins'};
  const shortCaption = {up:'\u2191',down:'\u2193',left:'\u2190',right:'\u2192',warp:'Warp',jump:'Jump',launch:'Go',use:'Use'};
  const captions = {up:'Forward',down:'Back',left:'Left',right:'Right',warp:'Warp forward',jump:'Jump',dash:'Dash',use:'Use',launch:'Start'};
  function createKeyboard(options) {
    let {root,canvas,readContext,actions={},apps=[],tasks,isActive=()=>true,onKeyboardChange,onStick,mode,rawActions} = options;
    const doc = root.ownerDocument, win = doc.defaultView;
    const createElement = (tag,cls) => Object.assign(doc.createElement(tag),{className:cls});
    const storageKey = 'max.command-board.v1';
    let prefs;
    try { prefs=JSON.parse(win.localStorage.getItem(storageKey)); } catch {}
    if (!prefs || typeof prefs!=='object') prefs={};
    let previousMovement;
    try {previousMovement=JSON.parse(win.localStorage.getItem('max.touch-controls.v2'))?.movementMode;} catch {}
    const movementModes=['keys','stick','both'];
    const previousMode=previousMovement==='buttons'?'keys':previousMovement;
    const defaultMovementMode=movementModes.includes(previousMode)?previousMode:
      win.matchMedia?.('(any-pointer: coarse)').matches?'both':'keys';
    const movementMode=()=>movementModes.includes(prefs.movementMode)?prefs.movementMode:defaultMovementMode;
    function save() { try {win.localStorage.setItem(storageKey,JSON.stringify(prefs));} catch {} }
    const panel=createElement('section','command-board');
    let mount=root;
    panel.setAttribute('aria-label','Command keyboard');
    const head=createElement('div','cb-head');
    const title=createElement('strong','cb-title');
    const location=createElement('span','cb-location');
    const moveHandle=createElement('button','cb-move');
    moveHandle.type='button';
    moveHandle.textContent='Move keyboard';
    moveHandle.title='Drag to move the keyboard, or open size and position';
    const movementOptions=createElement('div','cb-movement-options');
    movementOptions.setAttribute('role','group');
    movementOptions.setAttribute('aria-label','Touch movement');
    const modeButtons=new Map(movementModes.map(id=>{
      const button=createElement('button','cb-control');
      button.type='button';button.textContent=id[0].toUpperCase()+id.slice(1);
      button.dataset.movementMode=id;
      button.title=id==='keys'?'Direction keys; hold two for diagonals':id==='stick'?'Movement stick':'Direction keys and movement stick';
      button.addEventListener('click',()=>setMovementMode(id));
      movementOptions.append(button);
      return [id,button];
    }));
    const sizeButton=createElement('button','cb-control cb-size');
    sizeButton.type='button';sizeButton.title='Change keyboard and stick size';
    sizeButton.addEventListener('click',()=>{
      releaseAll();
      const sizes=['small','normal','large'],pref=layoutPrefs();
      const size=sizes[(sizes.indexOf(pref.size||'normal')+1)%sizes.length];
      (prefs.board ||= {})[orientation()]={...pref,size};
      save();refresh(true);canvas.focus({preventScroll:true});
    });
    movementOptions.append(sizeButton);
    const description=createElement('div','cb-description');
    const fieldSlot=createElement('div','cb-field');
    const bindings=createElement('div','cb-bindings');
    bindings.setAttribute('aria-label','Key bindings');
    const grid=createElement('div','cb-grid');
    const inputs=createElement('div','cb-inputs');
    const stick=createElement('button','cb-stick');
    stick.type='button';stick.setAttribute('aria-label','Movement stick. Drag in any direction.');
    stick.title='Drag to move; release to stop';
    const stickThumb=createElement('span','cb-stick-thumb');
    stickThumb.setAttribute('aria-hidden','true');
    stick.append(stickThumb);
    inputs.append(grid,stick);
    const results=createElement('div','cb-results');
    results.setAttribute('aria-label','Search results');
    const feedback=createElement('div','cb-feedback');
    feedback.setAttribute('role','status');
    head.append(title,location,movementOptions,moveHandle);
    panel.append(head,description,fieldSlot,results,bindings,inputs,feedback);
    root.append(panel);
    grid.style.setProperty('--cb-units',layout.width);
    const caps=new Map();
    for(const keys of layout.rows) {
      const row=createElement('div','cb-row');
      for(const physicalKey of keys) {
        const {code,label,x,width}=physicalKey;
        const cap=createElement('button','cb-key');
        cap.type='button';
        cap.dataset.code=code;
        if(width>1)cap.dataset.profile='wide';
        cap.style.setProperty('--cb-x',x);
        cap.style.setProperty('--cb-width',width);
        const legend=doc.createElement('kbd');
        legend.textContent=label;
        if(label.length>1)legend.dataset.word='';
        if(shortGlyph[code])legend.dataset.short=shortGlyph[code];
        const name=createElement('span','cb-key-name');
        cap.append(legend,name,layout.keycapFace(doc));
        row.append(cap);
        caps.set(code,{cap,name});
      }
      grid.append(row);
    }
    let view='play', full=false, page=null, remap=null, closeTaskMode=false;
    let signature='', activeTable=new Map(), toolTable=new Map(), currentItems=[], currentScope='';
    let searchStarted=false, query='', lastContext='',lastInputContext='',shifted=false,capsLock=false;
    let stickPointer=null, analogAvailable=false;
    let launcher=null, feedbackTimer;
    const held=new Map(), pending=new Map(), externalTasks=()=>typeof tasks==='function'?tasks():tasks||[];
    const searchField=createElement('input','cb-search');
    searchField.type='search';searchField.placeholder='Search apps and commands';searchField.autocomplete='off';
    searchField.setAttribute('aria-label','Search apps and commands');
    const bindSearch=createElement('input','cb-search');
    bindSearch.type='search';bindSearch.placeholder='Find a command';bindSearch.autocomplete='off';
    bindSearch.setAttribute('aria-label','Find a command to bind');
    const layoutName=createElement('input','cb-search');
    layoutName.type='text';layoutName.placeholder='Name for a copy';layoutName.autocomplete='off';
    layoutName.maxLength=32;
    layoutName.setAttribute('aria-label','Name for a copy of the current key layout');
    const builtin=(id,label,run,code)=>({id,label,run,code});
    const appList=()=>typeof apps==='function'?apps():apps;
    const tool=(id,label,run,code)=>builtin('board.'+id,label,run,code);
    const gameContext=()=>readContext?.()||{id:mode==='cave'?'cave':'game',keys:[]};
    const expanded=()=>view!=='play'||full;
    function announce(message) {
      win.clearTimeout(feedbackTimer);
      feedback.textContent=message;
      positionBoard();
      feedbackTimer=win.setTimeout(()=>{feedback.textContent='';positionBoard();},4000);
    }
    // Page 1 reads and writes the existing per-context mappings, including old saves.
    function activeCopy(scope) {
      const book=prefs.keyPages?.[scope];
      return book?.copies?.[book.active-1];
    }
    function bindingsFor(scope) {
      return activeCopy(scope)?.bindings ?? prefs.layouts?.[scope] ?? {};
    }
    function storeBindings(scope,bindings) {
      const copy=activeCopy(scope);
      if(copy)copy.bindings=bindings;
      else (prefs.layouts ||= {})[scope]=bindings;
    }
    function keyLayout(items,scope) {
      const assigned=new Map(), used=new Set();
      const choices=bindingsFor(scope);
      function reserve(item,code) {
        if(!(slotSet.has(code) || (mode==='cave'&&reserved.has(code)&&code===item.code))||assigned.has(code)||used.has(item.id))return;
        assigned.set(code,item);used.add(item.id);
      }
      for(const item of items)reserve(item,choices?.[item.id]);
      for(const item of items)reserve(item,item.code);
      const order=scope.startsWith('play.')?slots:menuSlots;
      let i=0;
      for(const item of items) {
        if(used.has(item.id))continue;
        while(i<order.length && assigned.has(order[i]))i++;
        if(i<order.length)reserve(item,order[i++]);
      }
      return assigned;
    }
    function release(token) {
      const item=held.get(token);
      if(!item)return;
      held.delete(token);item.up?.(token);
      const stillHeld=[...held.values()].some(other=>other.id===item.id);
      if(!stillHeld)for(const b of panel.querySelectorAll('[data-held]'))if(b.dataset.command===item.id)b.removeAttribute('data-held');
    }
    function releaseAll() {
      for(const token of [...held.keys()]) release(token);
      pending.clear();
      releaseStick();
    }
    function releaseStick() {
      if(stickPointer===null)return;
      const pointer=stickPointer;
      stickPointer=null;
      stick.removeAttribute('data-held');
      stick.style.setProperty('--cb-stick-x','0px');
      stick.style.setProperty('--cb-stick-y','0px');
      if(stick.hasPointerCapture?.(pointer))stick.releasePointerCapture(pointer);
      onStick?.(0,0);
    }
    function setMovementMode(next) {
      if(!movementModes.includes(next))return;
      releaseAll();prefs.movementMode=next;save();refresh(true);canvas.focus({preventScroll:true});
    }
    function stickAllowed(context) {
      return typeof onStick==='function' && context.analog!==false &&
        ['left','right'].every(id=>context.keys?.includes(id));
    }
    function moveStick(event) {
      const context=gameContext();
      if(!isActive() || context.blocked || view!=='play' || !stickAllowed(context) ||
          (context.inputContext??context.id)!==lastInputContext || panel.hidden) {releaseStick();return;}
      const rect=stick.getBoundingClientRect(), radius=Math.min(rect.width,rect.height)*.34;
      if(!radius)return;
      const x=(event.clientX-rect.left-rect.width/2)/radius;
      const y=(event.clientY-rect.top-rect.height/2)/radius;
      const length=Math.hypot(x,y),limit=Math.max(1,length);
      const strength=Math.max(0,Math.min(1,(length-.14)/.86));
      stick.style.setProperty('--cb-stick-x',x/limit*radius+'px');
      stick.style.setProperty('--cb-stick-y',y/limit*radius+'px');
      onStick(length?x/length*strength:0,length?y/length*strength:0);
    }
    stick.addEventListener('pointerdown',event=>{
      if(event.button!==0 || stickPointer!==null || stick.hidden || panel.hidden)return;
      event.preventDefault();
      stickPointer=event.pointerId;
      stick.setAttribute('data-held','');
      try{stick.setPointerCapture(event.pointerId);}catch{}
      canvas.focus({preventScroll:true});
      moveStick(event);
    });
    stick.addEventListener('pointermove',event=>{if(stickPointer===event.pointerId)moveStick(event);});
    for(const type of ['pointerup','pointercancel','lostpointercapture']) {
      win.addEventListener(type,event=>{if(stickPointer===event.pointerId)releaseStick();});
    }
    function setView(next,options={}) {
      releaseAll();
      win.clearTimeout(feedbackTimer);
      feedback.textContent='';
      if(view==='page' && next!=='remap' && page!==options.page)page?.onClose?.();
      view=next;
      if('page' in options)page=options.page;
      if('full' in options)full=options.full;
      signature='';
      refresh();
      if(next==='search'){searchField.focus({preventScroll:true});}
    }
    function close() {
      launcher=null;
      setView('play',{page:null,full:false});
      canvas.focus({preventScroll:true});
    }
    function openFull(){setView('play',{full:true,page:null});}
    function openApps(){setView('apps');}
    function openSearch(){searchStarted=true;setView('search');}
    function openTasks(){closeTaskMode=false;setView('tasks');}
    function openPage(next) {
      if(!next?.id||!Array.isArray(next.items))return;
      setView('page',{page:next});
    }
    function taskItems() {
      const live = new Map([['game',{id:'game',label:'Game',run:close}]]);
      if(searchStarted)live.set('search',{id:'search',label:'Search',run:openSearch,close:()=>{query='';searchField.value='';searchStarted=false;}});
      for(const t of externalTasks())live.set(t.id,t);
      return [...live.values()];
    }
    function navigation() {
      return [tool('apps','Apps',openApps,'KeyQ'),tool('search','Search',openSearch,'KeyR')];
    }
    function movement(context) {
      if(rawActions) return typeof rawActions==='function'?rawActions():rawActions;
      return context.keys.filter(id=>actions[id]).map(id=>({id:'play.'+id,code:movementSlots[id],label:actions[id].boardLabel || captions[id] || actions[id].label,
        title:id==='warp'?'Warp forward in the direction you face':actions[id].label,
        down:source=>actions[id].down(source),up:source=>actions[id].up?.(source)}));
    }
    function launchApp(app) {
      const origin=view;
      close();
      app.run();
      if(view==='page' && (origin==='apps' || origin==='search')) {
        launcher={origin,pageId:page.id,label:page.title};
        refresh(true);
      }
    }
    function applicationItems() {
      const items=[...appList()];
      if(win.ObservationMap)items.push({id:'map-size',label:'Map size',keywords:'minimap mini-map radar',run:()=>openMapSize(openApps)});
      return items.map(app=>({...app,id:'app.'+app.id,run:()=>launchApp(app)}));
    }
    function readFace(context) {
      if(view==='play') {
        const scope='play.'+context.id,base=movement(context);
        const choices=bindingsFor(scope);
        const extras=Object.keys(choices).some(id=>id.startsWith('app.'))
          ?applicationItems().filter(item=>choices[item.id]):[];
        return {scope,title:'Keyboard',items:[...(mode==='cave'?[]:navigation()),...base,...extras]};
      }
      if(view==='apps')return {scope:'apps',title:'Apps',items:[...applicationItems(),tool('search','Search',openSearch),tool('tasks','Task manager',openTasks)]};
      if(view==='page')return {scope:'page.'+page.id,title:page.title,description:page.description,field:page.field,items:page.items};
      if(view==='layouts')return layoutFace();
      if(view==='tasks') {
        const running=taskItems();
        const items=(closeTaskMode?running.filter(t=>t.close):running).map(t=>builtin('task.'+t.id,t.label,()=>{
          if(closeTaskMode){t.close();closeTaskMode=false;refresh(true);}else {if(t.id!=='game')close();t.run();}
        }));
        if(!closeTaskMode && running.some(t=>t.close))items.push(tool('close-task','Close task',()=>{closeTaskMode=true;refresh(true);}));
        return {scope:closeTaskMode?'tasks.close':'tasks',title:closeTaskMode?'Close task':'Task manager',items};
      }
      if(view==='search') {
        const all=[...applicationItems(),tool('tasks','Task manager',openTasks),tool('apps','Apps',openApps),
          tool('play','Game keyboard',openFull),tool('play-remap','Remap game keys',()=>{close();openRemap();}),
          tool('layout','Keyboard size and position',()=>openLayout(openSearch))];
        const needle=query.trim().toLowerCase();
        if(needle) {
          const members=movement(context);
          const bindings=keyLayout([...navigation(),...members],'play.'+context.id);
          for(const [key,item] of bindings)if(item.down)all.push({
            id:'find.'+item.id,label:item.label+' · '+glyph(key),keywords:item.title,
            run:()=>{openFull();announce(glyph(key)+' · '+item.title);}
          });
        }
        const items=all.filter(item=>(item.label+' '+(item.keywords||'')).toLowerCase().includes(needle));
        return {scope:'search',title:'Search',field:searchField,description:items.length?'':'No matching commands',items};
      }
      if(remap.destination){
        const needle=bindSearch.value.trim().toLowerCase();
        const items=remap.commands.filter(item=>[item.id,item.label,item.title,item.keywords].join(' ').toLowerCase().includes(needle));
        return {scope:'remap',title:'Assign '+glyph(remap.destination),field:bindSearch,
          description:items.length?'Choose a command to bind.':'No matching commands',items};
      }
      const selected=remap.selected;
      return {scope:'remap',title:'Remap keys',
        description:selected ? 'Choose a new key for '+selected.item.label+'. An occupied key swaps with '+glyph(selected.code)+'.'
          : 'Choose an empty key to find a command, or choose an assigned key to move it.',
        items:selected?[]:[...remap.table.values()]};
    }
    function openRemap() {
      if(view==='remap'||view==='layouts')return;
      const context=gameContext();
      const available=view==='play'&&!rawActions?movement({keys:context.commandKeys??context.keys}):[];
      const pool=[...available,...currentItems,...(view==='play'?applicationItems():[])];
      const commands=[...new Map(pool.map(item=>[item.id,item])).values()];
      remap={previous:view,scope:currentScope,label:title.textContent,table:new Map(activeTable),commands,selected:null,destination:null};
      setView('remap');
    }
    function endRemap() {
      const previous=remap.previous;
      remap=null;setView(previous);
    }
    function openKeyLayouts() {
      layoutName.value='';
      setView('layouts');
    }
    function layoutFace() {
      const scope=remap.scope;
      const book=prefs.keyPages?.[scope];
      const names=['Page 1',...(book?.copies||[]).map(copy=>copy.name)];
      const active=book?.active||0;
      const items=[tool('copy-layout','Save a copy',copyLayout,'KeyC')];
      if(Object.keys(bindingsFor(scope)).length) {
        items.push(tool('restore-layout','Restore defaults',()=>{
          storeBindings(scope,{});save();endRemap();
          announce('Restored defaults for '+names[active]);
        },'KeyR'));
      }
      names.forEach((name,index)=>items.push({
        ...tool('layout-'+index,name,()=>{
          if(book){book.active=index;save();}
          endRemap();announce('Using '+name);
        }),pressed:index===active
      }));
      return {scope:'binding-pages',title:'Key layouts',description:'Current layout · '+names[active],field:layoutName,items};
    }
    function copyLayout() {
      const scope=remap.scope;
      const books=prefs.keyPages ||= {};
      const book=books[scope] ||= {active:0,copies:[]};
      const names=new Set(['page 1',...book.copies.map(copy=>copy.name.toLowerCase())]);
      let name=layoutName.value.trim();
      if(!name) {
        let number=book.copies.length+2;
        while(names.has('page '+number))number++;
        name='Page '+number;
      }
      if(names.has(name.toLowerCase())) {
        announce('That layout name is already in use');
        layoutName.focus({preventScroll:true});
        return;
      }
      book.copies.push({name,bindings:{...bindingsFor(scope)}});
      book.active=book.copies.length;
      save();endRemap();announce('Using '+name);
    }
    function pickRemap(code) {
      if(!remap.selected) {
        const source=remap.table.get(code);
        if(!source){
          remap.destination=code;bindSearch.value='';refresh(true);bindSearch.focus({preventScroll:true});return;
        }
        remap.selected={code,item:source};refresh(true);return;
      }
      assignCommand(remap.selected.item,code);
    }
    function assignCommand(item,code) {
      const oldCode=[...remap.table].find(([,entry])=>entry.id===item.id)?.[0];
      // Persist the entire ordering, so intervening defaults keep their positions.
      const layout={...bindingsFor(remap.scope),...Object.fromEntries([...remap.table].map(([key,entry])=>[entry.id,key]))};
      const displaced=remap.table.get(code);
      for(const id of Object.keys(layout))if(layout[id]===code && id!==item.id){
        if(oldCode)layout[id]=oldCode;
        else delete layout[id];
      }
      layout[item.id]=code;
      storeBindings(remap.scope,layout);
      save();endRemap();
      announce(item.label+' → '+glyph(code)+(displaced && displaced.id!==item.id?' · '+displaced.label+' → '+glyph(oldCode):''));
    }
    function back() {
      if(view==='layouts'){setView('remap');return;}
      if(view==='remap') {
        if(remap.destination){remap.destination=null;refresh(true);}
        else endRemap();
        return;
      }
      if(view==='tasks'&&closeTaskMode){closeTaskMode=false;refresh(true);return;}
      if(view==='page'&&launcher?.pageId===page.id) {
        const origin=launcher.origin;
        launcher=null;
        if(origin==='search')openSearch();else openApps();
        return;
      }
      if(view==='page'&&page.back){page.back();return;}
      close();
    }
    function toggleTyping() {
      prefs.typing=prefs.typing===false;save();refresh(true);
      searchField.focus({preventScroll:true});
    }
    function paintKey(code,item,kind,showAll) {
      const {cap,name}=caps.get(code);
      const text=item?.label||'';
      cap.dataset.kind=kind;
      if(item)cap.dataset.command=item.id;else delete cap.dataset.command;
      cap.toggleAttribute('data-assignable',view==='remap'&&!item&&slotSet.has(code));
      name.textContent=text;
      if(item?.id.startsWith('play.'))name.dataset.short=shortCaption[item.id.slice(5)]||text;
      else if(item?.id==='board.search')name.dataset.short='Find';else delete name.dataset.short;
      const destination=view==='remap' && slotSet.has(code);
      cap.disabled=!item && kind!=='type' && !destination;
      const direction=['play.up','play.down','play.left','play.right'].includes(item?.id);
      cap.toggleAttribute('data-concealed',!showAll && (cap.disabled ||
        (direction && analogAvailable && movementMode()==='stick')));
      cap.toggleAttribute('data-bound',!!item);
      cap.toggleAttribute('data-held',!!item && [...held.values()].some(other=>other.id===item.id));
      const pressed=view==='remap' && remap.selected?.code===code?true:item?.pressed;
      if(typeof pressed==='boolean')cap.setAttribute('aria-pressed',String(pressed));else cap.removeAttribute('aria-pressed');
      cap.title=item?.title || text || (destination?'Assign a command to '+glyph(code):'');
      cap.setAttribute('aria-label',(kind==='type'?'Type ':'')+glyph(code)+(item?' · '+(item.title||text):destination?' · Assign a command':''));
    }
    function utilities() {
      const list=[];
      if(view!=='play' || full)list.push(tool('back',view==='remap'?'Cancel':'Back',back,'Escape'));
      if(view!=='remap' && view!=='layouts' && activeTable.size && !(mode==='cave' && !full) && !typingMode())list.push(tool('remap','Remap keys',openRemap,'F2'));
      if(view==='remap' && !remap.destination)list.push(tool('key-layouts','Key layouts',openKeyLayouts,'F3'));
      if(view==='search')list.push(tool('typing',prefs.typing!==false?'Hide typing keys':'Show typing keys',toggleTyping,'F3'));
      if(view==='play'&&full)list.push(tool('tasks','Tasks',openTasks,'F4'));
      return list;
    }
    const typingMode=()=>view==='search'&&prefs.typing!==false;
    const punctuation={Backquote:['`','~'],Minus:['-','_'],Equal:['=','+'],BracketLeft:['[','{'],BracketRight:[']','}'],Backslash:['\\','|'],Semicolon:[';',':'],Quote:["'",'"'],Comma:[',','<'],Period:['.','>'],Slash:['/','?']};
    function typeable(code) {
      return /^(Key[A-Z]|Digit[0-9])$/.test(code)||Object.hasOwn(punctuation,code)||['Space','Backspace','Enter','CapsLock','ShiftLeft','ShiftRight'].includes(code);
    }
    const orientation=()=>win.innerWidth<win.innerHeight?'portrait':'landscape';
    function layoutPrefs(){return prefs.board?.[orientation()]||{};}
    function placementBounds() {
      const width=mount.clientWidth||win.innerWidth, height=mount.clientHeight||win.innerHeight;
      const bounds=mount.getBoundingClientRect();
      const bumper=doc.querySelector('.cave-bumper');
      const bar=bumper?.getBoundingClientRect();
      let top=6, bottom=6;
      if(bar?.height>0) {
        if(bar.bottom-bounds.top<height*.35)top=Math.max(top,bar.bottom-bounds.top+4);
        else if(bar.top-bounds.top>height*.65)bottom=Math.max(bottom,bounds.bottom-bar.top+4);
      }
      panel.style.maxHeight=Math.max(40,height-top-bottom)+'px';
      const maxLeft=Math.max(6,width-panel.offsetWidth-6), maxTop=Math.max(top,height-panel.offsetHeight-bottom);
      return {bounds,left:6,top,travelX:maxLeft-6,travelY:maxTop-top};
    }
    function positionBoard() {
      if(panel.hidden)return;
      const pref=layoutPrefs();
      panel.dataset.size=pref.size||'normal';
      const range=placementBounds();
      let top=range.top+(pref.y??1)*range.travelY;
      const portraitPhone=win.matchMedia('(pointer:coarse) and (orientation:portrait) and (max-width:600px)').matches;
      if(pref.y==null && !portraitPhone && view==='play' && !full && ['arcade','course'].includes(gameContext().id)){
        // On a portrait phone the projected map sits higher. Keeping the
        // automatic keyboard at the bottom leaves the portrait above Jump.
        const reserve=Math.min(150,range.bounds.height*.2);
        top=Math.max(range.top,Math.min(top,range.bounds.height-panel.offsetHeight-reserve));
      }
      panel.style.left=Math.round(range.left+(pref.x??.5)*range.travelX)+'px';
      panel.style.top=Math.round(top)+'px';
      panel.style.bottom='auto';
      panel.style.transform='none';
    }
    let drag=null, suppressMoveClick=false;
    function endMove() {
      if(!drag)return;
      const {id,moved}=drag;
      drag=null;
      moveHandle.removeAttribute('data-dragging');
      if(moveHandle.hasPointerCapture(id))moveHandle.releasePointerCapture(id);
      if(moved){save();suppressMoveClick=true;}
    }
    moveHandle.addEventListener('pointerdown',event=>{
      if(event.button!==0 || drag)return;
      const rect=panel.getBoundingClientRect();
      suppressMoveClick=false;
      drag={id:event.pointerId,mount,orientation:orientation(),x:event.clientX,y:event.clientY,
        grabX:event.clientX-rect.left,grabY:event.clientY-rect.top,moved:false};
      moveHandle.setPointerCapture(event.pointerId);
    });
    moveHandle.addEventListener('pointermove',event=>{
      if(drag?.id!==event.pointerId)return;
      if(drag.mount!==mount || drag.orientation!==orientation() || panel.hidden){endMove();return;}
      if(!drag.moved && Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<4)return;
      drag.moved=true;
      moveHandle.setAttribute('data-dragging','');
      const range=placementBounds();
      const relative=(pixel,travel,fallback)=>travel?Math.max(0,Math.min(1,pixel/travel)):fallback;
      const prev=layoutPrefs();
      const x=relative(event.clientX-range.bounds.left-drag.grabX-range.left,range.travelX,prev.x??.5);
      const y=relative(event.clientY-range.bounds.top-drag.grabY-range.top,range.travelY,prev.y??1);
      (prefs.board ||= {})[drag.orientation]={...prev,x,y};
      positionBoard();
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture']){
      moveHandle.addEventListener(type,event=>{if(event.pointerId===drag?.id)endMove();});
    }
    win.addEventListener('blur',endMove);
    moveHandle.addEventListener('click',event=>{
      if(suppressMoveClick && event.detail!==0){suppressMoveClick=false;return;}
      if(view==='page' && page?.id==='keyboard-layout')return;
      const previous={view,full,page};
      openLayout(()=>setView(previous.view,{full:previous.full,page:previous.page}));
    });
    function openLayout(backTo) {
      const pref=layoutPrefs();
      const change=(key,value)=>{
        const layouts=prefs.board ||= {};
        layouts[orientation()]={...layoutPrefs(),[key]:value};
        save();openLayout(backTo);
      };
      const reset=()=>{if(prefs.board)delete prefs.board[orientation()];save();openLayout(backTo);};
      const items=[...['small','normal','large'].map((size,i)=>builtin('size.'+size,['Small','Medium','Large'][i],()=>change('size',size))),
        ...['Left','Centre','Right'].map((s,i)=>builtin('align.'+i,s,()=>change('x',i/2),['KeyA','KeyS','KeyD'][i])),
        ...['Top','Middle','Bottom'].map((s,i)=>builtin('height.'+i,s,()=>change('y',i/2),['KeyZ','KeyX','KeyC'][i])),
        builtin('reset','Reset',reset,'KeyR')];
      const axis=(value,names)=>names[value*2]||Math.round(100*value)+'%';
      const placement=(pref.x==null?'Automatic':axis(pref.x,['Left','Centre','Right']))+' / '+axis(pref.y??1,['Top','Middle','Bottom']);
      openPage({id:'keyboard-layout',title:'Keyboard size and position',description:({small:'Small',normal:'Medium',large:'Large'})[pref.size||'normal']+' · '+placement,items,back:backTo});
    }
    function openMapSize(backTo) {
      const map=win.ObservationMap;
      if(!map)return;
      const choices=['small','medium','large'];
      const items=choices.map(size=>({...builtin('map-size.'+size,size[0].toUpperCase()+size.slice(1),()=>{
        map.setSize(size);close();
      }),pressed:map.size===size}));
      openPage({id:'observation-map-size',title:'Map size',items,back:backTo});
    }
    win.addEventListener('resize',()=>{endMove();releaseAll();refresh(true);positionBoard();});
    if(win.ResizeObserver)new win.ResizeObserver(positionBoard).observe(panel);
    function refresh(force=false) {
      const context=gameContext();
      if(!isActive()||context.blocked) {
        if(!panel.hidden){releaseAll();panel.hidden=true;onKeyboardChange?.(false);}
        signature='';return;
      }
      const inputContext=context.inputContext??context.id;
      const canUseStick=stickAllowed(context);
      if(inputContext!==lastInputContext || canUseStick!==analogAvailable)releaseAll();
      lastInputContext=inputContext;analogAvailable=canUseStick;
      const contextKey=context.id+'|'+inputContext+'|'+canUseStick+'|'+(context.keys||[]).join(',');
      if(view==='play' && !force && signature && contextKey===lastContext)return;
      lastContext=contextKey;
      const face=readFace(context);
      const table=view==='remap'?remap.table:keyLayout(face.items,face.scope);
      const sig=JSON.stringify([view,full,face.scope,face.title,face.description,!!remap?.selected,prefs.typing,
        canUseStick,movementMode(),Array.from(table,([k,v])=>[k,v.id,v.label])]);
      // Registered pages may refresh their closures even when their visual state is identical.
      activeTable=table;currentItems=face.items;currentScope=face.scope;
      if(held.size){
        const available=new Set(face.items.map(item=>item.id));
        for(const [token,item] of held)if(!available.has(item.id))release(token);
      }
      if(signature===sig && !force && !panel.hidden)return;
      signature=sig; panel.hidden=mode==='cave' && view==='play' && !full;
      const isExpanded=expanded();
      onKeyboardChange?.(isExpanded);
      panel.dataset.view=view;
      panel.classList.toggle('cb-expanded',isExpanded);
      movementOptions.hidden=view!=='play'||!canUseStick;
      stick.hidden=view!=='play'||!canUseStick||movementMode()==='keys';
      panel.toggleAttribute('data-stick',!stick.hidden);
      for(const [id,button] of modeButtons)button.setAttribute('aria-pressed',String(id===movementMode()));
      sizeButton.textContent='Size: '+({small:'S',normal:'M',large:'L'})[layoutPrefs().size||'normal'];
      const showAll=full&&view==='play'||view==='remap'||typingMode();
      title.textContent=face.title;
      location.textContent=view==='remap'?remap.label+' / '+(activeCopy(remap.scope)?.name||'Page 1'):view==='layouts'?remap.label:view==='page'&&launcher
        ? (launcher.origin==='search'?'Search':'Apps')+(launcher.pageId===page.id?'':' / '+launcher.label) : '';
      description.textContent=face.description||'';
      const field=face.field;
      if(field!==fieldSlot.firstElementChild){
        fieldSlot.replaceChildren();
        if(field)fieldSlot.append(field);
      }
      if(view==='search'){
        searchField.inputMode='none';
        if(searchField.value!==query)searchField.value=query;
      }
      toolTable=new Map(utilities().map(item=>[item.code,item]));
      for(const code of caps.keys()) {
        const tool=toolTable.get(code);
        if(tool)paintKey(code,tool,'tool',showAll);
        else if(typingMode())paintKey(code,null,typeable(code)?'type':'key',true);
        else paintKey(code,table.get(code),'key',showAll);
      }
      results.replaceChildren();
      const choosing=Boolean(view==='remap' && remap.destination);
      results.hidden=!typingMode()&&!choosing&&view!=='layouts';
      if(!results.hidden)for(const item of face.items) {
        const result=createElement('button','cb-result');
        result.type='button';result.textContent=item.label;
        if(typeof item.pressed==='boolean')result.setAttribute('aria-pressed',String(item.pressed));
        if(choosing && item.id.startsWith('play.') && ![...remap.table.values()].some(entry=>entry.id===item.id))
          result.title='This binding becomes active when the move is available.';
        result.addEventListener('click',()=>choosing?assignCommand(item,remap.destination):item.run?.());
        results.append(result);
      }
      bindings.replaceChildren();
      bindings.hidden=!isExpanded||typingMode()||choosing||view==='layouts';
      if(!bindings.hidden)for(const code of caps.keys()) {
        const utility=toolTable.get(code);
        const item=utility||table.get(code);
        if(!item)continue;
        const selectable=Boolean(utility||view==='remap'||item.run);
        const entry=createElement(selectable?'button':'span','cb-binding');
        if(selectable) {
          entry.type='button';
          const kind=utility?'tool':'key';
          entry.addEventListener('click',()=>activate(code,kind));
          if(view==='remap'&&!utility)entry.setAttribute('aria-pressed',String(remap.selected?.code===code));
          else if(typeof item.pressed==='boolean')entry.setAttribute('aria-pressed',String(item.pressed));
        }
        const key=doc.createElement('kbd');
        key.textContent=glyph(code);
        entry.append(key,doc.createTextNode(item.label));
        bindings.append(entry);
      }
      positionBoard();
    }
    function typeKey(code) {
      searchField.focus({preventScroll:true});
      const start=searchField.selectionStart??query.length, end=searchField.selectionEnd??start;
      if(code==='CapsLock'){capsLock=!capsLock;caps.get(code).cap.setAttribute('aria-pressed',String(capsLock));return;}
      if(code==='ShiftLeft'||code==='ShiftRight'){
        shifted=!shifted;
        for(const id of ['ShiftLeft','ShiftRight'])caps.get(id).cap.setAttribute('aria-pressed',String(shifted));
        return;
      }
      if(code==='Enter'){[...activeTable.values()][0]?.run?.();return;}
      if(code==='Backspace'){
        const previous=Array.from(query.slice(0,start)).at(-1);
        searchField.setRangeText('',start===end?Math.max(0,start-(previous?.length||0)):start,end,'end');
      }else {
        let value;
        if(code==='Space')value=' ';
        else if(punctuation[code])value=punctuation[code][Number(shifted)];
        else if(code.startsWith('Digit'))value=shifted?')!@#$%^&*('[Number(code.slice(5))]:code.slice(5);
        else value=shifted!==capsLock?code.slice(3):code.slice(3).toLowerCase();
        searchField.setRangeText(value,start,end,'end');
        shifted=false;
      }
      searchField.dispatchEvent(new Event('input',{bubbles:true}));
    }
    function activate(code,kind) {
      if(kind==='type'){typeKey(code);return;}
      if(kind==='tool'){toolTable.get(code)?.run();return;}
      if(view==='remap'){if(remap.destination){remap.destination=null;}pickRemap(code);return;}
      activeTable.get(code)?.run?.();
    }
    function press(code,kind,token) {
      if(held.has(token)||pending.has(token))return;
      const item=activeTable.get(code);
      if(kind==='key'&&view==='play'&&item?.down) {
        held.set(token,item);
        for(const b of panel.querySelectorAll('[data-command]'))if(b.dataset.command===item.id)b.dataset.held='';
        item.down(token);
      } else pending.set(token,{code,kind});
    }
    function finish(token,commit) {
      const press=pending.get(token);
      pending.delete(token);release(token);
      if(press&&commit)activate(press.code,press.kind);
    }
    panel.addEventListener('pointerdown',e=>{
      const b=e.target.closest('button[data-code]');
      if(!b||b.disabled||e.button!==0)return;
      e.preventDefault();
      try{panel.setPointerCapture(e.pointerId);}catch{}
      press(b.dataset.code,b.dataset.kind,'pointer:'+e.pointerId);
    });
    win.addEventListener('pointerup',e=>{
      const token='pointer:'+e.pointerId, cmd=pending.get(token);
      // Commit a tap only if it ends on the same key, even after pointer capture.
      const end=cmd&&doc.elementFromPoint(e.clientX,e.clientY)?.closest?.('button[data-code]');
      finish(token,!!end && end.dataset.code===cmd.code && end.dataset.kind===cmd.kind);
    });
    for(const type of ['pointercancel','lostpointercapture'])win.addEventListener(type,e=>finish('pointer:'+e.pointerId,false));
    panel.addEventListener('click',e=>{
      const b=e.target.closest('button[data-code]');
      if(!b||b.disabled||e.detail!==0||e.pointerType)return;
      press(b.dataset.code,b.dataset.kind,'assistive');finish('assistive',true);
    });
    function ownsCode(code) {
      return !!activeTable.has(code) || (view==='play'&&currentItems.some(item=>item.code===code));
    }
    function keyEvent(e,down) {
      const code=e.code,token='key:'+code;
      if(!down&&(held.has(token)||pending.has(token))){
        e.preventDefault();e.stopImmediatePropagation();finish(token,true);return;
      }
      if(!down||(!isActive())||(panel.hidden&&mode!=='cave')||e.metaKey||e.ctrlKey||e.isComposing)return;
      if((view!=='remap'||e.target.closest?.('.cb-result,.cb-binding')) && (code==='Space'||code==='Enter') && e.target.closest?.('button,a[href]'))return;
      const editing=e.target.matches?.('input,textarea,select,[contenteditable=true]');
      const tool=toolTable.get(code);
      if(editing&&!tool && !(view==='search'&&e.altKey)) {
        if(view==='layouts'&&e.target===layoutName&&code==='Enter'){
          e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)copyLayout();
        }
        else if(view==='remap' && remap.destination && e.target===bindSearch && (code==='Enter'||code==='ArrowDown')){
          e.preventDefault();e.stopImmediatePropagation();
          const first=results.querySelector('button');
          if(code==='Enter')first?.click();else first?.focus();
        }
        else if(view==='search'&&code==='Enter'&&e.target===searchField){e.preventDefault();e.stopImmediatePropagation();activeTable.values().next().value?.run?.();}
        else if(view==='search'&&code==='ArrowDown'&&e.target===searchField){
          e.preventDefault();e.stopImmediatePropagation();(results.querySelector('button')||grid.querySelector('button:not(:disabled)'))?.focus();
        }
        return;
      }
      if(e.altKey&&view!=='search')return;
      if(!tool && view!=='remap' && !ownsCode(code))return;
      if(typingMode() && !tool && !e.altKey)return;
      if(view==='remap'&&!tool&&!slotSet.has(code))return;
      e.preventDefault();e.stopImmediatePropagation();
      if(e.repeat)return;
      const kind=tool?'tool':'key';
      press(code,kind,token);
      if(!held.has(token)) finish(token,true);
    }
    win.addEventListener('keydown',e=>keyEvent(e,true),true);
    win.addEventListener('keyup',e=>keyEvent(e,false),true);
    bindSearch.addEventListener('input',()=>refresh(true));
    searchField.addEventListener('input',()=>{query=searchField.value;refresh(true);});
    function suspend(){
      releaseAll();view='play';full=false;page=null;remap=null;launcher=null;signature='';panel.hidden=true;onKeyboardChange?.(false);
    }
    function setMount(container){
      const destination=container||root;
      if(mount===destination)return;
      releaseAll();
      mount=destination;
      mount.append(panel);
      refresh(true);
    }
    function attach(next){
      if(options===next)return;
      suspend();
      options=next;
      ({root,canvas,readContext,actions={},apps=[],tasks,isActive=()=>true,onKeyboardChange,onStick,mode,rawActions}=next);
      mount=root;
      mount.append(panel);
      refresh(true);
    }
    win.addEventListener('blur',releaseAll);
    win.addEventListener('pagehide',releaseAll);
    doc.addEventListener('visibilitychange',()=>{if(doc.hidden)releaseAll();});
    refresh();
    return {attach,setMount,openFull,toggleFull:()=>expanded()?close():openFull(),openMenu:openApps,openApps,openSearch,openTasks,
      openRemap,openPage,openLayout,openMapSize,close,refresh,suspend,ownsCode,releaseInputs:releaseAll,
      get visible(){return expanded()&&!panel.hidden;},
      get pageId(){return view==='page'?page.id:null;},
      get blocking(){return view!=='play';}};
  }
  const keyboards=new WeakMap();
  function create(options) {
    const doc=options.root.ownerDocument;
    let shared=keyboards.get(doc);
    if(!shared){
      shared={owner:options,keyboard:createKeyboard(options)};
      keyboards.set(doc,shared);
    }
    const active=()=>options.isActive?.()!==false;
    const connected=()=>shared.owner===options;
    function invoke(action,...args) {
      if(!active()){
        if(connected() && action==='setMount')return shared.keyboard.setMount(...args);
        if(connected() && action==='releaseInputs')return shared.keyboard.releaseInputs();
        if(connected() && (action==='suspend'||action==='refresh'))shared.keyboard.suspend();
        return;
      }
      if(!connected()){
        shared.owner=options;
        shared.keyboard.attach(options);
      }
      return shared.keyboard[action](...args);
    }
    const handle={};
    for(const action of ['setMount','openFull','toggleFull','openMenu','openApps','openSearch','openTasks','openRemap','openPage','openLayout','openMapSize','close','refresh','suspend','ownsCode','releaseInputs'])
      handle[action]=(...args)=>invoke(action,...args);
    for(const name of ['visible','pageId','blocking'])
      Object.defineProperty(handle,name,{get:()=>connected()&&active()?shared.keyboard[name]:name==='pageId'?null:false});
    handle.refresh();
    return handle;
  }
  window.MAXCommandBoard={create};
})();
