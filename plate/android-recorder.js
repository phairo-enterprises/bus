import {openAndroidAtlas} from './android-atlas.js';

const key=(id,label,run,disabled=false)=>({id,label,run,disabled});
const number=value=>Number.isFinite(value)?value.toFixed(1):'—';

function reading(s){
  const m=s?.metrics;
  const lines=[s?.status];
  if(s?.active && Number.isFinite(m?.xMetres)){
    lines.push([m.mode,Number.isFinite(m.speedMps)?number(m.speedMps)+' m/s':'Speed unknown',
      m.steps+' steps'].join(' · '),
      'East '+number(m.xMetres)+' m · North '+number(m.zMetres)+' m · ±'+number(m.accuracyMetres)+' m',
      m.source && 'Position source · '+m.source,s.quality);
  }
  if(s?.feedback)lines.push(s.feedback);
  return lines.filter(Boolean).join('\n');
}

// Keep the keyboard's existing field and actions. Android information belongs
// to the active world scene. Retire the old display before mounting its successor.
function worldCommands(base,android,display){
  const invalidate=base.invalidate??(()=>{});
  let placement,panel;
  function mount(page){
    // A native response can refresh the actions on the same open page.
    // Keep that page in world space even while marking corners on a moving phone.
    if(placement?.id!==page.id)placement={id:page.id};
    const view=display({...page,placement,game:base.game,renderer:base.renderer,android,invalidate});
    if(page.id!=='android-field')panel=page.id.startsWith('android-atlas')?'atlas':'recorder';
    const release=android.observe?.(panel);
    invalidate();
    return {
      update(changes){view.update(changes);invalidate();},
      close(){release?.();view.close();invalidate();}
    };
  }
  function show({id,title,description,content,items,back,onClose,trail,world}){
    let view;
    base.show({id,title,items,back,onClose(){
      view?.close();
      onClose?.();
    }});
    if(!base.isPage(id))return;
    view=mount({id,title,lines:[title,...(description || '').split('\n').filter(Boolean)],trail,content,...world});
    return view;
  }
  function edit(label,value,submit,cancel,onClose){
    let view,closed=false;
    base.edit(label,value,text=>{
      try{return submit(text);}
      catch(error){view?.update({lines:[label,error.message]});}
    },cancel,()=>{
      closed=true;view?.close();onClose?.();
    },false);
    if(!closed && base.currentVisit()()){
      view=mount({id:'android-field',title:label,lines:[label]});
    }
  }
  return {...base,android,show,edit};
}

function decimal(value){
  if(!value.trim() || !Number.isFinite(Number(value)))throw Error('Enter a finite number.');
  return Number(value);
}

