import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {version} from '../map-stream-version.js';
import {indexManifest,verifyObject,stageEdit} from '../plate/textme-object-bridge.mjs';
import {openSimpleTextMe} from '../plate/textme-simple-commands.js';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');

test('current real package manifest indexes every byte-exact public file and stages a child',async()=>{
  const manifest=await readFile(new URL('../map-stream-manifest.json',import.meta.url));
  const indexed=await indexManifest(manifest,version,sha);
  assert.ok(indexed.objects.length>800);
  assert.ok(indexed.objects.some(x=>x.path==='/plate/textme-simple-commands.js'));
  for(const object of indexed.objects){
    const file=await readFile(new URL('..'+object.path,import.meta.url));
    await verifyObject(object,file,sha);
  }
  const object=indexed.objects.find(x=>x.path==='/command-board.css');
  const content=await readFile(new URL('..'+object.path,import.meta.url));
  const next=Buffer.concat([content,Buffer.from('\n/* test draft */\n')]);
  const child=await stageEdit(object,content,next,sha);
  assert.equal(child.parentHash,object.objectHash);
  assert.equal(child.baseVersion,version);
  assert.notEqual(child.objectHash,object.objectHash);
  assert.equal(sha(await readFile(new URL('..'+object.path,import.meta.url))),object.objectHash);
  await assert.rejects(indexManifest(manifest,'0'.repeat(64),sha),/digest mismatch/);
});

test('simple TextMe enters the existing keyboard, sends real chat through the supplied World, and rejects changed room',async()=>{
  let page,editor,room='a',sent=[];
  const world={waitRooms:{scope:()=>'local',state:()=>({currentId:room,canSpeak:true})},
    live:()=>false,chatLog:()=>[],speak:async entry=>{sent.push(entry);return true;}};
  const ctx={world,show:next=>{page=next;},edit:(...args)=>{editor=args;},returnTo3D(){},toast(){},currentVisit:()=>()=>true};
  openSimpleTextMe(ctx);
  assert.equal(page.id,'textme-simple');
  assert.equal(page.description,undefined);
  assert.equal(page.content,undefined);
  page.items.find(i=>i.id==='chat').run();
  assert.equal(editor[0],'TextMe chat');
  assert.equal(editor[5],false);
  await editor[2]('hello');
  assert.deepEqual(sent,[{kind:'text',text:'hello'}]);
  page.items.find(i=>i.id==='chat').run();
  room='b';
  await assert.rejects(editor[2]('wrong room'),/audience changed/i);
  assert.equal(sent.length,1);
});
