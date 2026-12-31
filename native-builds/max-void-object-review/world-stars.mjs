// The same lattice coordinates identify a star from any player or camera.
// Generate only the cells close enough to contribute to this observer's sky.
const cellSize=180000,reach=cellSize*2.35,step=100;
const hash=(x,y,z,n)=>{
  let k=Math.imul(x,1597334677)^Math.imul(y,3812015801)^Math.imul(z,2798796415)^Math.imul(n,2246822519);
  k=Math.imul(k^(k>>>16),2246822519);
  return (k^(k>>>13))>>>0;
};
const fraction=k=>(k+.5)/4294967296;
// The sea of data is visible inside the avatar's field. The unobserved
// exterior stays black, including when the camera looks back at the field.
export const dataVoid=Object.freeze({sea:0x06090f,exterior:0x000000});
export const voidTints=Object.freeze([0x92979f,0xd2d5db,0x565e6b,
  0xef9294,0x94aaff,0x98ee90,0xf1db86,0xd09aee]);
const key=(x,y,z)=>x+','+y+','+z;
const burstSeconds=18,cycleSeconds=84;

// A static star's actual world lattice position. A loaded Void record may
// reference this anchor; the unloaded star field and a far object use the
// same position and quiet ink, not two separately generated fields.
function latticeStar(i,j,k,n){
  const v=axis=>fraction(hash(i,j,k,n*5+axis));
  return {id:key(i,j,k)+','+n,x:(i+v(0))*cellSize,y:(j+v(1))*cellSize,z:(k+v(2))*cellSize,
    ink:v(3),seed:hash(i,j,k,n*5+4)};
}
export function voidStarAnchor(i,j,k,n){
  if(![i,j,k,n].every(Number.isSafeInteger)||n<0||n>=4 ||
      Math.max(Math.abs(i),Math.abs(j),Math.abs(k))>0x7fffffff)
    throw new RangeError('Invalid Void star anchor');
  return latticeStar(i,j,k,n);
}
function quantizedOrigin(origin){
  return {x:Math.floor(origin.x/step)*step,y:Math.floor(origin.y/step)*step,z:Math.floor(origin.z/step)*step};
}
// Use exactly the existing quiet sky projection. This projects a verified
// supplied anchor, not a second procedural replacement for loaded objects.
export function projectVoidAnchor(anchor,origin){
  const {x,y,z}=quantizedOrigin(origin),dx=anchor.x-x,dy=anchor.y-y,dz=anchor.z-z,r=Math.hypot(dx,dy,dz);
  if(!r||r>reach)return null;
  return {x:dx/r,y:dy/r,z:dz/r,ink:Math.floor(anchor.ink*3)};
}

export function createVoidStars(){
  let previousCell='',stars=[],lastSample='',directions=[];
  function sample(origin,seconds){
    const x=Math.floor(origin.x/step)*step,y=Math.floor(origin.y/step)*step,z=Math.floor(origin.z/step)*step;
    const cell=[x,y,z].map(v=>Math.floor(v/cellSize)),cellKey=key(...cell);
    // A shared clock gives observers the same shower. Reduced motion (null)
    // shows only the fixed stars. A quiet sky needs no per-frame resampling.
    const time=seconds==null?burstSeconds:Math.floor(seconds*24)/24;
    const cycle=Math.floor(time/cycleSeconds),phase=time-cycle*cycleSeconds;
    const active=phase<burstSeconds,stamp=key(x,y,z)+'/'+(active?time:'quiet');
    if(lastSample===stamp)return directions;
    lastSample=stamp;
    if(cellKey!==previousCell){
      previousCell=cellKey;stars=[];
      for(let i=cell[0]-3;i<=cell[0]+3;i++)for(let j=cell[1]-3;j<=cell[1]+3;j++)for(let k=cell[2]-3;k<=cell[2]+3;k++){
        for(let n=0;n<4;n++){
          stars.push(latticeStar(i,j,k,n));
        }
      }
    }
    directions=[];
    const angle=fraction(hash(cycle,0,0,17))*Math.PI*2;
    const sweepX=Math.cos(angle),sweepZ=Math.sin(angle);
    const wave=2*phase/burstSeconds-1;
    for(const star of stars){
      const dx=star.x-x,dy=star.y-y,dz=star.z-z,r=Math.hypot(dx,dy,dz);
      if(!r||r>reach)continue;
      const a=dx/r,b=dy/r,c=dz/r;
      const event=active?fraction(hash(star.seed,cycle,0,1)):0;
      const inBand=active && Math.abs(a*sweepX+c*sweepZ-wave)<.30;
      const ink=inBand && star.ink>.70?3+Math.floor(event*(voidTints.length-3)):Math.floor(star.ink*3);
      directions.push({x:a,y:b,z:c,ink});
      if(!active)continue;
      // Each shooting star follows its own world-space tangent for a short
      // interval, leaving six samples across its trail.
      const start=event*(burstSeconds-1),age=phase-start;
      if(age<0 || age>.85 || star.ink<.88)continue;
      for(let tail=0;tail<6;tail++){
        const along=age*.35-tail*.008;
        if(along<0)break;
        const ex=a+along*(b*sweepZ-c*.3),ey=b+along*(c*sweepX-a*sweepZ),
          ez=c+along*(a*.3-b*sweepX),dist=Math.hypot(ex,ey,ez);
        directions.push({x:ex/dist,y:ey/dist,z:ez/dist,ink:tail<2?(ink>=3?ink:1):tail<4?0:2});
      }
    }
    return directions;
  }
  // Return a caller-owned copy of the visible static anchor metadata. This is
  // source identity only; actual loaded object geometry and access are separate.
  function anchors(origin){
    sample(origin,null);
    return stars.filter(star=>projectVoidAnchor(star,origin)).map(star=>({...star}));
  }
  return {sample,anchors};
}

