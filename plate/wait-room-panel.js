import {worldToPlate} from './world-coordinates.js';
import {unitsPerMetre} from './community-geometry.js';
import {WAIT_ROOM_REACH_MM} from './wait-rooms.js';

function element(tag,text){
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  return node;
}
function button(label,run){
  const control=element('button',label);
  control.type='button';control.addEventListener('click',run);return control;
}
function field(form,label,input){
  const wrapper=element('label',label);input.setAttribute('aria-label',label);wrapper.append(input);form.append(wrapper);
  return input;
}
function select(options,value){
  const menu=element('select');
  for(const [id,label] of options)menu.add(new Option(label,id));
  menu.value=value;return menu;
}
function placeStatus(state){
  const current=state.currentRoom,queues=state.rooms.filter(r=>r.queuePosition>0);
  return [current && (!current.waitingRoomFor || queues.length===0)?current.name:null,...queues.map(room=>
    room.name+' · place '+room.queuePosition+(Number.isInteger(room.queueLength)?' of '+room.queueLength:''))].filter(Boolean).join(' / ');
}

export function createWaitRoomPanel(world,selectedRoomId=null){
  const node=element('section');node.className='wait-rooms';
  const heading=element('h3','Rooms'),location=element('p'),list=element('select'),details=element('div'),navigation=element('div');
  list.setAttribute('aria-label','Choose a room');location.setAttribute('role','status');
  const configuration=element('div'),create=element('details'),form=element('form'),feedback=element('p');
  feedback.setAttribute('role','status');create.append(element('summary','Place a room here'),form);
  const name=field(form,'Room name',element('input'));name.required=true;name.maxLength=64;
  let lastState='',pending=false,selected=selectedRoomId,inspected=selectedRoomId;
  let editing=null;
  function settings(form,room){
    const admission=field(form,'Entry',select([['open','Open entry'],['approval','Owner approval']],room.admission));
    const capacity=field(form,'Capacity (0 = unlimited)',element('input'));
    capacity.type='number';capacity.min='0';capacity.step='1';capacity.required=true;capacity.value=String(room.capacity);
    const visibility=field(form,'Who can view',select([['public','Everyone'],['members','Members']],room.visibility));
    const speech=field(form,'Who can speak',select([['members','Members'],['owner','Owner']],room.speech));
    return ()=>({admission:admission.value,capacity:capacity.valueAsNumber,visibility:visibility.value,speech:speech.value});
  }
  const createValues=settings(form,{admission:'open',capacity:0,visibility:'public',speech:'members'});
  const place=element('button','Place room');place.type='submit';form.append(place);
  form.onsubmit=async e=>{
    e.preventDefault();
    const label=name.value.trim();if(!label)return;
    if(await command({op:'create',name:label,...createValues()})){name.value='';create.open=false;}
  };
  node.append(heading,location,navigation,list,details,configuration,create,feedback);
  async function command(value){
    if(pending)return false;
    pending=true;feedback.textContent='';node.setAttribute('aria-busy','true');
    try{await world.waitRooms.command(value);return true;}
    catch(e){feedback.textContent=e.message || 'Room request failed.';return false;}
    finally{pending=false;node.removeAttribute('aria-busy');lastState='';refresh();}
  }
  function choose(){
    selected=list.value;inspected=null;editing=null;lastState='';refresh();
  }
  list.addEventListener('change',choose);
  function refresh(){
    const state=world.waitRooms?.available?.()===false?null:world.waitRooms?.state();
    node.hidden=!state;if(!state)return;
    const candidate=state.rooms.find(r=>r.id===selected);
    const inReach=candidate?world.waitRooms.nearEntrance?.(candidate)!==false:true;
    const key=JSON.stringify([state,selected,inspected,inReach]);if(key===lastState)return;
    lastState=key;
    const current=state.currentRoom,queues=state.rooms.filter(r=>r.queuePosition>0);
    location.textContent=placeStatus(state);location.hidden=!location.textContent;
    navigation.replaceChildren();
    if(current)navigation.append(button('Leave '+current.name,()=>command({op:'leave'})));
    for(const waiting of queues)navigation.append(button('Cancel request for '+waiting.name,()=>command({op:'cancel',roomId:waiting.id})));
    const choices=state.rooms.filter(r=>r.parentId===state.currentId || r.id===state.currentId ||
      r.queuePosition>0 || r.id===selected && r.id===selectedRoomId);
    list.hidden=details.hidden=!choices.length;
    if(!choices.length){configuration.replaceChildren();editing=null;selected=null;inspected=null;return;}
    if(!choices.some(r=>r.id===selected))selected=choices.find(r=>r.id!==state.currentId)?.id??choices[0].id;
    list.replaceChildren(...choices.map(r=>new Option(r.name,r.id)));list.value=selected;
    const room=choices.find(r=>r.id===selected),inspecting=inspected===room.id;
    details.replaceChildren();
    if(room.canView && !inspecting)details.append(button('View room',()=>{inspected=room.id;refresh();}));
    if(inspecting && room.canView){
      const count=room.occupancy+(room.capacity?' of '+room.capacity:'')+' inside';
      details.append(element('p',[count,room.queueLength+' waiting',room.admission==='approval'?'Owner approval':'Open entry',
        room.speech==='owner'?'Owner can speak':'Members can speak'].join(' · ')));
    }
    if(room.parentId===state.currentId && room.id!==state.currentId && !room.queuePosition){
      const nearby=world.waitRooms.nearEntrance?.(room)!==false;
      const enter=button(nearby?(room.canEnter?'Enter room':'Request entry'):'Approach the room entrance',
        ()=>command({op:'enter',roomId:room.id}));
      enter.disabled=!nearby;details.append(enter);
    }
    if(!room.isOwner){configuration.replaceChildren();editing=null;return;}
    if(inspecting && room.canView){
      for(const [i,guest] of (room.queue??[]).entries()){
        const row=element('div');row.append(element('span',(i+1)+'. '+guest.name));
        if(!room.capacity || room.occupancy<room.capacity)row.append(button('Admit '+guest.name,()=>command({op:'admit',roomId:room.id,guestId:guest.id})));
        if(i>0)row.append(button('Move '+guest.name+' to first',()=>command({op:'prioritize',roomId:room.id,guestId:guest.id})));
        details.append(row);
      }
    }
    // Preserve an open settings form (including its focused control) across
    // roster changes, including an admission decided by another session.
    if(editing?.id!==room.id){
      const wrapper=element('details'),config=element('form'),values=settings(config,room);
      const save=element('button','Save room settings');save.type='submit';config.append(save);
      const remove=button('Remove empty room',()=>command({op:'remove',roomId:room.id}));
      config.onsubmit=async e=>{e.preventDefault();if(await command({op:'configure',roomId:room.id,...values()}))wrapper.open=false;};
      wrapper.append(element('summary','Room settings'),config,remove);editing={id:room.id,wrapper};
      configuration.replaceChildren(wrapper);
    }
  }
  refresh();return {node,refresh};
}

