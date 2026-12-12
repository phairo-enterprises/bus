import test from 'node:test';
import assert from 'node:assert/strict';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {openMovementMacros} from '../plate/movement-macro-commands.js';
import {newMovementMacro,playMovementMacro,readMovementMacro,movementMacros} from '../plate/movement-macro.js';
import {recordTutorialMacro,tutorialMacroRules} from '../plate/tutorial-macro.js';
import {MOVEMENT_COMPONENTS,PLATE_SCALE,compileMovement,spawnPlateBody,stepPlateBody} from '../plate/plate-movement.js';
import {nativeVariant} from '../plate/native-movement-trials.js';
import {nativeReplayIdentity} from '../plate/native-exact-replay.js';
import {openDevelopmentCommands} from '../plate/development-commands.js';

const steps=[['right',24],['wait',9],['jump',12],['dash-left',15],['teleport-forward',7]]
  .map(([action,ticks])=>({action,ticks}));
function fixture(records=new Map()){
  let page,field,submit,picker,download,source='gravy',fail=false,releases=0;
  const errors=[],jobs=new Map();
  const storage={get length(){return records.size;},key:i=>[...records.keys()][i],
    getItem:id=>records.get(id)??null,removeItem:id=>records.delete(id),setItem(id,text){if(fail)throw Error('Quota');records.set(id,text);}};
  const doc={createElement:tag=>Object.assign(new EventTarget(),{
    tag,style:{},children:[],setAttribute(){},remove(){},select(){},getContext:()=>null,
    append(...items){this.children.push(...items);},click(){if(tag==='input')picker=this;else download=this.href;}})};
  const deck={get pageId(){return field?null:page?.id;},get editingField(){return field;},
    openPage(next){page?.onClose();page=next;field=null;},openField(input,cancel,accept){field=input;submit=accept;},
    openApps(){page?.onClose();page=null;}};
  const feature=createFeatureKeyboard({ownerDocument:doc,append(){}},()=>deck,m=>errors.push(m));
  const ctx={...feature.begin('Macros'),game:{getMovementSource:()=>source},
    releaseInputs(){releases++;},toast:m=>errors.push(m)};
  const browser={document:doc,localStorage:storage,performance:{now:()=>0},
    requestAnimationFrame(fn){jobs.set(fn,fn);return fn;},cancelAnimationFrame:id=>jobs.delete(id),
    URL:{createObjectURL:blob=>blob,revokeObjectURL(){}},setTimeout:fn=>fn()};
  openMovementMacros(ctx,deck.openApps,browser);
  const press=id=>{const item=page.items.find(item=>item.id===id);assert.ok(item,'Missing '+id+' on '+page.id);return item.run();};
  return {jobs,errors,records,storage,press,ctx,browser,close:deck.openApps,
    get field(){return field;},get submit(){return submit;},get picker(){return picker;},
    get page(){return page;},get releases(){return releases;},
    get download(){return download;},set source(value){source=value;},set fail(value){fail=value;},
    enter(text){field.value=String(text);submit();},
    add(action,ticks){press('add');press(action);this.enter(ticks);},
    upload(text){press('import');picker.files=[{size:2000,text:async()=>text}];return picker.onchange();}};
}