// The original four-corner sky marks, at the 540-row reference lens.
// Only the silhouette changes. Positions, inks and shower timing stay shared.
const square=[[-1,-1],[1,-1],[1,1],[-1,1]],diamond=[[-1,0],[0,-1],[1,0],[0,1]];
export const starOutline=ink=>ink===2?square:diamond;
const halfAngle=Math.tan(23*Math.PI/180)/540;

export function createSkyFacets(T,volume){
  const field=createVoidStars(),geometry=new T.BufferGeometry();
  const capacity=4096,positions=new T.BufferAttribute(new Float32Array(capacity*12),3),
    colors=new T.BufferAttribute(new Float32Array(capacity*12),3);
  const indices=new Uint16Array(capacity*6),inks=new Uint8Array(capacity);
  for(let q=0;q<capacity;q++){
    const i=q*4;
    indices.set([i,i+1,i+2,i,i+2,i+3],q*6);
  }
  geometry.setIndex(new T.BufferAttribute(indices,1));
  geometry.setAttribute('position',positions);geometry.setAttribute('color',colors);geometry.setDrawRange(0,0);
  const tints=voidTints.map(color=>new T.Color(color)),corners=Array.from({length:4},()=>new T.Vector3());
  const h=new T.Vector3(),v=new T.Vector3(),ray=new T.Vector3();
  const vertical=new T.Vector3(0,1,0),other=new T.Vector3(1,0,0);
  let last='',sample;
  function update(actor,seconds){
    const origin=volume.origin;
    const directions=field.sample(origin,seconds);
    const pose=[origin.x,origin.y,origin.z,actor.lookX,actor.lookZ,actor.lookPitch,actor.lookRoll,actor.facing,volume.radiusMetres()].join('/');
    if(sample===directions && last===pose)return;
    last=pose;sample=directions;
    let n=0;
    stars:for(const direction of directions){
      h.crossVectors(Math.abs(direction.y)>.999?other:vertical,direction).normalize();
      v.crossVectors(direction,h).normalize();
      const outline=starOutline(direction.ink);
      const r=halfAngle*(direction.ink===2?1.35:direction.ink===1?3.15:1.95);
      // skyPoint reuses one vector. Stage all four corners before changing
      // the batch, and leave moving floor shadows to each display pass.
      for(let j=0;j<4;j++){
        const [x,y]=outline[j];
        ray.copy(direction).addScaledVector(h,x*r).addScaledVector(v,y*r);
        const pos=volume.skyPoint(ray,false);
        if(!pos)continue stars;
        corners[j].copy(pos);
      }
      const color=tints[direction.ink];
      inks[n]=direction.ink;
      for(let j=0;j<4;j++){
        const i=n*4+j,p=corners[j];
        positions.setXYZ(i,p.x,p.y,p.z);colors.setXYZ(i,color.r,color.g,color.b);
      }
      if(++n===capacity)break;
    }
    // The visible samples always fill a prefix. Keep larger writes pending
    // until r128 consumes each attribute, including after skipped draws.
    if(n){
      positions.updateRange.count=Math.max(positions.updateRange.count,12*n);
      colors.updateRange.count=Math.max(colors.updateRange.count,12*n);
    }
    positions.needsUpdate=true;colors.needsUpdate=true;geometry.setDrawRange(0,n*6);
  }
  return {geometry,inks,update};
}

export function createVoidSky(T,own,volume){
  const {geometry,update}=createSkyFacets(T,volume);
  const material=own(new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true,depthTest:false,depthWrite:false,toneMapped:false}));
  material.userData.voidStars=true;
  const points=new T.Mesh(own(geometry),material);
  points.frustumCulled=false;points.renderOrder=-1999;
  return {points,update};
}
