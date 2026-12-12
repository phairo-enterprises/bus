import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createMovementLibrary,loadMovementFile} from '../plate/component-traversal.js';
import {compileMovement,MOVEMENT_COMPONENTS} from '../plate/plate-movement.js';
import {createMovementExperiment} from '../plate/tutorial-movement-model.js';
import {openDevelopmentCommands} from '../plate/development-commands.js';

const lift={id:'sky',name:'Sky',color:'#000000',script:[['stride',14],['lift',20]]};
const legacy={name:'Classic',speed:33,gravity:4,jump:66,color:'#0422ff',script:[['pace',12],['lift',3],['puffs',7]]};
for(const original of ['janky','dicey',lift,legacy]){
  const raw=typeof original==='string'?MOVEMENT_COMPONENTS[original]:original;
  test('movement edit changes only blink for '+raw.name,()=>{
    let source=original;
    const lab=createMovementExperiment({getMovementSource:()=>source,setMovement:s=>{source=s;return true;}});
    const before=compileMovement(raw);
    lab.sync();lab.select('blink');lab.propose(before.blink);
    assert.deepEqual(compileMovement(lab.proposal()),before);
    assert.equal(lab.apply(),false);
    assert.equal(source,original);
    lab.propose(79);
    assert.equal(source,original);
    assert.ok(lab.apply());
    assert.deepEqual(compileMovement(source),{...before,blink:79});
    assert.equal(compileMovement(raw).blink,before.blink);
  });
}

test('a full eight-instruction script retains implicit blink without dropping an instruction',()=>{
  const source=structuredClone(MOVEMENT_COMPONENTS.janky);
  source.script=source.script.filter(([name])=>name!=='blink');
  source.script.push(['lift',7]);
  const lab=createMovementExperiment({getMovementSource:()=>source,setMovement:assert.fail});
  lab.sync();lab.select('blink');lab.propose(80);
  assert.equal(lab.proposal().script.length,8);
  assert.throws(()=>lab.propose(79),/Invalid movement component/);
  assert.deepEqual(compileMovement(lab.proposal()),compileMovement(source));
});

