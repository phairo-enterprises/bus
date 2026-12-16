import {replayDigest} from './replay-digest.js';

// Local Demo only. A checksum detects damage, never a remote witness.
const key='max:demo:continuation';
const format=1;
const limit=192*1024;
// #267 and #268 share a title stamp. #269 uses the same archived R11
// routes. #270–#279 use current Gravy steering. Each still has to reopen
// through the registered network, contact, task and ledger checks.
const earlierTitles=['a2eb1240058a','e9d7fd73a0c1','f85d305e8679','12783c08b6df','3c580f1a92c9','f19b464a5202','35d3618f7f68','3f4837e9fc6b','e2acaa88f240','03d97e48560e','8a6fea737ae3','99bdea205d74'];
// #280 through #289 share the registered World and network. Local Jungle
// practice borrows the cabinet display and never replaces a Demo route.
earlierTitles.push('4663738a4d5e','ff9425683ea9','d66e46e47d2e','a76d5e0275f9','8596f571f1d1','94caf149cedc','6ed9b7fe8719','ab58b8f4da2f','d37b71c49c12','2fccf453422c');
// #290 changed the renderer. The local traffic and saved commands are compatible.
earlierTitles.push('2513e36f5a53');
export function entryDemoSave(build,storage){
  return demoSave(build,storage,earlierTitles);
}
export function demoSave(build,storage,previousBuild){
  const eligible=Array.isArray(previousBuild)?previousBuild:[previousBuild];
  let prior=null,disabled=false;
  try{
    storage??=globalThis.localStorage;
    prior=storage.getItem(key);
  }catch{disabled=true;}
  function read(){
    if(!prior||prior.length>limit||!build)return;
    try{
      const {data,digest}=JSON.parse(prior);
      if(typeof data!=='string'||replayDigest(data)!==digest)return;
      const record=JSON.parse(data);
      const compatible=typeof record.build==='string'&&record.build.length>0&&
        (record.build===build||eligible.includes(record.build));
      if(record.format===format&&compatible&&record.session?.traffic)
        return record.session;
    }catch{}
  }
  function commit(session){
    if(disabled||!build)return false;
    try{
      // Never write over a different window's newer session or an explicit exit.
      if(storage.getItem(key)!==prior){disabled=true;return false;}
      if(session){
        const data=JSON.stringify({format,build,session});
        const value=JSON.stringify({digest:replayDigest(data),data});
        if(value.length>limit)return false;
        if(value!==prior)storage.setItem(key,value);
        prior=value;
      }else{
        storage.removeItem(key);
        prior=null;
      }
      return true;
    }catch{return false;}
  }
  return {read,write:commit,clear:()=>commit(null)};
}
