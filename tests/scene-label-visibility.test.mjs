import assert from 'node:assert/strict';
import test from 'node:test';
import {createTutorialCaptions} from '../plate/tutorial-scene.js';
import {spiralMarker} from '../plate/spiral-panel.js';
import {createWaitRoomOverlay} from '../plate/wait-room-panel.js';

function mount(t){
  const writes=[];
  const doc={createElement(tag){
    let hidden=false;
    return {tag,ownerDocument:doc,dataset:{},style:{},children:[],textContent:'',
      append(node){this.children.push(node);},setAttribute(){},addEventListener(){},
      get hidden(){return hidden;},set hidden(value){writes.push([tag,value]);hidden=value;}};
  }};
  const original=Object.getOwnPropertyDescriptor(globalThis,'document');
  Object.defineProperty(globalThis,'document',{value:doc,configurable:true});
  t.after(()=>{if(original)Object.defineProperty(globalThis,'document',original);else delete globalThis.document;});
  return {root:doc.createElement('main'),writes};
}

test('tutorial captions follow station and projection changes without steady hidden writes',t=>{
  const {root,writes}=mount(t),draw=createTutorialCaptions(root),[layer]=root.children;
  writes.length=0;
  draw(null);draw({});
  assert.deepEqual(writes,[]);
  const station={station:true,x:50,y:80,z:12},project=p=>p.x===50?null:{x:p.x/100,y:.5};
  draw(station,project);draw(station,project);
  assert.deepEqual(layer.children.map(node=>node.hidden),[false,true,false]);
  assert.deepEqual(writes,[['div',false],['span',true]]);
  station.x=51;draw(station,project);
  assert.equal(layer.children[1].style.left,'51%');
  assert.equal(layer.children[1].hidden,false);
  draw(null);draw(null);
  assert.equal(layer.hidden,true);
  assert.equal(writes.length,4);
});

test('the Spiral point stays interactive only through the original board action',t=>{
  const {root,writes}=mount(t),levels=[],draw=spiralMarker(root,level=>levels.push(level));
  const [mark]=root.children,at={level:16},to={level:17},project=()=>({x:.2,y:.3});
  writes.length=0;
  draw(null,null);draw(null,at,()=>null);
  assert.deepEqual(writes,[]);
  draw(null,at,project);mark.onclick();
  assert.equal(mark.style.pointerEvents,'auto');
  draw({started:null,from:at,to},null,project);
  assert.equal(mark.textContent,'Start · 16');
  draw({started:0,from:at,to},null,project);mark.onclick();
  assert.equal(mark.textContent,'Finish · 17');
  assert.equal(mark.style.pointerEvents,'none');
  assert.deepEqual(levels,[16]);
  draw(null,null);draw(null,null);
  assert.deepEqual(writes,[['button',false],['button',true]]);
});

test('wait-room visibility tracks availability, queue and current room without stale text',t=>{
  const {root,writes}=mount(t),draw=createWaitRoomOverlay(root,()=>{},{keyboardOnly:true});
  const [layer]=root.children,[progress]=layer.children;
  let available=true,calls=0,state={rooms:[]};
  const world={waitRooms:{available:()=>available,state(){calls++;return state;}}};
  const refresh=(visible=true)=>draw(world,()=>null,{},60,visible);
  refresh();refresh();
  assert.deepEqual(writes,[['span',true]]);
  state.rooms=[{name:'Blue',queuePosition:2,queueLength:5}];
  refresh();refresh();
  assert.equal(progress.textContent,'Blue · place 2 of 5');
  state.rooms[0].queuePosition=1;
  refresh();assert.equal(progress.textContent,'Blue · place 1 of 5');
  state={currentRoom:{name:'Green'},rooms:[]};refresh();
  assert.equal(progress.textContent,'Green');
  assert.deepEqual(writes,[['span',true],['span',false]]);
  refresh(false);refresh(false);available=false;refresh();refresh();
  assert.equal(calls,6);
  assert.equal(layer.hidden,true);
  available=true;state=null;refresh();
  state={rooms:[]};refresh();refresh();
  assert.equal(layer.hidden,false);
  assert.equal(progress.textContent,'');
  assert.equal(progress.hidden,true);
  assert.deepEqual(writes.slice(2),[['div',true],['div',false],['span',true]]);
});
