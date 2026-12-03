import {courseHalfWidth} from './course-depth.js';
import {airJumpBudget} from './zero-jumps.js';

// Distances are tunable world pixels. All stored positions, contact planes,
// rope lengths and per-tick velocities use the same integer lattice as Gravy.
export const SPY_WEB=Object.freeze({swingRange:216,zipRange:256,pullSpeed:8,radius:16});
const cache=new WeakMap();
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const delta=(a,b)=>a.map((v,i)=>v-b[i]);
const plus=(a,b)=>a.map((v,i)=>v+b[i]);
const mul=(a,n,d)=>a.map(v=>Math.trunc(v*n/d));
function length(v){
  const n=dot(v,v);
  if(!n)return 0;
  let r=1;
  while(r*r<n)r*=2;
  let next=Math.floor((r+Math.floor(n/r))/2);
  while(next<r){r=next;next=Math.floor((r+Math.floor(n/r))/2);}
  return r;
}
const timeUnit=65536;
function solids(map,scale){
  if(cache.has(map))return cache.get(map);
  const boxes=[];
  function add(left,right,top,rise,front,back,thickness){
    const w=right-left;
    const point=(x,z,under=0)=>[Math.round(x*scale),Math.round((top+under)*scale+(x-left)*scale*rise/w),Math.round(z*scale)];
    const x0=Math.round(left*scale),x1=Math.round(right*scale),z0=front*scale,z1=back*scale;
    // Each plane is n·p <= d; grades use integer endpoint differences.
    const plane=(n,d)=>({n,d,norm:length(n)});
    const planes=[plane([-1,0,0],-x0),plane([1,0,0],x1),plane([0,0,-1],-z0),plane([0,0,1],z1),
      plane([rise,-w,0],rise*x0-w*top*scale),plane([-rise,w,0],-rise*x0+w*(top+thickness)*scale)];
    boxes.push({planes,left,right,front,back,point,thickness});
  }
  for(const [x,y,w] of map.platforms)add(x,x+w,y,0,-courseHalfWidth,courseHalfWidth,12);
  for(const [x,y,w,end] of map.slopes??[])add(x,x+w,y,end-y,-courseHalfWidth,courseHalfWidth,12);
  for(const p of map.depthCourse?.plates??[])add(p.minX,p.maxX,p.floor,p.gradeX,p.minZ,p.maxZ,14);
  const gates=[...(map.passages??[]),...(map.checkpoints??[])];
  if(map.exit)gates.push({x:map.exit[0],y:map.exit[1]});
  for(const {x,y} of gates){
    for(const dx of [-19,19])add(x+dx-1.5,x+dx+1.5,y-52,0,-9,-3,52);
    add(x-21,x+21,y-59,0,-9,-3,8);
  }
  cache.set(map,boxes);return boxes;
}

