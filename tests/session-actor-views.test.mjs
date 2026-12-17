import test from 'node:test';
import assert from 'node:assert/strict';
import {sessionActorViews} from '../plate/session-badges.js';
import {readSector} from '../plate/peer-sector.js';

const xyz=(_room,{x,y,z})=>({x,y,z});
const frame={tick:100,app:{room:'world'},actor:{x:10,y:20,z:30}};
const seat=(id,x)=>({id,x:10+x,y:20,z:30});
const group=(n,bot=false)=>Array.from({length:n},(_,i)=>({...seat((bot?'b':'p')+i,n-i),bot}));

test('a full 99 + 1000 world roster preserves receipt order despite a stale patrol position',()=>{
  const humans=group(98),bots=group(1000,true),straw={...seat('band',8),kind:'bot',strawman:true,rank:3,band:'A'};
  const rejected={...seat('skip',1),skip:true};
  const roster=[...bots.slice(0,20),straw,...humans,rejected,...bots.slice(20)];
  const bot={...seat('pilot',1),color:0,character:'dicey'},calls=[];
  const out=sessionActorViews({...frame,bot,peerView:{version:2}},roster,(room,p)=>{
    calls.push(p);
    return p.skip?null:xyz(room,p);
  });
  assert.deepEqual(calls,[...roster,frame.actor]);
  assert.deepEqual(out.map(p=>p.id),roster.filter(p=>!p.skip).map(p=>p.id));
  assert.equal(out[20].kind,'strawman');
  assert.equal(out[20].rank,3);
  assert.equal(out[20].band,'A');
  assert.ok(out.every(p=>p.liveSeat));
  assert.equal(out.at(-1).kind,'bot');
});

test('human overflow sorts both groups by 3D distance and keeps locale and stable ID ties at the cutoff',()=>{
  const near=group(96);
  const tie=[{...seat('dup',98),rank:9},{...seat('dup',-98),rank:3}];
  const edge=[{...seat('2',0),y:119},{...seat('10',0),z:-69}];
  const bots=group(2,true);
  const out=sessionActorViews(frame,[...bots,...tie,...near,...edge],xyz);
  assert.equal(out.length,101);
  assert.deepEqual(out.slice(0,96).map(p=>p.id),near.map(p=>p.id).reverse());
  assert.deepEqual(out.slice(96,98).map(p=>p.rank),[9,3]);
  assert.equal(out[98].id,edge.map(p=>p.id).sort((a,b)=>a.localeCompare(b))[0]);
  assert.deepEqual(out.slice(-2).map(p=>p.id),['b1','b0']);
});

test('only an extra roster bot reranks people and keeps the nearest thousand bots',()=>{
  const bots=group(1000,true),humans=group(2),roster=[...bots,...humans];
  const peer={...seat('extra',0),kind:'bot',color:0,character:'dicey'};
  const over=sessionActorViews(frame,[...roster,peer],xyz);
  assert.equal(over.length,1002);
  assert.deepEqual(over.slice(0,3).map(p=>p.id),['p1','p0','extra']);
  assert.equal(over[2].color,0);
  assert.equal(over[2].character,'dicey');
  assert.equal(over.at(-1).id,'b1');
  for(const bot of [peer,{...peer,z:NaN}])
    assert.deepEqual(sessionActorViews({...frame,bot},roster,xyz).map(p=>p.id),roster.map(p=>p.id));
});

test('an older World frame cannot turn a patrol sample into a peer',()=>{
  const stale={...frame,bot:{x:2880,y:0,z:800,vy:0,steps:30,tick:120}};
  assert.deepEqual(sessionActorViews(stale,[],xyz),[]);
  const roster=[{...seat('anon',2),strawman:true},{...seat('bot',1),bot:true,name:'Strawman bot'}];
  const shown=sessionActorViews(stale,roster,xyz);
  assert.deepEqual(shown.map(p=>[p.id,p.kind]),[['anon','strawman'],['bot','bot']]);
  assert.equal(shown[0].name,undefined);
  assert.equal(shown[1].name,roster[1].name);
});

test('sector projection preserves wire timing, walking endpoints, pose extensions and callback order',()=>{
  const still=readSector({id:'still',parkedIn:'course',sector:[-2,7,4]},5000);
  const moving=readSector({id:'moving',plateId:'east',sector:[3,10,1,1,0,-2,40,6]},5000);
  const calls=[],tag=Symbol('pose');
  const poses=[still,moving].map(p=>Object.freeze({...xyz('world',p),[tag]:p.id}));
  const out=sessionActorViews({...frame,population:{tick:5000},peerView:{version:2}},
    new Set([still,moving]),(room,p)=>{
      calls.push([room,p]);
      return p===still?poses[0]:p===moving?poses[1]:xyz(room,p);
    },900);
  assert.deepEqual(calls,[['world',still],['world',moving],['world',{x:1625,y:100,z:250}]]);
  assert.ok(out.every(p=>p.wireCoarse && p.liveSeat && p[tag]===p.id));
  assert.equal(out[0].parkedIn,'course');
  assert.equal(out[1].plateId,'east');
  assert.deepEqual(out[0].farMotion,{...poses[0],tick:900,duration:1,dx:0,dy:0,dz:0,status:'standing'});
  assert.deepEqual(out[1].farMotion,{...poses[1],tick:894,duration:40,dx:125,dy:0,dz:-250,status:'walking'});
  assert.equal(sessionActorViews(frame,[moving],xyz)[0].farMotion.tick,moving.sectorTick);
});

test('activity rosters remain uncapped and small world views never project the origin',()=>{
  for(const [room,n] of [['rat',1200],['world',99]]){
    const roster=group(n),input={...frame,app:{room},peerView:{version:1},bot:room==='rat'?seat('bot',0):null};
    const out=sessionActorViews(input,roster,(space,p)=>{
      assert.equal(space,room);
      assert.notEqual(p,frame.actor);
      return p;
    });
    assert.deepEqual(out.map(p=>p.id),roster.map(p=>p.id));
    assert.ok(out.every((p,i)=>p!==roster[i] && !('liveSeat' in p) && !('farMotion' in p)));
  }
});
