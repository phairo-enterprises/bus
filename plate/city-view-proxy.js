const SIDE=128, LAYERS=3;
const cross=(a,b,u,v)=>(b.u-a.u)*(v-a.v)-(b.v-a.v)*(u-a.u);

// Three separate depth slices preserve foreground openings and rear buildings.
// Bake only near the requested view and retain each source fragment's normal.
export function cityView(T,o,lens,origins,focal){
  if(!lens||!focal||!origins.length)return null;
  const g=o.environmentLod.geometry;
  if(!g.boundingSphere)g.computeBoundingSphere();
  const center=g.boundingSphere.center.clone(),radius=g.boundingSphere.radius;
  const scale=o.matrixWorld.getMaxScaleOnAxis(),distance=lens.position.distanceTo(center.clone().applyMatrix4(o.matrixWorld));
  if(!radius||distance<=radius*scale || (2*radius*scale*focal)/(distance-radius*scale)>SIDE*.78)return null;
  const eye=o.worldToLocal(lens.position.clone()),dir=eye.sub(center).normalize();
  const yaw=Math.round(Math.atan2(dir.x,dir.z)/(Math.PI/8)),pitch=Math.round(Math.asin(dir.y)/(Math.PI/8));
  const a=yaw*Math.PI/8,b=pitch*Math.PI/8;
  const axis=new T.Vector3(Math.cos(b)*Math.sin(a),Math.sin(b),Math.cos(b)*Math.cos(a));
  const slope=Math.tan(.5*lens.fov*Math.PI/180)*Math.hypot(1,lens.aspect||1);
  // Bound the effect of moving a surface along the bake ray to its depth slice.
  // Translation only changes its projected location by the component across
  // the sightline, including the angle swept across the parcel itself.
  const optical=center.clone().applyMatrix4(o.matrixWorld).applyMatrix4(lens.matrixWorldInverse);
  const z=-optical.z-radius*scale;
  if(z<=0)return null;
  for(const worldEye of [lens.position,...origins]){
    const relative=o.worldToLocal(worldEye.clone()).sub(center),range=relative.length();
    if(range<=radius)return null;
    const dot=axis.dot(relative)/range;
    if(dot<=0)return null;
    const sin=Math.sqrt(Math.max(0,1-dot*dot)),span=radius/(range-radius);
    const depthError=(radius/LAYERS)*(sin+span);
    const near=Math.min(z,(range-radius)*scale)-radius*scale/LAYERS;
    if(near<=0)return null;
    const pixelError=(2*radius/(SIDE-2)+depthError)*scale*focal*Math.hypot(1,slope)/near;
    if(!(pixelError<=.85))return null;
  }
  return {axis,key:yaw+'/'+pitch};
}

export function* cityViewSlices(T,g,axis,incremental=true){
  const p=g.attributes.position,n=g.attributes.normal,c=g.attributes.color;
  const right=new T.Vector3().crossVectors(Math.abs(axis.y)>.98?new T.Vector3(0,0,1):new T.Vector3(0,1,0),axis).normalize();
  const up=new T.Vector3().crossVectors(axis,right).normalize(),v=new T.Vector3();
  const verts=[];
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
  for(let i=0;i<p.count;i++){
    if(incremental && i && i%128===0)yield;
    v.fromBufferAttribute(p,i);
    const u=v.dot(right),w=v.dot(up),z=v.dot(axis);
    verts.push({u,v:w,z});
    x0=Math.min(x0,u);x1=Math.max(x1,u);y0=Math.min(y0,w);y1=Math.max(y1,w);z0=Math.min(z0,z);z1=Math.max(z1,z);
  }
  if(!(x1>x0&&y1>y0))return null;
  const dx=(x1-x0)/(SIDE-2),dy=(y1-y0)/(SIDE-2),dz=Math.max(1e-8,(z1-z0)/LAYERS);
  x0-=dx;x1+=dx;y0-=dy;y1+=dy;
  for(const p of verts){p.u=(p.u-x0)/dx;p.v=(p.v-y0)/dy;}
  const bytes=new Uint8Array(SIDE*SIDE*4*4),norm=new Uint8Array(bytes.length);
  const depth=new Float64Array(bytes.length/4).fill(-Infinity),used=new Set();
  for(let i=0,count=g.index?.count??p.count;i<count;i+=3){
    if(incremental && i && i%96===0)yield;
    const ids=[0,1,2].map(k=>g.index?g.index.getX(i+k):i+k);
    const [a,b,d]=ids.map(j=>verts[j]),area=cross(a,b,d.u,d.v);
    if(area<=1e-10)continue;
    for(let row=Math.max(0,Math.floor(Math.min(a.v,b.v,d.v)));row<Math.min(SIDE,Math.ceil(Math.max(a.v,b.v,d.v)));row++){
      if(incremental && row%4===0)yield;
      for(let col=Math.max(0,Math.floor(Math.min(a.u,b.u,d.u)));col<Math.min(SIDE,Math.ceil(Math.max(a.u,b.u,d.u)));col++){
        const u=col+.5,w=row+.5,wa=cross(b,d,u,w)/area,wb=cross(d,a,u,w)/area,wc=1-wa-wb;
        if(Math.min(wa,wb,wc)<-1e-7)continue;
        const z=a.z*wa+b.z*wb+d.z*wc,layer=Math.min(LAYERS-1,Math.max(0,Math.floor((z-z0)/dz)));
        const k=(row*SIDE*4+layer*SIDE+col),j=k*4;
        if(z<depth[k])continue;
        depth[k]=z;used.add(layer);
        const bary=(attr,key)=>attr[key](ids[0])*wa+attr[key](ids[1])*wb+attr[key](ids[2])*wc;
        for(const [index,key] of ['getX','getY','getZ'].entries()){
          bytes[j+index]=Math.round(255*Math.min(1,Math.max(0,c?bary(c,key):1)));
          norm[j+index]=Math.round(127.5*(1+bary(n,key)));
        }
        bytes[j+3]=norm[j+3]=255;
      }
    }
  }
  if(!used.size)return null;
  const xyz=[],normals=[],uv=[];
  for(const layer of used){
    const z=z0+(layer+.5)*dz;
    for(const [x,y] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
      v.copy(right).multiplyScalar(x?x1:x0).addScaledVector(up,y?y1:y0).addScaledVector(axis,z);
      xyz.push(v.x,v.y,v.z);normals.push(axis.x,axis.y,axis.z);uv.push((layer+x)/4,y);
    }
  }
  const geometry=new T.BufferGeometry();
  for(const [k,data,width] of [['position',xyz,3],['normal',normals,3],['uv',uv,2]])
    geometry.setAttribute(k,new T.Float32BufferAttribute(data,width));
  geometry.boundingBox=g.boundingBox.clone();geometry.boundingSphere=g.boundingSphere.clone();
  function texture(data){
    const t=new T.DataTexture(data,4*SIDE,SIDE,T.RGBAFormat);t.minFilter=t.magFilter=T.NearestFilter;t.needsUpdate=true;return t;
  }
  return {geometry,texture:texture(bytes),normalTexture:texture(norm),card:true,error:0,
    sourceCount:(g.index?.count??p.count)/3,proxyCount:xyz.length/9};
}

export function bakeCityView(T,g,axis){
  return cityViewSlices(T,g,axis,false).next().value;
}
