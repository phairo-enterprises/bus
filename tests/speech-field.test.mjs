import assert from 'node:assert/strict';
import test from 'node:test';
import {createSpeechOverlay} from '../plate/world-chat-panel.js';
import {unitsPerMetre} from '../plate/community-geometry.js';

test('a heard 3D label follows the live field while its transcript stays available',t=>{
  function node(){
    return {children:[],style:{},setAttribute(){},
      append(child){this.children.push(child);child.parent=this;},
      remove(){this.parent.children=this.parent.children.filter(child=>child!==this);}};
  }
  const previous=globalThis.document;
  globalThis.document={createElement:node};
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document;});

  const root=node(),draw=createSpeechOverlay(root),panel=root.children[0];
  const point={x:200,y:-310,z:120},actor={...point},log=[{
    id:1,at:Date.now(),name:'Echo',entry:{kind:'text',text:'At the gate'},point
  }];
  const world={chatLog:()=>log,chatVersion:()=>1};
  let calls=0;
  const project=anchor=>{assert.equal(anchor,point);calls++;return {x:.25,y:.5};};
  function frame(radius){draw(world,project,actor,radius,true);return panel.children.length;}
  assert.equal(frame(5),1);
  // Move above and sideways from the utterance. The 3-4-5 triangle reaches the far field exactly.
  actor.x+=3*unitsPerMetre;actor.y+=4*unitsPerMetre;
  assert.equal(frame(5),0);assert.equal(calls,1);
  actor.z+=100*unitsPerMetre;assert.equal(frame(5),0);
  assert.equal(world.chatLog()[0].entry.text,'At the gate');
  actor.z=point.z;assert.equal(frame(5.01),1);assert.equal(calls,2);
  assert.equal(panel.children[0].style.left,'25%');
});
