import {spiralPlates} from './dev-spiral-path.js';
import {createSpiralChallenges} from './spiral-challenge-store.js';

// A workspace can be opened away from the courtyard. PB-04 validates each
// supporting slab against the same published strip used by the local game.
const courtyard={id:'backup-strats',space:{plates:spiralPlates}};

// Compare the complete native definition, including revision and ordered
// surface references. JSON object key order has no effect on identity.
function equal(a,b){
  if(a===b)return true;
  if(!a || !b || typeof a!=='object' || typeof b!=='object' || Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length && keys.every(k=>Object.hasOwn(b,k) && equal(a[k],b[k]));
}

export function challengeWorkspaceOwners(storage){
  const catalog=createSpiralChallenges(storage,()=>courtyard);
  function validate(payload,id){
    if(payload?.id!==id)throw Error('Dev Spiral challenge identity mismatch.');
    // Reject extra fields before a recovery journal can contain progress.
    const {row}=catalog.stageImport(payload);
    if(!equal(row,payload))throw Error('Expected only a canonical Dev Spiral challenge definition.');
  }
  return [{
    kind:'challenge',choices:['keep'],
    list:()=>catalog.list().filter(r=>Number.isSafeInteger(r.revision) && r.revision>0)
      .map(({id,name,revision})=>({id,label:'Dev Spiral · '+name.replace(/[\x00-\x1f]/g,' ')+' · r'+revision})),
    read:catalog.lookup,validate,matches:equal,
    put(target,payload,expected,id){
      if(target!==id || expected!==null)throw Error('Dev Spiral restore can only add a missing challenge.');
      validate(payload,id);
      return catalog.importDefinition(payload);
    }
  }];
}
