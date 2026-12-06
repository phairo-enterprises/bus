import {eyeHeading} from './avatar-eye.js';
import {bonusRoute} from './bonus-route.js';
import {bonusCourses} from './bonus-courses.js';
import {plateFloorAt} from './tectonic-plates.js';
import {bonusMeshOwner,bonusCarryOwner,bonusEntranceOwner,bonusSpiralScenery} from './bonus-inventory.js';

const gold=0xffcf61, cream=0xffedbc, plum=0x393459, red=0xe65260, mint=0x73f1db;
const tau=2*Math.PI;

// Batch each prop as one vertex-coloured mesh. Canvas and WebGL consume the
// same faces, including the shading that distinguishes the sides at a distance.
function sculpt(T,own,ownerOf){
  const forms={
    box:own(new T.BoxGeometry(1,1,1)), ball:own(new T.SphereGeometry(.5,9,6)),
    tube:own(new T.CylinderGeometry(.5,.5,1,10)), cone:own(new T.ConeGeometry(.5,1,6)),
    bell:own(new T.CylinderGeometry(.30,.5,1,9)), ring:own(new T.TorusGeometry(.46,.045,4,18))
  };
  const material=own(new T.MeshBasicMaterial({vertexColors:true}));
  const pose=new T.Object3D(),point=new T.Vector3(),tint=new T.Color(),normal=new T.Vector3();
  return function model(parent,name,at,draw){
    const positions=[],colors=[],indices=[];
    function form(type,x,y,z,w,h,d,color,rx=0,ry=0,rz=0){
      const geometry=forms[type],pos=geometry.attributes.position,base=positions.length/3;
      pose.position.set(x,y,z);pose.scale.set(w,h,d);pose.rotation.set(rx,ry,rz);pose.updateMatrix();
      tint.setHex(color);
      for(let i=0;i<pos.count;i++){
        point.fromBufferAttribute(pos,i).applyMatrix4(pose.matrix);
        positions.push(point.x,point.y,point.z);
        normal.fromBufferAttribute(geometry.attributes.normal,i).applyQuaternion(pose.quaternion);
        const shade=.78+.16*normal.y+.06*normal.z-.035*normal.x;
        colors.push(tint.r*shade,tint.g*shade,tint.b*shade);
      }
      for(const i of geometry.index.array)indices.push(base+i);
    }
    draw(form);
    const geo=own(new T.BufferGeometry());
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh=new T.Mesh(geo,material);
    Object.assign(mesh.userData,ownerOf(name));
    mesh.name=name;mesh.position.set(at.x,-at.y,at.z);parent.add(mesh);
    return mesh;
  };
}

function surface(T,parent,own,plate,terrainMaterial,owner){
  const {minX,maxX,minZ,maxZ,thickness}=plate;
  const corners=plate.corners??[[minX,minZ],[minX,maxZ],[maxX,maxZ],[maxX,minZ]];
  const vertices=corners.map(([x,z])=>[x-minX,plate.floor-plateFloorAt(plate,x,z),z-minZ]);
  // The authored spiral quadrilaterals and rectangular stage slabs can wind
  // in opposite directions. All walkable tops face up in renderer coordinates.
  const [a,b,c]=vertices;
  if((b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2])<0)vertices.reverse();
  const foot=vertices.map(([x,y,z])=>[x,y-thickness,z]);
  const positions=[],colors=[],indices=[],tint=new T.Color(plate.color);
  function face(quad,shade){
    const start=positions.length/3;
    for(const p of quad){positions.push(...p);colors.push(tint.r*shade,tint.g*shade,tint.b*shade);}
    indices.push(start,start+1,start+2,start,start+2,start+3);
  }
  face(vertices,1);face([...foot].reverse(),.42);
  for(let i=0;i<4;i++){
    const j=(i+1)%4;
    face([vertices[i],foot[i],foot[j],vertices[j]],i%2?.58:.73);
  }
  const geo=own(new T.BufferGeometry());
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh=new T.Mesh(geo,terrainMaterial);
  mesh.name=plate.id;mesh.position.set(minX,-plate.floor,minZ);
  Object.assign(mesh.userData,owner,{plateId:plate.id,staticGround:true,surveySurface:true});
  parent.add(mesh);
}

