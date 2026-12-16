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

function entranceDescription(room,guidance){
  const {x,y,z}=room.anchor,point=worldToPlate(x/1000,y/1000,z/1000);
  const coordinates='X '+Math.round(point.x)+' · Y '+Math.round(point.y)+' · Z '+Math.round(point.z);
  if(!guidance)return 'Entrance · '+coordinates;
  const {distance,right,forward,up,hasDepth}=guidance;
  const offsets=[];
  function offset(metres,positive,negative){
    if(Math.abs(metres)>=0.05)offsets.push(Math.abs(metres).toFixed(1)+' m '+(metres>0?positive:negative));
  }
  offset(right,'right','left');
  if(hasDepth)offset(forward,'forward','backward');
  offset(up,'above','below');
  return 'Entrance · '+coordinates+' · '+distance.toFixed(1)+' m away'+
    (offsets.length?' ('+offsets.join(', ')+')':'')+'. Entry opens within '+WAIT_ROOM_REACH_MM/1000+' m.';
}

function periodLabel(ms){
  for(const [unit,period] of [['day',86400000],['hour',3600000],['minute',60000],['second',1000],['millisecond',1]]){
    if(ms%period===0){const amount=ms/period;return amount+' '+unit+(amount===1?'':'s');}
  }
}
export function createWaitRoomPanel(world,selectedRoomId=null,{tableView=false}={}){
  const node=element('section');node.className='wait-rooms';
  const heading=element('h3',tableView?'Chat tables':'Rooms'),location=element('p'),list=element('select'),details=element('div'),navigation=element('div');
  list.setAttribute('aria-label','Choose a room');location.setAttribute('role','status');
  const configuration=element('div'),create=element('details'),form=element('form'),feedback=element('p');
  feedback.setAttribute('role','status');create.append(element('summary','Place a room here'),form);
  const name=field(form,'Room name',element('input'));name.required=true;name.maxLength=64;
  let lastState='',pending=null,displayed=null,selected=selectedRoomId,inspected=selectedRoomId;
  const currentScope=()=>world.waitRooms?.scope?.()??world.plateScope;
  let editing=null,quote=null,scope=currentScope();
  const entranceHint=element('p');
  const table=tableView?element('table'):null;
  if(table){
    table.setAttribute('aria-label','Chat tables at this location');
    const header=table.createTHead().insertRow();
    for(const label of ['Table','Entry']){
      const cell=element('th',label);cell.scope='col';header.append(cell);
    }
    table.createTBody();
  }
  const empty=element('p','No chat tables here yet.');
  empty.hidden=true;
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
  node.append(heading,location,navigation,table??list,empty,details,configuration,create,feedback);
  function releaseRequest(){
    pending=null;node.removeAttribute('aria-busy');
  }
  async function command(value,onSuccess,from=displayed){
    if(!from || from.scope!==currentScope()){refresh();return false;}
    if(pending)return false;
    const request={op:value.op};
    const current=()=>pending===request && from.scope===currentScope();
    pending=request;feedback.textContent='';node.setAttribute('aria-busy','true');
    try{
      const result=await world.waitRooms.command(from.version===undefined?value:{...value,version:from.version});
      if(!current())return false;
      onSuccess?.(result);return true;
    }catch(e){
      if(current())feedback.textContent=e.message || 'Room request failed.';
      return false;
    }finally{
      if(pending===request){releaseRequest();lastState='';refresh();}
    }
  }
  function choose(){
    selectRoom(list.value);
  }
  function selectRoom(id){
    if(id!==selected && pending?.op==='plateQuote')releaseRequest();
    selected=id;inspected=null;editing=null;quote=null;feedback.textContent='';lastState='';refresh();
  }
  list.addEventListener('change',choose);
  function plateTerms(room,send){
    const sub=room.plateSubscription,shared=world.live();
    if(sub?.paidThrough){
      const end=new Date(sub.paidThrough);
      details.append(element('p',(sub.active?'3D plate paid through ':'Last 3D plate term ended ')+end.toLocaleString()));
      if(sub.active)return;
    }
    if(!shared){
      details.append(element('p','This chat is saved on this device. A paid 3D plate requires a chat in the shared session.'));
      return;
    }
    if(quote?.roomId===room.id && quote.scope===scope){
      const terms=quote.terms,price=terms.units+' Gravy Globs for '+periodLabel(terms.periodMs);
      details.append(element('p','3D plate for '+room.name+' · one paid term.'),
        button('Pay '+price,()=>{
          if(quote?.scope!==currentScope() || quote?.roomId!==room.id)return refresh();
          quote=null;
          return send({op:'subscribePlate',roomId:room.id,...terms},()=>{feedback.textContent='3D plate subscription recorded.';});
        }),button('Cancel quote',()=>{quote=null;lastState='';refresh();}));
    }else{
      details.append(button('Get 3D plate subscription price',()=>{
        const origin=scope;
        return send({op:'plateQuote',roomId:room.id},result=>{
          if(origin!==currentScope() || room.id!==selected)return;
          const terms=result?.plateTerms;
          if(terms && (typeof terms.units==='string'||Number.isSafeInteger(terms.units)) && /^[1-9][0-9]*$/.test(terms.units) &&
              Number.isSafeInteger(terms.periodMs) && terms.periodMs>0){
            quote={roomId:room.id,scope:origin,terms};
          }else feedback.textContent='This host has not published a subscription price and term.';
        });
      }));
    }
  }
  function refresh(){
    if(scope!==currentScope()){
      scope=currentScope();selected=inspected=editing=quote=null;lastState='';feedback.textContent='';
      displayed=null;releaseRequest();
    }
    const state=world.waitRooms?.available?.()===false?null:world.waitRooms?.state();
    if(displayed && (!state || displayed.currentId!==state.currentId)){
      displayed=quote=null;feedback.textContent='';lastState='';releaseRequest();
    }
    node.hidden=!state;if(!state)return;
    const candidate=state.rooms.find(r=>r.id===selected);
    const inReach=candidate?world.waitRooms.nearEntrance?.(candidate)!==false:true;
    function updateEntrance(room){
      const label=entranceDescription(room,world.waitRooms.entranceGuidance?.(room));
      if(entranceHint.textContent!==label)entranceHint.textContent=label;
    }
    const key=JSON.stringify([state,selected,inspected,inReach]);
    if(key===lastState){
      if(candidate && entranceHint.parentNode===details)updateEntrance(candidate);
      return;
    }
    lastState=key;
    // Keep the originating seat and roster on each rendered action.
    const from=displayed={scope,version:state.version,currentId:state.currentId};
    const send=(value,done)=>command(value,done,from);
    const current=state.currentRoom,queues=state.rooms.filter(r=>r.queuePosition>0);
    location.textContent=placeStatus(state);
    location.hidden=!location.textContent;
    if(tableView)create.querySelector('summary').textContent=current?'Create a subchat here':'Create a chat table here';
    navigation.replaceChildren();
    if(current)navigation.append(button('Leave '+current.name,()=>send({op:'leave',roomId:current.id})));
    for(const waiting of queues)navigation.append(button('Cancel request for '+waiting.name,()=>send({op:'cancel',roomId:waiting.id})));
    const choices=state.rooms.filter(r=>r.parentId===state.currentId || r.id===state.currentId ||
      r.queuePosition>0 || r.id===selected && r.id===selectedRoomId);
    list.hidden=details.hidden=!choices.length;
    if(table){table.hidden=!choices.length;empty.hidden=Boolean(choices.length);}
    if(!choices.length){configuration.replaceChildren();editing=null;selected=null;inspected=null;return;}
    if(!choices.some(r=>r.id===selected))selected=choices.find(r=>r.id!==state.currentId)?.id??choices[0].id;
    if(table){
      table.tBodies[0].replaceChildren(...choices.map(r=>{
        const row=element('tr'),nameCell=element('td'),select=button(r.name,()=>selectRoom(r.id));
        select.setAttribute('aria-pressed',String(selected===r.id));nameCell.append(select);
        const status=r.id===state.currentId?'Here':r.queuePosition?'Waiting · '+r.queuePosition:
          r.admission==='approval'?'Approval':r.canEnter?'Open':'Request entry';
        row.append(nameCell,element('td',status));return row;
      }));
    }else{list.replaceChildren(...choices.map(r=>new Option(r.name,r.id)));list.value=selected;}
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
      if(tableView && room.anchor){
        updateEntrance(room);
        details.append(entranceHint);
      }
      const enter=button(nearby?(room.canEnter?'Enter room':'Request entry'):'Approach the room entrance',
        ()=>send({op:'enter',roomId:room.id}));
      enter.disabled=!nearby;details.append(enter);
    }
    if(room.canView && (inspecting||tableView))plateTerms(room,send);
    if(!room.isOwner){configuration.replaceChildren();editing=null;return;}
    if(inspecting && room.canView){
      for(const [i,guest] of (room.queue??[]).entries()){
        const row=element('div');row.append(element('span',(i+1)+'. '+guest.name));
        if(!room.capacity || room.occupancy<room.capacity)row.append(button('Admit '+guest.name,()=>send({op:'admit',roomId:room.id,guestId:guest.id})));
        if(i>0)row.append(button('Move '+guest.name+' to first',()=>send({op:'prioritize',roomId:room.id,guestId:guest.id})));
        details.append(row);
      }
    }
    // Preserve an open settings form (including its focused control) across
    // roster changes, including an admission decided by another session.
    const rules=JSON.stringify([state.currentId,room.id,room.admission,room.capacity,room.visibility,room.speech]);
    if(editing?.rules!==rules){
      const wrapper=element('details'),config=element('form'),values=settings(config,room);
      const save=element('button','Save room settings');save.type='submit';config.append(save);
      const apply=value=>editing?.wrapper===wrapper && command(value);
      const remove=button('Remove empty room',()=>apply({op:'remove',roomId:room.id}));
      config.onsubmit=async e=>{e.preventDefault();if(await apply({op:'configure',roomId:room.id,...values()}))wrapper.open=false;};
      wrapper.append(element('summary','Room settings'),config,remove);editing={rules,wrapper};
      configuration.replaceChildren(wrapper);
    }
  }
  refresh();return {node,refresh};
}

