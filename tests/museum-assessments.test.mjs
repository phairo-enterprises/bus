import test from 'node:test';
import assert from 'node:assert/strict';
import {museumAssessmentPanel,readMuseumAssessments} from '../plate/museum-assessments.js';
import {gameFunctions,museumGames} from '../axiom-gauge/game-lexicon.js';

const term=gameFunctions.find(row=>row.id==='linked-route');
const game=museumGames.find(row=>row.id==='halo');
const category={id:'definition-a',type:'category',subject:'museum:function/linked-route',title:'Connected places',description:'Travel through connected locations.',rank:1};
const review={id:'review-a',type:'review',subject:'museum:game/halo',categoryId:category.id,title:'Two island routes',description:'Both approaches lead to the installation.',rank:2,timely:0,timeless:null};
const page=(categories=[],reviews=[],nextOffset=null,scope='shared')=>({scope,categories,reviews,nextOffset});
const listing=({description,timely,timeless,...item})=>item;
const evidence=(request,reviews,nextOffset=null,total=reviews.length)=>({scope:'shared',categoryId:request.categoryId,subject:request.subject,reviews,nextOffset,total});

test('join all catalog pages by definition UUID and the Gauge’s exact subject key',async()=>{
  const packets=[];
  const other={...category,id:'other-definition',subject:'Video games'};
  const second={...category,id:'second-definition',subject:'Museum:function/LINKED-ROUTE'};
  const otherOpinion={...review,id:'other-opinion',categoryId:second.id,timeless:4};
  const pages=new Map([
    [0,page([other],[{...review,id:'same-name',categoryId:other.id}],24)],
    [24,page([second],[listing(review),{...review,id:'wrong-game',subject:'museum:game/halo-infinite'}],48)],
    [48,page([category],[listing(otherOpinion)])]
  ]);
  const call=request=>{
    packets.push(request);
    if(request.type==='summary')return pages.get(request.offset);
    if(request.categoryId===second.id)return evidence(request,[otherOpinion]);
    return request.offset ? evidence(request,[review],null,25) : evidence(request,[],24,25);
  };
  const found=await readMuseumAssessments({term,game,call});
  assert.deepEqual(packets.slice(0,3),[0,24,48].map(offset=>({type:'summary',offset})));
  assert.deepEqual(packets.slice(3).map(p=>[p.type,p.offset,p.limitTotal]),[['evidence',0,undefined],['evidence',24,25],['evidence',0,undefined]]);
  assert.deepEqual(found.categories.map(row=>row.id),[second.id,category.id]);
  assert.deepEqual(found.reviews.map(row=>row.id),['review-a','other-opinion']);
  assert.deepEqual(found.reviews[0],{...listing(review),timely:0,timeless:null});
  const termOnly=await readMuseumAssessments({term,call});
  assert.equal(termOnly.categories.length,2);
  assert.deepEqual(termOnly.reviews,[]);
});

test('empty, missing, interrupted and changed authority remain distinguishable',async()=>{
  assert.deepEqual(await readMuseumAssessments({term,game,call:()=>page([],[],null,'device')}),{scope:'device',categories:[],reviews:[]});
  await assert.rejects(readMuseumAssessments({term,game}),/unavailable/);
  await assert.rejects(readMuseumAssessments({term,game,call:()=>({status:401,error:'Seat expired'})}),/Seat expired/);
  await assert.rejects(readMuseumAssessments({term,game,call:({offset})=>offset?Promise.reject(Error('Disconnected')):page([category],[],24)}),/Disconnected/);
  await assert.rejects(readMuseumAssessments({term,game,call:()=>page([],[],0)}),/invalid catalog page/);
  await assert.rejects(readMuseumAssessments({term,game,call:p=>p.type==='summary'?page([category],[listing(review)]):evidence(p,[])}),/missing from the comparison/);
  await assert.rejects(readMuseumAssessments({term,game,call:({offset})=>offset?page([],[],null,'device'):page([],[],24)}),/connection changed/);
  let host='A';
  const call=()=>{host='B';return page();};
  await assert.rejects(readMuseumAssessments({term,game,call,getScope:()=>host}),/connection changed/);
});

function node(text='') {
  return {textContent:text,children:[],setAttribute(){},append(...children){this.children.push(...children);},
    replaceChildren(...children){this.children=children;}};
}
const dom={tex:(tag,text)=>node(text),list:(...children)=>({...node(),children}),button:(text,click)=>({...node(text),click})};
const settle=()=>new Promise(resolve=>setImmediate(resolve));

test('museum browsing preserves rank, unknown and zero, and opens a contextual draft only on an explicit action',async()=>{
  const calls=[],drafts=[],opens=[];
  const root=museumAssessmentPanel({...dom,term,game,back:()=>{},openEditor:d=>drafts.push(d),openRecord:r=>opens.push(r),
    call:packet=>{calls.push(packet);return packet.type==='summary'?page([category],[listing(review)]):evidence(packet,[review]);}});
  await settle();
  const rows=root.children.at(-2).children;
  assert.equal(root.children.at(-3).textContent,'Shared World Gauge');
  assert.ok(rows.some(row=>row.textContent==='Community rank 2 · Timely 0 / 4 · Timeless Unknown'));
  assert.deepEqual(calls,[{type:'summary',offset:0},{type:'evidence',categoryId:category.id,subject:review.subject,offset:0}]);
  assert.deepEqual([drafts,opens],[[],[]]);
  rows.find(row=>row.textContent==='Submit a review of '+game.title).click();
  rows.find(row=>row.textContent==='Submit a definition for '+term.name).click();
  rows.find(row=>row.textContent==='Open review in Axiom Gauge').click();
  assert.deepEqual(drafts[0],{parent:category,subject:review.subject});
  assert.equal(drafts[1].subject,category.subject);
  assert.ok(drafts[1].description.includes(term.complete));
  assert.deepEqual(opens,[{...listing(review),timely:0,timeless:null}]);
  assert.equal(calls.length,2);
});