function moving(mesh){mesh.userData.bonusMotion=true;return mesh;}
function locate(mesh,p){mesh.position.set(p.x,-p.y,p.z);}

// The ring sits vertically across the line of travel (+X). Its lit clock
// hand appears after the episode's two beats have released the finish tape.
function timeGate(model,parent,point){
  model(parent,'time-gate-case',point,f=>{
    f('ring',0,35,0,70,70,70,plum,0,Math.PI/2);
    f('box',0,2,0,16,4,37,0x57799b);
    for(let i=0;i<12;i++){
      const angle=i*tau/12,r=31;
      f('box',0,35+Math.cos(angle)*r,Math.sin(angle)*r,5,i%3===0?7:4,3,i%3===0?gold:0x708ba6,angle);
    }
  });
  const hand=moving(model(parent,'time-gate-hand',{...point,y:point.y-35},f=>{
    f('ring',0,0,0,55,55,55,mint,0,Math.PI/2);
    f('box',0,18,0,3,13,3,cream);
    f('ball',0,25,0,6,6,6,gold);
  }));
  return (open,time)=>{hand.visible=open;hand.rotation.x=-time*.72;};
}

export function buildBonusEntrance(T,parent,own,entrance){
  const gate=timeGate(sculpt(T,own,()=>bonusEntranceOwner),parent,entrance);
  gate(true,0);
}

function painting(model,parent,p){
  const frame=moving(model(parent,'loose-gilt-frame',p.frame,f=>{
    for(const z of [-28,28]){
      f('box',0,26,z,8,48,5,gold);f('ball',0,51,z,10,10,10,cream);
      f('box',0,3,z,14,6,10,plum);
    }
    for(const y of [5,50])f('box',0,y,0,8,5,61,gold);
  }));
  const picture=moving(model(parent,'painted-summit',p.frame,f=>{
    f('box',0,27,0,3,40,50,0x688ccb);
    for(const x of [-2,2]){
      f('ball',x,37,-14,2,9,9,cream);
      f('cone',x,23,4,4,29,40,0x6b7b61);
      f('cone',x,31,4,4,12,17,cream);
    }
  }));
  model(parent,'gallery-floor-mark',p.mark,f=>{
    for(const z of [-26,26])f('box',0,.7,z,20,1.4,3,mint);
    for(const x of [-9,9])f('box',x,.7,0,2,1.4,52,mint);
  });
  const summit=moving(model(parent,'summit-stamp',p.hinge,f=>{
    for(const z of [-24,24])f('tube',0,16,z,4,32,4,plum);
    f('box',0,27,0,2,8,48,red);
    for(let i=-2;i<=2;i++)f('box',-1.4,27,i*8,1,4,5,cream);
    f('tube',0,1.8,0,6,48,6,gold,Math.PI/2);
  }));
  return run=>{
    const pose=run.frame??(run.stage?p.mark:p.frame);
    locate(frame,pose);locate(picture,pose);picture.visible=run.stage===0;
    summit.rotation.z=run.stage===2?-.42:0;
  };
}

