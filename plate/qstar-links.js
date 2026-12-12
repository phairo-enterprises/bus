import {gather} from './rtc-gather.js';
import {verifyQStarLink} from './qstar-peer.js';

const protocol='max-qstar-link/1',channelName='max-qstar-journal/1';
const lifetime=5*60*1000,limit=65536;
const encoder=new TextEncoder();
const oversized=data=>data.length>limit || encoder.encode(data).byteLength>limit;
const uuid=value=>typeof value==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const identity=value=>typeof value==='string' && /^[A-Za-z0-9_-]{87}$/.test(value);
const name=value=>typeof value==='string' && value.length>0 && value.length<=120 && !/[\u0000-\u001f\u007f]/.test(value);
const now=()=>Date.now();

function decode(code,role){
  if(typeof code!=='string' || code.length>limit)throw Error('Connection code exceeds the supported length.');
  let value,signature;
  try {({value,signature}=JSON.parse(code));}catch{throw Error('Paste a complete Q-Star connection code.');}
  if(value?.protocol!==protocol || value.role!==role || !uuid(value.venueId) || !uuid(value.nonce) ||
      !identity(value.from) || !name(value.name) || !name(value.venueLabel) ||
      !Number.isSafeInteger(value.expiresAt) || typeof signature!=='string' || !/^[A-Za-z0-9_-]{86}$/.test(signature) ||
      typeof value.sdp!=='string' || !/^m=application /m.test(value.sdp) || /^m=(?!application )/m.test(value.sdp)){
    throw Error('Invalid Q-Star '+role+' code.');
  }
  if(value.expiresAt<=now() || value.expiresAt>now()+lifetime+30000)throw Error('Connection code expired or device clocks differ.');
  if(role==='offer' ? value.to!==null || value.offerHash!==null || value.replyNonce!==null :
      !identity(value.to) || !uuid(value.replyNonce) || !/^[a-f0-9]{64}$/.test(value.offerHash)){
    throw Error('Invalid peer or invitation binding.');
  }
  return {value,signature};
}

async function fingerprint(value,browser){
  const data=new TextEncoder().encode(JSON.stringify(value));
  const bytes=await browser.crypto.subtle.digest('SHA-256',data);
  return Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('');
}

export async function readQStarInvitation(code){
  const {value,signature}=decode(code,'offer');
  if(!await verifyQStarLink(value.venueId,value.from,value,signature))throw Error('Q-Star invitation signature did not match.');
  return {venueId:value.venueId,venueLabel:value.venueLabel,remoteId:value.from,name:value.name,expiresAt:value.expiresAt};
}