// Sweep the segment through each convex slab. Expanding the six planes by
// the sphere radius gives conservative contact at sharp corners.
function firstContact(boxes,start,travel,radius){
  let best=null;
  for(const box of boxes){
    let enter=-1,leave=timeUnit,face=null;
    for(const plane of box.planes){
      const gap=dot(plane.n,start)-plane.d-radius*plane.norm,rate=dot(plane.n,travel);
      if(gap>0 && rate>=0){leave=-1;break;}
      if(rate<0 && gap>=0){
        const t=Math.ceil(gap*timeUnit/-rate);
        if(t>enter){enter=t;face=plane;}
      }else if(rate>0)leave=Math.min(leave,Math.floor(-gap*timeUnit/rate));
      if(enter>leave)break;
    }
    if(face && enter<=leave && enter<=timeUnit && (!best || enter<best.t)){
      best={box,face,t:enter,at:plus(start,mul(travel,enter,timeUnit))};
    }
  }
  return best;
}
function freeSwing(position,velocity,anchor,rope){
  const next=plus(position,velocity),arm=delta(next,anchor),span=length(arm);
  if(span<=rope)return next;
  return plus(anchor,mul(arm,rope,span));
}
function planShot(boxes,p,v,dir,mode,scale,gravity){
  const range=(mode==='swing'?SPY_WEB.swingRange:SPY_WEB.zipRange)*scale;
  const ideal=plus(p,[dir[0]*88*scale,(mode==='swing'?-92:-24)*scale,dir[2]*88*scale]);
  const options=[];
  for(const box of boxes){
    const x=clamp(Math.trunc(ideal[0]/scale),box.left,box.right),z=clamp(Math.trunc(ideal[2]/scale),box.front,box.back);
    // Aim inside the visible solid; the first exposed face along the ray
    // determines the anchor, even when another ledge obstructs this target.
    const candidate=box.point(x,z,Math.floor(box.thickness/2)),ray=delta(candidate,p);
    if(length(ray)>range+16*scale || dot(ray,dir)<-4*scale)continue;
    const hit=firstContact(boxes,p,ray,0);
    if(!hit)continue;
    const arm=delta(hit.at,p),rope=length(arm);
    if(rope<22*scale || rope>range || (mode==='swing' && arm[1]>-12*scale))continue;
    const error=delta(hit.at,ideal);
    options.push({score:dot(error,error),anchor:hit.at,rope,face:hit.face});
  }
  options.sort((a,b)=>a.score-b.score);
  for(const option of options){
    if(mode==='zip')return option;
    // Predict the first twelve ticks using the real rope and collision
    // solver. A shot with an immediately obstructed arc is never fired.
    let pos=p,vel=v,clear=true;
    for(let t=0;t<12;t++){
      vel=[vel[0],vel[1]+gravity,vel[2]];
      const next=freeSwing(pos,vel,option.anchor,option.rope);
      vel=delta(next,pos);
      if(firstContact(boxes,pos,vel,SPY_WEB.radius*scale)){clear=false;break;}
      pos=next;
    }
    if(clear)return option;
  }
  return null;
}
function direction(body,input){
  const x=Number(!!input.right)-Number(!!input.left),z=Number(!!input.backward)-Number(!!input.forward);
  return x||z?[x,0,z]:[Math.sign(body.lookX)||(!body.lookZ?body.facing:0),0,Math.sign(body.lookZ)];
}
function reflect(v,face){
  const d=dot(v,face.n),nn=dot(face.n,face.n);
  return v.map((component,i)=>component-Math.trunc(2*d*face.n[i]/nn));
}
export function webView(body,scale){
  const web=body.web;
  if(!web || web.mode==='coast')return null;
  const [x,y,z]=web.anchor;
  return {mode:web.mode,anchor:{x:x/scale,y:y/scale,z:z/scale},length:web.rope/scale};
}

// The common controller already rides the upward-facing grades. Spicy also
// adheres on direct physical contact with an upright face or an underside.
export function catchSpySurface(body,map,scale,from){
  const radius=SPY_WEB.radius*scale;
  const start=[from[0],from[1]-radius,from[2]];
  const travel=[body.x-from[0],body.y-from[1],body.z-from[2]];
  if(!travel.some(Boolean))return;
  const contact=firstContact(solids(map,scale),start,travel,radius);
  if(!contact || contact.face.n[1]<0)return;
  const normal=contact.face.n,center=plus(start,mul(travel,Math.max(0,contact.t-1),timeUnit));
  body.x=center[0];body.y=center[1]+radius;body.z=center[2];
  body.web={mode:'cling',anchor:delta(center,mul(normal,radius,contact.face.norm)),rope:0,normal};
  body.vx=body.vy=body.vz=0;body.grounded=false;body.motion=null;body.coyote=0;
  body.dashTicks=0;body.pendingLip=null;body.lipJump=false;
}

