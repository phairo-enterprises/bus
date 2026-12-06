import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {Worker,workerData,parentPort} from 'node:worker_threads';
import {DatabaseSync} from 'node:sqlite';
import {canonicalJson} from './cards/referee/state/canonical-json.js';
import {ownerFor} from './tinwater-journal.mjs';

const openingDigest='9bdad06367ed826207db2247c0788a4755db85c370ea2f471e3655656e36dd99';
const historicalBinding='sha256:7c9ff9bd908146d7d45b5f4f15e17478ce5262588dad68ff1792dc52b75fbda1';
const nativeBinding='sha256:9774747e7cd7a3b2155ce9998deb47f0d39fa641ea6f9f3bddc5ceb921f2c224';
const loading=new Map();
const hash=value=>createHash('sha256').update(value).digest('hex');
const fail=(status,message)=>Object.assign(Error(message),{status});
function sameOpeningParty(session,expected){
  const party=session.getAcceptedState().party;
  if(party.world.bindingHash!==nativeBinding)return false;
  party.world.bindingHash=historicalBinding;
  return 'sha256:'+hash(canonicalJson(party))===expected;
}
function readSlot(dataDir,owner){
  const db=new DatabaseSync(join(dataDir,'kilnreach.sqlite'),{readOnly:true,timeout:1000});
  try{
    db.exec('BEGIN');
    if(!db.prepare('SELECT 1 FROM guests WHERE owner=?').get(owner))throw fail(401,'Unknown private seat.');
    const hasSlot=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='preserve_slots'").get();
    const row=hasSlot && db.prepare('SELECT revision,replay FROM preserve_slots WHERE owner=?').get(owner);
    if(!row)throw fail(404,'This seat has no Quiet Station journal.');
    const inputs=db.prepare('SELECT expected,command FROM preserve_inputs WHERE owner=? ORDER BY expected').all(owner);
    db.exec('COMMIT');
    return {...row,inputs};
  }finally{db.close();}
}
async function restore(library,owner){
  const {revision,replay:stored,inputs}=readSlot(library.dataDir,owner);
  const base=join(dirname(library.module),'edition','Quiet-Station');
  const bytes=await readFile(join(base,'start.json'));
  if(hash(bytes)!==openingDigest)throw fail(409,'Unrecognized Quiet Station opening.');
  const seed=JSON.parse(bytes),replay=stored?JSON.parse(stored):seed;
  const {replayHash,...history}=replay;
  if(!Array.isArray(replay.journal) || replay.journal.length!==revision ||
    'sha256:'+hash(canonicalJson(history))!==replayHash ||
    !isDeepStrictEqual(replay.journal.slice(0,seed.journal.length),seed.journal))
    throw fail(409,'This Quiet Station journal has a different source history.');
  const entry=join(base,'source','engine-game','campaign','party-rebuild','first-region-party-session.mjs');
  const {createFirstRegionPartySession}=await import(pathToFileURL(entry).href),session=createFirstRegionPartySession();
  // The shipped opening predates a binding revision. Its original launcher
  // verifies this substitution only at genesis and at the r3814 checkpoint.
  if(!sameOpeningParty(session,seed.genesisHash))throw fail(409,'Quiet Station’s opening binding has changed.');
  for(const [index,request] of replay.journal.entries()){
    if(session.submit(request).duplicate)throw fail(409,'Duplicate historical Quiet Station command.');
    if(index+1===seed.journal.length && !sameOpeningParty(session,seed.stateHash))
      throw fail(409,'The Quiet Station opening did not restore.');
  }
  if(replayHash!==seed.replayHash && !isDeepStrictEqual(session.exportReplay(),replay))
    throw fail(409,'The Quiet Station journal head did not restore.');
  return {schema:'max.quiet-station-journal.v1',edition:'quiet-station',revision,sourceSha256:openingDigest,
    replay,inputs,acceptedState:session.getAcceptedState()};
}
export function readPreserveJournal(req,library,profile){
  const owner=ownerFor(req,profile),key=library.libraryId+'/'+owner;
  if(loading.has(key))return loading.get(key);
  const result=new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:{task:'quiet-station',library,owner}});
    worker.once('message',value=>value.error?reject(fail(value.status,value.error)):resolve(value));
    worker.once('error',reject);
    worker.once('exit',code=>{if(code)reject(fail(503,'Could not read the Quiet Station journal.'));});
  }).finally(()=>loading.delete(key));
  loading.set(key,result);
  return result;
}
if(workerData?.task==='quiet-station'){
  try{parentPort.postMessage(await restore(workerData.library,workerData.owner));}
  catch(error){parentPort.postMessage({error:error.status?error.message:'Could not restore the installed Quiet Station edition.',status:error.status??503});}
}
