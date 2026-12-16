import assert from 'node:assert/strict';
import test from 'node:test';
import {createWorldSessionPanel} from '../plate/world-session-panel.js';

for(const name of ['Local','R','Reconnecting'])test('session details label stale nearby positions and restore choices for '+name,t=>{
  class Node{
    constructor(_tag,text=''){this.textContent=text;this.children=[];this.style={};this.isConnected=true;}
    append(...values){this.children.push(...values);}
    replaceChildren(...values){this.children=values;}
    setAttribute(){}
    addEventListener(){}
    closest(){return true;}
  }
  let refresh;
  t.mock.method(globalThis,'setTimeout',fn=>{refresh=fn;});
  globalThis.document={createElement:tag=>new Node(tag)};t.after(()=>delete globalThis.document);
  globalThis.Option=Node;t.after(()=>delete globalThis.Option);
  const frame={app:{room:'world'}};
  let status={mode:'live',name,connection:'connected',message:name+' · Online'};
  const panel=createWorldSessionPanel({frame,status:()=>status,peerSession:{state:()=>({
    available:true,spatial:true,peers:[{name:'Neighbor',kinds:['visit']}],links:[],canSpeak:false
  })}});
  const [title, , ,nearby]=panel.children;
  const [,choices,detail,whisper]=nearby.children;
  assert.equal(choices.children.length,1);
  status={...status,connection:'retrying',message:'Reconnecting · Nearby positions are last known.'};refresh();
  assert.equal(title.textContent,name+' · Reconnecting · Nearby positions are last known.');
  assert.equal(choices.hidden,true);assert.equal(whisper.hidden,true);
  assert.match(detail.textContent,/paused while reconnecting/);
  status={...status,connection:'connected',message:name+' · Online'};refresh();
  assert.equal(title.textContent,name+' · Online');
  assert.equal(choices.hidden,false);
  assert.equal(choices.children.length,1);
  assert.doesNotMatch(detail.textContent,/paused while reconnecting/);
});
