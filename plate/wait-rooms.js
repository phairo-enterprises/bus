// The device and the host use one admission model. Owner keys remain private.
export const emptyWaitRooms=()=>({version:0,next:1,rooms:[],locations:{}});
export const WAIT_ROOM_REACH_MM=3000;
const catalogLimit=512,ownerLimit=64;
const find=(book,id)=>book.rooms.find(r=>r.id===id);
const fail=message=>{throw new Error(message);};
const inside=(book,id,ancestor)=>{
  for(let room=find(book,id);room;room=find(book,room.parentId))if(room.id===ancestor)return true;
  return false;
};
const occupancy=(book,room)=>Object.values(book.locations).filter(id=>inside(book,id,room.id)).length;
const hasSpace=(book,room)=>room.capacity===0||occupancy(book,room)<room.capacity;
const waiting=(room,id)=>room.queue.some(guest=>guest.id===id);
const rules={capacity:0,admission:'open',visibility:'public',speech:'members'};
function settings(cmd,prior=rules){
  const {capacity=prior.capacity,admission=prior.admission,visibility=prior.visibility,speech=prior.speech}=cmd;
  if(!Number.isSafeInteger(capacity)||capacity<0||!['open','approval'].includes(admission)||
      !['public','members'].includes(visibility)||!['members','owner'].includes(speech))fail('Choose valid room rules and a nonnegative capacity (0 is unlimited).');
  return {capacity,admission,visibility,speech};
}
function add(book,name,parentId,anchor,owner,config,waitingRoomFor=null){
  if(book.rooms.length>=catalogLimit)fail('The room catalogue is full. Remove an unused room before creating another.');
  if(!waitingRoomFor && book.rooms.filter(r=>r.owner===owner&&!r.waitingRoomFor).length>=ownerLimit)fail('Remove an unused room before creating another.');
  const room={id:'cubby-'+book.next++,name,parentId,anchor:{x:anchor.x,y:anchor.y,z:anchor.z},owner,
    ...config,waitingRoomFor,waitingRoomId:null,queue:[]};
  book.rooms.push(room);
  return room;
}
function clearQueues(book,id,keep=new Set()){
  for(const r of book.rooms)if(!keep.has(r.id)&&waiting(r,id))r.queue=r.queue.filter(g=>g.id!==id);
}
function heldQueues(book,location){
  const ids=new Set();
  for(let at=find(book,location);at;at=find(book,at.parentId)){
    for(let target=find(book,at.waitingRoomFor);target;target=find(book,target.waitingRoomFor))ids.add(target.id);
  }
  return ids;
}
function move(book,id,destination){
  if(destination)book.locations[id]=destination;
  else delete book.locations[id];
  clearQueues(book,id,heldQueues(book,destination));
}
function promote(book){
  // Walking out or expiring a seat may free another room upstream.
  let changed;
  do{
    changed=false;
    for(const r of book.rooms)while(r.admission==='open'&&r.queue.length&&hasSpace(book,r)){
      const guest=r.queue.shift();
      move(book,guest.id,r.id);changed=true;
    }
  }while(changed);
}
export function pruneWaitRooms(book,active){
  let changed=false;
  for(const id of Object.keys(book.locations))if(!active.has(id)){move(book,id,null);changed=true;}
  if(changed){promote(book);book.version++;}
  return changed;
}
export function roomAccess(book,actor){
  const room=find(book,book.locations[actor.id]);
  return {id:room?.id??null,canSpeak:!room||room.speech==='members'||room.owner===actor.owner};
}
export function waitRoomView(book,actor){
  const currentId=book.locations[actor.id]??null,current=find(book,currentId);
  const atWaiting=heldQueues(book,currentId);
  const rooms=book.rooms.filter(r=>r.id===currentId||r.parentId===currentId||r.id===current?.parentId||atWaiting.has(r.id))
    .filter(r=>!r.waitingRoomFor||r.id===currentId||atWaiting.has(r.id)||r.owner===actor.owner||waiting(find(book,r.waitingRoomFor),actor.id)).map(r=>{
      const isOwner=r.owner===actor.owner,member=inside(book,currentId,r.id);
      const canView=isOwner||member||r.visibility==='public';
      const position=r.queue.findIndex(g=>g.id===actor.id)+1;
      return {id:r.id,name:r.name,parentId:r.parentId,anchor:r.anchor,waitingRoomId:r.waitingRoomId,waitingRoomFor:r.waitingRoomFor,
        plateSubscription:canView && r.plateSubscription ? {...r.plateSubscription}:null,
        capacity:r.capacity,admission:r.admission,speech:r.speech,visibility:r.visibility,isOwner,canView,
        canEnter:member||hasSpace(book,r)&&(r.admission==='open'||isOwner),canSpeak:currentId===r.id&&(isOwner||r.speech==='members'),
        occupancy:canView?occupancy(book,r):null,queueLength:canView?r.queue.length:null,queuePosition:position,
        queue:canView?r.queue.map(({id,name})=>({id,name})):[]};
    });
  return {version:book.version,currentId,currentRoom:rooms.find(r=>r.id===currentId)??null,rooms,
    waitingFor:[...atWaiting].find(id=>waiting(find(book,id),actor.id))??null,canSpeak:roomAccess(book,actor).canSpeak};
}
export function changeWaitRoom(book,actor,cmd){
  if(!cmd||typeof cmd!=='object')fail('Choose a room action.');
  const currentId=book.locations[actor.id]??null,room=find(book,cmd.roomId);
  if(cmd.op==='create'){
    const name=typeof cmd.name==='string'?cmd.name.trim():'';
    if(!name||name.length>64||!actor.anchor||!['x','y','z'].every(k=>Number.isSafeInteger(actor.anchor[k])))fail('Choose a room name and a world position.');
    add(book,name,currentId,actor.anchor,actor.owner,settings(cmd));
  }else if(cmd.op==='leave'){
    if(!currentId||cmd.roomId!==currentId)return;
    move(book,actor.id,find(book,currentId).parentId);
  }else{
    if(!room)fail('Room unavailable.');
    if(cmd.op==='enter'){
      if(currentId===room.id||waiting(room,actor.id))return;
      if(room.parentId!==currentId || room.waitingRoomFor&&!waitRoomView(book,actor).rooms.some(r=>r.id===room.id))fail('Enter through the parent room.');
      const at=actor.anchor;
      if(!at||Math.hypot(at.x-room.anchor.x,at.y-room.anchor.y,at.z-room.anchor.z)>=WAIT_ROOM_REACH_MM)fail('Move within three metres of the room entrance.');
      let destination=room;
      while(!hasSpace(book,destination)||destination.admission==='approval'&&destination.owner!==actor.owner){
        if(!waiting(destination,actor.id))destination.queue.push({id:actor.id,name:actor.name});
        if(!destination.waitingRoomId)destination.waitingRoomId=add(book,'Waiting for '+destination.name,destination.parentId,
          destination.anchor,destination.owner,rules,destination.id).id;
        destination=find(book,destination.waitingRoomId);
      }
      move(book,actor.id,destination.id);
    }else if(cmd.op==='cancel'){
      if(!waiting(room,actor.id))return;
      move(book,actor.id,room.parentId);
    }else{
      if(room.owner!==actor.owner)fail('Only the room owner can change admission.');
      if(cmd.op==='configure')Object.assign(room,settings(cmd,room));
      else if(cmd.op==='remove'){
        if(room.queue.length||occupancy(book,room)||book.rooms.some(r=>r.parentId===room.id||r.waitingRoomFor===room.id))fail('Remove empty inner and waiting rooms first.');
        const target=find(book,room.waitingRoomFor);
        if(target)target.waitingRoomId=null;
        book.rooms.splice(book.rooms.indexOf(room),1);
      }
      else if(cmd.op==='admit'||cmd.op==='prioritize'){
        const index=room.queue.findIndex(g=>g.id===cmd.guestId);
        if(index<0)fail('The guest is no longer waiting.');
        if(cmd.op==='prioritize')room.queue.unshift(...room.queue.splice(index,1));
        else{
          if(!hasSpace(book,room))fail('The room is full.');
          move(book,cmd.guestId,room.id);
        }
      }else fail('Unknown room action.');
    }
  }
  promote(book);book.version++;
}

