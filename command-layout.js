/* The HUD edits presentation only. Every physical binding stays on the shared command board. */
window.MAXControlLayout = function({doc,mount,prefs,save,finish,labelFor,extraKeys}) {
  const win=doc.defaultView;
  const directions=['up','left','down','right'];
  const common=[...directions,'jump','dash','use','warp','recall','dive','clutch','camera','zoomIn','zoomOut','mapFocus','mapVisibility','pushMuseum','launch'];
  const groups={
    entrance:['Entrance',[]],arcade:['Courtyard',common],
    flight:['Free camera',[...directions,'jump','dive','camera','zoomIn','zoomOut','mapFocus','mapVisibility']],
    hollow:['Hollow Soul · Walk',[...directions,'use']],loaded:['Hollow Soul · Loaded control',['use']],
    retry:['Hollow Soul · Retry',['use']],revive:['Revive',[...directions,'fire','grab']]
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
      const commands=['keyboard',...keys.map(key=>'play.'+key)];
      if(group!=='entrance')commands.push('board.apps','board.search','board.remap');
      if(!['entrance','hollow','loaded','retry'].includes(group))commands.push('stick');
      profiles.set([group,view].filter(Boolean).join('.'),{commands,group,view,
        label:name+(view?' · '+({cinematic:'Cinematic',second:'Second view',projection:'Projection'})[view]:'')});
    }
  }
  function profile(context) {
    if(context.id==='cave')return 'entrance';
    if(context.inputContext?.startsWith('hollow-soul:'))return context.hudState||'hollow';
    if(context.id==='revive')return 'revive';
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
  function defaults(p,id) {
    const {w,h}=extent();
    const {group,view,commands}=profiles.get(p);
    const size=clamp(w*.115,38,62),gap=size+4;
    const row=h-Math.max(59,h*.08)-size/2;
    const col=12+size/2;
    const slot=directions.indexOf(id.slice(5));
    const actions=['jump','use','dash','warp','fire','grab','recall','clutch','dive','shoot','switchMode','camera','zoomIn','zoomOut','mapFocus','mapVisibility','pushMuseum','launch'];
    const actionIndex=actions.indexOf(id.slice(5));
    let x=w*.5,y=h*.57,width=size,height=size,visible=false;
    if(id==='keyboard'){
      const old=prefs.board?.[orientation()]||{};
      const scale=({small:.72,normal:1,large:1.28})[old.size]||1;
      width=Math.min(1000,w*.97)*scale;height=clamp(h*.37,160,370)*scale;
      x=width/2+(w-width)*(old.x??.5);y=height/2+(h-height-58)*(old.y??1);
      visible=true;
    }else if(id==='stick'){
      width=height=size*1.45;x=col+gap*3.2;y=row-gap;visible=view!=='cinematic' && group!=='hollow';
      if(w<540){x=col+gap*.5;y=row-gap*2.45;}
    }else if(slot>=0){
      x=col+[1,0,1,2][slot]*gap;y=row-(slot===0?gap:0);
      visible=view!=='cinematic'||(group.startsWith('course-side')?id==='play.right':slot===0);
    }else if(actionIndex>=0){
      const i=({fire:0,grab:1,recall:3,shoot:4,switchMode:5})[id.slice(5)]??actionIndex;
      x=w-col-(i%2)*gap;y=Math.max(size/2+8,row-Math.floor(i/2)*gap);
      visible=view!=='cinematic' && ['jump','use','dash','warp','recall','fire','grab','shoot','switchMode'].includes(id.slice(5));
    }else{
      x=w*.5+(commands.indexOf(id)%3-1)*gap;y=h*.45;
    }
    return {x:x/w,y:y/h,w:width/w,h:height/h,visible};
  }
  function box(p,id){return {...defaults(p,id),...controls(p)[id]};}
  function change(p,id,values,persist=true){
    const entries=controls(p,true);
    entries[id]={...entries[id],...values};
    if(persist)save();
  }
  function place(el,b) {
    el.style.setProperty('--hud-x',100*b.x+'%');el.style.setProperty('--hud-y',100*b.y+'%');
    el.style.setProperty('--hud-w',100*b.w+'%');el.style.setProperty('--hud-h',100*b.h+'%');
  }
  let editor=null,chosenProfile,chosenControl,returnTo,drag;
  const make=(tag,cls,label)=>{
    const el=doc.createElement(tag);el.className=cls||'';if(label)el.textContent=label;
    if(tag==='button')el.type='button';return el;
  };
  function close(returnFocus=true){
    if(!editor)return;
    editor.remove();editor=null;drag=null;
    if(returnFocus){finish();returnTo?.();}
  }
  function open(p,target,backTo){
    if(editor){close();return;}
    chosenProfile=p;chosenControl=target|| (p==='entrance'?'keyboard':'play.up');returnTo=backTo;
    editor=make('section','cb-layout-editor');editor.setAttribute('aria-label','Edit on-screen controls');
    mount().append(editor);
    const toolbar=make('div','cb-layout-tools');
    const field=(title,el)=>{const label=make('label','',title);label.append(el);toolbar.append(label);return el;};
    const states=field('Loadout',make('select')),buttons=field('Control',make('select'));
    const range=title=>{const slider=make('input');slider.type='range';slider.step='0.5';return field(title,slider);};
    const width=range('Width'),height=range('Height');
    const visible=make('input');visible.type='checkbox';field('Show',visible);
    const reset=make('button','','Reset control'),done=make('button','','Done');
    toolbar.append(reset,done);
    const stage=make('div','cb-layout-stage');
    editor.append(stage,toolbar);
    function option(parent,value,label){
      const el=make('option','',label);el.value=value;parent.append(el);
    }
    const families=new Map();
    for(const [id,state] of profiles){
      let list=families.get(state.group);
      if(!list){list=make('optgroup');list.label=groups[state.group][0];states.append(list);families.set(state.group,list);}
      option(list,id,state.view?state.label.slice(list.label.length+3):state.label);
    }
    const label=id=>{
      if(chosenProfile.includes('-spicy')&&['play.dash','play.dive'].includes(id))return id==='play.dash'?'Dash / Swing':'Web zip';
      return labelFor(id)||({keyboard:'Full keyboard',stick:'Movement stick','board.apps':'Apps','board.search':'Search','board.remap':'Remap keys'})[id]||id.replace(/^(play|app)\./,'').replace(/([a-z])([A-Z])/g,'$1 $2');
    };
    function sync(){
      const b=box(chosenProfile,chosenControl),kb=chosenControl==='keyboard';
      const {w,h}=extent();
      width.min=kb?'24':String(Math.ceil(2200/w));width.max=kb?'225':'100';width.value=b.w*100;
      height.min=kb?'12':String(Math.ceil(2200/h));height.max='100';height.value=b.h*100;
      visible.disabled=kb;visible.checked=b.visible;buttons.value=chosenControl;
      for(const el of stage.children){
        const data=box(chosenProfile,el.dataset.id),selected=el.dataset.id===chosenControl;
        place(el,data);el.hidden=chosenControl==='keyboard'? !selected : el.dataset.id==='keyboard'||(!data.visible&&!selected);
        el.setAttribute('aria-pressed',String(selected));el.toggleAttribute('data-off',!data.visible);
      }
    }
    function draw(){
      buttons.replaceChildren();stage.replaceChildren();states.value=chosenProfile;
      const state=profiles.get(chosenProfile);
      const scope=state.group.startsWith('course')?'course':state.group==='entrance'?'cave':state.group==='revive'?'revive':'arcade';
      const ids=[...state.commands,...extraKeys('play.'+scope)];
      if(!ids.includes(chosenControl))chosenControl=ids[0];
      for(const id of ids){
        option(buttons,id,label(id));
        const el=make('button','cb-layout-control',label(id));el.dataset.id=id;
        if(id==='keyboard'){
          el.textContent='';el.className+=' cb-layout-keyboard';
          for(const row of win.MAXKeyboardLayout.rows){
            const line=make('span','cb-layout-row');
            for(const key of row){
              const cell=make('kbd','',key.label);
              cell.style.left=100*key.x/win.MAXKeyboardLayout.width+'%';
              cell.style.width=100*key.width/win.MAXKeyboardLayout.width+'%';line.append(cell);
            }
            el.append(line);
          }
        }
        el.addEventListener('pointerdown',e=>{
          if(e.button!==0||drag)return;
          e.preventDefault();chosenControl=id;sync();el.setPointerCapture(e.pointerId);
          drag={id:e.pointerId,box:box(chosenProfile,id),x:e.clientX,y:e.clientY};
        });
        el.addEventListener('pointermove',e=>{
          if(drag?.id!==e.pointerId)return;
          const {w,h}=extent(),b=drag.box;
          change(chosenProfile,id,{x:clamp(b.x+(e.clientX-drag.x)/w,-b.w/2+.025,1+b.w/2-.025),
            y:clamp(b.y+(e.clientY-drag.y)/h,-b.h/2+.025,1+b.h/2-.025)},false);
          sync();
        });
        const release=e=>{if(drag?.id===e.pointerId){drag=null;save();}};
        for(const event of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(event,release);
        el.addEventListener('click',()=>{chosenControl=id;sync();});
        stage.append(el);
      }
      sync();
    }
    states.addEventListener('change',()=>{chosenProfile=states.value;draw();});
    buttons.addEventListener('change',()=>{chosenControl=buttons.value;sync();});
    for(const [slider,axis] of [[width,'w'],[height,'h']])slider.addEventListener('input',()=>{
      change(chosenProfile,chosenControl,{[axis]:Number(slider.value)/100});sync();
    });
    visible.addEventListener('change',()=>{change(chosenProfile,chosenControl,{visible:visible.checked});sync();});
    reset.addEventListener('click',()=>{delete controls(chosenProfile,true)[chosenControl];save();sync();});
    done.addEventListener('click',()=>close());
    draw();states.focus();
  }
  return {profile,box,place,change,open,close,get editing(){return Boolean(editor);}};
};
