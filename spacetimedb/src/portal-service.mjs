import {ARCHITECT_GATES,PORTAL_RULES,WORLD_REALM,crossesAperture,hubSlot,portalExit} from '../../plate/digital-portals.js';
import {recordWorldObjective,spendPortalUses} from './creator-currency.mjs';

const realmOf=seat=>seat.portalRealm||WORLD_REALM;
export const samePortalRealm=(a,b)=>realmOf(a)===realmOf(b);
const cellSize=32000;
const cell=(realm,x,z)=>[realm,Math.floor(x/cellSize),Math.floor(z/cellSize)].join('/');
const read=row=>row&&JSON.parse(row.state);
const player=(db,owner)=>read(db.portalPlayer.owner.find(owner))??{owner,revision:0,trial:false,points:0,links:0,slots:0,pointUses:0,linkUses:0,digitalUses:0};
function put(table,key,row){
  if(table[key].find(row[key]))table[key].update(row);
  else table.insert(row);
}
function savePlayer(db,p){
  p.revision++;
  put(db.portalPlayer,'owner',{owner:p.owner,state:JSON.stringify(p)});
}
function saveGate(db,g){
  put(db.portalGate,'id',{id:g.id,cell:cell(g.realm,g.x,g.z),owner:g.owner,state:JSON.stringify(g)});
}
function saveLink(db,l){put(db.portalLink,'id',{id:l.id,owner:l.owner,state:JSON.stringify(l)});}
const gateById=(db,id)=>ARCHITECT_GATES.find(g=>g.id===id)??read(db.portalGate.id.find(id));
const allowed=(p,owner)=>p && (p.open || p.owner===owner || p.shared?.includes(owner));
const pointAvailable=(g,owner)=>allowed(g,owner) && g.kind==='point';
const sqDistance=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2;
function around(db,seat){
  const realm=realmOf(seat),{x,z}=seat.actor,range=20000;
  const gates=realm===WORLD_REALM?ARCHITECT_GATES.slice():[];
  for(let u=Math.floor((x-range)/cellSize);u<=Math.floor((x+range)/cellSize);u++){
    for(let v=Math.floor((z-range)/cellSize);v<=Math.floor((z+range)/cellSize);v++){
      for(const row of db.portalGate.cell.filter([realm,u,v].join('/')))gates.push(read(row));
    }
  }
  return gates.filter(g=>sqDistance(g,seat.actor)<=range**2);
}
function usableDigital(db,g,owner,seat){
  if(g.to)return g;
  if(g.returnLink && seat?.portalReturn?.from===g.id)return {...g,to:seat.portalReturn.to,link:read(db.portalLink.id.find(g.returnLink))};
  const id=g.digital||g.returnLink;
  if(!id)return null;
  const link=read(db.portalLink.id.find(id));
  const a=gateById(db,link?.a??''),b=gateById(db,link?.b??'');
  if(!allowed(link,owner)||!allowed(a,owner)||!allowed(b,owner))return null;
  const target=g.returnLink?a:gateById(db,link.hub);
  return target&&{...g,to:target,link};
}
function credit(db,entity,kind,visitor,seat){
  if(entity.owner==='architect'||entity.owner===visitor)return;
  const id=[kind,entity.id,visitor].join('/');
  if(db.portalVisitor.id.find(id))return;
  const award=recordWorldObjective(db,entity.owner,'portal.'+kind+'.use',seat.id+'/'+seat.lastSeq+'/'+entity.id+'/'+kind,1);
  if(!award.ok)return;
  db.portalVisitor.insert({id});
  const counter=kind==='digital'?'digitalUses':'uses';
  entity[counter]=(entity[counter]||0)+1;
  if(kind==='point')saveGate(db,entity);else saveLink(db,entity);
  const p=player(db,entity.owner);p[kind+'Uses']++;savePlayer(db,p);
}
// Only accepted movement samples on the same side of a room/warp boundary enter this path.
// Race and progression changes are committed with that input, including its deduplication key.
export function stepPortalNetwork(db,seat,owner,before,now,verified=false){
  if(!db.portalPlayer || before.room!=='world' || seat.app.room!=='world' || seat.plateRun ||
     before.warp!==seat.warp || before.realm!==realmOf(seat) || sqDistance(before,seat.actor)>PORTAL_RULES.maxStep**2){
    delete seat.portalRace;return;
  }
  const nearby=around(db,seat).filter(g=>allowed(g,owner));
  const contacts=nearby.filter(g=>crossesAperture(before,seat.actor,g));
  // The approach selects a driver. Only a later server-simulated step can earn a use.
  // Free coordinate samples that pass straight through keep travel but carry no proof.
  const metered=nearby.filter(g=>g.owner!==owner && (g.kind==='point'||g.returnLink) &&
    (g.id!=='first-point'||!player(db,owner).trial));
  if(!metered.some(g=>sqDistance(g,seat.actor)<4200**2)){
    if(seat.portalControl==='approach')delete seat.portalControl;
    delete seat.portalOptOut;
  }else if(!verified && !seat.portalControl && !seat.portalOptOut && !contacts.length && metered.some(g=>
    sqDistance(g,seat.actor)<2900**2 && sqDistance(g,seat.actor)<sqDistance(g,before))){
    seat.portalControl='approach';
  }
  for(const g of contacts){
    if(verified&&g.id==='first-point'){
      const p=player(db,owner);
      if(!p.trial){p.trial=true;savePlayer(db,p);seat.notice='Point trial complete · place a point portal.';}
    }
    if(verified&&g.kind==='point')credit(db,g,'point',owner,seat);
    const race=seat.portalRace,link=race&&read(db.portalLink.id.find(race.link));
    if(verified && link && allowed(link,owner) && pointAvailable(gateById(db,link.a),owner) && pointAvailable(gateById(db,link.b),owner)){
      if(g.id===link.a && race.start===null)race.start=now;
      if(g.id===link.b && race.start!==null && (!race.requireDigital||race.crossed) && now>race.start){
        credit(db,link,'link',owner,seat);
        seat.portalResult={label:link.label,milliseconds:now-race.start,requiredDigital:race.requireDigital};
        delete seat.portalRace;
      }
    }
    const digital=usableDigital(db,g,owner,seat);
    if(!digital)continue;
    if(digital.link&&verified){
      // A returning threshold credits the same portal as its outward approach.
      credit(db,digital.link,'digital',owner,seat);
      if(seat.portalRace?.link===digital.link.id && seat.portalRace.start!==null)seat.portalRace.crossed=true;
    }
    const direction=seat.actor.z-before.z,target=digital.to;
    if(target.returnLink)seat.portalReturn={from:target.id,to:{realm:g.realm,x:g.x,y:g.y,z:g.z,label:g.label}};
    else delete seat.portalReturn;
    if(target.realm!==g.realm){
      const fraction=(g.z-before.z)/direction;
      seat.peerExit={realm:g.realm,at:now,z:g.z,x:Math.round(before.x+(seat.actor.x-before.x)*fraction),
        y:Math.round(before.y+(seat.actor.y-before.y)*fraction)};
    }else delete seat.peerExit;
    Object.assign(seat.actor,portalExit(target,direction),{vy:0});
    seat.portalRealm=target.realm;
    seat.warp=(seat.warp??0)+1;
    seat.portalCross={seq:seat.lastSeq,id:g.id,realm:target.realm};
    seat.notice=target.realm===WORLD_REALM?'World’s Fastest · central portal network':target.label;
    break;
  }
}
export function portalFrame(db,seat,owner){
  if(!db.portalPlayer||seat.app.room!=='world')return null;
  const gates=around(db,seat).filter(g=>allowed(g,owner)).map(g=>{
    const digital=usableDigital(db,g,owner,seat);
    return {id:g.id,label:g.label,x:g.x,y:g.y,z:g.z,kind:digital?'digital':g.kind};
  });
  return {realm:realmOf(seat),gates,control:Boolean(seat.portalControl),cross:seat.portalCross?.seq===seat.lastSeq?seat.portalCross:null,
    race:seat.portalRace??null,result:seat.portalResult??null};
}
function panelView(db,seat,owner){
  const p=player(db,owner),available=around(db,seat).filter(g=>pointAvailable(g,owner));
  const ownPoints=Array.from(db.portalGate.owner.filter(owner),read).filter(g=>g.kind==='point');
  const points=[...new Map([...available,...ownPoints].map(g=>[g.id,g])).values()];
  const links=new Map(Array.from(db.portalLink.owner.filter(owner),read).map(l=>[l.id,l]));
  for(const g of points)for(const id of g.routes??[]){const l=read(db.portalLink.id.find(id));if(allowed(l,owner))links.set(id,l);}
  return {player:p,control:Boolean(seat.portalControl),points:points.map(g=>({id:g.id,label:g.label,mine:g.owner===owner,uses:g.uses||0,open:g.open})),
    links:[...links.values()].map(l=>({id:l.id,label:l.label,mine:l.owner===owner,uses:l.uses||0,open:l.open,digital:Boolean(l.hub),
      start:gateById(db,l.a)?.label,finish:gateById(db,l.b)?.label})),race:seat.portalRace,result:seat.portalResult};
}
const invalid=message=>({status:400,error:message});
export function portalCommand(tx,sessionId,packet){
  const db=tx.db,owner=tx.sender.toHexString(),now=Number(tx.timestamp.microsSinceUnixEpoch/1000n);
  const admission=db.worldAdmission.sessionKey.find(owner+'/'+sessionId.toLowerCase());
  const row=admission&&db.worldSeat.id.find(admission.serial.toString(16).padStart(16,'0'));
  const seat=row&&JSON.parse(row.body);
  if(!seat || now-seat.lastSeen>=30000)return {status:401,error:'Join a shared World seat.'};
  if(seat.app.room!=='world'||seat.plateRun||db.worldWaitRooms?.id.find(1)&&JSON.parse(db.worldWaitRooms.id.find(1).book).locations[seat.id]){
    return invalid('Return to the open World to manage portals.');
  }
  if(typeof packet!=='string'||packet.length>1600)return invalid('Invalid portal request.');
  let request;try{request=JSON.parse(packet);}catch{return invalid('Invalid portal request.');}
  if(!request||typeof request!=='object')return invalid('Choose a portal action.');
  const p=player(db,owner);
  if(request.op==='list'||request.revision!==p.revision)return {view:panelView(db,seat,owner),stale:request.op!=='list'};
  const label=typeof request.label==='string'?request.label.trim().slice(0,48):'';
  const id=typeof request.id==='string'?request.id:'';
  const link=read(db.portalLink.id.find(id));
  if(request.op==='point'){
    if(!p.trial||p.points>=1+p.pointUses)return invalid('Cross the point trial. Each distinct visitor use earns another point placement.');
    if(!label)return invalid('Name the point portal.');
    if(around(db,seat).some(g=>sqDistance(g,seat.actor)<PORTAL_RULES.clearance**2))return invalid('Move at least 2.5 m from another portal.');
    if(realmOf(seat)!==WORLD_REALM && realmOf(seat)!==owner)return invalid('Place points in the open World or the owned digital world.');
    if(realmOf(seat)!==WORLD_REALM && Array.from({length:PORTAL_RULES.hubSlots},(_,i)=>hubSlot(i)).some(slot=>sqDistance(slot,seat.actor)<PORTAL_RULES.clearance**2)){
      return invalid('The central berths are reserved for digital world entrances. Move clear of the hub.');
    }
    p.points++;
    saveGate(db,{kind:'point',id:'p/'+owner+'/'+p.points,owner,label,realm:realmOf(seat),x:seat.actor.x,y:seat.actor.y,z:seat.actor.z,open:true,shared:[],routes:[]});
  }else if(request.op==='link'){
    const a=gateById(db,typeof request.a==='string'?request.a:''),b=gateById(db,typeof request.b==='string'?request.b:'');
    if(!label||!a||!b||a.id===b.id||a.owner!==owner||a.realm!==b.realm||!pointAvailable(b,owner)||
      (b.owner!==owner && b.owner!=='architect' && !b.shared?.includes(owner)))return invalid('Choose an owned start and a distinct owned or delegated destination in the same world.');
    if((a.uses||0)<PORTAL_RULES.distinctPointVisitors)return invalid('Two distinct visitors must cross the selected start.');
    if((a.routes?.length||0)>=12||(b.routes?.length||0)>=12)return invalid('This endpoint has reached its route capacity.');
    const linkId='l/'+owner+'/'+(p.links+1);
    if((a.routes??[]).some(id=>read(db.portalLink.id.find(id))?.b===b.id))return invalid('This directed link already exists.');
    const paid=spendPortalUses(db,owner,{'portal.point.use':1},'portal/link/'+linkId);
    if(paid.error)return paid;
    p.links++;
    saveLink(db,{kind:'link',id:linkId,owner,label,a:a.id,b:b.id,open:true,shared:[],uses:0});
    a.routes.push(linkId);saveGate(db,a);
    if(b.owner!=='architect'){b.routes.push(linkId);saveGate(db,b);}
  }else if(request.op==='digital'){
    if(!link||link.owner!==owner||link.hub)return invalid('Choose an owned link to upgrade.');
    const a=gateById(db,link.a),b=gateById(db,link.b),slot=hubSlot(p.slots);
    if(!slot||a.digital||a.realm!==WORLD_REALM||!pointAvailable(b,owner)||
      (b.owner!==owner && b.owner!=='architect' && !b.shared?.includes(owner)))return invalid('Choose an available, authorized outer entrance and hub berth.');
    if((a.uses||0)<PORTAL_RULES.distinctPointVisitors || link.uses<PORTAL_RULES.distinctLinkVisitors)return invalid('Earn two distinct point visitors and two distinct link racers.');
    const paid=spendPortalUses(db,owner,{'portal.point.use':1,'portal.link.use':2},'portal/digital/'+link.id);
    if(paid.error)return paid;
    p.slots++;link.hub='h/'+owner+'/'+p.slots;saveLink(db,link);
    a.digital=link.id;saveGate(db,a);
    saveGate(db,{...slot,id:link.hub,realm:owner,owner,kind:'hub',label:seat.displayName+' · '+link.label,open:true,returnLink:link.id});
  }else if(request.op==='access'){
    const entity=link||gateById(db,id);
    if(!entity||entity.owner!==owner||entity.kind==='hub')return invalid('Only the owner can change access.');
    if(typeof request.open!=='boolean')return invalid('Choose public or restricted access.');
    let delegate;
    if(request.member){
      const target=Array.from(db.worldSeat.iter()).find(r=>{
        const s=JSON.parse(r.body);return now-s.lastSeen<30000 && s.displayName.toLowerCase()===String(request.member).toLowerCase();
      });
      if(!target)return invalid('Choose the current display name of an admitted player.');
      delegate=target.profileKey.split('/')[0];
    }
    entity.open=request.open;
    if(request.clearShared)entity.shared=[];
    if(delegate&&!entity.shared.includes(delegate))entity.shared.push(delegate);
    if(entity.shared.length>64)return invalid('This portal has reached its shared-permission limit.');
    if(link)saveLink(db,entity);else saveGate(db,entity);
  }else if(request.op==='walk'){
    if(typeof request.enabled!=='boolean')return invalid('Choose a portal walking mode.');
    seat.portalControl=request.enabled;
    seat.portalOptOut=!request.enabled;
    if(!request.enabled)delete seat.portalRace;
    seat.held={x:0,z:0};seat.pendingJump=false;
    db.worldSeat.id.update({...row,body:JSON.stringify(seat)});
  }else if(request.op==='race'||request.op==='cancel'){
    if(request.op==='race'&&(!allowed(link,owner)||!pointAvailable(gateById(db,link.a),owner)||
      !pointAvailable(gateById(db,link.b),owner)||(!link.hub&&request.requireDigital)))return invalid('Choose an available race link with the required portal.');
    seat.portalRace=request.op==='race'?{link:id,label:link.label,start:null,crossed:false,requireDigital:request.requireDigital===true}:null;
    if(seat.portalRace)seat.portalControl=true;
    db.worldSeat.id.update({...row,body:JSON.stringify(seat)});
  }else return invalid('Choose a portal action.');
  savePlayer(db,p);
  return {view:panelView(db,seat,owner)};
}
