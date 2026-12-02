import {recordNetworkReceipt} from './network-receipts.js';
import {createPeerJournal,createPeerRace} from './peer-race.js';

export function createNearbyPeers(browser,signal,readPose,readTariff) {
  const save=createPeerJournal(browser),bytes=s=>new TextEncoder().encode(s).length;
  let discovery={peers:[],links:[]},active=null,note='',lastWhisper='',messageCount=0;
  let input={x:0,z:0,jump:false};
  function inPlace(a){
    const p=readPose?.();return p && ['x','y','z'].every(k=>p[k]===a.anchor[k]);
  }
  function account(operation,size,incoming,outcome){
    const policy=readTariff?.();
    recordNetworkReceipt(browser,{transport:'p2p',operation,requestBytes:incoming?0:size,responseBytes:incoming?size:0,
      status:null,outcome,...(policy?.rates?.p2p?{policy}:{})}).catch(()=>{});
  }
  function detach(reason='',notify=true){
    const a=active;active=null;
    if(a){browser.clearInterval(a.clock);browser.clearTimeout(a.handshake);
      a.pc.onconnectionstatechange=null;a.channel?.close();a.pc.close();
      if(notify)signal({op:'close',id:a.id}).catch(()=>{});
    }
    if(reason)note=reason;lastWhisper='';
  }
  function send(a,m){
    if(active!==a || a.channel?.readyState!=='open')throw Error('The peer channel is closed.');
    const data=JSON.stringify(m),size=bytes(data);
    if(a.channel.bufferedAmount>131072)throw Error('The peer channel is congested.');
    try{a.channel.send(data);}catch(e){account(m.t,size,false,'failed');throw e;}
    account(m.t,size,false,'sent');
  }
  function bind(a,c){
    if(c.label!=='world-'+a.kind || a.channel){c.close();return;}
    a.channel=c;
    c.onopen=()=>{
      if(a!==active)return;
      browser.clearTimeout(a.handshake);
      if(a.kind==='race'){
        a.race=createPeerRace(a.anchor,a.initiator,m=>send(a,m),epoch=>save(a.id,{...epoch,
          rule:'rat-contact-v1',localIndex:a.initiator?0:1,peerSeat:a.peer}).catch(()=>{
          if(active===a)detach('Local replay storage failed. The peer race ended.');
        }));
        a.race.input(input);
        a.clock=browser.setInterval(()=>{try{
          a.race.tick();const {local,remote}=a.race.state();
          if(Math.hypot(local.x-remote.x,local.y-remote.y,local.z-remote.z)>=16000)detach('Racers left the nearby field.');
        }catch(e){if(active===a)detach(e.message);}},1000/30);
      }else {
        a.clock=browser.setInterval(()=>{if(active===a && !inPlace(a))detach('Whisper coordinates changed.');},100);
      }
      if(a.initiator)signal({op:'open',id:a.id}).catch(e=>{if(active===a)detach(e.message);});
      note=a.kind==='race'?'Direct race connected.':'Private whisper connected.';
    };
    c.onmessage=e=>{
      if(a!==active)return;
      const data=e.data;
      try{
        if(typeof data!=='string' || data.length>4096)throw Error('Invalid peer message.');
        const m=JSON.parse(data);
        account(a.kind==='race'?'race-input-or-receipt':'whisper',bytes(data),true,'received');
        if(a.kind==='race')a.race.receive(m);
        else {
          if(!inPlace(a))throw Error('Whisper coordinates changed.');
          if(m.t!=='whisper' || typeof m.text!=='string' || !m.text.trim() || m.text.length>500)throw Error('Invalid whisper.');
          lastWhisper=m.text;messageCount++;
        }
      }catch(e){detach(e.message);}
    };
    c.onclose=()=>{if(active===a)detach('Peer connection ended.');};
    c.onerror=()=>{if(active===a)detach('Peer channel failed.');};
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
    if(a!==active)throw Error('Peer invitation ended.');
    return a.pc.localDescription.sdp;
  }
  async function connect(link){
    let a=active;
    try{
      if(!a){
        // Operators may supply their STUN or TURN service as standard
        // RTCIceServer entries. An unconfigured installation uses host ICE.
        const ice=browser.document?.querySelector?.('meta[name="world-ice-servers"]')?.content;
        const pc=new browser.RTCPeerConnection(ice?{iceServers:JSON.parse(ice)}:undefined);
        a=active={...link,pc,phase:'',channel:null};
        a.handshake=browser.setTimeout(()=>{if(active===a)detach('Direct connection timed out.');},25000);
        pc.ondatachannel=e=>bind(a,e.channel);
        pc.onconnectionstatechange=()=>{if(active===a && ['failed','closed'].includes(pc.connectionState))detach('Direct connection failed.');};
      }
      if(a.id!==link.id || a.phase===link.phase)return;
      a.phase=link.phase;
      if(link.initiator && link.phase==='accepted'){
        bind(a,a.pc.createDataChannel('world-'+a.kind,{ordered:true}));
        const sdp=await gathered(a,await a.pc.createOffer());await signal({id:a.id,op:'offer',sdp});
      }else if(!link.initiator && link.phase==='offer'){
        await a.pc.setRemoteDescription({type:'offer',sdp:link.description});
        const sdp=await gathered(a,await a.pc.createAnswer());await signal({id:a.id,op:'answer',sdp});
      }else if(link.initiator && link.phase==='answer')await a.pc.setRemoteDescription({type:'answer',sdp:link.description});
    }catch(e){if(a && active===a)detach(e.message);else if(!a){note=e.message;signal({op:'close',id:link.id}).catch(()=>{});}}
  }
  async function action(op,id,kind){
    try {
      if(op==='invite')await signal({op,id:browser.crypto.randomUUID(),peer:id,kind});
      else if(op==='close' && active?.id===id)detach('Peer connection ended.');
      else await signal({op,id});
    }catch(e){note=e.message;}
  }
  function observe(next){
    discovery=next??{peers:[],links:[]};
    const current=discovery.links.find(l=>l.phase!=='invited');
    if(active && active.id!==current?.id)detach('Peer connection ended.',false);
    if(current && browser.RTCPeerConnection)connect(current);
  }
  return {observe,action,input(value){input={...value};active?.race?.input(input);},
    position(){return active?.race ? {id:active.peer,name:active.name,...active.race.state()} : null;},
    whisper(text){if(active?.kind!=='whisper' || !text.trim() || text.length>500)return false;
      if(!inPlace(active)){detach('Whisper coordinates changed.');return false;}
      try{send(active,{t:'whisper',text});return true;}catch(e){detach(e.message);return false;}},
    state:()=>({available:typeof browser.RTCPeerConnection==='function',peers:discovery.peers,
      links:discovery.links.map(({id,peer,name,kind,phase,initiator})=>({id,peer,name,kind,phase,initiator})),note,open:active?.channel?.readyState==='open',
      race:active?.race?.state(),lastWhisper,messageCount}),
    reset(){detach('',false);discovery={peers:[],links:[]};note='';messageCount=0;input={x:0,z:0,jump:false};}
  };
}