test('keyboard authors, saves, reopens, pauses, seeks and exports a bounded native practice sequence',async()=>{
  const f=fixture();
  f.press('create');f.enter('North loop');
  for(const {action,ticks} of steps)f.add(action,ticks);
  f.press('step-0');f.press('ticks');f.enter(361);
  assert.match(f.errors.pop(),/whole ticks/);
  f.enter(24);f.add('left',2);f.press('step-5');f.press('remove');
  f.press('save');
  const [row]=movementMacros(f.storage).list();
  assert.deepEqual(row.sequence,steps);
  assert.equal(row.name,'North loop');
  assert.deepEqual(playMovementMacro(row,'gravy'),recordTutorialMacro(steps,'gravy'));
  const g=fixture(f.records);
  g.press('choose');g.press('open-'+row.id);g.press('play');
  const [frame]=g.jobs.keys();g.jobs.delete(frame);frame(100);
  g.press('pause');assert.equal(g.jobs.size,0);
  assert.match(g.page.content.children[1].textContent,/Tick 12 \/ 67/);
  g.press('seek');g.enter(64);
  assert.match(g.page.content.children[1].textContent,/Tick 64 \/ 67 · Teleport forward/);
  g.press('resume');g.press('return');assert.equal(g.jobs.size,0);
  g.press('export');
  const text=await g.download.text(),h=fixture();
  assert.deepEqual(JSON.parse(text),row);
  await h.upload(text);await h.upload(text);
  assert.equal(h.records.size,1);assert.equal(h.jobs.size,0);
  h.press('play');h.close();assert.equal(h.jobs.size,0);
  assert.ok(h.releases>=2);
});

test('invalid imports, stale file reads, changed revisions and failed saves preserve prior data and working edits',async()=>{
  const f=fixture();
  f.press('create');f.enter('Test');f.add('wait',4);f.press('save');
  const [prior]=movementMacros(f.storage).list();
  f.press('step-0');f.press('action');f.press('right');
  f.fail=true;f.press('save');
  assert.match(f.errors.pop(),/save failed/);
  assert.deepEqual(movementMacros(f.storage).list(),[prior]);
  assert.match(f.page.description,/Unsaved draft[\s\S]*Step right/);
  await f.upload(JSON.stringify({...prior,sequence:[{action:'wait',ticks:0}]}));
  assert.match(f.errors.pop(),/whole ticks/);
  assert.match(f.page.description,/Step right/);
  for(const key of ['component','environment']){
    const damaged={...prior,[key]:{...prior[key],definition:'missing'}};
    assert.throws(()=>readMovementMacro(damaged),/incompatible/);
  }
  assert.throws(()=>newMovementMacro('Other','dicey'),/built-in/);
  f.source='janky';f.press('play');
  assert.match(f.errors.pop(),/built-in/);assert.equal(f.jobs.size,0);
  f.fail=false;
  const wait=Promise.withResolvers(),pending=f.upload(wait.promise);
  f.press('step-0');wait.resolve(JSON.stringify({...prior,name:'Late'}));await pending;
  assert.equal(f.page.id,'macro-step');
  assert.deepEqual(movementMacros(f.storage).list(),[prior]);
});

test('different imported programs sharing an identity require explicit fork or replace',async()=>{
  const f=fixture(),row={...newMovementMacro('First','gravy'),sequence:steps};
  await f.upload(JSON.stringify(row));
  const changed=JSON.stringify({...row,name:'Changed'});
  await f.upload(changed);assert.equal(f.page.id,'macro-conflict');
  f.press('fork');assert.equal(f.records.size,2);assert.equal(movementMacros(f.storage).open(row.id).name,'First');
  await f.upload(changed);f.press('replace');
  assert.equal(f.records.size,2);assert.equal(movementMacros(f.storage).open(row.id).name,'Changed');
  assert.equal(f.jobs.size,0);
});

test('the bounded interpreter retains held edges, neutral dash and a single teleport pulse',()=>{
  const run=sequence=>playMovementMacro({...newMovementMacro('Edges','gravy'),sequence},'gravy').frames;
  const jump=ticks=>({action:'jump',ticks});
  const pose=frames=>frames.map(({x,y,z})=>[x,y,z]);
  assert.deepEqual(pose(run([jump(7),jump(7)])),pose(run([jump(14)])));
  assert.notDeepEqual(pose(run([jump(7),{action:'wait',ticks:1},jump(6)])),pose(run([jump(14)])));
  assert.deepEqual(pose(run([{action:'dash',ticks:12}])),pose(run([{action:'wait',ticks:12}])));
  assert.equal(run([{action:'teleport-left',ticks:20}]).filter(frame=>frame.warp).length,1);
  assert.throws(()=>run([]),/1 to 16/);
  assert.throws(()=>run(Array(17).fill(jump(1))),/1 to 16/);
  assert.throws(()=>run([jump(1.5)]),/whole ticks/);
});

