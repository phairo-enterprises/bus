import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const src=readFileSync(new URL('../plate/plate-ui.js',import.meta.url),'utf8');
function clock(hidden){
  let child=null,changes=0,replacements=0;
  const output={
    get firstChild(){return child;},
    get textContent(){return child?.data??'';},
    set textContent(value){
      replacements++;
      child=value?{nodeType:3,nextSibling:null,get data(){return value;},set data(s){changes++;value=s;}}:null;
    }
  };
  const panel={hidden,children:[{textContent:' Track '},output]};
  const env={spiralPortals:{active:null},globPracticeFile:false,$:id=>({race:output,playhud:panel}[id])};
  const fn=name=>src.match(new RegExp('function '+name+'\\([^]*?\\n\\}'))[0];
  const update=runInNewContext(fn('raceTime')+'\n'+fn('updateRaceLine')+'\nupdateRaceLine',env);
  const read=src.match(/const lines=(\[\.\.\.\$\('playhud'\)\.children\][^;]+);/)[1];
  return {update,output,env,status:()=>Array.from(runInNewContext(read,env)),counts:()=>[replacements,changes]};
}

for(const hidden of [true,false])test('the '+(hidden?'hidden':'visible')+' race clock retains one node and reports the current tick',()=>{
  const c=clock(hidden),race={elapsedTicks:0,bestTicks:8640,gateIndex:1,gateCount:3,coins:5};
  const state={race,monkey:{equipped:true,boosted:false}};
  c.update(state,false);
  const node=c.output.firstChild;
  assert.deepEqual(c.status(),['Track','0:00.00   ·   Best 1:12.00   ·   Gates 1/3   ·   Coins 5   ·   Monkey Ball']);
  for(let i=1;i<=120;i++){race.elapsedTicks=i;c.update(state,false);}
  assert.equal(c.output.firstChild,node);
  assert.deepEqual(c.counts(),[1,100]);
  state.monkey.boosted=true;
  race.gateIndex++;
  c.update(state,false);
  assert.deepEqual(c.status(),['Track','0:01.00   ·   Best 1:12.00   ·   Gates 2/3   ·   Coins 5   ·   Monkey Ball boost']);
  c.update(state,false);
  assert.deepEqual(c.counts(),[1,101]);
  c.update({},true);
  c.update({},true);
  assert.deepEqual(c.status(),['Track']);
  assert.deepEqual(c.counts(),[2,101]);
  assert.equal(c.output.firstChild,null);
});

test('the spiral and glob practice keep the same line through changes and clear on exit',()=>{
  const c=clock(true);
  c.env.spiralPortals.active={from:{level:1},to:{level:5},started:null};
  c.update({},true);
  assert.equal(c.output.textContent,'Dev Spiral · 1 → 5 · Reach start');
  c.env.spiralPortals.active.started=60;
  c.update({tick:240},true);
  assert.equal(c.output.textContent,'Dev Spiral · 1 → 5 · 0:01.50');
  c.env.globPracticeFile=true;
  c.update({globRun:{found:2,total:8,elapsedTicks:300},equipment:{magnetShield:true}},false);
  assert.equal(c.output.textContent,'Practice · Gravy Globs 2/8 · 0:02.50 · Magnet Shield');
  assert.deepEqual(c.counts(),[1,2]);
  c.update({},false);
  assert.equal(c.output.textContent,'');
});
