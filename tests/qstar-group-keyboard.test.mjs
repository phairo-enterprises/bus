import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import {openQStarGroups} from '../plate/qstar-group-commands.js';
import {currentPickupGroup} from '../plate/qstar-group-session.js';

test('the pickup keyboard reopens the same requester and signed task from device storage',async()=>{
  let page,submit;
  const descriptor=Object.getOwnPropertyDescriptor(navigator,'locks');
  Object.defineProperty(navigator,'locks',{configurable:true,value:{
    request:async(name,options,hold)=>hold({name})
  }});
  const ctx={isPage:id=>page?.id===id,show(next){page?.onClose?.();page=next;},back(){},
    edit(label,initial,accept){page?.onClose?.();page=null;submit=accept;}};
  const press=id=>page.items.find(item=>item.id===id).run();
  try{
    openQStarGroups(ctx,()=>{});
    press('new');
    await submit('Cafe pickup');
    await submit('Robin');
    const participant=currentPickupGroup().peer.id;
    press('create');
    await submit('Collect parcel');
    assert.equal(page.title,'Collect parcel');
    page.back();
    await press('leave');
    await press('saved');
    await page.items[0].run();
    assert.equal(currentPickupGroup().peer.id,participant);
    const [task]=currentPickupGroup().peer.state().tasks;
    assert.equal(task.title,'Collect parcel');
    assert.equal(task.requester,participant);
    assert.equal(task.owner,null);
    assert.equal(page.title,'Cafe pickup');
  }finally{
    page?.onClose?.();
    await currentPickupGroup()?.leave();
    if(descriptor)Object.defineProperty(navigator,'locks',descriptor);
    else delete navigator.locks;
  }
});
