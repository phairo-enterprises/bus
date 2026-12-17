import {componentTraversals} from './component-traversal.js';
import {guestDisplayName} from './online-profile.js';
import {MOVEMENT_COMPONENTS} from './plate-movement.js';

export const trialCategory=(course,component)=>course+'/'+component;
const titleOf=(route,id)=>route.name+' · '+MOVEMENT_COMPONENTS[id].name+' · spawn to finish';
// Super Jump Ball: Rat Race Level One, the top category without ball or route restrictions.
const levelOneAllBalls=Object.freeze({id:'rat-race/level-1/no-rules-all-balls',
  title:'Rat Race Level One · NO RULES-ALL BALLS',owner:'World’s Fastest',historicalOnly:true});
const get=request=>new Promise((resolve,reject)=>{
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
});
const completed=tx=>new Promise((resolve,reject)=>{
  tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error??new Error('Saving the board failed.'));
});

export function createRunnerBoard(indexedDB){
  let database;
  function open(){
    if(!database)database=new Promise((resolve,reject)=>{
      const request=indexedDB.open('wf.runner-board.v1',1);
      request.onupgradeneeded=()=>{
        const db=request.result,categories=db.createObjectStore('categories',{keyPath:'id'});
        db.createObjectStore('profiles',{keyPath:'name'});
        const runs=db.createObjectStore('runs',{keyPath:'id'});runs.createIndex('category','category');runs.createIndex('name','name');
        for(const route of componentTraversals)for(const component of ['janky','dicey'])
          categories.add({id:trialCategory(route.id,component),title:titleOf(route,component),owner:'World’s Fastest',trial:true});
      };
      request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
    }).catch(error=>{database=null;throw error;});
    return database;
  }
  async function transaction(mode,action){
    const db=await open(),tx=db.transaction(['categories','profiles','runs'],mode),done=completed(tx);
    try{
      const result=await action(tx.objectStore('categories'),tx.objectStore('profiles'),tx.objectStore('runs'));
      await done;return result;
    }catch(error){try{tx.abort();}catch{}await done.catch(()=>{});throw error;}
  }
  function nameOf(name){
    const valid=guestDisplayName(name);
    if(!valid)throw Error('Enter a runner name of 1–20 letters, digits, spaces, underscores or hyphens.');
    return valid;
  }
  function profile(profiles,name){return get(profiles.get(name)).then(row=>row??{name,credits:0});}
  async function view(name,category){
    return transaction('readonly',async(categories,profiles,runs)=>{
      const runner=await profile(profiles,nameOf(name)),listed=await get(categories.getAll());
      // Existing devices see the published category without a database upgrade.
      if(!listed.some(row=>row.id===levelOneAllBalls.id))listed.push(levelOneAllBalls);
      return {profile:runner,categories:listed,
        runs:category?(await get(runs.index('category').getAll(category))).sort((a,b)=>a.microseconds-b.microseconds):[]};
    });
  }
  async function postCategory(name,title){
    name=nameOf(name);title=String(title).normalize('NFKC').trim();
    if(!title || title.length>160)throw Error('Enter a category of 1–160 characters.');
    return transaction('readwrite',async(categories,profiles)=>{
      const id=JSON.stringify([name,title]),wallet=await profile(profiles,name);
      if(await get(categories.get(id)))return id;
      if(wallet.credits<1)throw Error('One board credit is required. A live board record earns one credit.');
      categories.add({id,title,owner:name});profiles.put({...wallet,credits:wallet.credits-1});return id;
    });
  }
  async function submit({id,name,category,microseconds,source}){
    name=nameOf(name);
    if(!id || !Number.isSafeInteger(microseconds) || microseconds<=0 ||
      !['historical','traversal','companion'].includes(source))throw Error('Enter a positive run time.');
    return transaction('readwrite',async(categories,profiles,runs)=>{
      const prior=await get(runs.get(id));
      if(prior){
        if(prior.name!==name || prior.category!==category || prior.microseconds!==microseconds || prior.source!==source)
          throw Error('A different run already uses the receipt.');
        return prior;
      }
      const row=(await get(categories.get(category)))??
        (category===levelOneAllBalls.id?levelOneAllBalls:null);
      if(!row)throw Error('Choose a published category.');
      if(row.historicalOnly && source!=='historical')throw Error('This category currently accepts only historical times.');
      if(row.trial && source==='companion' || !row.trial && source==='traversal')throw Error('The run source does not match the category.');
      const record=!row.best || microseconds<row.best.microseconds;
      const bonus=record && source!=='historical';
      const run={id,name,category,microseconds,source,bonus,at:Date.now()};
      runs.add(run);
      if(record)categories.put({...row,best:{name,microseconds,source}});
      if(bonus){const wallet=await profile(profiles,name);profiles.put({...wallet,credits:wallet.credits+1});}
      return run;
    });
  }
  async function snapshot(name){
    name=nameOf(name);
    return transaction('readonly',async(categories,profiles,runs)=>{
      const all=await get(categories.getAll());
      const times=(await get(runs.index('name').getAll(name))).sort((a,b)=>a.microseconds-b.microseconds);
      return {name,categories:all.filter(c=>c.owner===name || times.some(r=>r.category===c.id)).map(c=>({
        title:c.title,owner:c.owner,times:times.filter(r=>r.category===c.id).slice(0,5)
          .map(({source,microseconds,bonus})=>({source,microseconds,bonus}))
      }))};
    });
  }
  return {view,postCategory,submit,snapshot};
}
