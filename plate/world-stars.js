// The same lattice coordinates identify a star from any player or camera.
// Generate only the cells close enough to contribute to this observer's sky.
const cellSize=180000,reach=cellSize*2.35,step=100;
const hash=(x,y,z,n)=>{
  let k=Math.imul(x,1597334677)^Math.imul(y,3812015801)^Math.imul(z,2798796415)^Math.imul(n,2246822519);
  k=Math.imul(k^(k>>>16),2246822519);
  return (k^(k>>>13))>>>0;
};
const fraction=k=>(k+.5)/4294967296;
export const voidTints=[0x8594ad,0xb5c5d9,0x576784,0xead1b1,0x83dde0,0xc5a3f0,0xeea9bb];
const key=(x,y,z)=>x+','+y+','+z;

export function createVoidStars(){
  let previousCell='',stars=[],lastSample='',directions=[];
  function sample(origin,seconds){
    const x=Math.floor(origin.x/step)*step,y=Math.floor(origin.y/step)*step,z=Math.floor(origin.z/step)*step;
    const cell=[x,y,z].map(v=>Math.floor(v/cellSize)),cellKey=key(...cell);
    const time=Math.floor(seconds*8)/8,stamp=key(x,y,z)+'/'+time;
    if(lastSample===stamp)return directions;
    lastSample=stamp;
    if(cellKey!==previousCell){
      previousCell=cellKey;stars=[];
      for(let i=cell[0]-3;i<=cell[0]+3;i++)for(let j=cell[1]-3;j<=cell[1]+3;j++)for(let k=cell[2]-3;k<=cell[2]+3;k++){
        for(let n=0;n<4;n++){
          const v=axis=>fraction(hash(i,j,k,n*5+axis));
          stars.push({x:(i+v(0))*cellSize,y:(j+v(1))*cellSize,z:(k+v(2))*cellSize,ink:v(3),event:v(4)});
        }
      }
    }
    directions=[];
    const cycle=Math.floor(time/84),phase=time-cycle*84;
    for(const star of stars){
      const dx=star.x-x,dy=star.y-y,dz=star.z-z,r=Math.hypot(dx,dy,dz);
      if(!r||r>reach)continue;
      const a=dx/r,b=dy/r,c=dz/r;
      const wave=phase/18*2-1,burst=phase<18 && Math.abs(a-wave)<.42;
      const ink=burst && star.ink>.52?3+Math.min(3,Math.floor(star.event*4)):Math.floor(star.ink*3);
      directions.push({x:a,y:b,z:c,ink});
      // Each shooting star follows its own world-space tangent for a short
      // interval, leaving six square samples across its trail.
      const start=star.event*17,age=phase-start;
      if(age<0||age>.85||star.ink<.84)continue;
      for(let tail=0;tail<6;tail++){
        const along=age*.35-tail*.008;
        if(along<0)break;
        const ex=a+along*c,ey=b-along*.3,ez=c-along*a,dist=Math.hypot(ex,ey,ez);
        directions.push({x:ex/dist,y:ey/dist,z:ez/dist,ink:tail<2?ink:tail<4?0:2});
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
  const points=new T.Points(geometry,material),tints=voidTints.map(color=>new T.Color(color));
  points.frustumCulled=false;points.renderOrder=-1999;
  let last='',sample;
  function update(actor,seconds){
    const origin={x:actor.x,y:16-actor.y,z:actor.z??0};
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
    positions.needsUpdate=true;colors.needsUpdate=true;geometry.setDrawRange(0,n);
  }
  return {points,update};
}
