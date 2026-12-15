/* One shell control group follows the active command board, including native dialogs. */
(() => {
  if (new URLSearchParams(location.search).get('view')==='program') return;
  const doc=document, host=doc.getElementById('shell-overlay') || doc.body;
  const make=(tag,cls,parent)=>{
    const node=doc.createElement(tag);
    if(cls)node.className=cls;
    if(tag==='button')node.type='button';
    parent?.append(node);
    return node;
  };
  const bar=doc.querySelector('.cave-bumper') || make('div','cave-bumper',host);
  bar.hidden=true;
  bar.setAttribute('role','group');
  bar.setAttribute('aria-label','Desktop controls');
  const edges=['left','right','top','bottom'];
  const docks=new Map(edges.map(edge=>[edge,make('div','bumper-edge bumper-'+edge,bar)]));
  const handle=make('button','bumper-handle',bar);
  const board=()=>window.MAXCommandBoard?.current(doc);
  const key='backup-strats.desktop-bumper.v1';
  const clamp=(value,min,max)=>Math.max(min,Math.min(value,max));
  let prefs;
  try{prefs=JSON.parse(localStorage.getItem(key));}catch{}
  if(!prefs || typeof prefs!=='object' || Array.isArray(prefs))prefs={};
  const save=()=>{try{localStorage.setItem(key,JSON.stringify(prefs));}catch{}};
  const orientation=()=>innerWidth<innerHeight?'portrait':'landscape';
  if(!prefs.positions){
    try{
      const old=JSON.parse(localStorage.getItem('backup-strats.cave-bumper.v1'));
      if(Array.isArray(old) && old.length===2 && old.every(Number.isFinite))prefs.positions={[orientation()]:old};
    }catch{}
  }
  let scope='',expanded=false,placement,automatic=false,drag=null,suppressedClick=false;
  let profile=null,bumperEntry={},entryOrientation;
  let fieldAtPress;
  const defaults=()=>({handle:'board.apps',slots:[{id:'back',command:'board.back',edge:'left',label:'Back'}],
    keyboardEdge:'right'});
  const setup=()=>prefs.layouts?.[scope] || defaults();
  const rememberLayout=value=>{(prefs.layouts ||= {})[scope]=value;save();render();restore();};
  const savedPosition=()=>prefs.positions?.[orientation()];
  const persistPosition=()=>{if(placement){(prefs.positions ||= {})[orientation()]=placement;save();}};
  const changed=()=>window.dispatchEvent(new Event('max:bumper-layout'));
  const barWidth=()=>bar.offsetWidth || parseFloat(bar.style.width) || Math.min(172,innerWidth);
  const barHeight=()=>bar.offsetHeight || parseFloat(bar.style.height) || Math.min(70,innerHeight);
  function move(left,top,free=false,fromDefault=false){
    automatic=fromDefault;
    const maxX=Math.max(0,innerWidth-barWidth()),maxY=Math.max(0,innerHeight-barHeight());
    if(!free){left=clamp(left,0,maxX);top=clamp(top,0,maxY);}
    bar.style.left=left+'px';bar.style.top=top+'px';
    placement=[left/Math.max(1,maxX),top/Math.max(1,maxY)];
    changed();
  }
  const worldKeyboard=()=>scope==='arcade'||scope==='world-proof-course';
  function restore(){
    if(bar.hidden)return;
    // Opening the World keyboard first must not strand QWERTY outside
    // the viewport. An explicit placement, even offscreen, still wins.
    const center=expanded && worldKeyboard();
    const chosen=(!automatic && placement) || savedPosition();
    const [x,y]=chosen || [center ? .5 : .035,.84];
    // A loadout owns its saved center. The shared edge position supplies only missing axes.
    const entry=entryOrientation===orientation()?bumperEntry:{};
    const width=barWidth(),height=barHeight();
    move(Number.isFinite(entry.x)?entry.x*innerWidth-width/2:x*Math.max(1,innerWidth-width),
      Number.isFinite(entry.y)?entry.y*innerHeight-height/2:y*Math.max(1,innerHeight-height),true,!chosen && !Number.isFinite(entry.x));
  }
  function show(x,y,lookTouch=false){
    if(bar.inert)return;
    bar.hidden=false;
    doc.body.classList.add('bumper-awake');
    if(!prefs.locked && Number.isFinite(x)){
      const left=x+bar.offsetWidth+10<=innerWidth?x+7:x-bar.offsetWidth-7;
      // A camera touch only locates the temporary World handle.
      // On expansion use the existing saved or centered keyboard anchor.
      move(left,y-bar.offsetHeight/2,false,lookTouch && worldKeyboard());
    }else restore();
  }
  function close(){
    if(doc.querySelector('dialog[open]') && board()?.visible)board().back();
    else board()?.close();
    bar.hidden=true;changed();
  }
  function setPinned(){
    prefs.locked=!prefs.locked;
    if(prefs.locked)persistPosition();
    save();updateButtons();
  }
  function dock(width,height){
    if(bar.hidden||bar.inert)return null;
    const bounds=bar.getBoundingClientRect();
    return {autoAbove:automatic && !Number.isFinite(bumperEntry.y) && worldKeyboard() && prefs.side!=='below',
      left:bounds.left+(bounds.width-width)/2,
      top:prefs.side==='below'?bounds.bottom:bounds.top-height};
  }
  function placeKeyboard(above){
    prefs.side=above?'above':'below';save();
    changed();updateButtons();
  }
  const icons={'board.apps':'☰','board.search':'⚲','board.back':'↶','board.keyboard':'⌨','board.tasks':'▤',
    'board.reformat':'⚙','play.up':'↑','play.left':'←','play.down':'↓','play.right':'→','play.jump':'⇧',
    'play.camera':'◉','app.camera':'◉','app.minimap':'◇','play.zoomIn':'+','play.zoomOut':'−','app.settings':'⚙'};
  function button(label,icon,cls,parent){
    const el=make('button','bumper-button '+cls,parent);
    el.setAttribute('aria-label',label);el.title=label;
    const mark=make('span','bumper-mark',el);
    mark.setAttribute('aria-hidden','true');mark.textContent=icon;
    return el;
  }
  function modalKeyboard(){
    if(!doc.querySelector('dialog[open]'))return false;
    doc.dispatchEvent(new Event('shellgamekeyboard'));return true;
  }
  function toggleKeyboard(){
    if(bar.inert)return;
    const field=fieldAtPress || doc.activeElement;
    fieldAtPress=null;
    const current=board();
    if(window.MAXCommandBoard?.editing || window.MAXCommandBoard?.loadoutBox('keyboard')?.removed){current?.toggleKeys();return;}
    if(current?.editingField){current.back();return;}
    if(window.MAXTouchDeck?.keyboard && !field?.matches?.('[aria-label="Search commands"]') &&
        field?.matches?.('textarea,input:not([type]),input[type=text],input[type=search],input[type=tel],input[type=url],input[type=email],input[type=password]') &&
        !field.disabled && !field.readOnly && field.isConnected && field.getClientRects().length){
      if(!field.dispatchEvent(new Event('shellfieldkeyboard',{bubbles:true,cancelable:true})))return;
      if(current?.openField(field))return;
    }
    if(modalKeyboard())return;
    if(current)current.toggleKeys();
    else doc.dispatchEvent(new Event('shellkeyboardtoggle',{cancelable:true}));
  }
  function run(command){
    if(bar.inert)return;
    if(command==='board.back' && !board() && doc.querySelector('dialog[open]')){
      doc.getElementById('close-panel')?.click();return;
    }
    if(command==='board.apps' && modalKeyboard())return;
    board()?.bumperInput(command,'bumper:tap','click');
  }
  let keyboard,pin,settings,up,down;
  // Demo uses the same bumper and nested Mouse action. Neither the temporary
  // face nor its position writes the saved World layout or shortcut binding.
  let tourHidden;
  function tourMouse(on){
    if(on){
      if(tourHidden!==undefined||bar.inert||!doc.getElementById('max-mouse'))return;
      tourHidden=bar.hidden;
      bar.hidden=false;
      bar.dataset.demoMouse='true';
    }else{
      if(tourHidden===undefined)return;
      if(drag?.tour)drag=null;
      bar.hidden=tourHidden;
      tourHidden=undefined;
      delete bar.dataset.demoMouse;
    }
    updateButtons();
  }
  function updateButtons(){
    if(!keyboard)return;
    const conf=setup();
    bar.dataset.locked=String(Boolean(prefs.locked));
    bar.dataset.expanded=String(expanded);
    handle.title=tourHidden!==undefined?'Mouse':(conf.handleLabel || 'Command menu')+(prefs.locked?'':' · Drag to move');
    handle.setAttribute('aria-label',handle.title);
    keyboard.setAttribute('aria-expanded',String(expanded));
    keyboard.setAttribute('aria-label',expanded?'Hide keyboard':'Open keyboard');
    keyboard.title=keyboard.getAttribute('aria-label');
    pin.title=prefs.locked?'Unpin bumper':'Pin bumper';
    pin.setAttribute('aria-label',pin.title);pin.setAttribute('aria-pressed',String(Boolean(prefs.locked)));
    pin.hidden=settings.hidden=!expanded || !!doc.querySelector('dialog[open]');
    const onTop=prefs.side!=='below';
    up.dataset.current=String(onTop);down.dataset.current=String(!onTop);
  }
  const heldSlots=new Map(),releasedSlots=new Map();
  function endSlot(id,cancelled){
    const slot=heldSlots.get(id);if(!slot)return;
    heldSlots.delete(id);
    // Only a completed contact may commit a pointer click on this shortcut.
    if(!cancelled && slot.owner===board())releasedSlots.set(slot.button,id);
    clearTimeout(slot.timer);slot.owner?.bumperInput(slot.command,slot.token,'release');
  }
  function endSlots(preserve){
    releasedSlots.clear();
    for(const [id,slot] of heldSlots)if(slot.token!==preserve)endSlot(id,true);
  }
  function attach(slot){
    const parent=docks.get(slot.edge)||docks.get('left');
    const icon=icons[slot.command]||slot.glyph||slot.label?.slice(0,2)||'•';
    const el=button(slot.label,icon,'bumper-shortcut',parent);
    el.dataset.command=slot.command;
    if(slot.id==='back')el.title=slot.label+' · Hold to close bumper';
    el.addEventListener('pointerdown',event=>{
      if(bar.inert || event.button!==0 || heldSlots.has(event.pointerId))return;
      releasedSlots.delete(el);
      const owner=board(),token='bumper:'+event.pointerId;
      const contact={owner,token,command:slot.command,button:el};
      heldSlots.set(event.pointerId,contact);
      el.setPointerCapture(event.pointerId);
      owner?.bumperInput(slot.command,token,'press');
      if(slot.id==='back')contact.timer=setTimeout(()=>{
        if(!heldSlots.has(event.pointerId))return;
        endSlot(event.pointerId,true);close();
      },560);
    });
    el.addEventListener('pointerup',event=>{
      endSlot(event.pointerId,doc.elementFromPoint(event.clientX,event.clientY)?.closest('button')!==el);
    });
    for(const event of ['pointercancel','lostpointercapture'])el.addEventListener(event,e=>endSlot(e.pointerId,true));
    el.addEventListener('click',event=>{
      if(event.detail || event.pointerType){
        if(!releasedSlots.has(el) || (event.pointerId!=null && releasedSlots.get(el)!==event.pointerId))return;
        releasedSlots.delete(el);
      }else{
        const owner=board();owner?.bumperInput(slot.command,'bumper:key','press');
        owner?.bumperInput(slot.command,'bumper:key','release');
      }
      run(slot.command);
    });
  }
  function render(){
    endSlots();
    const conf=setup();
    for(const edge of docks.values())edge.replaceChildren();
    const column=make('div','bumper-keyboard-group',docks.get(conf.keyboardEdge)||docks.get('right'));
    up=button('Keyboard above bumper','▴','bumper-arrow',column);
    keyboard=button('Open keyboard','⌨','bumper-keyboard',column);
    down=button('Keyboard below bumper','▾','bumper-arrow',column);
    up.addEventListener('click',()=>placeKeyboard(true));down.addEventListener('click',()=>placeKeyboard(false));
    keyboard.addEventListener('click',toggleKeyboard);
    keyboard.addEventListener('pointerdown',()=>{fieldAtPress=doc.activeElement;});
    for(const slot of conf.slots)attach(slot);
    pin=button('Pin bumper','⚑','bumper-pin',docks.get('top'));pin.addEventListener('click',setPinned);
    settings=button('Configure bumper','⚙','bumper-configure',docks.get('top'));settings.addEventListener('click',configure);
    updateButtons();
  }
  function configure(){
    const current=board();if(!current)return;
    const conf=setup(),commands=current.bumperCommands().filter(item=>!item.disabled);
    function edit(id,title){
      const stored=conf.slots.find(slot=>slot.id===id);
      const selected=id==='handle'?conf.handle:stored?.command||'board.search';
      let command=commands.find(item=>item.id===selected) || (stored && {id:stored.command,label:stored.label,glyph:stored.glyph});
      let edge=id==='keyboard'?conf.keyboardEdge:stored?.edge||'bottom';
      function saveSlot(){
        if(id==='keyboard')rememberLayout({...conf,keyboardEdge:edge});
        else if(id==='handle')rememberLayout({...conf,handle:command.id,handleLabel:command.label});
        else {
          const nextId=1+Math.max(0,...conf.slots.map(slot=>Number(slot.id.replace('slot-',''))||0));
          const slot={id:id==='new'?'slot-'+nextId:id,command:command.id,label:command.label,
            glyph:command.code?.replace(/^(Key|Digit)/,'')||command.glyph,edge};
          rememberLayout({...conf,slots:stored?conf.slots.map(old=>old.id===id?slot:old):[...conf.slots,slot]});
        }
        current.openApps();
      }
      function chooseCommand(){
        const choices=commands.filter(cmd=>id!=='handle'||(cmd.run && cmd.id.startsWith('board.') && cmd.id!=='board.back'));
        current.openPage({id:'bumper-command',title:'Command',back:showSlot,items:choices.map(cmd=>({
          id:cmd.id,label:cmd.label,pressed:cmd.id===command?.id,run:()=>{command=cmd;showSlot();}
        }))});
      }
      function chooseEdge(){
        current.openPage({id:'bumper-edge',title:'Edge',back:showSlot,items:edges.map(side=>({
          id:side,label:side[0].toUpperCase()+side.slice(1),pressed:edge===side,run:()=>{edge=side;showSlot();}
        }))});
      }
      function showSlot(){
        const items=[];
        if(id!=='keyboard')items.push({id:'bumper.command',label:'Command · '+(command?.label||'Choose'),run:chooseCommand});
        if(id!=='handle')items.push({id:'bumper.edge',label:'Edge · '+edge,run:chooseEdge});
        if(stored && id!=='back')items.push({id:'bumper.remove',label:'Remove shortcut',run:()=>{
          rememberLayout({...conf,slots:conf.slots.filter(slot=>slot.id!==id)});configure();
        }});
        items.push({id:'bumper.save',label:'Save',code:'Enter',disabled:id!=='keyboard'&&!command,run:saveSlot});
        current.openPage({id:'bumper-slot-'+id,title,back:configure,items});
      }
      showSlot();
    }
    const slots=[['handle','Handle'],['keyboard','Keyboard'],...conf.slots.map(slot=>[slot.id,slot.label]),['new','Add shortcut']];
    current.openPage({id:'bumper-setup',title:'Configure bumper',back:()=>current.openApps(),items:[
      ...slots.map(([id,label])=>({id:'bumper.slot.'+id,label,run:()=>edit(id,label)})),
      {id:'bumper.pin',label:prefs.locked?'Unpin bumper':'Pin bumper',run:()=>{setPinned();configure();}},
      {id:'bumper.close',label:'Close bumper',run:close}
    ]});
  }
  function sync(context,open){
    const id=context.id==='course'?context.inputContext?.split(':')[0]||context.id:
      context.inputContext?.startsWith('hollow-soul:')?'hollow-soul':context.id;
    const newProfile=id!==scope,opening=open&&!expanded;
    scope=id;expanded=open;
    if(newProfile)render();else updateButtons();
    if(open && bar.hidden)show();
    // A collapsed bar at the automatic edge is not a saved keyboard anchor.
    else if(newProfile || (opening && automatic))restore();
  }
  function saveBumperPosition(){
    persistPosition();
    const {x,y}=box();
    window.MAXCommandBoard?.changeLoadout('bumper',{x,y});
  }
  function beginDrag(event,panel){
    const detached=panel && (bar.hidden || bar.inert);
    if(event.button!==0 || drag || (!detached && prefs.locked))return;
    const bounds=(detached?panel:bar).getBoundingClientRect();
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,left:bounds.left,top:bounds.top,
      panel,detached,moved:false,virtual:event.isTrusted===false};
    // The trackpad forwards events with the same pointer ID as its physical contact.
    if(!drag.virtual)(panel || handle).setPointerCapture(event.pointerId);
  }
  handle.addEventListener('pointerdown',event=>{
    if(bar.inert || drag || event.button!==0)return;
    suppressedClick=false;
    if(tourHidden===undefined)beginDrag(event,null);
    else if(event.pointerType==='touch'&&event.isTrusted&&event.isPrimary!==false){
      // A captured tap in WebView2 can end without a compatibility click.
      // Own the direct tap through release. The pad forwards its own click.
      suppressedClick=true;
      drag={id:event.pointerId,tour:true,virtual:false,x:event.clientX,y:event.clientY,moved:false};
      handle.setPointerCapture(event.pointerId);
    }
  });
  function moveDrag(event){
    if(drag?.id!==event.pointerId || drag.virtual!==(event.isTrusted===false) || (!drag.tour && !drag.detached && prefs.locked))return;
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    if(!drag.moved && Math.hypot(dx,dy)<4)return;
    drag.moved=true;
    if(drag.tour)return;
    if(drag.detached){
      const panel=drag.panel,mount=panel.parentElement.getBoundingClientRect();
      panel.style.left=(drag.left+dx-mount.left)+'px';
      panel.style.top=(drag.top+dy-mount.top)+'px';
    }else move(drag.left+dx,drag.top+dy,Boolean(drag.panel));
  }
  function finishDrag(event){
    if(drag?.id!==event.pointerId || drag.virtual!==(event.isTrusted===false))return;
    const {panel,detached,moved,tour}=drag;
    drag=null;
    if(tour){
      if(!moved && event.type==='pointerup' && tourHidden!==undefined && !bar.hidden && !bar.inert &&
          doc.elementFromPoint(event.clientX,event.clientY)?.closest('button')===handle)activateHandle();
      return;
    }
    if(!panel)suppressedClick=moved || event.type!=='pointerup';
    if(!moved)return;
    if(detached){
      const mount=panel.parentElement,bounds=panel.getBoundingClientRect(),origin=mount.getBoundingClientRect();
      window.MAXCommandBoard.changeLoadout('keyboard',{x:(bounds.left+bounds.width/2-origin.left)/mount.clientWidth,
        y:(bounds.top+bounds.height/2-origin.top)/mount.clientHeight});
    }else saveBumperPosition();
  }
  handle.addEventListener('pointermove',moveDrag);
  for(const type of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(type,finishDrag);
  doc.addEventListener('pointermove',event=>{if(drag?.panel)moveDrag(event);},true);
  for(const type of ['pointerup','pointercancel','lostpointercapture'])
    doc.addEventListener(type,event=>{
      if(drag?.panel && (type!=='lostpointercapture' || event.target===drag.panel))finishDrag(event);
    },true);
  function visibleKeys(panel){
    return Array.from(panel.querySelectorAll('.cb-key')).filter(cap=>!cap.hidden && !cap.hasAttribute('data-concealed'));
  }
  function keyOverlaps(keys,left,top,right,bottom){
    for(const cap of keys){
      const r=cap.getBoundingClientRect();
      if(r.width>0 && r.height>0 && r.right>left && r.left<right && r.bottom>top && r.top<bottom)return true;
    }
    return false;
  }
  function recoverAt(x,y){
    const outside=el=>{
      const r=el.getBoundingClientRect();
      return r.right<=0 || r.left>=innerWidth || r.bottom<=0 || r.top>=innerHeight;
    };
    if(!bar.hidden && !bar.inert && !outside(bar))return false;
    const panel=doc.querySelector('.command-board');
    const keys=panel && !panel.hidden?visibleKeys(panel):[];
    if(keyOverlaps(keys,0,0,innerWidth,innerHeight))return false;
    if(bar.inert){
      if(!keys.length)return false;
      const mount=panel.parentElement,origin=mount.getBoundingClientRect();
      window.MAXCommandBoard.changeLoadout('keyboard',{x:(x-origin.left)/mount.clientWidth,y:(y-origin.top)/mount.clientHeight});
    }else{
      if(bar.hidden)return false;
      move(x-bar.offsetWidth/2,y-bar.offsetHeight/2);
      saveBumperPosition();
    }
    return true;
  }
  handle.addEventListener('click',event=>{
    if(suppressedClick && event.detail){suppressedClick=false;return;}
    activateHandle();
  });
  function activateHandle(){
    // A discovered page entry only opens Settings at the matching item.
    // Use the action already dispatched by Settings > Mouse and the trackpad.
    if(tourHidden!==undefined)window.dispatchEvent(new Event('max:toggle-pointer'));
    else run(setup().handle);
  }
  let wakePointer=null;
  doc.addEventListener('pointerdown',event=>{
    wakePointer=null;
    if(event.button!==0 || doc.pointerLockElement || event.target.closest('.cb-layout-editor,.cb-widgets') ||
        event.target.closest('#immersion-prompt') ||
        event.target.closest('#live-car-entry'))return;
    const lookSurface=event.target.id==='scene' || event.target.id==='map-look' ||
      !!event.target.closest('.plate-world-fallback');
    const lookTouch=lookSurface && event.pointerType==='touch';
    const lookDrag=lookTouch || (lookSurface && event.pointerType==='mouse');
    // A first touch can also start on Go here or Stand watch. Keep the
    // press with its owner. Show the existing Mouse handle before aiming.
    if(event.target.closest('#plate[data-demo],.command-board[data-tour]')){
      if(event.pointerType==='touch'){
        if(lookTouch && tourHidden===undefined)wakePointer={id:event.pointerId,lookDrag};
        tourMouse(true);
      }
      return;
    }
    let panel=event.target.closest('.command-board');
    const control=event.target.closest('button,a,input,textarea,select,label,[contenteditable=true]');
    if(!lookTouch && !panel && !control && !event.target.closest('dialog')){
      const hud=doc.querySelector('.command-board'),{clientX:x,clientY:y}=event;
      // Keep empty gameplay space interactive. Only the rim around a painted key can start a drag.
      if(hud && !hud.hidden && hud.hasAttribute('data-hud') && keyOverlaps(visibleKeys(hud),x-5,y-5,x+5,y+5))panel=hud;
    }
    if(panel && !panel.hidden && !window.MAXCommandBoard?.editing){
      if(!control || (control.disabled && control.matches('.cb-key'))){
        beginDrag(event,panel);
        if(drag?.id===event.pointerId){event.preventDefault();event.stopImmediatePropagation();}
      }
      return;
    }
    if(doc.body.classList.contains('paused'))return;
    if(!(bar.hidden && !bar.inert)){
      if(control || event.target.closest('dialog') || !recoverAt(event.clientX,event.clientY))return;
    }else show(event.clientX,event.clientY,lookTouch);
    if(control || event.target.closest('dialog'))return;
    // Keep a camera drag intact through release. A compatibility click can
    // be retargeted to a newly revealed button after capture is lost.
    wakePointer={id:event.pointerId,lookDrag};
    event.preventDefault();
    if(!lookDrag)event.stopImmediatePropagation();
  },true);
  doc.addEventListener('pointerup',event=>{
    if(wakePointer && !wakePointer.lookDrag && wakePointer.id===event.pointerId){event.preventDefault();event.stopImmediatePropagation();}
  },true);
  doc.addEventListener('click',event=>{
    if(wakePointer!==null && event.detail && (event.pointerId===undefined || event.pointerId===wakePointer.id)){
      wakePointer=null;event.preventDefault();event.stopImmediatePropagation();
    }
  },true);
  doc.addEventListener('keydown',event=>{
    if(event.code==='KeyB' && event.altKey && !event.repeat && !event.ctrlKey && !event.metaKey){
      event.preventDefault();
      if(recoverAt(innerWidth/2,innerHeight/2))return;
      if(bar.hidden){show();handle.focus({preventScroll:true});}else close();
    }
  },true);
  window.addEventListener('max:toggle-bumper-lock',()=>{if(bar.hidden)show();setPinned();});
  window.addEventListener('resize',()=>{
    placement=savedPosition()||placement;
    if(entryOrientation===orientation())sizeBumper(bumperEntry);
    restore();updateButtons();
  });
  window.addEventListener('blur',()=>{endSlots();drag=null;wakePointer=null;});
  doc.addEventListener('visibilitychange',()=>{if(doc.hidden){endSlots();drag=null;wakePointer=null;}});
  doc.addEventListener('shellstatechange',()=>{endSlots();drag=null;updateButtons();});
  function box(forProfile=profile){
    const current=forProfile===profile;
    const width=current?barWidth():Math.min(172,innerWidth);
    const height=current?barHeight():Math.min(70,innerHeight);
    const [x,y]=current && placement || savedPosition() || [.035,.84];
    return {x:(width/2+x*Math.max(1,innerWidth-width))/innerWidth,y:(height/2+y*Math.max(1,innerHeight-height))/innerHeight,
      w:width/innerWidth,h:height/innerHeight};
  }
  function sizeBumper(entry){
    bar.style.width=Number.isFinite(entry.w)?entry.w*innerWidth+'px':'';
    bar.style.height=Number.isFinite(entry.h)?entry.h*innerHeight+'px':'';
  }
  function applyLoadout(next,entry){
    const switched=profile!==next,rotated=entryOrientation!==orientation();
    if(!switched && !rotated && ['x','y','w','h','removed','visible'].every(key=>bumperEntry[key]===entry[key]))return;
    profile=next;bumperEntry={...entry};entryOrientation=orientation();
    if(switched){drag=null;placement=savedPosition();}
    if(bar.inert){endSlots();if(!drag?.detached)drag=null;}
    sizeBumper(entry);
    if(switched || rotated || Number.isFinite(entry.x) || Number.isFinite(entry.y))restore();
  }
  window.MAXBumper={dock,sync,tourMouse,configure,applyLoadout,box,cancelShortcuts:endSlots,get keyboardBelow(){return prefs.side==='below';}};
  render();
  board()?.refresh(true);
  doc.body.classList.add('bumper-shell-ready');
})();
