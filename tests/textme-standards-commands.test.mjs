import test,{afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory,IDBObjectStore} from 'fake-indexeddb';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {workRecordApps} from '../plate/work-record-commands.js';
import {decodeTextMe} from '../plate/textme-records.js';
import {readTextmeRegister,textmeStandards,writeTextmeRegister} from '../plate/textme-standards.js';

const candidate={kind:'protocol',id:'local-fixture',version:'v2',name:'Local fixture',proof:'EoP/fixture'};
const fields={support:false,trial:'unreported',evidence:''};
const device=(indexedDB=new IDBFactory())=>Object.assign(new EventTarget(),{indexedDB});
const file=text=>new File([text],'local-fixture.txt');

test('concurrent profile edits, stale retries, bad signatures and aborted writes preserve the committed ballot',async t=>{
  const first=device(),a=textmeStandards(first),b=textmeStandards(device(first.indexedDB));
  const c=await a.nominate(candidate);
  const v1=await a.saveBallot(c,0,fields);
  const old=file(await a.exportRegister());
  const edits=await Promise.allSettled([
    a.saveBallot(c,1,{...fields,support:true}),
    b.saveBallot(c,1,{...fields,trial:'failure',evidence:'EoP/fixture-failure'})
  ]);
  assert.equal(edits.filter(r=>r.status==='fulfilled').length,1);
  assert.match(edits.find(r=>r.status==='rejected').reason.message,/Ballot changed/);
  const second=(await b.review(c)).local;
  assert.equal(second.voter,v1.voter);
  assert.equal(second.revision,2);
  const latest=await b.saveBallot(c,2,fields);
  await assert.rejects(a.saveBallot(c,1,{...fields,support:true}),/Ballot changed/);
  const retained=await a.read();
  assert.deepEqual(retained.ballots,[latest]);
  assert.deepEqual(await b.importRegister(old),retained);
  const forged=writeTextmeRegister({...retained,candidates:[c,{...c,id:'bad-fixture'}],
    ballots:[{...latest,support:true}]});
  await assert.rejects(a.importRegister(file(forged)),/signature/);
  await assert.rejects(a.nominate({...c,proof:'Conflict'}),/Conflicting nomination/);
  await assert.rejects(a.saveBallot(c,3,{...fields,trial:'success'}),/reference/);
  assert.deepEqual(await a.read(),retained);
  let changes=0;
  first.addEventListener('textme-standards-change',()=>changes++);
  const put=IDBObjectStore.prototype.put;
  t.mock.method(IDBObjectStore.prototype,'put',function(...args){
    const request=put.apply(this,args);
    request.addEventListener('success',()=>this.transaction.abort());
    return request;
  });
  await assert.rejects(a.saveBallot(c,3,{...fields,support:true}),/could not be saved/);
  assert.equal(changes,0);
  assert.deepEqual(await b.read(),retained);
});

// Exercise the regular work-record entrance with disposable device profiles.
const previous={window:globalThis.window,document:globalThis.document};
afterEach(()=>Object.assign(globalThis,previous));
function keyboard(indexedDB,world) {
  const browser=device(indexedDB),messages=[];
  let page,accept,download,picker;
  const doc={createElement:tag=>Object.assign(new EventTarget(),{
    append(){},remove(){},setAttribute(){},select(){},
    click(){
      if(tag==='input')picker=this;
      else if(tag==='a')download=new File([this.href],this.download);
    }
  })};
  Object.assign(browser,{document:doc,URL:{createObjectURL:blob=>blob,revokeObjectURL(){}},setTimeout:fn=>fn()});
  Object.assign(globalThis,{window:browser,document:doc});
  const deck={
    get pageId(){return page?.id;},
    openPage(next){page?.onClose();page=next;},
    openField(field,cancel,submit){accept=submit;},
    openApps(){page?.onClose();page=null;}
  };
  const toast=msg=>messages.push(msg);
  const feature=createFeatureKeyboard({ownerDocument:doc,append(){}},()=>deck,toast);
  const open=()=>workRecordApps({...feature.begin('TextMe'),toast,world}).find(app=>app.id==='textme').run();
  const press=id=>{
    const action=page.items.find(item=>item.id===id);
    assert.ok(action,'Missing '+id+' on '+page.id+' · '+messages);
    return action.run();
  };
  function enter(id,value){
    press(id);assert.equal(page.id,'feature-text-entry');
    page.field.value=value;return accept();
  }
  open();
  return {browser,open,press,enter,messages,back:()=>page.back(),get page(){return page;},get download(){return download;},
    select(input){press('import');picker.files=[input];return picker.onchange();}};
}

