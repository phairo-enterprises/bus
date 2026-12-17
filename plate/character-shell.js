// MAX exterior only. The caller owns the root pose, finish, visibility range
// and compositing. All dimensions use the original 32-unit Gravy body.
const radius=16,pace=108/16; // Gravy's 108 script units in plate-movement.js
const finite=Number.isFinite;

// Plain triangle lists for both display paths. Construction runs once per rig.
function surface(T){
  const positions=[],colors=[];
  function triangle(a,b,c,ink){
    positions.push(...a,...b,...c);
    const r=(ink>>16&255)/255,g=(ink>>8&255)/255,bv=(ink&255)/255;
    for(let i=0;i<3;i++)colors.push(r,g,bv);
  }
  function finish(){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geometry.computeVertexNormals();
    return geometry;
  }
  return {triangle,finish};
}

// One half about +X. A short inward return gives the cut edge thickness
// without a disk across the interior. Both moving halves share this mesh.
function roundedHalf(T){
  const {triangle,finish}=surface(T);
  const count=24,edge=.25,lat=Math.acos(edge/radius);
  function ring(x,r){
    return Array.from({length:count},(_,i)=>{
      const a=i*2*Math.PI/count;
      return [x,r*Math.cos(a),r*Math.sin(a)];
    });
  }
  let row=ring(.625,14.75);
  function join(next,ink){
    for(let i=0;i<count;i++){
      const j=(i+1)%count;
      triangle(row[i],row[j],next[i],ink);
      triangle(row[j],next[j],next[i],ink);
    }
    row=next;
  }
  // The lips meet at rest. Vertex RGB multiplies the supplied cast tint.
  join(ring(0,15.375),0xb8b8b8);
  join(ring(edge,Math.sqrt(radius*radius-edge*edge)),0xe6e6e6);
  for(let i=7;i>0;i--){
    const a=lat*i/8;
    join(ring(radius*Math.cos(a),radius*Math.sin(a)),0xffffff);
  }
  const pole=[radius,0,0];
  for(let i=0;i<count;i++)triangle(row[i],row[(i+1)%count],pole,0xffffff);
  return finish();
}

// gravy-avatar.js tangyArtwork, outer teeth only. Preserve the asymmetric
// outlines, light facets and 36/64 studio projection on both sides.
function tooth(T,outline){
  const {triangle,finish}=surface(T);
  const [a,tip,b,ridge]=outline.map(([u,v])=>{
    const x=(u-32)*36/64,y=(32-v)*36/64;
    return [x,y,Math.sqrt(Math.max(0,radius*radius-x*x-y*y))];
  });
  ridge[2]+=1;
  const back=([x,y,z])=>[x,y,-z];
  const c=back(a),d=back(b),rear=back(ridge);
  const amber=0x925535,light=0xf4d89d;
  triangle(a,ridge,tip,light);
  triangle(tip,ridge,b,amber);
  triangle(b,ridge,a,amber);
  triangle(c,tip,rear,light);
  triangle(tip,d,rear,amber);
  triangle(d,c,rear,amber);
  triangle(a,tip,c,amber);
  triangle(tip,b,d,amber);
  triangle(b,a,c,amber);
  triangle(b,c,d,amber);
  // Fold down to the 36-unit portrait frame at rest. Only the original
  // tooth tips project beyond the radius, as in the registered artwork.
  const reach=Math.hypot(tip[0],tip[1]);
  return {geometry:finish(),x:tip[0],y:tip[1],tuck:(reach-18)/reach};
}

// Project the actual web vector into the unrolled local XY plane. The slit
// contains both local +Z and the anchor direction, even at a pitched eye.
function webAngle(actor,anchor){
  if(!actor || !anchor)return 0;
  const {x,y,z,lookX,lookZ,lookPitch,lookRoll}=actor;
  const dx=anchor.x-x,dy=y-radius-anchor.y,dz=anchor.z-z;
  const span=Math.hypot(lookX,lookZ);
  if(!finite(span)||!finite(dx)||!finite(dy)||!finite(dz)||
      !finite(lookPitch)||!finite(lookRoll))return 0;
  // Same heading fallback as avatar-eye.js for a zero look vector.
  const sx=span?lookX/span:(actor.facing<0?-1:1),cz=span?lookZ/span:0;
  const side=dx*cz-dz*sx,forward=dx*sx+dz*cz;
  const up=dy*Math.cos(lookPitch)-forward*Math.sin(lookPitch);
  return side||up?Math.atan2(-side,up)-lookRoll:0;
}

