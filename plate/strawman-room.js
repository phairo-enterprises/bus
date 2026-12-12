import {gather} from './rtc-gather.js';
import {encodeSignal,verifySignal,validIdentity,validNonce,checkSignature} from './strawman-identity.js';
import {createPinStore} from './strawman-pins.js';
import {guestDisplayName} from './online-profile.js?v=courtyard-20261202-1';
import {createRoomPredictor} from './strawman-prediction.js';
import {supportedForecast} from './resident-navigation.js';
import {PLATE_HZ,WORLD_TOP_SPEED} from './plate-movement.js?v=void-20261202-1';

const prefix='wf.strawman.v1.',channelName='wf-strawman-1';
const intervalMs=750, ticks=ms=>Math.floor(ms*PLATE_HZ/1000);
const horizon=ticks(intervalMs), coordinateLimit=10_000_000;
// The cheap display model covers one report interval at the World drive's
// top speed. A blink, relocation or unsupported move remains an observation.
const rate=Math.ceil(WORLD_TOP_SPEED/(3*16));
const readMotion=v=>Array.isArray(v) && v.length===2 &&
  v.every(n=>Number.isSafeInteger(n) && Math.abs(n)<=rate*horizon)?v:undefined;
const cleanText=(value,max)=>typeof value==='string' && value.length<=max && value.trim()?value.trim():null;
const isPose=p=>p && typeof p.map==='string' && /^[a-z0-9_./:-]{1,160}$/i.test(p.map) &&
  ['x','y','z'].every(axis=>Number.isSafeInteger(p[axis])&&Math.abs(p[axis])<=coordinateLimit);
