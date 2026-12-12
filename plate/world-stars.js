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
          const v=axis=>fraction(hash(i,j,k,n*5+axis));
          stars.push({x:(i+v(0))*cellSize,y:(j+v(1))*cellSize,z:(k+v(2))*cellSize,ink:v(3),seed:hash(i,j,k,n*5+4)});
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
      // interval, leaving six square samples across its trail.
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
  return {sample};
}

export function createVoidSky(T,own,volume){
  const field=createVoidStars(),geometry=own(new T.BufferGeometry());
  const capacity=4096,positions=new T.BufferAttribute(new Float32Array(capacity*3),3),
    colors=new T.BufferAttribute(new Float32Array(capacity*3),3);
  geometry.setAttribute('position',positions);geometry.setAttribute('color',colors);geometry.setDrawRange(0,0);
  const material=own(new T.PointsMaterial({size:2,sizeAttenuation:false,vertexColors:true,depthTest:false,depthWrite:false,toneMapped:false}));
  material.userData.voidStars=true;
  const points=new T.Points(geometry,material),tints=voidTints.map(color=>new T.Color(color));
  points.frustumCulled=false;points.renderOrder=-1999;
  let last='',sample;
  function update(actor,seconds){
    const origin=volume.origin;
    const directions=field.sample(origin,seconds);
    const pose=[origin.x,origin.y,origin.z,actor.lookX,actor.lookZ,actor.facing,volume.radiusMetres()].join('/');
    if(sample===directions && last===pose)return;
    last=pose;sample=directions;
    let n=0;
    for(const direction of directions){
      // A moving floor can uncover stars while reduced motion holds this
      // vertex buffer stationary. The display pass clips their current shadow.
      const pos=volume.skyPoint(direction,false);
      if(!pos)continue;
      const color=tints[direction.ink];
      positions.setXYZ(n,pos.x,pos.y,pos.z);colors.setXYZ(n,color.r,color.g,color.b);
      if(++n===capacity)break;
    }
    // The visible samples always fill a prefix. Keep larger writes pending
    // until r128 consumes each attribute, including after skipped draws.
    if(n){
      positions.updateRange.count=Math.max(positions.updateRange.count,3*n);
      colors.updateRange.count=Math.max(colors.updateRange.count,3*n);
    }
    positions.needsUpdate=true;colors.needsUpdate=true;geometry.setDrawRange(0,n);
  }
  return {points,update};
}
