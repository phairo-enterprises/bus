import {hollowSoulCriticalContacts, hollowSoulCriticalRooms} from './hollow-soul-critical-geometry.js';

// At the original common junction the campaign avatar is (200,30) and the MAX
// placement is (0,0). This registration also matches Mill Verge and all of G1R.
const shiftX = 200, shiftY = 30;
const anchors = new Set(['node:J0','edge:G1R','node:J1']);
const moves = {north:[0,1],south:[0,-1],west:[-1,0],east:[1,0]};
const tolerance = 1e-8;
const byId = new Map();
const contactsAt = new Map();
const boundsAt = new Map();

function planarPoint(room,[u,v]) {
  const p=room.placement;
  if (p.kind==='authored-node') return [p.positionMeters.x+shiftX+u,p.positionMeters.z+shiftY+v];
  const [start]=p.path, lateral=p.lateralXZ;
  return [start.x+shiftX+lateral.z*u+lateral.x*v,start.z+shiftY-lateral.x*u+lateral.z*v];
}
function polygonBounds(points) {
  const x=points.map(p=>p[0]),y=points.map(p=>p[1]);
  return {minX:Math.min(...x),maxX:Math.max(...x),minY:Math.min(...y),maxY:Math.max(...y)};
}
// Every source room and clipped contact patch is convex. The sign test treats
// an exact doorway boundary as inside on both sides regardless of winding.
function contains(points,x,y) {
  let positive=false,negative=false;
  for (let i=0;i<points.length;i++) {
    const [ax,ay]=points[i],[bx,by]=points[(i+1)%points.length];
    const side=(bx-ax)*(y-ay)-(by-ay)*(x-ax);
    positive ||= side>tolerance;
    negative ||= side < -tolerance;
    if (positive && negative) return false;
  }
  return true;
}
function label(id) {
  const room=hollowSoulCriticalRooms[id];
  const place = room.placement.kind==='authored-node' ? room.role : room.role+' passage';
  return place[0].toUpperCase()+place.slice(1)+' ('+id.split(':')[1]+')';
}
function heightAt(room,x,y) {
  const p=room.placement;
  if (p.kind==='authored-node') return p.positionMeters.y;
  const [,a,b]=p.path,dx=b.x-a.x,dz=b.z-a.z;
  const fraction=((x-shiftX-a.x)*dx+(y-shiftY-a.z)*dz)/(dx*dx+dz*dz);
  return a.y+(b.y-a.y)*Math.min(1,Math.max(0,fraction));
}
for (const room of Object.values(hollowSoulCriticalRooms)) {
  const polygon=room.localPolygon.map(p=>planarPoint(room,p));
  byId.set(room.id,polygon);
  boundsAt.set(room.id,polygonBounds(polygon));
  contactsAt.set(room.id,[]);
}
for (const c of hollowSoulCriticalContacts) {
  if (c.rooms.every(id=>anchors.has(id))) continue; // Existing native G1R transitions.
  for (const [i,id] of c.rooms.entries()) {
    // Preserve the original direction convention at either end of the edge.
    if (!c.bidirectional && (c.id.endsWith(':from')?i!==0:i!==1)) continue;
    const region=c.localRegions[i].map(p=>planarPoint(hollowSoulCriticalRooms[id],p));
    const x=region.reduce((sum,p)=>sum+p[0],0)/region.length;
    const y=region.reduce((sum,p)=>sum+p[1],0)/region.length;
    contactsAt.get(id).push({id:c.id,to:c.rooms[1-i],region,x,y});
  }
}
function valid(state) {
  const polygon=byId.get(state?.room);
  return !!polygon && Number.isSafeInteger(state.revision) && state.revision>=0 &&
    Number.isFinite(state.x) && Number.isFinite(state.y) && contains(polygon,state.x,state.y);
}
function step(state,action) {
  if (!valid(state) || typeof action!=='string' || state.revision>=Number.MAX_SAFE_INTEGER) return state;
  if (action.startsWith('cross:')) {
    const contact=contactsAt.get(state.room).find(c=>c.id===action.slice(6));
    if (!contact || !contains(contact.region,state.x,state.y)) return state;
    const next={...state,room:contact.to,revision:state.revision+1};
    return valid(next)?next:state;
  }
  const move=Object.hasOwn(moves,action) && moves[action];
  if (!move || anchors.has(state.room)) return state;
  const next={...state,x:state.x+move[0],y:state.y+move[1],revision:state.revision+1};
  return valid(next)?next:state;
}
function view(state) {
  if (!valid(state)) return null;
  const {room,x,y,revision}=state,source=hollowSoulCriticalRooms[room];
  const contacts=contactsAt.get(room);
  const landmarks=contacts.map(c=>({id:'critical-'+c.id,label:label(c.to),x:c.x,y:c.y}));
  const offers=contacts.filter(c=>contains(c.region,x,y)).map(c=>({
    action:'cross:'+c.id,label:'Enter '+label(c.to)
  }));
  return {room,roomLabel:label(room),avatar:{x,y,height:heightAt(source,x,y)},
    bounds:boundsAt.get(room),landmarks,offers,revision,nativeMapWalk:true};
}

