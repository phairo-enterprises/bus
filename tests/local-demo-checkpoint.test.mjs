import test from 'node:test';
import assert from 'node:assert/strict';
import {localDemoCheckpoint} from '../spacetimedb/src/local-demo.mjs';

test('local checkpoints recover lost writes, isolate owners and count UTF-8 bytes',()=>{
  const rows=new Map();
  const store=row=>rows.set(row.owner,row);
  const db={worldLocalDemo:{owner:{find:owner=>rows.get(owner),update:store},insert:store}};
  const demo=(sender,revision,checkpoint)=>localDemoCheckpoint({sender,db},revision,checkpoint);
  assert.deepEqual(demo('a','',''),{revision:'0',checkpoint:''});
  const first={revision:'1',checkpoint:'first'};
  assert.deepEqual(demo('a','0','first'),first);
  assert.deepEqual(demo('a','0','first'),first);
  assert.deepEqual(demo('a','0','stale'),{...first,conflict:true});
  assert.deepEqual(demo('b','',''),{revision:'0',checkpoint:''});
  const boundary='😀'.repeat((2*1024*1024)/4);
  assert.equal(demo('a','1',boundary).revision,'2');
  assert.equal(demo('a','2',boundary+'x').status,413);
  assert.equal(demo('a','2','').checkpoint,boundary);
});
