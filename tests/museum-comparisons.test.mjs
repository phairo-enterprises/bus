import test from 'node:test';
import assert from 'node:assert/strict';
import {gameFunctions} from '../axiom-gauge/game-lexicon.js';
import {functionalAxes} from '../axiom-gauge/works-lexicon.js';
import {outsideAssessmentTerm} from '../plate/museum-assessments.js';
import {museumComparisonsPanel, orderMuseumComparison, readMuseumComparison} from '../plate/museum-comparisons.js';

const term = gameFunctions.find(item=>item.id === 'linked-route');
const category = {id:'curator-definition', type:'category', title:'Connected places', subject:'Museum:Function/Linked-Route'};
const options = {term, category};

test('outside anime use their own review subjects and keep unrated journeys unranked', async()=>{
  const criterion=outsideAssessmentTerm(functionalAxes.find(axis=>axis.id==='journeying-party'));
  const definition={...category,subject:'museum:function/journeying-party'};
  const subjects=[];
  const result=await readMuseumComparison({term:criterion,category:definition,call:request=>{
    subjects.push(request.subject);
    return {scope:'device',categoryId:definition.id,subject:request.subject,total:0,reviews:[],nextOffset:null};
  }});
  assert.deepEqual(subjects.sort(),['museum:anime/jojo','museum:anime/one-piece']);
  assert.ok(orderMuseumComparison(result.reports,'timely').every(row=>row.rank===null));
});

test('a cited community assessment can rank an edition still unassessed in the source catalog', async()=>{
  const criterion=outsideAssessmentTerm(functionalAxes.find(axis=>axis.id==='collision-boost'));
  const definition={...category,subject:'museum:function/collision-boost'};
  const result=await readMuseumComparison({term:criterion,category:definition,call:request=>{
    const reviews=request.subject==='museum:game/gears' ? [{id:'source-1',type:'review',categoryId:definition.id,
      subject:request.subject,timely:0,timeless:null,source:{outlet:'Playtest',reference:'A recorded comparison'}}] : [];
    return {scope:'device',categoryId:definition.id,subject:request.subject,total:reviews.length,reviews,nextOffset:null};
  }});
  const ranked=orderMuseumComparison(result.reports,'timely').filter(row=>row.rank!==null);
  assert.deepEqual(ranked.map(row=>[row.game.id,row.report.timely.mean]),[['gears',0]]);
  assert.ok(result.reports.every(row=>row.game.medium==='game'));
});
const row = (id, ref, timely, timeless) => ({id, timely, timeless,
  ...(ref ? {source:{outlet:'Reviewer',reference:ref}} : {})});
const groups = {
  'dark-souls':[row('1','A',2,0),row('2','B',4,null),row('3','A',2,0),row('4',null,1,4)],
  halo:[row('5','C',3,0),row('6','D',3,0)],
  'hollow-soul':[row('7','E',2,4),row('8','E',3,4)]
};

function evidence(packet, scope='shared') {
  assert.equal(packet.type,'evidence');
  assert.equal(packet.categoryId,category.id);
  const rows = groups[packet.subject.slice('museum:game/'.length)] ?? [];
  const total = Math.min(rows.length,packet.limitTotal ?? rows.length);
  const end = Math.min(packet.offset+2,total);
  return {scope, categoryId:category.id, subject:packet.subject, total,
    reviews:rows.slice(packet.offset,end).map(r=>({...r,type:'review',categoryId:category.id,subject:packet.subject.toUpperCase()})),
    nextOffset:end < total ? end : null};
}

