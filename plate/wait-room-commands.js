import {openWaitSpeechCommands} from './wait-speech-commands.js';
import {roomFileActions} from './wait-room-files.js';

const action=(id,label,run,disabled=false)=>({id,label,run,disabled});

// A page owns one observer. Leaving for a draft or another feature stops
// observation so an admission receipt cannot displace keyboard text entry.
function observePage(ctx,page,signature,refresh,release){
  const initial=signature();
  const timer=setInterval(()=>{
    if((!ctx.isPage || ctx.isPage(page.id)) && signature()!==initial)refresh();
  },750);
  ctx.show({...page,onClose(){clearInterval(timer);release?.();}});
}

function currentPlace(world){
  const state=world.waitRooms.state();
  const waiting=state.rooms.filter(room=>room.queuePosition>0)
    .map(room=>'Waiting for '+room.name+' · position '+room.queuePosition);
  return [state.currentRoom?.name||'Courtyard',...waiting].join(' · ');
}

export function openWaitRoomCommands(ctx,roomId=null){
  const {world}=ctx,rooms=world.waitRooms;
  const root=()=>openWaitRoomCommands(ctx);
  const inspect=id=>openWaitRoomCommands(ctx,id);
  const text=()=>openWaitTextCommands(ctx);
  const connection=()=>ctx.openConnection(root);
  const signature=()=>JSON.stringify([world.live(),rooms.available(),rooms.state().version,rooms.state().retention,world.chatVersion(),
    world.peerSession?.state().localSpeech,roomId && rooms.nearEntrance(rooms.state().rooms.find(room=>room.id===roomId))]);
  const status=[world.live()?'Shared World':'Device only',world.status().name].filter(Boolean).join(' · ');
  const base=[action('connection','Shared connection',connection),action('text','Text view',text),
    action('3d','Return to 3D',ctx.returnTo3D)];
  if(!rooms.available()){
    observePage(ctx,{id:'wait-rooms',title:'Wait 4 Me',description:status+' · Return to the courtyard or connect to a shared host.',
      items:base,back:ctx.back},signature,root);
    return;
  }
  const state=rooms.state(),scope=rooms.scope(),origin=state.currentId;
  function sameLocation(){
    if(rooms.scope()!==scope || !rooms.available() || rooms.state().currentId!==origin)
      throw Error('The current room changed. Reopen the room action.');
  }
  const send=async(command,next,observed=state)=>{
    sameLocation();
    const visit=ctx.currentVisit?.();
    const current=()=>rooms.scope()===scope && rooms.available() && (!visit || visit());
    let view;
    try{view=await rooms.command(observed.version===undefined?command:{...command,version:observed.version});}
    catch(error){if(current())throw error;return;}
    if(current())next(view);
  };
  const goToCurrent=view=>inspect(view.currentId);
  function speechAction(refresh){
    return action('speak','Speak here',()=>{sameLocation();openWaitSpeechCommands(ctx,refresh,true);},
      !state.canSpeak || (world.live() && !world.peerSession?.state().localSpeech));
  }
  const transcript=()=>world.chatLog().slice(-6).map(entry=>entry.name+' · '+(entry.entry?.text??'Audio'));
  const room=state.rooms.find(candidate=>candidate.id===roomId);
  if(roomId && !room){root();return;}
  const retention=!world.live()&&state.retention;
  const saveNote={saved:'Rooms saved on device',empty:'No saved rooms',session:'Session only · save failed',
    unavailable:'Device storage unavailable',conflict:'Session only · a different saved layout exists'}[retention];
  const location=[status,currentPlace(world),saveNote].filter(Boolean).join(' · ');
  const saveActions=['session','conflict','unavailable'].includes(retention)?
    [action('retry-save','Retry room save',()=>send({op:'retrySave'},()=>inspect(roomId)))]:[];
  saveActions.push(...roomFileActions(ctx,room,root,inspect,sameLocation));
  if(!room){
    const create=(admission,label)=>action('create-'+admission,label,()=>ctx.edit('Room name','',async name=>{
      const trimmed=name.trim();
      if(!trimmed || trimmed.length>64)throw Error('Enter a room name of 1–64 characters.');
      const latest=rooms.state(),existing=new Set(latest.rooms.map(r=>r.id));
      await send({op:'create',name:trimmed,admission},view=>{
        const created=view.rooms.find(r=>r.isOwner && !existing.has(r.id) && r.name===trimmed && r.parentId===origin);
        inspect(created?.id??null);
      },latest);
    },root));
    const items=state.rooms.filter(r=>r.parentId===origin || r.id===origin || r.queuePosition>0)
      .map(r=>action(r.id,r.name+(r.id===origin?' · here':r.queuePosition?' · waiting':''),()=>inspect(r.id)));
    items.push(create('open','Create open room'),create('approval','Create approval room'),speechAction(root),
      action('chat-options','Speech options',()=>openWaitSpeechCommands(ctx,root)),...saveActions,...base);
    observePage(ctx,{id:'wait-rooms',title:'Wait 4 Me',description:[location,...transcript()].join('\n'),items,back:ctx.back},signature,root);
    return;
  }
  const refresh=()=>inspect(room.id),items=[],here=origin===room.id;
  const describe=[location,room.admission==='approval'?'Owner admission':'Open admission'];
  if(room.canView){
    describe.push(room.occupancy+(room.capacity?' of '+room.capacity:'')+' inside · '+room.queueLength+' waiting');
    if(room.members?.length)describe.push('Present · '+room.members.map(person=>person.name).join(', '));
  }else describe.push('Room details are visible to members.');
  if(room.queuePosition){
    items.push(action('cancel','Cancel request',()=>send({op:'cancel',roomId},goToCurrent)));
  }else if(!here && room.parentId===origin){
    const near=rooms.nearEntrance(room),distance=rooms.entranceGuidance(room)?.distance;
    if(Number.isFinite(distance))describe.push('Entrance · '+distance.toFixed(1)+' m away');
    items.push(action('enter',near?(room.canEnter?'Join room':'Request entry'):'Approach entrance',
      ()=>send({op:'enter',roomId},goToCurrent),!near));
  }
  if(here){
    describe.push(...transcript());
    items.push(speechAction(refresh),action('chat-options','Speech options',()=>openWaitSpeechCommands(ctx,refresh)));
    items.push(action('leave','Leave room',()=>send({op:'leave',roomId},goToCurrent)));
  }
  if(room.isOwner){
    for(const [index,guest] of room.queue.entries()){
      items.push(action('admit-'+guest.id,'Admit '+guest.name,
        ()=>send({op:'admit',roomId,guestId:guest.id},refresh),Boolean(room.capacity && room.occupancy>=room.capacity)));
      if(index)items.push(action('priority-'+guest.id,'Prioritize '+guest.name,
        ()=>send({op:'prioritize',roomId,guestId:guest.id},refresh)));
    }
    const configure=changes=>{
      // Roster changes alone must not strand an open settings draft.
      const latest=rooms.state(),updated=latest.rooms.find(r=>r.id===roomId);
      const unchanged=updated?.isOwner && Object.keys(changes).every(key=>updated[key]===room[key]);
      return send({op:'configure',roomId,...changes},refresh,unchanged?latest:state);
    };
    items.push(action('settings','Room settings',()=>ctx.show({id:'wait-settings',title:room.name,
      description:[room.admission==='open'?'Open admission':'Owner admission',room.visibility==='public'?'Public view':'Members view',
        room.speech==='members'?'Members can speak':'Owner can speak',room.capacity?'Capacity '+room.capacity:'Unlimited capacity'].join(' · '),
      items:[
        action('admission',room.admission==='open'?'Require approval':'Open admission',()=>configure({admission:room.admission==='open'?'approval':'open'})),
        action('visibility',room.visibility==='public'?'Limit view to members':'Allow public viewing',()=>configure({visibility:room.visibility==='public'?'members':'public'})),
        action('speech',room.speech==='members'?'Limit speech to owner':'Allow member speech',()=>configure({speech:room.speech==='members'?'owner':'members'})),
        action('capacity','Set capacity',()=>ctx.edit('Capacity · 0 for unlimited',String(room.capacity),value=>{
          if(!/^\d+$/.test(value.trim()) || !Number.isSafeInteger(Number(value)))throw Error('Enter a whole number of spaces.');
          return configure({capacity:Number(value)});
        },refresh)),
        action('remove','Remove empty room',()=>send({op:'remove',roomId},root),Boolean(room.occupancy||room.queueLength||room.waitingRoomId))
      ],back:refresh})));
  }
  if(world.live() && room.canView){
    if(room.plateSubscription?.active)describe.push('3D plate paid through '+new Date(room.plateSubscription.paidThrough).toLocaleString());
    else items.push(action('quote','3D plate price',()=>send({op:'plateQuote',roomId},({plateTerms})=>{
      if(!plateTerms){ctx.toast('The host has no published price for a 3D plate.');refresh();return;}
      const price=plateTerms.units+' Gravy Globs for '+(plateTerms.periodMs/1000)+' seconds';
      ctx.show({id:'wait-plate-quote',title:room.name,description:price,items:[
        action('subscribe','Pay '+plateTerms.units+' Gravy Globs',()=>send({op:'subscribePlate',roomId,...plateTerms},refresh))
      ],back:refresh});
    })));
  }
  items.push(...saveActions,action('directory','Room directory',root),action('text','Text view',text),action('3d','Return to 3D',ctx.returnTo3D));
  observePage(ctx,{id:'wait-room',title:room.name,description:describe.join('\n'),items,back:root},signature,refresh);
}

