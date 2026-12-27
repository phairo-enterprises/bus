/* The HUD edits presentation only. Every physical binding stays on the shared command board. */
window.MAXControlLayout = function({doc,mount,prefs,save,finish,labelFor,extraKeys,keyFor,ownerFor,slotFor,editBoard,changed,keySize}) {
  const win=doc.defaultView;
  const directions=['up','left','down','right'];
  const common=[...directions,'jump','dash','use','warp','recall','dive','clutch','crawl','camera','zoomIn','zoomOut','mapFocus','mapVisibility','pushMuseum','launch'];
  const groups={
    entrance:['Entrance',[]],arcade:['Courtyard',common],
    flight:['Free camera',[...directions,'jump','dive','camera','zoomIn','zoomOut','mapFocus','mapVisibility']],
    hollow:['Hollow Soul · Walk',[...directions,'use']],loaded:['Hollow Soul · Loaded control',['use']],
    retry:['Hollow Soul · Retry',['use']]
  };
  for(const side of [false,true])for(const spicy of [false,true])for(const gear of ['','armed','multimode']){
    const group=['course',side?'side':'',spicy?'spicy':'',gear].filter(Boolean).join('-');
    const name=['Course',side?'Side view':'Depth',spicy?'Spicy':'',gear==='armed'?'Gun':gear==='multimode'?'Weapon modes':''].filter(Boolean).join(' · ');
    const keys=side?common.filter(key=>!['up','down'].includes(key)):common.slice();
    if(gear)keys.push('shoot');
    if(gear==='multimode')keys.push('switchMode');
    groups[group]=[name,keys];
  }
  const profiles=new Map();
  for(const [group,[name,keys]] of Object.entries(groups)) {
    const views=group.startsWith('course')||['arcade','flight'].includes(group)?['cinematic','second','projection']:[''];
    for(const view of views){
      const commands=['keyboard','bumper','status',...keys.map(key=>'play.'+key)];
      if(view)commands.push('extraView');
      if(group==='entrance')commands.push('cave.play','cave.text-world','cave.mouse','cave.bar');
      if(group!=='entrance')commands.push('board.apps','board.search');
      if(!['entrance','hollow','loaded','retry'].includes(group))commands.push('stick');
      profiles.set([group,view].filter(Boolean).join('.'),{commands,group,view,
        label:name+(view?' · '+({cinematic:'Cinematic',second:'Second view',projection:'Projection'})[view]:'')});
    }
  }
  function profile(context) {
    if(context.id==='cave')return 'entrance';
    if(context.inputContext?.startsWith('hollow-soul:'))return context.hudState||'hollow';
    const keys=context.keys||[];
    const group=context.inputContext==='free-camera'?'flight':context.id==='course'?
      ['course',keys.includes('up')?'':'side',context.inputContext?.endsWith(':spicy')?'spicy':'',
        keys.includes('switchMode')?'multimode':keys.includes('shoot')?'armed':''].filter(Boolean).join('-'):'arcade';
    const view=win.ObservationMap?.mode;
    return group+'.'+(['cinematic','projection'].includes(view)?view:'second');
  }
  const orientation=()=>win.innerWidth<win.innerHeight?'portrait':'landscape';
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  const extent=()=>({w:mount().clientWidth||win.innerWidth,h:mount().clientHeight||win.innerHeight});
  const controls=(p,create=false)=>{
    if(!create)return prefs.hud?.[orientation()]?.[p]||{};
    return (((prefs.hud ||= {})[orientation()] ||= {})[p] ||= {});
  };
  const geometry=new Map(win.MAXKeyboardLayout.rows.flatMap((row,index)=>row.map(key=>[key.code,{...key,row:index}])));
  const geometryFor=(p,code)=>geometry.get(code)??geometry.get(slotFor?.(p,code));
  const widget=id=>/^widget-[1-9]\d*$/.test(id);
  function widgets(p){
    return Object.keys(controls(p)).filter(id=>widget(id)&&Array.isArray(controls(p)[id]?.keys));
  }
  // Crop the physical keyboard to the membership bounds. Empty positions
  // inside the rectangle still belong to the layout, even on a remap.
  function widgetKeys(p,id,owner=code=>ownerFor?.(p,code)){
    const slots=new Map();
    for(const command of controls(p)[id]?.keys??[]){
      if(typeof command!=='string'||!isKey(command))continue;
      const code=keyFor(p,command),key=geometryFor(p,code);
      // Warp and Recall share T. Keep the slot in the crop even while
      // unavailable, and prefer the live key when both commands are members.
      if(key&&(!slots.has(code)||owner?.(code)===command))slots.set(code,{...key,command,...(code===key.code?{}:{source:code})});
    }
    const keys=[...slots.values()];
    const x=Math.min(...keys.map(k=>k.x)),y=Math.min(...keys.map(k=>k.row));
    const w=Math.max(...keys.map(k=>k.x+k.width))-x,h=Math.max(...keys.map(k=>k.row))+1-y;
    return keys.map(k=>({...k,x:(k.x-x)/w,y:(k.row-y)/h,w:k.width/w,h:1/h}));
  }
  function mapHeight(){
    return ({small:.10,medium:.15,large:.20})[win.ObservationMap?.size]??.10;
  }
  function defaults(p,id,code,bounds) {
    const {w,h}=bounds;
    const size=clamp(w*.115,38,62),gap=size+4;
    const row=h-Math.max(59,h*.08)-size/2;
    const col=12+size/2;
    let x=w*.5,y=h*.57,width=size,height=size;
    if(widget(id)){
      return {x:.5,y:.31,w:Math.min(.8,196/w),h:Math.min(.5,110/h),visible:true};
    }else if(id==='keyboard'){
      const old=prefs.board?.[orientation()]||{};
      const box=win.MAXKeyboardLayout.defaultBox(w,h,old);
      width=box.width;height=box.height;
      x=box.left+width/2;y=box.top+height/2;
    }else if(id==='stick'){
      width=height=size*1.45;x=col+gap*3.2;y=row-gap;
      if(w<540){x=col+gap*.5;y=row-gap*2.45;}
    }else if(id==='bumper'){
      const measured=win.MAXBumper?.box(p);
      if(measured)return {...measured,visible:true};
      width=Math.min(172,w);height=Math.min(70,h);
      x=width/2+(w-width)*.035;y=height/2+(h-height)*.84;
    }else if(id==='status'){
      width=Math.min(320,w*.72);height=36;x=p==='entrance'?width/2+8:w-width/2-8;y=height/2+(p==='entrance'?8:64);
    }else if(id==='extraView'){
      if(p.endsWith('.projection'))return {x:.5,y:.5,w:1,h:1,visible:true};
      const height=mapHeight();
      return {x:.5,y:1-height/2-3/h,w:1,h:height,visible:true};
    }else{
      const keyboard=box(p,'keyboard',undefined,bounds),key=geometryFor(p,code||keyFor(p,id));
      if(key){
        const natural=keySize?.(p,id);
        return {x:keyboard.x+keyboard.w*((key.x+key.width/2)/win.MAXKeyboardLayout.width-.5),
          y:keyboard.y+keyboard.h*((key.row+.5)/win.MAXKeyboardLayout.rows.length-.5),
          w:natural?.w??keyboard.w*key.width/win.MAXKeyboardLayout.width,
          h:natural?.h??keyboard.h/win.MAXKeyboardLayout.rows.length,visible:!!natural};
      }
    }
    return {x:x/w,y:y/h,w:width/w,h:height/h,visible:['keyboard','bumper','status'].includes(id)};
  }
  const isKey=id=>!widget(id)&&!['keyboard','bumper','status','extraView','stick'].includes(id);
  function box(p,id,code,bounds=extent()){
    const base=defaults(p,id,code,bounds),saved=controls(p)[id]||{};
    const b={...base,...saved};
    if(id==='extraView' && !p.endsWith('.projection')){
      // Old layouts can contain a full-viewport height. Keep the original
      // preference intact and constrain only the displayed compact dock.
      b.h=Number.isFinite(saved.h)&&saved.h>0?Math.min(saved.h,base.h):base.h;
      // Never feed a measured screen rectangle back into storage. The user can
      // lift the dock by up to one full-size strip above the bottom margin.
      const {h}=bounds,inset=Math.min(.025,3/h);
      b.y=clamp(Number.isFinite(saved.y)?saved.y:1-inset-b.h/2,
        1-inset-b.h/2-Math.min(.1,.2-b.h),1-inset-b.h/2);
    }
    if(isKey(id)){
      // Legacy control edits saved viewport centers. Adopt the same position as
      // an explicit offset once, allowing subsequent keyboard moves to carry it.
      for(const axis of ['x','y']){
        const delta='d'+axis;
        if(Number.isFinite(saved[axis])&&!Number.isFinite(saved[delta])){
          saved[delta]=saved[axis]-base[axis];delete saved[axis];save();
        }
        b[delta]=saved[delta]||0;b[axis]=base[axis]+b[delta];
      }
    }
    return b;
  }
  function change(p,id,values,persist=true){
    const entries=controls(p,true);
    entries[id]={...entries[id],...values};
    if(persist)save();
    changed?.(p);
  }
  function place(el,b) {
    el.style.setProperty('--hud-x',100*b.x+'%');el.style.setProperty('--hud-y',100*b.y+'%');
    el.style.setProperty('--hud-w',100*b.w+'%');el.style.setProperty('--hud-h',100*b.h+'%');
  }
  let editor=null,chosenProfile,chosenControl,returnTo,drag,editCommands,toggleBlank,redraw;
  const make=(tag,cls,label)=>{
    const el=doc.createElement(tag);el.className=cls||'';if(label)el.textContent=label;
    if(tag==='button')el.type='button';return el;
  };
  function finishDrag(){
    if(!drag)return;
    drag=null;save();
  }
  // Saved frames are plain viewport fractions, scoped like the other HUD
  // controls. Reading or fitting a frame never mutates the imported values.
  function limit(frame,b,{w,h}){
    return {x:b.x,y:b.y,w:Math.max(b.w,Math.min(1,frame.minW/w)),h:Math.max(b.h,Math.min(1,frame.minH/h))};
  }
  function frame(p,id,label,rect,minW,minH,bounds){
    const {w,h}=bounds,{left,top,width,height}=rect;
    const base={x:(left+width/2)/w,y:(top+height/2)/h,w:width/w,h:height/h};
    const item={id,label,base,minW,minH,rect,box:base};
    const saved=prefs.keyboards?.[orientation()]?.[p]?.[id];
    if(saved&&['x','y','w','h'].every(key=>Number.isFinite(saved[key]))&&saved.w>0&&saved.h>0)
      item.box={...saved};
    return item;
  }
  let endPlacement,cancelGesture;
  function arrange(p,frames,preview){
    if(editor||!frames.length)return;
    const axis=orientation(),bounds=extent();
    let selected=frames.at(-1),gesture;
    editor=make('section','cb-layout-editor cb-placement');
    editor.setAttribute('aria-label','Move or resize keyboard');
    const stage=make('div','cb-layout-stage'),readout=make('output','cb-layout-readout');
    readout.setAttribute('aria-live','polite');
    // Keep the tools on Full's grid even when the edited frame is offscreen.
    const tools=win.MAXKeyboardLayout.surface(doc,['KeyR','KeyX','Enter'],true);
    const {w,h}=defaults(p,'keyboard',undefined,bounds);
    Object.assign(tools.panel.style,{width:w*bounds.w+'px',height:h*bounds.h+'px'});
    tools.panel.dataset.view='placement';tools.panel.setAttribute('aria-label','Keyboard position');
    editor.append(stage,readout,tools.panel);mount().append(editor);
    const snap=n=>Math.round(n*50)/50;
    function drawFrames(){
      for(const [i,node] of Array.from(stage.children).entries()){
        const frame=frames[i];
        place(node,frame.box);node.setAttribute('aria-pressed',String(frame===selected));
      }
      const {x,y,w,h}=selected.box;
      readout.textContent=selected.label+' · '+Math.round(w*bounds.w)+' × '+Math.round(h*bounds.h);
      editor.dataset.selected=selected.id;
      // Keep Done clear of the right-hand grip without moving Cancel over a left-hand grip.
      const nearDone=x+w/2>=.5&&y+h/2>=.5;
      tools.panel.toggleAttribute('data-bottom',y<.5&&!nearDone);
      preview(frames,bounds);
    }
    function update(next){
      selected.box=limit(selected,next,bounds);
      selected.dirty=true;selected.reset=false;drawFrames();
    }
    cancelGesture=()=>{
      if(!gesture)return;
      const {box,dirty,reset}=gesture;gesture=null;
      Object.assign(selected,{box,dirty,reset});drawFrames();
    };
    for(const frame of frames){
      const el=make('button','cb-layout-control cb-frame');
      el.dataset.id=frame.id;el.setAttribute('aria-label',frame.label);
      const grip=make('span','cb-widget-grip');grip.title='Resize '+frame.label;
      el.append(grip);stage.append(el);
      el.addEventListener('pointerdown',e=>{
        if(e.button!==0||gesture)return;
        e.preventDefault();selected=frame;
        gesture={pointer:e.pointerId,x:e.clientX,y:e.clientY,box:frame.box,dirty:frame.dirty,reset:frame.reset,
          resize:!!e.target.closest?.('.cb-widget-grip')};
        el.setPointerCapture(e.pointerId);drawFrames();
      });
      el.addEventListener('pointermove',e=>{
        if(gesture?.pointer!==e.pointerId)return;
        const {box:b,x,y,resize}=gesture;
        const dx=(e.clientX-x)/bounds.w,dy=(e.clientY-y)/bounds.h;
        if(!resize){update({...b,x:snap(b.x+dx),y:snap(b.y+dy)});return;}
        const left=b.x-b.w/2,top=b.y-b.h/2;
        const w=Math.max(snap(b.w+dx),Math.min(b.w,frame.minW/bounds.w));
        const h=Math.max(snap(b.h+dy),Math.min(b.h,frame.minH/bounds.h));
        update({x:left+w/2,y:top+h/2,w,h});
      });
      el.addEventListener('pointerup',e=>{if(gesture?.pointer===e.pointerId)gesture=null;});
      for(const event of ['pointercancel','lostpointercapture'])el.addEventListener(event,e=>{
        if(gesture?.pointer===e.pointerId)cancelGesture();
      });
      el.addEventListener('click',e=>{if(!gesture&&e.detail===0){selected=frame;drawFrames();}});
    }
    function reset(){
      cancelGesture();
      selected.box=selected.base;selected.reset=selected.dirty=true;drawFrames();
    }
    function exit(commit,restore=true){
      cancelGesture();
      if(commit&&axis===orientation()&&frames.some(frame=>frame.dirty)){
        const records=((prefs.keyboards ||= {})[axis] ||= {})[p] ||= {};
        for(const frame of frames)if(frame.dirty){
          if(frame.reset)delete records[frame.id];else records[frame.id]=frame.box;
        }
        save();
      }
      editor.remove();editor=null;editCommands=redraw=toggleBlank=endPlacement=cancelGesture=null;
      if(restore)finish();
    }
    endPlacement=restore=>exit(restore,restore);
    redraw=()=>exit(false);
    toggleBlank=()=>exit(true);
    editCommands=new Map([
      ['KeyR',['Reset',reset]],['KeyX',['Cancel',()=>exit(false)]],['Enter',['Done',()=>exit(true)]]
    ]);
    for(const [code,{cap,name}] of tools.caps){
      const [label,run]=editCommands.get(code);
      name.textContent=label;cap.setAttribute('aria-label',label);
      // A touch click can land on a newly mounted tool or be lost after a drag.
      cap.addEventListener('pointerdown',e=>{if(e.button===0)cap.setPointerCapture(e.pointerId);});
      cap.addEventListener('pointerup',e=>{
        if(cap.hasPointerCapture(e.pointerId)&&doc.elementFromPoint(e.clientX,e.clientY)?.closest('button')===cap)run();
      });
      cap.addEventListener('click',e=>{if(!e.detail)run();});
    }
    for(const [code,axis,delta] of [['ArrowLeft','x',-.02],['ArrowRight','x',.02],['ArrowUp','y',-.02],['ArrowDown','y',.02],
      ['F5','w',-.02],['F6','w',.02],['F7','h',-.02],['F8','h',.02]]){
      editCommands.set(code,[code,()=>{if(!gesture)update({...selected.box,[axis]:selected.box[axis]+delta});}]);
    }
    drawFrames();tools.caps.get('Enter').cap.focus({preventScroll:true});
  }
  function close(returnFocus=true){
    if(!editor)return;
    if(endPlacement){endPlacement(returnFocus);return;}
    // Done can remove the captured element before pointerup is delivered.
    finishDrag();
    editBoard(null);editor.remove();editor=null;editCommands=null;toggleBlank=null;redraw=null;
    if(returnFocus){finish();returnTo?.();}
  }
  function open(p,target,backTo){
    if(editor){close();return;}
    chosenProfile=p;chosenControl=target|| (p==='entrance'?'keyboard':'play.up');returnTo=backTo;
    editor=make('section','cb-layout-editor');editor.setAttribute('aria-label','Edit on-screen controls');
    mount().append(editor);
    const readout=make('output','cb-layout-readout');readout.setAttribute('aria-live','polite');
    const stage=make('div','cb-layout-stage');
    editor.append(stage,readout);
    let activeWidget;
    const widgetTitle=id=>'Widget '+id.slice(7);
    function addWidget(){
      if(!isKey(chosenControl)||!geometryFor(chosenProfile,keyFor(chosenProfile,chosenControl)))return;
      let n=1;
      while(controls(chosenProfile)['widget-'+n])n++;
      activeWidget='widget-'+n;
      const {w,h}=extent();
      change(chosenProfile,activeWidget,{keys:[chosenControl],w:Math.min(.45,70/w),h:Math.min(.35,56/h)});
      chosenControl=activeWidget;draw();
    }
    function toggleMember(){
      if(!activeWidget||!isKey(chosenControl)||!geometryFor(chosenProfile,keyFor(chosenProfile,chosenControl)))return;
      const members=controls(chosenProfile)[activeWidget]?.keys;
      if(!Array.isArray(members))return;
      const keys=new Set(members);
      if(keys.has(chosenControl)){if(keys.size===1)return;keys.delete(chosenControl);}
      else keys.add(chosenControl);
      const before=widgetKeys(chosenProfile,activeWidget),b=box(chosenProfile,activeWidget);
      change(chosenProfile,activeWidget,{keys:[...keys]},false);
      const after=widgetKeys(chosenProfile,activeWidget);
      // Retain the selected size of a physical key as the crop changes.
      const cell=arr=>arr.length?[arr[0].w/arr[0].width,arr[0].h]:[1,1];
      const [bw,bh]=cell(before),[aw,ah]=cell(after);
      change(chosenProfile,activeWidget,{w:Math.min(1,b.w*bw/aw),h:Math.min(1,b.h*bh/ah)});
      draw();
    }
    function deleteWidget(){
      if(!widget(chosenControl))return;
      delete controls(chosenProfile,true)[chosenControl];save();changed?.(chosenProfile);
      chosenControl='keyboard';activeWidget=null;draw();
    }
    const profileIds=[...profiles.keys()];
    let ids=[],hideBlank=false;
    toggleBlank=()=>{hideBlank=!hideBlank;sync();};
    const label=id=>{
      if(chosenProfile.includes('-spicy')&&['play.dash','play.dive'].includes(id))return id==='play.dash'?'Dash / Swing':'Web zip';
      if(widget(id))return widgetTitle(id);
      return labelFor(id)||({keyboard:'Keyboard grid',bumper:'Command bumper',status:'Status',extraView:'Holographic view',stick:'Movement stick','board.apps':'Menu','board.search':'Search','board.remap':'Remap keys'})[id]||id.replace(/^(play|app)\./,'').replace(/([a-z])([A-Z])/g,'$1 $2');
    };
    const choose=id=>{chosenControl=id;if(widget(id))activeWidget=id;sync();};
    function update(values){change(chosenProfile,chosenControl,values);sync();}
    function moveTarget(id){
      if(id==='keyboard' && win.MAXBumper){
        const bumper=box(chosenProfile,'bumper');
        if(bumper.visible && !bumper.removed)return 'bumper';
      }
      return id;
    }
    function previewBox(id){
      const b=box(chosenProfile,id);
      if(!win.MAXBumper || moveTarget(id)!=='bumper')return b;
      const bumper=id==='bumper'?b:box(chosenProfile,'bumper');
      const {w,h}=extent(),origin=mount().getBoundingClientRect();
      const x=(bumper.x*win.innerWidth-origin.left)/w,y=(bumper.y*win.innerHeight-origin.top)/h;
      const bumperHeight=bumper.h*win.innerHeight/h;
      if(id==='bumper')return {...b,x,y,w:bumper.w*win.innerWidth/w,h:bumperHeight};
      const side=win.MAXBumper.keyboardBelow?1:-1;
      return {...b,x,y:y+side*(bumperHeight+b.h)/2};
    }
    function moveExtent(id){
      return id==='bumper'?{w:win.innerWidth,h:win.innerHeight}:extent();
    }
    stage.addEventListener('pointerdown',e=>{
      if(e.target!==stage || e.button!==0 || drag)return;
      const b=previewBox('keyboard');
      if(b.x+b.w/2>0 && b.x-b.w/2<1 && b.y+b.h/2>0 && b.y-b.h/2<1)return;
      const id=moveTarget('keyboard'),target=box(chosenProfile,id),size=moveExtent(id);
      const {w,h}=extent(),origin=mount().getBoundingClientRect();
      change(chosenProfile,id,{x:target.x+(e.clientX-origin.left-b.x*w)/size.w,
        y:target.y+(e.clientY-origin.top-b.y*h)/size.h});
      e.preventDefault();sync();
    });
    function next(list,id,delta){return list[(list.indexOf(id)+delta+list.length)%list.length];}
    function load(delta){chosenProfile=next(profileIds,chosenProfile,delta);activeWidget=null;draw();}
    function resize(axis,delta){
      const b=box(chosenProfile,chosenControl),{w,h}=extent(),kb=chosenControl==='keyboard';
      const min=kb?(axis==='w'?.24:.12):22/(axis==='w'?w:h);
      // A saved widget may already be smaller than the pixel minimum in a narrower window.
      const floor=widget(chosenControl)?Math.min(b[axis],min):min;
      update({[axis]:clamp(Math.round((b[axis]+delta)*1000)/1000,floor,kb&&axis==='w'?2.25:1)});
    }
    function nudge(axis,delta){
      const id=moveTarget(chosenControl),b=box(chosenProfile,id),size=axis==='x'?b.w:b.h;
      const pos=id==='keyboard'||id==='bumper'?b[axis]+delta:clamp(b[axis]+delta,-size/2+.025,1+size/2-.025);
      change(chosenProfile,id,isKey(id)?{['d'+axis]:b['d'+axis]+pos-b[axis]}:{[axis]:pos});sync();
    }
    editCommands=new Map([
      ['F1',['◀ Loadout',()=>load(-1)]],['F2',['Loadout ▶',()=>load(1)]],
      ['F3',['Prior key',()=>choose(next(ids,chosenControl,-1))]],['F4',['Next key',()=>choose(next(ids,chosenControl,1))]],
      ['F5',['Width −',()=>resize('w',-.005)]],['F6',['Width +',()=>resize('w',.005)]],
      ['F7',['Height −',()=>resize('h',-.005)]],['F8',['Height +',()=>resize('h',.005)]],
      ['F9',['Show',()=>update({visible:!box(chosenProfile,chosenControl).visible})]],
      ['F10',['Remove',()=>update({removed:!box(chosenProfile,chosenControl).removed})]],
      ['F12',['New widget',addWidget]],['Insert',['± Key',toggleMember]],['Delete',['Delete widget',deleteWidget]],
      ['F11',['Reset',()=>{const entries=controls(chosenProfile,true);
        if(widget(chosenControl)&&Array.isArray(entries[chosenControl]?.keys))entries[chosenControl]={keys:entries[chosenControl].keys};
        else delete entries[chosenControl];save();changed?.(chosenProfile);sync();}]],
      ['ArrowLeft',['Move left',()=>nudge('x',-.005)]],['ArrowRight',['Move right',()=>nudge('x',.005)]],
      ['ArrowUp',['Move up',()=>nudge('y',-.005)]],['ArrowDown',['Move down',()=>nudge('y',.005)]],
      ['Enter',['Done',()=>close()]]
    ]);
    function sync(){
      const b=box(chosenProfile,chosenControl);
      editCommands.get('F9')[0]=b.visible?'Hide':'Show';editCommands.get('F10')[0]=b.removed?'Restore':'Remove';
      const keys=controls(chosenProfile)[activeWidget]?.keys;
      editCommands.get('Insert')[0]=keys&&isKey(chosenControl)?
        (keys.includes(chosenControl)?'Remove key from ':'Add key to ')+widgetTitle(activeWidget):'± Key';
      const state=b.removed?'removed':b.visible?'shown':'hidden';
      readout.textContent=profiles.get(chosenProfile).label+' · '+label(chosenControl)+' · '+(100*b.w).toFixed(1)+'% × '+(100*b.h).toFixed(1)+'% · '+state;
      editor.dataset.loadout=chosenProfile;editor.dataset.selected=chosenControl;
      editor.setAttribute('aria-label',profiles.get(chosenProfile).label+' · '+label(chosenControl));
      for(const el of stage.children){
        const data=previewBox(el.dataset.id),selected=el.dataset.id===chosenControl;
        place(el,data);el.hidden=el.dataset.id!=='keyboard'&&(!data.visible||data.removed)&&!selected;
        el.setAttribute('aria-pressed',String(selected));el.toggleAttribute('data-off',!data.visible||data.removed);
        if(el.dataset.id==='keyboard')editBoard(el,editCommands,chosenProfile,ids,chosenControl,label,hideBlank);
      }
    }
    function draw(){
      // Rebuild from the current orientation. A drag from the previous
      // layout must never continue writing into the new layout.
      finishDrag();
      const focus=doc.activeElement?.closest?.('.cb-layout-keyboard')&&doc.activeElement;
      stage.replaceChildren();
      const state=profiles.get(chosenProfile);
      const scope=state.group.startsWith('course')?'course':state.group==='entrance'?'cave':'arcade';
      const modules=widgets(chosenProfile);
      // A loadout switch can retain the highlighted widget. Insert must follow that selection.
      if(modules.includes(chosenControl))activeWidget=chosenControl;
      else if(!modules.includes(activeWidget))activeWidget=modules.at(-1);
      ids=[...state.commands,...extraKeys('play.'+scope),...modules];
      if(!ids.includes(chosenControl))chosenControl=ids[0];
      for(const id of ids){
        if(isKey(id))continue;
        const group=id==='keyboard'||widget(id);
        const el=make(group?'div':'button','cb-layout-control',group?'':label(id));el.dataset.id=id;
        if(widget(id)){
          el.className+=' cb-widget';el.setAttribute('aria-label',widgetTitle(id));
          for(const key of widgetKeys(chosenProfile,id)){
            const face=make('span','cb-widget-face');
            const legend=win.MAXKeyboardLayout.keyLegend(doc,key);
            legend.hidden=!!key.source;
            placeWidgetKey(face,key);face.append(legend,make('span','cb-key-name',label(key.command)));
            el.append(face);
          }
          const grip=make('span','cb-widget-grip');grip.title='Resize '+widgetTitle(id);el.append(grip);
        }
        if(id==='keyboard')el.className+=' cb-layout-keyboard';
        el.addEventListener('pointerdown',e=>{
          if(e.button!==0||drag)return;
          const cap=e.target.closest?.('[data-code]');
          if(cap?.dataset.editCommand)return;
          const target=cap?.dataset.layoutId||id;
          e.preventDefault();choose(target);el.setPointerCapture(e.pointerId);
          const control=moveTarget(target);
          drag={id:e.pointerId,control,box:box(chosenProfile,control),x:e.clientX,y:e.clientY,
            resize:widget(id)&&!!e.target.closest?.('.cb-widget-grip')};
        });
        el.addEventListener('pointermove',e=>{
          if(drag?.id!==e.pointerId)return;
          const {w,h}=moveExtent(drag.control),b=drag.box;
          const dx=(e.clientX-drag.x)/w,dy=(e.clientY-drag.y)/h;
          if(drag.resize){
            // Use the starting box so reversing a drag can restore both original edges.
            const width=clamp(b.w+dx,Math.min(b.w,26/w),1);
            const height=clamp(b.h+dy,Math.min(b.h,26/h),1);
            change(chosenProfile,drag.control,{w:width,h:height,x:b.x+(width-b.w)/2,y:b.y+(height-b.h)/2},false);
            sync();return;
          }
          const free=drag.control==='keyboard'||drag.control==='bumper';
          change(chosenProfile,drag.control,isKey(drag.control)?{dx:b.dx+dx,dy:b.dy+dy}:free?{x:b.x+dx,y:b.y+dy}:
            {x:clamp(b.x+dx,-b.w/2+.025,1+b.w/2-.025),y:clamp(b.y+dy,-b.h/2+.025,1+b.h/2-.025)},false);
          sync();
        });
        const release=e=>{if(drag?.id===e.pointerId)finishDrag();};
        for(const event of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(event,release);
        el.addEventListener('click',e=>{
          const cap=e.target.closest?.('[data-code]'),cmd=editCommands?.get(cap?.dataset.editCommand);
          if(cmd){cmd[1]();return;}
          if(e.detail===0)choose(cap?.dataset.layoutId||id);
        });
        stage.append(el);
      }
      sync();
      focus?.focus({preventScroll:true});
    }
    redraw=draw;draw();
    const enter=editor.querySelector('[data-code="Enter"]');
    const initial=enter?.dataset.layoutId===chosenControl?enter:editor.querySelector('[data-command="edit.F1"]');
    initial?.focus({preventScroll:true});
  }
  function keyEvent(e){
    const code=e.code==='Unidentified'||!e.code?e.key:e.code;
    const command=editCommands?.get(code);
    if(!command||e.ctrlKey||e.metaKey||e.altKey)return false;
    if(!endPlacement&&code==='Enter'){
      // Let the focused editor button activate normally. When Enter is itself
      // a layout key, Done has a separate cap and must not steal that press.
      if(e.target?.closest?.('.cb-layout-editor')===editor&&e.target.closest('button'))return false;
      if(editor.querySelector('[data-code="Enter"]')?.dataset.layoutId)return true;
    }
    if(!e.repeat)command[1]();
    return true;
  }
  function placeWidgetKey(el,key){
    for(const axis of ['x','y','w','h'])el.style.setProperty('--cell-'+axis,100*key[axis]+'%');
    // Crop positions belong to the widget. Cap shape and tilt belong to the
    // source key, including after a remap. The editor preview stays inert.
    const source=geometry.get(key.code);
    el.dataset.capRow=String(source.row+1);
    el.dataset.capCode=source.code;
    if(source.width>1)el.dataset.profile='wide';
    el.style.setProperty('--cb-x',source.x);
    el.style.setProperty('--cb-width',source.width);
    el.append(win.MAXKeyboardLayout.keycapFace(doc));
  }
  return {frame,arrange,cancelGesture:()=>cancelGesture?.(),get arranging(){return !!endPlacement;},
    profile,box,extent,widgets,widgetKeys,placeWidgetKey,entries:controls,place,change,open,close,keyEvent,resize:()=>redraw?.(),toggleKeys:()=>toggleBlank?.(),get editing(){return Boolean(editor);}};
};