// Labels share the camera projection and physical coordinates of spatial
// speech. A room can anchor new rooms at any position in its own interior.
export function createWaitRoomOverlay(root,openChat,{keyboardOnly=false}={}){
  const layer=element('div');layer.className='wait-room-markers';
  const markerFor=id=>keyboardOnly?element('span'):button('',()=>openChat(id));
  const current=markerFor(null);current.className='wait-room-progress';
  layer.append(current);root.append(layer);
  const nodes=new Map();
  return (world,project,actor,outerMetres,visible)=>{
    const state=visible && world.waitRooms?.available?.()!==false && world.waitRooms?.state();
    const hidden=!state;
    if(layer.hidden!==hidden)layer.hidden=hidden;
    if(hidden)return;
    const status=placeStatus(state),empty=!status;
    if(current.hidden!==empty)current.hidden=empty;
    if(current.textContent!==status)current.textContent=status;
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
      if(!marker){marker=markerFor(room.id);nodes.set(room.id,marker);layer.append(marker);}
      const label=spot.rooms.length===1?room.name:room.name+' +'+(spot.rooms.length-1);
      if(marker.textContent!==label)marker.textContent=label;
      marker.style.left=spot.x*100+'%';marker.style.top=spot.y*100+'%';
    }
    for(const [id,marker] of nodes)if(!seen.has(id)){marker.remove();nodes.delete(id);}
    return nearest;
  };
}
