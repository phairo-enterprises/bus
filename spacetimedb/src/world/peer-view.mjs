// The existing WFFields scene uses metres. World actors and their parked
// bodies use millimetres. Scope is the forward-facing sector of the far orb.
const peerPeriods = {donut:125,orb:2000,scope:250};
const nearMm = 16000, orbMm = 29000;

function peerField(viewer, pose, yaw) {
  const dx=pose.x-viewer.x, dy=pose.y-viewer.y, dz=pose.z-viewer.z;
  const d2=dx*dx+dy*dy+dz*dz;
  if (d2<nearMm*nearMm) return 'near';
  if (d2<orbMm*orbMm) return 'donut';
  if (Number.isFinite(yaw) && (dx*Math.sin(yaw)+dz*Math.cos(yaw)) > Math.sqrt(d2)*Math.cos(0.34)) return 'scope';
  return 'orb';
}

function peerRosterKey(viewer, entries) {
  const members=entries.map(e=>[e.other.id,e.other.displayName,e.other.app.room,e.field,e.other.plateRun?.id??null]);
  members.sort(([a],[b])=>a<b?-1:a>b?1:0);
  const signature=JSON.stringify(members);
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

export function buildPeerView(viewer, others, now, options, horizontal, sample) {
  const entries=[];
  for (const other of others) {
    if (other.id===viewer.id) continue;
    const parked=other.app.room!=='world';
    const candidate=parked?other.app.outer:horizontal(other,now);
    if (!candidate) continue;
    entries.push({other,parked,field:peerField(viewer.actor,candidate,options.scopeYaw)});
  }
  const roster=peerRosterKey(viewer,entries);
  const previous=readPeerCursor(options.peerCursor,roster,now);
  const stamps={...previous};
  const due=new Set(['near']);
  for (const [field,period] of Object.entries(peerPeriods)) {
    if (!previous || now-previous[field]>=period) {
      due.add(field);stamps[field]=now;
    }
  }
  const peers=[];
  for (const {other,parked,field} of entries) {
    if (!due.has(field)) continue;
    const p=parked?other.app.outer:sample(other,now);
    peers.push({id:other.id,name:other.displayName,x:p.x,y:p.y,z:p.z,room:'world',field,sampledAt:now,
      ...(field==='near' && !parked ? {warp:other.warp ?? 0} : {}),
      ...(!parked && other.plateRun?{plateId:other.plateRun.id}:{}),
      ...(parked?{parkedIn:other.app.room}:{})});
  }
  const cursor=[stamps.donut,stamps.orb,stamps.scope].map(n=>n.toString(36)).concat(roster).join('.');
  return {peers,peerView:{version:1,reset:!previous,cursor}};
}
