import {selectedScene,parseSceneSnapshot} from '../world/scene-snapshots.js';
import {nativeTrialReference,readNativeTrials} from './native-movement-trials.js';
import {privateWorkStore} from './private-work-store.js';
import {replayDigest} from './replay-digest.js';

const category='native-movement-trials',prefix='wf.native-movement-trials.v1/';
const pattern=/^wf\.native-movement-trials\.v1\/([a-f0-9]{64})\/(0|[1-9]\d*)-(0|[1-9]\d*)-([a-f0-9]{64})$/;
function parseKey(id){
  const parts=typeof id==='string' && pattern.exec(id);
  return parts && Number.isSafeInteger(+parts[3]) && +parts[2]<=+parts[3]?parts:null;
}
function identity(id){
  const parts=parseKey(id);
  if(!parts)throw Error('Invalid native movement trial key.');
  return parts;
}

// The ordinary reader checks the scene's upper tick bound. The trial can
// finish earlier than its source. Derive that bound without carrying a scene.
function through(record){
  return Math.max(0,record.details.at(-1)?.[0]??0,record.checkpoints.at(-1)?.[0]??0,
    record.exact.steps.at(-1)?.tick??0);
}
function validate(row,id){
  const [,reference,first,last,digest]=identity(id);
  if(!row?.nativeRecording)throw Error('Reopen the original native recording to export this trial.');
  if(Object.keys(row).length!==2 || typeof row.text!=='string' || replayDigest(row.text)!==digest)
    throw Error('Missing or changed movement trial bytes.');
  const record=row.nativeRecording;
  if(record.format!=='wf-courtyard-movement-2' || Object.keys(record).length!==5 ||
     !Array.isArray(record.details) || !Array.isArray(record.checkpoints) || !Array.isArray(record.exact?.steps))
    throw Error('The original native recording is required.');
  const evidence={session:{tick:through(record)},sharedPlate:{nativeRecording:record}};
  const run=readNativeTrials(evidence,row.text);
  if(run.reference!==reference || run.first!==+first || run.last!==+last)
    throw Error('Movement trial recording or interval changed.');
}

export function trialWorkspaceOwners({scene=selectedScene,storage=globalThis.localStorage,factory=globalThis.indexedDB}={}){
  const archive=factory?privateWorkStore({indexedDB:factory},{createOnRead:false}):null;
  function selected(){
    const file=typeof scene==='function'?scene():scene;
    return file?.branch??(file?.text?parseSceneSnapshot(file.text):file);
  }
  const archived=reference=>archive?archive.list(category,reference):[];
  async function list(){
    const source=selected();
    if(!source?.sharedPlate?.nativeRecording)return [];
    const reference=nativeTrialReference(source),start=prefix+reference+'/';
    const keys=new Set((await archived(reference)).map(row=>row.key));
    // The older store has no index. Enumerate key names only.
    for(let i=0;i<(storage?.length??0);i++){
      const key=storage.key(i);
      if(key?.startsWith(start))keys.add(key);
    }
    const rows=[];
    for(const id of [...keys].sort()){
      const parts=parseKey(id);
      if(!parts || parts[1]!==reference)continue;
      const [,ref,first,last,digest]=parts;
      rows.push({id,label:'Trial '+digest.slice(-8)+' · ticks '+first+'–'+last+
        ' · requires original scene with recording '+ref.slice(0,12)});
    }
    return rows;
  }
  async function read(id){
    const [,reference]=identity(id);
    // Match Saved work precedence. A damaged private entry must never be
    // replaced by an older local copy with the same name.
    const state=await archive?.describe(id),entry=state?.entry;
    const indexed=entry?.category===category && entry.group===reference;
    const text=indexed?await archive.get(id):storage?.getItem(id);
    if(text==null)return entry || state?.hasOriginal?{occupied:true}:null;
    const source=selected(),record=source?.sharedPlate?.nativeRecording;
    if(!record || nativeTrialReference(source)!==reference)return {text};
    if(!Number.isSafeInteger(source.session?.tick) || source.session.tick<through(record))
      throw Error('Native recording extends beyond the saved scene.');
    return {text,nativeRecording:record};
  }
  async function put(target,row,expected,id){
    const [,group]=identity(id);
    function available(){
      if(target!==id || expected!=null || storage?.getItem(id)!=null)
        throw Error('Movement trial changed. Review workspace conflicts again.');
      return true;
    }
    // Private work adds the index and exact bytes in one insert-only
    // transaction. A quota failure must not spill into the legacy store.
    if(archive)return archive.add({key:id,category,group},row.text,available);
    available();
    storage.setItem(id,row.text);
    if(storage.getItem(id)!==row.text)throw Error('Movement trial could not be retained.');
  }
  // A copy or replacement would sever the content-addressed key. Import
  // stores only trial bytes. Reopen by selecting the matching scene later.
  return [{kind:'native-trial',choices:['keep'],list,read,validate,put,
    matches:(actual,row)=>actual.text===row.text}];
}
