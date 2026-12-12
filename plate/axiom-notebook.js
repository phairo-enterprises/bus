import {privateWorkStore} from './private-work-store.js';

// Each saved revision is immutable. A second tab can save a competing draft
// without replacing or deleting an earlier version. No credentials are stored.
export function gaugeNotebook(browser,call,getHost,current){
  const store=privateWorkStore(browser);
  async function group(){
    if(!current())throw Error('Gauge session changed.');
    // The end-of-ledger read returns the authenticated owner without the history.
    const {scope,owner}=await call({type:'history',offset:0xffffffff});
    if(!current()||!owner)throw Error('Gauge participant unavailable.');
    if(scope==='device')return JSON.stringify([scope,owner]);
    const host=getHost?.();
    if(scope!=='shared'||!host?.server||!host.database)throw Error('Shared Gauge identity unavailable.');
    return JSON.stringify([scope,new URL(host.server).origin,host.database,owner]);
  }
  async function check(meta){
    if(meta.group!==await group())throw Error('Gauge participant changed.');
  }
  return {
    check,
    async list(kind){
      const rows=await store.list('gauge-'+kind,await group());
      return rows.sort((a,b)=>b.at-a.at||a.key.localeCompare(b.key));
    },
    async read(meta){
      await check(meta);
      const value=await store.get(meta.key);
      if(!value||value.key!==meta.key||value.group!==meta.group||value.category!==meta.category)
        throw Error('Saved Gauge work unavailable. Refresh the list.');
      return value;
    },
    async save(kind,title,body,visit){
      const id=crypto.randomUUID(),category='gauge-'+kind;
      const meta={key:category+'/'+id,category,group:await group(),at:Date.now(),title};
      const value={...meta,body:structuredClone(body),id};
      await store.add(meta,value,()=>current()&&visit());
      return value;
    },
    async remove(meta,visit){
      await check(meta);
      await store.remove(meta.key,()=>current()&&visit());
    }
  };
}