export function createCharacterShell(T,own){
  const group=new T.Group();
  group.visible=false;
  function paint(vertexColors){
    return own(new T.MeshBasicMaterial({vertexColors,toneMapped:false}));
  }
  const bodyInk=paint(false),lipInk=paint(true),finInk=paint(true);
  function part(geometry,material){
    const mesh=new T.Mesh(geometry,material);
    mesh.visible=false;
    group.add(mesh);
    return mesh;
  }
  const body=part(own(new T.SphereGeometry(radius,24,16).toNonIndexed()),bodyInk);
  const half=own(roundedHalf(T));
  const first=part(half,lipInk),second=part(half,lipInk);
  function fin(points){
    const shape=tooth(T,points);
    const mesh=part(own(shape.geometry),finInk);
    return {mesh,pose(extension,angle,tilt){
      const shift=(extension-1)*shape.tuck,cs=Math.cos(angle),sn=Math.sin(angle);
      const x=shift*(shape.x*cs-shape.y*sn),y=shift*(shape.x*sn+shape.y*cs);
      mesh.position.set(x,y*Math.cos(tilt),y*Math.sin(tilt));
      mesh.rotation.set(tilt,0,angle,'XYZ');
    }};
  }
  const left=fin([[8,19],[5,6],[20,12],[13,14]]);
  const right=fin([[44,12],[58,6],[54,21],[50,15]]);

  function poseFins(actor){
    let extension=0,bank=0,tilt=-Math.atan(.28);
    if(actor){
      const {vx,vy,vz,lookX,lookZ}=actor;
      const axis=Math.hypot(lookX,lookZ);
      if(finite(vx)&&finite(vy)&&finite(vz)&&finite(axis)&&axis>0){
        // Continuous movement response only. Held Glide and stored lift
        // stay inside tangyFlight. The caller already applies pitch and roll.
        const side=(vx*lookZ-vz*lookX)/axis;
        const speed=Math.hypot(pace,vy);
        extension=Math.min(1,Math.hypot(vx,vz)/speed);
        bank=-Math.atan2(side,speed)/2;
        tilt+=extension*Math.atan2(vy,pace)/2;
      }
    }
    left.pose(extension,bank+extension*Math.PI/12,tilt);
    right.pose(extension,bank-extension*Math.PI/12,tilt);
  }

  function separate(angle,gap){
    // Fix the two outer poles at radius 16. For u=x/radius, squared
    // radial extent after opening is 1-s*(1-s)*(1-u)^2 or smaller.
    const s=1-gap/radius,cross=Math.sqrt(s);
    const x=gap*Math.cos(angle),y=gap*Math.sin(angle);
    first.scale.set(s,cross,cross);
    second.scale.set(s,cross,cross);
    first.position.set(x,y,0);
    second.position.set(-x,-y,0);
    first.rotation.z=angle;
    second.rotation.z=angle+Math.PI;
  }

  function update(character,actor,state,tint,opacity){
    const tangy=character==='tangy',spicy=character==='spicy',dicey=character==='dicey';
    const whole=character==='gravy'||tangy,split=spicy||dicey;
    group.visible=(whole||split)&&tint!=null&&opacity>0;
    body.visible=group.visible&&whole;
    first.visible=second.visible=group.visible&&split;
    left.mesh.visible=right.mesh.visible=group.visible&&tangy;
    if(!group.visible)return false;
    const ink=whole?bodyInk:lipInk;
    ink.color.set(tint);
    ink.opacity=finInk.opacity=opacity;
    if(whole){
      const give=!tangy&&finite(actor?.vy)?Math.min(1,Math.abs(actor.vy)/pace)/64:0;
      body.scale.set(1-give,1,1-give);
      if(tangy)poseFins(actor);
    }else{
      // A local action must never animate a different actor's shell.
      const peer=actor?.character!=null && state?.actor!==actor;
      const mismatch=state?.castMember!=null && state.castMember!==character;
      const subject=peer||mismatch?null:state;
      if(spicy){
        const web=subject?.web;
        const open=web?.mode==='swing'||web?.mode==='zip';
        separate(open?webAngle(actor,web.anchor):0,open?radius/8:0);
      }else{
        // The last puff sets diving. Landing clears it in plate-movement.
        separate(Math.PI/2,subject?.diving===true?radius/4:0);
      }
    }
    return true;
  }
  return {group,update};
}
