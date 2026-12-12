import assert from 'node:assert/strict';
import test from 'node:test';
import {openWaitTextCommands} from '../plate/wait-room-commands.js';

const stops=[
  ['place:rat','Rat Race'],
  ['cabinet:subgame-2','Rat Race'],
  ['place:course-rat-001','Jungle Cliffside'],
  ['map:rat-001','Jungle Cliffside'],
  ['activity:enterRace','Rat Race · Jungle trial'],
  ['map:rat-028','Hard to Believe']
];

function destinations(t,shared){
  const visits=[];
  let page;
  t.after(()=>page?.onClose?.());
  const entries=stops.map(([id,label])=>({id,label,available:id!=='map:rat-028'}));
  openWaitTextCommands({
    world:{live:()=>shared,status:()=>({name:'Player'})},
    navigation:{read:()=>({location:'Courtyard',controls:[],destinations:entries}),
      travel:id=>visits.push(id),release(){}},
    show(next){page?.onClose?.();page=next;},returnTo3D(){}
  });
  function open(){
    page.items.find(entry=>entry.id==='places').run();
    assert.equal(page.id,'wait-text-places');
    return page.items;
  }
  return {open,visits};
}

test('local Rat Race destinations distinguish the trial gate, cabinet, dock and playable level without moving keys',async t=>{
  const {open,visits}=destinations(t,false);
  const items=open();
  assert.deepEqual(items.map(item=>item.id),stops.map(([id])=>id));
  assert.deepEqual(items.map(item=>item.label),[
    'Trial gate · Rat Race','Cabinet · Rat Race','Dock · Jungle Cliffside','Play Level 1 · Jungle Cliffside',
    'Rat Race · Jungle trial','Hard to Believe'
  ]);
  assert.ok(items.at(-1).disabled);
  for(let i=0;i<4;i++)await (i?open():items)[i].run();
  assert.deepEqual(visits,stops.slice(0,4).map(([id])=>id));
});

test('shared destination labels are untouched',t=>{
  const {open}=destinations(t,true);
  assert.deepEqual(open().map(({id,label})=>[id,label]),stops);
});
