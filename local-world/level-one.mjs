import {createServer} from 'node:http';
import {randomUUID,timingSafeEqual} from 'node:crypto';
import {resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {seatLeaseMs} from '../plate/live-level-contact.js';
import {court} from '../plate/arcade-court.js';
import {entryName} from '../plate/game-entry.js';
import {recoveredJungle} from '../plate/recovered-jungle.js';
import {surveyedTerrain} from '../plate/recovered-terrain.js';
import {jungleRace} from '../plate/shared-jungle.js';
import {openLevelRevisions,terrain} from './level-revisions.mjs';

const forbid=(code,message)=>{throw Object.assign(Error(message),{status:code});};
function studioRoom(state){
  const course=recoveredJungle(jungleRace);
  if(surveyedTerrain().digest!==terrain)throw Error('Use the reviewed Level One survey.');
  const entrance={protectedEntry:true,x:course.spawn[0],y:course.spawn[1],z:course.space.spawnZ};
  const room=openLevelRevisions(state);
  const guests=new Map(),epoch=randomUUID();
  const numbers=['x','y','z','vx','vy','vz','lookX','lookZ','lookPitch','lookRoll','facing','spinAngle','color'];
  function actorView(raw,name,role){
    if(raw===null)return null;
    if(!raw || !['x','y','z'].every(k=>Number.isFinite(raw[k])) ||
      !Number.isSafeInteger(raw.tick) || raw.tick<0)forbid(400,'Invalid MAX pose.');
    const view={name,id:'level-'+role,grounded:raw.grounded===true,tick:raw.tick};
    for(const k of numbers)if(raw[k]!==undefined){
      if(!Number.isFinite(raw[k])||Math.abs(raw[k])>1e9)forbid(400,'Invalid MAX coordinate.');
      view[k]=raw[k];
    }
    return view;
  }
  function occupants(){
    for(const [role,p] of guests)if(Date.now()-p.time>seatLeaseMs)guests.delete(role);
    return [entrance,...[...guests.values()].flatMap(g=>g.pose?[g.pose]:[])];
  }
  function apply(action){
    try{room.apply(action,occupants());}
    catch(error){forbid(409,error.code?'Cannot save the room revision. Check storage.':error.message);}
  }
  return function packet(data,authorized){
    const {role,seat,seq,pose,action}=data;
    if(role!==authorized || (action && role!=='editor'))forbid(403,'Host only.');
    if(data.terrain!==terrain || !Number.isSafeInteger(seq) || seq<1 ||
      typeof seat!=='string'||!/^[\da-f-]{36}$/.test(seat)||!entryName(data.name))forbid(400,'Invalid seat or Level One source.');
    const name=entryName(data.name),sample=actorView(pose,name,role);
    const now=Date.now();
    occupants();
    const here=guests.get(role);
    if(here && (here.seat!==seat || here.seq>=seq))forbid(409,'That seat is already in use. Close the other visit.');
    if(data.leave){guests.delete(role);return {left:true};}
    guests.set(role,{seat,seq,name,pose:sample,time:now,following:role==='editor'&&data.following===true});
    if(action){
      if(data.epoch!==epoch)forbid(409,'The room restarted. Review the new visit.');
      apply(action);
    }
    const other=guests.get(role==='player'?'editor':'player');
    return {seq,epoch,peer:other?.following?null:other?.pose??null,watching:other?.following===true,
      serial:room.serial,blocked:room.blocked,
      ...(action || data.epoch!==epoch || data.known!==room.serial?{map:room.snapshot()}:{})};
  }
  }

// Private JSON upstream only. The website edge supplies the verified role.
export function studioServer(state,key){
  if(!state || !/^[a-f0-9]{64}$/.test(key))throw Error('Configure MAX Studio storage and upstream secret.');
  const root=fileURLToPath(new URL('../',import.meta.url));
  if((resolve(state)+sep).toLowerCase().startsWith(root.toLowerCase()))throw Error('Store revisions outside Pages.');
  const packet=studioRoom(state);
  return createServer(async(req,res)=>{
    res.setHeader('Content-Type','application/json');
    res.setHeader('Cache-Control','no-store');
    try{
      const auth=Buffer.from(req.headers.authorization??''),expected=Buffer.from('Bearer '+key);
      const role=req.headers['x-studio-role'];
      if(req.method!=='POST'||req.url!=='/sync'||req.headers['content-type']!=='application/json'||
         auth.length!==expected.length||!timingSafeEqual(auth,expected)||!['editor','player'].includes(role))
        forbid(403,'Admission required.');
      let body='',size=0;
      req.setEncoding('utf8');
      for await(const chunk of req){
        size+=Buffer.byteLength(chunk);
        if(size>256*1024)forbid(413,'Revision too large.');
        body+=chunk;
      }
      let data;
      try{data=JSON.parse(body);}catch{forbid(400,'Invalid packet.');}
      if(!data||typeof data!=='object'||Array.isArray(data))forbid(400,'Invalid packet.');
      res.end(JSON.stringify(packet(data,role)));
    }catch(error){
      res.statusCode=error.status??500;
      res.end(JSON.stringify({error:error.status?error.message:'MAX Studio unavailable.'}));
    }
  });
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const {STUDIO_DATA,STUDIO_KEY,PORT=3141,STUDIO_BIND='127.0.0.1'}=process.env;
  studioServer(STUDIO_DATA,STUDIO_KEY).listen(Number(PORT),STUDIO_BIND);
}
