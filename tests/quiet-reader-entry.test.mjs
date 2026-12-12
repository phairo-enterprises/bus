import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {gameFunctions} from '../axiom-gauge/game-lexicon.js';
import {transactionPanel} from '../plate/transaction-panel.js';
import {museumAssessmentPanel} from '../plate/museum-assessments.js';
import {museumComparisonsPanel} from '../plate/museum-comparisons.js';
import {openSavedDrivePage} from '../plate/pass-app-trail-page.js';
import {openRenderingCaches} from '../plate/rendering-cache-commands.js';

const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const tex=(tag,textContent='')=>({tag,textContent,children:[],setAttribute(k,v){this[k]=v;},
  append(...nodes){this.children.push(...nodes);},replaceChildren(...nodes){this.children=nodes;},replaceWith(){}});
const button=(label,run)=>({...tex('button',label),run});
const list=(...children)=>({...tex('div'),children});

test('the Gauge checkpoint reader starts with an empty live status region',()=>{
  assert.match(read('axiom-gauge/index.html'),/<p\b[^>]*id="status"[^>]*role="status"[^>]*>\s*<\/p>/);
});

test('receipt navigation waits for storage and still reports an empty history',async t=>{
  const original=globalThis.document;
  globalThis.document={createElement:tex};
  t.after(()=>{if(original===undefined)delete globalThis.document;else globalThis.document=original;});
  const request={};
  const [status,,nav]=transactionPanel({indexedDB:{open:()=>request}}).children;
  assert.equal(status.role,'status');
  assert.equal(status.textContent,'');
  assert.ok(nav.children.every(b=>b.disabled));
  request.onblocked();
  await flush();
  assert.match(status.textContent,/No network transactions/);
  assert.equal(nav.children.at(-1).disabled,false);
});

for(const open of [museumAssessmentPanel,museumComparisonsPanel]){
  test(open.name+' retains authored context and recovery while the Gauge is pending',async()=>{
    const term=gameFunctions.find(f=>f.id==='linked-route');
    const category={type:'category',id:'test',title:'Connected places',subject:'museum:function/'+term.id};
    const read=Promise.withResolvers();
    const panel=open({term,category,tex,button,list,call:()=>read.promise,getScope:()=>'fixture'});
    const status=panel.children.find(n=>n.role==='status');
    assert.ok(panel.children.some(n=>n.textContent.includes(term.name)));
    assert.equal(status.textContent,'');
    read.reject(Error('Catalog unavailable'));
    await flush();
    assert.match(status.textContent,/Catalog unavailable/);
  });
}

test('a retained drive without a visit token keeps cancellation and exposes a range error',async()=>{
  let page;
  const ready=openSavedDrivePage({show:p=>{page=p;}},{replay:{trip:'test-trip',segment:1,next:2}},
    ()=>{},[],{offset:-1});
  assert.equal(page.id,'passapp-replay-loading');
  assert.equal(typeof page.onClose,'function');
  assert.ok(!page.description);
  await ready;
  assert.equal(page.id,'passapp-replay-error');
  assert.match(page.description,/outside the retained segment/);
  assert.equal(page.items[0].id,'retry');
});

test('the cache report keeps live measurements and distinguishes a failed disk read',async()=>{
  const read=Promise.withResolvers();
  let page;
  const ready=openRenderingCaches({show:p=>{page=p;},currentVisit:()=>()=>true,
    renderingCache:()=>({mapId:'test',current:()=>true,storage:{format:'test',inspect:()=>read.promise},
      panorama:{faces:1,residentPixels:40,archive:{entries:0,blobBytes:0}}})},()=>{});
  assert.match(page.description,/1 resident face/);
  assert.doesNotMatch(page.description,/Reading stored panorama/);
  read.reject(Error('Unavailable'));
  await ready;
  assert.match(page.description,/Stored panorama usage unknown/);
  assert.ok(!page.items.some(item=>item.id==='stored'));
});

test('wallet and city dialogs retain controls, verified balances and subscription gating',async()=>{
  const source=read('plate/plate-ui.js');
  const body=name=>source.match(new RegExp('^function '+name+'\\([^]*?^\\}','m'))[0];
  const wallet=Promise.withResolvers(),activity=Promise.withResolvers(),dialogs=new Map();
  const place={exampleId:'test',name:'Test',exampleActive:false};
  const {openGlobs,openCityCompilation}=runInNewContext(
    body('openGlobs')+'\n'+body('openCityCompilation')+'\n({openGlobs,openCityCompilation})',{
      tex,button,list,closeDialog(){},openDialog:(id,title,...nodes)=>dialogs.set(id,nodes),
      game:{getState:()=>({})},globPracticeFile:null,latestGlobSets:async()=>[],
      world:{live:()=>false,globEconomy:()=>wallet.promise,reachableCity:()=>false,exampleCandidates:[place]},
      citySource:()=>'fixture',cityAttention:{read:()=>activity.promise},cataloguedCityWorks:()=>[],archivePanel:()=>list()
    });
  openGlobs();openCityCompilation(place);
  const [,,balance,exchange]=dialogs.get('gravy-globs'),[counts,actions]=dialogs.get('landmark');
  assert.match(exchange.textContent,/Creator currencies/);
  const subscribe=actions.children.find(n=>n.textContent==='Subscribe');
  assert.equal(subscribe.disabled,true);
  assert.deepEqual([balance.textContent,counts.textContent],['','']);
  wallet.resolve({balance:3,completedSets:2,minedSets:1});
  activity.resolve(new Map([[place.exampleId,{subscribed:false,subscribers:7,usage:11}]]));
  await flush();
  assert.match(balance.textContent,/3 spendable Gravy Globs/);
  assert.match(counts.textContent,/7 subscribers · 11 plays/);
  assert.equal(subscribe.disabled,false);
});
