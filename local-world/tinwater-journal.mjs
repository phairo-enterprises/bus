import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Worker,workerData,parentPort} from 'node:worker_threads';
import {DatabaseSync} from 'node:sqlite';

const hash=value=>createHash('sha256').update(value).digest('hex');
const fail=(status,message)=>Object.assign(Error(message),{status});
const editions={
  tinwater:{binding:'76e74a30ccc72b6a531db5174087876f4471c4e5d03e27c90028f73c39986b61',source:'trusted-tinwater-repair'},
  'mill-verge':{binding:'21b44f89eff1dfcd2017bb69e3ceb7bed42266592509fa18d5f330d35ce9c2d0',source:'trusted-balanced-ack'}
};
const loading=new Map();

export function ownerFor(req,profile){
  const name=profile?'__Secure-hs-profile':'__Secure-hs-cabinet';
  const cookies=(req.headers.cookie??'').split(';').map(s=>s.trim()).filter(s=>s.startsWith(name+'='));
  const token=cookies.length===1?cookies[0].slice(name.length+1):null;
  if(!/^[a-f0-9]{64}$/.test(token) || (profile && hash(token)!==profile))throw fail(401,'Reopen the original local seat.');
  return hash(profile?'hollow-soul:world:v1:'+token:token);
}
function readSlot(dataDir,owner,edition){
  const db=new DatabaseSync(join(dataDir,'kilnreach.sqlite'),{readOnly:true});
  try{
    db.exec('BEGIN');
    if(!db.prepare('SELECT 1 FROM guests WHERE owner=?').get(owner))throw fail(401,'Unknown campaign seat.');
    const tables=new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(t=>t.name));
    const row=tables.has('two_body_slots') && db.prepare('SELECT save,revision FROM two_body_slots WHERE owner=? AND slot=?').get(owner,edition);
    if(!row)throw fail(404,'This seat has no journal for this edition.');
    const inputs=tables.has('two_body_inputs')?db.prepare(
      'SELECT id,command,actor,expected,receipt FROM two_body_inputs WHERE owner=? AND slot=? ORDER BY rowid'
    ).all(owner,edition).map(r=>({...r,receipt:JSON.parse(r.receipt)})):[];
    const yard=edition==='tinwater' && tables.has('tinwater_yards')?db.prepare('SELECT yard FROM tinwater_yards WHERE owner=?').get(owner)?.yard:null;
    db.exec('COMMIT');
    return {...row,inputs,yard:yard?JSON.parse(yard):null};
  }finally{db.close();}
}

export function readPartyJournal(req,library,profile,edition){
  if(!Object.hasOwn(editions,edition))throw fail(404,'Unknown local two-body edition.');
  const owner=ownerFor(req,profile),key=library.libraryId+'/'+owner+'/'+edition;
  if(loading.has(key))return loading.get(key);
  const result=new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:{task:'party-opening',library,owner,edition}});
    worker.once('message',packet=>packet.error?reject(fail(packet.status,packet.error)):resolve(packet));
    worker.once('error',reject);
    worker.once('exit',code=>{if(code)reject(fail(503,'Could not read the two-body journal.'));});
  }).finally(()=>loading.delete(key));
  loading.set(key,result);
  return result;
}

if(workerData?.task==='party-opening'){
  try{
    const {library,owner,edition}=workerData,base=join(dirname(library.module),'edition','Two-Body');
    const row=readSlot(library.dataDir,owner,edition),source=JSON.parse(row.save??await readFile(join(base,edition+'.json'),'utf8'));
    if(source.sourceBinding!==editions[edition].binding || source.replay.journal.length!==row.revision)throw fail(409,'Unrecognized two-body edition.');
    const entry=join(base,editions[edition].source,'authority','source','engine-game','campaign','party-rebuild','first-region-party-session.mjs');
    const {createFirstRegionPartySession}=await import(pathToFileURL(entry).href);
    const party=createFirstRegionPartySession({replay:source.replay}).getAcceptedState().party;
    parentPort.postMessage({schema:'max.two-body-journal.v1',edition,revision:row.revision,source,party,yard:row.yard,inputs:row.inputs});
  }catch(error){
    parentPort.postMessage({error:error.status?error.message:'Could not restore the pinned local two-body edition.',status:error.status??503});
  }
}
