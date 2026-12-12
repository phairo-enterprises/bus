import {workspaceRecovery,withWorkspaceLock} from './workspace-recovery.js';

export const workspaceFileLimit=96e6;
const format='max-development-workspace';
const keyOf=(kind,id)=>kind+'/'+id;
const choicesFor=owner=>owner.choices??['keep',owner.copyId?'copy':'replace'];
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const label=value=>typeof value==='string' && value.length>0 && value.length<=512 && !/[\x00-\x1f]/.test(value);
const fields=(object,names)=>object && typeof object==='object' && Object.keys(object).length===names.length &&
  names.every(name=>Object.hasOwn(object,name));
function bounded(text){
  if(typeof text!=='string' || text.length>workspaceFileLimit || new Blob([text]).size>workspaceFileLimit)
    throw Error('Choose a workspace file up to 96 MB.');
  return text;
}
function identity(kind,id,title){
  if(!label(id) || !label(title))throw Error('Invalid workspace item identity or title.');
  return {key:keyOf(kind,id),kind,id,label:title};
}
function changed(row){return Error(row.label+' changed. Review workspace conflicts again.');}

// Only explicit application owners participate. No origin-wide storage scan,
// automatic activation, play, publication or implicit replacement.
export function createWorkspace({owners,reviewLabel,storage=globalThis.localStorage,factory=globalThis.indexedDB}){
  const catalog=new Map(),reviews=new WeakMap(),journal=workspaceRecovery({storage,factory});
  for(const owner of owners){
    if(!/^[a-z][\w-]{0,63}$/i.test(owner.kind) || catalog.has(owner.kind))throw Error('Invalid workspace owner.');
    catalog.set(owner.kind,owner);
  }
  function requireOwner(kind){
    const owner=catalog.get(kind);
    if(!owner)throw Error('Unsupported workspace catalog. Open the original workspace application.');
    return owner;
  }
  async function list(){
    const rows=new Map();
    for(const [kind,owner] of catalog){
      for(const {id,label:title} of await owner.list()){
        const row=identity(kind,id,title);
        if(rows.has(row.key))throw Error('Duplicate workspace item '+title+'.');
        rows.set(row.key,row);
      }
    }
    return [...rows.values()];
  }
  async function exportText(keys){
    const selected=new Set(keys);
    if(!selected.size || selected.size>2048)throw Error('Select 1–2048 workspace items.');
    const rows=[];
    let size=0;
    for(const {kind,id,label,key} of await list()){
      if(!selected.delete(key))continue;
      const owner=catalog.get(kind),payload=await owner.read(id);
      if(payload==null)throw Error(label+' is no longer available.');
      await owner.validate(payload,id);
      const row={kind,id,label,payload};
      size+=JSON.stringify(row).length;
      if(size>workspaceFileLimit)throw Error('Workspace exceeds 96 MB. Select fewer items.');
      rows.push(row);
    }
    if(selected.size)throw Error('Workspace selection changed. Choose the files again.');
    return bounded(JSON.stringify({format,version:1,partial:true,rows}));
  }
  async function matches(owner,actual,row){
    if(actual==null)return false;
    return owner.matches?owner.matches(actual,row.payload,row.target??row.id,row.id):equal(actual,row.payload);
  }
  async function preview(text){
    bounded(text);
    let packet;
    try{packet=JSON.parse(text.replace(/^\uFEFF/,''));}catch{throw Error('Invalid workspace JSON.');}
    if(!fields(packet,['format','version','partial','rows']) || packet.format!==format ||
      packet.version!==1 || packet.partial!==true || !Array.isArray(packet.rows) || !packet.rows.length ||
      packet.rows.length>2048)throw Error('Choose a MAX development workspace v1 selection.');
    const seen=new Set(),plan=[],rows=[];
    for(const entry of packet.rows){
      if(!fields(entry,['kind','id','label','payload']) || entry.payload==null)throw Error('Invalid workspace item.');
      const owner=requireOwner(entry.kind),row=identity(entry.kind,entry.id,entry.label);
      if(seen.has(row.key))throw Error('Duplicate workspace item '+row.label+'.');
      seen.add(row.key);
      await owner.validate(entry.payload,row.id);
      const prior=structuredClone(await owner.read(row.id)??null);
      const status=prior===null?'add':await matches(owner,prior,entry)?'same':'conflict';
      const choices=status==='conflict'?[...choicesFor(owner)]:[];
      // A file caption cannot identify the destination of a replacement.
      // Display the validated source and the actual local owner side by side.
      if(reviewLabel){
        const title=value=>identity(row.kind,row.id,reviewLabel(row.kind,row.id,value)).label;
        row.label=title(entry.payload);
        if(status==='conflict')row.currentLabel=title(prior);
      }
      rows.push({...row,status,choices:[...choices]});
      plan.push({...row,status,choices,prior,payload:entry.payload});
    }
    // Bind acceptance to the reviewed file and the actual destination state.
    const review={rows,partial:true};
    reviews.set(review,plan);
    return review;
  }
  function checkPlan(plan,status){
    if(!Array.isArray(plan) || !plan.length || !label(status?.id) || status.partial!==true ||
      !Number.isSafeInteger(status.done) || status.done<0 || status.done>plan.length ||
      !Number.isSafeInteger(status.skipped) || status.skipped<0 || status.total>2048 ||
      status.total!==plan.length+status.skipped)throw Error('Invalid workspace recovery plan.');
    // Preserve all source and copy reservations, including completed steps.
    // Two empty targets can otherwise validate independently before colliding.
    const reserved=new Set();
    for(const row of plan){
      if(!label(row?.kind) || !label(row.id) || !label(row.label) || !label(row.target) ||
        row.payload==null || row.expected===undefined)throw Error('Invalid workspace recovery item.');
      for(const id of row.id===row.target?[row.id]:[row.id,row.target]){
        const key=keyOf(row.kind,id);
        if(reserved.has(key))throw Error('Invalid workspace recovery target.');
        reserved.add(key);
      }
    }
  }
  async function apply({plan,status}){
    checkPlan(plan,status);
    // Validate the entire remaining selection before the first write. A tab
    // may have edited a later item since the recovery checkpoint.
    for(const row of plan.slice(status.done)){
      const owner=requireOwner(row.kind);
      if(row.target!==row.id){
        if(!owner.copyId || !choicesFor(owner).includes('copy') || row.expected!==null)
          throw Error('Invalid workspace recovery copy.');
      }else if(row.expected!==null && !choicesFor(owner).includes('replace')){
        throw Error('Invalid workspace recovery replacement.');
      }
      await owner.validate(row.payload,row.id);
      const current=await owner.read(row.target)??null;
      if(!equal(current,row.expected) && !await matches(owner,current,row))throw changed(row);
    }
    for(const row of plan.slice(status.done)){
      const owner=requireOwner(row.kind);
      const actual=await owner.read(row.target)??null;
      if(!await matches(owner,actual,row)){
        if(!equal(actual,row.expected))throw changed(row);
        await owner.put(row.target,structuredClone(row.payload),structuredClone(row.expected),row.id);
        if(!await matches(owner,await owner.read(row.target),row))
          throw Error('Could not verify retained '+row.label+'. Resume from Saved work.');
      }
      await journal.advance(status);
      status.done++;
    }
    await journal.clear(status);
    return status;
  }
  function restore(review,decisions={}){
    // Capture the confirmed choices before another tab can delay the writer.
    // Further edits to the review page need a separate Restore command.
    const confirmed={...decisions};
    return withWorkspaceLock(async()=>{
      const rows=reviews.get(review);
      if(!rows)throw Error('Preview the workspace before restoring.');
      if(await journal.status())throw Error('Resume or discard the pending restore first.');
      const keys=new Set(rows.map(row=>row.key)),plan=[];
      for(const row of rows){
        const owner=catalog.get(row.kind);
        const choice=row.status==='conflict'?confirmed[row.key]:row.status;
        if(row.status==='conflict' && !row.choices.includes(choice))
          throw Error('Choose a conflict resolution for '+row.label+'.');
        if(!equal(await owner.read(row.id)??null,row.prior))throw changed(row);
        if(choice==='keep' || choice==='same')continue;
        const {kind,id,label,payload}=row;
        const target=choice==='copy'?await owner.copyId(id,payload):id;
        const key=identity(kind,target,label).key;
        if(choice==='copy' && (keys.has(key) || await owner.read(target)!=null))throw Error('Workspace copy ID is occupied.');
        keys.add(key);
        plan.push({kind,id,label,payload,target,expected:choice==='copy'?null:row.prior});
      }
      const status={id:crypto.randomUUID(),done:0,total:rows.length,skipped:rows.length-plan.length,partial:true};
      if(!plan.length)return status;
      await journal.stage(status,plan);
      reviews.delete(review);
      return apply({plan,status});
    });
  }
  // A second tab may have finished a restore and started another while a
  // confirmation was open. A decision belongs to the displayed plan only.
  function confirm(status,expected){
    if(expected!==undefined&&!equal(status,expected))throw Error('Workspace recovery changed. Reopen Saved work.');
  }
  return {list,exportText,preview,restore,
    pending:async()=>journal.status(),
    resume:expected=>withWorkspaceLock(async()=>{
      const retained=await journal.read();
      confirm(retained.status,expected);
      return apply(retained);
    }),
    discard:expected=>withWorkspaceLock(async()=>{
      const status=await journal.status();
      confirm(status,expected);
      if(status)await journal.clear(status);
    })
  };
}