export function createQStarLinks(peer,browser=globalThis,{venueLabel='Q-Star group'}={}){
  const venueId=peer.state().venueId;
  const links=new Map(),spent=new Map();
  let note='No connected peers.',ended=false,revision=0;
  const count=()=>[...links.values()].filter(link=>link.open).length;
  function fresh(){
    if(ended || peer.state().venueId!==venueId)throw Error('The peer group has closed.');
    if(!browser.RTCPeerConnection)throw Error('WebRTC data channels are unavailable.');
    for(const [key,expires] of spent)if(expires<=now())spent.delete(key);
  }
  function live(link){
    fresh();
    if(links.get(link.nonce)!==link)throw Error('The connection attempt closed.');
    if(!link.open && link.expiresAt<=now())throw Error('The connection attempt expired.');
  }
  function drop(link,message){
    if(links.get(link.nonce)!==link)return;
    links.delete(link.nonce);
    revision++;
    link.code=null;
    browser.clearTimeout(link.timer);
    if(link.channel){
      link.channel.onbufferedamountlow=null;
      link.channel.onopen=link.channel.onmessage=link.channel.onclose=link.channel.onerror=null;
      try{link.channel.close();}catch{}
    }
    link.pc.ondatachannel=link.pc.onconnectionstatechange=link.pc.oniceconnectionstatechange=null;
    try{link.pc.close();}catch{}
    if(link.open)Promise.resolve(peer.disconnect(link.remoteId)).catch(()=>{});
    link.open=false;
    if(message)note=message;
  }
  // Only live, pending attempts own connection codes. Keep SDP out of lists
  // and look up the exact attempt again before copying, sharing or canceling.
  function pending(){
    const rows=[];
    for(const link of links.values()){
      if(link.open)continue;
      if(link.expiresAt<=now()){drop(link,'The connection code expired.');continue;}
      const {nonce,role,stage,expiresAt,remoteName}=link;
      rows.push({nonce,role,stage,expiresAt,remoteName,hasCode:!!link.code});
    }
    return rows;
  }
  function attempt(nonce){
    const link=links.get(nonce);
    if(!link || link.open)throw Error('Pairing attempt no longer pending.');
    live(link);
    return link;
  }
  function codeFor(nonce){
    const code=attempt(nonce).code;
    if(!code)throw Error('Connection code unavailable.');
    return code;
  }
  function cancel(nonce){
    const link=attempt(nonce);
    drop(link,link.role==='offer'?'Invitation canceled.':'Connection answer canceled.');
  }
  function remember(value){
    if(links.has(value.nonce) || spent.has(value.nonce))throw Error('This invitation has already been used.');
    if(spent.size>=256)throw Error('Too many connection codes in the last five minutes.');
    spent.set(value.nonce,value.expiresAt);
  }
  function unique(remoteId,except){
    if(remoteId===peer.id || [...links.values()].some(link=>link!==except && link.remoteId===remoteId)){
      throw Error('The peer is already connected or pairing.');
    }
  }
  function create(nonce,expiresAt,remoteId){
    if(links.size>=24)throw Error('Finish or close an existing peer connection first.');
    if(links.has(nonce))throw Error('Connection attempt already active.');
    const pc=new browser.RTCPeerConnection({iceServers:[]});
    const role=remoteId?'answer':'offer';
    const link={pc,nonce,role,stage:'Preparing code',expiresAt,remoteId,open:false,channel:null,delivery:Promise.resolve(),queued:0};
    links.set(nonce,link);
    revision++;
    link.timer=browser.setTimeout(()=>{if(!link.open)drop(link,'The connection code expired.');},Math.max(1,expiresAt-now()));
    pc.onconnectionstatechange=()=>{if(['failed','closed'].includes(pc.connectionState))drop(link,'Peer disconnected.');};
    pc.oniceconnectionstatechange=()=>{if(['failed','closed'].includes(pc.iceConnectionState))drop(link,'Peer disconnected.');};
    return link;
  }
  function bind(link,channel){
    if(links.get(link.nonce)!==link || link.channel || channel.label!==channelName || channel.ordered===false){channel.close();return;}
    link.channel=channel;
    channel.onclose=()=>drop(link,'Peer disconnected.');
    channel.onerror=()=>drop(link,'Data channel failed.');
    channel.onopen=()=>{
      if(links.get(link.nonce)!==link || !link.remoteId || link.open)return;
      try{live(link);}catch(error){drop(link,error.message);return;}
      link.open=true;
      revision++;
      link.code=null;
      browser.clearTimeout(link.timer);
      note='Connected to '+link.remoteName+'.';
      // Keep a small, independent queue per channel. A slow peer must never
      // block journal admission or force other peers to wait for a drain.
      const waiting=[];
      channel.bufferedAmountLowThreshold=64*1024;
      function flush(){
        if(!link.open || channel.readyState!=='open')return;
        try{
          while(waiting.length && (channel.bufferedAmount??0)<256*1024)channel.send(waiting.shift());
        }catch(error){drop(link,error.message);}
      }
      channel.onbufferedamountlow=flush;
      link.delivery=Promise.resolve().then(()=>link.open && peer.connect(link.remoteId,packet=>{
        if(!link.open || channel.readyState!=='open' || waiting.length>=4)return false;
        const data=JSON.stringify(packet);
        if(oversized(data)){
          drop(link,'Peer packet exceeds the supported length.');return false;
        }
        waiting.push(data);
        flush();
        return true;
      })).catch(error=>drop(link,error.message));
    };
    channel.onmessage=event=>{
      if(!link.open || typeof event.data!=='string' || oversized(event.data) || link.queued>=256){
        drop(link,'Invalid peer packet or receive queue full.');return;
      }
      link.queued++;
      link.delivery=link.delivery.then(async()=>{
        if(links.get(link.nonce)===link)await peer.receive(link.remoteId,JSON.parse(event.data));
      }).catch(error=>drop(link,error.message)).finally(()=>{link.queued--;});
    };
  }
  async function signed(value){
    const code=JSON.stringify({value,signature:await peer.signLink(value)});
    if(code.length>limit)throw Error('Connection code exceeds the supported length.');
    return code;
  }
  async function offer(started){
    fresh();
    const nonce=browser.crypto.randomUUID(),expiresAt=now()+lifetime;
    const link=create(nonce,expiresAt,null);
    try{
      started?.(nonce);
      live(link);
      bind(link,link.pc.createDataChannel(channelName,{ordered:true}));
      const description=await link.pc.createOffer();
      live(link);
      const {sdp}=await gather(link.pc,description,browser);
      live(link);
      const value={protocol,role:'offer',venueId,venueLabel,nonce,expiresAt,from:peer.id,name:peer.name,
        to:null,replyNonce:null,offerHash:null,sdp};
      const code=await signed(value);
      link.offerHash=await fingerprint(value,browser);
      live(link);
      link.code=code;link.stage='Awaiting answer';revision++;
      note='Offer ready. Return the signed answer before expiry.';return code;
    }catch(error){drop(link,error.message);throw error;}
  }
  async function answer(code,started){
    fresh();
    const {value,signature}=decode(code,'offer');
    if(value.venueId!==venueId || !await peer.verifyLink(value.from,value,signature))throw Error('Invitation venue or signature did not match.');
    fresh();unique(value.from);
    if(value.expiresAt<=now())throw Error('The connection attempt expired.');
    remember(value);
    const link=create(value.nonce,value.expiresAt,value.from);
    link.remoteName=value.name;
    try{
      started?.(value.nonce);
      live(link);
      link.pc.ondatachannel=event=>bind(link,event.channel);
      await link.pc.setRemoteDescription({type:'offer',sdp:value.sdp});
      live(link);
      const description=await link.pc.createAnswer();
      live(link);
      const {sdp}=await gather(link.pc,description,browser);
      live(link);
      const reply=await signed({...value,role:'answer',from:peer.id,name:peer.name,to:value.from,
        replyNonce:browser.crypto.randomUUID(),offerHash:await fingerprint(value,browser),sdp});
      live(link);
      if(!link.open){
        link.code=reply;link.stage='Answer ready';revision++;
        note='Answer ready. Return the answer to '+value.name+'.';
      }
      return reply;
    }catch(error){drop(link,error.message);throw error;}
  }
  async function finish(code,expectedNonce){
    fresh();
    const {value,signature}=decode(code,'answer'),link=links.get(value.nonce);
    if(expectedNonce!=null && value.nonce!==expectedNonce)throw Error('Answer belongs to a different invitation.');
    if(!link || link.remoteId || value.venueId!==venueId || value.to!==peer.id || value.offerHash!==link.offerHash ||
       value.expiresAt!==link.expiresAt || value.venueLabel!==venueLabel)throw Error('No matching unused offer.');
    if(!await peer.verifyLink(value.from,value,signature))throw Error('Answer signature did not match.');
    live(link);
    if(link.remoteId)throw Error('The answer was already accepted.');
    if(value.from===peer.id)throw Error('Choose another peer for pairing.');
    const competing=[...links.values()].find(edge=>edge!==link && edge.remoteId===value.from);
    if(competing){
      // Crossing manual invitations must choose the same edge on both ends.
      // An established channel always wins. While both are pending, keep the
      // offer from the lexicographically first public key.
      if(competing.open || peer.id>value.from){drop(link);return;}
      drop(competing);
    }
    link.remoteId=value.from;link.remoteName=value.name;
    link.code=null;link.stage='Connecting';revision++;
    try{await link.pc.setRemoteDescription({type:'answer',sdp:value.sdp});live(link);if(!link.open)note='Connecting to '+value.name+'…';}
    catch(error){drop(link,error.message);throw error;}
  }
  return {offer,answer,finish,pending,codeFor,cancel,get revision(){pending();return revision;},
    close(){ended=true;for(const link of [...links.values()])drop(link);spent.clear();note='Peer links closed.';},
    get connected(){return count();},get status(){return note;}};
}
