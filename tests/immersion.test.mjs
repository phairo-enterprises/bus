import test from 'node:test';
import assert from 'node:assert/strict';
import {immersionFrames as frames, playImmersion} from '../plate/immersion.js';

test('one stepped squeeze, a two-capital join and one confirmation precede the final fade', () => {
  assert.ok(frames.every((row,i)=>row.length===11 && row.every(Number.isInteger) &&
    (!i || row[0]>frames[i-1][0])));
  assert.equal(frames.filter(row=>row[9]).length,1);
  assert.ok(frames.some((row,i)=>i>1 && row[1]>frames[i-1][1]));
  const pulse=frames.find(row=>row[9]);
  assert.deepEqual(pulse.slice(3,9),[0,0,100,100,100,100]);
  assert.ok(frames.filter(row=>row[5]>0).every(row=>row[4]===0 && row[8]===100));
  assert.equal(frames.at(-1)[7],0);
  assert.ok(frames.at(-1)[0]<500);
});

function fixture(t,reduced) {
  const stamps=[], poses=[], nodes=new Map(), attrs=new Map();
  let clears=0;
  const box=(name,left,width=16)=>({
    hidden:false,
    getBoundingClientRect:()=>({left,width,top:name==='first'?8:name==='second'?32:20,height:24}),
    animate(steps,time){
      poses.push({name,steps,time});
      return {finished:Promise.resolve(),cancel(){clears++;}};
    }
  });
  const sky=box('stars',0),signal=box('caption',0);
  let path,backgrounds=0;
  sky.getContext=()=>({
    fillRect(...rect){assert.deepEqual(rect,[0,0,960,540]);backgrounds++;},
    beginPath(){path=[];},moveTo(x,y){path.push([x,y]);},lineTo(x,y){path.push([x,y]);},
    closePath(){assert.equal(path.length,4);},fill(){stamps.push(path);}
  });
  sky.hidden=signal.hidden=true;
  nodes.set('entry-sky',sky);nodes.set('entry-signal',signal);
  const button=Object.assign(box('button',100,400),{
    textContent:'// INITIATE IMMERSION //',
    hasAttribute:k=>attrs.has(k),
    querySelectorAll:selector=>selector==='.entry-initial' ?
      [box('first',156),box('second',300)] : [box('prefix',120),box('word1',172),box('word2',316),box('suffix',450)],
    querySelector:()=>box('border',100),
    setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k)
  });
  for (const [key,value] of Object.entries({
    innerWidth:960,innerHeight:540,document:{getElementById:k=>nodes.get(k)},
    getComputedStyle:()=>({color:'rgba(0, 255, 255, 0.7)'}),
    matchMedia:query=>({matches:reduced && query==='(prefers-reduced-motion: reduce)'})
  })) {
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key];});
  }
  const result=playImmersion(button);
  assert.ok(result);
  assert.equal(playImmersion(button),undefined);
  if(!reduced)assert.equal(button.innerHTML.replace(/<[^>]*>/g,''),button.textContent);
  assert.equal(sky.hidden,false);
  assert.equal(backgrounds,1);
  assert.ok(stamps.length>10);
  assert.ok(stamps.every(path=>path.length===4 && path.flat().every(Number.isFinite)));
  return {sky,signal,poses,attrs,result,clears:()=>clears};
}

test('two original initials move, meet at one glyph spacing, and disappear on release', async t=>{
  const {poses,result,signal,sky,attrs,clears}=fixture(t,false);
  assert.equal(poses.length,8);
  assert.equal(signal.hidden,true);
  for (const {steps,time} of poses){
    assert.equal(time.duration,frames.at(-1)[0]);
    assert.ok(steps.every(k=>k.easing==='steps(1, end)'));
  }
  const travel=poses.slice(-2).map(({steps})=>steps.map(k=>Number(k.transform.match(/translateX\((-?\d+)px/)[1])));
  assert.ok(travel.every(values=>values.some(Boolean)));
  assert.equal(300+travel[1].at(-1)-(156+travel[0].at(-1)),16);
  const settled=poses.slice(-2).map(p=>p.steps.find(row=>row.offset===320/448));
  assert.deepEqual(settled.map(k=>k.transform.match(/translateY\((-?\d+)px/)[1]),['12','-12']);
  assert.equal(poses.at(-1).steps[0].color,'rgba(0, 255, 255, 0.7)');
  await result.beat;
  assert.equal(signal.hidden,false);
  result.close();
  assert.equal(clears(),poses.length);
  assert.equal(attrs.size,0);
  assert.ok(signal.hidden && sky.hidden);
});

test('reduced motion uses the shared still sky without a pulse or artificial wait', t=>{
  const {poses,result,signal,sky}=fixture(t,true);
  assert.equal(result.beat,undefined);
  assert.equal(poses.length,0);
  assert.equal(signal.hidden,false);
  result.close();
  assert.ok(signal.hidden && sky.hidden);
});

test('a failed launch or retry cannot re-open the previous caption',async t=>{
  const {result,signal,sky}=fixture(t,false);
  result.close();
  await result.beat;
  assert.ok(signal.hidden && sky.hidden);
});