// A handled tick owns the body until landing. Returning false runs Gravy's
// ordinary fixed-step movement with the same inputs and personal pickups.
export function stepSpyWeb(body,input,held,abilities,plan,map,scale,tick){
  let web=body.web;
  const mode=input.dive?'zip':input.dash && !body.grounded?'swing':null;
  if(!web && !mode)return false;
  const boxes=solids(map,scale),radius=SPY_WEB.radius*scale;
  const p=[body.x,body.y-radius,body.z],aim=direction(body,input);
  let v=[body.vx,body.vy,body.vz];
  if(mode && web?.mode!=='cling'){
    const hit=planShot(boxes,p,v,aim,mode,scale,plan.gravity);
    if(hit){
      web=body.web={mode,anchor:hit.anchor,rope:hit.rope,face:hit.face};
      if(mode==='swing')body.webJump=true;
      body.motion=null;body.grounded=false;body.coyote=0;body.dashTicks=0;body.lipJump=false;body.pendingLip=null;
    }
  }
  if(!web)return false;
  body.logicTick=tick+1;
  if(aim[0]||aim[2]){body.lookX=aim[0]*1024;body.lookZ=aim[2]*1024;if(aim[0])body.facing=aim[0];}
  const leavingCling=web.mode==='cling';
  if(leavingCling){
    if(!input.jump && !input.dive)return true;
    v=mul(web.normal,plan.leap,length(web.normal));
    if(input.jump && web.normal[1]===0)v[1]=-Math.trunc(plan.leap/2);
    web.mode='coast';
  }else if(web.mode==='swing' && !held.dash)web.mode='coast';
  const jumping=!leavingCling && input.jump && v[1]<0 && (body.webJump || (body.airJumpsUsed??0)<airJumpBudget(abilities));
  if(jumping && web.mode!=='zip'){
    web.mode='coast';v[1]*=2;
    if(body.webJump)body.webJump=false;
    else {body.airJumpsUsed=(body.airJumpsUsed??0)+1;body.airJumpSpent=true;}
  }
  if(web.mode==='zip'){
    const toward=delta(web.anchor,p),span=length(toward);
    v=mul(toward,Math.min(SPY_WEB.pullSpeed*scale,span),Math.max(1,span));
  }else{
    v[1]=Math.min(Math.trunc(210*scale/16),v[1]+plan.gravity);
    if(web.mode==='swing')v=delta(freeSwing(p,v,web.anchor,web.rope),p);
  }
  let contact=firstContact(boxes,p,v,radius);
  let next=contact?plus(p,mul(v,Math.max(0,contact.t-1),timeUnit)):plus(p,v);
  if(!contact && web.mode==='zip' && length(delta(next,web.anchor))<=radius){
    // A normal story step can start inside an expanded corner of a one-way
    // platform. Resolve the target face even in that inherited pose.
    contact={face:web.face};
    next=plus(web.anchor,mul(web.face.n,radius,web.face.norm));
  }
  if(contact){
    if(web.mode==='zip'){
      // Always stop at first physical contact. Holding Zip binds to the
      // face, including vertical walls and undersides. A tap rebounds.
      if(held.dive){web.mode='cling';web.normal=contact.face.n;v=[0,0,0];}
      else{web.mode='coast';v=reflect(v,contact.face);}
    }else if(contact.face.n[1]<0){
      // Use the exact foot height so normal grounded motion resumes cleanly.
      const face=contact.face;
      next[1]=Math.round((face.d-face.n[0]*next[0]-face.n[2]*next[2])/face.n[1])-radius;
      body.grounded=true;body.web=null;body.webJump=false;body.airJumpSpent=false;body.airJumpsUsed=0;body.airDashSpent=false;
      v=[0,0,0];
    }else if(web.mode==='coast'){
      web.mode='cling';web.normal=contact.face.n;web.anchor=delta(next,mul(web.normal,radius,contact.face.norm));v=[0,0,0];
    }else{
      // Project onto the struck plane, retaining tangential momentum.
      const n=contact.face.n,d=dot(v,n),nn=dot(n,n);
      v=v.map((component,i)=>component-Math.trunc(d*n[i]/nn));
      web.mode='coast';
    }
  }
  [body.x,body.y,body.z]=[next[0],next[1]+radius,next[2]];
  [body.vx,body.vy,body.vz]=v;
  return true;
}
