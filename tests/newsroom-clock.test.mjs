import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceWorldNews} from '../spacetimedb/src/newsroom-world.mjs';
import {plateCatalog} from '../spacetimedb/src/plate-catalog.mjs';

function table(){
  const rows=new Map();
  const write=row=>rows.set(row.id,structuredClone(row));
  return {id:{find:id=>structuredClone(rows.get(id)),update:write},insert:write,iter:()=>rows.values()};
}
function host(){
  const db=Object.fromEntries(['worldNewsDesk','worldNewsWalk','worldCityMotion','worldCatalog','worldLink',
    'editorCatalog','axiomCatalog','cityAttention'].map(name=>[name,table()]));
  const observe=now=>advanceWorldNews(db,now,()=>plateCatalog(db,undefined,now));
  const state=()=>JSON.parse(db.worldCityMotion.id.find(1).snapshot);
  return {db,observe,state};
}

test('two observers, delayed receipts and a quieter connection advance the same resident journeys and plate areas',()=>{
  const fast=host(),quiet=host(),epoch=Date.UTC(2026,11,4);
  const first=fast.observe(epoch);
  assert.equal(first.length,3);
  assert.deepEqual(quiet.observe(epoch),first);
  for(let ms=250;ms<=60000;ms+=250){
    const now=epoch+ms;
    const visible=fast.observe(now);
    assert.deepEqual(fast.observe(now),visible);
    if(ms%5000===0)assert.deepEqual(quiet.observe(now),visible);
  }
  assert.deepEqual(fast.state(),quiet.state());
  assert(fast.state().cities.some(c=>c.visits>0));
  const complete=fast.state();
  const count=complete.cities.reduce((total,c)=>total+c.visits,0);
  fast.observe(epoch+600);
  fast.observe(epoch+7200000);
  assert.equal(fast.state().cities.reduce((total,c)=>total+c.visits,0),count);
  const catalog=plateCatalog(fast.db,undefined,epoch+7200000);
  assert(catalog.cityBulletin.every(p=>p.cityProfile.id===p.exampleId &&
    (p.exampleDestination ? p.exampleVisits.some(v=>v.id===p.exampleDestination) : p.exampleVisits.length===0)));
});
