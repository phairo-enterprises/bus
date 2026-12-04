import test from 'node:test';
import assert from 'node:assert/strict';
import {authoredCityExamples,cityGenreProfile,readCityExamples,readSharedCityExamples} from '../plate/gauge-city-roster.js';
import {placeCityExamples} from '../plate/city-example-layout.js';
import {createLocalAxiom} from '../plate/axiom-local.js';
import {outsideNewsEdition} from '../axiom-gauge/works-news.js';

const category={id:'cat',type:'category',subject:'museum:function/linked-route',title:'Routes with alternatives',
  rank:1,selected:true,supporters:3};
function review(id,game,timely,timeless,reference=id) {
  return {type:'review',id,categoryId:'cat',subject:'museum:game/'+game,timely,timeless,
    source:{outlet:'Contributor',reference}};
}
function source(reviews,scope='shared',definitions=[category]) {
  return p=>{
    if(p.type==='summary'){
      const rows=[...definitions,...reviews].slice(p.offset,p.offset+3);
      const end=p.offset+rows.length;
      return {scope,categories:rows.filter(row=>row.type==='category'),reviews:rows.filter(row=>row.type==='review'),
        nextOffset:end<definitions.length+reviews.length?end:null};
    }
    const rows=reviews.filter(row=>row.categoryId===p.categoryId&&row.subject===p.subject);
    const total=Math.min(rows.length,p.limitTotal??rows.length),end=Math.min(total,p.offset+1);
    return {scope,categoryId:p.categoryId,subject:p.subject,reviews:rows.slice(p.offset,end),total,nextOffset:end<total?end:null};
  };
}
const published=(id,title,counts={})=>({id,title,destination:'community/'+id,...counts});

test('like-medium elections can join outside works, count each resident once and preserve missing participant totals',async()=>{
  const criterion={...category,subject:'museum:function/journeying-party'};
  const entries=[
    {...review('voyage','one-piece',3,null),subject:'museum:anime/one-piece'},
    {...review('journey','jojo',3,null),subject:'museum:anime/jojo'},
    review('unrelated','halo',4,null)
  ];
  const edition=outsideNewsEdition();
  const opts={outsideEdition:edition,call:source(entries,'shared',[criterion])};
  const expected=new Set(['jojo','one-piece'].flatMap(id=>edition.byWork[id].decisions.filter(r=>r.subscribed).map(r=>r.readerId)));
  assert(expected.size>0&&expected.size<edition.byWork.jojo.points+edition.byWork['one-piece'].points);
  const read=async(attention)=>(await readCityExamples({...opts,attention})).find(row=>row.id==='gauge-cat');
  const unknown=await read();
  assert.deepEqual(unknown.members.map(m=>m.id).sort(),['jojo','one-piece']);
  assert.deepEqual(unknown.visits,[]);assert.equal(unknown.destination,null);
  assert.equal(unknown.residentSubscribers,expected.size);assert.equal(unknown.platePoints,null);
  const known=await read({'gauge-cat':{subscribers:2,usage:0}});
  assert.equal(known.platePoints,2+expected.size);
  assert.equal(known.qualifiedBy[0].rankedSubjects,2);
  const gameOpts={outsideEdition:edition,call:source(entries,'shared',[{...category,subject:'museum:function/real-time-combat'}])};
  const halo=(await readCityExamples(gameOpts)).find(r=>r.id==='halo');
  assert.equal(halo.qualifiedBy[0].rankedSubjects,1);
  assert.equal(halo.qualifiedBy[0].mean,4);
});

test('authored examples preserve playable rationale and carry no invented house rank',()=>{
  const rows=authoredCityExamples();
  assert.equal(rows.length,3);
  assert(rows.every(row=>row.visit && row.scope==='authored' && row.usage===null && row.subscribers===null));
  assert(rows.every(row=>row.qualifiedBy[0].references.length && row.qualifiedBy[0].functions.length &&
    row.qualifiedBy[0].rank===undefined && !row.basis.includes('Guardian')));
  const halo=rows.find(row=>row.id==='halo');assert.equal(halo.title,'Halo');assert.equal(halo.workTitle,'Halo: Combat Evolved');
});

test('genre and attention stay attached to a compilation when a different game takes its dock',async()=>{
  const docks=[{id:'halo'},{id:'gears'}];
  const rows=authoredCityExamples();
  const halo=rows.find(game=>game.id==='halo');
  const fresh=placeCityExamples(docks,rows);
  const first=fresh.find(p=>p.exampleId==='halo');
  assert.deepEqual(first.cityProfile,{id:'halo', genres:[
    {id:'museum:function/approach-choice',label:'Choose an approach'},
    {id:'museum:function/linked-route',label:'Traverse linked places'}], subscribers:null,usage:null});
  const focused=placeCityExamples(fresh,[{...halo,subscribers:0,usage:1}]);
  const second=focused.find(p=>p.exampleId==='halo');
  assert.notEqual(second.id,first.id);
  assert.deepEqual(second.cityProfile,{...first.cityProfile,subscribers:0,usage:1});
  assert.equal(focused.find(p=>p.id===first.id).cityProfile,undefined);
});

