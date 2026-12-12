import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as drain} from 'node:timers/promises';
import {raceSpectatorPanel,localRaceSnapshot} from '../plate/race-spectator-panel.js';

test('Rat Race spectator waits without a loading label on first entry and return',async()=>{
  const listeners=new Map(),requests=[];
  const browser={document:{hidden:false,
    createElement:()=>({textContent:'',children:[],setAttribute(){},focus(){},getContext:()=>null,
      append(...items){this.children.push(...items);}}),
    addEventListener:(key,callback)=>listeners.set(key,callback),
    removeEventListener:key=>listeners.delete(key)},
    setTimeout:()=>1,clearTimeout(){}};
  const spectator=raceSpectatorPanel({browser,read:()=>new Promise(resolve=>requests.push(resolve))});
  const [,status,nav]=spectator.root.children;
  try{
    spectator.start();
    assert.equal(status.textContent,'');
    nav.children[1].onclick();
    assert.equal(status.textContent,'');
    requests.shift()(localRaceSnapshot(null));await drain();
    assert.equal(status.textContent,'No racers are on the track.');
    for(const hidden of [true,false]){
      browser.document.hidden=hidden;
      listeners.get('visibilitychange')();
    }
    assert.equal(status.textContent,'');
    requests.shift()(null);await drain();
    assert.match(status.textContent,/unavailable/i);
  }finally{spectator.stop();}
});
