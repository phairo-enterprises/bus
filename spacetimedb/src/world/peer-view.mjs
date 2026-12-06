import {sectorReceipt} from '../../../plate/peer-sector.js';

// The existing WFFields scene uses metres. World actors and their parked
// bodies use millimetres. Scope is the forward-facing sector of the far orb.
const peerPeriods = {donut:125,orb:2000,scope:250};
const nearMm = 16000, orbMm = 29000;

function peerField(viewer,pose,options) {
  const dx=pose.x-viewer.x, dy=pose.y-viewer.y, dz=pose.z-viewer.z;
  const d2=dx*dx+dy*dy+dz*dz;
  if(options.peerProtocol===2){
    const range=options.range??orbMm;
    if(d2<=range*range)return d2<nearMm*nearMm?'near':'donut';
    const lens=options.lens;
    if(lens){
      const x=pose.x-lens.x,y=pose.y-lens.y,z=pose.z-lens.z;
      if(x*lens.dx+y*lens.dy+z*lens.dz>=Math.hypot(x,y,z)*lens.cos)return 'scope';
    }
    return 'orb';
  }
  const yaw=options.scopeYaw;
  if (d2<nearMm*nearMm) return 'near';
  if (d2<orbMm*orbMm) return 'donut';
  if (Number.isFinite(yaw) && (dx*Math.sin(yaw)+dz*Math.cos(yaw)) > Math.sqrt(d2)*Math.cos(0.34)) return 'scope';
  return 'orb';
}

function peerRosterKey(viewer,entries,protocol) {
  const members=entries.map(e=>[e.other.id,e.other.displayName,e.other.app.room,e.field,e.other.plateRun?.id??null]);
  members.sort(([a],[b])=>a<b?-1:a>b?1:0);
  const signature=JSON.stringify([protocol,members]);
  if (signature!==viewer.peerRoster?.signature) {
    viewer.peerRoster={signature,revision:(viewer.peerRoster?.revision??0)+1};
  }
  return viewer.id+viewer.peerRoster.revision.toString(16).padStart(16,'0');
}

function readPeerCursor(value, roster, now) {
  if (typeof value!=='string' || value.length>128) return null;
  const parts=value.split('.');
  if (parts.length!==4 || parts[3]!==roster) return null;
  const stamps={};
  for (const [i,field] of ['donut','orb','scope'].entries()) {
    if (!/^[0-9a-z]{1,11}$/.test(parts[i])) return null;
    const stamp=parseInt(parts[i],36);
    if (!Number.isSafeInteger(stamp) || stamp>now) return null;
    stamps[field]=stamp;
  }
  return stamps;
}

export function buildPeerView(viewer, others, now, options,horizontal,sample,predict) {
  const entries=[];
  for (const other of others) {
    if (other.id===viewer.id) continue;
    const parked=other.app.room!=='world';
    const candidate=parked?other.app.outer:options.lens?sample(other,now):horizontal(other,now);
    if (!candidate) continue;
    entries.push({other,parked,field:peerField(viewer.actor,candidate,options)});
  }
  const version=options.peerProtocol===2?2:1;
  const oldRoster=viewer.peerRoster;
  const roster=peerRosterKey(viewer,entries,version);
  const previous=readPeerCursor(options.peerCursor,roster,now);
  const stamps={...previous};
  const due=new Set(['near']);
  for (const [field,period] of Object.entries(version===2?{...peerPeriods,orb:250}:peerPeriods)) {
    if (!previous || now-previous[field]>=period) {
      due.add(field);stamps[field]=now;
    }
  }
  const peers=[];
  let forecastBytes=previous && version===2?options.aheadBytes??0:0;
  for (const {other,parked,field} of entries) {
    if (!due.has(field)) continue;
    const customInk=version===2 && other.app.practice?.component?.color;
    const ink=customInk?{color:customInk}:{};
    if(version===2 && field==='orb'){
      if(forecastBytes && options.ahead.includes(other.id)){
        const p=parked?other.app.outer:sample(other,now);
        const early={id:other.id,name:other.displayName,x:p.x,y:p.y,z:p.z,room:'world',field,sampledAt:now,...ink,
          ...(other.plateRun && !parked?{plateId:other.plateRun.id}:{}),...(parked?{parkedIn:other.app.room}:{})};
        const bound=new TextEncoder().encode(JSON.stringify(early)).byteLength+1;
        if(bound<=forecastBytes){peers.push(early);forecastBytes-=bound;continue;}
      }
      const local=other.admissionPose && !other.portalControl && !other.plateRun;
      const step=!parked && local && other.peerStep;
      const recent=step && now>=step.at && now-step.at<step.duration;
      // Idle seats share a two-second refresh; a fresh pose or running host
      // simulation can update each quarter-second without refreshing bystanders.
      if(previous && Math.floor(previous.orb/2000)===Math.floor(now/2000) &&
          (parked || local && !recent && (other.peerPoseAt??-1)<previous.orb))continue;
      const p=parked?other.app.outer:sample(other,now);
      const sector=recent?sectorReceipt(step.from,p,step.duration,now-step.at):
        sectorReceipt(p,parked || local?null:predict(other,now+250),250);
      peers.push({id:other.id,name:other.displayName,sector,...ink,
        ...(other.plateRun && !parked?{plateId:other.plateRun.id}:{}),...(parked?{parkedIn:other.app.room}:{})});
      continue;
    }
    const p=parked?other.app.outer:sample(other,now);
    peers.push({id:other.id,name:other.displayName,x:p.x,y:p.y,z:p.z,room:'world',field,sampledAt:now,...ink,
      ...(field==='near' && !parked ? {warp:other.warp ?? 0} : {}),
      ...(!parked && other.plateRun?{plateId:other.plateRun.id}:{}),
      ...(parked?{parkedIn:other.app.room}:{})});
  }
  const cursor=[stamps.donut,stamps.orb,stamps.scope].map(n=>n.toString(36)).concat(roster).join('.');
  let exits=[];
  if(options.exits?.length && oldRoster){
    const oldKey=viewer.id+oldRoster.revision.toString(16).padStart(16,'0');
    const changed=viewer.peerRoster!==oldRoster;
    const retained=oldRoster.departed??[];
    const members=changed && readPeerCursor(options.peerCursor,oldKey,now) ? JSON.parse(oldRoster.signature):[];
    // Only a client that observed this member in the source space receives
    // its crossed threshold. Replaying a lost reset can redeliver the exit.
    exits=options.exits.filter(e=>(members[0]===2 && members[1].some(([id])=>id===e.id)) ||
      retained.some(([id,at])=>id===e.id && at===e.at));
    if(changed && exits.length)viewer.peerRoster.departed=exits.map(e=>[e.id,e.at]);
  }
  return {peers,peerView:{version,reset:!previous,cursor},
    ...(exits.length?{peerExits:exits.map(({id,x,y,z})=>({id,x,y,z}))}:{})};
}
