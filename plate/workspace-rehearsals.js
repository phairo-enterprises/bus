import {newRehearsalId} from './rehearsal-actor.js';

// A rehearsal definition travels without a body, writer lease or simulated
// position. An orphaned checkpoint also occupies its original identity.
export function rehearsalWorkspaceOwners(store){
  if(!store)return [];
  const transfer=store.transfer;
  const validate=(payload,id)=>{
    if(!payload||payload.id!==id)throw Error('Invalid rehearsal source identity.');
    const row=transfer.validate(payload);
    if(JSON.stringify(row)!==JSON.stringify(payload))throw Error('Expected an exact saved rehearsal definition.');
  };
  return [{
    kind:'rehearsal',choices:['keep','copy'],copyId:newRehearsalId,
    list:()=>store.list().filter(row=>!row.error).map(({id,name,revision})=>({id,label:name+' · r'+revision+' · '+id.slice(-8)})),
    read:transfer.read,validate,
    matches:(actual,row,target)=>JSON.stringify(actual)===JSON.stringify({...row,id:target}),
    put(target,payload,expected,id){
      if(expected!==null)throw Error('A workspace cannot replace an existing rehearsal.');
      validate(payload,id);
      transfer.add({...payload,id:target});
    }
  }];
}
