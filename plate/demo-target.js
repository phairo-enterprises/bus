import {PLATE_SCALE as unit} from './plate-movement.js';
import {distance,startBody,stride,measureLine,sameFoot} from './demo-paths.js';
import {feet} from './runner-forecast.js';
import {surveyedTerrain} from './recovered-terrain.js';
import {survey} from './recovered-blocks.js';

// World coordinates point down. The drawing camera and optical frame point up.
// A tap uses the rendered eye and its off-centre projection, including portrait.
export function touchRay(basis,u,v){
  const {eye,right,up,forward,projection:p}=basis;
  const x=(2*u-1+p.offsetX)/p.x,y=(1-2*v+p.offsetY)/p.y;
  const axis=k=>forward[k]+right[k]*x+up[k]*y;
  return {eye:[eye.x,-eye.y,eye.z],direction:[axis('x'),-axis('y'),axis('z')]};
}

const subtract=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];

function triangle(origin,d,a,b,c){
  const ab=subtract(b,a),ac=subtract(c,a),p=cross(d,ac),den=dot(ab,p);
  if(Math.abs(den)<1e-10)return Infinity;
  const t=subtract(origin,a),u=dot(t,p)/den;
  if(u<0||u>1)return Infinity;
  const q=cross(t,ab),v=dot(d,q)/den;
  if(v<0||u+v>1)return Infinity;
  const depth=dot(ac,q)/den;
  return depth>0?depth:Infinity;
}

// Both the optical checks and picking use the registered triangles. The
// index has the complete measured boxes, including overhangs and rear fins.
let boxes;
export function nearestSurface(eye,direction,max=Infinity,owners=null){
  boxes??=surveyedTerrain().parts;
  let near=max,owner;
  for(const {id,box:b,points} of boxes){
    if(owners&&!owners.has(id))continue;
    let lo=0,hi=near;
    for(let i=0;i<3;i++){
      const lower=i===0?b.minX:i===1?b.top:b.minZ,upper=i===0?b.maxX:i===1?b.bottom:b.maxZ;
      if(!direction[i]){
        if(eye[i]<lower||eye[i]>upper){hi=-1;break;}
      }else{
        const a=(lower-eye[i])/direction[i],c=(upper-eye[i])/direction[i];
        lo=Math.max(lo,Math.min(a,c));hi=Math.min(hi,Math.max(a,c));
        if(hi<lo)break;
      }
    }
    if(hi<lo)continue;
    for(const [a,c,d] of survey.faces){
      const t=triangle(eye,direction,points[a],points[c],points[d]);
      if(t<near){owner=id;near=t;}
    }
  }
  if(!owner)return null;
  const [x,y,z]=eye.map((v,i)=>v+direction[i]*near);
  return {x,y,z,support:owner,depth:near};
}

export function pickWalk(graph,basis,u,v){
  if(!basis||!Number.isFinite(u+v)||u<0||u>1||v<0||v>1)return null;
  const {eye,direction}=touchRay(basis,u,v);
  // A visible wall blocks picks on the floor beyond the wall.
  const hit=nearestSurface(eye,direction);
  return hit&&[...graph.values()].some(p=>p.support===hit.support)?hit:null;
}

// Only a user request compiles a detour. Preflight uses a private copy of the
// Runner. Forward and return commands are retained separately because uphill
// contact need not be symmetric. A failed tap cannot move an actor.
export function planDetour(map,graph,hit){
  if(!hit||![hit.x,hit.y,hit.z].every(Number.isFinite))return;
  const choices=[...graph.values()].filter(p=>p.support===hit.support&&distance(p,hit)<=360)
    .sort((a,b)=>distance(a,hit)-distance(b,hit));
  for(const p of choices.slice(0,4)){
    const dx=Math.round((hit.x-p.x)*unit/stride),dz=Math.round((hit.z-p.z)*unit/stride);
    const moves=[[dx<0?1:2,Math.abs(dx)],[dz<0?4:8,Math.abs(dz)]].filter(([,n])=>n);
    const first=startBody(map,p);
    for(const order of [moves,[...moves].reverse()]){
      const run=order.concat([...order].reverse().map(([m,n])=>[m===1?2:m===2?1:m===4?8:4,n]));
      let b=first,point=feet(b),valid=true;
      const out=[],back=[];
      for(const [i,[mask,count]] of run.entries()){
        const line=measureLine(map,b,mask,count);
        if(!line||line.plate!==p.support){valid=false;break;}
        (i<order.length?out:back).push(...line.steps);
        b=line.body;
        if(i+1===order.length)point=feet(b);
      }
      // Reject underside picks and targets behind a different layer.
      if(valid&&sameFoot(first,b)&&distance(point,hit)<=2&&Math.abs(point.y-hit.y)<=10){
        const nearest=map.sharedJungle.lineup.seats.filter(s=>s.support===p.support)
          .sort((a,b)=>distance(a,point)-distance(b,point))[0];
        const label=nearest?'Near '+nearest.number:p.label;
        const {x,y,z,support}=hit;
        return {node:p.id,label,point:{...point,support:p.support},out,back,hit:{x,y,z,support}};
      }
    }
  }
}
