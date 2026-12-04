import test from 'node:test';
import assert from 'node:assert/strict';
import {createFgptPanel} from '../plate/fgpt-panel.js';

// Exercise the real form, buttons and network boundaries on a hosted Node runner.
class Element {
  constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.value='';this.text='';}
  set textContent(value){this.text=String(value);this.children=[];}
  get textContent(){return this.text+this.children.map(e=>e.textContent).join('');}
  setAttribute(key,value){this[key]=value;}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.text='';this.children=nodes;}
  add(option,index=this.children.length){
    this.children.splice(index,0,option);
    if(!this.value)this.value=option.value;
  }
  get options(){return this.children;}
  get valueAsNumber(){return Number(this.value);}
  get disabled(){return this.isDisabled;}
  set disabled(value){
    this.isDisabled=value;
    if(!value){this.onEnabled?.();this.onEnabled=null;}
  }
  whenEnabled(){
    return this.disabled ? new Promise(resolve=>{this.onEnabled=resolve;}) : Promise.resolve();
  }
  querySelector(selector){
    assert.equal(selector,'[data-review]');
    return Array.from(this.walk()).find(node=>node.dataset.review==='true')??null;
  }
  *walk(){for(const child of this.children){yield child;yield* child.walk();}}
}
function installPanelEnvironment(t,fetch){
  const globals={document:{createElement:tag=>new Element(tag)},window:{},Option:class extends Element{
    constructor(text,value){super('option');this.textContent=text;this.value=value;}
  },fetch};
  for(const [key,value] of Object.entries(globals)){
    const prior=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>{if(prior)Object.defineProperty(globalThis,key,prior);else delete globalThis[key];});
  }
}

test('an unavailable companion preserves readable receipts and requires a ready host for new turns and retries',{timeout:5000},async t=>{
  const root=new Element('section'),requests=[];
  const saved={id:'saved',mode:'direct',status:'accepted',answer:'Previously recorded answer',calls:1,latencyMs:1};
  const pending={id:'resume',mode:'selector',prompt:'Interrupted turn',context:{}};
  const history=[{...saved,prompt:'Saved question'}];
  let stateResponse=()=>new Response('Site page',{status:404,headers:{'Content-Type':'text/html'}});
  installPanelEnvironment(t,async(path,options)=>{
    requests.push([path,options.method??'GET']);
    assert.equal(options.credentials,'same-origin');
    if(path==='/api/fgpt/state')return stateResponse();
    if(path==='/api/fgpt/receipt?id=saved')return Response.json({turn:{receipt:saved,request:{prompt:'Saved question'},outcomes:[]}});
    throw Error('Unexpected companion request '+path);
  });
  const panel=createFgptPanel(root,{localCourt:()=>false,scene:()=>({renderer:'Canvas'}),
    world:{waitRooms:{state:()=>({canSpeak:true})}}});
  t.after(panel.close);
  const find=(tag,text)=>[...root.walk()].find(node=>node.tag===tag && (!text || node.text===text));
  const run=find('button','Run turn'),refresh=find('button','Refresh arena');
  const status=[...root.walk()].find(node=>node.role==='status');
  const reload=async response=>{stateResponse=response;refresh.onclick();await refresh.whenEnabled();};
  const state=(configured,extra={})=>()=>Response.json({configured,last:saved,history,...extra});
  await refresh.whenEnabled();
  assert.match(status.textContent,/companion API is unavailable at this title/);
  assert.match(status.textContent,/Play with Frankenstein GPT\.cmd/);
  assert.equal(run.disabled,true);
  await reload(state(false));
  assert.match(status.textContent,/local World host has no inference provider/);
  assert.match(status.textContent,/Close any running local World launcher.*Play with Frankenstein GPT\.cmd/);
  assert.equal(run.disabled,true);
  await reload(state(true));
  assert.equal(run.disabled,false);
  await reload(()=>{throw new TypeError('Failed to fetch');});
  assert.match(status.textContent,/could not be reached.*Refresh arena/);
  assert.equal(run.disabled,true);
  assert.match(root.textContent,/Previously recorded answer/);
  find('textarea').value='Attempt while disconnected';
  find('form').onsubmit({preventDefault(){}});
  await reload(state(true,{pending,last:null}));
  assert.equal(find('button','Retry this turn').disabled,false);
  await reload(()=>new Response('Site page',{status:404}));
  assert.equal(find('button','Retry this turn').disabled,true);
  find('button','Retry this turn').onclick();
  await reload(state(false,{pending,last:null}));
  assert.equal(find('button','Retry this turn').disabled,true);
  find('button','Retry this turn').onclick();
  const picker=find('label','Recent turns').children[0];
  picker.value='saved';picker.onchange();await refresh.whenEnabled();
  assert.match(root.textContent,/Previously recorded answer/);
  await reload(state(true,{pending,last:null}));
  assert.equal(find('button','Retry this turn').disabled,false);
  assert.equal(run.disabled,true);
  assert.deepEqual(requests,[
    ...Array.from({length:7},()=>['/api/fgpt/state','GET']),
    ['/api/fgpt/receipt?id=saved','GET'],['/api/fgpt/state','GET']
  ]);
});