function program(name='North'){return {...newMovementMacro(name,'gravy'),sequence:structuredClone(steps)};}
function preset(){
  const {source,sourceDigest}=nativeVariant('gravy').component;
  return {format:'max-movement-variant',version:1,id:'variant-abc',revision:3,name:'Gravy preset',
    origin:'gravy@'+sourceDigest,preset:'gravy',source,sourceDigest};
}

test('unchanged PB-01 Gravy presets share the exact built-in practice identity',()=>{
  const variant=preset(),original=program(),native=nativeReplayIdentity();
  const {sourceDigest,...component}=original.component;
  assert.deepEqual(component,native.component);
  assert.equal(sourceDigest,variant.sourceDigest);
  for(const [key,value] of Object.entries(native.numeric))assert.equal(original.environment[key],value);
  for(const source of [variant,{...variant,id:'file/gravy'},MOVEMENT_COMPONENTS.gravy]){
    const draft=newMovementMacro('Named',source);
    assert.deepEqual(draft.component,original.component);
    assert.deepEqual(playMovementMacro(original,source),recordTutorialMacro(steps,'gravy'));
  }
  for(const source of ['janky',variant.source,{...variant,preset:undefined},{...variant,revision:0},
    {...variant,origin:'dicey'},{...variant,sourceDigest:'changed'},{...variant,source:{...variant.source,name:'Other'}}]){
    assert.throws(()=>newMovementMacro('Reject',source));
    assert.throws(()=>playMovementMacro(original,source));
  }
  assert.deepEqual(recordTutorialMacro(steps,'janky'),recordTutorialMacro(steps,'gravy'));
});

test('unknown component abilities or practice settings cannot be silently relabelled',()=>{
  const row=program(),{component,environment}=row;
  for(const changed of [
    {component:{...component,abilities:{...component.abilities,extra:true}}},
    {component:{...component,revision:component.revision+1}},
    {component:{...component,sourceDigest:'different'}},
    {component:{...component,definition:undefined}},
    {environment:{...environment,hz:60}},{environment:{...environment,version:2}},
    {environment:{...environment,otherField:'courtyard'}},{environment:null}
  ])assert.throws(()=>readMovementMacro({...row,...changed}),/incompatible/);
  const reordered={environment:Object.fromEntries(Object.entries(environment).reverse())};
  assert.deepEqual(readMovementMacro({...row,...reordered,frames:[{x:9999}]}),row);
});

test('macro ids preserve both generated shapes and reject malformed storage keys',()=>{
  const row=program();
  for(const id of ['-'.repeat(32),'a'.repeat(33),row.id+'/',null,42])
    assert.throws(()=>readMovementMacro({...row,id}),/Unsupported/);
  for(const id of ['0'.repeat(32),'1a3beffa-45e3-40f0-b7d1-bb699218f08f'])
    assert.equal(readMovementMacro({...row,id}).id,id);
});

test('a retired Save key cannot commit the next draft on the same page id',()=>{
  const f=fixture();
  f.press('create');f.enter('First');f.add('right',24);
  const save=f.page.items.find(i=>i.id==='save').run;
  f.press('name');f.enter('Second');save();
  assert.equal(f.records.size,0);
  assert.match(f.page.description,/Second · Unsaved draft/);
});

test('expired text entry and conflict callbacks leave a later visit untouched',async()=>{
  const f=fixture(),row=program();
  await f.upload(JSON.stringify(row));
  f.press('name');const field=f.field,submit=f.submit;
  f.enter('Keep');field.value='Stale';submit();
  assert.match(f.page.description,/Keep · Unsaved draft/);
  const replacement=JSON.stringify({...row,name:'Changed'});
  await f.upload(replacement);
  const replace=f.page.items.find(i=>i.id==='replace').run;
  f.press('cancel');replace();
  assert.deepEqual(movementMacros(f.storage).open(row.id),row);
  assert.match(f.page.description,/Keep · Unsaved draft/);
});

