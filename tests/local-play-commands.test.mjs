import assert from 'node:assert/strict';
import test from 'node:test';
import {localPlayChoices,localPlayPanel} from '../plate/local-play-panel.js';

test('first-visit Local play discovery reads eligibility without opening panels, timers, or save operations',()=>{
  const options={courseName:'Seven jumps',stages:12,lessons:4,bonus:true,resume:false,
    demoSave:new Proxy({canEnable:false,conflict:false},{
      get(target,field){assert.ok(Object.hasOwn(target,field),'Unexpected save access '+String(field));return target[field];}
    })};
  const available=()=>localPlayChoices(options).filter(entry=>entry.available!==false);
  assert.deepEqual(available().map(entry=>entry.id),
    ['runCourse','campaign','bonus','proof','population','housing','tutorial']);
  assert.equal(available()[0].label,'Seven jumps');
  assert.match(available()[0].description,/Rat Race/);
  options.resume=true;options.bonus=false;options.demoSave.canEnable=true;options.demoSave.conflict=true;
  assert.deepEqual(available().map(entry=>entry.id),
    ['runCourse','resume','campaign','proof','population','housing','tutorial','enable','restoreFromDatabase']);
});

test('Local play reveals a pending Resume on the existing refresh without reopening the panel',t=>{
  const previous=globalThis.document;
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document;});
  const buttons=[];
  globalThis.document={createElement(tag){
    const node=Object.assign(new EventTarget(),{tag,dataset:{},children:[],isConnected:true,
      append(...items){this.children.push(...items);},
      querySelector(name){return this.children.find(child=>child?.tag===name);},
      closest(){return {open:true};}});
    if(tag==='button')buttons.push(node);
    return node;
  }};
  let refresh;
  t.mock.method(globalThis,'setTimeout',fn=>{refresh=fn;});
  const demoSave={canCheckpoint:false,enable(){},restoreFromDatabase(){}};
  localPlayPanel({demoSave,resume(){},runCourse(){},snapshot:()=>({}),bestTime:()=>null});
  const resume=buttons.find(node=>node.dataset.localCommand==='resume');
  assert.equal(resume.hidden,true);
  demoSave.canCheckpoint=true;
  refresh();
  assert.equal(resume.hidden,false);
  assert.equal(buttons.filter(node=>node.dataset.localCommand==='resume').length,1);
});
