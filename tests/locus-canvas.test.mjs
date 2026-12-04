import test from 'node:test';
import assert from 'node:assert/strict';
import {locusText,locusReading} from '../plate/locus-canvas.js';

function context(){
  const stamps=[],strips=[],native=[];
  const doc={createElement(){
    const pixels=new Set(),ink={fillRect(x,y,w,h){
      for(let dy=0;dy<h;dy++)for(let dx=0;dx<w;dx++)pixels.add((x+dx)+','+(y+dy));
    }};
    const bitmap={pixels,getContext:()=>ink};strips.push(bitmap);return bitmap;
  }};
  const ctx={canvas:{ownerDocument:doc},font:'600 18px sans-serif',fillStyle:'#eee',strokeStyle:'#111',
    textAlign:'center',textBaseline:'middle',imageSmoothingEnabled:true,
    drawImage(bitmap,...rect){assert.equal(this.imageSmoothingEnabled,false);stamps.push({bitmap,rect});},
    fillText(...args){native.push(args);},strokeText(...args){native.push(args);},
    measureText:s=>({width:s.length*11})};
  return {ctx,stamps,strips,native};
}
function bits(bitmap,origin=0){
  return Array.from({length:bitmap.height},(_,y)=>[0,1,2,3,4].reduce((mask,x)=>
    mask+(bitmap.pixels.has((origin+x)+','+y)?16>>x:0),0));
}
test('archived labels paint the original seven rows with one cached blit and preserve the canvas draw state',()=>{
  const {ctx,stamps,strips}=context();
  locusText.fill(ctx,'Aa',30,15);
  assert.equal(locusText.width(ctx,'Aa'),24);
  assert.deepEqual(bits(strips[0]),[14,17,17,31,17,17,17]);
  assert.deepEqual(bits(strips[0],6),bits(strips[0]));
  assert.deepEqual(stamps[0].rect,[18,8,24,14]);
  locusText.fill(ctx,'Aa',30,15,12);assert.equal(strips.length,1);
  assert.deepEqual(stamps[1].rect,[24,8,12,14]);assert(ctx.imageSmoothingEnabled);
  assert(locusText.isLabelCanvas(ctx.canvas));assert(!locusText.isLabelCanvas({}));
});
test('case-aware player text shares the reading face descenders and keeps joined scripts intact',()=>{
  const {ctx,strips,native}=context();
  locusReading.fill(ctx,'ag',0,0);
  assert.deepEqual(bits(strips[0]),[0,0,14,1,15,17,15,0]);
  assert.deepEqual(bits(strips[0],6),[0,0,15,17,17,15,1,14]);
  locusReading.stroke(ctx,'ag',0,0);assert.equal(strips.length,2);
  assert(strips[1].width>strips[0].width);
  for(const text of ['日本語','سَلَام','Cafe\u0301','🧑🏽‍🚀']){
    locusReading.fill(ctx,text,4,6,80);
    assert.deepEqual(native.at(-1),[text,4,6,80]);assert.equal(locusReading.width(ctx,text),text.length*11);
  }
  locusReading.fill(ctx,'Mike’s HUD · 50% → …',1,2);
  assert.equal(strips.length,3);assert.equal(native.length,4);
});
