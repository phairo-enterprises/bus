import {replayDigest} from './replay-digest.js';

// Local Demo only. A checksum detects damage, never a remote witness.
const key='max:demo:continuation';
const format=1;
const limit=192*1024;
export function demoSave(build,storage,previousBuild){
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
      const compatible=record.build===build || (previousBuild && record.build===previousBuild);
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