test('an unconfirmed replacement never rolls an intervening writer back to the old value',()=>{
  const f=fixture(),book=movementMacros(f.storage),row=book.save(program());
  const competing={...row,name:'Competing'};
  let checking=false;
  f.storage.setItem=(key,text)=>{f.records.set(key,text);checking=true;};
  f.storage.getItem=key=>{
    if(checking){checking=false;f.records.set(key,JSON.stringify(competing));throw Error('Read interrupted');}
    return f.records.get(key);
  };
  assert.throws(()=>book.save({...row,name:'Draft'},'replace',row),/confirm/);
  assert.deepEqual(JSON.parse([...f.records.values()][0]),competing);
});

test('Saved work opens Gravy macros once and ignores expired dynamic imports and menu keys',async()=>{
  const f=fixture();
  f.source='janky';
  const ctx={...f.ctx,world:{canCapture:()=>false},pinsAvailable:()=>false};
  openDevelopmentCommands(ctx);
  const old=f.page.items.find(i=>i.id==='movement-macros').run;
  const opening=old();
  ctx.show({id:'elsewhere',title:'Elsewhere',items:[]});
  await opening;
  assert.equal(f.page.id,'elsewhere');
  openDevelopmentCommands(ctx);
  await old();
  assert.equal(f.page.id,'dev-saved-work');
  await f.press('movement-macros');
  assert.equal(f.page.id,'macro-home');
  f.press('create');f.enter('Rejected');
  assert.match(f.errors.pop(),/built-in/);
  assert.equal(ctx.game.getMovementSource(),'janky');
  f.source='gravy';f.enter('Accepted');f.add('left',1);
  assert.match(f.page.description,/Accepted · Unsaved draft/);
  f.page.back();
  assert.equal(f.page.id,'dev-saved-work');
  assert.equal(f.records.size,0);
  assert.equal(f.jobs.size,0);
});

test('only explicitly selected saved macros are staged, without writes, discovery or replay',()=>{
  const f=fixture(),book=movementMacros(f.storage);
  const [one,two,three]=['One','Two','Three'].map(name=>book.save(program(name)));
  const reads=[],stager=movementMacros({getItem(key){reads.push(key);return f.records.get(key);}});
  assert.deepEqual(stager.stage([]),[]);
  assert.throws(()=>stager.stage(),/distinct/);
  assert.throws(()=>stager.stage([two.id,two.id]),/distinct/);
  const rows=stager.stage([three.id,one.id]);
  assert.deepEqual(rows,[three,one]);
  assert.deepEqual(reads,[three,one].map(row=>'max.movement-macro.v1/'+row.id));
  rows[0].sequence[0].ticks=11;
  assert.deepEqual(book.open(three.id),three);
  assert.throws(()=>stager.stage([one.id,program().id]),/unavailable/);
  f.records.set('max.movement-macro.v1/'+two.id,JSON.stringify(one));
  assert.throws(()=>stager.stage([two.id]),/identity changed/);
  assert.equal(f.jobs.size,0);
});

test('dropped writes and interrupted readback retain both the prior bytes and the usable edit',async()=>{
  const f=fixture(),row=program(),store=f.storage;
  await f.upload(JSON.stringify(row));
  f.press('name');f.enter('Try again');
  const prior=[...f.records],{getItem,setItem}=store;
  store.setItem=()=>{};
  f.press('save');assert.match(f.errors.pop(),/confirm/);
  assert.deepEqual([...f.records],prior);
  let checking=false;
  store.setItem=(key,value)=>{setItem(key,value);checking=true;};
  store.getItem=key=>{
    if(checking){checking=false;throw Error('Read interrupted');}
    return getItem(key);
  };
  f.press('save');assert.match(f.errors.pop(),/confirm/);
  assert.deepEqual([...f.records],prior);
  Object.assign(store,{getItem,setItem});
  f.fail=true;
  await f.upload(JSON.stringify(program('Unwritable import')));
  assert.match(f.errors.pop(),/failed/);
  assert.deepEqual([...f.records],prior);
  f.fail=false;
  await f.upload(JSON.stringify(row));
  assert.match(f.page.description,/Try again · Unsaved draft/);
  f.press('save');
  assert.equal(movementMacros(store).open(row.id).name,'Try again');
  assert.equal(f.jobs.size,0);
});

