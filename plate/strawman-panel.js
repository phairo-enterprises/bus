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
  let working=null,displayVersion=-1;
  function button(label,action,interrupt=false){
    const node=element('button',label);node.type='button';
    node.onclick=async()=>{
      // Leave and cancellation stay available during discovery. A late
      // completion cannot clear a newer job or overwrite its feedback.
      if(working && !interrupt)return;
      if(working)working.node.disabled=false;
      const job=working={node};
      node.disabled=true;feedback.textContent='';
      try{await action(job);}
      catch(error){if(working===job)feedback.textContent=error.message;}
      finally{if(working===job){working=null;node.disabled=false;render();}}
    };
    return node;
  }
  function field(label,node){
    const wrap=element('label',label+' ');wrap.className='field-label';wrap.append(node);return wrap;
  }
  const name=element('input');name.maxLength=20;name.value=readGuestName(browser)??'';
  const evidence=element('input');evidence.type='file';
  async function unlock(proceed){
    // Page hide can leave the room while the device is unlocking.
    const version=room.version;
    const device=await unlockStrawmanIdentity(browser,name.value,evidence.files?.[0]);
    if(room.version===version)return proceed(device);
  }
  const setup=element('div'),signaling=element('div'),actions=element('div');
  const incoming=element('textarea'),outgoing=element('textarea');outgoing.readOnly=true;
  incoming.maxLength=65536;outgoing.rows=incoming.rows=3;incoming.spellcheck=outgoing.spellcheck=false;
  const note=element('p'),roster=element('ul'),pending=element('ul'),messages=element('ol'),pinList=element('ul');
  const create=button('Create invitation',job=>{
    function reserve(device){
      const before=room.state().pending;
      const gathering=room.invite(device);
      // The reservation is visible before the first await in invite().
      job.ticket=room.state().pending.find(id=>!before.includes(id));
      return gathering;
    }
    return room.state().host?reserve():unlock(reserve);
  });
  function cancelButton(id){
    const node=element('button','Cancel invitation '+id.slice(0,8));
    node.type='button';
    node.onclick=()=>{
      room.cancel(id);
      // Cancelling a different reservation must not re-enable a post or
      // another invitation that is still in progress.
      if(working?.ticket===id){working.node.disabled=false;working=null;}
      render();
    };
    return node;
  }
  const join=button('Answer invitation',()=>{
    const code=incoming.value;
    return unlock(async device=>{
      if(incoming.value!==code)return;
      await room.answer(device,code.trim());
      if(incoming.value===code)incoming.value='';
    });
  });
  const accept=button('Admit guest reply',async()=>{
    const code=incoming.value;
    await room.accept(code.trim());
    if(incoming.value===code)incoming.value='';
  });
  const copy=button('Copy outgoing code',async()=>{
    const code=room.state().output;
    if(!code || code!==outgoing.value)return;
    try{
      await browser.navigator.clipboard.writeText(code);
      if(room.state().output===code)feedback.textContent='Connection code copied.';
    }
    catch{
      if(room.state().output!==code)return;
      outgoing.focus();outgoing.select();feedback.textContent='Selected the connection code for copying.';
    }
  });
  async function publish(kind,field){
    const text=field.value;
    await room.publish(kind,text);
    if(field.value===text)field.value='';
  }
  const message=element('input');message.maxLength=400;
  const post=button('Send room message',()=>publish('chat',message));
  const label=element('input');label.maxLength=60;
  const pin=button('Place pin at current position',()=>publish('pin',label));
  const leave=button('Leave room',()=>room.leave(),true);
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
      const item=element('li');item.append(cancelButton(id));return item;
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
