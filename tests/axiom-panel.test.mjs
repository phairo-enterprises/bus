import test from 'node:test';
import assert from 'node:assert/strict';
import {createAxiomPanel} from '../plate/axiom-panel.js';
import {createLocalAxiom} from '../plate/axiom-local.js';
import {activateAxiomWorld,axiomWorldPage,setAxiomWorldPage} from '../plate/axiom-world.js';
import {replayBytes} from '../axiom-gauge/custody.mjs';

// Only the panel's text, controls and callbacks are needed to exercise this route.
class Element {
  constructor(tag){this.tag=tag;this.children=[];this.value='';this.text='';}
  set textContent(value){this.text=String(value);this.children=[];}
  get textContent(){return this.text+this.children.map(child=>child.textContent).join('');}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.text='';this.children=nodes;}
  setAttribute(name,value){this[name]=value;}
  *descendants(){
    for(const child of this.children){yield child;yield* child.descendants();}
  }
}

function harness(t,reviewableGames){
  const previous=globalThis.document;
  globalThis.document={createElement:tag=>new Element(tag)};
  t.after(()=>{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;});
  const accounts=[createLocalAxiom({}),createLocalAxiom({})];
  t.after(()=>accounts.forEach(account=>account.close()));
  let identity=0,root,hold=null,opens=0;
  const packets=[];
  const panel=createAxiomPanel({
    reviewableGames,
    async call(packet){
      const actor=identity;packets.push({actor,...packet});
      const result=await accounts[actor](packet);
      if(hold && hold.type===packet.type && hold.actor===actor){
        const {arrival,pause}=hold;hold=null;arrival.resolve();await pause.promise;
      }
      return result;
    },
    getScope:()=>accounts[identity],
    setBoard:setAxiomWorldPage,
    open:node=>{root=node;opens++;},
    returnToWorld(){}
  });
  function pick(station){
    const selected=activateAxiomWorld('axiom-world/'+station);
    assert.ok(selected,station+' should be pickable');
    if(selected.type!=='page')panel.show(selected.type==='entry'?selected.id:undefined);
  }
  const boardRow=label=>axiomWorldPage().items.findIndex(row=>row.label===label);
  function click(label){
    const node=[...root.descendants()].find(el=>el.tag==='button' && el.textContent===label);
    assert.ok(node,'Missing button '+label+' in '+root.textContent);
    assert.ok(!node.disabled,label+' should be available');return node.onclick();
  }
  function publish(values){
    const form=[...root.descendants()].find(el=>el.tag==='form');
    assert.ok(form,'Publication form should be open');
    for(const [label,value] of Object.entries(values)){
      const field=form.children.find(el=>el.tag==='label' && el.text===label);
      assert.ok(field,'Missing field '+label);field.children[0].value=value;
    }
    form.onsubmit({preventDefault(){}});
  }
  return {accounts,packets,panel,pick,click,publish,boardRow,get root(){return root;},get opens(){return opens;},
    switchAccount(){identity=1;panel.syncScope();},
    pause(type){
      const arrival=Promise.withResolvers(),pause=Promise.withResolvers();hold={type,actor:identity,arrival,pause};
      return {arrived:arrival.promise,resume:pause.resolve};
    },
    until:check=>t.waitFor(()=>assert.ok(check()),{interval:5,timeout:2000})
  };
}

test('a museum draft preserves the selected subject and publishes only after confirmation',async t=>{
  const f=harness(t),api=f.accounts[0];
  let returns=0;
  const back=()=>returns++;
  f.panel.editSubmission({parent:null,subject:'museum:function/linked-route',title:'Traverse linked places',
    description:'Cross connected spaces to reach a landmark.'},back);
  assert.equal((await api({type:'history'})).records.length,0);
  f.publish({});
  await f.until(()=>axiomWorldPage().title==='Traverse linked places');
  const {categories}=await api({type:'summary'}),parent=categories.find(row=>row.subject==='museum:function/linked-route');
  assert.ok(parent);
  f.panel.editSubmission({parent,subject:'museum:game/halo'},back);
  f.publish({'Review title':'Island routes','Review and evidence':'Two paths reach the installation.',
    'Timely · current usefulness':'0'});
  await f.until(()=>axiomWorldPage().title==='Island routes');
  const {reviews}=await api({type:'summary'}),review=reviews.find(row=>row.subject==='museum:game/halo');
  assert.equal(review.categoryId,parent.id);
  await f.panel.openSubmission(review.id,back);
  assert.ok(f.root.textContent.includes('Two paths reach the installation.'));
  await f.click('Back to museum assessments');
  assert.equal(returns,1);
});

test('a published plate is discoverable by title and reviewed under its immutable ID',async t=>{
  const f=harness(t,()=>[{id:'plate-7',title:'Canyon Express'}]),api=f.accounts[0];
  const parent=(await api({type:'summary'})).categories[0];
  f.panel.editSubmission({parent},()=>{});
  const choices=[...f.root.descendants()].find(node=>node.tag==='datalist');
  const [game]=choices.children;
  assert.equal(game.textContent,'Canyon Express');
  assert.equal(game.value,'museum:game/plate-7');
  f.publish({'Work being reviewed':game.value,'Review title':'Canyon route','Review and evidence':'Played the published ramp.'});
  await f.until(()=>axiomWorldPage().title==='Canyon route');
  assert.equal((await api({type:'summary'})).reviews[0].subject,'museum:game/plate-7');
});