function fixture(t){
  const data=new Map(),storage={get length(){return data.size;},key:i=>[...data.keys()][i],
    getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  let page,input,blob,frame=0;
  const previous=Object.getOwnPropertyDescriptor(globalThis,'window');
  const browser={document:{createElement:tag=>{
    const element={style:{},setAttribute(){},click(){}};
    if(tag==='input')input=element;
    return element;
  }},requestAnimationFrame:()=>++frame,cancelAnimationFrame:()=>--frame,
    URL:{createObjectURL:b=>{blob=b;return 'blob:fixture';},revokeObjectURL(){}},setTimeout(){}};
  globalThis.window=browser;
  const game=createPlateGame(null,{cameraBasis:()=>({rightX:1024,rightZ:0})});
  game.start({mode:'play'});game.setMovement('janky');
  t.after(()=>{game.destroy();if(previous)Object.defineProperty(globalThis,'window',previous);else delete globalThis.window;});
  function show(p){page?.onClose?.();page=p;}
  const ctx={game,world:{canCapture:()=>false},pinsAvailable:()=>false,show,toast:assert.fail,
    currentVisit(){const visit=page;return ()=>visit===page;},
    edit(label,initial,submit,cancel){show({label,initial,submit,back:cancel});}};
  function press(id){
    const item=page.items.find(i=>i.id===id);
    assert.ok(item&&!item.disabled,id);return item.run();
  }
  return {game,data,storage,press,show,enter:value=>page.submit(value),
    async open(){
      ctx.movementLibrary=createMovementLibrary(storage);
      openDevelopmentCommands(ctx);
      await press('movement-variants');
    },
    get page(){return page;},get frame(){return frame;},get blob(){return blob;},get input(){return input;},
    get rows(){return ctx.movementLibrary.variants();}};
}

test('unchanged Gravy retains the original World gearbox across save and exchange while edits stay custom',async t=>{
  const f=fixture(t),{game,press,enter}=f;
  game.setMovement('gravy');
  const lab=createMovementExperiment(game);
  lab.sync();lab.select('blink');lab.propose(96);
  assert.deepEqual(compileMovement(lab.proposal()),compileMovement(MOVEMENT_COMPONENTS.gravy));
  await f.open();press('save');enter('Courtyard');
  assert.equal(f.rows[0].preset,'gravy');
  press('export');const text=await f.blob.text();
  f.data.clear();game.setMovement('runner');await f.open();
  press('import');f.input.files=[{size:text.length,text:async()=>text}];await f.input.onchange();
  assert.equal(game.getMovementSource(),'runner');
  press('apply');assert.equal(game.getMovementSource(),'gravy');
  press('property');press('blink');press('propose');enter('75');
  press('save');enter('Short');press('fork');
  assert.equal(f.rows[1].preset,undefined);
  const forged={...f.rows[1],preset:'gravy'};
  assert.throws(()=>createMovementLibrary(f.storage).importVariant(forged),/preset/);
  press('apply');
  assert.equal(compileMovement(game.getMovementSource()).worldDrive,undefined);
  assert.equal(compileMovement(game.getMovementSource()).blink,75);
  assert.equal(compileMovement(MOVEMENT_COMPONENTS.gravy).blink,96);
});

test('original movement file loader rejects conflicts and expired picks before equipping',async t=>{
  const f=fixture(t),{game}=f,lib=createMovementLibrary(f.storage);
  let current=true;
  const load=data=>loadMovementFile({size:100,text:async()=>JSON.stringify(data)},game,lib,()=>current);
  const pending=load(lift);current=false;
  assert.equal(await pending,undefined);assert.equal(lib.list().length,0);
  assert.equal(game.getMovementSource(),'janky');
  current=true;
  assert.equal((await load(lift)).saved,true);
  assert.deepEqual(game.getMovementSource(),lift);
  game.setMovement('runner');
  await assert.rejects(load({...lift,name:'Other'}),{code:'conflict'});
  assert.equal(game.getMovementSource(),'runner');
  assert.deepEqual(lib.variants()[0].source,lift);
  await load({...MOVEMENT_COMPONENTS.janky,color:'#010203'});
  assert.equal(game.getMovementSource().color,'#010203');
  await load(MOVEMENT_COMPONENTS.janky);
  assert.equal(game.getMovementSource(),'janky');
});

test('Saved work reaches Gravy macros without changing the equipped component or stealing a later visit',async t=>{
  const f=fixture(t);
  await f.open();f.page.back();
  const stale=f.press('movement-macros');
  f.show({id:'elsewhere'});
  await stale;
  assert.equal(f.page.id,'elsewhere');
  await f.open();f.page.back();
  const recorder=f.page.items.find(row=>row.id==='recorder').run;
  await f.press('movement-macros');
  assert.equal(f.page.id,'macro-home');
  f.press('create');
  const draft=f.page;
  assert.match(draft.label,/macro name/);
  recorder();
  assert.equal(f.page,draft);
  f.page.back();
  assert.equal(f.page.id,'macro-home');
  assert.equal(f.game.getMovementSource(),'janky');
  f.page.back();assert.equal(f.page.id,'dev-saved-work');
});

test('Saved work previews, saves without applying, reloads, equips and exchanges variants without autoplay',async t=>{
  const f=fixture(t),{press,enter,game}=f;
  await f.open();assert.equal(f.frame,1);
  press('property');press('blink');press('propose');enter('79');
  assert.match(f.page.description,/96 \/ 96 \/ 79/);
  press('save');enter('Short blink');
  assert.equal(game.getMovementSource(),'janky');
  const [first]=f.rows;
  assert.equal(first.name,'Short blink');assert.equal(first.revision,1);
  assert.equal(compileMovement(first.source).paceEighths,12);
  await f.open();press('components');press('variant-'+first.id);
  press('apply');assert.deepEqual(game.getMovementSource(),first.source);
  press('export');const text=await f.blob.text();
  f.data.clear();game.setMovement('runner');await f.open();
  press('import');f.input.files=[{size:text.length,text:async()=>text}];await f.input.onchange();
  assert.equal(game.getMovementSource(),'runner');
  assert.deepEqual(f.rows,[first]);
  press('apply');assert.deepEqual(game.getMovementSource(),first.source);
  press('property');press('blink');press('propose');enter('70');
  press('save');enter('Fork');assert.equal(f.page.id,'movement-conflict');
  press('fork');assert.equal(f.rows.length,2);assert.deepEqual(f.rows[0],first);
  assert.equal(f.frame,1);
  f.page.back();assert.equal(f.frame,0);
});

test('failed save preserves the applied variation, prior save and unsent draft, and a stale picker cannot reopen',async t=>{
  const f=fixture(t),{press,enter,game}=f;
  await f.open();press('save');enter('Earlier');
  const original=f.rows;
  press('property');press('blink');press('propose');enter('71');press('apply');
  const applied=game.getMovementSource();
  assert.equal(compileMovement(applied).blink,71);
  assert.match(f.page.description,/session only/);
  f.storage.setItem=()=>{throw Error('full');};
  press('save');enter('Change');assert.throws(()=>press('replace'),/confirmed/);
  assert.deepEqual(f.rows,original);assert.deepEqual(game.getMovementSource(),applied);
  f.page.back();assert.match(f.page.description,/session only/);
  press('import');f.input.files=[{size:22,text:async()=>JSON.stringify(lift)}];
  const pending=f.input.onchange();f.show({id:'departed'});await pending;
  assert.equal(f.page.id,'departed');assert.deepEqual(f.rows,original);assert.equal(f.frame,0);
});

test('a retired variant name field cannot write or dismiss the replacement draft',async t=>{
  const f=fixture(t),{press,enter}=f;
  await f.open();press('save');
  const old=f.page;
  old.back();press('save');
  const next=f.page;
  old.submit('Abandoned');
  assert.deepEqual(f.rows,[]);
  old.back();assert.equal(f.page,next);
  enter('Current');
  assert.deepEqual(f.rows.map(row=>row.name),['Current']);
  assert.equal(f.game.getMovementSource(),'janky');
});

test('a retired variant Apply cannot equip the next proposal or take over its field',async t=>{
  const f=fixture(t),{press,enter,game}=f;
  await f.open();press('property');press('blink');press('propose');
  const first=f.page;
  enter('78');
  const prior=f.page,apply=prior.items.find(item=>item.id==='apply').run;
  press('propose');enter('73');
  const current=f.page;
  apply();
  assert.equal(game.getMovementSource(),'janky');
  first.submit('75');prior.back();
  assert.equal(f.page,current);
  assert.match(f.page.description,/96 \/ 96 \/ 73/);
  press('apply');
  assert.equal(compileMovement(game.getMovementSource()).blink,73);
  f.page.back();assert.equal(f.frame,0);
});

test('a retired variant conflict cannot replace or fork after Back',async t=>{
  const f=fixture(t),{press,enter}=f;
  await f.open();press('save');enter('Original');
  const original=f.rows;
  press('property');press('blink');press('propose');enter('77');
  press('save');enter('Proposed');
  const conflict=f.page;
  assert.equal(conflict.id,'movement-conflict');
  conflict.back();press('save');
  const current=f.page;
  for(const item of conflict.items)item.run();
  assert.deepEqual(f.rows,original);
  assert.equal(f.page,current);
  enter('Copy');press('fork');
  assert.equal(f.rows.length,2);
  assert.deepEqual(f.rows[0],original[0]);
});

test('an unedited legacy component keeps the imported source digest, color, lift, pace and puffs',async t=>{
  const f=fixture(t),{press,enter,game}=f;
  await f.open();
  const text=JSON.stringify(legacy);
  press('import');f.input.files=[{size:text.length,text:async()=>text}];await f.input.onchange();
  const [original]=f.rows;
  assert.deepEqual(original.source,legacy);
  press('save');enter(original.name);
  assert.equal(f.page.id,'movement-variants');
  assert.deepEqual(f.rows,[original]);
  assert.equal(game.getMovementSource(),'janky');
  press('export');
  assert.deepEqual(JSON.parse(await f.blob.text()),original);
  await f.open();press('components');press('variant-'+original.id);press('apply');
  assert.deepEqual(game.getMovementSource(),legacy);
  press('property');press('blink');press('propose');enter('77');
  press('save');enter('Edited');press('fork');
  assert.deepEqual(f.rows[0],original);
  assert.deepEqual(compileMovement(f.rows[1].source),{...compileMovement(legacy),blink:77});
});

test('a second variant picker supersedes a pending file read on the same page',async t=>{
  const f=fixture(t),{press,game}=f;
  await f.open();
  function pick(file){
    press('import');f.input.files=[{size:1000,text:()=>file.promise}];
    return f.input.onchange();
  }
  const first=Promise.withResolvers(),second=Promise.withResolvers();
  const earlier=pick(first),latest=pick(second);
  first.resolve(JSON.stringify(lift));await earlier;
  assert.deepEqual(f.rows,[]);
  second.resolve(JSON.stringify(MOVEMENT_COMPONENTS.dicey));await latest;
  assert.deepEqual(f.rows.map(r=>r.source),[MOVEMENT_COMPONENTS.dicey]);
  assert.equal(game.getMovementSource(),'janky');
});

test('a same-revision metadata swap blocks stale export and replacement without discarding the edit',async t=>{
  const f=fixture(t),{press,enter}=f;
  await f.open();press('save');enter('Original');
  const [original]=f.rows,key='wf.movement-variant.v1/'+encodeURIComponent(original.id);
  const competing={...original,name:'Competing',origin:'Another source'};
  f.data.set(key,JSON.stringify(competing));
  assert.throws(()=>press('export'),/changed/);
  assert.equal(f.blob,undefined);
  f.data.set(key,JSON.stringify(original));
  press('property');press('blink');press('propose');enter('74');
  press('save');enter('Draft');
  assert.equal(f.page.id,'movement-conflict');
  f.data.set(key,JSON.stringify(competing));
  assert.throws(()=>press('replace'),/changed/);
  assert.deepEqual(f.rows,[competing]);
  press('fork');
  assert.deepEqual(f.rows[0],competing);
  assert.equal(compileMovement(f.rows[1].source).blink,74);
  assert.equal(f.game.getMovementSource(),'janky');
});
