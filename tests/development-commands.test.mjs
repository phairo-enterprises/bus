import test from 'node:test';
import assert from 'node:assert/strict';
import {openDevelopmentCommands} from '../plate/development-commands.js';
import {selectSceneFile,selectedScene} from '../world/scene-snapshots.js';

test('saving a continuation preserves the selected source and reopening restores the saved tick',()=>{
  const source={format:'wf-plate-scene-1',app:{room:'world'},session:{
    format:'wf-plate-session-1',tick:12,actor:{x:1,y:2,z:3}
  }};
  const bytes=JSON.stringify(source,null,2);
  selectSceneFile(bytes,'source.json');
  const current=structuredClone(source);
  current.session.tick=36;
  const storage=new Map();
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    setItem:(key,value)=>storage.set(key,value),getItem:key=>storage.get(key)
  }});
  let page,resumed;
  const ctx={show:next=>{page=next;},pinsAvailable:()=>true,world:{canCapture:()=>true,capture:()=>current},
    resumeSnapshot:scene=>{resumed=scene;}};
  const run=id=>page.items.find(entry=>entry.id===id).run();
  try{
    openDevelopmentCommands(ctx);
    run('save');
    assert.equal(selectedScene().text,bytes);
    assert.equal(selectedScene().filename,'source.json');
    run('open');
    run('resume');
    assert.deepEqual(resumed,current);
    assert.notEqual(resumed,current);
  }finally{
    if(descriptor)Object.defineProperty(globalThis,'localStorage',descriptor);
    else delete globalThis.localStorage;
  }
});