// No second action surface. Commands, confirmations, and numeric fields all
// use the current MAX keyboard, including remaps and Back.
export function openAndroidRecorder(base,android,display,back=base.back){
  const ctx=worldCommands(base,android,display);
  const state=()=>android.state?.recorder;
  const send=(action,args={})=>android.send(action,args);
  function watch(page,update){
    const listener=()=>{if(ctx.isPage(page.id))update();};
    window.addEventListener('max-android-state',listener);
    return ctx.show({...page,onClose(){
      window.removeEventListener('max-android-state',listener);
      page.onClose?.();
    }});
  }
  function home(){
    const s=state(),title='Android walking and running';
    const shape=r=>[r?.active,r?.asking,r?.gps,r?.wifi,r?.frame,r?.endpoint].join('/');
    const before=shape(s);
    const items=[
      s?.active?key('stop','Stop recording',()=>send('stop',{frame:s.frame}),!s.frame):
        key('start','Start recording',()=>send('start'),!s || s.asking),
      key('options','Recording options',options),
      key('corrections','Correct the path',()=>corrections(s.frame),!s?.frame),
      key('atlas','Photos, video and local map',()=>openAndroidAtlas(ctx,home)),
      key('export','Export movement for MAX',()=>{send('sessions');sessions();},!s),
      key('data','Local data',data)
    ];
    if(s?.endpoint)items.push(key('parked','Attach parked Comma endpoint',()=>parked(s),!s.frame));
    const view=watch({id:'android-recorder',title,description:reading(s),trail:s?.trail??[],items,back},()=>{
      const next=state();
      if(shape(next)!==before)home();
      else view?.update({lines:[title,...reading(next).split('\n')],trail:next?.trail??[]});
    });
  }
  function options(){
    const s=state();
    const locked=!s || s.active || s.asking;
    const gps=Boolean(s?.gps),wifi=Boolean(s?.wifi);
    const description=['GPS fixes and local accuracy · '+(gps?'On':'Off'),
      'Wi-Fi landmarks · '+(wifi?'On':'Off'),
      locked?'Options locked during recording.':'Optional sources for the next recording.'].join('\n');
    watch({id:'android-options',title:'Recording options',description,back:home,items:[
      {...key('gps','GPS',()=>send('options',{gps:!gps}),locked),pressed:gps},
      {...key('wifi','Wi-Fi',()=>send('options',{wifi:!wifi}),locked),pressed:wifi}
    ]},()=>{
      const next=state();
      if(s?.active!==next?.active || s?.asking!==next?.asking || s?.gps!==next?.gps || s?.wifi!==next?.wifi)options();
    });
  }
  function corrections(frame){
    const apply=(action,args={})=>{
      if(state()?.frame!==frame){home();ctx.toast('Recording changed.');return;}
      send(action,{frame,...args});
      home();
    };
    const cancel=()=>state()?.frame===frame?corrections(frame):home();
    function heading(){
      ctx.edit('Degrees clockwise from north','',value=>{
        const degrees=decimal(value);
        if(degrees<0 || degrees>=360)throw Error('Enter a direction from 0 to less than 360 degrees.');
        apply('heading',{degrees});
      },cancel);
    }
    function position(east=''){
      ctx.edit('East · metres',east,value=>{
        const x=decimal(value);
        ctx.edit('North · metres','',north=>apply('position',{x,z:decimal(north)}),()=>position(value));
      },cancel);
    }
    watch({id:'android-corrections',title:'Correct the path',description:'Local recording frame · '+frame,
      items:[key('heading','Set walking direction',heading),key('position','Confirm position',()=>position()),
        key('patrol','Apply a Patrol report',()=>apply('patrol')),key('copy','Copy recording reference',()=>apply('copy'))],
      back:home},()=>{if(state()?.frame!==frame)home();});
  }
  function parked({frame,endpoint}){
    const valid=()=>state()?.frame===frame && state()?.endpoint===endpoint;
    watch({id:'android-attach',title:'Attach parked Comma endpoint?',
      description:'Link the selected trip, segment and sample to the active recording at the current phone time.\n'+endpoint,
      items:[key('cancel','Cancel',home),key('attach','Attach',()=>{
        if(valid())send('attach',{frame,endpoint,confirm:true});
        home();
      })],back:home},()=>{if(!valid())home();});
  }
  function sessions(){
    const signature=s=>JSON.stringify([s?.loading,s?.sessions,s?.feedback]);
    const s=state(),before=signature(s);
    const rows=s?.loading?[]:s?.sessions??[];
    function select({id,label,pages}){
      const save=page=>{send('export',{id,page});home();};
      if(pages===1){save(0);return;}
      ctx.show({id:'android-export-page',title:'Export movement',description:label,back:sessions,
        items:Array.from({length:pages},(_,page)=>key('part-'+page,'Part '+(page+1)+' of '+pages,()=>save(page)))});
    }
    watch({id:'android-export',title:'Export a recording',back:home,
      description:s?.loading?'':rows.length?'Select a recording.':s?.feedback || 'No recording contains movement yet.',
      items:rows.map(row=>key(row.id,row.label,()=>select(row)))},()=>{if(signature(state())!==before)sessions();});
  }
  function data(){
    const locked=()=>!state() || state().active || state().asking;
    function confirm(){
      watch({id:'android-erase',title:'Erase recordings and maps?',
        description:'Remove recordings, learned places and captured maps from the app. Existing exports remain in place.',
        items:[key('cancel','Cancel',data),key('erase','Erase',()=>{
          if(!locked())send('erase',{confirm:true});
          home();
        })],back:data},()=>{if(locked())data();});
    }
    const busy=locked();
    watch({id:'android-data',title:'Local data',description:busy?'Stop recording before erasing local data.':
      'Recordings, learned places and maps stay on the phone until export or removal.',
      items:[key('remove','Erase all local recordings and maps',confirm,busy)],back:home},
      ()=>{if(locked()!==busy)data();});
  }
  home();
}