test('TextMe nomination, separate Gauge phases and revision survive exchange and explicit device invoice selection',async()=>{
  const ui=keyboard(),{press,enter,back}=ui,records=textmeStandards(ui.browser);
  // A more popular, same-name nomination must never become the default invoice reference.
  const sibling=await records.nominate({...candidate,version:'v1'});
  await records.saveBallot(sibling,0,{...fields,support:true});
  press('competition');press('nominate');press('protocol');
  for(const id of ['name','id','version','proof'])enter(id,candidate[id]);
  await press('save');
  assert.match(ui.page.description,/EoP\/fixture/);
  press('ballot');press('timely');enter('objective','Local review');enter('assumptions','Offline fixture');
  press('interface');press('score-0');enter('rationale','Local result');press('refs');
  enter('add','EoP/draft');enter('edit-0','EoP/demo');press('done');press('done');
  press('programming');press('na');enter('rationale','Outside fixture scope');press('done');press('apply');
  press('timeless');enter('objective','Future review');press('apply');await press('sign');
  const initial=(await records.review(candidate)).local;
  assert.equal(initial.trial,'unreported');
  assert.equal(initial.support,false);
  assert.equal(initial.participantGauge.timely.assumptions,'Offline fixture');
  assert.equal(initial.participantGauge.timely.criteria[0].value,0);
  assert.deepEqual(initial.participantGauge.timely.criteria.map(c=>c.state),['scored','unknown','na','unknown']);
  assert.equal(initial.participantGauge.timeless.objective,'Future review');
  press('ballot');press('trial');press('success');enter('evidence','EoP/trial');press('done');await press('sign');
  press('report-0');
  assert.match(ui.page.description,/EoP\/demo/);assert.match(ui.page.description,/Future review/);
  back();back();await press('standings');press('protocol');enter('size','1');
  assert.match(ui.page.description,/v1/);assert.doesNotMatch(ui.page.description,/v2/);
  press('usability');assert.match(ui.page.description,/v2/);assert.doesNotMatch(ui.page.description,/v1/);
  press('software');assert.match(ui.page.description,/No observations/);
  back();await press('export');
  const source=await ui.download.text(),verified=await readTextmeRegister(source);
  assert.doesNotMatch(source,/privateKey|identity"/);
  assert.equal(verified.ballots[1].revision,2);
  assert.equal(verified.ballots[1].support,false);
  assert.deepEqual(verified.ballots[1].participantGauge,initial.participantGauge);
  const portable=keyboard();
  portable.press('competition');
  await portable.select(ui.download);await portable.select(ui.download);
  const imported=textmeStandards(portable.browser);
  assert.deepEqual(await imported.read(),verified);
  assert.equal((await imported.review(candidate)).local,undefined);
  portable.back();portable.press('draft');
  for(const [id,value] of Object.entries({issuer:'Local fixture',recipient:'Test',description:'Test only',amount:'1',unit:'unit'}))
    portable.enter(id,value);
  await portable.press('standards');
  assert.match(portable.page.description,/Use protocol · local-fixture · v2/);
  portable.press('competition');await portable.back();
  portable.press('standard-1');await portable.press('save');
  const invoice=decodeTextMe(portable.page.content.textContent);
  const fresh=keyboard(portable.browser.indexedDB);
  await fresh.press('device');await fresh.press(invoice.id);
  const reopened=decodeTextMe(fresh.page.content.textContent);
  assert.deepEqual(reopened.standards,[{kind:'protocol',id:candidate.id,version:'v2'}]);
  assert.deepEqual([...ui.messages,...portable.messages,...fresh.messages],[]);
});

test('returning to the same keyboard page invalidates reads, exports, late imports and invoice selector callbacks',async()=>{
  const shared=Promise.withResolvers();
  const ui=keyboard(undefined,{live:()=>true,workRecord:()=>shared.promise}),{press,back}=ui;
  const mailbox=press('mail'),people=press('compose');
  press('competition');
  const list=press('candidates'),download=press('export');
  const pending=Promise.withResolvers();
  const merge=ui.select({name:'fixture.txt',size:100,text:()=>pending.promise});
  back();press('competition');
  const next=ui.page;
  shared.resolve({records:[],contacts:[]});
  pending.resolve(writeTextmeRegister({schema:'textme.standards.v1',candidates:[candidate],ballots:[]}));
  await Promise.all([list,download,merge,mailbox,people]);
  assert.equal(ui.page,next);assert.equal(ui.download,undefined);
  back();press('draft');const selector=press('standards');back();press('draft');
  const replacement=ui.page;
  await selector;assert.equal(ui.page,replacement);
  assert.deepEqual(ui.messages,[]);
});

test('Sign captures the displayed phases even when a later draft changes during key lookup',async()=>{
  const ui=keyboard(),{press,enter}=ui,records=textmeStandards(ui.browser);
  await records.nominate(candidate);
  press('competition');await press('candidates');await press('candidate-0');press('ballot');
  for(const phase of ['timely','timeless']){
    press(phase);enter('objective','Fixture '+phase);press('apply');
  }
  const pending=press('sign');
  press('timeless');press('remove');
  const next=ui.page;
  await pending;
  assert.equal(ui.page,next);
  const saved=(await records.review(candidate)).local;
  assert.equal(saved.participantGauge.timeless.objective,'Fixture timeless');
  await press('sign');
  assert.match(ui.messages.pop(),/Ballot changed/);
  assert.deepEqual((await records.review(candidate)).local,saved);
});

test('withdrawing the last endorsement on a cutoff-tie page returns to visible standings',async()=>{
  const ui=keyboard(),{press}=ui,records=textmeStandards(ui.browser);
  for(let i=0;i<11;i++){
    const c=await records.nominate({...candidate,id:'fixture-'+i});
    await records.saveBallot(c,0,{...fields,support:true});
  }
  press('competition');await press('standings');press('next');await press('candidate-10');
  press('ballot');press('support');await press('sign');await ui.back();
  assert.equal(ui.page.id,'textme-standings');
  assert.equal(ui.page.items.filter(row=>row.id.startsWith('candidate-')).length,10);
});