test('all eligible games use complete, bounded public evidence; each original source counts once',async()=>{
  const requests = [];
  const {scope,reports} = await readMuseumComparison({...options,call:packet=>{requests.push(packet);return evidence(packet);}});
  assert.equal(scope,'shared');
  assert.deepEqual(requests.map(({subject,offset,limitTotal})=>[subject,offset,limitTotal]),[
    ['museum:game/dark-souls',0,undefined],['museum:game/dark-souls',2,4],['museum:game/halo',0,undefined],['museum:game/hollow-soul',0,undefined]
  ]);
  assert.equal(reports[0].report.sourceCount,2);
  assert.deepEqual(reports[0].report.unreferenced,['4']);
  const order = lens => orderMuseumComparison(reports,lens).map(({game,rank,tied,report})=>[game.id,rank,tied,report[lens].mean]);
  assert.deepEqual(order('timely'),[['dark-souls',1,true,3],['halo',1,true,3],['hollow-soul',null,false,null]]);
  assert.equal(reports[2].report.timely.conflicts,1);
  assert.deepEqual(order('timeless'),[['hollow-soul',1,false,4],['halo',2,false,0],['dark-souls',null,false,null]]);
  assert.equal(reports[0].report.timeless.unknown,1);
});

test('mismatched definitions, authority changes and damaged pages cannot produce a partial ranking',async()=>{
  const read = (transform,extra={})=>readMuseumComparison({...options,...extra,call:p=>transform(evidence(p),p)});
  await assert.rejects(read(x=>x,{category:{...category,subject:'different'}}),/Choose a definition/);
  await assert.rejects(read((p,q)=>q.offset ? {...p,scope:'device'} : p),/connection changed/);
  let authority = 'a';
  await assert.rejects(read(p=>{authority='b';return p;},{getScope:()=>authority}),/connection changed/);
  await assert.rejects(read(()=>({status:404,error:'Unknown category'})),/Unknown category/);
  for (const corrupt of [
    p=>({...p,subject:'another game'}), p=>({...p,nextOffset:0}), p=>({...p,nextOffset:null}),
    p=>({...p,reviews:[p.reviews[0],p.reviews[0]]}), p=>({...p,reviews:[{...p.reviews[0],categoryId:'other'}]}),
    (p,q)=>q.offset ? {...p,total:3} : p
  ]) await assert.rejects(read(corrupt),/incomplete evidence/);
});

test('category with no catalogued games performs no requests',async()=>{
  const emptyTerm = gameFunctions.find(item=>item.id==='place-ball');
  const result = await readMuseumComparison({term:emptyTerm,category:{...category,subject:'museum:function/'+emptyTerm.id},
    call:()=>assert.fail('Unexpected Gauge request')});
  assert.deepEqual(result,{scope:null,reports:[]});
});

const element = (tag,textContent='')=>({tag,textContent,children:[],setAttribute(name,value){this[name]=value;},
  append(...children){this.children.push(...children);},replaceChildren(...children){this.children=children;}});
const dom = {tex:element, list:(...children)=>({...element('div'),children}),button:(text,click)=>({...element('button',text),click})};
const descendants = node=>[node,...node.children.flatMap(descendants)];
const find = (root,text)=>descendants(root).find(item=>item.textContent===text);

test('native panel labels the catalog and gaps, switches lenses without a request, and respects scope changes',async()=>{
  let target = 'device-epoch-1', calls = 0;
  const root = museumComparisonsPanel({...dom,...options,back(){},getScope:()=>target,call:p=>{calls++;return evidence(p,'device');}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(find(root,'Device practice Gauge · evidence on this device only.'));
  assert.equal(descendants(root).filter(node=>node.textContent==='Tied #1').length,2);
  assert.ok(find(root,'1 conflicting'));
  assert.ok(find(root,'1 uncited'));
  const count = calls;
  find(root,'Compare by Timeless').click();
  assert.ok(find(root,'1 missing Timeless rating · 1 uncited'));
  assert.ok(find(root,'Unknown'));
  assert.ok(find(root,'0'));
  assert.equal(calls,count);
  target = 'shared-epoch-2';
  find(root,'Compare by Timely').click();
  assert.ok(descendants(root).some(n=>n.textContent.includes('connection changed')));
  assert.ok(!descendants(root).some(n=>n.tag==='table'));
});
