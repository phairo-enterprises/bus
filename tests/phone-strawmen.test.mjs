// SYNTHETIC typed port messages from the Android comparison feature.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createPhoneGhost} from '../plate/phone-ghost.js';

function fixture(){
  let now=10000;
  const posts=[],browser={Date:{now:()=>now},performance:{now:()=>now}};
  const {receive,control:g}=createPhoneGhost(browser,{postMessage:v=>posts.push(JSON.parse(v))});
  const ready=(strawmen=false,syncMs=200)=>receive({ghostReady:true,enabled:true,strawmen,syncMs});
  const packet=(visit=1)=>receive({visit,ghost:{status:'recording',mode:'unknown',until:0,
    pair:{aligned:10000,basis:'conflict',steps:{mode:'walk',ageMs:400,delayMs:20},google:{mode:'run',ageMs:80,delayMs:80,confidence:94}}}});
  return {g,posts,ready,packet,receive,advance:ms=>{now+=ms;}};
}
test('comparison stays opt-in and only native acknowledgements change the display',()=>{
  const {g,posts,ready,packet}=fixture();
  ready();g.visit(true);packet();
  assert.equal(g.shown,false);assert.equal(g.sources,null);
  g.compare(true,1);assert.equal(posts.length,1);
  g.compare(true,500);assert.equal(g.shown,false);
  assert.deepEqual(posts[1],{action:'ghost.visit',visit:1,args:{active:true,strawmen:true,syncMs:500}});
  ready(true,500);packet();
  assert.equal(g.mode(),'unknown');assert.equal(g.sources.steps.mode,'walk');assert.equal(g.sources.google.mode,'run');
  assert.equal(g.sources.google.delay,80);assert.equal(g.interval,500);
  assert.equal(g.sources.google.confidence,94);assert.equal(g.sources.steps.confidence,null);
  ready(false,500);assert.equal(g.sources,null);assert.equal(g.status,'recording');
  g.visit(false);g.compare(true,200);assert.equal(posts.length,3);
});
test('the web view never turns delayed, conflicting or missing comparisons into movement',()=>{
  const {g,ready,packet,advance}=fixture();
  ready(true);g.visit(true);packet(0);assert.equal(g.status,'starting');assert.equal(g.sources,null);
  packet();advance(1099);assert.equal(g.sources.steps.mode,'walk');
  advance(1);assert.equal(g.sources.steps.mode,'unknown');assert.equal(g.sources.steps.late,true);
  assert.equal(g.sources.google.mode,'run');assert.equal(g.mode(),'unknown');
  advance(320);assert.equal(g.sources.google.mode,'unknown');assert.equal(g.sources.google.delay,80);
  g.enable(false);assert.equal(g.sources,null);packet(1);assert.equal(g.sources,null);
});
test('a step-only Android build does not offer an unsupported comparison setting',()=>{
  const {g,posts,receive}=fixture();receive({ghostReady:true,enabled:true});
  g.visit(true);g.compare(true,200);assert.equal(g.interval,0);assert.equal(g.shown,false);assert.equal(posts.length,1);
});