// Labels share the camera projection and physical coordinates of spatial
// speech. A room can anchor new rooms at any position in its own interior.
export function createWaitRoomOverlay(root,openChat){
  const layer=element('div');layer.className='wait-room-markers';
  const current=button('',()=>openChat(null));current.className='wait-room-progress';
  layer.append(current);root.append(layer);
  const nodes=new Map();let state=null,lastRead=-Infinity;
  return (world,project,actor,outerMetres,visible,time)=>{
    layer.hidden=!visible;
    if(!visible || world.waitRooms?.available?.()===false){layer.hidden=true;lastRead=-Infinity;return;}
    if(time-lastRead>=180){state=world.waitRooms?.state();lastRead=time;}
    if(!state){layer.hidden=true;return;}
    const status=placeStatus(state);
    current.hidden=!status;if(current.textContent!==status)current.textContent=status;
    const seen=new Set(),spots=[];
    let nearest=null,reach=WAIT_ROOM_REACH_MM/1000*unitsPerMetre;
    for(const room of state.rooms){
      if(room.parentId!==state.currentId || !room.anchor)continue;
      const a=room.anchor,point=worldToPlate(a.x/1000,a.y/1000,a.z/1000);
      const distance=Math.hypot(point.x-actor.x,point.y-actor.y,point.z-actor.z);
      if(distance<reach){nearest=room;reach=distance;}
      if(distance>outerMetres*unitsPerMetre)continue;
      const at=project(point);if(!at)continue;
      const overlap=spots.find(p=>Math.abs(at.x-p.x)*root.clientWidth<45 && Math.abs(at.y-p.y)*root.clientHeight<34);
      if(overlap){overlap.rooms.push(room);continue;}
      spots.push({...at,rooms:[room]});
    }
    for(const spot of spots){
      const room=spot.rooms[0];seen.add(room.id);
      let marker=nodes.get(room.id);
      if(!marker){marker=button('',()=>openChat(room.id));nodes.set(room.id,marker);layer.append(marker);}
      const label=spot.rooms.length===1?room.name:room.name+' +'+(spot.rooms.length-1);
      if(marker.textContent!==label)marker.textContent=label;
      marker.style.left=spot.x*100+'%';marker.style.top=spot.y*100+'%';
    }
    for(const [id,marker] of nodes)if(!seen.has(id)){marker.remove();nodes.delete(id);}
    return nearest;
  };
}