test('host transaction and browser elect identical cities, functions and counts when a new game qualifies',async()=>{
  const games=[published('one','First city'),published('two','Next city')];
  const scores=[review('a','one',3,3)];
  const readAttention=()=>new Map([['two',{subscribers:0,usage:7,subscribed:false}]]);
  async function refresh() {
    const call=source(scores);
    const host=readSharedCityExamples({call,communityGames:games,readAttention});
    const browser=await readCityExamples({call:async p=>call(p),communityGames:games,readAttention:async()=>readAttention()});
    assert.deepEqual(host,browser);
    return host.filter(row=>row.scope==='shared');
  }
  assert.deepEqual((await refresh()).map(row=>row.id),['one']);
  scores.push(review('b','two',4,4));
  const [winner]=await refresh();
  assert.deepEqual(cityGenreProfile(winner),{id:'two', genres:[{id:category.subject,label:'Traverse linked places'}],subscribers:0,usage:7});
  const other={...winner,qualifiedBy:[{kind:'gauge',categorySubject:'replayability',category:'A review criterion'}]};
  assert.deepEqual(cityGenreProfile(other).genres,[]);
  assert.throws(()=>readSharedCityExamples({call:source(scores,'device')}),/Shared Gauge/);
  assert.throws(()=>readSharedCityExamples({call:async p=>source(scores)(p)}),/synchronously/);
});

test('shared evidence admits all playable tied leaders, with distinct lenses and game-level attention',async()=>{
  const reviews=[review('one','a',4,2),review('repost','a',4,2,'one'),review('two','b',4,1),review('three','c',1,4),
    review('four','unbuilt',3,4),review('five','d',0,1)];
  const communityGames=[published('a','First',{subscribers:2,usage:2}),published('b','Second',{subscribers:2,usage:3}),
    published('c','Third',{subscribers:1,usage:999}),published('d','Fourth',{subscribers:50,usage:5000})];
  const roster=await readCityExamples({communityGames,call:source(reviews)});
  const group=roster[0];
  assert.equal(group.id,'gauge-cat');assert.equal(group.title,category.title);
  assert.deepEqual(group.members.map(row=>row.id),['b','a','c']);
  assert.deepEqual(group.visits.map(v=>v.id),['community/b','community/a','community/c']);
  assert.equal(group.subscribers,null);assert.equal(group.featuredMember.id,'b');
  assert.equal(roster.length,4);
  const first=group.members.find(row=>row.id==='a').qualifiedBy[0];
  assert.equal(first.lens,'timely');assert.equal(first.sourceCount,1);assert(first.tied);assert.equal(first.rankedSubjects,5);
  assert.deepEqual(first.references,['one']);
  assert.deepEqual(group.members.find(row=>row.id==='c').qualifiedBy.map(q=>q.lens),['timeless']);
});

test('an unreachable best game or conflicting cited scores cannot qualify a runner-up',async()=>{
  const reviews=[review('one','c',2,1),review('two','unbuilt',4,3),review('a','conflict',4,4,'ref'),review('b','conflict',1,2,'ref')];
  const roster=await readCityExamples({call:source(reviews),communityGames:[published('c','Third'),published('conflict','Conflicting')]});
  assert.deepEqual(roster,authoredCityExamples());
});

test('a paid display title cannot claim another game’s evidence and device activity cannot set shared standings',async()=>{
  const reviews=[review('one','real',4,4)];
  const opts={communityGames:[published('pretender','Real'),published('real','Shared city')]};
  assert.deepEqual(await readCityExamples({...opts,call:source(reviews,'device')}),authoredCityExamples());
  const roster=await readCityExamples({...opts,call:source(reviews)});
  assert(roster.some(row=>row.id==='real'));assert(!roster.some(row=>row.id==='pretender'));
  assert.equal(roster.find(row=>row.id==='real').subscribers,null);
});

test('changed Gauge scope or incomplete evidence cannot publish a partial selection',async()=>{
  const reviews=[review('one','real',4,4)];const call=source(reviews);
  const opts={communityGames:[published('real','Real')],getScope:()=>'shared'};
  await assert.rejects(readCityExamples({...opts,call:async p=>p.type==='evidence'?{...(await call(p)),scope:'device'}:call(p)}),/connection changed/);
  await assert.rejects(readCityExamples({...opts,call:async p=>p.type==='evidence'?{...(await call(p)),total:2}:call(p)}),/Incomplete/);
});

