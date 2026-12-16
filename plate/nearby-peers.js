import {chatEntry,entryPackets,receiveEntry} from './chat-entry.js';
import {recordNetworkReceipt} from './network-receipts.js';
import {createPeerJournal,createPeerRace} from './peer-race.js';
import {createPeerTurns} from './peer-turns.js';
import {replayDigest} from './replay-digest.js';

const raceConnected='Direct race connected.',raceRecovering='Using shared pressure turns while the direct link recovers.';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const samePose=(a,b)=>a && b && ['x','y','z'].every(k=>Number.isSafeInteger(a[k]) && a[k]===b[k]);
const emptyDiscovery=()=>({peers:[],links:[]});
const racePhases=['accepted','offer','answer','open'];
const bytes=value=>new TextEncoder().encode(value).length;

export function createNearbyPeers(browser,signal,readPose,readTariff,{visit,hear,said}={}) {
  const save=createPeerJournal(browser),connections=new Map();
  // Payloads cross the RTC channels. Separate host grants identify which seats
  // could hear at the utterance instant. Both can arrive in either order.
  const pending=new Map(),heard=new Map();
  let discovery=emptyDiscovery(),note='',lastWhisper='',lastSpeaker='',messageCount=0;
  let localSpeaker=null,hereSending=false;
  let input={x:0,z:0,jump:false};
  const connected=a=>connections.get(a.id)===a;
  const raceLink=()=>[...connections.values()].find(a=>a.race);
  const speakingLink=()=>[...connections.values()].find(a=>a.kind==='visit' && a.initiator);
  function account(operation,size,incoming,outcome){
    const policy=readTariff?.();
    recordNetworkReceipt(browser,{transport:'p2p',operation,requestBytes:incoming?0:size,responseBytes:incoming?size:0,
      status:null,outcome,...(policy?.rates?.p2p?{policy}:{})}).catch(()=>{});
  }
  function detach(a,reason='',notify=true){
    if(!connected(a))return;
    connections.delete(a.id);
    a.turnDriver?.stop();
    browser.clearInterval(a.clock);browser.clearTimeout(a.handshake);
    a.pc.onconnectionstatechange=null;a.channel?.close();a.pc.close();
    if(notify)signal({op:'close',id:a.id}).catch(()=>{});
    if(reason)note=reason;
  }
  function channelFailed(a,noteText) {
    if(!connected(a))return;
    if(!a.turnDriver){detach(a,noteText);return;}
    a.turnDriver.begin('network');
    note=raceRecovering;
  }
  function openRaceChannel(a){
    return a.channel?.readyState==='open' && a.pc.connectionState!=='disconnected' &&
      a.pc.connectionState!=='failed' && a.channel.bufferedAmount<32768;
  }
  function probeRaceChannel(a,missing) {
    const now=browser.performance.now(),reconnectMs=12000;
    // A channel can remain "open" through a silent path failure. A slow
    // reply still proves liveness, independently of the fast-resume limit.
    if(a.turnDriver.active){
      a.silentSince??=now;
      if((!a.channel || a.channel.readyState==='closed' || a.pc.connectionState==='failed' ||
          now-a.silentSince>=reconnectMs) && now>=(a.reconnectAt??0)){
        a.reconnectAt=now+reconnectMs;
        signal({id:a.id,op:'reconnectRace',rtcEpoch:a.rtcEpoch??0}).catch(()=>{});
        return;
      }
    }
    // A manually submitted turn can finish before the next 600 ms ping.
    // Give a pending repair one prompt probe on entry to a new turn.
    const round=missing && a.turnDriver.state?.round;
    if(!openRaceChannel(a) || (now-a.probeAt<600 && (!round || round===a.probeRound)))return;
    a.probeRound=round;a.probeAt=Math.floor(now);
    for(const at of a.probes.keys())if(now-at>reconnectMs)a.probes.delete(at);
    a.probes.set(a.probeAt,missing);
    send(a,{t:'turn-ping',time:a.probeAt,missingProofs:missing});
  }
  function ready(a,limit=131072){
    if(!a || !connected(a) || a.channel?.readyState!=='open')throw Object.assign(Error('Waiting for a listener to connect.'),{peerTransport:true});
    if(a.channel.bufferedAmount>limit)throw Object.assign(Error('The peer channel is congested.'),{peerTransport:true});
  }
  function send(a,m,encoded){
    ready(a,m.t==='entry-part'?1024*1024:131072);
    const saved=encoded?.get(m);
    const data=saved?.data??JSON.stringify(m),size=saved?.size??bytes(data);
    if(encoded && !saved)encoded.set(m,{data,size});
    try{a.channel.send(data);}catch(e){account(m.t,size,false,'failed');throw Object.assign(Error(e.message),{peerTransport:true});}
    account(m.t,size,false,'sent');
  }
  function deliver(){
    const now=Date.now();
    for(const [key,expiry] of heard)if(expiry<=now)heard.delete(key);
    let missing;
    for(const [key,item] of pending){
      if(item.expiry<=now){pending.delete(key);continue;}
      if(missing?.has(item.eventId))continue;
      const grant=discovery.whisperGrants?.find(g=>g.eventId===item.eventId && g.linkId===item.linkId &&
        g.visitId===item.visitId && (g.room??'world')===item.room && g.speaker===item.peer && samePose(g.anchor,item.anchor));
      if(!grant){
        // Rule out only IDs absent from the entire current grant list. A
        // present ID still needs the full speaker, link and position proof.
        const grants=discovery.whisperGrants;
        if(!missing && pending.size>4 && Array.isArray(grants) && grants.length){
          missing=new Set();
          for(const p of pending.values())missing.add(p.eventId);
          for(const g of grants)missing.delete(g.eventId);
        }
        continue;
      }
      // A listener can synchronously update the roster or reset the room.
      missing=null;
      pending.delete(key);heard.set(key,now+60000);
      lastSpeaker=item.name;lastWhisper=item.text;messageCount++;
      hear?.({speaker:item.peer,name:item.name,anchor:item.anchor,room:item.room,text:item.text,...(item.entry?{entry:item.entry}:{}),...(item.here?{here:true}:{})});
    }
  }
  function receive(a,m){
    if(a.initiator || !uuid.test(m.eventId))throw Error('Invalid spatial utterance.');
    const key=a.id+':'+m.eventId;
    if(heard.has(key) || pending.has(key))return;
    const entry=receiveEntry(a,m);
    if(entry===undefined)return;
    if(!entry)throw Error('Invalid spatial chat entry.');
    if(pending.size>=128 || (entry.kind==='audio' && [...pending.values()].filter(p=>p.entry?.kind==='audio').length>=8))throw Error('Too many pending utterances.');
    pending.set(key,{linkId:a.id,visitId:a.visitId,peer:a.peer,name:a.name,anchor:a.anchor,room:a.room??'world',eventId:m.eventId,
      text:entry.text,entry:entry.kind==='text'?null:entry,here:a.here,expiry:Date.now()+30000});
    deliver();
  }
  function sendHandshake(a,message){
    const {pc,phase}=a;
    a.retrySignal=null;
    return signal(message).catch(error=>{
      if(!connected(a) || a.pc!==pc || a.phase!==phase)return;
      const {status,retryAfterMs}=error;
      if(a.turns && (!status || status===408 || status===429 || status>=500)){
        // Keep the same ICE description and epoch. A later observation of
        // the next gateway phase supersedes any lost response.
        const delay=Number.isSafeInteger(retryAfterMs)?Math.max(750,retryAfterMs):750;
        a.retrySignal={message,at:browser.performance.now()+delay};
      }else if(a.turns && [401,403,404,410].includes(status))detach(a,error.message,false);
      else channelFailed(a,error.message);
    });
  }
  function bind(a,c){
    if(!connected(a) || c.label!=='world-'+a.kind || a.channel){c.close();return;}
    a.channel=c;
    c.onopen=()=>{
      if(!connected(a))return;
      browser.clearTimeout(a.handshake);
      if(a.kind==='race'){
        a.race??=createPeerRace(a.anchor,a.initiator,m=>send(a,m),epoch=>save(a.id,{...epoch,
          rule:'rat-contact-v1',localIndex:a.initiator?0:1,peerSeat:a.peer}).catch(()=>{
          detach(a,'Local replay storage failed. The peer race ended.');
        }));
        if(a.turns && !a.turnDriver)a.turnDriver=createPeerTurns({race:a.race,
          request:message=>signal({id:a.id,...message}),now:()=>browser.performance.now(),
          linkHealthy:()=>openRaceChannel(a) && (!a.turnDriver.active || browser.performance.now()-(a.quickAck??-Infinity)<1800),
          report:message=>detach(a,message,false)});
        a.race.input(input);
        a.clock??=browser.setInterval(()=>{try{
          if(a.turnDriver && !a.turnDriver.active && (a.race.state().backlog>=8 || a.channel?.bufferedAmount>=32768))a.turnDriver.begin('network');
          if(a.turnDriver?.active){
            a.turnDriver.tick();
            probeRaceChannel(a,a.race.missingProofs());
          }else{
            a.silentSince=null;
            a.race.tick();
            const missing=a.turnDriver && a.race.missingProofs();
            if(missing)probeRaceChannel(a,missing);
          }
          const {local,remote}=a.race.state();
          if(Math.hypot(local.x-remote.x,local.y-remote.y,local.z-remote.z)>=16000)detach(a,'Racers left the nearby field.');
        }catch(e){if(e.peerTransport)channelFailed(a,e.message);else detach(a,e.message);}},1000/30);
        note=raceConnected;
      }
      if(a.initiator)void sendHandshake(a,{op:'open',id:a.id,rtcEpoch:a.rtcEpoch});
    };
    c.onmessage=e=>{
      if(!connected(a))return;
      const data=e.data;
      try{
        if(typeof data!=='string' || data.length>54000)throw Error('Invalid peer message.');
        const m=JSON.parse(data);
        account(a.kind==='race'?'race-input-or-receipt':'utterance',bytes(data),true,'received');
        if(a.turnDriver && m.t==='turn-ping' && Number.isSafeInteger(m.time)){
          send(a,{t:'turn-pong',time:m.time,proofs:a.race.proofsFor(m.missingProofs)});
        }else if(a.turnDriver && m.t==='turn-pong'){
          if(!a.probes.has(m.time))return;
          const now=browser.performance.now(),missing=a.probes.get(m.time);
          a.probes.delete(m.time);a.silentSince=now;
          if(missing)a.race.repair(missing,m.proofs);
          if(m.time===a.probeAt && now-m.time<250)a.quickAck=now;
        }else if(a.kind==='race')a.race.receive(m);
        else receive(a,m);
      }catch(e){if(e.peerTransport)channelFailed(a,e.message);else detach(a,e.message);}
    };
    c.onclose=()=>channelFailed(a,'Peer connection ended.');
    c.onerror=()=>channelFailed(a,'Peer channel failed.');
  }
  async function gathered(a,pc,desc) {
    await pc.setLocalDescription(desc);
    if(pc.iceGatheringState!=='complete')await new Promise((resolve,reject)=>{
      const done=()=>{
        if(pc.iceGatheringState==='complete'){cleanup();resolve();}
      };
      const timer=browser.setTimeout(()=>{cleanup();reject(Error('Direct connection candidate gathering timed out.'));},10000);
      const cleanup=()=>{browser.clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',done);};
      pc.addEventListener('icegatheringstatechange',done);done();
    });
    if(!connected(a) || pc!==a.pc)throw Error('Peer invitation changed.');
    return pc.localDescription.sdp;
  }
  async function connect(link){
    let a=connections.get(link.id),operatingPc;
    try{
      if(a && (link.rtcEpoch??0)<(a.rtcEpoch??0))return;
      if(!a || (link.rtcEpoch??0)>(a.rtcEpoch??0)){
        if(a){
          browser.clearTimeout(a.handshake);a.pc.onconnectionstatechange=a.pc.ondatachannel=null;
          if(a.channel){a.channel.onmessage=a.channel.onopen=a.channel.onclose=a.channel.onerror=null;a.channel.close();}
          a.pc.close();
        }
        const ice=browser.document?.querySelector?.('meta[name="world-ice-servers"]')?.content;
        const pc=new browser.RTCPeerConnection(ice?{iceServers:JSON.parse(ice)}:undefined);
        a=Object.assign(a??{},link,{pc,phase:'',channel:null,quickAck:-Infinity,
          probeAt:-Infinity,probes:new Map(),silentSince:null,retrySignal:null});connections.set(a.id,a);
        a.handshake=browser.setTimeout(()=>channelFailed(a,'Direct connection timed out.'),25000);
        pc.ondatachannel=e=>bind(a,e.channel);
        pc.onconnectionstatechange=()=>{if(['failed','closed'].includes(pc.connectionState))channelFailed(a,'Direct connection failed.');};
      }
      operatingPc=a.pc;
      if(a.phase===link.phase){
        if(a.retrySignal && browser.performance.now()>=a.retrySignal.at)await sendHandshake(a,a.retrySignal.message);
        return;
      }
      if(a.turns && racePhases.indexOf(link.phase)<racePhases.indexOf(a.phase))return;
      a.retrySignal=null;a.phase=link.phase;
      if(link.initiator && link.phase==='accepted'){
        bind(a,a.pc.createDataChannel('world-'+a.kind,{ordered:true}));
        const sdp=await gathered(a,operatingPc,await operatingPc.createOffer());
        await sendHandshake(a,{id:a.id,op:'offer',sdp,rtcEpoch:link.rtcEpoch});
      }else if(!link.initiator && link.phase==='offer'){
        await a.pc.setRemoteDescription({type:'offer',sdp:link.description});
        const sdp=await gathered(a,operatingPc,await operatingPc.createAnswer());
        await sendHandshake(a,{id:a.id,op:'answer',sdp,rtcEpoch:link.rtcEpoch});
      }else if(link.initiator && link.phase==='answer')await a.pc.setRemoteDescription({type:'answer',sdp:link.description});
    }catch(e){if(a && (!operatingPc || operatingPc===a.pc))channelFailed(a,e.message);else if(!a){note=e.message;signal({op:'close',id:link.id}).catch(()=>{});}}
  }
  async function action(op,id,kind){
    try {
      if(op==='invite'){
        if(kind==='whisper' && discovery.spatialWhisper!==1)return;
        await signal({op,id:browser.crypto.randomUUID(),peer:id,kind:kind==='whisper'?'visit':kind,...(kind==='race'?{turns:true}:{})});
      }else if(op==='close' && connections.has(id))detach(connections.get(id),'Peer connection ended.');
      else await signal({op,id,...(op==='accept'?{turns:true}:{})});
      note='';
    }catch(e){note=e.message;}
  }
  function observe(next,confirmedPose){
    // A confirmed move retires a pending or open local speaking position.
    if(localSpeaker?.anchor && confirmedPose && !samePose(localSpeaker.anchor,confirmedPose))localSpeaker=null;
    discovery=next??emptyDiscovery();
    const allowed=l=>l.kind==='race' || discovery.spatialWhisper===1 && ['visit','hearing'].includes(l.kind);
    discovery={...discovery,links:discovery.links.filter(allowed),peers:discovery.peers.map(p=>({...p,
      kinds:p.kinds.filter(k=>k==='race' || (k==='whisper' && discovery.spatialWhisper===1))})).filter(p=>p.kinds.length)};
    const current=discovery.links.filter(l=>l.phase!=='invited');
    for(const l of current){
      const a=connections.get(l.id);
      if(a?.turnDriver)a.turnDriver.observe(l.turn);
    }
    deliver();
    // Stable host order needs one comparison per link. Reordered or withdrawn
    // links share a single lookup for the remaining connections.
    let index=0,listed;
    for(const a of connections.values()){
      if(!listed && index<current.length && current[index++].id===a.id)continue;
      listed??=new Set(current.map(l=>l.id));
      // Preserve strict ID equality even for malformed in-memory input.
      if(!listed.has(a.id) || Number.isNaN(a.id)){
        const ended=a.race && (note===raceConnected || note===raceRecovering);
        detach(a,ended?'The admitted peer race ended.':'',false);
      }
    }
    if(browser.RTCPeerConnection)for(const link of current)void connect(link);
  }
  async function utteranceGrant(a,eventId,review){
    // A witness can arrive between the last open-channel roster and Submit.
    // Retry only the admission for this event. The text is sent once afterward.
    const deadline=Date.now()+25000;
    let delay=200;
    while(a.here ? localSpeaker===a : connected(a)){
      review?.(a.here===true,a);
      try{return await signal({op:'utter',id:a.id,eventId});}
      catch(error){
        if(error.code!=='whisper_connecting' || Date.now()+delay>deadline)throw error;
        note='Connecting nearby listeners…';
        await new Promise(resolve=>browser.setTimeout(resolve,delay));
        delay=Math.min(1500,delay*2);
      }
    }
    throw Error('The whisper visit ended.');
  }
  // world.speak forwards the reviewed object unchanged. Keep its approval out of
  // the draft, packets and public peer state. A reopened entry gets a new review.
  const reviews=new WeakMap();
  const listeners=links=>replayDigest(JSON.stringify(links.map(link=>link.peer).sort()));
  function reviewSpeech(entry,visitId,validate){
    const current=()=>visitId===null?discovery.localEarshot:listeners(discovery.links.filter(l=>l.initiator &&
      (l.id===visitId || (l.kind==='hearing' && l.visitId===visitId))));
    const approved=current();
    reviews.set(entry,(here,link,granted)=>{
      validate();
      // Older hosts lack localEarshot. Keep their existing room and peer checks.
      if((here?null:link.id)!==visitId || current()!==approved ||
          (granted && approved!==undefined && listeners(granted)!==approved))
        throw Error('Audience changed. Review the draft again.');
    });
  }
  async function speak(value,here=false){
    const entry=chatEntry(value),origin=readPose?.(),review=reviews.get(value);
    if(!entry || !origin || (here && (!discovery.localSpeech || hereSending)))return false;
    let a=here?localSpeaker:speakingLink();
    if(!here && (!a || a.sending || !visit))return false;
    if(here)hereSending=true;else a.sending=true;
    let sent=0;
    try{
      if(here){
        if(!a?.visitId || !samePose(a.anchor,origin) || a.expires<Date.now()){
          review?.(here,a);
          const id=browser.crypto.randomUUID(),request={id,here:true,anchor:origin};
          localSpeaker=request;
          const opened=await signal({op:'speakHere',id});
          if(localSpeaker!==request)throw Error('The speaking session changed.');
          if(!samePose(opened.anchor,origin))throw Error('Waiting for the host to confirm the speaking position.');
          a=localSpeaker={...request,visitId:id,room:opened.room,anchor:opened.anchor,expires:Date.now()+24000};
        }
      }
      const eventId=browser.crypto.randomUUID();
      const grant=await utteranceGrant(a,eventId,review);
      if((here?localSpeaker!==a:!connected(a)) || grant.eventId!==eventId || grant.room!==a.room || !samePose(grant.anchor,a.anchor) ||
        !Array.isArray(grant.listeners) || (!here && !grant.listeners.includes(a.id)))throw Error('The whisper visit is no longer available.');
      // Prefer a fresh review over a stale channel or encoding error.
      review?.(here,a);
      const audience=[...new Set(grant.listeners)].map(id=>connections.get(id));
      for(const link of audience){
        ready(link);
        if(!link.initiator || link.visitId!==a.visitId)throw Error('The whisper audience changed.');
      }
      const packets=entryPackets(entry,eventId,audience.every(link=>link.chatEntries===true));
      const deliverAll=()=>{
        if(!samePose(readPose(),grant.anchor))throw Error('The speaker could not reach the whisper coordinates.');
        review?.(here,a,audience);
        // The approved recipients share the exact packet bytes. Keep encoding
        // local to this delivery, with readiness and accounting per send.
        const encoded=audience.length>1?new Map():null;
        for(const link of audience){for(const packet of packets)send(link,packet,encoded);sent++;}
      };
      const spoke=here?(deliverAll(),true):visit(grant.anchor,deliverAll,a.room??'world');
      if(!spoke)throw Error('Return to the shared location to speak here.');
      said?.({anchor:grant.anchor,room:a.room,text:entry.text,entry,here});
      note=(here?'Spoke here':'Spoke near '+a.name)+' · '+sent+(sent===1?' listener.':' listeners.');
      if(grant.unavailableListeners>0)note+=' '+grant.unavailableListeners+' nearby '+
        (grant.unavailableListeners===1?'player':'players')+' could not receive the whisper.';
      return true;
    }catch(e){
      note=sent?'The connection ended after sending to '+sent+' listeners.':e.message;
      return sent>0;
    }finally{if(here)hereSending=false;else a.sending=false;}
  }
  return {observe,action,reviewSpeech,get turns(){return raceLink()?.turnDriver;},predictions:draft=>raceLink()?.race.predictions(draft)??[],
    whisper:value=>speak(value),speakHere:value=>speak(value,true),input(value){input={...value};raceLink()?.race.input(input);},
    position(){const a=raceLink();return a?{id:a.peer,name:a.name,...a.race.state()}:null;},
    state(){
      const speaker=speakingLink(),race=raceLink(),links=discovery.links.filter(l=>l.kind!=='hearing');
      return {available:typeof browser.RTCPeerConnection==='function',spatial:discovery.spatialWhisper===1,localSpeech:discovery.localSpeech===true,peers:discovery.peers,
        links:links.map(({id,peer,name,kind,phase,initiator})=>({id,peer,name,kind,phase,initiator})),note,
        open:links.some(l=>connections.get(l.id)?.channel?.readyState==='open'),canSpeak:Boolean(speaker && discovery.links.filter(l=>l.visitId===speaker.id)
          .every(l=>l.phase==='open' && connections.get(l.id)?.channel?.readyState==='open')),
        race:race?.race.state(),lastWhisper,lastSpeaker,messageCount};
    },
    reset(){for(const a of connections.values())detach(a,'',false);pending.clear();heard.clear();discovery=emptyDiscovery();
      localSpeaker=null;hereSending=false;note=lastWhisper=lastSpeaker='';messageCount=0;input={x:0,z:0,jump:false};}
  };
}
