import {DatabaseSync} from 'node:sqlite';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {openMatch,originalTourCardJournal,fail} from './match.mjs';
import {createCardPlatformer} from './platformer.mjs';

const prefix='/api/cards/', cookieName='max-card-player';
const token=()=>randomBytes(32).toString('hex');
const digest=value=>createHash('sha256').update(value).digest('hex');
const exact=(body,fields)=>Object.keys(body).sort().join(',')===fields.sort().join(',');

async function readBody(req) {
  let size=0;
  const chunks=[];
  for await (const chunk of req) {
    size+=chunk.length;
    if (size>2048) throw fail(413,'Card request too large.');
    chunks.push(chunk);
  }
  let body;
  try {body=JSON.parse(Buffer.concat(chunks));} catch {throw fail(400,'Invalid card request.');}
  if (!body || typeof body!=='object' || Array.isArray(body)) throw fail(400,'Expected an object.');
  return body;
}

export function createCardApi({dataDir,origin,titleOrigin}) {
  mkdirSync(dataDir,{recursive:true,mode:0o700});
  const db=new DatabaseSync(join(dataDir,'tables.sqlite'));
  db.exec(`PRAGMA journal_mode=WAL;
    PRAGMA foreign_keys=ON;
    PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS matches(id TEXT PRIMARY KEY, invitation TEXT UNIQUE, revision INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS card_tour_editions(match_id TEXT PRIMARY KEY REFERENCES matches(id), source_revision INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS redeemed(owner TEXT PRIMARY KEY, invitation_hash TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS visits(owner TEXT NOT NULL, visit TEXT NOT NULL, active INTEGER NOT NULL, PRIMARY KEY(owner,visit));
    CREATE UNIQUE INDEX IF NOT EXISTS one_card_focus ON visits(owner) WHERE active=1;
    CREATE TABLE IF NOT EXISTS seats(owner TEXT PRIMARY KEY, match_id TEXT NOT NULL REFERENCES matches(id), seat TEXT NOT NULL, UNIQUE(match_id,seat));
    CREATE TABLE IF NOT EXISTS journal(match_id TEXT NOT NULL REFERENCES matches(id), revision INTEGER NOT NULL, entry TEXT NOT NULL, PRIMARY KEY(match_id,revision));
    CREATE TABLE IF NOT EXISTS accepted(match_id TEXT NOT NULL REFERENCES matches(id), request_id TEXT NOT NULL, seat TEXT NOT NULL, from_revision INTEGER NOT NULL, choice_id TEXT NOT NULL, PRIMARY KEY(match_id,request_id));`);
  const seated=db.prepare('SELECT m.*,s.seat,e.source_revision FROM seats s JOIN matches m ON s.match_id=m.id LEFT JOIN card_tour_editions e ON e.match_id=m.id WHERE s.owner=?');
  const cache=new Map();
  let queue=Promise.resolve();
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {const result=fn();db.exec('COMMIT');return result;}
    catch(error){db.exec('ROLLBACK');throw error;}
  }
  const platformer=createCardPlatformer(db,transaction);
  function engine(table) {
    let saved=cache.get(table.id);
    if (!saved || saved.revision!==table.revision) {
      const entries=db.prepare('SELECT entry FROM journal WHERE match_id=? ORDER BY revision').all(table.id);
      if (entries.length!==table.revision) throw Error('Incomplete card journal');
      saved={revision:table.revision,game:openMatch(table.id,entries.map(row=>JSON.parse(row.entry)),!!table.source_revision)};
      cache.set(table.id,saved);
      if (cache.size>8) cache.delete(cache.keys().next().value);
    }
    return saved;
  }
  function state(owner) {
    const table=seated.get(owner);
    if (!table) return {seat:null};
    const result=engine(table).game.show(table.seat);
    return {...result,waiting:!!table.invitation,...(table.seat==='a'&&table.invitation?{invitation:table.invitation}:{})};
  }
  const focused=db.prepare('SELECT active FROM visits WHERE owner=? AND visit=?');
  function requireFocus(owner,visit) {
    if (focused.get(owner,visit)?.active!==1) {
      throw Object.assign(fail(409,'This card visit has ended. Return to the courtyard to enter again.'),{reason:'visit-ended'});
    }
  }
  async function run(kind,owner,visit,body) {
    if (kind==='enter' && exact(body,[])) {
      const priorVisit=db.prepare('SELECT visit FROM visits WHERE owner=? AND active=1').get(owner)?.visit;
      transaction(()=>{
        const prior=focused.get(owner,visit);
        if (prior) {requireFocus(owner,visit);return;}
        db.prepare('UPDATE visits SET active=0 WHERE owner=? AND active=1').run(owner);
        db.prepare('INSERT INTO visits VALUES(?,?,1)').run(owner,visit);
      });
      const table=seated.get(owner);
      if(table && priorVisit && priorVisit!==visit)platformer.release(table.id,table.seat,priorVisit);
      return state(owner);
    }
    if (kind==='leave' && exact(body,[])) {
      db.prepare('INSERT INTO visits VALUES(?,?,0) ON CONFLICT(owner,visit) DO UPDATE SET active=0').run(owner,visit);
      const table=seated.get(owner);
      if(table)platformer.release(table.id,table.seat,visit);
      return {focused:false};
    }
    if (kind!=='select') requireFocus(owner,visit);
    if(kind.startsWith('smb-')){
      const table=seated.get(owner);
      if(!table)throw fail(403,'Join a card table first.');
      return platformer.command(table,kind,visit,body);
    }
    if (kind==='session' && exact(body,[])) return state(owner);
    const originalRevision=body.checkpoint==='original-28'?1:body.checkpoint==='continued-32'?3:0;
    if (kind==='create' && (exact(body,[]) || (originalRevision && exact(body,['checkpoint'])))) {
      transaction(()=>{
        requireFocus(owner,visit);
        const current=seated.get(owner);
        if (current) {
          if (current.seat!=='a') throw fail(409,'You already hold a seat at a table.');
          return;
        }
        const id=randomUUID(), invitation=randomBytes(12).toString('base64url');
        db.prepare('INSERT INTO matches(id,invitation,revision) VALUES (?,?,?)').run(id,invitation,originalRevision);
        db.prepare('INSERT INTO seats VALUES (?,?,?)').run(owner,id,'a');
        if(originalRevision){
          const entries=originalTourCardJournal(id,originalRevision);
          db.prepare('INSERT INTO card_tour_editions VALUES(?,?)').run(id,originalRevision);
          for(const {seat,request,entry} of entries){
            db.prepare('INSERT INTO journal VALUES(?,?,?)').run(id,request.revision+1,JSON.stringify(entry));
            db.prepare('INSERT INTO accepted VALUES(?,?,?,?,?)').run(id,request.requestId,seat,request.revision,request.choiceId);
          }
          platformer.seedOriginal(id,originalRevision===1?28:32);
        }
      });
      return state(owner);
    }
    if (kind==='join' && exact(body,['invitation']) && typeof body.invitation==='string' && /^[\w-]{16}$/.test(body.invitation)) {
      transaction(()=>{
        requireFocus(owner,visit);
        if (seated.get(owner)) {
          if (db.prepare('SELECT invitation_hash FROM redeemed WHERE owner=?').get(owner)?.invitation_hash===digest(body.invitation)) return;
          throw fail(409,'You already hold a seat at another table or host this table.');
        }
        const match=db.prepare('SELECT id FROM matches WHERE invitation=?').get(body.invitation);
        if (!match) throw fail(409,'The invitation has expired or has already been used.');
        db.prepare('INSERT INTO seats VALUES (?,?,?)').run(owner,match.id,'b');
        db.prepare('UPDATE matches SET invitation=NULL WHERE id=?').run(match.id);
        db.prepare('INSERT INTO redeemed VALUES (?,?)').run(owner,digest(body.invitation));
      });
      return state(owner);
    }
    if (kind==='select' && exact(body,['revision','requestId','choiceId']) && Number.isSafeInteger(body.revision) && body.revision>=0 &&
        typeof body.requestId==='string' && /^[a-zA-Z0-9._:-]{1,96}$/.test(body.requestId) && typeof body.choiceId==='string' && body.choiceId.length<=256) {
      const table=seated.get(owner);
      if (!table) throw fail(403,'Join a table first.');
      const receipt=db.prepare('SELECT * FROM accepted WHERE match_id=? AND request_id=?').get(table.id,body.requestId);
      if (receipt) {
        if (receipt.seat!==table.seat || receipt.choice_id!==body.choiceId || receipt.from_revision!==body.revision) throw fail(409,'That request ID was already used.');
        if (focused.get(owner,visit)?.active!==1) return {accepted:true,focused:false};
        return state(owner);
      }
      requireFocus(owner,visit);
      const record=engine(table);
      try {
        const entries=await record.game.choose(table.seat,body);
        transaction(()=>{
          requireFocus(owner,visit);
          const updated=db.prepare('UPDATE matches SET revision=? WHERE id=? AND revision=?').run(table.revision+entries.length,table.id,table.revision);
          if (updated.changes!==1) throw fail(409,'The table changed. Refresh your choices.');
          const insert=db.prepare('INSERT INTO journal VALUES(?,?,?)');
          entries.forEach((entry,index)=>insert.run(table.id,table.revision+index+1,JSON.stringify(entry)));
          db.prepare('INSERT INTO accepted VALUES(?,?,?,?,?)').run(table.id,body.requestId,table.seat,body.revision,body.choiceId);
        });
        record.revision+=entries.length;
      } catch (error) {cache.delete(table.id);throw error;}
      return state(owner);
    }
    throw fail(400,'Invalid card operation.');
  }
  async function handle(req,res) {
    const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'private,no-store','Vary':'Cookie, Origin','X-Content-Type-Options':'nosniff'};
    const title=titleOrigin && req.headers.origin===titleOrigin;
    if(title) {
      headers['Access-Control-Allow-Origin']=titleOrigin;
      headers['Access-Control-Allow-Methods']='POST, OPTIONS';
      headers['Access-Control-Allow-Headers']='Content-Type, X-Card-Visit, X-Card-Player';
      if(req.headers['access-control-request-private-network']==='true')headers['Access-Control-Allow-Private-Network']='true';
      if(req.method==='OPTIONS'){res.writeHead(204,headers).end();return true;}
    }
    try {
      const kind=(req.url??'').slice(prefix.length);
      if (!['enter','leave','session','create','join','select','smb-enter','smb-state','smb-input','smb-leave','smb-fingerprint'].includes(kind)) throw fail(404,'Unknown card route.');
      if (req.method!=='POST') throw fail(405,'POST required.');
      if (!title && (req.headers.origin!==origin || req.headers['sec-fetch-site']==='cross-site')) throw fail(403,'Origin denied.');
      if (req.headers['content-type']?.split(';')[0].trim()!=='application/json') throw fail(415,'JSON required.');
      const body=await readBody(req);
      let player=title ? req.headers['x-card-player'] : (req.headers.cookie??'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1);
      if (!title && !player && kind==='enter') {
        player=token();
        headers['Set-Cookie']=cookieName+'='+player+'; Path='+prefix+'; HttpOnly; SameSite=Strict; Max-Age=31536000'+(origin.startsWith('https://')?'; Secure':'');
      }
      if (!player || !/^[a-f0-9]{64}$/.test(player)) throw fail(401,'Open the card cabinet first.');
      const visit=req.headers['x-card-visit'];
      if (typeof visit!=='string' || !/^[a-f0-9-]{36}$/.test(visit)) throw fail(400,'Missing card visit.');
      const task=queue.then(()=>run(kind,digest(player),visit,body));
      queue=task.catch(()=>{});
      const value=await task;
      res.writeHead(200,headers).end(JSON.stringify(value));
    } catch(error) {
      if (!error.status) console.error('Card table:',error.message);
      res.writeHead(error.status??500,headers).end(JSON.stringify({error:error.status?error.message:'The card table could not complete the request.',
        ...(error.reason?{reason:error.reason}:{})}));
    }
    return true;
  }
  return {handle,exportPlatformer:platformer.exportCheckpoint,importPlatformer:platformer.importCheckpoint,
    async close(){await queue;platformer.close();db.close();}};
}
