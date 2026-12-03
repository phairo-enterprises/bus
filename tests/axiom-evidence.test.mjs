import test from 'node:test';
import assert from 'node:assert/strict';
import {recordEvidenceIndex, readEvidencePage} from '../spacetimedb/src/axiom-evidence.mjs';
import {reviewEvidenceSummary} from '../axiom-gauge/community.mjs';

function table() {
  const rows = new Map();
  return {id:{find:id=>rows.get(id), update:row=>rows.set(row.id,row)}, insert:row=>{
    assert(!rows.has(row.id)); rows.set(row.id,row);
  }};
}

test('public comparison reads bounded cited scores without recording a view or returning assessment bodies', () => {
  const db = {axiomEntry:table(), axiomEvidenceGroup:table(), axiomEvidenceMember:table()};
  function add(entry) {
    db.axiomEntry.insert({id:entry.id, body:JSON.stringify(entry), owner:'private participant'});
    recordEvidenceIndex(db, entry);
  }
  const categoryId = 'physics';
  add({type:'category',id:categoryId});
  const review = {type:'review',categoryId,subject:'Game A',timely:0,timeless:2,description:'Full authored text',title:'Article headline',
    source:{reference:'ref-1',outlet:'Reviewer'},contributions:[{receipt:'private-receipt'}]};
  for (let i=0; i<25; i++) add({...review,id:'article'+i});
  add({...review,id:'other',subject:'Game B'});
  const query = {categoryId,subject:'GAME a'};
  const first = readEvidencePage(db, 'viewer', query);
  assert.equal(first.total, 25);
  assert.equal(first.reviews.length, 24);
  assert.equal(first.nextOffset, 24);
  assert.doesNotMatch(JSON.stringify(first), /Full authored text|Article headline|private|contributions/);
  add({...review,id:'late'});
  const last = readEvidencePage(db,'viewer',{...query,offset:first.nextOffset,limitTotal:first.total});
  assert.deepEqual(last.reviews.map(r=>r.id),['article24']);
  assert.equal(last.nextOffset,null);
  const result = reviewEvidenceSummary([...first.reviews,...last.reviews],{...query,complete:true});
  assert.equal(result.sourceCount,1);
  assert.equal(result.timely.mean,0);
  assert.equal(result.timeless.mean,2);
  assert.equal(readEvidencePage(db,'viewer',{...query,offset:-1}).status,400);
  assert.equal(readEvidencePage(db,'viewer',{...query,categoryId:'article0'}).status,404);
});
