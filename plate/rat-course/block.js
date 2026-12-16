// All ramps use the ordinary World gradeX or gradeZ contact. The two short
// edges coincide with the two level pads. A cut leaves an actual open lip.
const snap=Math.round;
const key=/^[a-z][a-z0-9-]*$/;
export const paints={
 basalt:0x464a57,shadow:0x323845,slate:0x5d667a,stone:0x929394,sun:0xdbb979,
 clay:0xbd7350,brick:0x934957,cream:0xf1d8a5,coral:0xe98a64,amber:0xf5ad46,
 copper:0xa36042,oak:0x76533e,pine:0x235d57,olive:0x78914f,leaf:0x57a067,
 moss:0x487055,jade:0x37a68e,tide:0x2a7188,spray:0x8cd4cf,ice:0x88bfe2,
 snow:0xd7ebef,navy:0x324865,lilac:0xa990c7,plum:0x684a82,rose:0xc56280,
 violet:0x7a73ba,sky:0x68a5c2,steel:0x758da1,sand:0xdca966,glass:0x7fb8c0
};
const paint=k=>{if(Number.isInteger(k))return k;if(paints[k]===undefined)throw Error('Unknown paint '+k);return paints[k]};

const edges=(lo,hi)=>({minX:Math.min(lo.x,hi.x),maxX:Math.max(lo.x,hi.x),minZ:Math.min(lo.z,hi.z),maxZ:Math.max(lo.z,hi.z)});
export const boxOf=p=>({minX:p.minX,maxX:p.maxX,minZ:p.minZ,maxZ:p.maxZ,top:p.floor+Math.min(0,p.gradeX||0)+Math.min(0,p.gradeZ||0),bottom:p.floor+Math.max(0,p.gradeX||0)+Math.max(0,p.gradeZ||0)+p.thickness});
export function bounds(rows){
 const ext={minX:Infinity,top:Infinity,minZ:Infinity,maxX:-Infinity,bottom:-Infinity,maxZ:-Infinity};
 for(const b of rows)for(const k of Object.keys(ext))ext[k]=(k==='top'||k.startsWith('min')?Math.min:Math.max)(ext[k],b[k]);
 return ext;
}
export class Block{
 constructor(number,context,material,edge){
  this.id='rat-'+String(number).padStart(3,'0');
  this.number=number;this.context=context;this.origin=[0,0,0];
  this.material=material;this.edge=edge;this.siteMode='adapted';
  this.plates=[];this.sites={};this.routes=[];this.roles={};this.exclusions=[];this.contacts={};
  if(context.blocks.has(number))throw Error('Repeated course '+number);
  context.blocks.set(number,this);
 }
 // Local coordinates are expressed in native units. No runtime transformation of the survey.
 world(x,h,z){const [x0,y0,z0]=this.origin;return {x:snap(x0+x),y:snap(y0-h),z:snap(z0+z)}}
 axis(ref){const p=typeof ref==='string'?this.sites[ref]:ref;if(!p)throw Error(this.id+' unknown site '+ref);return p}
 add(name,surface,tint,kind='track'){
  const id=this.id+'-'+name;
  if(!key.test(name)||this.roles[id]||this.context.pieces.has(id))throw Error('Invalid or repeated plate '+id);
  const p={id,region:this.id,color:paint(tint??this.material),...surface};
  for(const k of ['minX','maxX','minZ','maxZ','thickness','floor','gradeX','gradeZ'])if(k in p&&!Number.isSafeInteger(p[k]))throw Error('Invalid '+k+' '+id);
  if(!(p.maxX>p.minX&&p.maxZ>p.minZ&&p.thickness>0))throw Error('Empty plate '+id);
  this.plates.push(p);this.roles[id]=kind;this.context.pieces.set(id,p);
  return p;
 }
 // Standing surface with real thickness. Vertical objects use a bounded top and bottom.
 box(name,x,h,z,w,d,t=24,tint=this.material,kind='structure'){
  const {x:a,y:floor,z:b}=this.world(x,h,z);
  const minX=snap(a-w/2),minZ=snap(b-d/2);
  return this.add(name,{minX,maxX:minX+snap(w),minZ,maxZ:minZ+snap(d),floor,thickness:snap(t)},tint,kind);
 }
 prism(name,points,h,t,tint=this.material,kind='structure'){
  const corners=points.map(([x,z])=>{const q=this.world(x,0,z);return [q.x,q.z]});
  const xs=corners.map(v=>v[0]),zs=corners.map(v=>v[1]);
  return this.add(name,{minX:Math.min(...xs),maxX:Math.max(...xs),minZ:Math.min(...zs),maxZ:Math.max(...zs),
   corners,floor:this.world(0,h,0).y,thickness:snap(t)},tint,kind);
 }
 site(name,point,support,role='landing',flags={}){
  if(!key.test(name)||this.sites[name])throw Error('Bad anchor '+this.id+' / '+name);
  const {x,y,z}=point;
  const id=this.id+'/'+name;
  if(![x,y,z].every(Number.isFinite))throw Error('Bad pose '+id);
  const s={id,x,y,z,support,role,placement:this.siteMode,...flags};
  this.sites[name]=s;this.context.sites.set(id,s);
  return s;
 }
 pad(name,x,h,z,w=216,d=w,tint=this.material,thickness=28,role='landing'){
  const p=this.box(name,x,h,z,w,d,thickness,tint,'landing');
  const s=this.site(name,this.world(x,h,z),p.id,role);
  this.contacts[s.id]=p;
  return s;
 }
 // References point into the existing terrain or into a shared piece. No second solid.
 borrow(name,n,other,role='shared'){
  const block=this.context.blocks.get(n);
  const s=block.axis(other);
  const v=this.site(name,s,s.support,role,{sharedWith:s.id,placement:s.placement});
  this.contacts[v.id]=block.contacts[s.id]??this.context.pieces.get(s.support);
  return v;
 }
 at(name,ref,dx=0,dz=0,role='site',extra={}){
  const p=this.axis(ref);
  const s=this.site(name,{x:p.x+dx,y:p.y,z:p.z+dz},p.support,role,{...extra,placement:p.placement});
  this.contacts[s.id]=this.contacts[p.id];return s;
 }
 // Rectangular contact footprint at a witness point on pre-existing ground.
 ground(name,x,h,z,support,w=180,d=180,role='floor',extra={}){
  const p=this.world(x,h,z);
  const s=this.site(name,p,support,role,extra);
  this.contacts[s.id]={...edges({x:p.x-w/2,z:p.z-d/2},{x:p.x+w/2,z:p.z+d/2}),floor:p.y};
  return s;
 }
 // One ordinary plate per segment. A slanted plan uses a convex quadrilateral.
 // Parallel short sides align with the dominant grade axis. No catch surface underneath.
 connect(name,from,to,width=148,tint=this.material,opt={}){
  const p=this.axis(from),q=this.axis(to),dx=q.x-p.x,dz=q.z-p.z;
  const x=Math.abs(dx)>=Math.abs(dz),a=x?'x':'z',b=x?'z':'x',dir=Math.sign(q[a]-p[a]);
  const end=(s,sign)=>{
   const pad=this.contacts[s.id];
   if(!pad)throw Error('No contact extent '+s.id);
   return pad[(sign>0?'max':'min')+a.toUpperCase()];
  };
  let near=end(p,dir),far=end(q,-dir);
  if((far-near)*dir<=0){
   if(p.y===q.y&&opt.touch)return null;
   throw Error('Collapsed contact '+this.id+' '+name+' '+p.id+' '+q.id+' '+(far-near)*dir);
  }
  const ww=Array.isArray(width)?width:[width,width];
  const cross=(u,v)=>x?[u,v]:[v,u];
  const atEdge=(s,u,w)=>{
   const pad=this.contacts[s.id],axis=b.toUpperCase();
   const v=p[b]+(u-p[a])*(q[b]-p[b])/(q[a]-p[a]);
   const margin=Math.min(38,Math.floor((pad['max'+axis]-pad['min'+axis])/3));
   const center=Math.min(pad['max'+axis]-margin,Math.max(pad['min'+axis]+margin,v));
   return snap(center-w/2);
  };
  const lp=atEdge(p,near,ww[0]),lq=atEdge(q,far,ww[1]);
  const corners=[cross(near,lp),cross(far,lq),cross(far,lq+ww[1]),cross(near,lp+ww[0])];
  const xs=corners.map(c=>c[0]),zs=corners.map(c=>c[1]);
  const surface={minX:Math.min(...xs),maxX:Math.max(...xs),minZ:Math.min(...zs),maxZ:Math.max(...zs),
    floor:dir>0?p.y:q.y,thickness:opt.thickness??22};
  if(p.y!==q.y)surface[x?'gradeX':'gradeZ']=(q.y-p.y)*dir;
  if(lp!==lq||ww[0]!==ww[1])surface.corners=corners;
  const length=Math.abs(far-near),lateral=Math.abs(lp-lq);
  const parts=Math.ceil(Math.max(length/11900,lateral/4140,1));
  if(parts===1)return this.add(name,surface,tint,opt.kind??'link');
  // Long elevated roads split at shared integer vertices. No oversized diagonal
  // rectangle enters the native broad-phase index and no far-field floor is added.
  const grade=x?'gradeX':'gradeZ',list=[];
  for(let k=0;k<parts;k++){
   const mix=(v,w,i)=>snap(v+(w-v)*i/parts);
   const [p0,p1]=[k,k+1].map(i=>[mix(near,far,i),mix(lp,lq,i),mix(lp+ww[0],lq+ww[1],i),mix(p.y,q.y,i)]);
   const v=[cross(p0[0],p0[1]),cross(p1[0],p1[1]),cross(p1[0],p1[2]),cross(p0[0],p0[2])];
   const xx=v.map(a=>a[0]),zz=v.map(a=>a[1]);
   const s={minX:Math.min(...xx),maxX:Math.max(...xx),minZ:Math.min(...zz),maxZ:Math.max(...zz),
    floor:dir>0?p0[3]:p1[3],thickness:surface.thickness};
   if(p1[3]!==p0[3])s[grade]=dir*(p1[3]-p0[3]);
   if(p0[1]!==p1[1]||p0[2]!==p1[2])s.corners=v;
   list.push(this.add(name+(k?'-span-'+(k+1):''),s,tint,opt.kind??'link'));
  }
  return list[0];
 }
 // Consecutive steps with explicit transitions. A source gap stays open.
 path(name,sequence,options={}){
  const pts=sequence.map(p=>Array.isArray(p)?this.pad(...p):this.axis(p));
  const transitions=[];
  const along=(v,i)=>typeof v==='function'?v(i):v;
  for(let j=1;j<pts.length;j++){
   const a=pts[j-1],b=pts[j],kind=options.steps?.[j]??options.step??'walk';
   const part=typeof kind==='string'?{kind}:kind;
   const mode=part.kind;
   const via=mode==='walk'?this.connect(name+'-link-'+j,a,b,part.width??along(options.width,j)??144,part.tint??options.tint??this.material,part)?.id:
    mode==='shared'?part.via??a.support:null;
   transitions.push({from:a.id,to:b.id,mode,...(via?{via}:{}),...(part.note?{note:part.note}:{})});
  }
  const path={id:this.id+'/'+name,role:options.role??(this.routes.length?'alternative':'primary'),
   sites:pts.map(s=>s.id),transitions};
  if(options.note)path.note=options.note;
  if(options.evidence)path.evidence=options.evidence;
  if(this.routes.some(p=>p.id===path.id))throw Error('Repeated path '+path.id);
  this.routes.push(path);
  if(path.role==='primary'){this.entry=pts[0].id;this.terminal=pts.at(-1).id}
  return pts;
 }
 // Open shaft, passage or painted arch. Lintel and posts all occupy finite collision volumes.
 arch(name,ref,axis='x',span=216,height=196,pillar=28,tint=this.edge,offset=0,depth=42){
  const p=this.axis(ref),[ox,oy,oz]=this.origin;
  const x=p.x-ox,h=oy-p.y,z=p.z-oz;
  const u=axis==='x';
  const cut=(key,side,w,y,t)=>this.box(name+'-'+key,x+(u?offset:side),h+y,z+(u?side:offset),u?depth:w,u?w:depth,t,tint,'aperture');
  cut('north',-(span+pillar)/2,pillar,height,height);
  cut('south',(span+pillar)/2,pillar,height,height);
  cut('header',0,span+2*pillar,height+pillar,pillar);
 }
 void(key,x,h,z,width,depth,reason){
  this.exclusions.push({id:this.id+'/'+key,...this.world(x,h,z),width,depth,reason});
 }
}
export const pt=(name,x,h,z,w=216,d=w,tint,thickness,role)=>[name,snap(x),snap(h),snap(z),snap(w),snap(d),tint,thickness,role];
