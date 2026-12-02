import test from 'node:test';
import assert from 'node:assert/strict';
import {readTextmeRegister,signTextmeBallot,textmeCandidate,textmeStandings,writeTextmeRegister} from '../plate/textme-standards.js';

const make=(n,kind='protocol')=>textmeCandidate({kind,id:'id-'+n,version:'1',name:'Standard '+n,proof:'EoP/rule-'+n});
const keys=()=>crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
const packet=(candidates,ballots)=>({schema:'textme.standards.v1',candidates,ballots});
const vote=(pair,candidate,revision,support,trial='unreported')=>signTextmeBallot(pair,
  {candidate,revision,support,trial,evidence:trial==='unreported'?'':'EoP/trial',gauge:null});

test('portable Markdown binds a ballot to its candidate and keeps the newest revision per signer',async()=>{
  const c=make(1),d=make(2,'software'),k=await keys(),first=await vote(k,c,1,true);
  const second=await vote(k,c,2,false,'failure');
  const verified=await readTextmeRegister(writeTextmeRegister(packet([c,d],[second,first,second])));
  assert.deepEqual(verified,packet([c,d],[second]));
  const altered={...first,support:false};
  await assert.rejects(readTextmeRegister(writeTextmeRegister(packet([c],[altered]))),/signature/);
  await assert.rejects(readTextmeRegister(writeTextmeRegister(packet([d],[first]))),/matching nomination/);
  const conflict=await vote(k,c,2,true,'failure');
  await assert.rejects(readTextmeRegister(writeTextmeRegister(packet([c],[second,conflict]))),/same key and revision/);
});
test('popularity and measured usability can select different finalists and preserve cutoff ties and unobserved candidates',async()=>{
  const [a,b,c,d]=[make('a'),make('b'),make('c','software'),make('d','software')];
  const [x,y]=await Promise.all([keys(),keys()]);
  const ballots=await Promise.all([vote(x,a,1,true,'failure'),vote(y,a,1,true),
    vote(x,b,1,true,'success'),vote(y,c,1,false,'success')]);
  const rows=packet([a,b,c,d],ballots);
  assert.deepEqual(textmeStandings(rows,'popularity',1).map(r=>r.candidate),[a]);
  assert.deepEqual(textmeStandings(rows,'usability',1).map(r=>r.candidate),[b,c]);
  assert.deepEqual(textmeStandings(rows,'usability',9,'protocol').map(r=>r.candidate),[b,a]);
  assert.deepEqual(textmeStandings(rows,'popularity',2,'software'),[]);
});
test('an unrelated Axiom Gauge assessment cannot be attached to a candidate',async()=>{
  const c=make(1);
  await assert.rejects(signTextmeBallot(await keys(),{candidate:c,revision:1,support:true,trial:'unreported',
    gauge:{program:'Hollow Soul',timely:{assessedVersion:'1'}}}),/must name this standard/);
});

test('participant Gauge ratings retain separate phases with evidence, N/A and unknowns through signed exchange',async()=>{
  const c=make(1),pair=await keys();
  const criteria=[
    {id:'interface',state:'scored',value:3,rationale:'Round-trip succeeded',evidence:['EoP/test-9']},
    {id:'functionality',state:'unknown',value:null,rationale:'',evidence:[]},
    {id:'programming',state:'na',value:null,rationale:'Review scoped to participants using the interface.',evidence:[]},
    {id:'connectivity',state:'scored',value:4,rationale:'Repeated offline exchange succeeded.',evidence:['EoP/offline-8']}
  ];
  const timely={objective:'Review invoice exchange today.',assumptions:'',criteria};
  const timeless={...timely,objective:'Assess the same version for future group trials.',criteria:criteria.map(v=>v.id==='functionality'?
    {...v,state:'scored',value:2,rationale:'Only partial coverage in the larger trial.',evidence:['EoP/large-6']}:v)};
  const raw={candidate:c,revision:1,support:true,trial:'unreported',gauge:null,participantGauge:{timely,timeless}};
  const ballot=await signTextmeBallot(pair,raw);
  const roundTrip=await readTextmeRegister(writeTextmeRegister(packet([c],[ballot])));
  const report=roundTrip.ballots[0].participantGauge;
  assert.equal(globalThis.AxiomGauge.lens(report.timely).mean,null);
  assert.equal(globalThis.AxiomGauge.lens(report.timeless).mean,3);
  assert.deepEqual(report.timely.criteria[0].evidence,['EoP/test-9']);
  assert.equal(report.timeless.assessedVersion,c.version);
  await assert.rejects(signTextmeBallot(pair,{...raw,participantGauge:{timely:{...timely,criteria:
    criteria.map(v=>({...v,evidence:[]}))}}}),/evidence/);
});
