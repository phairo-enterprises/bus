import {sceneCatalog} from '../world/scene-catalog.js';
import {parseSceneSnapshot} from '../world/scene-snapshots.js';
import {replayDigest} from './replay-digest.js';

const identifier=id=>typeof id==='string' && id.length>0 && id.length<=512 && !/[\x00-\x1f]/.test(id);
function snapshot(text){
  if(typeof text!=='string' || text.length>36e6 || new Blob([text]).size>36e6)
    throw Error('Choose a scene snapshot up to 36 MB.');
  return parseSceneSnapshot(text);
}

function validate(row,id){
  if(!identifier(id) || row?.id!==id || !identifier(row.name) || row.name!==row.name.trim() || row.name.length>80 ||
     !Number.isSafeInteger(row.version) || row.version<1 || !Number.isSafeInteger(row.tick))
    throw Error('Invalid named scene identity or revision.');
  const imported=Object.hasOwn(row,'sourceId');
  if(Object.keys(row).length!==(imported?7:5) || snapshot(row.work).session.tick!==row.tick)
    throw Error('Saved scene fields or tick changed.');
  if(imported){
    const file=row.original;
    if(!identifier(row.sourceId) || !file || Object.keys(file).length!==2 ||
       typeof file.filename!=='string' || !file.filename)
      throw Error('Missing original scene file.');
    snapshot(file.text);
  }
}
function matches(actual,row,target){
  return actual.id===target && actual.name===row.name && actual.version===row.version && actual.tick===row.tick &&
    actual.work===row.work && actual.sourceId===row.sourceId &&
    actual.original?.filename===row.original?.filename && actual.original?.text===row.original?.text;
}

export function sceneWorkspaceOwners({storage=globalThis.localStorage,factory}={}){
  const catalog=sceneCatalog({storage,factory,validate:parseSceneSnapshot});
  return [{
    kind:'scene',choices:['keep','copy'],copyId:()=>crypto.randomUUID(),
    async list(){
      const rows=await catalog.list({readOnly:true});
      return rows.map(({id,name,version})=>({id,label:name+' · revision '+version}));
    },
    read:catalog.stage,validate,matches,
    put(target,row,expected,id){
      if(expected!=null || row.id!==id || !identifier(target))throw Error('Scene target changed.');
      // A shared import may already name another immutable file here.
      // Derive the same alternate key for all siblings, including on resume.
      return catalog.insert({...row,id:target},()=>'workspace-'+replayDigest(
        JSON.stringify([row.sourceId,row.original.filename,row.original.text])));
    }
  }];
}
