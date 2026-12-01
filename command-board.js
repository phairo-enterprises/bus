/* Shared pointer and physical-key dispatch for the integrated MAX game. */
(() => {
  const letterCode = letter => 'Key'+letter.toUpperCase();
  const digitCode = digit => 'Digit'+digit;
  const alphaRows = ['QWERTYUIOP','ASDFGHJKL','ZXCVBNM'].map(row=>Array.from(row,letterCode));
  const digits = Array.from('1234567890',digitCode);
  const rows = [digits,...alphaRows,['ShiftLeft','Space','Enter','ArrowLeft','ArrowDown','ArrowUp','ArrowRight']];
  const slots = [...alphaRows.flat(),...digits,'Space','ShiftLeft','Enter','ArrowLeft','ArrowDown','ArrowUp','ArrowRight'];
  const slotSet = new Set(slots);
  const menuSlots = [...alphaRows.flatMap(row=>row.slice(0,5)),...alphaRows.flatMap(row=>row.slice(5)),...slots.slice(alphaRows.flat().length)];
  const symbols = {Space:'Space',ShiftLeft:'Shift',Enter:'Enter',ArrowLeft:'\u2190',ArrowDown:'\u2193',ArrowUp:'\u2191',ArrowRight:'\u2192',Backspace:'Bksp'};
  const glyph = code => symbols[code] || code.replace(/^(Key|Digit)/,'');
  const movementSlots = {launch:'Enter', up:'KeyW',down:'KeyS',left:'KeyA',right:'KeyD',use:'KeyE',
    warp:'KeyT',jump:'Space',dash:'ShiftLeft',previous:'ArrowLeft',next:'ArrowRight',camera:'KeyC'};
  const shortGlyph = {Space:'\u2423',ShiftLeft:'\u21e7',Enter:'\u21b5',Backspace:'\u232b'};
  const shortCaption = {up:'\u2191',down:'\u2193',left:'\u2190',right:'\u2192',warp:'Warp',jump:'\u2912',launch:'Go',use:'Use'};
  const captions = {up:'Forward',down:'Back',left:'Left',right:'Right',warp:'Warp forward',jump:'Jump',dash:'Dash',use:'Use',launch:'Start'};
  const directionalCommands=new Set(['play.up','play.down','play.left','play.right']);
  function create({root,canvas,readContext,actions,apps=[],tasks,isActive=()=>true,onKeyboardChange,
    openSettings,useTouchDirections=()=>false,canDispatch=()=>true}) {
    const doc = root.ownerDocument, win = doc.defaultView;
    const createElement = (tag,cls) => Object.assign(doc.createElement(tag),{className:cls});
    const storageKey = 'max.command-board.v1';
    let prefs;
    try { prefs=JSON.parse(win.localStorage.getItem(storageKey)); } catch {}
    if (!prefs || typeof prefs!=='object') prefs={};
    function save() { try {win.localStorage.setItem(storageKey,JSON.stringify(prefs));} catch {} }
    const panel=createElement('section','command-board');
    panel.setAttribute('aria-label','Command keyboard');
    const head=createElement('div','cb-head');
    const title=createElement('strong','cb-title');
    const location=createElement('span','cb-location');
    const description=createElement('div','cb-description');
    const fieldSlot=createElement('div','cb-field');
    const grid=createElement('div','cb-grid');
    const tools=createElement('div','cb-tools');
    const typing=createElement('div','cb-typing');
    const feedback=createElement('div','cb-feedback');
    feedback.setAttribute('role','status');
    head.append(title,location);
    panel.append(head,description,fieldSlot,grid,tools,typing,feedback);
    root.append(panel);
    let view='play', full=false, page=null, remap=null, closeTaskMode=false;
    let signature='', activeTable=new Map(), toolTable=new Map(), currentItems=[], currentScope='';
    let searchStarted=false, query='', lastContext='';
    let launcher=null, feedbackTimer;
    const held=new Map(), pending=new Map(), externalTasks=()=>typeof tasks==='function'?tasks():tasks||[];
    const searchField=createElement('input','cb-search');
    searchField.type='search';searchField.placeholder='Search apps and commands';searchField.autocomplete='off';
    searchField.setAttribute('aria-label','Search apps and commands');
    const builtin=(id,label,run,code)=>({id,label,run,code});
    const appList=()=>typeof apps==='function'?apps():apps;
    const tool=(id,label,run,code)=>builtin('board.'+id,label,run,code);
    const gameContext=()=>readContext()||{id:'game',keys:[]};
    const expanded=()=>view!=='play'||full;
    function announce(message) {
      win.clearTimeout(feedbackTimer);
      feedback.textContent=message;
      positionBoard();
      feedbackTimer=win.setTimeout(()=>{feedback.textContent='';positionBoard();},4000);
    }
    function keyLayout(items,scope) {
      const assigned=new Map(), used=new Set();
      const choices=prefs.layouts?.[scope];
      function reserve(item,code) {
        if(!slotSet.has(code)||assigned.has(code)||used.has(item.id))return;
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
      if(view==='play')return {scope:'play.'+context.id,title:full?'Game keyboard':'Game keys',items:[...navigation(),...movement(context)]};
      if(view==='apps')return {scope:'apps',title:'Apps',items:[...applicationItems(),tool('search','Search',openSearch),tool('tasks','Task manager',openTasks)]};
      if(view==='page')return {scope:'page.'+page.id,title:page.title,description:page.description,field:page.field,items:page.items};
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
      const selected=remap.selected;
      return {scope:'remap',title:selected?'Choose destination key':'Choose command to move',
        description:selected ? 'Choose a new key for '+selected.item.label+'. An occupied key swaps with '+glyph(selected.code)+'.'
          : 'Press or tap the current key for the command you want to move.',
        items:selected?[]:[...remap.table.values()]};
    }
    function openRemap() {
      if(view==='remap')return;
      remap={previous:view,scope:currentScope,label:title.textContent,table:new Map(activeTable),selected:null};
      setView('remap');
    }
    function endRemap() {
      const previous=remap.previous;
      remap=null;setView(previous);
    }
    function pickRemap(code) {
      if(!remap.selected) {
        const source=remap.table.get(code);
        if(!source)return;
        remap.selected={code,item:source};refresh(true);return;
      }
      const {code:oldCode,item}=remap.selected;
      // Persist the entire ordering, so intervening defaults keep their positions.
      const layout={...prefs.layouts?.[remap.scope],...Object.fromEntries([...remap.table].map(([key,entry])=>[entry.id,key]))};
      const displaced=remap.table.get(code);
      if(displaced)layout[displaced.id]=oldCode;
      else for(const id of Object.keys(layout))if(layout[id]===code && id!==item.id)layout[id]=oldCode;
      layout[item.id]=code;
      (prefs.layouts ||= {})[remap.scope]=layout;
      save();endRemap();
      announce(item.label+' → '+glyph(code)+(displaced && displaced.id!==item.id?' · '+displaced.label+' → '+glyph(oldCode):''));
    }
    function back() {
      if(view==='remap') {endRemap();return;}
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
    function button(code,item,kind) {
      const key=createElement('button','cb-key');
      key.type='button';key.dataset.code=code;key.dataset.kind=kind;
      if(item)key.dataset.command=item.id;
      const legend=createElement('kbd','');legend.textContent=glyph(code);
      if(shortGlyph[code])legend.dataset.short=shortGlyph[code];
      const name=createElement('span','cb-key-name');
      name.textContent=item?.label||'';
      if(item?.id.startsWith('play.'))name.dataset.short=shortCaption[item.id.slice(5)]||item.label;
      if(item?.id==='board.search')name.dataset.short='Find';
      key.append(legend,name);key.toggleAttribute('data-bound',!!item || view==='remap');
      key.setAttribute('aria-label',glyph(code)+(item?' · '+(item.title||item.label):''));
      if(item?.title)key.title=item.title;
      if(typeof item?.pressed==='boolean')key.setAttribute('aria-pressed',String(item.pressed));
      if(view==='remap' && remap.selected?.code===code)key.setAttribute('aria-pressed','true');
      if(item && [...held.values()].some(other=>other.id===item.id))key.dataset.held='';
      if(!item && kind!=='type' && !(view==='remap'&&remap.selected))key.disabled=true;
      if(kind==='type')key.setAttribute('aria-label','Type '+glyph(code));
      return key;
    }
    function utilities() {
      const list=[];
      if(view!=='play' || full)list.push(tool('back',view==='remap'?'Cancel':'Back',back,'Backspace'));
      else if(openSettings && !activeTable.has('KeyM'))list.push(tool('settings','Settings',openSettings,'KeyM'));
      if(view!=='remap' && activeTable.size && (expanded() || !useTouchDirections()))list.push(tool('remap','Remap keys',openRemap,'F2'));
      if(view==='search')list.push(tool('typing',prefs.typing!==false?'Hide typing keys':'Show typing keys',toggleTyping,'F3'));
      if(view==='play'&&full)list.push(tool('tasks','Tasks',openTasks,'F4'));
      return list;
    }
    function renderTyping() {
      typing.replaceChildren();
      typing.hidden=view!=='search'||prefs.typing===false;
      if(typing.hidden)return;
      typing.setAttribute('aria-label','Typing keyboard');
      for(const keys of [...alphaRows,['Space','Backspace','Enter']]){
        const row=createElement('div','cb-type-row');
        for(const code of keys)row.append(button(code,null,'type'));
        typing.append(row);
      }
    }
    const orientation=()=>win.innerWidth<win.innerHeight?'portrait':'landscape';
    function layoutPrefs(){return prefs.board?.[orientation()]||{};}
    function positionBoard() {
      if(panel.hidden)return;
      const pref=layoutPrefs();
      panel.dataset.size=pref.size||'normal';
      const width=root.clientWidth||win.innerWidth, height=root.clientHeight||win.innerHeight;
      const wide=width>=900 && width>height;
      const baseX=expanded() && wide ? 0 : .5;
      const x=pref.x ?? baseX, y=pref.y ?? 1;
      const bounds=root.getBoundingClientRect();
      const bumper=doc.querySelector('.cave-bumper');
      const bar=bumper?.getBoundingClientRect();
      let top=6, bottom=6;
      if(bar?.height>0) {
        if(bar.bottom-bounds.top<height*.35)top=Math.max(top,bar.bottom-bounds.top+4);
        else if(bar.top-bounds.top>height*.65)bottom=Math.max(bottom,bounds.bottom-bar.top+4);
      }
      panel.style.maxHeight=Math.max(40,height-top-bottom)+'px';
      const maxLeft=Math.max(6,width-panel.offsetWidth-6), maxTop=Math.max(top,height-panel.offsetHeight-bottom);
      panel.style.left=Math.round(6+x*(maxLeft-6))+'px';
      panel.style.top=Math.round(top+y*(maxTop-top))+'px';
      panel.style.bottom='auto';
      panel.style.transform='none';
    }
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
      const placement=(pref.x==null?'Automatic':['Left','Centre','Right'][pref.x*2])+' / '+['Top','Middle','Bottom'][(pref.y??1)*2];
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
    win.addEventListener('resize',()=>{refresh(true);positionBoard();});
    if(win.ResizeObserver)new win.ResizeObserver(positionBoard).observe(panel);
    function refresh(force=false) {
      const context=gameContext();
      if(!isActive()||context.blocked) {
        if(!panel.hidden){releaseAll();panel.hidden=true;onKeyboardChange?.(false);}
        signature='';return;
      }
      const touchDirections=view==='play' && !full && useTouchDirections();
      const contextKey=context.id+'|'+context.keys.join(',')+'|'+touchDirections;
      if(view==='play' && !force && signature && !panel.hidden && contextKey===lastContext)return;
      lastContext=contextKey;
      const face=readFace(context);
      const table=view==='remap'?remap.table:keyLayout(face.items,face.scope);
      const sig=JSON.stringify([view,full,face.scope,face.title,face.description,!!remap?.selected,prefs.typing,touchDirections,Array.from(table,([k,v])=>[k,v.id,v.label])]);
      // Registered pages may refresh their closures even when their visual state is identical.
      activeTable=table;currentItems=face.items;currentScope=face.scope;
      if(held.size){
        const available=new Set(face.items.map(item=>item.id));
        for(const [token,item] of held)if(!available.has(item.id))release(token);
      }
      if(signature===sig && !force && !panel.hidden)return;
      signature=sig; panel.hidden=false;
      const isExpanded=expanded();
      onKeyboardChange?.(isExpanded);
      panel.dataset.view=view;
      panel.toggleAttribute('data-touch-directions',touchDirections);
      panel.classList.toggle('cb-expanded',isExpanded);
      const showAll=(view==='play'&&full)||view==='remap';
      title.textContent=face.title;
      location.textContent=view==='remap'?remap.label:view==='page'&&launcher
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
      grid.replaceChildren();
      const displayTable=touchDirections ? new Map([...table].filter(([,item])=>!directionalCommands.has(item.id))) : table;
      const columnCount = showAll ? 10 : Math.max(1,...rows.map(codes=>codes.findLastIndex(code=>displayTable.has(code))+1));
      grid.style.setProperty('--cb-columns',columnCount);
      for(const codes of rows) {
        const has=codes.some(code=>displayTable.has(code));
        if(!showAll&&!has)continue;
        const row=createElement('div','cb-row');
        const last=showAll?codes.length-1:codes.findLastIndex(code=>displayTable.has(code));
        for(const [index,code] of codes.entries()) {
          if(index>last)break;
          const item=displayTable.get(code);
          if(!showAll&&!item) {
            if(touchDirections) continue;
            const space=createElement('span','cb-gap');
            row.append(space);
          } else row.append(button(code,item,'key'));
        }
        grid.append(row);
      }
      toolTable=new Map(utilities().map(item=>[item.code,item]));
      tools.replaceChildren(...[...toolTable].map(([code,item])=>button(code,item,'tool')));
      renderTyping();positionBoard();
    }
    function typeKey(code) {
      searchField.focus({preventScroll:true});
      const start=searchField.selectionStart??query.length, end=searchField.selectionEnd??start;
      if(code==='Enter'){[...activeTable.values()][0]?.run?.();return;}
      if(code==='Backspace'){
        const previous=Array.from(query.slice(0,start)).at(-1);
        searchField.setRangeText('',start===end?Math.max(0,start-(previous?.length||0)):start,end,'end');
      }else searchField.setRangeText(code==='Space'?' ':glyph(code).toLowerCase(),start,end,'end');
      searchField.dispatchEvent(new Event('input',{bubbles:true}));
    }
    function activate(code,kind) {
      if(kind==='type'){typeKey(code);return;}
      if(kind==='tool'){toolTable.get(code)?.run();return;}
      if(view==='remap'){pickRemap(code);return;}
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
      if(!down||panel.hidden||!isActive()||!canDispatch()||e.metaKey||e.ctrlKey||e.isComposing)return;
      if(view!=='remap' && (code==='Space'||code==='Enter') && panel.contains(e.target) && e.target.closest?.('button'))return;
      const editing=e.target.matches?.('input,textarea,select,[contenteditable=true]');
      const tool=toolTable.get(code);
      if(editing&&(!tool||code==='Backspace'||code==='KeyM') && !(view==='search'&&e.altKey)) {
        if(view==='search'&&code==='Enter'&&e.target===searchField){e.preventDefault();e.stopImmediatePropagation();activeTable.values().next().value?.run?.();}
        else if(view==='search'&&code==='ArrowDown'&&e.target===searchField){
          e.preventDefault();e.stopImmediatePropagation();grid.querySelector('button:not(:disabled)')?.focus();
        }
        return;
      }
      if(e.altKey&&view!=='search')return;
      if(!tool && view!=='remap' && !ownsCode(code))return;
      if(view==='remap'&&!tool&&!slotSet.has(code))return;
      e.preventDefault();e.stopImmediatePropagation();
      if(e.repeat)return;
      const kind=tool?'tool':'key';
      press(code,kind,token);
      if(!held.has(token)) finish(token,true);
    }
    win.addEventListener('keydown',e=>keyEvent(e,true),true);
    win.addEventListener('keyup',e=>keyEvent(e,false),true);
    searchField.addEventListener('input',()=>{query=searchField.value;refresh(true);});
    function suspend(){
      releaseAll();view='play';full=false;page=null;signature='';panel.hidden=true;onKeyboardChange?.(false);
    }
    win.addEventListener('blur',releaseAll);
    win.addEventListener('pagehide',releaseAll);
    doc.addEventListener('visibilitychange',()=>{if(doc.hidden)releaseAll();});
    refresh();
    return {openFull,toggleFull:()=>expanded()?close():openFull(),openMenu:openApps,openApps,openSearch,openTasks,
      openRemap,openPage,openLayout,openMapSize,close,refresh,suspend,ownsCode,
      get visible(){return expanded()&&!panel.hidden;},
      get pageId(){return view==='page'?page.id:null;},
      get blocking(){return view!=='play';}};
  }
  window.MAXCommandBoard={create};
})();