test('only positively supported winning definitions confer eligibility, including ties across definitions',async()=>{
  const definitions=[category,{...category,id:'joint',title:'Connected routes'},
    {...category,id:'runner',rank:3,selected:false,supporters:1},
    {...category,id:'empty',rank:null,selected:false,supporters:0}];
  const reviews=['cat','joint','runner','empty'].map(id=>({...review('review-'+id,id,4,4),categoryId:id}));
  const communityGames=reviews.map(r=>published(r.categoryId,r.categoryId));
  const roster=await readCityExamples({call:source(reviews,'shared',definitions),communityGames});
  assert.deepEqual(roster.filter(r=>r.scope==='shared').map(r=>r.id),['cat','joint']);
  assert.equal(roster.find(r=>r.id==='joint').qualifiedBy[0].categorySupporters,3);
});

test('two editions sharing a declared series produce one compilation and retain every playable excerpt',async()=>{
  const reviews=[review('a','edition-a',4,4),review('b','edition-b',4,4)];
  const details={seriesId:'one-series',series:'One series'};
  const games=[published('edition-a','First edition',{...details,usage:3}),published('edition-b','Later edition',details)];
  const roster=await readCityExamples({call:source(reviews),communityGames:games});
  const series=roster.find(r=>r.id==='one-series');
  assert.equal(series.kind,'series-compilation');assert.equal(series.title,'One series');
  assert.equal(series.members.length,2);assert.equal(series.visits.length,2);
  assert.equal(series.usage,null);assert.equal(series.featuredMember.usage,3);
  assert.equal(roster.filter(row=>row.scope==='shared').length,1);
  assert.equal(roster.find(row=>row.id==='hollow-soul').visits.length,3);
});

test('ledger reads rank actual subscriptions first, preserve reported zero, and leave missing totals unknown',async()=>{
  const rows=await readCityExamples({readAttention:async ids=>{
    assert(ids.includes('hollow-soul'));
    return new Map([['hollow-soul',{subscribers:1,usage:0,subscribed:true}],['halo',{subscribers:0,usage:50,subscribed:false}]]);
  }});
  assert.deepEqual(rows.map(row=>row.id),['hollow-soul','halo','dark-souls']);
  assert.equal(rows[0].subscribed,true);assert.equal(rows[0].usage,0);assert.equal(rows[1].subscribers,0);
  assert.equal(rows[2].subscribers,null);assert.equal(rows[2].usage,null);
});

test('the standalone device Gauge can qualify a playable map through actual subscriptions and cited practice reviews',async()=>{
  const device={},call=createLocalAxiom(device);
  const map={id:'local-courtyard',title:'Courtyard sprint',destination:'workshop/local-courtyard'};
  const roster=()=>readCityExamples({call,communityGames:[map],getScope:()=>'device'});
  const write=(type,fields)=>call({type,id:crypto.randomUUID(),...fields});
  try{
    assert.deepEqual(await roster(),authoredCityExamples());
    await write('view',{targetId:'sample-replayability'});
    await write('subscribe',{targetId:'sample-replayability'});
    assert.deepEqual(await roster(),authoredCityExamples());
    await write('review',{categoryId:'sample-replayability',subject:'museum:game/local-courtyard',
      title:'Two playable returns',description:'The second lap uses a shorter return route.',timely:4,timeless:null,
      source:{outlet:'Local playtest',reference:'local-test/route-observation-1'}});
    const placed=(await roster()).find(row=>row.id===map.id);
    assert.equal(placed.scope,'device');assert.equal(placed.destination,map.destination);
    assert.equal(placed.qualifiedBy[0].sampleDefinition,true);assert.match(placed.basis,/Device practice/);
    assert(!placed.qualifiedBy.some(b=>b.scope==='shared'));
    const other=createLocalAxiom({});
    try{assert.deepEqual(await readCityExamples({call:other,communityGames:[map]}),authoredCityExamples());}
    finally{other.close();}
  }finally{call.close();}
});

test('sample review fixtures cannot elect a practice game and authentic eligible local definitions remain scoped',async()=>{
  const fixtures=[{...review('fixture','demo',4,4),sample:true},{...review('observed','recorded',2,2),sample:false}];
  const communityGames=[published('demo','Demo'),published('recorded','Recorded')];
  const found=await readCityExamples({call:source(fixtures,'device',[{...category,sample:false}]),communityGames});
  assert(!found.some(row=>row.id==='demo'));assert.equal(found[0].id,'recorded');assert.equal(found[0].scope,'device');
  assert.equal(found[0].qualifiedBy[0].sampleDefinition,false);
});