test('physical selection records a free view, covers its measured cost, and exposes the matching contribution receipt',async t=>{
  const f=harness(t),api=f.accounts[0];
  const initial=await api({type:'summary'}),item=initial.categories[0];
  f.panel.syncScope();
  await f.until(()=>f.boardRow(item.title)>=0);
  assert.equal(f.opens,0);
  assert.equal((await api({type:'history'})).records.length,0);
  f.pick('slot/'+f.boardRow(item.title));
  await f.until(()=>axiomWorldPage().title===item.title);
  const summary=await api({type:'summary'}),observed=await api({type:'inspect',targetId:item.id});
  const cost=replayBytes(observed.entry).byteLength;
  assert.equal(summary.viewer.available,initial.viewer.available);
  assert.equal(summary.viewer.redirectable,cost);
  assert.equal(observed.entry.unsubscribedViews,1);
  await f.click('Subscribe · '+cost+' payload bytes');
  const details=await api({type:'inspect',targetId:item.id});
  assert.equal(details.entry.supporters,1);
  assert.equal(details.entry.unsubscribedViews,0);
  assert.equal((await api({type:'summary'})).viewer.available,initial.viewer.available-cost);
  const calls=f.packets.length,opens=f.opens;
  f.pick('next');
  assert.equal(f.opens,opens);
  assert.equal(f.packets.length,calls);
  const ledger=f.boardRow('Contribution receipts');
  assert.ok(ledger>=0);f.pick('slot/'+ledger);
  await f.until(()=>f.boardRow('Viewing cost covered')>=0);
  const paid=details.contributions.find(record=>record.kind==='view-cost-covered');
  f.pick('slot/'+f.boardRow('Viewing cost covered'));
  assert.ok(f.root.textContent.includes(paid.receipt));
  assert.ok(f.root.textContent.includes(cost+' payload bytes'));
  assert.equal((await api({type:'history'})).records.length,2);
});

test('category and review forms publish through the viewer account, including an explicit zero and an unknown rating',async t=>{
  const f=harness(t),api=f.accounts[0];
  f.panel.syncScope();
  await f.until(()=>f.boardRow('Submit a category')>=0);
  f.pick('slot/'+f.boardRow('Submit a category'));
  f.publish({'Comparison subject':'Video games','Category name':'Split-screen setup','What qualifies for this category?':'Compare time to a shared session.'});
  await f.until(()=>axiomWorldPage().title==='Split-screen setup');
  await f.click('Submit a review');
  f.publish({'Work being reviewed':'World Test','Review title':'Second-seat discovery','Review and evidence':'Both seats appeared after selecting Play.',
    'Source or outlet (optional)':'Test journal','Original review reference (optional)':'Original review 41',
    'Timely · current usefulness':'0','Timeless · lasting value':''});
  await f.until(()=>axiomWorldPage().title==='Second-seat discovery');
  const snapshot=await api({type:'summary'}),category=snapshot.categories.find(item=>item.title==='Split-screen setup');
  const reviewId=snapshot.reviews.find(item=>item.title==='Second-seat discovery').id;
  const {entry:review}=await api({type:'inspect',targetId:reviewId});
  assert.equal(review.categoryId,category.id);assert.equal(review.timely,0);assert.equal(review.timeless,null);
  assert.equal(category.views,0);assert.equal(category.supporters,0);
  assert.equal(axiomWorldPage().items.find(row=>row.label==='Timely').value,'0 / 4');
  assert.equal(axiomWorldPage().items.find(row=>row.label==='Timeless').value,'Unknown');
  await f.click('Compare cited reviews');
  assert.equal(axiomWorldPage().title,'Cited reviews · World Test');
  assert.equal(axiomWorldPage().items.find(row=>row.label==='Timely').value,'0 / 4');
  assert.ok(axiomWorldPage().items.some(row=>row.label==='Test journal' && row.value==='Original review 41'));
  f.pick('slot/'+f.boardRow('Test journal'));
  await f.until(()=>axiomWorldPage().title===review.title);
  assert.ok(f.root.textContent.includes('Source · Test journal · Original review 41'));
});

test('private receipt history stays in its account, including an older read completing after a scope change',async t=>{
  const f=harness(t),api=f.accounts[0];
  const submitted=await api({type:'category',id:crypto.randomUUID(),subject:'Private scope test',title:'First catalogue category',description:'First account record.'});
  const hash=submitted.proof.hash;
  f.panel.syncScope();
  await f.until(()=>f.boardRow('First catalogue category')>=0);
  f.pick('home');
  await f.until(()=>f.root?.textContent.includes('Private receipt history'));
  await f.click('Private receipt history');
  assert.ok(f.root.textContent.includes(hash),'own hash must be visible in history');
  assert.ok(!JSON.stringify(axiomWorldPage()).includes(hash),'private history should not reach a public object');
  const pending=f.pause('history');
  const oldRead=f.panel.refresh();
  await pending.arrived;
  f.switchAccount();pending.resume();await oldRead;
  await f.until(()=>f.boardRow('Accessibility')>=0);
  assert.ok(!f.root.textContent.includes(hash));
  assert.ok(!JSON.stringify(axiomWorldPage()).includes('First catalogue category'));
  await f.click('Private receipt history');
  assert.ok(f.root.textContent.includes('No receipts recorded.'));
  assert.ok(!f.root.textContent.includes(hash));
});
