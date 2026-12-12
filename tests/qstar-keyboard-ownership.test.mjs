import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {openQStarArchive} from '../plate/qstar-archive-commands.js';

// Use an isolated module URL to replace only the storage boundary of this command instance.
const commands=new URL('../plate/qstar-group-commands.js?keyboard-ownership',import.meta.url).href;
const stub='data:text/javascript,'+encodeURIComponent(
  'export const session={},currentPickupGroup=()=>session.group,openPickupGroup=()=>session.open(),savedPickupGroups=()=>session.saved();');
const {session}=await import(stub);
const hook=registerHooks({resolve(spec,context,next){
  if(context.parentURL===commands && spec==='./qstar-group-session.js')return {url:stub,shortCircuit:true};
  return next(spec,context);
}});
let openQStarGroups;
try{({openQStarGroups}=await import(commands));}finally{hook.deregister();}

function keyboard(t,group){
  let page;
  const jobs=new Set();
  t.mock.method(globalThis,'setInterval',fn=>{jobs.add(fn);return fn;});
  t.mock.method(globalThis,'clearInterval',fn=>jobs.delete(fn));
  const ctx={show(next){page?.onClose?.();page=next;},back(){ctx.show({id:'apps'});},
    edit(label,value,submit,back){ctx.show({id:'draft',label,submit,back});},
    isPage:id=>page?.id===id,currentVisit(){const visit=page;return ()=>visit===page;}};
  session.group=group;
  t.after(()=>{page?.onClose?.();assert.equal(jobs.size,0);});
  const enter=()=>openQStarGroups(ctx,assert.fail);
  enter();
  return {enter,get page(){return page;},press:id=>page.items.find(item=>item.id===id).run(),
    poll(){for(const fn of [...jobs])fn();}};
}

function active(){
  const task={id:'parcel-1',title:'Parcel',status:'open',requester:'me',history:[]};
  return {id:'venue',label:'Depot',revision:1,links:{revision:1,pending:()=>[]},
    peer:{id:'me',state:()=>({members:[],tasks:[task]})},task};
}

test('Q-Star command ownership keeps one task action pending across refresh and re-entry',async t=>{
  const group=active(),ui=keyboard(t,group),gate=Promise.withResolvers();
  let calls=0;
  group.peer.cancel=async()=>{calls++;await gate.promise;};
  ui.press('task-parcel-1');const first=ui.press('cancel');
  group.revision++;ui.poll();const duplicate=ui.press('cancel');
  ui.page.back();ui.page.back();ui.enter();ui.press('task-parcel-1');const reentry=ui.press('cancel');
  gate.resolve();await Promise.all([first,duplicate,reentry]);assert.equal(calls,1);
  await ui.press('cancel');assert.equal(calls,2);
});

test('Q-Star command ownership refreshes an expired pairing before taking a return action',t=>{
  const group=active(),rows=[{nonce:'attempt1',role:'offer',stage:'Preparing',expiresAt:Date.now()+30000}];
  group.links.pending=()=>rows;group.links.cancel=assert.fail;
  const ui=keyboard(t,group);
  ui.press('pairings');ui.press('pair-attempt1');rows.pop();group.links.revision++;
  ui.page.onResume?.();assert.equal(ui.page.id,'qstar-pairings');assert.deepEqual(ui.page.items,[]);
});

test('Q-Star command ownership ignores late saved groups and open results after Back',async t=>{
  const ui=keyboard(t,null),read=Promise.withResolvers(),opening=Promise.withResolvers();
  session.saved=()=>read.promise;
  const pending=ui.press('saved');ui.press('new');const draft=ui.page;
  read.resolve([{id:'saved',label:'Saved'}]);await pending;assert.ok(ui.page===draft);
  ui.page.back();await ui.press('saved');session.open=()=>opening.promise;
  const open=ui.press('saved');ui.page.back();ui.press('new');const newer=ui.page;
  opening.resolve(active());await open;assert.ok(ui.page===newer);
});

test('Q-Star command ownership leaves a newer draft or archive in place after group changes',async t=>{
  const ui=keyboard(t,null),opening=Promise.withResolvers(),leaving=Promise.withResolvers();
  session.open=()=>opening.promise;
  ui.press('new');ui.page.submit('Depot');const pending=ui.page.submit('River');ui.page.back();
  const draft=ui.page,group=active();session.group=group;opening.resolve(group);await pending;
  assert.ok(ui.page===draft);
  group.leave=()=>leaving.promise;ui.enter();const leave=ui.press('leave');ui.press('archive');
  const archive=ui.page;leaving.resolve();await leave;assert.ok(ui.page===archive);
});

test('Q-Star command ownership settles a covered history read once and discards a departed read',async()=>{
  for(const departed of [false,true]){
    let page,picker,covered=false,completions=0;
    const ctx={show(next){page?.onClose?.();page=next;if(next.description.includes('complete UTF-8'))completions++;},
      currentVisit(){const visit=page;return ()=>!covered && page===visit;}};
    openQStarArchive(ctx,assert.fail,null,{document:{createElement:()=>({click(){picker=this;}})}});
    page.items[0].run();const gate=Promise.withResolvers();
    picker.files=[{size:1,arrayBuffer:()=>gate.promise}];const reading=picker.onchange(),pending=page;
    if(departed)page.back();else covered=true;
    gate.resolve(new Uint8Array([33]).buffer);await reading;
    assert.equal(completions,0);covered=false;pending.onResume?.();pending.onResume?.();
    assert.equal(page.id,'qstar-archive');assert.equal(completions,departed?0:1);
  }
});

test('Q-Star command ownership keeps one cancellation when an offer arrives during the request',async t=>{
  const group=active(),ui=keyboard(t,group),gate=Promise.withResolvers();
  let count=0;
  group.peer.cancel=async()=>{count++;await gate.promise;};
  ui.press('task-parcel-1');const first=ui.press('cancel');
  group.task.offer={token:'new',to:'remote',expiresAt:Date.now()+30000};group.task.status='offered';
  group.revision++;ui.poll();const retry=ui.press('cancel');
  gate.resolve();await Promise.all([first,retry]);assert.equal(count,1);
});

test('Q-Star command ownership discards retired errors and reports current ones',async t=>{
  const ui=keyboard(t,null),read=Promise.withResolvers();
  session.saved=()=>read.promise;const pending=ui.press('saved');ui.press('new');
  read.reject(Error('Retired read'));await assert.doesNotReject(pending);assert.equal(ui.page.id,'draft');
  ui.page.back();session.saved=async()=>{throw Error('Current read');};
  await assert.rejects(ui.press('saved'),/Current read/);
});

test('Q-Star command ownership returns from the archive to the entry menu after the group closes',async t=>{
  const group=active(),ui=keyboard(t,group),gate=Promise.withResolvers();
  group.leave=()=>{session.group=null;return gate.promise;};
  const leave=ui.press('leave');ui.press('archive');gate.resolve();await leave;
  assert.equal(ui.page.id,'qstar-archive');ui.page.back();assert.equal(ui.page.id,'qstar');
});