function projectFloor(view,scale,floor) {
  const room=hollowSoulCriticalRooms[view?.room];
  if (!room || !Number.isFinite(scale) || scale<=0 || !Number.isFinite(floor)) return null;
  const {minX,maxY}=view.bounds;
  const adjacent=hollowSoulCriticalContacts.filter(c=>c.rooms.includes(room.id));
  const visible=new Set([room.id]);
  for(const contact of adjacent){
    const neighbor=contact.rooms.find(id=>id!==room.id);
    visible.add(neighbor);
    // From a junction, keep the true grade and landing visible down each
    // connected corridor. These compiled pieces already meet edge-to-edge.
    if(room.placement.kind==='authored-node'){
      for(const end of hollowSoulCriticalContacts){
        if(end.rooms[1]===neighbor)visible.add(end.rooms[0]);
      }
    }
  }
  const pieces=[...visible].flatMap(id=>hollowSoulCriticalRooms[id].pieces);
  const vertices=[],triangles=[],support=[];
  for (const piece of pieces) {
    const start=vertices.length;
    const projected=piece.vertices.map(([x,h,z])=>[(x+shiftX-minX)*scale,h*scale-floor,(maxY-z-shiftY)*scale]);
    vertices.push(...projected);
    for (let i=0;i<piece.triangles.length;i+=3) {
      triangles.push(start+piece.triangles[i],start+piece.triangles[i+2],start+piece.triangles[i+1]);
    }
    const count=projected.length/2;
    const top=projected.slice(0,count);
    const corners=top.map(([x,,z])=>[x,z]),b=polygonBounds(corners);
    const base=top[0];
    const a=top[1],v1=[a[0]-base[0],a[1]-base[1],a[2]-base[2]];
    const third=top.find(p=>Math.abs(v1[0]*(p[2]-base[2])-v1[2]*(p[0]-base[0]))>1e-8);
    if (!third) continue;
    const dx=third[0]-base[0],dy=third[1]-base[1],dz=third[2]-base[2],det=v1[0]*dz-dx*v1[2];
    const sx=(v1[1]*dz-dy*v1[2])/det,sz=(v1[0]*dy-dx*v1[1])/det;
    support.push({minX:b.minX,maxX:b.maxX,minZ:b.minY,maxZ:b.maxY,corners,
      floor:-(base[1]+sx*(b.minX-base[0])+sz*(b.minY-base[2])),
      gradeX:-sx*(b.maxX-b.minX),gradeZ:-sz*(b.maxY-b.minY),thickness:base[1]-projected[count][1]});
  }
  return {id:'floor-critical-'+room.id,vertices,triangles,support};
}
export function createCriticalWalkExtension() {
  return {handles:id=>byId.has(id),isValid:valid,step,view,projectFloor};
}
