import {minimapPins,resolvePinSet} from './minimap-pins.js';

// Field order in JSON objects is immaterial. Pin order, identity, enabled
// state, every coordinate and both source and display angles are significant.
function same(a,b){
  if(a===b)return true;
  if(!a || !b || typeof a!=='object' || typeof b!=='object' || Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length && keys.every(k=>Object.hasOwn(b,k) && same(a[k],b[k]));
}

export function pinWorkspaceOwners({currentMapId,store=minimapPins}){
  function active(id){
    if(id!==currentMapId())throw Error('Open '+id+' to review its minimap pins.');
  }
  return [{
    kind:'pins',
    list(){
      const id=currentMapId();
      return id && store.hasStoredSet(id)?[{id,label:'Minimap pins and angle · '+id}]:[];
    },
    read(id){
      active(id);
      return store.readStoredSet(id);
    },
    validate(payload,id){
      active(id);
      // Reject a lossy import before the recovery plan or any owner is written.
      if(!same(payload,resolvePinSet(payload,id)))throw Error('Expected an exact minimap pin set v1.');
    },
    matches:same,
    put(id,payload,expected){
      active(id);
      store.restoreStoredSet(id,payload,expected);
    }
  }];
}
