import {indexManifest,verifyObject,stageEdit} from './textme-object-bridge.mjs';
import {readMapResource} from './map-storage.js';
import {chatEntry} from './chat-entry.js';
import {openWaitRoomCommands} from './wait-room-commands.js';
import {openLocalForkCommands} from './textme-fork-commands.js';
export {replayExpiration} from './expiration-ledger.mjs';

const action=(id,label,run)=>({id,label,run});
const sha=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
const integrity=hex=>'sha256-'+btoa(String.fromCharCode(...hex.match(/../g).map(x=>parseInt(x,16))));
const textPath=path=>/\.(?:m?js|json|css|html|svg|txt|md|webmanifest)$/.test(path);
const maxEditBytes=131072;
async function documentRelease(browser){
  const worker=browser.navigator.serviceWorker?.controller;
  if(!worker)throw Error('Open the verified MAX release before editing its files.');
  const channel=new browser.MessageChannel();
  try{
    return await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('MAX release identity unavailable.')),1500);
      channel.port1.onmessage=event=>{
        clearTimeout(timer);
        if(typeof event.data!=='string'||!/^[a-f0-9]{64}$/.test(event.data))reject(Error('MAX release identity unavailable.'));
        else resolve(event.data);
      };
      try{worker.postMessage('map-stream:document-release',[channel.port2]);}
      catch(error){clearTimeout(timer);reject(error);}
    });
  }finally{channel.port1.close();channel.port2.close();}
}
export async function readTextMeIndex(browser=globalThis){
  const version=await documentRelease(browser);
  const response=await readMapResource('/map-stream-manifest.json?v='+version,{integrity:integrity(version),releaseManifest:true},true);
  return indexManifest(new Uint8Array(await response.arrayBuffer()),version,sha);
}

export function openSimpleTextMe(ctx,{records}={}){
  const browser=ctx.browser??globalThis,world=ctx.world;
  const close=()=>ctx.returnTo3D(),root=()=>ctx.show({id:'textme-simple',title:'TextMe',items:[
    action('chat','Chat',chat),action('read-chat','Read chat',readChat),
    action('files','Files',files),action('forks','Local forks',()=>openLocalForkCommands(ctx,root)),action('rooms','Rooms',()=>openWaitRoomCommands({...ctx,openTextMe:root})),
    action('connection','Connection',()=>ctx.openConnection(root)),
    ...(records?[action('records','Records',records)]:[]),action('return','3D',close)
  ],back:close});
  const chat=()=>{
    const rooms=world.waitRooms,scope=rooms.scope(),room=rooms.state().currentId;
    const online=world.live();
    let active;
    const validate=()=>{
      if((active&&!active())||rooms.scope()!==scope||rooms.state().currentId!==room||world.live()!==online||rooms.state().canSpeak===false)
        throw Error('The audience changed. Reopen chat.');
      if(online&&!world.peerSession?.state().localSpeech)throw Error('Local speech is not available.');
    };
    ctx.edit('TextMe chat','',async text=>{
      validate();
      const entry=chatEntry({kind:'text',text});
      if(!entry)throw Error('Enter a message.');
      if(online)world.peerSession?.reviewSpeech?.(entry,null,validate);
      if(!await world.speak(entry,false))throw Error('Message not sent.');
      if(!active||active()){ctx.toast(online?'Message submitted.':'Message saved on device.');root();}
    },root,null,false,{multiline:true});
    active=ctx.currentVisit?.();
  };
  const readChat=()=>{
    const text=world.chatLog().slice(-20).map(row=>row.name+' · '+(row.entry?.text??'Audio')).join('\n');
    ctx.edit('TextMe chat history',text,root,root,null,false,{multiline:true});
  };
  const files=async()=>{
    const current=ctx.currentVisit?.(),index=await readTextMeIndex(browser);
    if(current&&!current())return;
    const show=(filter='')=>{
      const objects=index.objects.filter(o=>o.path.toLowerCase().includes(filter.toLowerCase()));
      ctx.show({id:'textme-simple-files',title:'Files',items:[
        action('search','Find',()=>ctx.edit('TextMe find file',filter,show,()=>show(filter),null,false)),
        ...objects.map(o=>action('file:'+o.path,o.path,()=>openObject(o,()=>show(filter)))),
        action('return','TextMe',root)
      ],back:root});
    };
    show();
  };
  async function openObject(object,back){
    const current=ctx.currentVisit?.();
    const info=()=>ctx.show({id:'textme-simple-object',title:object.path,items:[
      action('hash',object.objectHash,()=>ctx.edit('TextMe object hash',object.objectHash,info,info,null,false)),
      action('size',object.bytes+' bytes',info),
      action('fork','Fork replacement',()=>openLocalForkCommands(ctx,info,{sourcePage:new URL(object.path,browser.location.origin).href,slot:object.path,sourceVersion:object.version})),
      ...(object.bytes<=maxEditBytes&&textPath(object.path)?[action('edit','Edit draft',edit)]:[]),
      action('return','Files',back)
    ],back});
    async function edit(){
      const visit=ctx.currentVisit?.(),response=await readMapResource(object.path,{integrity:integrity(object.objectHash),bytes:object.bytes},true);
      const original=new Uint8Array(await response.arrayBuffer());
      await verifyObject(object,original,sha);
      if(visit&&!visit())return;
      const value=new TextDecoder('utf-8',{fatal:true}).decode(original);
      let active;
      ctx.edit('TextMe '+object.path,value,async replacement=>{
        const bytes=new TextEncoder().encode(replacement);
        if(bytes.length>maxEditBytes)throw Error('Draft exceeds the TextMe editor limit.');
        const draft=await stageEdit(object,original,bytes,sha);
        if(active&&!active())throw Error('The file editor closed.');
        const payload=JSON.stringify({draft,text:replacement});
        // This is only a locally authored candidate. Never execute it or
        // claim storage on another device, payment, or a published version.
        const key='max.textme.draft/'+draft.baseVersion+'/'+draft.objectHash;
        browser.localStorage.setItem(key,payload);
        if(browser.localStorage.getItem(key)!==payload)throw Error('Draft was not saved.');
        ctx.toast('Local draft saved. Original unchanged.');
        info();
      },info,null,false,{multiline:true});
      active=ctx.currentVisit?.();
    }
    if(!current||current())info();
  }
  root();
}
