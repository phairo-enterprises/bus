import {unlockStrawmanIdentity} from './strawman-identity.js';
import {readGuestName} from './online-profile.js?v=courtyard-20261202-1';

export function strawmanPanel(room,browser=globalThis){
  const doc=browser.document;
  function element(tag,text){
    const node=doc.createElement(tag);
    if(text!==undefined)node.textContent=text;
    return node;
  }
  const root=element('div');root.className='menu-list';
  const feedback=element('p');feedback.setAttribute('role','status');
  let working=false,displayVersion=-1;
  function button(label,action){
    const node=element('button',label);node.type='button';
    node.onclick=async()=>{
      if(working)return;
      working=true;node.disabled=true;feedback.textContent='';
      try{await action();}
      catch(error){feedback.textContent=error.message;}
      finally{working=false;node.disabled=false;render();}
    };
    return node;
  }
  function field(label,node){
    const wrap=element('label',label+' ');wrap.className='field-label';wrap.append(node);return wrap;
  }
  const name=element('input');name.maxLength=20;name.value=readGuestName(browser)??'';
  const evidence=element('input');evidence.type='file';
  const unlock=()=>unlockStrawmanIdentity(browser,name.value,evidence.files?.[0]);
  const setup=element('div'),signaling=element('div'),actions=element('div');
  const incoming=element('textarea'),outgoing=element('textarea');outgoing.readOnly=true;
  incoming.maxLength=65536;outgoing.rows=incoming.rows=3;incoming.spellcheck=outgoing.spellcheck=false;
  const note=element('p'),roster=element('ul'),pending=element('ul'),messages=element('ol'),pinList=element('ul');
  const create=button('Create invitation',async()=>{
    if(room.state().host)await room.invite();else await room.invite(await unlock());
  });
  const join=button('Answer invitation',async()=>{
    const device=await unlock();await room.answer(device,incoming.value.trim());incoming.value='';
  });
  const accept=button('Admit guest reply',async()=>{await room.accept(incoming.value.trim());incoming.value='';});
  const copy=button('Copy outgoing code',async()=>{
    try{await browser.navigator.clipboard.writeText(outgoing.value);feedback.textContent='Connection code copied.';}
    catch{outgoing.focus();outgoing.select();feedback.textContent='Selected the connection code for copying.';}
  });
  const message=element('input');message.maxLength=400;
  const post=button('Send room message',async()=>{await room.publish('chat',message.value);message.value='';});
  const label=element('input');label.maxLength=60;
  const pin=button('Place pin at current position',async()=>{await room.publish('pin',label.value);label.value='';});
  const leave=button('Leave room',()=>room.leave());
  const evidenceDetail=element('details');
  evidenceDetail.append(element('summary','Optional day evidence'),element('p','Enroll a recording file to unlock the device key on later visits. Select the original file when starting another room session. Raw recordings and file hashes stay on the device.'),field('Evidence file',evidence));
  setup.append(field('Player name',name),evidenceDetail);
  const outgoingField=field('Outgoing code',outgoing);
  signaling.append(field('Incoming invitation or guest reply',incoming),create,join,accept,outgoingField,copy,pending);
  actions.append(roster,field('Room message',message),post,messages,field('World pin label',label),pin,pinList);
  root.append(element('p','Four seats. Share one invitation privately per guest and return the guest reply to the host. The host stays in the room to connect the group. Direct routes work on compatible networks.'),setup,signaling,note,actions,leave,feedback);
  function render(){
    if(displayVersion===room.version)return;
    const s=room.state();
    displayVersion=s.version;setup.hidden=!!s.room;
    create.hidden=!!s.room&&!s.host;join.hidden=!!s.room;accept.hidden=!s.host;
    outgoing.value=s.output;outgoingField.hidden=copy.hidden=!s.output;
    actions.hidden=!s.joined;leave.hidden=!s.room;
    note.textContent=s.note+(s.joined?' · '+s.members.length+' / 4 seats':'');
    const knownPeople=new Map([...s.pins,...s.transcript].map(entry=>[entry.author.id,entry.author]));
    for(const p of s.members)knownPeople.set(p.id,p);
    roster.replaceChildren(...[...knownPeople.values()].map(p=>{
      const item=element('li',p.name+' · '+p.id.slice(0,12)+(s.members.some(m=>m.id===p.id)?'':' · left room'));
      if(p.id!==s.self)item.append(button('Block '+p.name,()=>room.block(p.id)));return item;
    }));
    pending.replaceChildren(...(s.host?s.pending:[]).map(id=>{
      const item=element('li');item.append(button('Cancel invitation '+id.slice(0,8),()=>room.cancel(id)));return item;
    }));
    messages.replaceChildren(...s.transcript.map(e=>element('li',e.author.name+' · '+e.text)));
    pinList.replaceChildren(...s.pins.map(p=>element('li',p.text+' · '+p.author.name+' · '+p.pose.map)));
  }
  render();
  function refresh(){
    if(!root.isConnected)return;
    render();browser.setTimeout(refresh,450);
  }
  browser.setTimeout(refresh,450);return root;
}
