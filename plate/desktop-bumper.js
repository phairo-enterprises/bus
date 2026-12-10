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
  let scope='',expanded=false,placement,drag=null,suppressedClick=false;
  let profile=null,bumperEntry={};
  let fieldAtPress;
  const defaults=()=>({handle:'board.apps',slots:[{id:'back',command:'board.back',edge:'left',label:'Back'}],
    keyboardEdge:'right'});
  const setup=()=>prefs.layouts?.[scope] || defaults();
  const rememberLayout=value=>{(prefs.layouts ||= {})[scope]=value;save();render();restore();};
  const savedPosition=()=>prefs.positions?.[orientation()];
  const persistPosition=()=>{if(placement){(prefs.positions ||= {})[orientation()]=placement;save();}};
  const changed=()=>window.dispatchEvent(new Event('max:bumper-layout'));
  function move(left,top){
    const maxX=Math.max(0,innerWidth-bar.offsetWidth),maxY=Math.max(0,innerHeight-bar.offsetHeight);
    left=clamp(left,0,maxX);top=clamp(top,0,maxY);
    bar.style.left=left+'px';bar.style.top=top+'px';
    placement=[left/Math.max(1,maxX),top/Math.max(1,maxY)];
    changed();
  }
  function restore(){
    if(bar.hidden)return;
    const [x,y]=placement || savedPosition() || [.035,.84];
    move(x*(innerWidth-bar.offsetWidth),y*(innerHeight-bar.offsetHeight));
  }
  function show(x,y){
    if(bar.inert)return;
    bar.hidden=false;
    doc.body.classList.add('bumper-awake');
    if(!prefs.locked && Number.isFinite(x)){
      const left=x+bar.offsetWidth+10<=innerWidth?x+7:x-bar.offsetWidth-7;
      move(left,y-bar.offsetHeight/2);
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
    const bounds=bar.getBoundingClientRect(),margin=4;
    const above=Math.max(0,bounds.top-margin),below=Math.max(0,innerHeight-bounds.bottom-margin);
    let onTop=prefs.side?prefs.side==='above':above>=below;
    if((onTop?above:below)<Math.min(height,96) && (onTop?below:above)>(onTop?above:below))onTop=!onTop;
    width=Math.min(Math.max(140,width),innerWidth-2*margin);
    return {above:onTop,width,height:Math.max(1,Math.min(height,onTop?above:below)),
      left:clamp(bounds.left+(bounds.width-width)/2,margin,innerWidth-width-margin),
      top:onTop?bounds.top:bounds.bottom};
  }
  function placeKeyboard(above){
    prefs.side=above?'above':'below';save();
    // An explicit side change at an edge also makes room for the requested keyboard.
    const b=bar.getBoundingClientRect(),space=above?b.top:innerHeight-b.bottom;
    const room=Math.min(248,Math.max(1,innerHeight-bar.offsetHeight-8),innerHeight*.44);
    if(space<room+4){
      move(b.left,above?room+4:innerHeight-bar.offsetHeight-room-4);
      if(prefs.locked)persistPosition();
    }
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
  function updateButtons(){
    if(!keyboard)return;
    const conf=setup();
    bar.dataset.locked=String(Boolean(prefs.locked));
    bar.dataset.expanded=String(expanded);
    handle.title=(conf.handleLabel || 'Command menu')+(prefs.locked?'':' · Drag to move');
    handle.setAttribute('aria-label',handle.title);
    keyboard.setAttribute('aria-expanded',String(expanded));
    keyboard.setAttribute('aria-label',expanded?'Hide keyboard':'Open keyboard');
    keyboard.title=keyboard.getAttribute('aria-label');
    pin.title=prefs.locked?'Unpin bumper':'Pin bumper';
    pin.setAttribute('aria-label',pin.title);pin.setAttribute('aria-pressed',String(Boolean(prefs.locked)));
    pin.hidden=settings.hidden=!expanded || !!doc.querySelector('dialog[open]');
    const onTop=dock(200,90)?.above??true;
    up.dataset.current=String(onTop);down.dataset.current=String(!onTop);
  }
  const heldSlots=new Map();
  function endSlot(id,cancelled){
    const slot=heldSlots.get(id);if(!slot)return;
    heldSlots.delete(id);
    clearTimeout(slot.timer);slot.owner?.bumperInput(slot.command,slot.token,'release');
    if(cancelled || slot.long)slot.button.dataset.cancelClick='';
  }
  function endSlots(){for(const id of heldSlots.keys())endSlot(id,true);}
  function attach(slot){
    const parent=docks.get(slot.edge)||docks.get('left');
    const icon=icons[slot.command]||slot.glyph||slot.label?.slice(0,2)||'•';
    const el=button(slot.label,icon,'bumper-shortcut',parent);
    el.dataset.command=slot.command;
    if(slot.id==='back')el.title=slot.label+' · Hold to close bumper';
    el.addEventListener('pointerdown',event=>{
      if(bar.inert || event.button!==0 || heldSlots.has(event.pointerId))return;
      delete el.dataset.cancelClick;
      const owner=board(),token='bumper:'+event.pointerId;
      const contact={owner,token,command:slot.command,button:el};
      heldSlots.set(event.pointerId,contact);
      el.setPointerCapture(event.pointerId);
      owner?.bumperInput(slot.command,token,'press');
      if(slot.id==='back')contact.timer=setTimeout(()=>{
        if(!heldSlots.has(event.pointerId))return;
        contact.long=true;endSlot(event.pointerId,true);close();
      },560);
    });
    el.addEventListener('pointerup',event=>{
      endSlot(event.pointerId,doc.elementFromPoint(event.clientX,event.clientY)?.closest('button')!==el);
    });
    for(const event of ['pointercancel','lostpointercapture'])el.addEventListener(event,e=>endSlot(e.pointerId,true));
    el.addEventListener('click',event=>{
      if('cancelClick' in el.dataset){delete el.dataset.cancelClick;return;}
      if(!event.detail && !event.pointerType){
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
    const field=make('div','bumper-editor');
    function choice(label){
      const name=make('label','',field);name.textContent=label;
      const select=make('select','',name);return select;
    }
    function option(select,value,label){
      const entry=make('option','',select);entry.value=value;entry.textContent=label;
    }
    const slot=choice('Bumper slot'),action=choice('Command'),edge=choice('Edge');
    option(slot,'handle','Handle');option(slot,'keyboard','Keyboard');
    for(const entry of conf.slots)option(slot,entry.id,entry.id==='back'?'Back / hold to close':entry.label);
    option(slot,'new','Add shortcut');
    for(const side of edges)option(edge,side,side[0].toUpperCase()+side.slice(1));
    function selectSlot(){
      const id=slot.value,stored=conf.slots.find(entry=>entry.id===id);
      const selected=id==='handle'?conf.handle:id==='keyboard'?'board.keyboard':stored?.command||'board.search';
      action.replaceChildren();
      for(const cmd of commands)if(id!=='handle' || (cmd.run && cmd.id.startsWith('board.') && cmd.id!=='board.back'))
        option(action,cmd.id,cmd.label);
      action.value=selected;
      if(!action.value && stored){option(action,selected,stored.label);action.value=selected;}
      action.disabled=id==='keyboard';edge.disabled=id==='handle';
      edge.value=id==='keyboard'?conf.keyboardEdge:stored?.edge||'bottom';
      remove.disabled=id==='handle'||id==='keyboard'||id==='new'||id==='back';
    }
    const remove=make('button','',field);remove.textContent='Remove shortcut';
    remove.addEventListener('click',()=>{
      rememberLayout({...conf,slots:conf.slots.filter(entry=>entry.id!==slot.value)});configure();
    });
    slot.addEventListener('change',selectSlot);
    selectSlot();
    current.openPage({id:'bumper-setup',title:'Configure bumper',field,back:()=>current.openApps(),items:[
      {id:'bumper.save',label:'Save',code:'Enter',run:()=>{
        const cmd=commands.find(entry=>entry.id===action.value);
        if(slot.value==='keyboard')rememberLayout({...conf,keyboardEdge:edge.value});
        else if(slot.value==='handle' && cmd)rememberLayout({...conf,handle:cmd.id,handleLabel:cmd.label});
        else if(cmd){
          const nextId=1+Math.max(0,...conf.slots.map(entry=>Number(entry.id.replace('slot-',''))||0));
          const entry={id:slot.value==='new'?'slot-'+nextId:slot.value,command:cmd.id,label:cmd.label,
            glyph:cmd.code?.replace(/^(Key|Digit)/,''),edge:edge.value};
          rememberLayout({...conf,slots:slot.value==='new'?[...conf.slots,entry]:conf.slots.map(old=>old.id===entry.id?entry:old)});
        }
        current.openApps();
      }},{id:'bumper.pin',label:prefs.locked?'Unpin bumper':'Pin bumper',run:()=>{setPinned();configure();}},
      {id:'bumper.close',label:'Close bumper',run:close}
    ]});
  }
  function sync(context,open){
    const id=context.id==='course'?context.inputContext?.split(':')[0]||context.id:
      context.inputContext?.startsWith('hollow-soul:')?'hollow-soul':context.id;
    const newProfile=id!==scope;
    scope=id;expanded=open;
    if(newProfile)render();else updateButtons();
    if(open && bar.hidden)show();
    else if(newProfile)restore();
  }
  handle.addEventListener('pointerdown',event=>{
    if(bar.inert || event.button!==0 || drag)return;
    suppressedClick=false;
    const bounds=bar.getBoundingClientRect();
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,left:bounds.left,top:bounds.top};
    handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener('pointermove',event=>{
    if(drag?.id!==event.pointerId || prefs.locked)return;
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    if(!suppressedClick && Math.hypot(dx,dy)<4)return;
    suppressedClick=true;move(drag.left+dx,drag.top+dy);
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(event,e=>{
    if(drag?.id!==e.pointerId)return;
    drag=null;
    if(suppressedClick){
      persistPosition();
      const {x,y}=box();
      window.MAXCommandBoard?.changeLoadout('bumper',{x,y});
    }
    if(event!=='pointerup')suppressedClick=true;
  });
  handle.addEventListener('click',event=>{
    if(suppressedClick && event.detail){suppressedClick=false;return;}
    run(setup().handle);
  });
  let wakePointer=null;
  doc.addEventListener('pointerdown',event=>{
    wakePointer=null;
    if(bar.inert || !bar.hidden || event.button!==0 || doc.pointerLockElement || doc.body.classList.contains('paused'))return;
    show(event.clientX,event.clientY);
    if(event.target.closest('button,a,input,textarea,select,label,dialog,.command-board,[contenteditable=true]'))return;
    wakePointer=event.pointerId;
    event.preventDefault();event.stopImmediatePropagation();
  },true);
  doc.addEventListener('pointerup',event=>{
    if(wakePointer===event.pointerId){event.preventDefault();event.stopImmediatePropagation();}
  },true);
  doc.addEventListener('click',event=>{
    if(wakePointer!==null && event.detail && (event.pointerId===undefined || event.pointerId===wakePointer)){
      wakePointer=null;event.preventDefault();event.stopImmediatePropagation();
    }
  },true);
  doc.addEventListener('keydown',event=>{
    if(event.code==='KeyB' && event.altKey && !event.repeat && !event.ctrlKey && !event.metaKey){
      event.preventDefault();if(bar.hidden){show();handle.focus();}else close();
    }
  },true);
  window.addEventListener('max:toggle-bumper-lock',()=>{if(bar.hidden)show();setPinned();});
  window.addEventListener('resize',()=>{placement=savedPosition()||placement;restore();updateButtons();});
  window.addEventListener('blur',()=>{endSlots();drag=null;wakePointer=null;});
  doc.addEventListener('visibilitychange',()=>{if(doc.hidden){endSlots();drag=null;wakePointer=null;}});
  doc.addEventListener('shellstatechange',()=>{endSlots();drag=null;updateButtons();});
  function box(){
    const width=bar.offsetWidth||172,height=bar.offsetHeight||70;
    const [x,y]=placement||savedPosition()||[.035,.84];
    return {x:(width/2+x*(innerWidth-width))/innerWidth,y:(height/2+y*(innerHeight-height))/innerHeight,
      w:width/innerWidth,h:height/innerHeight};
  }
  function applyLoadout(next,entry){
    const switched=profile!==next;
    if(!switched && ['x','y','w','h','removed','visible'].every(key=>bumperEntry[key]===entry[key]))return;
    profile=next;bumperEntry={...entry};
    if(bar.inert){endSlots();drag=null;}
    bar.style.width=Number.isFinite(entry.w)?entry.w*innerWidth+'px':'';
    bar.style.height=Number.isFinite(entry.h)?entry.h*innerHeight+'px':'';
    if(Number.isFinite(entry.x)||Number.isFinite(entry.y)){
      const position=box();
      move((entry.x??position.x)*innerWidth-bar.offsetWidth/2,(entry.y??position.y)*innerHeight-bar.offsetHeight/2);
    }else if(switched){
      placement=savedPosition();restore();
    }
  }
  window.MAXBumper={dock,sync,configure,applyLoadout,box};
  render();
  board()?.refresh(true);
  doc.body.classList.add('bumper-shell-ready');
})();
