import {chatEntry,entryPackets,receiveEntry} from './chat-entry.js';
import {recordNetworkReceipt} from './network-receipts.js';
import {createPeerJournal,createPeerRace} from './peer-race.js';

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const samePose=(a,b)=>a && b && ['x','y','z'].every(k=>Number.isSafeInteger(a[k]) && a[k]===b[k]);
const emptyDiscovery=()=>({peers:[],links:[]});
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
    browser.clearInterval(a.clock);browser.clearTimeout(a.handshake);
    a.pc.onconnectionstatechange=null;a.channel?.close();a.pc.close();
    if(notify)signal({op:'close',id:a.id}).catch(()=>{});
    if(reason)note=reason;
  }
  function ready(a,limit=131072){
    if(!a || !connected(a) || a.channel?.readyState!=='open')throw Error('Waiting for a listener to connect.');
    if(a.channel.bufferedAmount>limit)throw Error('The peer channel is congested.');
  }
  function send(a,m){
    ready(a,m.t==='entry-part'?1024*1024:131072);
    const data=JSON.stringify(m),size=bytes(data);
    try{a.channel.send(data);}catch(e){account(m.t,size,false,'failed');throw e;}
    account(m.t,size,false,'sent');
  }
  function deliver(){
    const now=Date.now();
    for(const [key,expiry] of heard)if(expiry<=now)heard.delete(key);
    for(const [key,item] of pending){
      if(item.expiry<=now){pending.delete(key);continue;}
      const grant=discovery.whisperGrants?.find(g=>g.eventId===item.eventId && g.linkId===item.linkId &&
        g.visitId===item.visitId && (g.room??'world')===item.room && g.speaker===item.peer && samePose(g.anchor,item.anchor));
      if(!grant)continue;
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
  function bind(a,c){
    if(!connected(a) || c.label!=='world-'+a.kind || a.channel){c.close();return;}
    a.channel=c;
    c.onopen=()=>{
      if(!connected(a))return;
      browser.clearTimeout(a.handshake);
      if(a.kind==='race'){
        a.race=createPeerRace(a.anchor,a.initiator,m=>send(a,m),epoch=>save(a.id,{...epoch,
          rule:'rat-contact-v1',localIndex:a.initiator?0:1,peerSeat:a.peer}).catch(()=>{
          detach(a,'Local replay storage failed. The peer race ended.');
        }));
        a.race.input(input);
        a.clock=browser.setInterval(()=>{try{
          a.race.tick();const {local,remote}=a.race.state();
          if(Math.hypot(local.x-remote.x,local.y-remote.y,local.z-remote.z)>=16000)detach(a,'Racers left the nearby field.');
        }catch(e){detach(a,e.message);}},1000/30);
        note='Direct race connected.';
      }
      if(a.initiator)signal({op:'open',id:a.id}).catch(e=>detach(a,e.message));
    };
    c.onmessage=e=>{
      if(!connected(a))return;
      const data=e.data;
      try{
        if(typeof data!=='string' || data.length>54000)throw Error('Invalid peer message.');
        const m=JSON.parse(data);
        account(a.kind==='race'?'race-input-or-receipt':'utterance',bytes(data),true,'received');
        if(a.kind==='race')a.race.receive(m);
        else receive(a,m);
      }catch(e){detach(a,e.message);}
    };
    c.onclose=()=>detach(a,'Peer connection ended.');
    c.onerror=()=>detach(a,'Peer channel failed.');
  }
  async function gathered(a,desc) {
    await a.pc.setLocalDescription(desc);
    if(a.pc.iceGatheringState!=='complete')await new Promise((resolve,reject)=>{
      const done=()=>{
        if(a.pc.iceGatheringState==='complete'){cleanup();resolve();}
      };
      const timer=browser.setTimeout(()=>{cleanup();reject(Error('Direct connection candidate gathering timed out.'));},10000);
      const cleanup=()=>{browser.clearTimeout(timer);a.pc.removeEventListener('icegatheringstatechange',done);};
      a.pc.addEventListener('icegatheringstatechange',done);done();
    });
    if(!connected(a))throw Error('Peer invitation ended.');
    return a.pc.localDescription.sdp;
  }
  async function connect(link){
    let a=connections.get(link.id);
    try{
      if(!a){
        const ice=browser.document?.querySelector?.('meta[name="world-ice-servers"]')?.content;
        const pc=new browser.RTCPeerConnection(ice?{iceServers:JSON.parse(ice)}:undefined);
        a={...link,pc,phase:'',channel:null};connections.set(a.id,a);
        a.handshake=browser.setTimeout(()=>detach(a,'Direct connection timed out.'),25000);
        pc.ondatachannel=e=>bind(a,e.channel);
        pc.onconnectionstatechange=()=>{if(['failed','closed'].includes(pc.connectionState))detach(a,'Direct connection failed.');};
      }
      if(a.phase===link.phase)return;
      a.phase=link.phase;
      if(link.initiator && link.phase==='accepted'){
        bind(a,a.pc.createDataChannel('world-'+a.kind,{ordered:true}));
        const sdp=await gathered(a,await a.pc.createOffer());await signal({id:a.id,op:'offer',sdp});
      }else if(!link.initiator && link.phase==='offer'){
        await a.pc.setRemoteDescription({type:'offer',sdp:link.description});
        const sdp=await gathered(a,await a.pc.createAnswer());await signal({id:a.id,op:'answer',sdp});
      }else if(link.initiator && link.phase==='answer')await a.pc.setRemoteDescription({type:'answer',sdp:link.description});
    }catch(e){if(a)detach(a,e.message);else {note=e.message;signal({op:'close',id:link.id}).catch(()=>{});}}
  }
  async function action(op,id,kind){
    try {
      if(op==='invite'){
        if(kind==='whisper' && discovery.spatialWhisper!==1)return;
        await signal({op,id:browser.crypto.randomUUID(),peer:id,kind:kind==='whisper'?'visit':kind});
      }else if(op==='close' && connections.has(id))detach(connections.get(id),'Peer connection ended.');
      else await signal({op,id});
      note='';
    }catch(e){note=e.message;}
  }
  function observe(next){
    discovery=next??emptyDiscovery();
    const allowed=l=>l.kind==='race' || discovery.spatialWhisper===1 && ['visit','hearing'].includes(l.kind);
    discovery={...discovery,links:discovery.links.filter(allowed),peers:discovery.peers.map(p=>({...p,
      kinds:p.kinds.filter(k=>k==='race' || (k==='whisper' && discovery.spatialWhisper===1))})).filter(p=>p.kinds.length)};
    const current=discovery.links.filter(l=>l.phase!=='invited');
    deliver();
    for(const a of connections.values())if(!current.some(l=>l.id===a.id))detach(a,'',false);
    if(browser.RTCPeerConnection)for(const link of current)void connect(link);
  }
  async function utteranceGrant(a,eventId){
    // A witness can arrive between the last open-channel roster and Submit.
    // Retry only the admission for this event. The text is sent once afterward.
    const deadline=Date.now()+25000;
    let delay=200;
    while(a.here ? localSpeaker===a : connected(a)){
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
  async function speak(value,here=false){
    const entry=chatEntry(value),origin=readPose?.();
    if(!entry || !origin || (here && (!discovery.localSpeech || hereSending)))return false;
    let a=here?localSpeaker:speakingLink();
    if(!here && (!a || a.sending || !visit))return false;
    if(here)hereSending=true;else a.sending=true;
    let sent=0;
    try{
      if(here){
        if(!a || !samePose(a.anchor,origin) || a.expires<Date.now()){
          const id=browser.crypto.randomUUID(),request={id,here:true};
          localSpeaker=request;
          const opened=await signal({op:'speakHere',id});
          if(localSpeaker!==request)throw Error('The speaking session changed.');
          if(!samePose(opened.anchor,origin))throw Error('Waiting for the host to confirm the speaking position.');
          a=localSpeaker={...request,visitId:id,room:opened.room,anchor:opened.anchor,expires:Date.now()+24000};
        }
      }
      const eventId=browser.crypto.randomUUID();
      const grant=await utteranceGrant(a,eventId);
      if((here?localSpeaker!==a:!connected(a)) || grant.eventId!==eventId || grant.room!==a.room || !samePose(grant.anchor,a.anchor) ||
        !Array.isArray(grant.listeners) || (!here && !grant.listeners.includes(a.id)))throw Error('The whisper visit is no longer available.');
      const audience=[...new Set(grant.listeners)].map(id=>connections.get(id));
      for(const link of audience){
        ready(link);
        if(!link.initiator || link.visitId!==a.visitId)throw Error('The whisper audience changed.');
      }
      const packets=entryPackets(entry,eventId,audience.every(link=>link.chatEntries===true));
      const deliverAll=()=>{
        if(!samePose(readPose(),grant.anchor))throw Error('The speaker could not reach the whisper coordinates.');
        for(const link of audience){for(const packet of packets)send(link,packet);sent++;}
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
  return {observe,action,whisper:value=>speak(value),speakHere:value=>speak(value,true),input(value){input={...value};raceLink()?.race.input(input);},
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