const deviceKey='max.wait-rooms.device.v1';
const layoutSchema='max.device-room-layout.v1';
const roomFields=['id','parentId','name','anchor',...Object.keys(rules)];
const exactFields=(row,keys)=>row && typeof row==='object' && !Array.isArray(row) &&
  Object.keys(row).length===keys.length && keys.every(k=>Object.hasOwn(row,k));
function deviceLayout(book,place){
  const rooms=book.rooms.filter(r=>!r.waitingRoomFor).map(r=>({
    id:r.id,parentId:r.parentId,name:r.name,anchor:{x:r.anchor.x,y:r.anchor.y,z:r.anchor.z},...settings(r)
  }));
  return {schema:layoutSchema,place,rooms};
}
// Parents precede children in the authored book. Imported IDs are package-local
// references, never authority to replace an existing room or restore a seat.
function appendLayout(book,layout,place){
  if(!exactFields(layout,['schema','place','rooms'])||layout.schema!==layoutSchema||layout.place!==place||
      !Array.isArray(layout.rooms)||!layout.rooms.length||layout.rooms.length>ownerLimit)
    fail('Choose a device layout for the current place with 1–64 rooms.');
  const ids=new Map([[null,null]]);
  for(const r of layout.rooms){
    if(!exactFields(r,roomFields)||typeof r.id!=='string'||!/^cubby-[1-9]\d*$/.test(r.id)||ids.has(r.id)||
        !ids.has(r.parentId)||typeof r.name!=='string'||!r.name.trim()||r.name.length>64||
        !exactFields(r.anchor,['x','y','z'])||!Object.values(r.anchor).every(Number.isSafeInteger)||
        !Number.isSafeInteger(book.next+1))fail('Invalid room name, entrance, identity or parent link.');
    const room=add(book,r.name,ids.get(r.parentId),r.anchor,'local',settings(r));
    ids.set(r.id,room.id);
  }
  book.version++;
}
function parseDeviceBook(raw){
  if(raw==null)return emptyWaitRooms();
  const book=JSON.parse(raw);
  if(!Number.isSafeInteger(book.version)||book.version<0||!Number.isSafeInteger(book.next)||book.next<1||
      !Array.isArray(book.rooms)||book.rooms.length>catalogLimit||!book.locations||typeof book.locations!=='object')throw Error('Invalid saved rooms.');
  const seen=new Set();
  for(const r of book.rooms){
    if(!r||!/^cubby-[1-9]\d*$/.test(r.id)||Number(r.id.slice(6))>=book.next||seen.has(r.id)||r.owner!=='local'||r.plateSubscription||
      typeof r.name!=='string'||!r.anchor||!['x','y','z'].every(k=>Number.isSafeInteger(r.anchor[k]))||
      (r.parentId!==null&&!seen.has(r.parentId))||(r.waitingRoomFor!==null&&!seen.has(r.waitingRoomFor))||
      !Array.isArray(r.queue)||r.queue.some(p=>p?.id!=='local'))throw Error('Invalid saved room.');
    settings(r);seen.add(r.id);
  }
  if(book.rooms.some(r=>r.waitingRoomId!==null&&find(book,r.waitingRoomId)?.waitingRoomFor!==r.id)||
      Object.entries(book.locations).some(([key,id])=>key!=='local'||!seen.has(id)))throw Error('Invalid saved room links.');
  return book;
}
export function createDeviceWaitRooms(browser,readActor,readPlace=()=>null){
  const actor={id:'local',owner:'local',name:'Local player'}, stores=new Map();
  // The original unqualified key belongs exclusively to the free courtyard.
  function currentKey(){
    const place=readPlace();
    return place ? deviceKey+'/'+place : deviceKey;
  }
  function install(store,book,retention){
    store.book=book;
    store.view={...waitRoomView(book,actor),retention};
  }
  function load(key,store){
    if(store.dirty)return;
    try{
      const raw=browser.localStorage.getItem(key)??null;
      if(raw===store.confirmed)return;
      const book=parseDeviceBook(raw);
      store.confirmed=raw;
      install(store,book,raw===null?'empty':'saved');
    }catch{
      if(!store.book)install(store,emptyWaitRooms(),'unavailable');
    }
  }
  // A rejected write keeps the editable branch in memory. Retry never replaces a
  // different revision saved in another tab or a damaged, unreadable room book.
  function retain(key,store,next){
    const raw=JSON.stringify(next);
    let status='session';
    try{
      const saved=browser.localStorage.getItem(key)??null;
      if(saved===raw)status='saved';
      else if(saved!==(store.confirmed??null) && saved!==store.pending)status='conflict';
      else {
        browser.localStorage.setItem(key,raw);
        store.pending=raw;
        if(browser.localStorage.getItem(key)===raw)status='saved';
      }
    }catch{/* Storage access, quota or verification failure. */}
    store.dirty=status!=='saved';
    if(!store.dirty){store.confirmed=raw;delete store.pending;}
    install(store,next,status);
    return store.view;
  }
  function at(key){
    if(!stores.has(key)){
      const store={identity:{}};
      load(key,store);
      stores.set(key,store);
    }
    return stores.get(key);
  }
  browser.addEventListener?.('storage',event=>{
    for(const [key,store] of stores)if(event.key===null||event.key===key){
      if(store.dirty)store.view.retention='conflict';
      else if(event.newValue==null)stores.delete(key);
      else load(key,store);
    }
  });
  function command(request,valid=()=>true){
    if(request?.op==='plateQuote'||request?.op==='subscribePlate')throw Error('Connect to the shared World for a paid chat plate.');
    const key=currentKey(), prior=at(key), priorRoom=prior.view.currentId;
    function apply(){
      if(!valid()||currentKey()!==key)throw Error('The current map changed. Open the room again.');
      const store=at(key);
      load(key,store);
      if(store!==prior||store.view.currentId!==priorRoom)throw Error('The current room changed. Review the room and try again.');
      if(request?.op==='retrySave')return store.dirty?retain(key,store,store.book):store.view;
      const next=structuredClone(store.book);
      if(request?.op==='importLayout')appendLayout(next,request.layout,readPlace());
      else changeWaitRoom(next,{...actor,anchor:readActor()},request);
      return retain(key,store,next);
    }
    let locks;
    try{locks=browser.navigator?.locks;}catch{}
    return locks?locks.request(key,async()=>apply()):apply();
  }
  function canSaveSpeech(){
    const {book,view}=at(currentKey());
    for(let room=find(book,view.currentId);room;room=find(book,room.parentId)){
      if(room.visibility!=='public'||room.admission!=='open'||room.waitingRoomFor)return false;
    }
    return true;
  }
  return {scope:()=>at(currentKey()).identity,state:()=>at(currentKey()).view,command,canSaveSpeech,
    layout:()=>deviceLayout(at(currentKey()).book,readPlace()),place:readPlace};
}