test('an arena turn pairs the prompt, keeps sharing explicit, and records the paid referee result alongside the player rating',{timeout:5000},async t=>{
  const root=new Element('section'),calls=[];
  let packet;
  const last={id:'older',mode:'direct',status:'accepted',answer:'Older reply',calls:2,latencyMs:15,promptId:'direct'};
  const older={id:'older',receipt:last,request:{prompt:'Older question'},outcomes:[],pairs:[]};
  installPanelEnvironment(t,async(path,opts)=>{
    calls.push([path,opts.body&&JSON.parse(opts.body)]);
    const body=opts.body&&JSON.parse(opts.body);
    if(path.endsWith('/state'))return Response.json({configured:true,stats:[],last,lastRequest:older.request,
      history:[{...last,prompt:'Older question'}],outcomes:[],speech:false,provider:'Test provider'});
    if(path.endsWith('/turn')){
      packet=body;
      const contract=body.context.answerContract;
      const matched=contract?.field==='waitForMe.queue.position';
      const result=contract?{answer:matched?'2.':null,answerCheck:{matched,field:contract.field,suffix:contract.suffix},status:matched?'accepted':'rejected'}:
        {answer:'Check the assignment.',proposal:{kind:'identify-owner',bot:1,human:4},presentation:'action-receipt-v1'};
      return Response.json({receipt:{...last,id:body.id,mode:body.mode,...result},request:body,stats:[]});
    }
    if(path.endsWith('/outcome'))return Response.json({outcome:body.outcome,stats:[]});
    if(path.endsWith('receipt?id=older'))return Response.json({turn:older});
    if(path.endsWith('receipt?id='+packet?.id))return Response.json({turn:{actionRationale:'The trace suggests this owner.',pairs:[]}});
    throw Error('Unexpected API route '+path);
  });
  const world={live:()=>false,waitRooms:{state:()=>({currentId:null,canSpeak:true})},speak:entry=>{calls.push(['speak',entry]);return true;}};
  const sandbox={housing:{canAdvance:true},population:{counts:()=>({nearbyBots:[1]}),economy:()=>({credits:8,locked:2}),
    briefing:()=>({clue:'Assignment register 1 of 10',trace:'',fee:2}),
    transact:async(...args)=>{calls.push(['settle',args]);return {n:2,confirmed:false,credits:-2,locked:0};}}};
  const reviews=[],category={id:'arena-study',title:'Courtyard comparison'};
  const panel=createFgptPanel(root,{world,sandbox,localCourt:()=>!world.live(),scene:()=>({map:'courtyard',renderer:'integrated',gpuPreference:'low-power'}),
    gaugeScope:()=>'device',callGauge:async()=>({categories:[category]}),gauge:{editSubmission:draft=>reviews.push(draft)}});
  t.after(panel.close);
  const find=(tag,label)=>Array.from(root.walk()).find(e=>e.tag===tag && (!label || e.text===label));
  const until=async fn=>{
    await find('button','Refresh arena').whenEnabled();
    assert.ok(fn());
  };
  await until(()=>find('button','Run turn').disabled===false);
  find('textarea').value='Which assignment should I test?';
  find('input').checked=true;
  find('form').onsubmit({preventDefault(){}});
  await until(()=>root.textContent.includes('Check the assignment.'));
  assert.equal(packet.mode,'selector');
  assert.equal(Object.hasOwn(packet.context,'answerContract'),false);
  assert.deepEqual(packet.context.investigation,{bot:1,clue:'Assignment register 1 of 10',trace:'',fee:2});
  assert.deepEqual(packet.context.economy,{scope:'device',credits:8,locked:2});
  assert.deepEqual(calls.map(c=>c[0]),['/api/fgpt/state','/api/fgpt/turn']);
  assert.ok(root.textContent.includes('Game-rendered proposal'));
  const panelEvidence=Array.from(root.walk()).find(e=>e.tag==='details' && e.children[0].text==='Turn evidence');
  panelEvidence.open=true;await panelEvidence.ontoggle();
  assert.ok(panelEvidence.textContent.includes('Raw model rationaleThe trace suggests this owner.'));
  find('button','Mark useful').onclick();
  await until(()=>root.textContent.includes('Your rating · useful'));
  find('button','Test B0002 → H005 for 2 sandbox credits').onclick();
  await until(()=>root.textContent.includes('Device referee #2'));
  assert.deepEqual(calls.find(c=>c[0]==='settle')[1],[1,4,false,{id:packet.id,fee:2}]);
  assert.equal(calls.filter(c=>c[0]==='/api/fgpt/outcome').length,2);
  assert.ok(root.textContent.includes('Your rating · useful'));
  const openGaugeDraft=async()=>{
    find('button','Review in Axiom Gauge').onclick();
    await until(()=>find('button','Draft review'));
    find('button','Draft review').onclick();
    return reviews.at(-1);
  };
  const firstReview=await openGaugeDraft();
  assert.equal(firstReview.parent,category);
  assert.match(firstReview.title,/selector/);
  assert.match(firstReview.description,/Player rating · useful/);
  assert.match(firstReview.description,/Device referee #2/);
  assert.match(firstReview.description,/Role calls · 2/);
  assert.match(firstReview.description,/Provider time · 15 ms/);
  assert.doesNotMatch(firstReview.description,/Which assignment should I test/);
  find('button','Post reply to nearby Wait 4 Me').onclick();
  await until(()=>calls.some(c=>c[0]==='speak'));
  const history=find('label','Recent turns').children[0];
  history.value='older';history.onchange();
  await until(()=>root.textContent.includes('Older reply'));
  assert.ok(!root.textContent.includes('Latest exact-answer check'));
  assert.ok(!root.textContent.includes('Game-rendered proposal'));
  await t.test('a shared Wait 4 Me turn includes the player’s position and policies while keeping room and member identities private',async()=>{
    world.live=()=>true;
    const lobby={id:'private-lobby-id',name:'Private Lobby Name',admission:'open',speech:'owner',queuePosition:0};
    const target={id:'private-target-id',name:'Private Target Name',admission:'approval',canEnter:false,queueLength:3,queuePosition:2,
      queue:[{id:'private-peer-id',name:'Private Peer Name'},{id:'private-player-id',name:'Private Player Name'}]};
    world.waitRooms.state=()=>({currentId:lobby.id,currentRoom:lobby,canSpeak:false,rooms:[lobby,target],waitingFor:target.id});
    find('input').checked=false;
    find('label','Answer format').children[0].value='waitForMe.queue.position';
    find('textarea').value='Can I enter or speak?';
    find('form').onsubmit({preventDefault(){}});
    await until(()=>packet.prompt==='Can I enter or speak?' && root.textContent.includes('Latest exact-answer check · passed'));
    assert.deepEqual(packet.context.waitForMe,{scope:'shared',room:true,canSpeak:false,admission:'open',speechRule:'owner',
      queue:{position:2,length:3,admission:'approval',canEnter:false}});
    assert.deepEqual(packet.context.answerContract,{kind:'observed-integer',field:'waitForMe.queue.position',suffix:'.'});
    assert.doesNotMatch(JSON.stringify(packet),/private[- ](?:lobby|target|peer|player)/i);
    assert.equal(find('button','Post reply to nearby Wait 4 Me').disabled,true);
  });
  await t.test('spendable-balance format carries the live observation and format rule separately',async()=>{
    world.live=()=>false;
    find('label','Selection method').children[0].value='government';
    find('label','Answer format').children[0].value='economy.credits';
    find('textarea').value='Give my spendable balance.';
    find('form').onsubmit({preventDefault(){}});
    await until(()=>packet.prompt==='Give my spendable balance.');
    assert.deepEqual(packet.context.economy,{scope:'device',credits:8,locked:2});
    assert.deepEqual(packet.context.answerContract,{kind:'observed-integer',field:'economy.credits',suffix:' credits.'});
    assert.ok(root.textContent.includes('Latest exact-answer check · failed'));
    assert.equal(find('button','Post reply to nearby Wait 4 Me'),undefined);
    const failedReview=await openGaugeDraft();
    assert.equal(failedReview.subject,firstReview.subject);
    assert.equal(failedReview.parent,firstReview.parent);
    assert.match(failedReview.title,/government/);
    assert.match(failedReview.description,/Latest exact-answer check · economy.credits · failed/);
    assert.doesNotMatch(failedReview.description,/Player rating|Device referee/);
  });
});
