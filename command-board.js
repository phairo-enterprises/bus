/* Shared pointer and physical-key dispatch for the integrated MAX game. */
(() => {
  const layout = window.MAXKeyboardLayout;
  const physical = layout.hardwareRows.flat();
  const alphaRows = layout.hardwareRows.map(row=>row.filter(key=>/^Key[A-Z]$/.test(key.code))
    .map(key=>key.code)).filter(row=>row.length);
  const digits = physical.filter(key=>/^Digit[0-9]$/.test(key.code)).map(key=>key.code);
  const keyNames = new Map(physical.map(key=>[key.code,key.label]));
  const reserved = new Set(['Escape','Backspace','Backquote','CapsLock','F2','F3','F4','Tab','MetaLeft','MetaRight','AltLeft','AltRight','ControlLeft','ControlRight','ContextMenu','PrintScreen','ScrollLock','Pause']);
  const originalSlots = [...alphaRows.flat(),...digits,'Space','ShiftLeft','Enter','ArrowLeft','ArrowDown','ArrowUp','ArrowRight'];
  const slotSet = new Set([...originalSlots,...physical.map(key=>key.code).filter(code=>!reserved.has(code))]);
  const slots = [...slotSet].filter(code=>layout.visible.has(code));
  const menuSlots = [...alphaRows.flatMap(row=>row.slice(0,5)),...alphaRows.flatMap(row=>row.slice(5)),...slots.slice(alphaRows.flat().length)];
  // Root 3 belongs to World’s Fastest. Keep W and the unresolved positions
  // out of automatic placement, never out of an explicit layout.
  const systemKeys=new Map([['screens','KeyW'],['settings','KeyE']]);
  const rootSlots=menuSlots.filter(code=>!['Digit3','KeyW','Backslash'].includes(code));
  const systemSlots=menuSlots.filter(code=>!['Minus','Equal'].includes(code));
  const glyph = code => keyNames.get(code) || code.replace(/^(Key|Digit)/,'');
  const movementSlots = {launch:'Enter', up:'KeyW',down:'KeyS',left:'KeyA',right:'KeyD',use:'KeyE',
    shoot:'KeyJ',switchMode:'KeyK',clutch:'KeyG',crawl:'KeyZ',
    warp:'KeyT',recall:'KeyT',dive:'KeyF',jump:'Space',fire:'Space',grab:'KeyE',dash:'ShiftLeft',previous:'ArrowLeft',next:'ArrowRight',camera:'KeyC',zoomIn:'Equal',zoomOut:'Minus',mapFocus:'KeyV',mapVisibility:'KeyX'};
  const sharedActions=new Map([['play.warp','play.recall'],['play.recall','play.warp']]);
  const shortCaption = {up:'\u2191',down:'\u2193',left:'\u2190',right:'\u2192',warp:'Warp',jump:'Jump',launch:'Go',use:'Use'};
  const captions = {up:'Forward',down:'Back',left:'Left',right:'Right',warp:'Warp forward',jump:'Jump',dash:'Dash',use:'Use',launch:'Start'};
  let loadout;
  function createKeyboard(options,trim) {
    let {root,canvas,readContext,actions={},apps=[],tasks,isActive=()=>true,onKeyboardChange,onStick,mode,rawActions} = options;
    const doc = root.ownerDocument, win = doc.defaultView;
    const createElement = (tag,cls) => Object.assign(doc.createElement(tag),{className:cls});
    const storageKey = 'max.command-board.v1';
    const stored=()=>win.localStorage.getItem(storageKey);
    function readProfile(raw){
      if(raw===null)return {};
      const profile=JSON.parse(raw);
      if(!profile || typeof profile!=='object' || Array.isArray(profile))throw Error('Invalid command profile');
      return profile;
    }
    const savedFields=new Map(),pendingFields=new Map();
    let prefs={};
    try {
      if(!trim)prefs=readProfile(stored());
      for(const [key,value] of Object.entries(prefs))savedFields.set(key,JSON.stringify(value));
    } catch {}
    let previousMovement;
    try {if(!trim)previousMovement=JSON.parse(win.localStorage.getItem('max.touch-controls.v2'))?.movementMode;} catch {}
    const movementModes=['keys','stick','both'];
    const previousMode=previousMovement==='buttons'?'keys':previousMovement;
    const defaultMovementMode=movementModes.includes(previousMode)?previousMode:'keys';
    const movementMode=()=>movementModes.includes(prefs.movementMode)?prefs.movementMode:defaultMovementMode;
    // Keep live layout references. Only update fields still matching the
    // last confirmed read, including a missing field on a recovered store.
    function confirmFields(profile){
      for(const [key,text] of pendingFields)if(JSON.stringify(profile[key])===text)savedFields.set(key,text);
      pendingFields.clear();
    }
    function save(){
      try {
        const original=stored(),latest=readProfile(original);
        confirmFields(latest);
        for(const [key,value] of Object.entries(prefs)){
          const prior=savedFields.get(key),text=JSON.stringify(value);
          if(prior===text)continue;
          const current=JSON.stringify(latest[key]);
          if(current===text){savedFields.set(key,text);continue;}
          if(current!==prior)continue;
          latest[key]=value;
          pendingFields.set(key,text);
        }
        if(!pendingFields.size)return;
        const next=JSON.stringify(latest);
        if(stored()!==original)return;
        win.localStorage.setItem(storageKey,next);
        confirmFields(readProfile(stored()));
      } catch {} // Retry unconfirmed changes on the next edit.
    }
    const {panel,inputs,grid,caps}=layout.surface(doc,trim);
    let entryExtended=false;
    const inline=!trim&&layout.controls(grid,()=>switchTypingLayout(true));
    // An older saved hardware layout must not shrink a fresh phone visit.
    // Opt in for this visit without rewriting the user's stored layout.
    let phoneExtended=false;
    const compact=()=>layout.phone(win)?!phoneExtended:prefs.extended!==true;
    let child=null,faceCodes=new Set(),painted=new Map(),sources=new Map();
    let outerKey=null,outerSize=null;
    const boundCaps=new WeakSet();
    const sourceOf=cap=>cap.dataset.source||cap.dataset.code;
    const rendered=code=>painted.get(code)||caps.get(code)?.cap;
    let mount=root;
    panel.setAttribute('aria-label','Command keyboard');
    const fieldSlot=createElement('div','cb-field');
    const stick=createElement('button','cb-stick');
    stick.type='button';stick.setAttribute('aria-label','Movement stick. Drag in any direction.');
    stick.title='Drag to move; release to stop';
    const stickThumb=createElement('span','cb-stick-thumb');
    stickThumb.setAttribute('aria-hidden','true');
    stick.append(stickThumb);
    if(!trim)inputs.append(stick);
    const feedback=createElement('div','cb-feedback');
    feedback.setAttribute('role','status');
    const trail=createElement('div','cb-history');
    trail.setAttribute('role','group');
    trail.setAttribute('aria-label','Keyboard path');
    trail.hidden=true;
    if(!trim){
      panel.append(feedback,trail);
      root.append(panel);
    }
    // Widget controls dispatch into the same command tables and token map.
    // Keep the keyboard slots intact, including hidden and unavailable keys.
    const widgets=createElement('div','cb-widgets');
    if(!trim)caps.get('Space').cap.parentElement.append(fieldSlot);
    const spaceKey=physical.find(key=>key.code==='Space');
    fieldSlot.style.setProperty('--cb-x',spaceKey.x);
    fieldSlot.style.setProperty('--cb-width',spaceKey.width);
    let view='play', full=false, page=null, remap=null, closeTaskMode=false,revealKeys=false;
    let pageIndex=0,pageCount=1,pageCapacity=0;
    let signature='', activeTable=new Map(), toolTable=new Map(), currentItems=[], currentScope='';
    let searchStarted=false, searchFinished=false, query='', lastContext='',lastInputContext='',shifted=false,capsLock=false;
    let stickPointer=null, analogAvailable=false,enteringSource=null;
    let launcher=null, feedbackTimer, discovered=null, scopedSearch=null;
    let fieldEditor=null,fieldBack=null,fieldContent=null,fieldSubmit=null,editKeys=null;
    const physicalLights=new Map();
    const held=new Map(), pending=new Map(), externalTasks=()=>typeof tasks==='function'?tasks():tasks||[];
    const searchField=createElement('input','cb-search');
    searchField.type='search';searchField.placeholder='Search commands';searchField.autocomplete='off';
    searchField.setAttribute('aria-label','Search commands');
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
    const hud=trim?null:win.MAXControlLayout({doc,mount:()=>mount,prefs,save,
      extraKeys:scope=>Object.keys(bindingsFor(scope)).filter(id=>id.startsWith('app.')&&!layout.retiredBinding(id)),
      keyFor:loadoutKey,ownerFor:(profile,code)=>liveKeys(profile)?.get(code)?.id,
      slotFor:(profile,source)=>liveKeys(profile)&&[...sources].find(([,code])=>source===code)?.[0],
      editBoard,changed:profile=>{if(profile===loadout?.profile)syncLoadout(profile);},
      finish:()=>{
        refresh(true);
        (fieldEditor?.field||(typingMode()?searchField:expanded()?panel:canvas)).focus({preventScroll:true});
      },
      keySize:(profile,id)=>outerSize?.profile===profile&&outerSize.id===id?outerSize:null,
      labelFor:id=>id===outerSize?.id?outerSize.label:id.startsWith('play.')?(captions[id.slice(5)]||actions[id.slice(5)]?.label):null});
    const currentProfile=()=>hud.profile(gameContext());
    const expanded=()=>view!=='play'||full;
    function liveKeys(profile){
      if(editKeys)return profile===editKeys.profile?editKeys.table:undefined;
      return profile===loadout?.profile&&view==='play'?activeTable:undefined;
    }
    function loadoutKey(profile,id){
      const table=liveKeys(profile);
      if(table)for(const [code,item] of table)if(item.id===id)return code;
      const scope='play.'+(profile==='entrance'?'cave':profile.startsWith('course')?'course':'arcade');
      const saved=bindingsFor(scope)[id],binding=slotSet.has(saved)?saved:undefined,code=movementSlots[id.slice(5)];
      // Keep an unavailable member's place in a crop when its default key was swapped.
      // Resolve it in place of its sibling without changing the live dispatch table.
      if(!binding&&code&&table?.has(code)&&table.get(code).code!==code){
        const member={id,code};
        const sibling=sharedActions.get(id);
        const others=[...table.values()].filter(item=>item.id!==sibling);
        for(const [slot,item] of keyLayout([member,...others],scope))if(item===member)return slot;
      }
      return binding??code??{
        'board.apps':'Backquote','board.search':'KeyR','board.remap':'F2','cave.play':'Enter',
        'cave.mouse':'KeyM','cave.bar':'KeyB','cave.text-world':'KeyQ'
      }[id];
    }
    function syncLoadout(profile){
      const entries=hud.entries(profile),visible=id=>!entries[id]?.removed && entries[id]?.visible!==false;
      loadout={profile,mapSize:win.ObservationMap?.size,visible,box:id=>hud.box(profile,id),editing:()=>hud.editing,
        change:(id,values,save)=>{hud.change(profile,id,values,save);if(!hud.editing&&id!=='bumper')refresh(true);}};
      panel.dataset.loadout=profile;
      for(const [id,selector] of [['bumper','.cave-bumper'],['status','#entry-status,#toast,#play-turn'],['extraView','#map-dock']]){
        for(const el of doc.querySelectorAll?.(selector)||[]){
          el.dataset.loadout=profile;el.dataset.loadoutElement=id;
          const enabled=visible(id);
          el.toggleAttribute('data-loadout-off',!enabled);
          if(id==='bumper')el.inert=!enabled;
          const saved=entries[id]||{};
          if(id==='bumper'){win.MAXBumper?.applyLoadout(profile,saved);continue;}
          const custom=['x','y','w','h'].some(axis=>Number.isFinite(saved[axis]));
          el.toggleAttribute('data-loadout-placed',Number.isFinite(saved.x)||Number.isFinite(saved.y));
          el.toggleAttribute('data-loadout-width',Number.isFinite(saved.w));
          el.toggleAttribute('data-loadout-height',Number.isFinite(saved.h));
          if(custom)hud.place(el,hud.box(profile,id));
        }
      }
      if(doc.dispatchEvent)doc.dispatchEvent(new win.Event('maxloadoutchange'));
    }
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
    // #200 renamed Remove minimap N without changing its action. Resolve the
    // ID on the active layout, leaving both saved layouts and copies intact.
    function paneCommandId(scope,id) {
      const match=/^(app\.page\.minimap\.)?remove-(?:minimap|view-slot)-([1-8])$/.exec(id);
      if(!match || (!match[1]&&scope!=='page.plate-minimap'))return id;
      const prefix=match[1]||'',saved=bindingsFor(scope);
      const current=prefix+'remove-view-slot-'+match[2],original=prefix+'remove-minimap-'+match[2];
      return Object.hasOwn(saved,original)&&!Object.hasOwn(saved,current)?original:current;
    }
    function pageItems(){
      if(page.id!=='plate-minimap')return page.items;
      return page.items.map(item=>({...item,id:paneCommandId('page.plate-minimap',item.id)}));
    }
    function storeBindings(scope,bindings) {
      const copy=activeCopy(scope);
      if(copy)copy.bindings=bindings;
      else (prefs.layouts ||= {})[scope]=bindings;
    }
    function keyLayout(items,scope,skip=new Set(),live) {
      const assigned=new Map(), used=new Set();
      const choices=bindingsFor(scope);
      function reserve(item,code) {
        const menu=scope.startsWith('play.')&&item.id==='board.apps';
        if(menu)code='Backquote';
        if(code==='Escape'||code==='Backspace'||code==='CapsLock'||code==='Backquote'&&!menu)return;
        if(skip.has(code)||!(menu||slotSet.has(code)||(mode==='cave'&&reserved.has(code)&&code===item.code))||assigned.has(code)||used.has(item.id))return;
        assigned.set(code,item);used.add(item.id);
      }
      // In the editor, reserve live positions before placing the other loadout controls.
      if(live)for(const item of items)if(live.get(item.code)?.id===item.id)reserve(item,item.code);
      for(const item of items)reserve(item,choices?.[item.id]);
      // A play binding is a hint about the action, not a Search position.
      // Honor explicit remaps first, then fill ranked matches across QWERTY.
      if(scope!=='search')for(const item of items)reserve(item,item.code);
      // If a swap displaced T, keep its alternate on the same saved key.
      // Explicit bindings and a still-available default take precedence.
      if(scope.startsWith('play.'))for(const item of items){
        const sibling=sharedActions.get(item.id);
        if(sibling&&!choices[item.id]&&!used.has(sibling))reserve(item,choices[sibling]);
      }
      const order=scope==='apps'?rootSlots:scope==='reformat'?systemSlots:
        scope==='search'||scope.startsWith('play.')?slots:menuSlots;
      let i=0;
      for(const item of items) {
        if(used.has(item.id))continue;
        while(i<order.length && (assigned.has(order[i])||skip.has(order[i])))i++;
        if(i<order.length){
          // Consume the old slot so later commands, including Return to
          // plate, keep their positions. Explicit player bindings won above.
          const slot=order[i++];
          const world=scope==='apps'&&item.id==='app.world'&&!assigned.has('Digit3')&&!skip.has('Digit3');
          reserve(item,world?'Digit3':slot);
        }
      }
      return assigned;
    }
    // Prefer a page size that leaves off-page shortcuts vacant. A fully saved
    // ordering can occupy every letter, so keep normal pagination if none fits.
    function compactCapacity(items,scope,skip,limit,bindings,layer){
      const saved=bindingsFor(scope),pinned=[];
      for(const [code,item] of bindings){
        if(!item.disabled && layout.essentials.has(code) && (saved[item.id]===code||item.code===code))
          pinned.push(items.indexOf(item));
      }
      // Backspace, the active field, Remap and Search/Type have their own caps.
      const room=layout.essentials.size-1-skip.size-(layer==='page'||layer==='search'?2:1);
      if(!pinned.length)return limit;
      for(let size=limit;size>0;size--){
        const pages=Math.ceil(items.length/size),hidden=Array(pages).fill(pinned.length);
        for(const index of pinned)hidden[Math.floor(index/size)]--;
        if(hidden.every((n,i)=>n+Math.min(size,items.length-i*size)+Number(i>0)+Number(i+1<pages)<=room))return size;
      }
      return limit;
    }
    function pageTable(items,displayed,scope,skip,bindings){
      if(!bindings)return keyLayout(items,scope,skip);
      const explicit=bindingsFor(scope);
      // Keep saved bindings and the original digit/punctuation shortcuts on
      // the physical keyboard, even when the corresponding cap is on another page.
      const retained=[];
      for(const [code,item] of bindings){
        if(displayed.includes(item)||item.disabled)continue;
        const assigned=explicit[item.id]===code||item.code===code;
        if(assigned||!layout.essentials.has(code)&&!['PageUp','PageDown'].includes(code))
          retained.push({code,item,assigned});
      }
      retained.sort((a,b)=>Number(b.assigned)-Number(a.assigned));
      const blocked=new Set(skip),keep=retained.slice(0,Math.max(0,slots.length-skip.size-displayed.length));
      for(const {code} of keep)blocked.add(code);
      const table=keyLayout(displayed,scope,blocked);
      for(const {code,item} of keep)table.set(code,item);
      return table;
    }
    // Rendering and the Search lesson must agree about off-page bindings,
    // occupied pager keys, and the active copy of a saved layout.
    function keyPages(items,scope,layer,small,{skip=new Set(),limit=Infinity,remapKeys=false,typing=false}={}){
      const available=scope==='apps'?rootSlots:scope==='reformat'?systemSlots:slots;
      let capacity=Math.min(limit,(small?23:available.length)-skip.size);
      const paged=!remapKeys && items.length>capacity;
      const bindings=paged&&small&&layer!=='play'?keyLayout(items,scope,skip):null;
      if(bindings&&!typing)capacity=compactCapacity(items,scope,skip,capacity,bindings,layer);
      const size=small?capacity:capacity-(paged?2:0);
      return {paged,size,count:paged?Math.ceil(items.length/size):1,at(index){
        const displayed=paged?items.slice(index*size,(index+1)*size):items;
        const table=remapKeys?remap.table:layer==='play'?keyLayout(items,scope,skip):
          small?pageTable(items,displayed,scope,skip,bindings):keyLayout(displayed,scope,skip);
        return {displayed,table};
      }};
    }
    function startHold(token,item) {
      widgetImage=null;held.set(token,item);
      for(const host of [panel,widgets])for(const key of host.querySelectorAll('[data-command]')){
        if(key.dataset.command===item.id)key.dataset.held='';
      }
    }
    function release(token) {
      const item=held.get(token);
      if(!item)return;
      held.delete(token);widgetImage=null;item.up?.(token);
      const stillHeld=[...held.values()].some(other=>other.id===item.id);
      if(!stillHeld)for(const b of [...panel.querySelectorAll('[data-held]'),...widgets.querySelectorAll('[data-held]')])if(b.dataset.command===item.id)b.removeAttribute('data-held');
    }
    function releaseAll(preserve=null) {
      for(const token of [...held.keys()])if(token!==preserve)release(token);
      pending.clear();clearLegend();
      if(!trim)win.MAXBumper?.cancelShortcuts?.(preserve);
      if(preserve!=='stick')releaseStick();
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
      enteringSource=win.ObservationMap?.mode==='cinematic'?'stick':null;
      try{onStick(length?x/length*strength:0,length?y/length*strength:0);}
      finally{enteringSource=null;}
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
    // History is a list of labels, never commands, live forms or saved inputs.
    // The Back command follows the live page, never a recorded destination.
    let crumbs=[],lost='',owner='',scrollPath=false;
    const boardRoot={key:'play',label:'Keyboard'},menuRoot={key:'apps',label:'Menu'};
    function forgetPath(reason=''){
      crumbs=[];lost=reason;owner='';
      trail.replaceChildren();trail.hidden=true;
    }
    function showPath(context,face){
      const nextOwner=String(context.inputContext??context.id);
      if(owner&&owner!==nextOwner&&crumbs.length>1)forgetPath('Previous controls expired · activity changed');
      owner=nextOwner;
      const layer=view==='remap'&&remap?.destination?'bind':view==='tasks'&&closeTaskMode?'close-task':view;
      const key=view==='page'?face.scope:layer;
      const label=view==='field'?'Text entry':face.title||'Commands';
      const active={key,label};
      if(view==='page'&&crumbs.at(-1)?.key==='page.feature-opening')crumbs.pop();
      const earlier=crumbs.at(-1);
      if(view==='play'){
        crumbs=[boardRoot];lost='';
      }else if(view==='apps'){
        crumbs=[boardRoot,menuRoot];lost='';
      }else if(atLauncher()){
        crumbs=[boardRoot,menuRoot];
        if(launcher.search)crumbs.push({key:'search',label:'Search'});
        if(launcher.origin==='reformat')crumbs.push({key:'reformat',label:'System'});
        crumbs.push(active);lost='';
      }else if(view==='page'&&!page.back){
        if(earlier&&earlier.key!==key&&earlier.key!=='play'&&earlier.key!=='search'&&earlier.key!=='field'&&earlier.key!=='remap')
          lost=earlier.label+' closed · no return action';
        crumbs=[boardRoot,active];
      }else{
        if(!crumbs.length)crumbs.push(boardRoot);
        if(['search','reformat','tasks'].includes(view)&&!scopedSearch&&!page&&crumbs.length===1)crumbs.push(menuRoot);
        const index=crumbs.findIndex(c=>c.key===key);
        if(index>=0)crumbs.length=index;
        crumbs.push(active);
      }
      trail.hidden=view==='play'&&!full;
      if(trail.hidden){trail.replaceChildren();return;}
      const nodes=crumbs.map((c,i)=>{
        const node=createElement('span','cb-step');
        node.textContent=c.label;
        if(i===crumbs.length-1)node.setAttribute('aria-current','page');
        return node;
      });
      if(lost){
        const reason=createElement('span','cb-expired');
        reason.textContent=lost;
        nodes.push(reason);
      }
      trail.replaceChildren(...nodes);
      scrollPath=true;
    }
    // Opening Menu over the active keyboard keeps its destination
    // only for that menu visit, so Grid edits the right instance and draft.
    let gridOrigin=null,menuReturn=null;
    function leaveGridOrigin(){
      const prior=gridOrigin;gridOrigin=null;
      prior?.page?.onClose?.();
    }
    function keepGridOrigin(){
      if(view!=='field'&&view!=='page')return;
      const field=fieldEditor?.field;
      gridOrigin={page,field,fieldContent,fieldBack,fieldSubmit,profile:currentProfile(),
        input:lastInputContext,position:{entryExtended,pageIndex},revealKeys,
        range:field&&[field.selectionStart,field.selectionEnd,field.selectionDirection]};
      page=null;
    }
    function setView(next,options={}) {
      if(next==='play'){leaveGridOrigin();menuReturn=null;}
      else if(next==='apps'&&!menuReturn)menuReturn={full,revealKeys};
      if(next!=='field')endField();
      hud.close(false);
      releaseAll();
      win.clearTimeout(feedbackTimer);
      feedback.textContent='';
      if(page && 'page' in options && page!==options.page)page.onClose?.();
      view=next;
      entryExtended=options.position?.entryExtended??false;
      searchFinished=options.position?.searchFinished??false;
      pageIndex=options.position?.pageIndex??0;
      if('page' in options)page=options.page;
      if('full' in options)full=options.full;
      revealKeys=false;
      signature='';
      refresh();
      if(next==='search')(options.results?panel:searchField).focus({preventScroll:true});
    }
    function close() {
      launcher=null;
      setView('play',{page:null,full:false});
      canvas.focus({preventScroll:true});
    }
    function openFull(){setView('play',{full:true,page:null});}
    function typingField(){
      return view==='field'?fieldEditor?.field:typingMode()?searchField:null;
    }
    function switchTypingLayout(fromInline=false){
      const field=typingField();
      if(fromInline)releaseAll();
      fieldEditor?.releaseInputs?.();
      entryExtended=!entryExtended;refresh(true);fieldEditor?.refreshKeys?.();
      // A button can take focus. Repaint can also close or replace the editor.
      if(field?.isConnected&&field===typingField())field.focus({preventScroll:true});
    }
    function toggleKeys(){
      if(hud.editing){hud.toggleKeys();return;}
      if(hud.entries(currentProfile()).keyboard?.removed){openLayout(undefined,'keyboard');return;}
      if(view==='field'||typingMode())return switchTypingLayout();
      if(view==='play'&&!full){full=true;revealKeys=false;refresh(true);return;}
      revealKeys=!revealKeys;refresh(true);
    }
    function openApps(position){setView('apps',{page:null,position});panel.focus({preventScroll:true});}
    function returnFromMenu(){
      const prior=menuReturn;
      menuReturn=null;launcher=null;remap=null;
      if(restoreGridOrigin())return;
      setView('play',{page:null,full:!!prior?.full});
      if(prior?.revealKeys){revealKeys=true;refresh(true);}
      canvas.focus({preventScroll:true});
    }
    function toggleMenu(){
      if(scopedSearch){scopedSearch.back();return;}
      if(menuReturn||launcher||!['play','page','field'].includes(view)){
        returnFromMenu();
        return;
      }
      keepGridOrigin();openApps();
    }
    function openSearch(scope){
      if(scope?.items){
        scopedSearch={...scope,previousQuery:query};
        query='';
      }else{
        discovered=null;searchStarted=true;
      }
      setView('search');
    }
    function openTasks(){closeTaskMode=false;setView('tasks');}
    function endField(){
      fieldEditor?.destroy();
      fieldEditor=null;fieldBack=null;fieldContent=null;fieldSubmit=null;
    }
    function openField(field,onBack,onSubmit){
      if(hud.entries(currentProfile()).keyboard?.removed || !win.MAXTouchDeck?.keyboard)return false;
      const previous=view,previousBack=fieldBack,content=fieldSlot.firstElementChild;
      endField();
      fieldContent=content===field || content?.contains?.(field)?content:null;
      setView('field');
      // Replacing an editor keeps its route back. Tab may have changed the current field.
      fieldBack=onBack || previousBack || ((target=fieldEditor?.field)=>{
        setView(previous);
        if(target?.isConnected)target.focus({preventScroll:true});
      });
      fieldSubmit=onSubmit;
      fieldEditor=win.MAXTouchDeck.keyboard(grid,{keyGrid:grid,onClose:fieldBack,onSubmit});
      fieldEditor.open(field);
      return true;
    }
    function openPage(next) {
      if(!next?.id||!Array.isArray(next.items))return;
      // Add and Remove rebuild the page within the same play context.
      if(next.id==='plate-minimap')discovered=null;
      // A live repaint can keep a press only while the same command occupies the same key.
      if(view==='page' && next.refreshKey!=null && next.id===page.id && next.refreshKey===page.refreshKey){
        if(hud.arranging)hud.cancelGesture();
        const previous=activeTable;
        if(next!==page)page.onClose?.();
        page=next;refresh(true);
        for(const [token,press] of pending){
          if(press.kind!=='key')continue;
          const item=activeTable.get(press.code),prior=previous.get(press.code);
          // A connection can change from Connect to Disconnect in the same slot.
          const changed=next.keyboard&&(item?.label!==prior?.label||item?.pressed!==prior?.pressed);
          if(changed||item?.id!==press.command||item?.targetId!==prior?.targetId)finish(token,false);
        }
        return;
      }
      const resume=view==='search' && next===page;
      setView('page',{page:next});
      if(resume)next.onResume?.();
    }
    function taskItems() {
      const live = new Map([['game',{id:'game',label:'Game',run:close}]]);
      if(searchStarted)live.set('search',{id:'search',label:'Search',run:openSearch,close:()=>{query='';searchField.value='';searchStarted=false;}});
      for(const t of externalTasks())live.set(t.id,t);
      return [...live.values()];
    }
    function navigation(menu=toggleMenu) {
      return [tool('apps','Menu',menu,'Backquote'),tool('search','Search',openSearch,'KeyR')];
    }
    function bumperCommands(context=gameContext()) {
      // A saved Menu shortcut opens the root. Only the Tilde key toggles it.
      const commands=[...navigation(openApps),tool('back','Back',back),tool('keyboard','Keyboard',openFull),
        tool('reformat','System',openSystem,'KeyS'),tool('tasks','Task manager',openTasks),
        ...movement(context),...applicationItems(true)];
      return [...new Map(commands.map(item=>[item.id,item])).values()];
    }
    function bumperInput(id,token,phase) {
      if(phase==='release'){release(token);return;}
      if(hud?.editing){
        if(phase==='click'&&id==='board.back')back();
        return;
      }
      const context=gameContext();
      const command=paneCommandId('apps',id);
      const item=bumperCommands(context).find(action=>action.id===command);
      if(!item || item.disabled)return;
      if(phase==='press' && item.down) {
        // Shortcuts stay on screen over command pages. Only play owns game actions.
        if(held.has(token)||!signature||context.blocked||view!=='play'||hud.editing)return;
        const entries=hud.entries(hud.profile(context));
        if(entries.keyboard?.removed||entries[id]?.removed)return;
        startHold(token,item);
        enteringSource=token;
        try{item.down(token);}finally{enteringSource=null;}
      }else if(phase==='click'){
        if(id==='board.apps'||id==='board.reformat')keepGridOrigin();
        item.run?.();
      }
    }
    function movement(context) {
      if(rawActions) return typeof rawActions==='function'?rawActions():rawActions;
      return context.keys.filter(id=>actions[id]).map(id=>({id:'play.'+id,code:movementSlots[id],label:actions[id].boardLabel || captions[id] || actions[id].label,
        title:id==='warp'?'Warp forward in the direction you face':actions[id].label,
        down:source=>actions[id].down(source,()=>held.has(source)),up:source=>actions[id].up?.(source)}));
    }
    // A lazy feature keeps the same return target through loading, Retry and its first page.
    function atLauncher(){return view==='page'&&launcher?.pageId===(page.launcherId??page.id);}
    function launchApp(app) {
      const origin=view,home=menuReturn,covered=gridOrigin,position={pageIndex,entryExtended,searchFinished};
      const search=origin==='search'?{query,range:[searchField.selectionStart,searchField.selectionEnd,searchField.selectionDirection]}:null;
      gridOrigin=null;close();
      try{app.run();}finally{
        // A mounted child can return to the covered field. A real departure
        // releases the original page just once, as an ordinary close would.
        if(view==='page'&&['apps','search','reformat'].includes(origin))gridOrigin=covered;
        else covered?.page?.onClose?.();
      }
      if(view==='page' && ['apps','search','reformat'].includes(origin)) {
        menuReturn=home;
        launcher={pageId:page.launcherId??page.id,origin,search,position};
        refresh(true);
      }
    }
    function applicationItems(includeSearchOnly=false,scope='apps') {
      const items=[...appList()];
      if(options.discover && (includeSearchOnly||Object.keys(bindingsFor(scope)).some(id=>id.startsWith('app.page.')))){
        discovered??=options.discover(items);
        items.push(...discovered);
      }
      if(win.ObservationMap?.setSize)items.push({id:'map-size',label:'Map size',keywords:'minimap mini-map radar small medium large',run:()=>openMapSize(openApps)});
      // A display command has no page to launch. Keep the board and held inputs.
      return items.map(app=>({...app,id:paneCommandId(scope,'app.'+app.id),menuAction:app.run,run:app.inPlace?app.run:()=>launchApp(app)}))
        .filter(item=>includeSearchOnly||!item.searchOnly||bindingsFor(scope)[item.id]);
    }
    function openSystem(){setView('reformat',{page:null});}
    function menuItems(context,includeSearchOnly=false) {
      return [
        tool('search','Search',openSearch),tool('reformat','System',openSystem,'KeyS'),
        tool('keyboard','Play keyboard',openFull),...applicationItems(includeSearchOnly).filter(
          item=>!systemKeys.has(item.id.slice(4))||bindingsFor('apps')[item.id]),
        ...(rawActions?movement(context).filter(item=>item.run):[]),tool('tasks','Task manager',openTasks)
      ];
    }
    function sortMenu(byType) {
      const items=menuItems(gameContext());
      const group=item=>item.id.split('.')[0];
      items.sort((a,b)=>(byType?group(a).localeCompare(group(b)):0)||a.label.localeCompare(b.label));
      const layout={...bindingsFor('apps')};
      items.slice(0,rootSlots.length).forEach((item,index)=>{layout[item.id]=rootSlots[index];});
      storeBindings('apps',layout);save();openApps();
    }
    function reformatItems() {
      const apps=appList().filter(app=>systemKeys.has(app.id));
      return [
        ...apps.map(app=>({...app,id:'app.'+app.id,code:systemKeys.get(app.id),menuAction:app.run,run:()=>launchApp(app)})),
        ...(win.MAXBumper?[tool('bumper','Configure bumper',()=>win.MAXBumper.configure(openSystem))]:[]),
        tool('menu-remap','Remap menu keys',()=>openRemap('apps')),
        tool('play-remap','Remap play keys',()=>openRemap('play')),
        tool('menu-layouts','Saved menu layouts',()=>{openRemap('apps');openKeyLayouts();}),
        tool('play-layouts','Saved play layouts',()=>{openRemap('play');openKeyLayouts();}),
        tool('layout','Position controls',()=>openLayout(openSystem,'keyboard')),
        ...(stickAllowed(gameContext())?movementModes.map((id,index)=>({
          ...tool('movement-'+id,['Direction keys','Movement stick','Keys and movement stick'][index],()=>setMovementMode(id)),
          pressed:movementMode()===id
        })):[]),
        tool('sort-name','Sort menu by name',()=>sortMenu(false)),
        tool('sort-type','Sort menu by type',()=>sortMenu(true)),
        {...tool('extended',compact()?(layout.phone(win)?'Show auxiliary keys':'Show large keyboard'):'Use compact keyboard',()=>{
          if(layout.phone(win))phoneExtended=!phoneExtended;
          else{prefs.extended=compact();save();}
          refresh(true);
        }),pressed:!compact()},
        tool('grid','Grid',arrange)
      ];
    }
    // Walk actual bindings from play, never Search's temporary ranking keys.
    // Expanding the shortest prefix first also handles cycles between pages.
    function menuRoutes(context,entries){
      const routes=new Map(),links=new Map(),visited=new Set();
      for(const command of discovered||[]){
        const page=command.menuPage;
        if(page)links.set(page.open,page);
      }
      const pending=[{...playFace(context),layer:'play',path:[]}];
      while(pending.length){
        pending.sort((a,b)=>a.path.length-b.path.length);
        const {scope,items,layer,path:prefix}=pending.shift();
        const path=prefix.slice();
        if(visited.has(scope))continue;
        visited.add(scope);
        const enabled=items.filter(item=>!item.disabled);
        const pages=keyPages(enabled,scope,layer,compact());
        for(let index=0;index<pages.count;index++){
          const {table}=pages.at(index);
          if(layer==='play'&&mode==='cave'&&!table.has('Backquote'))table.set('Backquote',navigation()[0]);
          for(const [code,item] of table){
            if(item.id.startsWith('play.')||layer==='play'&&entries[item.id]?.removed)continue;
            const next=[...path,{code,label:item.label}];
            const id=item.menuId?paneCommandId('apps',item.menuId):item.id;
            // A Search-only app may be the same callback as a page button.
            for(const name of [id,item.destination,layer==='page'&&scope+'.'+item.id]){
              if(name&&(!routes.has(name)||routes.get(name).length>next.length))routes.set(name,next);
            }
            if(item.id==='board.apps'){
              pending.push({scope:'apps',layer:'apps',items:menuItems(context),path:next});
            }else if(item.id==='board.reformat'){
              pending.push({scope:'reformat',layer:'reformat',items:reformatItems(),path:next});
            }else if(links.has(item.menuAction)){
              const target=links.get(item.menuAction);
              if(!visited.has(target.scope))pending.push({scope:target.scope,layer:'page',path:next,
                items:target.items.map(entry=>({...entry,id:paneCommandId(target.scope,entry.id)}))});
            }
          }
          // A saved PageDown assignment displaces Next to a touch-only cap.
          if(index+1===pages.count||layer==='play'||table.has('PageDown'))break;
          path.push({code:'PageDown',label:'Next page'});
        }
      }
      return routes;
    }
    function rankedMatches(items){
      const needle=query.trim().toLowerCase();
      if(!needle)return [...items];
      // Keep registration order within a rank. Scoped controls expose only
      // their visible label and searchable options, never private field values.
      const ranks=[[],[],[],[]];
      for(const item of items){
        const label=String(item.label??'').trim().toLowerCase();
        if(label===needle||label.split(' · ',1)[0]===needle)ranks[0].push(item);
        else if(label.startsWith(needle))ranks[1].push(item);
        else if(label.includes(needle))ranks[2].push(item);
        else if([scopedSearch?'':item.id,label,item.keywords].join(' ').toLowerCase().includes(needle))ranks[3].push(item);
      }
      return ranks.flat();
    }
    function searchCommands(context) {
      if(scopedSearch)return rankedMatches(scopedSearch.items());
      const menu=menuItems(context,true);
      const commands=new Map([...menu,...reformatItems()].map(item=>[item.id,item]));
      // A covered picker owns the current selection. Its global shortcuts
      // must locate the same controls without reopening the saved default.
      if(page?.searchPrefix){
        const owner=page;
        for(const [id,command] of commands){
          if(!id.startsWith(owner.searchPrefix))continue;
          const key=id.slice(owner.searchPrefix.length);
          const enabled=owner.items.some(item=>item.id===key && !item.disabled);
          commands.set(id,{...command,disabled:!enabled,run:()=>{
            openPage(owner);
            locateCommand(owner.id,key);
          }});
        }
      }
      for(const [scope,id] of [['apps','menu'],['play.'+context.id,'play']]){
        const entry=commands.get('board.'+id+'-layouts');
        entry.keywords=['Page 1',...(prefs.keyPages?.[scope]?.copies||[]).map(copy=>copy.name)].join(' ');
      }
      const play=playFace(context);
      const active=keyLayout(play.items,play.scope);
      const codeFor=new Map([...active].map(([code,item])=>[item.id,code]));
      const available=rawActions?play.items:movement({keys:Object.keys(actions)});
      for(const item of available){
        if(commands.has(item.id))continue;
        const code=codeFor.get(item.id);
        const label=code?item.label+' · '+glyph(code):item.label+' · unavailable here';
        commands.set(item.id,{...item,label,disabled:!code,keywords:item.title,
          run:()=>{if(code){openFull();announce(glyph(code)+' · '+(item.title||item.label));}}});
      }
      if(page)for(const item of pageItems()){
        const destination=page;
        const id='page.'+page.id+'.'+item.id;
        if(commands.get('app.'+id)?.inPlace)continue;
        commands.set(id,{id,label:item.label+' · '+page.title,keywords:item.keywords,run:()=>{
          openPage(destination);
          const code=[...activeTable].find(([,entry])=>entry.id===item.id)?.[0];
          if(code)announce(glyph(code)+' · '+item.label);
        }});
      }
      return rankedMatches(commands.values());
    }
    function playFace(context) {
      const scope='play.'+context.id,base=movement(context);
      const choices=bindingsFor(scope);
      const extras=Object.keys(choices).some(id=>id.startsWith('app.'))
        ?applicationItems(false,scope).filter(item=>choices[item.id]):[];
      return {scope,title:'Keyboard',items:[...(mode==='cave'?[]:navigation()),...base,...extras]};
    }
    function readFace(context) {
      if(view==='field')return {scope:'field',title:'Keyboard',field:fieldContent,items:[]};
      if(view==='play')return playFace(context);
      if(view==='apps')return {scope:'apps',title:'Menu',items:menuItems(context)};
      if(view==='reformat')return {scope:'reformat',title:'System',items:reformatItems()};
      if(view==='page')return {scope:'page.'+page.id,title:page.title,description:page.description,field:page.field,items:pageItems()};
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
        const items=searchCommands(context);
        return {scope:'search',title:scopedSearch?.title||'Search',field:searchField,description:items.length?'':'No matching commands',items};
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
    function openRemap(target) {
      if(view==='remap'||view==='layouts')return;
      discovered=null;
      const context=gameContext();
      // Select an existing scope without opening Full or losing the menu parent.
      const face=target==='play'?playFace(context):target==='apps'?{scope:'apps',items:menuItems(context)}:null;
      const scope=face?.scope??currentScope,items=face?.items??currentItems;
      const table=face?keyLayout(items.filter(item=>!item.disabled),scope):new Map(activeTable);
      table.delete('Backquote');
      const play=scope.startsWith('play.');
      const available=play&&!rawActions?movement({keys:Object.keys(actions)}):[];
      const pool=[...available,...items,...(play||scope==='apps'?applicationItems(true,scope):[])];
      const commands=[...new Map(pool.filter(item=>item.id!=='board.apps').map(item=>[item.id,item])).values()];
      remap={previous:view,scope,table,commands,selected:null,destination:null};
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
          remap.destination=code;pageIndex=0;bindSearch.value='';refresh(true);bindSearch.focus({preventScroll:true});return;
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
      // Warp and Recall never run together. Assigning the same empty slot can
      // keep both bindings. Swapping an occupied slot moves both existing owners.
      const sibling=remap.scope.startsWith('play.')&&sharedActions.get(item.id);
      const swapBoth=displaced&&oldCode&&sibling&&layout[sibling]===oldCode;
      for(const id of Object.keys(layout))if(layout[id]===code && id!==item.id){
        if(!displaced&&id===sibling)continue;
        if(oldCode)layout[id]=oldCode;
        else delete layout[id];
      }
      if(swapBoth)layout[sibling]=code;
      layout[item.id]=code;
      storeBindings(remap.scope,layout);
      save();endRemap();
      announce(item.label+' → '+glyph(code)+(displaced && displaced.id!==item.id?' · '+displaced.label+' → '+glyph(oldCode):''));
    }
    function back() {
      if(hud.editing){hud.close();return;}
      if(view==='field'){fieldBack?.();return;}
      if(view==='apps'){returnFromMenu();return;}
      if(scopedSearch){scopedSearch.back();return;}
      if(view==='layouts'){setView('remap');return;}
      if(view==='remap') {
        if(remap.destination){remap.destination=null;refresh(true);}
        else endRemap();
        return;
      }
      if(view==='tasks'&&closeTaskMode){closeTaskMode=false;refresh(true);return;}
      if(view==='search'&&page){openPage(page);return;}
      if(['reformat','search','tasks'].includes(view)){openApps();return;}
      if(atLauncher()) {
        const {search,position,origin}=launcher;
        launcher=null;
        if(search){
          query=search.query;
          // Keep physical shortcuts active after a lazy launch returns to completed results.
          setView('search',{page:null,position,results:page.launcherId && position.searchFinished});
          if(search.range[0]!=null)searchField.setSelectionRange(...search.range);
        }else if(origin==='reformat')setView('reformat',{page:null,position});
        else openApps(position);
        return;
      }
      if(view==='page'&&page.back){page.back();return;}
      // A receiving surface may own Back even after an application closes
      // its keyboard page. The live context, not a stale page, decides.
      const backFromPlay=view==='play'&&gameContext().backFromPlay;
      if(backFromPlay){backFromPlay();return;}
      close();
    }
    function finishSearch() {
      // Enter ends the current query without launching a command or changing the saved F3 preference.
      entryExtended=false;searchFinished=true;pageIndex=0;refresh(true);
      panel.focus({preventScroll:true});
    }
    function toggleTyping() {
      entryExtended=false;prefs.typing=!typingMode();searchFinished=false;save();refresh(true);
      (typingMode()?searchField:panel).focus({preventScroll:true});
    }
    function paintKey(code,item,kind,showAll,key=caps.get(code),source=code) {
      const {cap,name}=key;
      const actionOnly=!!item&&source!==code;
      cap.querySelector('kbd').hidden=actionOnly;
      if(source!==code)cap.dataset.source=source;else delete cap.dataset.source;
      const menuGlyph=view==='apps'&&revealKeys&&showAll&&item&&source===code&&code!=='Space'&&/^[A-Z0-9~]$/.test(glyph(code))?glyph(code):null;
      const icon=item&&(menuGlyph||item.icon||(item.id==='play.dive'&&item.label==='Web zip'?'Web zip':layout.icons[item.id]));
      if(icon)name.dataset.icon=icon;else delete name.dataset.icon;
      if(item?.short)name.dataset.brief=item.short;else delete name.dataset.brief;
      const text=item?.label||'';
      cap.dataset.kind=kind;
      if(item)cap.dataset.command=item.id;else delete cap.dataset.command;
      cap.toggleAttribute('data-assignable',view==='remap'&&!remap.destination&&!item&&slotSet.has(code));
      name.textContent=text;
      // Bound caps carry an action first. Size a two-line caption by its longest word.
      if(text){
        const words=text.split(/\s+/);
        const columns=Math.max(...words.map(word=>word.length),Math.ceil(text.length/2),3);
        name.style.setProperty('--cb-chars',columns);
        name.toggleAttribute('data-sign',!!menuGlyph || !!icon && icon.length<=2 && text.length>7);
      }
      if(item?.id.startsWith('play.'))name.dataset.short=shortCaption[item.id.slice(5)]||text;
      else if(item?.id==='board.search')name.dataset.short='Find';else delete name.dataset.short;
      const destination=view==='remap' && !remap.destination && slotSet.has(source);
      cap.disabled=!!item?.disabled || (!item && kind!=='type' && !destination);
      const direction=['play.up','play.down','play.left','play.right'].includes(item?.id);
      cap.toggleAttribute('data-concealed',!showAll && ((!item && cap.disabled) ||
        (direction && !stick.hidden && analogAvailable && movementMode()==='stick')));
      cap.toggleAttribute('data-bound',!!item);
      cap.toggleAttribute('data-held',!!item && [...held.values()].some(other=>other.id===item.id));
      // The mounted field editor owns its modifiers until it closes. Search
      // paints its own persistent state again when input refreshes the grid.
      if(!(kind==='type' && fieldEditor)){
        let pressed=view==='remap' && remap.selected?.code===source?true:item?.pressed;
        if(kind==='type' && view==='search'){
          if(code==='CapsLock')pressed=capsLock;
          else if(code==='ShiftLeft'||code==='ShiftRight')pressed=shifted;
        }
        if(typeof pressed==='boolean')cap.setAttribute('aria-pressed',String(pressed));else cap.removeAttribute('aria-pressed');
      }
      cap.title=item?.title || text || (destination?'Assign a command to '+glyph(code):'');
      const binding=code===source?'':' · '+glyph(source);
      cap.setAttribute('aria-label',actionOnly?item.title||text:
        (kind==='type'?'Type ':'')+glyph(code)+(item?' · '+(item.title||text)+binding:destination?' · Assign a command':''));
    }
    function utilities() {
      const list=[];
      if(view!=='play'||mode==='cave')list.push(tool('apps','Menu',toggleMenu,'Backquote'));
      if(view==='field')return list;
      if(!scopedSearch && view!=='remap' && view!=='layouts' && activeTable.size && !(mode==='cave' && !full) && !typingMode())list.push(tool('remap','Remap keys',openRemap,'F2'));
      if(view==='remap' && !remap.destination)list.push(tool('key-layouts','Key layouts',openKeyLayouts,'F3'));
      if(view==='search')list.push(tool('typing',typingMode()?'Results':'Type query',toggleTyping,'F3'));
      if(view==='play'&&full)list.push(tool('tasks','Tasks',openTasks,'F4'));
      if(view==='page')list.push(tool('search','Search',openSearch,'F4'));
      if(pageCount>1 && !typingMode()){
        const turn=delta=>{pageIndex+=delta;refresh(true);};
        if(pageIndex>0)list.push(tool('prev-page','Previous page',()=>turn(-1),'PageUp'));
        if(pageIndex+1<pageCount)list.push(tool('next-page','Next page',()=>turn(1),'PageDown'));
      }
      return list;
    }
    const typingMode=()=>view==='search'&&!searchFinished&&prefs.typing!==false;
    const punctuation=layout.punctuation;
    function typeable(code) {
      return /^(Key[A-Z]|Digit[0-9])$/.test(code)||Object.hasOwn(punctuation,code)||['Space','Enter','Backspace','CapsLock','ShiftLeft','ShiftRight'].includes(code);
    }
    function childColumns(width){
      return Math.min(8,Math.max(1,Math.floor(width/92)));
    }
    function clearChild(){
      child?.panel.remove();child=null;
      panel.removeAttribute('data-parent');
    }
    function updateChild(id,title,keys){
      if(!keys.length){clearChild();return;}
      const shape=JSON.stringify([id,keys]);
      if(child?.shape!==shape){
        clearChild();
        child={...layout.surface(doc,keys,true),id,shape};
        child.panel.dataset.view='page';child.panel.dataset.instance=id;
        child.panel.classList.toggle('cb-expanded',true);
        panel.append(child.panel);
      }
      child.panel.setAttribute('aria-label',title);
      panel.dataset.parent='';
    }
    // A saved hardware shortcut can have no key on the five-row board.
    // Give its action an unoccupied touch target without assigning the
    // borrowed letter to it or displacing an existing binding.
    function projectSlots(codes,blocked=[]){
      const result=new Map(),held=new Set(blocked);
      for(const code of codes)if(layout.visible.has(code)&&!held.has(code)){
        result.set(code,code);held.add(code);
      }
      const spare=['ControlLeft','AltLeft',...slots].filter(code=>!held.has(code));
      for(const code of codes)if(!result.has(code)&&spare.length)result.set(spare.shift(),code);
      return result;
    }
    function projectFace({small,nested,face,displayed,table,paged,removedCodes}){
      layout.compactGrid(grid,caps,!!small);
      const typing=typingMode()||view==='field';
      const codes=typing?[...layout.essentials,'Enter']:
        [...table.keys()].filter(code=>!paged||displayed.includes(table.get(code)));
      // The Menu key and page turns must stay reachable even when every
      // remaining hardware shortcut belongs to a different page. Only the
      // displayed actions claim touch slots. The hardware table stays intact.
      const tools=[...toolTable].filter(([,item])=>view!=='play'||
        !['board.remap','board.tasks'].includes(item.id)).map(([code])=>code);
      if(table.get('Backquote')?.id==='board.apps')tools.push('Backquote');
      const shown=[...new Set([...tools,...codes,...(face.field?['Space']:[])])];
      const blocked=new Set(removedCodes);
      const available=face.scope==='apps'?rootSlots:face.scope==='reformat'?systemSlots:slots;
      for(const code of slots)if(!available.includes(code)&&!shown.includes(code))blocked.add(code);
      if(typing)for(const code of slots)if(!shown.includes(code))blocked.add(code);
      sources=projectSlots(shown,blocked);
      faceCodes=new Set(sources.keys());
      painted=new Map();
      if(nested){
        const keys=[...sources].filter(([,source])=>table.has(source)&&!toolTable.has(source)).map(([code])=>code);
        updateChild(page.keyboard,face.title,keys);
      }else clearChild();
      const symbols=typing&&compact()&&!win.MAXBumper;
      inline(symbols,!entryExtended);
      panel.style.setProperty('--cb-actions',symbols?'35px':'0px');
    }
    // Reuse the original caps, in physical order. Only a cropped action face flows.
    // Explicit slot edits, Full, remap and held gameplay controls keep their geometry.
    let fitActions=false,mainCount=0,childCount=0;
    function fitGrid(node,count,box,band=''){
      node.toggleAttribute('data-flow',count>0);
      if(!count)return;
      const width=box.width,height=box.height;
      // Balance key width against height, then let a partial row share its free space.
      const target=Math.sqrt(count*height*1.6/Math.max(width,1));
      const ideal=Math.ceil(count/Math.max(1,Math.round(target)));
      // Keep a short menu three to five across. Never squeeze a navigation
      // strip, a play binding or a deliberately short frame into extra rows.
      const menu=view!=='play'&&band!=='nav';
      const single=node.hasAttribute('data-single-match');
      const limit=view==='search'&&width<400?3:count<=20||width<500?5:ideal;
      const minColumns=Math.ceil(count/Math.max(1,Math.floor(height/44)));
      const across=Math.min(count,Math.max(3,minColumns,Math.min(limit,ideal)));
      const columns=single?count-1:menu?across:ideal;
      node.style.setProperty('--cb-columns',columns);
      node.style.setProperty('--cb-rows',single?2:Math.ceil(count/columns));
      node.dataset.band=band;
    }
    // Grid stores each frame independently. A subsequent bumper drag must translate
    // saved frames too, without committing a resize or moving a different loadout.
    function savedMotion(){
      if(hud.editing||panel.hidden)return;
      const axis=win.innerWidth<win.innerHeight?'portrait':'landscape',profile=currentProfile();
      const saved=prefs.keyboards?.[axis]?.[profile];
      const targets=frames.filter(f=>f.box!==f.base&&saved?.[f.id]);
      if(!targets.length)return;
      const {w,h}=hud.extent(),origin=mount.getBoundingClientRect();
      return (dx,dy,commit=false,side=false)=>{
        if(profile!==currentProfile()||hud.editing)return;
        for(const {id,box} of targets){
          const target=saved[id];
          if(!target)continue;
          target.x=box.x+dx/w;
          const dock=side&&win.MAXBumper?.dock(box.w*w,box.h*h);
          target.y=dock?(dock.top-origin.top)/h+box.h/2:box.y+dy/h;
        }
        if(commit)save();
      };
    }
    function positionBoard(bounds) {
      if(panel.hidden||hud.editing)return;
      const compact=view==='play'&&!full;
      panel.toggleAttribute('data-hud',compact);
      bounds??=hud.extent();
      const {w:width,h:height}=bounds;
      const box=hud.box(currentProfile(),'keyboard',undefined,bounds);
      const saved=hud.entries(currentProfile()).keyboard;
      const w=width*box.w;
      let h=height*box.h;
      // Only the default menu borrows vertical space. An edited frame still
      // wins in drawFrames, and docking stays relative to the same bumper.
      const automatic=!['x','y','w','h'].some(key=>Number.isFinite(saved?.[key])) &&
        !prefs.board?.[win.innerWidth<win.innerHeight?'portrait':'landscape'];
      if(automatic&&fitActions&&!child&&view!=='play'&&w<500){
        const rows=Math.ceil(mainCount/(view==='search'?3:5));
        h=Math.max(h,Math.min(height*.5,rows*(view==='search'?90:66)));
      }
      const dock=win.MAXBumper?.dock(w,h);
      const rect=dock && mount.getBoundingClientRect();
      let left=dock?dock.left-rect.left:width*box.x-w/2;
      let top=dock?dock.top-rect.top:height*box.y-h/2;
      // Fit only the default keyboard. A wake tap never repositions the bumper,
      // and explicit placement (including a fully offscreen frame) wins.
      if(dock?.autoFit&&automatic){
        left=Math.max(0,Math.min(width-w,left));
        top=Math.max(0,Math.min(height-h,top));
      }
      const profile=currentProfile();
      const rectDefault={left,top,width:w,height:h};
      const main=hud.frame(profile,child?'navigation':'main',child?'Navigation':'Keyboard',
        rectDefault,240,112,bounds);
      frames=[main];
      if(child){
        frames.push(hud.frame(profile,child.id,child.panel.getAttribute('aria-label'),
          rectDefault,240,112,bounds));
      }
      drawFrames(frames,bounds);
    }
    let frames=[];
    function drawFrames(current,{w,h}){
      const rect=frame=>frame.box===frame.base?frame.rect:{
        left:(frame.box.x-frame.box.w/2)*w,top:(frame.box.y-frame.box.h/2)*h,width:frame.box.w*w,height:frame.box.h*h};
      function apply(node,box,x=0,y=0){
        Object.assign(node.style,{width:box.width+'px',height:box.height+'px',maxHeight:'none',
          left:box.left-x+'px',top:box.top-y+'px',bottom:'auto',transform:'none'});
      }
      const main=rect(current[0]);
      apply(panel,main);
      let upper=main.top;
      const shared=child && current[1] && ['x','y','w','h'].every(k=>current[0].box[k]===current[1].box[k]);
      const room=shared?Math.min(main.height*.36,Math.max(44,main.height*.23)):0;
      const field=grid.hasAttribute('data-query-row')?main.height/5:0;
      grid.style.setProperty('--cb-band',room+'px');
      fitGrid(grid,fitActions?mainCount:0,{width:main.width,height:room||main.height-field},shared?'nav':'');
      if(child&&current[1]){
        const sub=rect(current[1]);
        apply(child.panel,sub,main.left,main.top);
        child.grid.style.setProperty('--cb-band',room+'px');
        fitGrid(child.grid,fitActions?childCount:0,{width:sub.width,height:sub.height-room},shared?'child':'');
        upper=Math.min(upper,sub.top);
      }
      if(!trail.hidden){
        panel.style.setProperty('--cb-lift',Math.round(main.top-upper)+'px');
        const below=upper<32&&h-main.top-main.height>=32;
        trail.toggleAttribute('data-below',below);panel.toggleAttribute('data-tools-below',below);
        if(view==='page')mount.style.setProperty('--cb-reading-edge',
          Math.floor(upper-Math.max(36,trail.offsetHeight||0)-7)+'px');
        if(scrollPath){scrollPath=false;trail.scrollLeft=trail.scrollWidth;}
      }
    }
    function restoreGridOrigin(){
      if(!gridOrigin)return false;
      const prior=gridOrigin;
      menuReturn=null;
      if(prior.input!==lastInputContext||prior.profile!==currentProfile()){
        leaveGridOrigin();return false;
      }
      gridOrigin=null;
      if(page!==prior.page)page?.onClose?.();
      page=prior.page;
      if(prior.field){
        if(prior.fieldContent)fieldSlot.replaceChildren(prior.fieldContent);
        openField(prior.field,prior.fieldBack,prior.fieldSubmit);
        entryExtended=prior.position.entryExtended;
        if(prior.range[0]!=null)prior.field.setSelectionRange?.(...prior.range);
      }else setView('page',{page,position:prior.position});
      revealKeys=prior.revealKeys;refresh(true);
      return true;
    }
    function arrange(){
      if(!frames.length||panel.hidden||hud.editing||!expanded()||!isActive())return;
      if(gridOrigin&&!restoreGridOrigin())return;
      // Grid from play returns to System. Keep the original keyboard for Tilde.
      clearPhysical();fieldEditor?.releaseInputs?.();
      hud.arrange(currentProfile(),frames,drawFrames);
    }
    function placeKey(cap,profile,id,code,bounds){
      const saved=hud.entries(profile)[id],b=hud.box(profile,id,code,bounds);
      const {w:width,h:height}=bounds;
      cap.style.setProperty('--cb-dx',b.dx*width+'px');cap.style.setProperty('--cb-dy',b.dy*height+'px');
      cap.style.setProperty('--cb-edited-w',Number.isFinite(saved?.w)?saved.w*width+'px':'');
      cap.style.setProperty('--cb-edited-h',Number.isFinite(saved?.h)?saved.h*height+'px':'');
      return b;
    }
    // The title has authored typography and a transition that borrows its
    // original DOM node. Register that node as the live cap, preserving both.
    function releaseOuterKey(){
      if(!outerKey)return;
      const {cap,code,inner}=outerKey;
      caps.set(code,inner);
      painted.delete(code);
      delete cap.dataset.code;delete cap.dataset.command;delete cap.dataset.kind;
      cap.removeAttribute('data-loadout-key');
      cap.removeAttribute('data-physical');
      outerKey=null;
    }
    function mountOuterKey(item,code,profile,bounds){
      const cap=item.outerCap;
      outerKey={cap,code,inner:caps.get(code)};
      caps.set(code,outerKey);
      painted.set(code,cap);
      cap.dataset.code=code;cap.dataset.command=item.id;cap.dataset.kind='key';
      cap.setAttribute('data-loadout-key','');
      const saved=hud.entries(profile)[item.id];
      cap.style.width=Number.isFinite(saved?.w)?'var(--cb-edited-w)':'';
      cap.style.height=Number.isFinite(saved?.h)?'var(--cb-edited-h)':'';
      cap.style.maxWidth=Number.isFinite(saved?.w)?'none':'';
      cap.style.translate=saved?.dx||saved?.dy?'var(--cb-dx) var(--cb-dy)':'';
      const rect=cap.getBoundingClientRect();
      if(rect.width&&rect.height)outerSize={profile,id:item.id,label:item.label,w:rect.width/bounds.w,h:rect.height/bounds.h};
      placeKey(cap,profile,item.id,code,bounds);
      if(boundCaps.has(cap))return;
      boundCaps.add(cap);
      cap.addEventListener('click',event=>{
        // The early launcher still owns presses before the board connects.
        if(!cap.enter||mode!=='cave'||!isActive())return;
        event.stopImmediatePropagation();
        if(outerKey?.cap!==cap||rendered(sourceOf(cap))!==cap||hud.editing||cap.disabled||cap.hidden)return;
        press(sourceOf(cap),cap.dataset.kind,'outer');finish('outer',true);
      },true);
    }
    function editBoard(host,commands,profile,ids,selected,label,hideBlank){
      if(!host){
        editKeys=null;
        mount.append(panel);panel.removeAttribute('data-layout-edit');signature='';
        return;
      }
      clearChild();faceCodes.clear();painted.clear();inline(false);
      layout.compactGrid(grid,caps,false);
      for(const attr of ['data-flow','data-letters','data-query-row'])grid.removeAttribute(attr);
      if(panel.parentElement!==host)host.append(panel);
      fieldSlot.replaceChildren();
      panel.hidden=false;panel.dataset.layoutEdit='';panel.dataset.loadout=profile;
      panel.dataset.view='edit';panel.classList.toggle('cb-expanded',false);
      panel.removeAttribute('data-hud');panel.removeAttribute('data-stick');stick.hidden=true;
      const scope='play.'+(profile==='entrance'?'cave':profile.startsWith('course')?'course':'arcade');
      const keys=ids.filter(id=>id.includes('.')).map(id=>({id,code:loadoutKey(profile,id),label:label(id)}));
      const mapped=keyLayout(keys,scope,new Set(),liveKeys(profile)),bounds=hud.extent();
      // Existing editing commands occupy spare cells. No directional keys.
      const tools=[...commands.keys()].filter(code=>!code.startsWith('Arrow'))
        .map(code=>mapped.has(code)?'edit.'+code:code);
      sources=projectSlots([...mapped.keys(),...tools]);
      for(const [code,{cap}] of caps){
        delete cap.dataset.qkey;
        const source=sources.get(code)??code,item=mapped.get(source);
        const action=source.replace(/^edit\./,''),cmd=!item&&commands.get(action);
        if(cmd)cap.dataset.editCommand=action;else delete cap.dataset.editCommand;
        paintKey(code,cmd?{id:'edit.'+action,label:cmd[0]}:item,'key',true,caps.get(code),source);
        cap.hidden=cap.disabled=['Backspace','CapsLock'].includes(code);cap.toggleAttribute('data-concealed',hideBlank&&!cmd&&!item);
        if(item&&!cmd){cap.dataset.layoutId=item.id;placeKey(cap,profile,item.id,code,bounds);}
        else {
          delete cap.dataset.layoutId;
          for(const property of ['--cb-dx','--cb-dy','--cb-edited-w','--cb-edited-h'])cap.style.setProperty(property,'');
        }
        cap.toggleAttribute('data-selected',!!item&&item.id===selected);
      }
    }
    const widgetShapes=new WeakMap();
    let widgetLayout=0,widgetImage=null;
    function currentWidgetImage(){
      if(!widgets.children.length)return '';
      if(widgetImage!==null)return widgetImage;
      let image=widgetLayout+':';
      for(const group of widgets.children)for(const face of group.children){
        image+=face.hasAttribute('data-held')||face.hasAttribute('data-physical')||face.getAttribute('aria-pressed')==='true'?'1':'0';
      }
      return widgetImage=image;
    }
    function drawWidgets(profile,bounds){
      if(view!=='play'||hud.editing||hud.entries(profile).keyboard?.removed){widgets.replaceChildren();return;}
      const prior=new Map(Array.from(widgets.children,group=>[group.dataset.id,group])),next=[];
      for(const id of hud.widgets(profile)){
        const b=hud.box(profile,id,undefined,bounds);
        if(!b.visible||b.removed)continue;
        const keys=hud.widgetKeys(profile,id,code=>activeTable.get(code)?.id).filter(key=>{
          const item=activeTable.get(key.source??key.code);
          return item&&!item.disabled&&item.id===key.command;
        });
        if(!keys.length)continue;
        // Keep the projected group and its live hit targets while the crop is unchanged.
        const shape=JSON.stringify([b.x,b.y,b.w,b.h,keys]);
        let group=prior.get(id);
        if(widgetShapes.get(group)!==shape){
          group=createElement('section','cb-widget');
          group.setAttribute('aria-label','Keyboard widget '+id.slice(7));
          group.dataset.id=id;hud.place(group,b);widgetShapes.set(group,shape);
          for(const key of keys){
            const face=createElement('button','cb-widget-face');face.type='button';
            face.dataset.code=key.code;face.dataset.command=key.command;
            if(key.source)face.dataset.source=key.source;
            const legend=layout.keyLegend(doc,key);
            legend.hidden=!!key.source;
            face.append(legend,createElement('span','cb-key-name'));
            hud.placeWidgetKey(face,key);group.append(face);
          }
        }
        for(const face of group.children){
          // A pager may occupy this letter on the current touch page. A
          // saved widget still belongs to its own play command and holder.
          const code=sourceOf(face);
          paintKey(face.dataset.code,activeTable.get(code),'key',true,
            {cap:face,name:face.querySelector('.cb-key-name')},code);
          face.toggleAttribute('data-physical',physicalLights.has(code));
        }
        next.push(group);
      }
      if(next.length!==widgets.children.length || next.some((group,i)=>widgets.children[i]!==group)){
        widgets.replaceChildren(...next);widgetLayout++;
      }
      widgetImage=null;
      if(widgets.children.length&&widgets.parentElement!==mount)mount.append(widgets);
    }
    function openLayout(backTo,target) {
      if(hud.editing){hud.close();return;}
      releaseOuterKey();
      // The editor owns keyup until Done. Clear the play grid before reusing its caps.
      clearPhysical();widgets.replaceChildren();panel.hidden=true;onKeyboardChange?.(mode==='cave'&&!!outerSize);
      // Lend the grid without handing the field's live contacts to layout controls.
      if(fieldEditor)for(const key of grid.querySelectorAll('[data-down]'))key.removeAttribute('data-down');
      // A nested Key bindings page owns activeTable. Resolve the play keys once for this edit.
      const context=gameContext(),profile=hud.profile(context),play=playFace(context);
      editKeys={profile,table:keyLayout(play.items.filter(item=>!item.disabled),play.scope)};
      hud.open(profile,target,backTo);
      syncLoadout(profile);
      if(mode==='cave')onKeyboardChange?.(!!outerSize);
    }
    function openMapSize(backTo) {
      const map=win.ObservationMap;
      if(!map?.setSize)return;
      const panes=map.paneSizes??[map.size],choices=map.sizes??['off','small','medium','large'];
      const name=index=>'Minimap '+(index+1);
      function choose(index){
        const single=panes.length===1;
        const items=choices.map(size=>({...builtin('map-size.'+size,size[0].toUpperCase()+size.slice(1),()=>{
          if(single)map.setSize(size);
          else if(!map.setPaneSize(index,size))return;
          close();options.onMapSizeChange?.();
        }),pressed:panes[index]===size}));
        // Keep the original size page and key bindings for every pane.
        openPage({id:'observation-map-size',title:single?'Map size':name(index)+' size',items,
          back:single?backTo:()=>openMapSize(backTo)});
      }
      if(panes.length===1)return choose(0);
      openPage({id:'observation-map-size-panes',title:'Map size',back:backTo,
        items:panes.map((size,index)=>builtin('map-size.pane-'+(index+1),name(index)+' · '+size,()=>choose(index)))});
    }
    let resizePending=false;
    if(!trim)win.addEventListener('resize',()=>{
      // Pointer targets can move under a pressed finger. A viewport resize
      // does not release the hardware keyboard or change its input owner.
      for(const token of [...held.keys(),...pending.keys()]){
        if(!token.startsWith('key:'))finish(token,false);
      }
      // A modal or blocked context can defer this resize until the first active paint.
      resizePending=true;
      releaseStick();hud.resize();refresh(true);positionBoard();
    });
    if(!trim && win.ResizeObserver)new win.ResizeObserver(()=>positionBoard()).observe(panel);
    if(!trim)win.addEventListener('max:bumper-layout',()=>positionBoard());
    function refresh(force=false) {
      const context=gameContext();
      if(!isActive()||context.blocked) {
        releaseOuterKey();
        if(signature || !panel.hidden){releaseAll();panel.hidden=true;onKeyboardChange?.(false);}
        widgets.replaceChildren();hud.close(false);signature='';return;
      }
      if(hud.arranging&&hud.profile(context)!==loadout?.profile)hud.close(false);
      if(hud.editing)return;
      const profile=hud.profile(context);
      const inputContext=context.inputContext??context.id;
      const canUseStick=stickAllowed(context);
      // Movement can synchronously replace the cinematic loadout during a press.
      if(inputContext!==lastInputContext || canUseStick!==analogAvailable)releaseAll(enteringSource);
      lastInputContext=inputContext;analogAvailable=canUseStick;
      const contextKey=profile+'|'+context.id+'|'+inputContext+'|'+canUseStick+'|'+Boolean(context.entryReceiving)+'|'+(context.keys||[]).join(',');
      // Map size changes the dock's height and center within the same profile.
      const layoutChanged=force || resizePending || profile!==loadout?.profile || win.ObservationMap?.size!==loadout?.mapSize;
      if(view==='play' && !layoutChanged && signature && contextKey===lastContext)return;
      if(layoutChanged){resizePending=false;syncLoadout(profile);}
      // The same map can change its available commands.
      if(contextKey!==lastContext)discovered=null;
      lastContext=contextKey;
      const face=readFace(context);
      const choosing=view==='remap' && !!remap.destination;
      const remapKeys=view==='remap' && !choosing;
      // Each page uses the same keys. Reserve the spacebar for an editor and
      // the paging keys for long command lists.
      const items=view==='search'?face.items:face.items.filter(item=>!item.disabled);
      const nested=Boolean(view==='page'&&page.keyboard&&!face.field&&items.length);
      const comma=view==='page'&&page.keyboard?.startsWith('comma.')&&!face.field;
      const small=compact()||nested;
      const pageBounds=nested?hud.extent():null;
      const skip=new Set(face.field?['Space']:[]);
      // Keep every letter typeable until Results or Enter.
      let limit=small&&view==='search'&&query.trim()&&!scopedSearch?8:Infinity;
      if(nested){
        const box=hud.box(profile,'keyboard',undefined,pageBounds);
        limit=childColumns(box.w*pageBounds.w)*(pageBounds.h<420?2:3);
      }
      const pages=keyPages(items,face.scope,view,small,{skip,limit,remapKeys,typing:typingMode()});
      const {paged}=pages;
      pageCapacity=pages.size;pageCount=pages.count;
      pageIndex=Math.min(pageIndex,pageCount-1);
      const {displayed,table}=pages.at(pageIndex);
      const entries=hud.entries(profile);
      const removedCodes=new Set();
      if(view==='play')for(const [code,item] of table)if(entries[item.id]?.removed){removedCodes.add(code);table.delete(code);}
      const sig=JSON.stringify([profile,inputContext,Boolean(context.entryReceiving),view,full,pageIndex,face.scope,face.title,face.description,!!remap?.selected,prefs.typing,small,nested,
        view==='page'&&!!page.back,
        canUseStick,movementMode(),Array.from(table,([k,v])=>[k,v.id,v.label,v.pressed,v.disabled]),view==='search'&&face.items.map(item=>[item.id,item.label])]);
      // Registered pages may refresh their closures even when their visual state is identical.
      activeTable=table;currentItems=face.items;currentScope=face.scope;
      if(held.size){
        const available=new Set([...table.values()].map(item=>item.id));
        for(const [token,item] of held)if(!available.has(item.id))release(token);
      }
      if(signature===sig && !force && !panel.hidden)return;
      signature=sig;
      releaseOuterKey();
      panel.hidden=Boolean(entries.keyboard?.removed || view==='play' && !full && (mode==='cave' || !loadout.visible('keyboard')));
      // Keyup may arrive while the removed keyboard ignores hardware events.
      if(entries.keyboard?.removed){widgets.replaceChildren();clearPhysical();onKeyboardChange?.(false);return;}
      const isExpanded=expanded();
      win.MAXBumper?.sync(context,isExpanded);
      onKeyboardChange?.(isExpanded);
      const returningFromLayout=panel.dataset.view==='edit';
      panel.dataset.view=view;
      showPath(context,face);
      panel.classList.toggle('cb-expanded',isExpanded);
      // Read the mount once for this paint. Measuring between individual
      // key writes forces the browser to lay out the board for every key.
      const bounds=pageBounds||hud.extent();
      stick.hidden=view!=='play'||!canUseStick||movementMode()==='keys'||!!entries.stick?.removed;
      if(!stick.hidden){
        const b=hud.box(profile,'stick',undefined,bounds);stick.hidden=!isExpanded&&!b.visible;hud.place(stick,b);
      }
      if(stick.hidden)releaseStick();
      panel.toggleAttribute('data-stick',!stick.hidden);
      const writing=view==='field'||typingMode();
      const showAll=isExpanded&&(view==='play'?!revealKeys:writing?entryExtended===compact():revealKeys||remapKeys);
      panel.setAttribute('aria-label',face.title || 'Command keyboard');
      if(face.description)panel.setAttribute('aria-description',face.description);
      else panel.removeAttribute('aria-description');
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
      for(const [code,item] of [...toolTable]){
        if(view==='play'&&entries[item.id]?.removed){removedCodes.add(code);toolTable.delete(code);}
        else if(code==='Backquote'&&table.get(code)?.id==='board.apps')table.delete(code);
        else if(table.has(code)){
          toolTable.delete(code);toolTable.set('touch.'+code,item);
        }
      }
      // Player-authored edits belong to the physical slot on every keyboard
      // face. A command changing captions must not move or resize the key.
      const savedSlots=new Map();
      if(view!=='play'){
        for(const id of Object.keys(entries)){
          const code=loadoutKey(profile,id);
          if(code)savedSlots.set(code,id);
        }
      }
      projectFace({small,nested,face,displayed,table,paged,removedCodes});
      let positioned=false;
      const routes=view==='search'&&!typingMode()&&!scopedSearch?menuRoutes(context,entries):null;
      mainCount=childCount=0;
      for(const code of caps.keys()) {
        const original=caps.get(code),nestedKey=child?.caps.get(code);
        delete original.cap.dataset.route;
        if(returningFromLayout)delete original.cap.dataset.editCommand;
        const outer=view==='play'&&!full&&table.get(code)?.outerCap;
        const source=sources.get(code)??code;
        const tool=toolTable.get(source);
        const skip=!writing&&['Backspace','CapsLock'].includes(code)||removedCodes.has(source)||
          ((comma||(small||writing)&&!showAll)&&!faceCodes.has(code));
        if(nestedKey||skip||outer){
          original.cap.hidden=true;original.cap.disabled=true;original.name.textContent='';
          original.cap.setAttribute('data-concealed','');
          delete original.cap.dataset.command;delete original.cap.dataset.qkey;
          delete original.cap.dataset.source;original.cap.removeAttribute('data-physical');
          original.cap.removeAttribute('aria-pressed');
          if(skip)continue;
          if(outer){mountOuterKey(table.get(code),code,profile,bounds);continue;}
        }
        const key=nestedKey||original,{cap}=key;
        cap.hidden=false;
        painted.set(source,cap);
        const id=!tool&&view==='field'&&layout.fieldKey(code);
        if(id)cap.dataset.qkey=id;else delete cap.dataset.qkey;
        if(tool)paintKey(code,tool,'tool',showAll,key,source);
        else if(id)paintKey(code,null,'type',true);
        else if(typingMode()){
          paintKey(code,null,typeable(code)?'type':'key',true);
          // Previewing a match must never turn typing into a launch.
          const preview=query.trim()&&code!=='Enter'&&code!=='Backspace'&&table.get(code);
          if(preview&&displayed.includes(preview)){
            key.name.textContent=preview.label;
            cap.title=preview.label;
            cap.setAttribute('aria-label',cap.getAttribute('aria-label')+' · '+preview.label);
          }
        }
        else paintKey(code,faceCodes.has(code)?table.get(source):null,'key',showAll,key,source);
        const route=!tool&&!cap.disabled&&routes?.get(cap.dataset.command);
        if(route){
          cap.dataset.route=route.map(step=>glyph(step.code)).join(' › ');
          cap.style.setProperty('--cb-route-chars',cap.dataset.route.length-.96*(route.length-1));
          const lesson='From play, press '+route.map(step=>glyph(step.code)+' ('+step.label+')').join(', then ');
          cap.title+=' · '+lesson;
          cap.setAttribute('aria-label',cap.getAttribute('aria-label')+' · '+lesson);
        }
        if(code==='Space' && field)cap.removeAttribute('data-concealed');
        const geometryId=view==='play'?cap.dataset.command:savedSlots.get(source);
        cap.toggleAttribute('data-loadout-key',!!geometryId);
        if(geometryId){
          const b=placeKey(cap,profile,geometryId,code,bounds);
          if(b.dx||b.dy||['w','h'].some(axis=>Number.isFinite(entries[geometryId]?.[axis])))positioned=true;
          if(!isExpanded&&!b.visible)cap.setAttribute('data-concealed','');
        }
        if(!(code==='Space'&&field)&&!cap.hasAttribute('data-concealed')){
          if(nestedKey)childCount++;else mainCount++;
        }
        if(code==='Space' && field){
          fieldSlot.toggleAttribute('data-loadout-key',!!geometryId);
          if(geometryId)placeKey(fieldSlot,profile,geometryId,code,bounds);
        }
      }
      const cropped=small&&isExpanded&&!showAll&&!positioned&&!remapKeys;
      fitActions=cropped&&!writing;
      grid.toggleAttribute('data-letters',cropped&&writing);
      grid.toggleAttribute('data-query-row',fitActions&&!!field);
      grid.toggleAttribute('data-single-match',fitActions&&view==='search'&&displayed.length===1&&mainCount>=3&&mainCount<=4);
      // A finger may have lifted while the grid had no field keys.
      if(returningFromLayout)fieldEditor?.refreshKeys?.();
      drawWidgets(profile,bounds);
      positionBoard(bounds);
    }
    function firstChoice(){
      return [...activeTable].find(([,item])=>!item.disabled);
    }
    let querySegments;
    function typeKey(code) {
      searchField.focus({preventScroll:true});
      const start=searchField.selectionStart??query.length, end=searchField.selectionEnd??start;
      if(code==='CapsLock'){capsLock=!capsLock;caps.get(code).cap.setAttribute('aria-pressed',String(capsLock));return;}
      if(code==='ShiftLeft'||code==='ShiftRight'){
        shifted=!shifted;
        for(const id of ['ShiftLeft','ShiftRight'])caps.get(id).cap.setAttribute('aria-pressed',String(shifted));
        return;
      }
      if(code==='Enter'){finishSearch();return;}
      if(code==='Backspace'){
        if(start===0 && end===0)return;
        if(!querySegments&&win.Intl?.Segmenter)querySegments=new win.Intl.Segmenter(undefined,{granularity:'grapheme'});
        const from=start===end?(querySegments?.segment(query).containing(start-1)?.index??
          start-Array.from(query.slice(0,start)).at(-1).length):start;
        searchField.setRangeText('',from,end,'end');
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
    function activate(code,kind,dialogResult) {
      if(kind==='type'){typeKey(code);return;}
      if(kind==='tool'){toolTable.get(code)?.run();return;}
      const item=activeTable.get(code);
      if(view==='remap'){
        if(!remap.destination)pickRemap(code);
        else if(item&&!item.disabled)assignCommand(item,remap.destination);
        return;
      }
      if(!item||item.disabled)return;
      // A live dialog can reuse a field's index. Its original action checks that
      // the pressed control is still in the dialog before moving focus.
      if(dialogResult && dialogResult.label!==item.label)return;
      (dialogResult??item).run?.();
    }
    function press(code,kind,token) {
      if(held.has(token)||pending.has(token)||hud?.editing||trim&&win.MAXCommandBoard?.editing)return;
      const item=activeTable.get(code);
      if(kind==='key'&&view==='play'&&item?.down) {
        startHold(token,item);
        const opening=win.ObservationMap?.automatic || win.ObservationMap?.mode==='cinematic';
        if(opening&&['up','down','left','right','jump','dive'].includes(item.id.slice(5)))enteringSource=token;
        try{item.down(token);}finally{enteringSource=null;}
      } else {
        const dialogResult=kind==='key'&&view==='search'&&scopedSearch?item:null;
        pending.set(token,{code,kind,command:(kind==='tool'?toolTable.get(code):item)?.id,dialogResult});
      }
    }
    // A pressed menu key can be narrower than the caption. Borrow the
    // existing history strip until release, including cancelled touches.
    let legendToken=null;
    function clearLegend(){
      legendToken=null;
      delete trail.dataset.legend;
    }
    function finish(token,commit) {
      if(token===legendToken)clearLegend();
      const press=pending.get(token);
      pending.delete(token);release(token);
      if(hud?.editing||trim&&win.MAXCommandBoard?.editing)return;
      if(press&&commit&&press.command===(press.kind==='tool'?toolTable:activeTable).get(press.code)?.id)
        activate(press.code,press.kind,press.dialogResult);
    }
    // V5's selected caption belongs on the existing unbound Space cap; it
    // is presentation only, never a command, relocation, or new menu.
    function previewMenuKey(event){
      if(view!=='apps'||!revealKeys||!expanded())return;
      const space=caps.get('Space');
      if(!space||space.cap.hidden||space.cap.dataset.command||space.cap.hasAttribute('data-concealed'))return;
      const cap=event?.target?.closest?.('button[data-code]');
      const item=cap&&cap.dataset.code!=='Space'&&sourceOf(cap)===cap.dataset.code&&
        (cap.dataset.kind==='tool'?toolTable:activeTable).get(sourceOf(cap));
      space.name.textContent=item?.label||'';
    }
    panel.addEventListener('pointerover',previewMenuKey);
    panel.addEventListener('focusin',previewMenuKey);
    panel.addEventListener('pointerleave',()=>previewMenuKey());
    panel.addEventListener('focusout',()=>previewMenuKey());
    for(const host of [panel,widgets])host.addEventListener('pointerdown',e=>{
      const b=e.target.closest('button[data-code]');
      if(hud?.editing||!b||b.disabled||b.hidden||b.dataset.qkey||e.button!==0||host.hidden||b.hasAttribute('data-concealed'))return;
      e.preventDefault();
      try{host.setPointerCapture(e.pointerId);}catch{}
      const token='pointer:'+e.pointerId;
      const source=sourceOf(b);
      if(!trail.hidden&&b.dataset.kind!=='type'){
        const item=(b.dataset.kind==='tool'?toolTable:activeTable).get(source);
        if(item?.label){
          legendToken=token;
          trail.dataset.legend=b.querySelector('kbd').hidden?item.label:glyph(b.dataset.code)+' · '+item.label;
        }
      }
      press(source,b.dataset.kind,token);
      const contact=pending.get(token);
      if(contact)contact.cap=b;
    });
    win.addEventListener('pointerup',e=>{
      const token='pointer:'+e.pointerId, cmd=pending.get(token);
      // Commit a tap only if it ends on the same key, even after pointer capture.
      const end=cmd&&doc.elementFromPoint(e.clientX,e.clientY)?.closest?.('button[data-code]');
      finish(token,!!end && end===cmd.cap && !end.hidden && !end.disabled &&
        sourceOf(end)===cmd.code && end.dataset.kind===cmd.kind);
    });
    for(const type of ['pointercancel','lostpointercapture'])win.addEventListener(type,e=>finish('pointer:'+e.pointerId,false));
    for(const host of [panel,widgets])host.addEventListener('click',e=>{
      const b=e.target.closest('button[data-code]');
      if(hud?.editing||!b||b.hidden||b.disabled||b.dataset.qkey||e.detail!==0||e.pointerType||host.hidden||b.hasAttribute('data-concealed'))return;
      press(sourceOf(b),b.dataset.kind,'assistive');finish('assistive',true);
    });
    function ownsCode(code) {
      return !!activeTable.has(code) || (view==='play'&&currentItems.some(item=>item.code===code));
    }
    function keyEvent(e,down) {
      // Back belongs to the bumper. The active text editor owns Backspace.
      if(e.code==='Escape'||e.key==='Escape'||e.code==='Backspace'||e.key==='Backspace')return;
      const physicalCode=e.key==='~'?'Backquote':e.code;
      const token='key:'+physicalCode;
      const editing=e.target.matches?.('input,textarea,select,[contenteditable=true]');
      const code=physicalCode;
      if(hud.editing){
        if(code==='Backquote'&&!e.metaKey&&!e.altKey&&!e.ctrlKey&&!e.isComposing){
          e.preventDefault();e.stopImmediatePropagation();
          if(down&&!e.repeat){
            if(hud.arranging&&['field','page'].includes(view))hud.close();
            else {hud.close(false);returnFromMenu();}
          }
          return;
        }
        const placing=hud.arranging;
        const handled=down&&hud.keyEvent(e);
        if(handled||placing&&!e.metaKey&&!e.altKey&&!e.ctrlKey){
          const interactive=e.target.closest?.('.cb-placement')&&['Tab','Enter','Space'].includes(code);
          if(handled||!interactive)e.preventDefault();
          e.stopImmediatePropagation();
        }
        return;
      }
      if(!isActive())return;
      if(down && code==='F2' && e.altKey && !e.repeat){e.preventDefault();e.stopImmediatePropagation();openLayout();return;}
      if(hud.entries(loadout?.profile).keyboard?.removed)return;
      widgetImage=null;
      // A menu change can move a projected shortcut between keydown and keyup.
      // Release the original cap even if the new face assigns that letter elsewhere.
      if(down&&!e.repeat){
        const cap=rendered(code);
        if(cap&&sourceOf(cap)===code){physicalLights.set(physicalCode,cap);cap.setAttribute('data-physical','');}
      }else if(!down){
        const cap=physicalLights.get(physicalCode);
        physicalLights.delete(physicalCode);
        if(cap&&![...physicalLights.values()].includes(cap))cap.removeAttribute('data-physical');
      }
      for(const key of widgets.querySelectorAll('[data-code]'))if(sourceOf(key)===code)key.toggleAttribute('data-physical',down);
      if(!down&&(held.has(token)||pending.has(token))){
        e.preventDefault();e.stopImmediatePropagation();finish(token,true);return;
      }
      // A hidden loadout still has physical bindings. A suspended board has no active face.
      if(!down || !signature || e.metaKey || e.ctrlKey || e.isComposing)return;
      if((view!=='remap'||remap.destination) && (code==='Space'||code==='Enter') && e.target.closest?.('button,a[href]'))return;
      const tool=toolTable.get(code);
      if(view==='search'&&code==='Enter'&&(e.target===searchField||typingMode()&&!editing)){
        e.preventDefault();e.stopImmediatePropagation();
        if(!e.repeat)finishSearch();
        return;
      }
      if(editing&&!tool && !(view==='search'&&e.altKey)) {
        if(view==='layouts'&&e.target===layoutName&&code==='Enter'){
          e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)copyLayout();
        }
        else if(view==='remap' && remap.destination && e.target===bindSearch && (code==='Enter'||code==='ArrowDown') ||
                view==='search' && e.target===searchField && code==='ArrowDown'){
          e.preventDefault();e.stopImmediatePropagation();
          if(e.repeat)return;
          const first=firstChoice();
          if(!first)return;
          if(code==='Enter')activate(first[0],'key');
          else{
            if(typingMode())toggleTyping();
            rendered(first[0])?.focus({preventScroll:true});
          }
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
    if(!trim){
      win.addEventListener('keydown',e=>keyEvent(e,true),true);
      win.addEventListener('keyup',e=>keyEvent(e,false),true);
    }
    bindSearch.addEventListener('input',()=>{pageIndex=0;refresh(true);});
    searchField.addEventListener('input',()=>{query=searchField.value;searchFinished=false;pageIndex=0;refresh(true);});
    function suspend(){
      releaseOuterKey();
      leaveGridOrigin();menuReturn=null;
      forgetPath();
      page?.onClose?.();
      endField();clearChild();faceCodes.clear();painted.clear();
      if(scopedSearch){query=scopedSearch.previousQuery;scopedSearch=null;}
      if(expanded() && !panel.hidden)win.MAXBumper?.sync(gameContext(),false);
      // Keyup may go to another owner while this board is suspended.
      widgets.replaceChildren();hud.close(false);clearPhysical();view='play';full=false;page=null;remap=null;launcher=null;discovered=null;signature='';panel.hidden=true;onKeyboardChange?.(false);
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
    function clearPhysical(){
      hud?.cancelGesture();
      physicalLights.clear();widgetImage=null;
      for(const host of [panel,widgets]){
        for(const key of host.querySelectorAll('[data-physical]'))key.removeAttribute('data-physical');
      }
      releaseAll();
    }
    // A covered page must not refresh over the editor it just opened.
    const pageShowing=()=>view==='page'&&(!hud.editing||hud.arranging);
    function locateCommand(pageId,id){
      if(!pageShowing()||page.id!==pageId)return false;
      if(pageId==='plate-minimap')id=paneCommandId('page.plate-minimap',id);
      if(pageCount>1){
        const index=currentItems.filter(item=>!item.disabled).findIndex(item=>item.id===id);
        if(index>=0 && Math.floor(index/pageCapacity)!==pageIndex){pageIndex=Math.floor(index/pageCapacity);refresh(true);}
      }
      const located=[...activeTable].find(([,item])=>item.id===id);
      if(!located){announce('Command unavailable here');return false;}
      const [code,item]=located;
      if(item.choices)item.run();
      else {const cap=rendered(code);cap?.focus({preventScroll:true});announce(glyph(cap?.dataset.code||code)+' · '+item.label);}
      return true;
    }
    win.addEventListener('blur',clearPhysical);
    win.addEventListener('pagehide',clearPhysical);
    doc.addEventListener('visibilitychange',()=>{if(doc.hidden)clearPhysical();});
    // A transient crop borrows the real layout, painter, press tokens and
    // cancellation rules without replacing the current document keyboard.
    if(trim){
      const codes=Array.isArray(trim)?trim:[trim];
      panel.hidden=true;
      return {
        panel,
        show(value){
          const items=Array.isArray(value)?value:value?[value]:[];
          if(items.length>codes.length)throw Error('Too many commands for this keyboard.');
          if(codes.every((code,i)=>activeTable.get(code)===items[i]))return;
          clearPhysical();activeTable.clear();
          for(const [index,code] of codes.entries()){
            const item=items[index];
            if(item)activeTable.set(code,item);
            const key=caps.get(code);
            key.cap.hidden=!item;
            key.cap.style.setProperty('order',String(index));
            paintKey(code,item,'key',false);
          }
          grid.style.setProperty('--cb-columns',Math.min(8,activeTable.size));
          panel.hidden=!activeTable.size;
          if(panel.hidden)panel.remove();
          else if(panel.parentElement!==mount)mount.append(panel);
        }
      };
    }
    refresh();
    return {attach,setMount,bumperCommands,bumperInput,savedMotion,back,openFull,toggleKeys,toggleFull:()=>expanded()?close():openFull(),toggleMenu,openMenu:openApps,openApps,openSearch,openTasks,
      openRemap,openPage,openField,locateCommand,openLayout,openMapSize,close,refresh,suspend,ownsCode,releaseInputs:releaseAll,
      get widgetImage(){return currentWidgetImage();},
      get editingField(){return fieldEditor?.field||null;},
      get visible(){return expanded()&&!panel.hidden;},
      get pageId(){return pageShowing()?page.id:null;},
      get blocking(){return hud.editing||view!=='play';}};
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
    const handle={loadoutVisible:id=>loadout?.visible(id)??true};
    for(const action of ['setMount','openFull','toggleFull','toggleKeys','back','toggleMenu','openMenu','openApps','openSearch','openTasks','openRemap','openPage','openField','locateCommand','openLayout','openMapSize','close','refresh','suspend','ownsCode','releaseInputs'])
      handle[action]=(...args)=>invoke(action,...args);
    for(const name of ['visible','pageId','blocking','editingField','widgetImage'])
      Object.defineProperty(handle,name,{get:()=>connected()&&active()?shared.keyboard[name]:name==='pageId'?null:false});
    handle.refresh();
    return handle;
  }
  function spawnTrimmed(root,codes){
    const keys=Array.isArray(codes)?codes:[codes];
    if(!keys.length||new Set(keys).size!==keys.length||keys.some(code=>!layout.essentials.has(code)||code==='Backspace'))
      throw Error('A cropped action needs a letter or Space.');
    return createKeyboard({root},Array.isArray(codes)?codes.slice():codes);
  }
  window.MAXCommandBoard={create,spawnTrimmed,current(doc){
    const shared=keyboards.get(doc);
    return shared && shared.owner.isActive?.()!==false?shared.keyboard:null;
  },get editing(){return !!loadout?.editing();},loadoutVisible:id=>loadout?.visible(id)??true,
    loadoutBox:id=>loadout?.box(id),changeLoadout:(id,values,persist=true)=>loadout?.change(id,values,persist)};
})();
