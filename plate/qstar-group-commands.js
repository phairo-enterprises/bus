import {currentPickupGroup,openPickupGroup,savedPickupGroups} from './qstar-group-session.js';
import {readQStarInvitation} from './qstar-links.js';

const key=(id,label,run)=>({id,label,run});

export function openQStarGroups(ctx,sharedRecords){
  const {edit,show}=ctx;
  const home=()=>openQStarGroups(ctx,sharedRecords);
  async function readCode(label,consume,back){
    const items=[key('enter','Enter code',()=>edit(label,'',consume,back))];
    if(navigator.clipboard?.readText)items.push(key('paste','Paste from clipboard',async()=>consume(await navigator.clipboard.readText())));
    show({id:'qstar-code-input',title:label,items,back});
  }
  function codePage(group,type,code){
    group.lastCode={type,code};
    const content=document.createElement('pre');
    content.textContent=code;
    const back=()=>groupPage(group);
    const items=[key('copy','Copy code',async()=>{
      await navigator.clipboard.writeText(code);
      ctx.toast('Code copied.');
    })];
    if(navigator.share)items.push(key('share','Share code',()=>navigator.share({text:code})));
    if(type==='Invitation')items.push(key('answer','Enter returned answer',()=>readCode('Connection answer',async value=>{
      await group.links.finish(value.trim());back();
    },back)));
    else items.push(key('return','Return to group',back));
    show({id:'qstar-link-code',title:type,description:type==='Invitation'?
      'Send the invitation to one nearby participant. Enter the returned answer to connect.':
      'Return the answer to the invitation sender.',content,back,items});
  }
  async function join(value){
    const code=value.trim(),invite=await readQStarInvitation(code);
    const start=async name=>{
      const group=await openPickupGroup(invite.venueId,invite.venueLabel||'Nearby pickup group',name);
      codePage(group,'Connection answer',await group.links.answer(code));
    };
    const existing=currentPickupGroup();
    if(existing && existing.id!==invite.venueId)throw Error('Leave the active group before joining another venue.');
    if(existing)return start(existing.peer.name);
    const saved=(await savedPickupGroups()).find(g=>g.id===invite.venueId);
    if(saved)return start(saved.name);
    edit('Participant name','',start,home);
  }
  function observe(group,page,render){
    let revision=group.revision,status=group.links.status,edges=group.links.connected;
    const timer=setInterval(()=>{
      if(!ctx.isPage(page.id))return;
      if(revision!==group.revision || status!==group.links.status || edges!==group.links.connected)render();
    },750);
    show({...page,onClose:()=>clearInterval(timer)});
  }
  function taskPage(group,id){
    const peer=group.peer,state=peer.state(),task=state.tasks.find(row=>row.id===id);
    if(!task)return groupPage(group);
    const back=()=>groupPage(group),refresh=()=>taskPage(group,id);
    const act=(id,label,run)=>key(id,label,async()=>{await run();refresh();});
    const items=[];
    if(task.status==='offered' && task.offer?.to===peer.id){
      items.push(act('accept','Accept offer',()=>peer.accept(id,task.offer.token)),
        act('decline','Decline offer',()=>peer.decline(id,task.offer.token)));
    }
    if(task.requester===peer.id && task.status==='accepted')items.push(act('confirm','Confirm assignment',()=>peer.confirm(id,task.offer.token)));
    if(task.requester===peer.id && ['open','offered','accepted'].includes(task.status))
      items.push(act('cancel','Cancel pickup request',()=>peer.cancel(id)));
    if(task.owner===peer.id && ['assigned','progress'].includes(task.status)){
      for(const [op,label] of [['progress','Report progress'],['complete','Record completion']]){
        items.push(key(op,label,()=>edit(label,'',async note=>{await peer[op](id,note);refresh();},refresh)));
      }
    }
    const person=id=>state.members.find(p=>p.id===id)?.name||'Disconnected participant';
    const lines=[task.status,'Requested by '+task.requesterName,
      task.offer && 'Offered to '+person(task.offer.to),task.owner && 'Assigned to '+task.ownerName,
      ...task.history.map(event=>(event.name||person(event.actor))+' · '+event.op+(event.note?' · '+event.note:''))];
    observe(group,{id:'qstar-task',title:task.title,description:lines.filter(Boolean).join('\n'),back,items},refresh);
  }
  function groupPage(group){
    const peer=group.peer,state=peer.state(),refresh=()=>groupPage(group);
    const leader=state.members.find(p=>p.id===state.leader);
    const items=[
      key('create','Create pickup task',()=>edit('Pickup task','',async title=>taskPage(group,await peer.create(title)),refresh)),
      key('invite','Invite nearby peer',async()=>codePage(group,'Invitation',await group.links.offer())),
      key('join','Link a group peer',()=>readCode('Nearby invitation',join,refresh)),
      key('answer','Enter connection answer',()=>readCode('Connection answer',async value=>{await group.links.finish(value.trim());refresh();},refresh))
    ];
    if(group.lastCode)items.push(key('last','Show last code',()=>codePage(group,group.lastCode.type,group.lastCode.code)));
    items.push(...state.tasks.map(task=>key('task-'+task.id,task.title+' · '+task.status,()=>taskPage(group,task.id))));
    items.push(key('leave','Leave group',async()=>{await group.leave();home();}));
    const description=[leader?'Temporary leader · '+leader.name:'Electing a temporary leader',
      'Present · '+state.members.map(person=>person.name).join(', '),
      'Direct peer connections · '+group.links.connected,group.links.status,group.error].filter(Boolean).join('\n');
    observe(group,{id:'qstar-group',title:group.label,description,items,back:ctx.back},refresh);
  }
  const active=currentPickupGroup();
  if(active){groupPage(active);return;}
  function create(){
    edit('Pickup group name','',label=>edit('Participant name','',async name=>{
      groupPage(await openPickupGroup(crypto.randomUUID(),label,name));
    },create),home);
  }
  const items=[key('new','Create pickup group',create),
    key('join','Join nearby group',()=>readCode('Nearby invitation',join,home)),
    key('saved','Reopen group',async()=>{
      const groups=await savedPickupGroups();
      show({id:'qstar-saved',title:'Saved pickup groups',description:groups.length?'':'No saved groups on this device.',
        items:groups.map(g=>key(g.id,g.label,async()=>groupPage(await openPickupGroup(g.id,g.label,g.name)))),back:home});
    }),key('records','Shared world pickup records',sharedRecords)];
  show({id:'qstar',title:'Q-Star',items,back:ctx.back});
}
