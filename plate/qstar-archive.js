import {verifyQStarHistory} from './qstar-peer.js';

const format='max-qstar-history/1',limit=32*1024*1024;
const matches=re=>value=>typeof value==='string' && re.test(value);
const uuid=matches(/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i);
const prior=id=>id===null||uuid(id);
const publicKey=matches(/^B[A-Za-z0-9_-]{85}[AEIMQUYcgkosw048]$/);
const signature=matches(/^[A-Za-z0-9_-]{85}[AQgw]$/);
const unsigned=n=>Number.isSafeInteger(n)&&n>=0;
const positive=n=>unsigned(n)&&n>0&&n<Number.MAX_SAFE_INTEGER;
const text=max=>s=>typeof s==='string'&&s.length<=max&&s.trim().length>0;

// Only the public event vocabulary can cross the file boundary. Never remove
// extra fields from a signed body: removing even one invalidates the signature.
const common={op:text(12),id:uuid,actor:publicKey,name:text(64),at:unsigned,n:positive};
const fields={
  term:{prior,epoch:positive},create:{task:uuid,title:text(120)},
  offer:{task:uuid,to:publicKey,term:uuid,previous:prior,expiresAt:unsigned},
  decline:{task:uuid,token:uuid},accept:{task:uuid,token:uuid},
  assign:{task:uuid,token:uuid,acceptance:uuid},replica:{task:uuid,assignment:uuid},
  progress:{task:uuid,assignment:uuid,note:text(600)},complete:{task:uuid,assignment:uuid,note:text(600)},
  cancel:{task:uuid}
};
function exact(value,schema){
  return !!value && typeof value==='object' && !Array.isArray(value) &&
    Object.keys(value).length===Object.keys(schema).length &&
    Object.entries(schema).every(([key,test])=>Object.hasOwn(value,key)&&test(value[key]));
}
function body(value){
  return typeof value?.op==='string' && Object.hasOwn(fields,value.op) &&
    exact(value,{...common,...fields[value.op]});
}
function check(data){
  if(!exact(data,{format:v=>v===format,venueId:uuid,by:publicKey,at:unsigned,events:Array.isArray,seal:signature}))
    throw Error('Invalid Q-Star history archive.');
  for(const entry of data.events){
    if(!exact(entry,{body,sig:signature}) || JSON.stringify(entry).length>8192)
      throw Error('Unsupported Q-Star event or non-public field.');
  }
}
function checkSize(size){
  if(!unsigned(size)||size>limit)throw Error('Q-Star history files support up to 32 MiB.');
}
export async function encodeQStarArchive(peer){
  const data={format,...await peer.archive()};
  check(data);
  const file=new Blob([JSON.stringify(data)],{type:'application/json'});
  checkSize(file.size);
  return file;
}
export async function readQStarArchive(file,signal){
  signal?.throwIfAborted();
  checkSize(file.size);
  const bytes=await file.arrayBuffer();
  signal?.throwIfAborted();
  checkSize(bytes.byteLength);
  let data;
  try{data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}
  catch{throw Error('Choose a complete UTF-8 Q-Star history file.');}
  check(data);
  const tasks=await verifyQStarHistory(data,signal);
  return {...data,tasks};
}
