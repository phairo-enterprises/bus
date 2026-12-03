import {createWaitRoomPanel} from './wait-room-panel.js';
import {audioEntryView,createAudioComposer} from './chat-audio.js';
import {unitsPerMetre} from './community-geometry.js';

function element(tag,text){
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  return node;
}
function action(label,fn){
  const b=element('button',label);b.type='button';b.addEventListener('click',fn);return b;
}
function entryLabel(entry){
  const prefix=entry.kind==='audio'?'♫ ':entry.kind==='script'?'⌘ ':'';
  return prefix+entry.text;
}

export function createChatView(world,selectedRoomId=null,{includeRooms=true}={}){
  const rooms=includeRooms?createWaitRoomPanel(world,selectedRoomId):null;
  const panel=element('section');panel.className='world-chat-panel';
  const history=element('ol'),status=element('p'),choices=element('div'),compose=element('form');
  history.setAttribute('aria-label','Chat at this location');history.setAttribute('role','log');
  status.setAttribute('role','status');
  const audience=element('select'),format=element('select'),input=element('textarea'),submit=element('button','Speak');
  audience.setAttribute('aria-label','Speaking position');
  format.setAttribute('aria-label','Entry type');format.add(new Option('Text','text'));format.add(new Option('Script','script'));
  input.setAttribute('aria-label','Message');input.maxLength=500;input.rows=2;
  format.onchange=()=>{input.maxLength=format.value==='script'?12000:500;};
  submit.type='submit';let sending=false,feedback='',destination='here',target=null;
  audience.onchange=()=>{destination=audience.value;target=destination==='whisper'?world.peerSession.state().links.find(l=>l.kind==='visit' && l.initiator)?.peer:null;feedback='';render();};
  async function post(entry){
    if(sending || submit.disabled)return false;
    sending=true;submit.disabled=true;const local=!world.live();
    try{
      const ok=await world.speak(entry,destination==='whisper');
      feedback=local && ok?'Spoken on this device.':world.peerSession?.state().note || (ok?'Spoken.':'Speech could not be sent.');
      return ok;
    }catch(e){feedback=e.message;return false;}
    finally{sending=false;render();}
  }
  compose.onsubmit=async event=>{
    event.preventDefault();
    const text=input.value;
    if(text.trim() && await post({kind:format.value,text}) && input.value===text)input.value='';
  };
  input.onkeydown=e=>{
    if(e.key==='Enter' && !e.shiftKey && !e.isComposing && format.value==='text'){e.preventDefault();compose.requestSubmit();}
  };
  const audio=createAudioComposer(post);
  compose.append(audience,format,input,submit);
  panel.append(history,choices,compose,audio,status);
  if(rooms)panel.append(rooms.node);
  let prev='',roster='',modes='';
  function render(){
    rooms?.refresh();
    const key=world.chatVersion();
    if(key!==prev){
      prev=key;const log=world.chatLog(), ids=new Set(log.map(item=>String(item.id)));
      for(const node of [...history.children])if(!ids.has(node.dataset.id))node.remove();
      const existing=new Set([...history.children].map(node=>node.dataset.id));
      for(const item of log){
        if(existing.has(String(item.id)))continue;
        const row=element('li');row.dataset.id=String(item.id);row.append(element('strong',item.name+' '));
        row.append(item.entry.kind==='audio'?audioEntryView(item.entry):element(item.entry.kind==='script'?'pre':'span',item.entry.text));
        history.append(row);history.scrollTop=history.scrollHeight;
      }
      history.hidden=!log.length;
    }
    const online=world.live(),p=world.peerSession?.state();
    const maySpeak=world.waitRooms?.state()?.canSpeak!==false;
    const canHere=maySpeak && (!online || p?.localSpeech);
    const visit=p?.links.find(l=>l.kind==='visit' && l.initiator);
    const canWhisper=maySpeak && online && p?.canSpeak && (!target || target===visit?.peer);
    const mask=[Boolean(canHere),Boolean(canWhisper),destination,visit?.name].join('/');
    if(mask!==modes){
      modes=mask;
      audience.replaceChildren();
      if(canHere || destination==='here')audience.add(new Option('Speak here','here'));
      if(canWhisper || destination==='whisper')audience.add(new Option(visit?.name?'Whisper at '+visit.name:'Whisper visit','whisper'));
      audience.value=destination;
    }
    const enabled=destination==='whisper'?canWhisper:canHere;
    compose.hidden=!maySpeak || !(canHere || canWhisper || destination==='whisper');
    audio.hidden=!enabled;
    submit.disabled=sending || !enabled;
    const peers=online?p?.peers??[]:[],links=online?p?.links??[]:[];
    const buttons=JSON.stringify([peers.map(({id,name,kinds})=>[id,name,kinds.includes('whisper')]),links]);
    if(buttons!==roster){
      roster=buttons;choices.replaceChildren();
      const peerAction=(op,id,kind)=>async()=>{
        feedback='';
        if(kind==='whisper'){destination='whisper';target=id;render();}
        await world.peerSession.action(op,id,kind);render();
      };
      if(!links.length)for(const peer of peers.filter(p=>p.kinds.includes('whisper')))
        choices.append(action('Whisper with '+peer.name,peerAction('invite',peer.id,'whisper')));
      for(const l of links.filter(l=>l.kind==='visit')){
        if(!l.initiator && l.phase==='invited')choices.append(action('Accept whisper from '+l.name,peerAction('accept',l.id)));
        choices.append(action((l.phase==='invited'?'Dismiss ':'End whisper with ')+l.name,peerAction('close',l.id)));
      }
    }
    status.textContent=(!maySpeak?'Speaking permission is required in this room.':feedback) || (online?(p?.note || (!enabled?(destination==='whisper'?'A connected whisper visit is required to send this draft.':'Waiting for an eligible speaking position.'):'')):'Local play · only this device can hear.');
  }
  render();
  return {node:panel,refresh:render};
}

export function createChatPanel(world,selectedRoomId=null){
  const view=createChatView(world,selectedRoomId);
  function tick(){if(!view.node.isConnected || !view.node.closest('dialog[open]'))return;view.refresh();setTimeout(tick,250);}
  setTimeout(tick,250);
  return view.node;
}

// Both views use the same heard event. The label stays at the event's position after the visiting sphere returns.
export function createSpeechOverlay(root){
  const layer=element('div');layer.className='world-speech';layer.setAttribute('aria-hidden','true');root.append(layer);
  const nodes=new Map();let cache='',items=[];
  return (world,project,actor,outerMetres,visible)=>{
    layer.hidden=!visible;
    if(!visible)return;
    const key=world.chatVersion();
    if(key!==cache){cache=key;items=world.chatLog().slice(-6);}
    const now=Date.now(),seen=new Set(),spots=[],liveRadius=outerMetres*unitsPerMetre;
    for(const item of [...items].reverse()){
      if(now-item.at>8500)continue;
      const {x,y,z}=item.point;
      if(Math.hypot(x-actor.x,y-actor.y,z-actor.z)>=liveRadius)continue;
      const p=project(item.point);
      if(!p || spots.some(q=>Math.abs(q.x-p.x)<.12 && Math.abs(q.y-p.y)<.075))continue;
      spots.push(p);seen.add(item.id);
      let label=nodes.get(item.id);
      if(!label){
        label=element('span',item.name+' · '+entryLabel(item.entry));nodes.set(item.id,label);layer.append(label);
      }
      label.style.left=(p.x*100)+'%';label.style.top=(p.y*100)+'%';
    }
    for(const [id,node] of nodes)if(!seen.has(id)){nodes.delete(id);node.remove();}
  };
}
