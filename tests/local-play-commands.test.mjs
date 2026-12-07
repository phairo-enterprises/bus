import assert from 'node:assert/strict';
import test from 'node:test';
import {localPlayChoices} from '../plate/local-play-panel.js';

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