test('a new conflicting revision requires fresh consent and a removed record cannot be replaced',async()=>{
  const f=fixture(),row=program(),book=movementMacros(f.storage);
  await f.upload(JSON.stringify(row));
  await f.upload(JSON.stringify({...row,name:'Incoming'}));
  const current=book.save({...row,name:'Elsewhere'},'replace',row);
  f.press('replace');
  assert.match(f.page.description,/Saved · Elsewhere/);
  assert.deepEqual(book.open(row.id),current);
  f.records.clear();
  f.press('replace');
  assert.match(f.errors.pop(),/no longer available/);
  assert.equal(f.records.size,0);
  f.press('fork');
  const [copy]=book.list();
  assert.notEqual(copy.id,row.id);
  assert.equal(copy.name,'Incoming');
  assert.equal(f.jobs.size,0);
});

test('only the latest picker may retain inactive inputs and identical imports write once',async()=>{
  const f=fixture(),late=Promise.withResolvers(),latest=program('Latest'),{setItem}=f.storage;
  let writes=0;
  f.storage.setItem=(key,value)=>{writes++;setItem(key,value);};
  f.source='janky';
  const pending=f.upload(late.promise);
  await f.upload('\uFEFF'+JSON.stringify({...latest,frames:[{x:-1}]}));
  late.resolve(JSON.stringify(program('Late')));await pending;
  await f.upload(JSON.stringify(latest));
  assert.deepEqual(movementMacros(f.storage).list(),[latest]);
  assert.equal(writes,1);
  assert.equal(f.jobs.size,0);
  assert.equal(f.releases,0);
  assert.equal(f.ctx.game.getMovementSource(),'janky');
  f.press('play');
  assert.match(f.errors.pop(),/built-in/);
  assert.ok(f.releases>0);
  assert.equal(f.jobs.size,0);
});

test('the full 16-step program reopens for 5,760 fixed ticks with no stored preview',()=>{
  const f=fixture(),row=program(),book=movementMacros(f.storage);
  const rules=tutorialMacroRules();
  assert.deepEqual([rules.maxSteps,rules.maxTicks,rules.options.length],[16,360,15]);
  row.sequence=[...rules.options.map(([action])=>({action,ticks:360})),{action:'wait',ticks:360}];
  book.save({...row,frames:[{x:1}],bounds:{height:-1}});
  const opened=movementMacros(f.storage).open(row.id);
  assert.deepEqual(opened,row);
  const frames=playMovementMacro(opened,'gravy').frames;
  assert.equal(frames.length,5761);
  assert.equal(frames.filter(f=>f.warp).length,4);
  for(const step of [{action:'wait',ticks:'1'},{action:'unknown',ticks:1},{action:'left',ticks:-1},null])
    assert.throws(()=>readMovementMacro({...row,sequence:[step]}),/whole ticks/);
  assert.deepEqual(book.open(row.id),opened);
});

