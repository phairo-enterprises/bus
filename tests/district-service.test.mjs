import test from 'node:test';
import assert from 'node:assert/strict';
import {districtServiceAt} from '../plate/district-service.js';
import {activateAxiomWorld,axiomWorldArrival,setAxiomWorldPage} from '../plate/axiom-world.js';
import {NEWSROOM_TABLE} from '../plate/starting-district.js';
import {TUTORIAL_GATE} from '../plate/tutorial-rooms.js';

const courtyard=actor=>({mapId:'backup-strats',map:{},actor});

test('Gauge actions follow the physical page, populated card and active manual body',t=>{
  t.after(()=>setAxiomWorldPage({title:'Categories',items:[],page:0}));
  const items=Array.from({length:7},(_,i)=>({id:'category-'+i,label:'Category '+i}));
  setAxiomWorldPage({title:'Categories',items,page:0});
  const home=courtyard(axiomWorldArrival);
  const at=(dx,dz)=>courtyard({...home.actor,x:home.actor.x+dx,z:home.actor.z+dz});
  assert.deepEqual(districtServiceAt(home,true),{id:'axiom-world/home',prompt:'Open Axiom Gauge'});
  assert.equal(districtServiceAt(at(-95,-29),true),null);
  const next=districtServiceAt(at(95,-29),true);
  assert.equal(next.prompt,'Next Gauge page');
  assert.equal(districtServiceAt(at(-91,-198),true).prompt,'Open Category 0');
  activateAxiomWorld(next.id);
  assert.equal(districtServiceAt(at(-91,-198),true).prompt,'Open Category 6');
  assert.equal(districtServiceAt(at(0,-198),true),null,'unmounted card on the last page');
  assert.equal(districtServiceAt(at(95,-29),true),null,'last page has no next control');
  assert.equal(districtServiceAt(at(-95,-29),true).prompt,'Previous Gauge page');
  assert.equal(districtServiceAt(home,false),null);
  assert.equal(districtServiceAt({...home,mapId:'engine-tutorial'},true),null);
  assert.equal(districtServiceAt({...home,map:{waitRoom:{id:'private-room'}}},true),null);
  assert.equal(districtServiceAt(courtyard({...home.actor,y:home.actor.y-39}),true),null);
});

test('the side of the newsroom desk and the tutorial terrace expose distinct actions',()=>{
  const table=NEWSROOM_TABLE;
  const eastEdge=table.x+table.halfWidth;
  const side=offset=>courtyard({x:eastEdge+offset,y:table.y,z:table.z});
  assert.deepEqual(districtServiceAt(side(34),true),{id:table.id,prompt:'Inspect the plate forecast'});
  assert.equal(districtServiceAt(side(46),true),null);
  assert.equal(districtServiceAt(side(34),false),null);
  assert.deepEqual(districtServiceAt(courtyard({...TUTORIAL_GATE,z:TUTORIAL_GATE.z+31}),true),
    {id:TUTORIAL_GATE.id,prompt:'Enter engine tutorial'});
});
