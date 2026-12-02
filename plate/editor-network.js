let active=null,version=null;
function changed(){
  globalThis.dispatchEvent?.(new Event('max-editor-library-change'));
}
// A stale reply from a retired host must never supply geometry to the next one.
export function updateEditorConnection(connection,nextVersion){
  if(connection===active&&nextVersion===version)return;
  active=connection;version=nextVersion;changed();
}
async function send(connection,packet){
  if(!connection)throw new Error('Join a shared World to use its plate library.');
  const result=await connection(packet);
  if(connection!==active)throw new Error('The shared World changed.');
  return result;
}
export const editorNetwork={
  get connected(){return Boolean(active);},
  async read(){
    const connection=active;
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
  },
  publish(document,expectedRevision=0){return send(active,{op:'publish',document,expectedRevision});},
  subscribe(plateId,itemId,enabled){return send(active,{op:'subscribe',plateId,itemId,enabled});}
};