test('reopened held directions, jump and dash edges, and teleport release match native inputs each tick',()=>{
  const f=fixture(),book=movementMacros(f.storage);
  // Each row independently specifies the held buttons and the first tick pulse.
  const inputs=[
    ['right',24,{right:true}],['wait',1],['dash-right',16,{right:true},{dash:true}],
    ['dash-left',7,{left:true}],['wait',1],['dash-left',16,{left:true},{dash:true}],
    ['jump',7,{},{jump:true}],['jump',7],['wait',1],['jump',6,{},{jump:true}],
    ['teleport-backward',12,{},{backward:true,teleport:true}],['wait',8]
  ];
  const row=book.save({...program(),sequence:inputs.map(([action,ticks])=>({action,ticks}))});
  const {frames}=playMovementMacro(movementMacros(f.storage).open(row.id),'gravy');
  const {field,spawn,basis,maxX,abilities}=tutorialMacroRules();
  const plan=compileMovement(MOVEMENT_COMPONENTS.gravy),body=spawnPlateBody(...spawn,field);
  let tick=0;
  for(const [index,[,duration,held={},press={}]] of inputs.entries()){
    for(let i=0;i<duration;i++){
      const input=i===0?{...held,...press}:held;
      stepPlateBody(body,input,plan,field,maxX,abilities,basis,tick);
      const {x,y,z}=body;
      assert.deepEqual(frames[++tick],{index,x:x/PLATE_SCALE,y:y/PLATE_SCALE,z:z/PLATE_SCALE,
        warp:input.teleport===true},'tick '+tick);
    }
  }
  assert.equal(tick+1,frames.length);
});

test('preview failures, supersession and late animation callbacks release work without taking focus',async()=>{
  const f=fixture(),row=program();
  await f.upload(JSON.stringify(row));
  const {document:doc}=f.browser,{createElement}=doc;
  doc.createElement=tag=>{
    const element=createElement(tag);
    if(tag==='canvas')element.getContext=()=>{throw Error('Preview unavailable');};
    return element;
  };
  f.press('play');
  assert.match(f.errors.pop(),/Preview unavailable/);
  assert.equal(f.page.id,'macro-home');
  assert.equal(f.jobs.size,0);
  assert.ok(f.releases>=2);
  doc.createElement=createElement;
  f.press('play');
  const [paint]=f.jobs.keys(),pause=f.page.items.find(i=>i.id==='pause').run;
  const before=f.releases;
  f.ctx.show({id:'other',title:'Other',items:[]});
  assert.equal(f.jobs.size,0);assert.equal(f.releases,before+1);
  paint(1000);pause();
  assert.equal(f.page.id,'other');assert.equal(f.jobs.size,0);
  assert.equal(f.releases,before+1);
  assert.deepEqual(movementMacros(f.storage).open(row.id),row);
});

test('a missed or stale confirmation restores only this write, including a failed first save',()=>{
  const row=program(),attempt={...row,name:'Unconfirmed'};
  for(const previous of [null,JSON.stringify(row)])for(const answer of [null,JSON.stringify(row)]){
    let value=previous,confirming=false;
    const store=movementMacros({
      getItem(){if(confirming){confirming=false;return answer;}return value;},
      setItem(key,data){value=data;confirming=true;},
      removeItem(){value=null;}
    });
    assert.throws(()=>store.save(attempt,previous?'replace':undefined,row),/confirm/);
    assert.equal(value,previous);
  }
});

test('a macro changed after the initial read requires a fresh decision and keeps the draft usable',async()=>{
  const f=fixture(),row=program('Original'),competitor={...row,name:'Concurrent'};
  await f.upload(JSON.stringify(row));
  f.press('name');f.enter('Working draft');
  const {getItem}=f.storage;
  f.storage.getItem=key=>{
    const prior=getItem(key);
    f.storage.getItem=getItem;
    f.records.set(key,JSON.stringify(competitor));
    return prior;
  };
  f.press('save');
  const book=movementMacros(f.storage);
  assert.deepEqual(book.open(row.id),competitor);
  assert.equal(f.page.id,'macro-conflict');
  assert.match(f.page.description,/Saved · Concurrent[\s\S]*Incoming · Working draft/);
  f.press('fork');
  assert.equal(book.list().length,2);
  assert.deepEqual(book.open(row.id),competitor);
  assert.deepEqual(book.list().find(r=>r.name==='Working draft').sequence,row.sequence);
  assert.deepEqual(f.errors,[]);
  assert.equal(f.jobs.size,0);
});
