let active=null,version=null;
let readGeneration=0,retryAt=Infinity,retryDelay=1000;
function changed(){
  globalThis.dispatchEvent?.(new Event('max-editor-library-change'));
}
// A stale reply from a retired host must never supply geometry to the next one.
export function updateEditorConnection(connection,nextVersion){
  if(connection!==active || nextVersion!==version){
    active=connection;version=nextVersion;
    readGeneration++;retryDelay=1000;
  }else if(!active || Date.now()<retryAt)return;
  retryAt=Infinity;
  changed();
}
async function send(connection,packet){
  if(!connection)throw new Error('Join a shared session to use its plate library.');
  const result=await connection(packet);
  if(connection!==active)throw new Error('The shared session changed.');
  return result;
}
async function readPages(connection){
  for(let attempt=0;attempt<2;attempt++){
    let cursor=0,first=null;
    const plates=[];
    do{
      const page=await send(connection,{op:'read',cursor});
      if(!Array.isArray(page.plates)||!Array.isArray(page.subscriptions)||
        (page.next!==null&&(!Number.isSafeInteger(page.next)||page.next<=cursor)))throw new Error('Invalid shared library page.');
      if(first&&page.version!==first.version)break;
      first??=page;plates.push(...page.plates);cursor=page.next;
      if(cursor===null)return {plates,subscriptions:first.subscriptions,version:first.version};
    }while(cursor!==null);
  }
  throw new Error('The shared plate library changed during loading. Refresh the library.');
}
export const editorNetwork={
  get connected(){return Boolean(active);},
  async read(){
    const generation=++readGeneration;
    retryAt=Infinity;
    try{
      const snapshot=await readPages(active);
      if(generation===readGeneration)retryDelay=1000;
      return snapshot;
    }catch(error){
      // A successful movement receipt can still refer to a catalogue whose
      // geometry never finished loading. Retry it on a later world receipt.
      if(active && generation===readGeneration){
        retryAt=Date.now()+retryDelay;
        retryDelay=Math.min(30000,retryDelay*2);
      }
      throw error;
    }
  },
  publish(document,expectedRevision=0){return send(active,{op:'publish',document,expectedRevision});},
  nameCommunity(plateId,handle,title,expectedRevision){return send(active,{op:'nameCommunity',plateId,handle,title,expectedRevision});},
  chooseExcerpt(plateId,itemId,enabled){return send(active,{op:'chooseExcerpt',plateId,itemId,enabled});},
  subscribe(plateId,itemId,enabled){return send(active,{op:'subscribe',plateId,itemId,enabled});}
};