function dragon(model,parent,p,solids){
  const pedestal=solids.find(s=>s.role==='plinth');
  const statue={x:pedestal.x,y:pedestal.top,z:pedestal.z};
  model(parent,'stone-dragon',statue,f=>{
    f('tube',0,4,0,44,8,38,0x717d84);
    f('ball',0,18,0,27,30,21,0x8fb6a7);
    f('ball',7,36,0,22,22,17,0xa9c8b8);
    f('ball',16,33,0,18,10,14,0xbfd2b3);
    for(const side of [-1,1]){
      f('cone',5,48,side*5,5,13,6,cream,0,0,.23);
      f('ball',12,38,side*7,3,4,2,plum);
      f('cone',-8,28,side*10,21,26,6,0x78958d,side*.52,0,.6);
      f('ball',3,8,side*8,13,9,8,0x90a79e);
    }
    f('cone',-16,15,0,11,27,11,0x819d94,0,0,1.23);
  });
  const sash=moving(model(parent,'first-place-ribbon',statue,f=>{
    f('ring',0,24,0,28,28,28,red,Math.PI/2.6,0,-.25);
    f('ball',7,24,8,8,8,3,gold);f('box',7,19,8,5,7,2,red,0,0,-.2);
  }));
  model(parent,'stamp-plinth',p.plinth,f=>{
    f('tube',0,.9,0,24,1.8,24,mint);
    f('box',0,2.1,0,3,1.2,14,gold);
  });
  model(parent,'bell-arch',p.bell,f=>{
    for(const z of [-31,31]){
      f('box',0,24,z,9,48,8,0x767391);f('box',0,5,z,17,10,16,0x9f8daf);
    }
    f('box',0,50,0,11,7,70,0x9988aa);
  });
  const bell=moving(model(parent,'bell',{...p.bell,y:p.bell.y-47},f=>{
    f('bell',0,-7,0,19,15,19,gold);f('ball',0,-15,0,6,5,6,cream);
  }));
  return (run,time)=>{sash.visible=run.stage===0;bell.rotation.z=run.stage===2?.25*Math.sin(time*4):0;};
}

function dressTerrain(model,parent,plate){
  const {role,minX,minZ,maxX,maxZ,floor}=plate;
  const w=maxX-minX,d=maxZ-minZ;
  const at={x:minX,y:floor,z:minZ};
  if(role==='gallery-landing' || role==='gallery-upper'){
    model(parent,role+'-inlay',at,f=>{
      for(let i=0;i<7;i++){
        for(const j of [0,1]){
          f('box',14+i*23,.25,j===0?10:d-10,9,.5,9,(i+j)%2?cream:plum,0,Math.PI/4);
        }
      }
    });
  }else if(role==='ribbon'){
    // The gold braid runs up the same grade used by the movement component.
    model(parent,'unfurled-ribbon',at,f=>{
      const rise=-(plate.gradeX??0),angle=Math.atan2(rise,w);
      for(const z of [3,d-3])f('box',w/2,rise/2+.5,z,Math.hypot(w,rise),1,2,cream,0,0,angle);
      for(let x=15;x<w-5;x+=27)f('box',x,rise*x/w+.6,d/2,3,.8,15,red,0,0,angle);
    });

  }
}

const chapterScenes={
  painting:{build:painting,cameras:['frame','hinge']},
  dragon:{build:dragon,cameras:['plinth','bell']}
};

export function buildBonusScene(T,parent,own,map){
  const {chapterId,board,points}=map.bonus;
  const ownerOf=name=>bonusMeshOwner(map,name);
  const model=sculpt(T,own,ownerOf),terrain=own(new T.MeshBasicMaterial({vertexColors:true}));
  for(const plate of map.space.plates){
    surface(T,parent,own,plate,terrain,ownerOf(plate.id));
    dressTerrain(model,parent,plate);
  }
  for(const solid of map.space.solids??[]){
    const {x,z,base,top,halfWidth,halfDepth,color,role}=solid,h=base-top;
    model(parent,solid.id,{x,y:base,z},f=>{
      if(bonusCourses[chapterId]?.drawSolid?.(solid,f))return;
      f('box',0,h/2,0,2*halfWidth,h,2*halfDepth,color);
      if(role==='gallery-wall'){
        for(let x=-halfWidth+17;x<halfWidth-7;x+=32){
          f('box',x,h*.53,halfDepth+1,18,h*.65,2,0x7a666e);
          f('cone',x,h*.49,halfDepth+3,14,h*.31,2,0xb8c69a);
          f('box',x,h*.2,halfDepth+2,22,3,4,cream);
        }
        f('box',0,h+1,0,2*halfWidth+2,2,2*halfDepth+3,cream);
      }else if(role==='turret'){
        f('cone',0,h+11,0,2*halfWidth+9,23,2*halfDepth+9,red);
        f('box',0,h+29,0,1,16,1,cream);
        f('box',4,h+33,0,8,4,1,gold);
      }else if(role==='courtyard-wall'){
        const alongX=halfWidth>halfDepth,span=alongX?halfWidth:halfDepth;
        for(let n=-span+7;n<span;n+=19)
          f('box',alongX?n:0,h+3,alongX?0:n,alongX?10:2*halfWidth,6,alongX?2*halfDepth:10,0xc7cdba);
      }
    });
  }
  // Render a short section of the actual spiral in the void below the chapter.
  for(const plate of bonusSpiralScenery(board))
    surface(T,parent,own,plate,terrain,ownerOf(plate.id));
  const build=chapterScenes[chapterId]?.build??bonusCourses[chapterId]?.buildScene;
  const updateBeat=build?.(model,parent,points,map.space.solids,map);
  const gate=timeGate(model,parent,points.portal);
  const marker=moving(model(parent,'current-objective',points.spawn,f=>{
    f('cone',0,0,0,13,13,13,gold,Math.PI);
    f('ring',0,6,0,12,12,12,cream,Math.PI/2);
  }));
  return (state,time)=>{
    const run=state.bonus;
    if(!run)return;
    updateBeat?.(run,time);
    gate(run.stage>=2,time);
    marker.visible=Boolean(run.marker);
    if(run.marker){locate(marker,run.marker);marker.position.y+=64+Math.sin(time*2)*2;}
  };
}

