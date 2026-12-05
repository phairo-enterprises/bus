// Version 2 hub receipts use half-metre floor cells, centimetre elevations
// and eighth-metre motion deltas. Three numbers mean standing. Eight describe
// one observed or scheduled movement and its finite time window (120 Hz).
const axes=['x','y','z'];
const ticksAt=ms=>Math.floor(ms*120/1000);
export function sectorReceipt(p,to,duration=0,age=0){
  const sector=[Math.round(p.x/500),Math.round(p.y/10),Math.round(p.z/500)];
  if(!to || duration<=0 || axes.every(k=>p[k]===to[k]))return sector;
  if(age>=Math.min(500,duration))return sectorReceipt(to);
  const delta=axes.map(k=>Math.round((to[k]-p[k])/125));
  if(delta.some(n=>Math.abs(n)>32))return sectorReceipt(to); // A relocation has no walking path.
  return sector.concat(delta,Math.min(60,Math.max(1,ticksAt(duration))),Math.max(0,ticksAt(age)));
}
export function readSector(peer,serverTick){
  const s=peer.sector;
  if(!Array.isArray(s) || ![3,8].includes(s.length) || !s.every(Number.isSafeInteger) ||
    !Number.isSafeInteger(serverTick) || Math.abs(s[0])>2000000 || Math.abs(s[2])>2000000 ||
    Math.abs(s[1])>100000000 || (s.length===8 && (s.slice(3,6).some(n=>Math.abs(n)>32) ||
    s[6]<1 || s[6]>60 || s[7]<0 || s[7]>60)))return null;
  return {...peer,room:'world',x:s[0]*500,y:s[1]*10,z:s[2]*500,sectorTick:serverTick-(s[7]??0)};
}
export function sectorMotion(peer,pose,mapPose,localTick,serverTick){
  const s=peer.sector,walking=s.length===8;
  const end=walking?mapPose('world',{x:peer.x+125*s[3],y:peer.y+125*s[4],z:peer.z+125*s[5]}):pose;
  return {...pose,tick:localTick+(peer.sectorTick-serverTick),duration:s[6]??1,
    dx:end.x-pose.x,dy:end.y-pose.y,dz:end.z-pose.z,status:walking?'walking':'standing'};
}
