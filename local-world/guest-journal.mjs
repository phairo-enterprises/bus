import {createHash} from 'node:crypto';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {parentPort,workerData} from 'node:worker_threads';
import {DatabaseSync} from 'node:sqlite';

// Read one authenticated guest's immutable snapshot. A concurrent command
// can commit before or after this read without splitting its input and reply.
async function archive({root,data,owner}){
  const db=new DatabaseSync(path.join(data,'kilnreach-guests.sqlite'),{readOnly:true,timeout:1000});
  let row,inputs,replies;
  try{
    db.exec('BEGIN');
    row=db.prepare('SELECT edition,revision,replay FROM guests WHERE owner=?').get(owner);
    if(!row)return {status:401};
    inputs=db.prepare('SELECT request_id,action,expected FROM inputs WHERE owner=? ORDER BY rowid').all(owner);
    replies=db.prepare('SELECT request_id,revision,exchange FROM spoken_replies WHERE owner=? ORDER BY rowid').all(owner);
  }finally{db.close();}

  // Decode only previously accepted inputs using the installed edition. The
  // DB is already closed, and this worker has no command or save interface.
  const legacy=await import(pathToFileURL(path.join(root,'campaign-server','campaign.mjs')).href);
  if(row.edition!==legacy.edition)return {status:409};
  const stored=row.replay?JSON.parse(row.replay):undefined;
  const session=legacy.openCampaign(stored),replay=session.exportReplay();
  const acceptedState=session.getAcceptedState(),view=legacy.projection(session,replay);
  if(replay.journal.length!==row.revision || acceptedState.revision!==row.revision ||
     view.journalHead!==replay.stateHash || (stored && replay.replayHash!==stored.replayHash))return {status:409};
  const directory=process.platform==='win32'?data.toLowerCase():data;
  const scope=createHash('sha256').update('max-guest-journal-v1\0'+directory+'\0'+owner).digest('hex');
  const body=JSON.stringify({schema:'max.kilnreach-journal.v1',scope,edition:row.edition,revision:row.revision,
    replay,acceptedState,view,inputs,replies:replies.map(r=>({...r,exchange:JSON.parse(r.exchange)}))});
  return {status:200,body};
}
if(parentPort)archive(workerData).then(result=>parentPort.postMessage(result),()=>parentPort.postMessage({status:503}));
