import {arcadeColors,courtyardFinish} from './arcade-palette.js';
import {enamelGeometry} from './enamel-geometry.js';
import {distanceGlass} from './plate-materials.js';

// The native Ultimate Pylon fin. Keep the exact profile and glass proportions.
// A quarter-size post is 24 units high beside a 40-unit starting block.
function profile(T,paint){
  return enamelGeometry(T,[
    [96,10,12,0,0,paint.accent],[93,10,12,0,0,paint.enamel],
    [93,8,10,0,0,paint.enamel],[88,8,10,0,0,paint.dark],
    [88,2,4,0,0,paint.shine],[18,2,4,0,0,paint.shine],
    [18,9,11,0,0,paint.shine],[16,9,11,0,0,paint.dark],[0,9,11,0,0]
  ],paint.accent,paint.dark);
}

function placements(T,seats,radius){
  const world=([x,y,z])=>new T.Vector3(x,-y,z);
  const bases=seats.map(seat=>{
    const center=world(seat.surface),up=world(seat.normal).normalize();
    const side=world(seat.forward).cross(up).normalize();
    const body=world(seat.x==null?seat.surface:[seat.x,seat.y,seat.z]);
    body.y+=16;
    return {seat,center,body,up,side,ahead:up.clone().cross(side)};
  });
  const delta=new T.Vector3(),bounds=new T.Box3(),half=new T.Vector3(),mid=new T.Vector3();
  const profileBounds=new T.Box3(new T.Vector3(-10,0,-12),new T.Vector3(10,96,12));
  return bases.map(({seat,center,up,side,ahead},i)=>{
    // Start outside the pair. On steep surfaces the cap may lean into the
    // standing racer. Check the full rotated post against every 32-high body
    // and the foot against neighboring marks before choosing a rim position.
    const sign=delta.subVectors(center,bases[i^1].center).dot(side)<0?-1:1;
    const pose=new T.Matrix4().makeBasis(side,up,ahead.clone().negate()).scale(new T.Vector3(.25,.25,.25));
    bounds.copy(profileBounds).applyMatrix4(pose);
    bounds.getSize(half).multiplyScalar(.5).add(new T.Vector3(radius,16,radius));
    let best=-Infinity,chosen;
    for(const edge of [sign,-sign])for(const offset of [0,.3,-.3]){
      const foot=center.clone().addScaledVector(side,edge*(seat.width/2+2.5)).addScaledVector(ahead,offset*seat.depth);
      bounds.getCenter(mid).add(foot);
      let gap=Infinity;
      for(const other of bases){
        delta.subVectors(mid,other.body);
        gap=Math.min(gap,Math.max(Math.abs(delta.x)-half.x,Math.abs(delta.y)-half.y,Math.abs(delta.z)-half.z)-.5);
        if(other.seat===seat)continue;
        delta.subVectors(foot,other.center);
        gap=Math.min(gap,Math.max(Math.abs(delta.dot(other.side))-other.seat.width/2,
          Math.abs(delta.dot(other.ahead))-other.seat.depth/2,Math.abs(delta.dot(other.up))-32)-4.1);
      }
      if(gap>=0)return pose.setPosition(foot);
      if(gap>best){best=gap;chosen=foot;}
    }
    return pose.setPosition(chosen);
  });
}

// Keep five pairs together for the native visibility passes. A single batch
// for the whole line would select the nearest pane's opacity for every post.
function batch(T,shape,poses){
  const {position,color}=shape.attributes,vertices=[],ink=[],triangles=[];
  const point=new T.Vector3();
  for(const pose of poses){
    const offset=vertices.length/3;
    for(let j=0;j<position.count;j++){
      point.fromBufferAttribute(position,j).applyMatrix4(pose);
      vertices.push(point.x,point.y,point.z);
    }
    if(color)ink.push(...color.array);
    for(const i of shape.index.array)triangles.push(offset+i);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  if(color)geometry.setAttribute('color',new T.Float32BufferAttribute(ink,3));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export function mountStartingPosts(T,stage,own,course){
  const seats=course.lineup?.seats;
  if(seats?.length!==100)return;
  const paint=courtyardFinish(arcadeColors.orange),poses=placements(T,seats,course.space.radius);
  const frame=profile(T,paint),pane=new T.BoxGeometry(17,76,21).translate(0,54,0);
  const finish=own(new T.MeshBasicMaterial({vertexColors:true}));
  const glass=distanceGlass(own(new T.MeshBasicMaterial({color:paint.accent})),.52,own);
  for(let first=0;first<poses.length;first+=10){
    const row=poses.slice(first,first+10);
    const solid=new T.Mesh(own(batch(T,frame,row)),finish);
    const cover=new T.Mesh(own(batch(T,pane,row)),glass[0]);
    solid.name='Starting posts';
    cover.name='Starting post glass';
    cover.glassLod=glass;
    solid.userData.startingPosts=cover.userData.startingPosts=seats.slice(first,first+10).map(s=>s.number);
    solid.userData.staticGround=cover.userData.staticGround=true;
    stage.add(solid,cover);
  }
  frame.dispose();
  pane.dispose();
}
