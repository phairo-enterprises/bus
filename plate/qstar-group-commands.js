import {currentPickupGroup,openPickupGroup,savedPickupGroups} from './qstar-group-session.js';
import {readQStarInvitation} from './qstar-links.js';
import {filters,queryLimit,taskView,setTaskQuery,taskResults} from './qstar-task-search.js';
import {openQStarArchive} from './qstar-archive-commands.js';

const key=(id,label,run)=>({id,label,run});
// A refreshed page or a reopened keyboard can still be waiting on the same task action.
const pendingActions=new WeakMap();
async function runTaskAction(group,task,op,run){
  if(!pendingActions.has(group))pendingActions.set(group,new Set());
  const pending=pendingActions.get(group),id=[task.id,op,op==='cancel'?null:task.offer?.token].join(':');
  if(pending.has(id))return;
  pending.add(id);
  try{await run();}finally{pending.delete(id);}
}

export function openQStarGroups(ctx,sharedRecords){
  const {edit,show}=ctx;
  const home=()=>openQStarGroups(ctx,sharedRecords);
  const visit=()=>ctx.currentVisit?.()??(()=>true);
  async function duringVisit(action,done,current=visit()){
    let result;
    try{result=await action();}
    catch(error){if(current())throw error;return;}
    if(current())return done(result);
  }
  async function readCode(label,consume,back){
    const items=[key('enter','Enter code',()=>edit(label,'',consume,back))];
    if(navigator.clipboard?.readText)items.push(key('paste','Paste from clipboard',async()=>{
      const current=visit(),text=await navigator.clipboard.readText();
      if(current())return consume(text);
    }));
    show({id:'qstar-code-input',title:label,items,back});
  }
  const pairingTitle=row=>(row.role==='offer'?'Invitation':'Connection answer')+' · '+row.nonce.slice(0,8);
  const pairingInfo=row=>[row.remoteName,row.stage,'Expires '+new Date(row.expiresAt).toLocaleTimeString()].filter(Boolean).join(' · ');
  function pairings(group){
    const rows=group.links.pending(),refresh=()=>pairings(group);
    observe(group,{id:'qstar-pairings',title:'Pending pairings',back:()=>groupPage(group),
      description:rows.length?'Select a pairing to inspect or cancel.':group.links.status,
      items:rows.map(row=>key('pair-'+row.nonce,pairingTitle(row)+' · '+pairingInfo(row),
        ()=>codePage(group,row.nonce,refresh)))},refresh,true);
  }
  function codePage(group,nonce,back=()=>groupPage(group)){
    const {links}=group,row=links.pending().find(item=>item.nonce===nonce);
    if(!row)return back();
    const refresh=()=>codePage(group,nonce,back),items=[];
    let content,description=pairingInfo(row);
    if(row.hasCode){
      content=document.createElement('pre');
      content.textContent=links.codeFor(nonce);
      items.push(key('copy','Copy code',async()=>{
        await navigator.clipboard.writeText(links.codeFor(nonce));
        ctx.toast('Code copied.');
      }));
      if(navigator.share)items.push(key('share','Share code',()=>navigator.share({text:links.codeFor(nonce)})));
      if(row.role==='offer'){
        description+='\nSend the invitation to one nearby participant. Enter the returned answer to connect.';
        items.push(key('answer','Enter returned answer',()=>readCode('Connection answer',
          value=>finish(group,value,nonce),refresh)));
      }else description+='\nReturn the answer to the invitation sender.';
    }
    items.push(key('cancel-pairing','Cancel pairing',()=>{links.cancel(nonce);back();}),
      key('return','Return to group',()=>groupPage(group)));
    observe(group,{id:'qstar-link-code',refreshKey:nonce,title:pairingTitle(row),description,content,back,items},refresh,true);
  }
  async function prepare(group,start){
    let current=visit(),id;
    try{
      await start(nonce=>{
        id=nonce;
        if(!current()){group.links.cancel(nonce);return;}
        codePage(group,nonce);
        current=visit();
      });
    }catch(error){
      if(!current())return;
      if(id)groupPage(group);
      throw error;
    }
    if(current())codePage(group,id);
  }
  function finish(group,value,nonce){
    return duringVisit(()=>group.links.finish(value.trim(),nonce),()=>groupPage(group));
  }
  async function join(value){
    const current=visit(),code=value.trim(),invite=await readQStarInvitation(code);
    if(!current())return;
    const start=async name=>{
      const here=visit();
      const group=await openPickupGroup(invite.venueId,invite.venueLabel||'Nearby pickup group',name);
      if(here())return prepare(group,started=>group.links.answer(code,started));
    };
    const existing=currentPickupGroup();
    if(existing && existing.id!==invite.venueId)throw Error('Leave the active group before joining another venue.');
    if(existing)return start(existing.peer.name);
    const saved=(await savedPickupGroups()).find(g=>g.id===invite.venueId);
    if(!current())return;
    if(saved)return start(saved.name);
    edit('Participant name','',start,home);
  }
  function observe(group,page,render,linksOnly=false,expiresAt=Infinity){
    const revision=group.revision,links=group.links.revision;
    function poll(){
      if(!ctx.isPage(page.id))return;
      if(currentPickupGroup()!==group)return home();
      if(links!==group.links.revision || !linksOnly && revision!==group.revision || Date.now()>=expiresAt)render();
    }
    const timer=setInterval(poll,750);
    show({refreshKey:group.id,...page,onResume:poll,onClose:()=>clearInterval(timer)});
  }
  function taskPage(group,id,offset=0,selection={}){
    const peer=group.peer,state=peer.state(),task=state.tasks.find(row=>row.id===id);
    if(!task)return groupPage(group);
    taskView(group).selected=id;
    const back=()=>groupPage(group),refresh=()=>taskPage(group,id,offset);
    const update=action=>duringVisit(action,refresh);
    // Only automatic refreshes continue this selection. Back, a new task
    // or an editor owns a new visit, even if the same task is opened again.
    const current=()=>currentPickupGroup()===group && selection.current();
    const act=(op,label,run)=>key(op,label,()=>runTaskAction(group,task,op,()=>duringVisit(run,refresh,current)));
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
        items.push(key(op,label,()=>edit(label,'',note=>update(()=>peer[op](id,note)),refresh)));
      }
    }
    const person=id=>state.members.find(p=>p.id===id)?.name||'Disconnected participant';
    const size=8,total=task.history.length;
    offset=Math.min(offset,Math.floor((total-1)/size)*size);
    if(offset>0)items.push(key('previous-history','Previous events',()=>taskPage(group,id,offset-size)));
    if(offset+size<total)items.push(key('next-history','Next events',()=>taskPage(group,id,offset+size)));
    const lines=[task.status+' · '+id,'Requested by '+task.requesterName,
      task.offer && 'Offered to '+person(task.offer.to)+' · Expires '+new Date(task.offer.expiresAt).toLocaleTimeString(),
      task.owner && 'Assigned to '+task.ownerName,
      total>size && 'Events '+(offset+1)+'–'+Math.min(offset+size,total)+' of '+total,
      ...task.history.slice(offset,offset+size).map(event=>
        new Date(event.at).toLocaleString()+' · '+(event.name||person(event.actor))+' · '+event.op+(event.note?' · '+event.note:''))];
    observe(group,{id:'qstar-task',refreshKey:[id,task.offer?.token,offset].join(':'),title:task.title,
      description:lines.filter(Boolean).join('\n'),back,items},
      ()=>taskPage(group,id,offset,selection),false,task.offer?.expiresAt);
    selection.current=visit();
  }
  function taskCommands(group,state,items,refresh){
    const view=taskView(group),result=taskResults(state,view);
    const go=anchor=>{view.anchor=anchor;refresh();};
    items.push(key('search','Search task history',()=>edit('Title, task ID, participant or event · '+queryLimit+' characters',
      view.query,text=>{setTaskQuery(view,text);refresh();},refresh)),
      key('filter','Filter tasks',()=>show({id:'qstar-filters',title:'Filter tasks',description:result.summary,back:refresh,
        items:filters.map(([id,label])=>key('filter-'+id,label,()=>{view.filter=id;go(null);}))})));
    if(view.query || view.filter!=='all')items.push(key('clear','Clear search and filter',()=>{
      view.filter='all';setTaskQuery(view,'');refresh();
    }));
    const {selected,previous,next,rows}=result;
    if(selected && !rows.includes(selected)){
      items.push(key('selected','Return to selected task · '+selected.title,()=>taskPage(group,selected.id)));
    }
    if(previous)items.push(key('previous-tasks','Previous tasks',()=>go(previous)));
    for(const row of rows)items.push(key('task-'+row.id,(row===selected?'Selected · ':'')+row.title+' · '+row.status+
      ' · '+row.id.slice(0,8),()=>taskPage(group,row.id)));
    if(next)items.push(key('next-tasks','Next tasks',()=>go(next)));
    return result.summary;
  }
  function groupPage(group){
    if(currentPickupGroup()!==group)return home();
    const peer=group.peer,state=peer.state(),refresh=()=>groupPage(group);
    const leader=state.members.find(p=>p.id===state.leader);
    const items=[
      key('create','Create pickup task',()=>edit('Pickup task','',
        title=>duringVisit(()=>peer.create(title),id=>taskPage(group,id)),refresh)),
      key('invite','Invite nearby peer',()=>prepare(group,started=>group.links.offer(started))),
      key('join','Link a group peer',()=>readCode('Nearby invitation',join,refresh)),
      key('answer','Enter connection answer',()=>readCode('Connection answer',value=>finish(group,value),refresh))
    ];
    const pending=group.links.pending(),last=pending.filter(row=>row.hasCode).at(-1);
    if(pending.length)items.push(key('pairings','Pending pairings · '+pending.length,()=>pairings(group)));
    if(last)items.push({...key('last','Show last code',()=>codePage(group,last.nonce)),targetId:last.nonce});
    items.push(key('archive','Signed pickup history',()=>openQStarArchive(ctx,refresh,group)));
    const summary=taskCommands(group,state,items,refresh);
    items.push(key('leave','Leave group',()=>duringVisit(()=>group.leave(),home)));
    const description=[summary,leader?'Temporary leader · '+leader.name:'Electing a temporary leader',
      'Present · '+state.members.map(person=>person.name).join(', '),
      'Direct peer connections · '+group.links.connected,group.links.status,group.error].filter(Boolean).join('\n');
    const expiry=state.tasks.reduce((time,task)=>Math.min(time,task.offer?.expiresAt??Infinity),Infinity);
    observe(group,{id:'qstar-group',title:group.label,description,items,back:ctx.back},refresh,false,expiry);
  }
  const active=currentPickupGroup();
  if(active){groupPage(active);return;}
  const enter=(id,label,name)=>duringVisit(()=>openPickupGroup(id,label,name),groupPage);
  function create(){
    edit('Pickup group name','',label=>edit('Participant name','',
      name=>enter(crypto.randomUUID(),label,name),create),home);
  }
  const items=[key('new','Create pickup group',create),
    key('join','Join nearby group',()=>readCode('Nearby invitation',join,home)),
    key('archive','Open signed pickup history',()=>openQStarArchive(ctx,home)),
    key('saved','Reopen group',()=>duringVisit(savedPickupGroups,groups=>show({
      id:'qstar-saved',title:'Saved pickup groups',description:groups.length?'':'No saved groups on this device.',
      items:groups.map(g=>key(g.id,g.label,()=>enter(g.id,g.label,g.name))),back:home
    }))),key('records','Shared world pickup records',sharedRecords)];
  show({id:'qstar',title:'Q-Star',items,back:ctx.back});
}