export function openWaitTextCommands(ctx){
  const nav=ctx.navigation,refresh=()=>openWaitTextCommands(ctx);
  const scene=nav.read(),pos=scene.position,status=ctx.world.status();
  const describe=[scene.location,status.name||scene.actorName,ctx.world.live()?'Shared World':'Device only'];
  if(pos)describe.push('X '+Math.round(pos.x)+' · Y '+Math.round(pos.y)+' · Z '+Math.round(pos.z));
  if(scene.notice)describe.push(scene.notice);
  const items=scene.controls.map(item=>action(item.id,item.label,()=>nav.act(item.id)));
  items.push(action('rooms','Rooms',()=>openWaitRoomCommands(ctx)),action('places','Destinations',()=>{
    // These local stops share names but enter different places. Keep command ids and ordering intact.
    const local=ctx.world.live()?null:{
      'place:rat':'Trial gate','cabinet:subgame-2':'Cabinet',
      'place:course-rat-001':'Dock','map:rat-001':'Play Level 1'
    };
    const label=place=>local?.[place.id]?local[place.id]+' · '+place.label:place.label;
    const options=nav.read().destinations.map(place=>action(place.id,label(place),async()=>{
      await nav.travel(place.id);
      refresh();
    },place.available===false));
    ctx.show({id:'wait-text-places',title:'Destinations',items:options,back:refresh,onClose:()=>nav.release()});
  }),action('3d','Return to 3D',ctx.returnTo3D));
  const signature=()=>{
    const next=nav.read();
    return JSON.stringify([next.location,next.position && Object.values(next.position).map(Math.round),
      next.controls,ctx.world.status().name,ctx.world.live(),next.notice]);
  };
  observePage(ctx,{id:'wait-text',title:'Text world',description:describe.filter(Boolean).join('\n'),items,back:ctx.returnTo3D},
    signature,refresh,()=>nav.release());
}