// The existing Director camera follows named stations. Its side-view course
// defaults assume Z=0, while these chapters occupy actual spiral coordinates.
export function bonusCameraStations(map){
  const {chapterId,points}=map.bonus;
  const anchors=chapterScenes[chapterId]?.cameras??bonusCourses[chapterId]?.cameras??[];
  const chapter=bonusRoute.chapters.find(entry=>entry.id===chapterId);
  return [{id:'start',name:'Start',...points.spawn},
    ...anchors.map((id,i)=>({id,name:chapter?.beats[i]?.title??id,...points[id]})),
    {id:'portal',name:'Time portal',...points.portal}];
}

// An original miniature rider inside the existing translucent player shell.
// The production eye, its controls, and first-person clipping stay on the body.
export function createBonusTraveler(T,attach){
  let group,stamp,spool;
  const resources=new Set();
  function update(state,view,zoom){
    if(!state.bonus || view==='first' || (zoom>=5 && ['follow','close','wide'].includes(view))){
      if(group)group.visible=false;
      return null;
    }
    if(!group){
      group=new T.Group();
      const model=sculpt(T,r=>{resources.add(r);return r;},bonusCarryOwner);
      const center={x:0,y:-16,z:0},fur=0x9e592e,face=0xffca85,orange=0xf58535;
      model(group,'monkey-rider',center,f=>{
        f('ball',0,-3,0,10,11,8,orange);f('ball',0,4,1,13,12,11,fur);
        f('ball',0,3,5.1,10,7,4,face);
        for(const side of [-1,1]){
          f('ball',side*6.8,5,1,6,6,3,fur);f('ball',side*6.8,5.1,2.4,3.7,3.7,1.3,face);
          f('ball',side*2.3,5.6,6.4,1.5,2,1.2,plum);
          f('ball',side*4.8,-4,2,4,4,4,face);f('ball',side*3.4,-8,2,5,3,5,fur);
        }
        f('ring',0,-2,-5.2,7,7,7,fur,0,Math.PI/2);
        f('cone',-1,10,0,5,5,5,fur,0,0,.3);
      });
      stamp=model(group,'first-stamp',{x:0,y:-13,z:10},f=>{
        f('box',0,0,0,8,8,2,gold);f('box',0,0,1.25,1.4,5,1,plum);
      });
      spool=model(group,'ribbon-spool',{x:0,y:-13,z:-10},f=>{
        f('tube',0,0,0,7,11,7,red,0,0,Math.PI/2);
        for(const x of [-5,5])f('tube',x,0,0,10,2,10,gold,0,0,Math.PI/2);
      });
      attach(group);
    }
    locate(group,state.actor);group.rotation.y=eyeHeading(state.actor);
    stamp.visible=state.bonus.carry==='first-stamp';
    spool.visible=state.bonus.carry==='ribbon-spool';
    group.visible=true;return group;
  }
  function dispose(){
    group?.parent?.remove(group);
    for(const value of resources)value.dispose();
    resources.clear();group=stamp=spool=null;
  }
  return {update,dispose};
}