const copyPose=p=>({map:p.map,x:p.x,y:p.y,z:p.z});
function validMember(member){
  return member && validIdentity(member.id) && typeof member.name==='string' && guestDisplayName(member.name)===member.name;
}
function readEvent(event){
  if(!event || !validNonce(event.key))return null;
  const text=cleanText(event.text,event.kind==='chat'?400:60);
  if(!text)return null;
  if(event.kind==='chat')return {kind:'chat',key:event.key,text};
  if(event.kind==='pin'&&isPose(event.pose))return {kind:'pin',key:event.key,text,pose:copyPose(event.pose)};
  return null;
}
function eventFields(room,author,event){
  return ['wf.strawman.post/1',room,author.id,author.name,event.kind,event.key,event.text,event.pose??null];
}
export async function verifiedPost(browser,room,author,packet){
  const event=readEvent(packet);
  if(!validMember(author)||!event)return null;
  if(!await checkSignature(browser,packet.publicKey,author.id,eventFields(room,author,event),packet.proof))return null;
  return {...event,publicKey:packet.publicKey,proof:packet.proof};
}
// A player-operated star. The host attributes every guest packet to the signed
// offer/answer's encrypted data channel before forwarding to the other seats.
export function createStrawmanRoom(browser=globalThis,pinStore=createPinStore(browser)){
  let identity=null,room=null,host=false,note='',version=0,output=null,joined=false;
  let session=0;
  let members=new Map(),poses=new Map(),transcript=[],pins=[],previous='',nextPose=0;
  let origin=null,sampledTick,settle=false,motion;
  const sample={scope:null},standing={map:null,x:0,y:0,z:0};
  const links=new Map(),storage=()=>browser.localStorage;
  let visibleCache=null,historyReady=Promise.resolve();
  const blocked=id=>storage().getItem(prefix+'blocked.'+id)==='1';
  const own=()=>({id:identity.id,name:identity.name});
  const announce=message=>{note=message;version++;};
  const attached=link=>links.get(link.ticket)===link;
  const open=link=>attached(link) && link.channel?.readyState==='open' && link.peer;
  function requireLink(link){
    if(!attached(link))throw Error('Invitation closed.');
  }
  function retire(link){
    if(output?.link===link){output=null;version++;}
  }
  const send=(link,packet)=>{
    if(!open(link)||link.channel.bufferedAmount>131072)return false;
    try{link.channel.send(JSON.stringify(packet));}catch{return false;}
    if(packet.type==='pose' && packet.from===identity.id){
      // A joining seat can start between broadcasts. Track the last local
      // report each seat could accept, including its admission snapshot.
      const last=link.report,from=last?.pose,to=packet.pose;
      const same=to && from?.map===to.map;
      const moved=same && (from.x!==to.x || from.y!==to.y || from.z!==to.z);
      // A same-map duplicate cannot replace a pending stop or a position.
      if(!same || last.sampledTick!==packet.sampledTick){
        link.report=packet;link.moving=moved;
      }
      if(moved || link.moving)settle=true;
    }
    return true;
  };
  function detach(link){
    if(!attached(link))return false;
    links.delete(link.ticket);retire(link);visibleCache=null;
    browser.clearTimeout(link.timer);
    if(link.channel){
      link.channel.onclose=link.channel.onerror=link.channel.onmessage=link.channel.onopen=null;
      link.channel.close();
    }
    link.pc.ondatachannel=link.pc.onconnectionstatechange=null;link.pc.close();
    return true;
  }
  function closeLink(link,message=''){
    if(!detach(link))return;
    if(host){
      if(link.peer && members.delete(link.peer.id)){poses.delete(link.peer.id);roster();}
    }else {session++;joined=false;members.clear();poses.clear();}
    announce(message);
  }
  function fan(packet,except){
    for(const link of links.values())if(link!==except && open(link) && !send(link,packet)){
      closeLink(link,'A congested peer disconnected.');
      // Closing a seat already sent the survivors a replacement roster.
      if(packet.type==='roster')return;
    }
  }
  function roster(){
    if(!host)return;
    fan({type:'roster',members:[own(),...Array.from(links.values()).filter(open).map(l=>l.peer)]});
  }
  function reset(){
    browser.removeEventListener?.('storage',observeStorage);
    // Invalidate pending verification even when no room has opened yet.
    // Closing the whole room needs no intermediate rosters.
    session++;
    for(const link of [...links.values()])detach(link);
    identity=room=output=null;host=joined=false;note=previous='';nextPose=0;
    origin=null;sampledTick=motion=undefined;settle=false;sample.scope=standing.map=null;
    members.clear();poses.clear();pins=[];transcript=[];visibleCache=null;version++;
  }
  function begin(device,id,isHost){
    if(!browser.RTCPeerConnection)throw Error('WebRTC data channels are unavailable.');
    if(room && (room!==id || host!==isHost || identity.id!==device.id))throw Error('Leave the current room first.');
    if(room)return;
    if(blocked(id))throw Error('The room owner is blocked on this device.');
    identity=device;room=id;host=isHost;joined=isHost;members.set(device.id,own());
    const active=++session;
    historyReady=pinStore.load(id).then(async entries=>{
      if(active!==session)return;
      for(const entry of entries){
        const event=await verifiedPost(browser,id,entry.author,entry);
        if(active!==session)return;
        if(event?.kind==='pin')pins.push({...event,author:entry.author});
      }
      visibleCache=null;version++;
    });
    browser.addEventListener?.('storage',observeStorage);
    version++;
  }
  async function addEvent(author,event){
    if(blocked(author.id))return false;
    if(event.kind==='pin'){
      if(pins.some(p=>p.key===event.key && p.author.id===author.id))return false;
      if(pins.length>=128 || pins.filter(p=>p.author.id===author.id).length>=32)throw Error('Room pin capacity reached.');
      const active=session,entry=await pinStore.add(room,{...event,author});
      if(active!==session||blocked(author.id)||pins.some(p=>p.key===entry.key&&p.author.id===author.id))return false;
      pins.push(entry);visibleCache=null;
    }else{
      if(transcript.some(p=>p.key===event.key && p.author.id===author.id))return false;
      transcript=[...transcript.slice(-63),{...event,author}];
    }
    version++;return true;
  }
  async function receive(link,data){
    if(typeof data!=='string'||data.length>4096||!open(link))return;
    const packet=JSON.parse(data);
    if(!packet || typeof packet!=='object')return;
    if(!host && packet.type==='roster'){
      if(!Array.isArray(packet.members)||packet.members.length>4||!packet.members.every(validMember)||
        !packet.members.some(p=>p.id===room)||!packet.members.some(p=>p.id===identity.id))return;
      members=new Map(packet.members.filter(p=>!blocked(p.id)).map(p=>[p.id,{id:p.id,name:p.name}]));
      visibleCache=null;
      for(const id of poses.keys())if(!members.has(id))poses.delete(id);
      version++;return;
    }
    // Historical pins come from the room owner; live actions require a current seat.
    const author=host?link.peer:packet.type==='history'&&validMember(packet.author)?packet.author:members.get(packet.from);
    if(!author||blocked(author.id))return;
    if(packet.type==='pose' && (packet.pose===null||isPose(packet.pose))){
      if(author.id===identity.id)return;
      const pose=packet.pose?copyPose(packet.pose):null;
      const at=packet.sampledTick;
      const travel=pose && at!==undefined?readMotion(packet.motion):undefined;
      if(at!==undefined && (!Number.isSafeInteger(at) || at<0 || at>Number.MAX_SAFE_INTEGER-horizon))return;
      const prior=poses.get(author.id);
      // A new seat can make a transfer or exit due in the very same tick.
      // Ordered delivery distinguishes it from a same-map duplicate.
      if(prior?.at!==undefined && at!==undefined &&
          (at<prior.at || at===prior.at && pose && pose.map===prior.pose?.map))return;
      if(pose){
        // RTC channels are ordered. Each sender has an independent clock.
        // Preserve sender intervals across the host relay and use the least
        // delay in the current prediction window to age queued reports.
        let updater;
        if(at!==undefined){
          const same=prior?.pose?.map===pose.map && prior.updater;
          updater=same || createRoomPredictor({actor:author.id,horizon,limit:coordinateLimit,rate});
          const received=ticks(browser.performance.now());
          updater.observe(at,pose,travel,received);
        }
        poses.set(author.id,{pose,at,updater,motion:travel});
      }else if(at!==undefined){
        // Keep the exit tick with this seat so a delayed position stays hidden.
        poses.set(author.id,{pose:null,at});
      }else poses.delete(author.id);
      visibleCache=null;
      if(host)fan({type:'pose',from:author.id,pose,sampledTick:at,motion:travel},link);
    }else if(packet.type==='event'||(!host&&packet.type==='history')){
      const event=await verifiedPost(browser,room,author,packet.event);
      if(!attached(link) || blocked(author.id))return;
      if(!event||(packet.type==='history' && event.kind!=='pin'))return;
      if(await addEvent(author,event) && host)fan({type:'event',from:author.id,event});
    }
  }
  function bind(link,channel){
    if(!attached(link)||channel.label!==channelName||link.channel){channel.close();return;}
    link.channel=channel;
    channel.onmessage=e=>{
      if(!open(link))return;
      if(typeof e.data!=='string'||e.data.length>4096||link.queued>=160){closeLink(link,'Room message capacity exceeded.');return;}
      link.queued++;
      link.delivery=link.delivery.then(()=>attached(link) && receive(link,e.data))
        .catch(error=>closeLink(link,error.message)).finally(()=>{link.queued--;});
    };
    channel.onclose=()=>closeLink(link,'Peer disconnected.');
    channel.onerror=()=>closeLink(link,'Direct channel failed.');
    channel.onopen=()=>{
      if(!attached(link) || channel.readyState!=='open')return;
      if(!link.peer){closeLink(link,'Connection lacked an admitted device.');return;}
      browser.clearTimeout(link.timer);retire(link);joined=true;members.set(link.peer.id,link.peer);previous='';nextPose=0;
      if(host){
        roster();
        if(!attached(link))return;
        for(const entry of pins)if(!blocked(entry.author.id))send(link,{type:'history',author:entry.author,event:entry});
        for(const [id,{pose,at,motion}] of poses)if(pose)send(link,{type:'pose',from:id,pose,sampledTick:at,motion});
        // Admission can fall between reports, including after a transfer.
        if(isPose(standing))send(link,{type:'pose',from:identity.id,pose:copyPose(standing),sampledTick,motion});
      }
      announce('Connected to '+link.peer.name+'.');
    };
  }
  function makeLink(ticket,peer=null){
    const ice=browser.document?.querySelector?.('meta[name="world-ice-servers"]')?.content;
    const pc=new browser.RTCPeerConnection({iceServers:ice?JSON.parse(ice):[]});
    const link={ticket,pc,peer,channel:null,queued:0,delivery:Promise.resolve()};
    links.set(ticket,link);version++;
    link.timer=browser.setTimeout(()=>closeLink(link,'Invitation expired. Create a fresh invitation.'),180000);
    pc.ondatachannel=e=>bind(link,e.channel);
    pc.onconnectionstatechange=()=>{if(['failed','closed'].includes(pc.connectionState))closeLink(link,'No direct route to the peer. A shared LAN or a configured ICE service may be required.');};
    return link;
  }
  async function connectionCode(link,device,offer){
    // A ticket may be answered again after leave. Only the original link
    // may continue discovery, sign a reply or replace the displayed code.
    await historyReady;requireLink(link);
    if(offer){
      await link.pc.setRemoteDescription(offer);requireLink(link);
    }else bind(link,link.pc.createDataChannel(channelName));
    const local=await (offer?link.pc.createAnswer():link.pc.createOffer());
    requireLink(link);
    const description=await gather(link.pc,local,browser);
    requireLink(link);
    const code=await encodeSignal(device,room,link.ticket,description);
    requireLink(link);
    output={link,code};
    announce(offer?'Return the reply privately to '+link.peer.name+'.':
      'Send the invitation privately. Paste the guest reply to admit the device.');
    return code;
  }
  async function invite(device=identity){
    begin(device,device.id,true);
    if(links.size>=3)throw Error('Four seats are occupied or reserved.');
    const link=makeLink(browser.crypto.randomUUID());
    try{return await connectionCode(link,device);}
    catch(error){closeLink(link);throw error;}
  }
  async function answer(device,code){
    const active=session,offer=await verifySignal(browser,code,'offer');
    if(active!==session)throw Error('Invitation closed.');
    if(offer.id===device.id)throw Error('The host and guest require separate device profiles.');
    if(room)throw Error('Leave the current room before answering an invitation.');
    begin(device,offer.room,false);
    let link;
    try{
      link=makeLink(offer.ticket,{id:offer.id,name:offer.name});
      return await connectionCode(link,device,offer.description);
    }catch(error){if(!link || attached(link))reset();throw error;}
  }
  async function accept(code){
    if(!host)throw Error('Only the room owner can admit a guest.');
    const active=session,reply=await verifySignal(browser,code,'answer');
    if(active!==session)throw Error('Invitation closed.');
    const link=links.get(reply.ticket);
    if(!link||link.peer||reply.room!==room)throw Error('No matching unused invitation.');
    if(blocked(reply.id))throw Error('The guest device is blocked.');
    if(reply.id===identity.id||[...links.values()].some(l=>l.peer?.id===reply.id))throw Error('The device already holds a seat.');
    link.peer={id:reply.id,name:reply.name};retire(link);
    try{await link.pc.setRemoteDescription(reply.description);}
    catch(error){closeLink(link);throw error;}
    requireLink(link);
    if(!open(link))announce('Connecting to '+reply.name+'.');return reply.name;
  }
  async function publish(kind,text){
    if(!joined)throw Error('Connect to a room first.');
    const event=readEvent({kind,key:browser.crypto.randomUUID(),text,pose:standing});
    if(!event)throw Error(kind==='pin'?'Enter a short pin label while standing in the game.':'Enter a message of 1–400 characters.');
    // A device may leave and rejoin with the very same signer.
    const signer=identity,author=own(),active=session;
    event.publicKey=signer.publicKey;event.proof=await signer.sign(eventFields(room,author,event));
    if(active!==session||!joined)throw Error('Room closed before the post was sent.');
    if(host){if(await addEvent(author,event))fan({type:'event',from:author.id,event});}
    else if(!send([...links.values()][0],{type:'event',event}))throw Error('Room connection is busy.');
  }
  function block(id){
    if(!validIdentity(id)||id===identity?.id)throw Error('Choose a peer device.');
    storage().setItem(prefix+'blocked.'+id,'1');
    applyBlock(id);
  }
  function applyBlock(id){
    const peer=[...links.values()].find(l=>l.peer?.id===id);
    if(peer)closeLink(peer);
    if(id===room){reset();return;}
    members.delete(id);poses.delete(id);
    visibleCache=null;
    transcript=transcript.filter(e=>e.author.id!==id);version++;
  }
  function observeStorage(change){
    if(change.key?.startsWith(prefix+'blocked.') && change.newValue==='1'){
      applyBlock(change.key.slice((prefix+'blocked.').length));return;
    }
  }
  function view(state,scope=state.mapId){
    if(!room)return state;
    const time=browser.performance.now();
    const actor=state.mode==='play' && scope?state.actor:null;
    // Admission and pins follow the latest measured frame, independently
    // of broadcast timing. Motion only belongs to the frame that measured it.
    origin??=time;sampledTick=ticks(time-origin);motion=undefined;
    standing.map=actor?scope:null;
    if(actor){
      standing.x=Math.round(actor.x);standing.y=Math.round(actor.y);standing.z=Math.round(actor.z);
    }
    if(!actor || sample.scope!==scope)sample.scope=null;
    if(time>=nextPose){
      nextPose=time+intervalMs;
      const current=isPose(standing)?copyPose(standing):null;
      const key=JSON.stringify(current);
      // One final stationary observation closes a moving sequence. Remaining
      // still costs no periodic traffic. Older clients ignore motion.
      if(joined && (key!==previous || settle)){
        const elapsed=time-sample.time;
        if(current && sample.scope===scope && elapsed>0 && elapsed<intervalMs &&
            (sample.tick===undefined || state.tick>sample.tick)){
          motion=readMotion([Math.round((actor.x-sample.x)*intervalMs/elapsed),
            Math.round((actor.z-sample.z)*intervalMs/elapsed)]);
        }
        settle=false;previous=key;
        fan({type:'pose',from:identity.id,pose:current,sampledTick,motion});
      }
    }
    // Keep the last local position at least one physics tick before the
    // send deadline. Faster redraws must not displace that measurement.
    if(actor && time<=nextPose-1000/PLATE_HZ){
      sample.scope=scope;sample.time=time;sample.tick=state.tick;
      sample.x=actor.x;sample.z=actor.z;
    }
    if(!visibleCache || visibleCache.scope!==scope){
      const visiblePeers=[],markers=[];
      for(const [id,track] of poses)if(track.pose && track.pose.map===scope && members.has(id))
        visiblePeers.push({track,peer:{...track.pose,id:'strawman:'+id,name:members.get(id).name,kind:'player'}});
      for(const pin of pins)if(pin.pose.map===scope && !blocked(pin.author.id))
        markers.push({...pin.pose,id:'strawman:'+pin.author.id+':'+pin.key,kind:'localRegion'});
      visibleCache={scope,visiblePeers,markers};
    }
    const {visiblePeers,markers}=visibleCache;
    if(!visiblePeers.length&&!markers.length)return state;
    const peers=[...(state.peers??[])],now=ticks(time);
    for(const {track,peer} of visiblePeers){
      const tick=now-track.updater?.offset;
      if(!track.updater || tick<=track.at){peers.push(peer);continue;}
      // Never project a jump through a ceiling or a floor from height alone.
      // Only the visual copy moves. Pins and future relays retain the report.
      // Hold at the interval boundary when the next display callback is
      // late. Never restart from the old position for a single frame.
      const {x,z}=track.updater.at(Math.min(tick,track.at+horizon));
      peers.push(x===peer.x && z===peer.z?peer:supportedForecast(state.map,peer,{x,z}));
    }
    return {...state,peers,markers:[...(state.markers??[]),...markers]};
  }
  return {get active(){return room!==null;},get version(){return version;},invite,answer,accept,publish,block,leave:reset,view,
    prediction:id=>poses.get(id)?.updater?.decision()??null,
    cancel(ticket){const link=links.get(ticket);if(host&&link&&!open(link))closeLink(link,'Invitation cancelled.');},
    state:()=>({version,room,host,joined,note,output:output?.code??'',self:identity?.id,members:[...members.values()],
      pending:[...links.values()].filter(l=>!open(l)).map(l=>l.ticket),transcript,pins:pins.filter(p=>!blocked(p.author.id))})};
}
