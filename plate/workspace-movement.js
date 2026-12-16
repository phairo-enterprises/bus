import {createMovementLibrary,readVariant} from './component-traversal.js';
import {macroReference,movementMacros,readMovementMacro} from './movement-macro.js';

// Accept reordered JSON fields, but never silently drop a field or change
// a revision. The variant reader separately checks the ordered source digest.
function equal(a,b){
  if(a===b)return true;
  if(!a || !b || typeof a!=='object' || typeof b!=='object' || Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length && keys.every(k=>Object.hasOwn(b,k) && equal(a[k],b[k]));
}

function owner({kind,records,read,decode,save,newId,replace=false}){
  function list(){
    return records().filter(row=>row.format && row.id.length<=512 && !/[\x00-\x1f]/.test(row.id)).map(row=>{
      const name=row.name.replace(/[\x00-\x1f]/g,' ').slice(0,460);
      return {id:row.id,label:row.revision?name+' · revision '+row.revision:name+(row.version===2?' · Flight macro':' · Gravy macro')};
    });
  }
  function validate(payload,id){
    if(payload?.id!==id)throw Error('Workspace movement identity changed.');
    const row=decode(payload);
    if(!equal(row,payload))throw Error('Unsupported fields in workspace movement record.');
    return row;
  }
  // The journal chooses a stable target before any write. Never generate
  // another fork on resume or reset the revision on an imported copy.
  function atTarget(payload,id){
    return kind==='movement-macro' && payload.version===2 && payload.id!==id?
      {...payload,id,parent:macroReference(payload)}:{...payload,id};
  }
  function copyId(id,payload){
    const target=newId();
    validate(atTarget(payload,target),target);
    return target;
  }
  function matches(actual,payload,target){
    return equal(actual,atTarget(payload,target));
  }
  function put(target,payload,expected,id){
    if(expected!=null && (!replace || target!==id))throw Error('Workspace movement target changed.');
    const row=validate(payload,id);
    const saved=save(atTarget(row,target),expected);
    if(!matches(saved,row,target))throw Error('Workspace movement revision changed.');
  }
  return {kind,list,read,validate,copyId,matches,put,choices:replace?['keep','copy','replace']:['keep','copy']};
}

export function movementWorkspaceOwners(storage){
  const variants=createMovementLibrary(storage),macros=movementMacros(storage);
  return [
    // Normal variant replacement increments the local revision. Preserve
    // both histories instead of assigning a different revision to a source.
    owner({kind:'movement-variant',records:variants.variants,read:variants.openVariant,decode:readVariant,
      newId:()=>'variant-'+crypto.randomUUID(),save:row=>variants.importVariant(row)}),
    owner({kind:'movement-macro',records:macros.list,read:macros.open,decode:readMovementMacro,replace:true,
      newId:()=>crypto.randomUUID(),save:(row,prior)=>prior==null?macros.save(row):macros.save(row,'replace',prior)})
  ];
}
