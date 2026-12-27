import {locusText} from './locus-canvas.js';
import {TUTORIAL_GATE,TUTORIAL_BENCH_HEIGHT} from './tutorial-rooms.js';

const lanes=[['Previous','#9aafff'],['Current','#7ce3bf'],['Proposed','#ffbd77']];
const laneCenter=(room,index)=>room.x+(index-1)*44;

// Anchor readable captions to each bench after the world raster pass. The
// existing camera projection is shared by the WebGL and Canvas renderers.
export function createTutorialCaptions(root){
  const layer=root.ownerDocument.createElement('div');
  layer.style.cssText='position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:2;';
  layer.setAttribute('aria-hidden','true');
  const nodes=lanes.map(([name,color])=>{
    const node=root.ownerDocument.createElement('span');
    node.textContent=name;node.dataset.tutorialLane=name;
    node.style.cssText='position:absolute;transform:translate(-50%,-50%);background:#111d29;color:#f3f6fa;'+
      'border-bottom:2px solid '+color+';padding:2px 6px;white-space:nowrap;font:600 12px/1.15 var(--immersion-reading, "Locus Text", monospace);';
    layer.append(node);return node;
  });
  layer.hidden=true;root.append(layer);
  return function draw(room,project){
    const hidden=!room?.station;
    if(layer.hidden!==hidden)layer.hidden=hidden;
    if(hidden)return;
    nodes.forEach((node,i)=>{
      // Speech projection places labels 48 units above the supplied feet.
      const point=project({x:laneCenter(room,i),y:room.y-TUTORIAL_BENCH_HEIGHT-1,z:room.z-62});
      const outside=!point;
      if(node.hidden!==outside)node.hidden=outside;
      if(point){node.style.left=point.x*100+'%';node.style.top=point.y*100+'%';}
    });
  };
}

function sign(T,own,stage,doc,text,x,y,z,width,height,color,roomTitle=false){
  const surface=doc.createElement('canvas');surface.width=384;surface.height=80;
  const paint=surface.getContext('2d',{willReadFrequently:true});
  const texture=own(new T.CanvasTexture(surface));
  texture.magFilter=T.NearestFilter;
  const material=own(new T.SpriteMaterial({map:texture,transparent:true,depthWrite:false}));
  const object=new T.Sprite(material);
  object.position.set(x,y,z);object.scale.set(width,height,1);
  object.userData.hitUv=[0,1,0,1];
  if(roomTitle)object.userData.tutorialRoomTitle=true;
  function write(value){
    paint.clearRect(0,0,384,80);
    paint.fillStyle='#101c2a';paint.fillRect(0,0,384,80);
    paint.fillStyle=color;paint.fillRect(0,0,5,80);paint.fillRect(0,76,384,4);
    paint.textAlign='center';paint.textBaseline='middle';paint.fillStyle='#fafaf7';
    const maxInk=362,words=value.split(' ');let first='',second='';
    if(value.length<=25)first=value;
    else {
      const midpoint=value.length/2;
      for(const word of words){
        if(first.length<midpoint)first+=(first?' ':'')+word;
        else second+=(second?' ':'')+word;
      }
      // A Locus advance is six cells. Try the preceding word break before
      // a long first line forces both rows below two source pixels per cell.
      if(roomTitle && second && first.length*6*2>maxInk){
        const split=first.lastIndexOf(' ');
        if(split>second.length){first=value.slice(0,split);second=value.slice(split+1);}
      }
    }
    let size=second?33:(value.length<=12?57:40);paint.font='600 '+size+'px monospace';
    while(size>13 && Math.max(locusText.width(paint,first),locusText.width(paint,second))>maxInk)
      paint.font='600 '+(--size)+'px monospace';
    locusText.fill(paint,first,194,second?25:40);
    if(second)locusText.fill(paint,second,194,56);
    texture.needsUpdate=true;
  }
  write(text);stage.add(object);
  return {object,write};
}

function modelBuilder(T,own,stage){
  const cube=own(new T.BoxGeometry(1,1,1)),material=own(new T.MeshBasicMaterial({vertexColors:true}));
  const pos=cube.getAttribute('position'),normal=cube.getAttribute('normal'),index=cube.index.array,ink=new T.Color();
  return function model(x,y,z,parts){
    const points=[],colors=[];
    for(const [cx,cy,cz,w,h,d,color,grade=0] of parts){
      ink.set(color);
      for(const i of index){
        const dz=pos.getZ(i);
        points.push(cx+pos.getX(i)*w,cy+pos.getY(i)*h-dz*grade,cz+dz*d);
        const lighting=.75+.19*normal.getY(i)+.06*normal.getX(i);
        colors.push(ink.r*lighting,ink.g*lighting,ink.b*lighting);
      }
    }
    const geometry=own(new T.BufferGeometry());
    geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));geometry.computeBoundingSphere();
    const mesh=new T.Mesh(geometry,material);
    mesh.position.set(x,y,z);stage.add(mesh);return mesh;
  };
}

export function buildTutorialGate(T,stage,own,doc){
  const g=TUTORIAL_GATE,color='#77dfca',model=modelBuilder(T,own,stage);
  const arch=model(g.x,-g.y,g.z,[[-26,18,0,3,36,5,color],[26,18,0,3,36,5,color],
    [0,36,0,55,4,5,'#315661'],[0,.35,0,55,.7,19,'#356463']]);
  arch.userData.landmarkId=g.id;
  sign(T,own,stage,doc,g.name,g.x,-g.y+46,g.z,64,13,color).object.userData.landmarkId=g.id;
}

// One batched low-polygon shell and one sign per room. Actors and active
// relationship lines stay outside static snapshots in both renderers.
export function buildTutorialScene(T,stage,own,map,doc){
  const area=map.tutorial,model=modelBuilder(T,own,stage);
  const byId=new Map(area.rooms.map(room=>[room.id,room]));
  const links=new Map(),linked=new Map();
  for(const p of map.space.plates){
    const ramp=p.gradeZ||0;
    const x=(p.maxX+p.minX)/2,z=(p.maxZ+p.minZ)/2,w=p.maxX-p.minX,d=p.maxZ-p.minZ;
    if(p.displayBench){
      const mesh=model(x,-p.floor,z,[[0,-4,0,w,8,d,'#516674'],[0,.4,0,2,.8,d,'#b9c9d4'],
        [0,-TUTORIAL_BENCH_HEIGHT/2,d/2-4,3,TUTORIAL_BENCH_HEIGHT,4,'#3a5260'],
        [0,-TUTORIAL_BENCH_HEIGHT/2,4-d/2,3,TUTORIAL_BENCH_HEIGHT,4,'#3a5260']]);
      mesh.userData.staticGround=true;mesh.userData.plateId=p.id;continue;
    }
    const gallery=p.id.startsWith('tutorial-gallery')||p.id.startsWith('tutorial-crossing');
    const parts=[[0,-4,0,w,8,d,gallery?'#47666c':'#354854',ramp]];
    if(gallery)for(const side of [-1,1])parts.push([side*(w/2-3),.8,0,3,1.5,d,p.color,ramp]);
    const deck=model(x,-p.floor-ramp/2,z,parts);deck.userData.staticGround=true;deck.userData.plateId=p.id;
  }
  const entry=area.rows[0];
  sign(T,own,stage,doc,'Return to courtyard',38,-entry.y+32,entry.z,66,14,'#d7baa1');
  for(const row of area.rows){
    sign(T,own,stage,doc,row.title,38,-row.y+69,row.z-56,102,21,row.color);
  }
  for(const r of area.rooms){
    const parts=[[0,.7,0,191,1.4,2,r.color],[0,.7,0,2,1.4,142,'#8a9aa5']];
    for(const side of [-1,1]){
      for(const edge of [-1,1]){
        parts.push([side*65,10.5,edge*74,46,21,4,'#425769'],
          [side*65,21,edge*74,46,2,5,r.color],[side*86,26,edge*74,4,52,5,'#607886'],
          [side*96,17,edge*54,4,34,34,'#3e5360'],[side*96,34,edge*54,5,2,34,r.color]);
      }
    }
    parts.push([0,52,-74,176,3,5,r.color]);
    if(r.station){
      for(const side of [-1,1])parts.push([side*86,91,-74,3,78,3,'#536a78']);
      parts.push([0,130,-74,175,3,4,r.color]);
    }
    model(r.x,-r.y,r.z,parts).userData.plateId='tutorial-'+r.category;
    sign(T,own,stage,doc,r.title,r.x,-r.y+(r.station?147:73),r.z-69,108,22,r.color,true).object.userData.landmarkId='lesson/'+r.id;
    for(const id of r.related){
      const other=byId.get(id);
      if(!other||other===r)continue;
      const key=[r.id,id].sort().join('/');
      if(links.has(key))continue;
      const a=[r.x+86,-r.y+(r.station?158:84),r.z-74],b=[other.x+86,-other.y+(other.station?158:84),other.z-74];
      const top=Math.max(a[1],b[1])+28+(links.size%3)*12;
      const verts=[...a,a[0],top,a[2],a[0],top,a[2],b[0],top,b[2],b[0],top,b[2],...b];
      const geometry=own(new T.BufferGeometry());
      geometry.setAttribute('position',new T.Float32BufferAttribute(verts,3));
      const ink=own(new T.LineBasicMaterial({color:r.color,transparent:true,depthWrite:false}));ink.visible=false;
      const line=new T.LineSegments(geometry,ink);
      line.userData.translatedActivity=true;line.renderOrder=-1;stage.add(line);links.set(key,line);
      for(const endpoint of [r.id,id]){
        if(!linked.has(endpoint))linked.set(endpoint,[]);
        linked.get(endpoint).push(ink);
      }
    }
  }
  for(const j of area.junctions){
    const name=byId.get(j.from).category+' × '+byId.get(j.to).category;
    sign(T,own,stage,doc,name,j.x,-j.y+39,j.z,88,18,'#ffd498');
  }
  const sphere=own(new T.SphereGeometry(1,12,8));
  function actor(color,radius){
    const mesh=new T.Mesh(sphere,own(new T.MeshBasicMaterial({color})));
    mesh.scale.setScalar(radius);mesh.userData.translatedActivity=true;stage.add(mesh);
    mesh.visible=false;return mesh;
  }
  const guide=actor('#f5d59c',9);
  const label=sign(T,own,stage,doc,'B0001',0,0,0,30,8,'#f5d59c');
  label.object.userData.translatedActivity=true;label.object.visible=false;
  const dummies=lanes.map(([,color])=>actor(color,5));
  let current=null,teacher='';
  function move(object,x,y,z){
    object.position.set(x,y,z);object.updateWorldMatrix(true,false);
  }
  return function update(frame){
    const room=byId.get(frame?.room);
    if(room!==current){
      for(const ink of linked.get(current?.id)??[])ink.visible=false;
      for(const ink of linked.get(room?.id)??[])ink.visible=true;
      current=room;
    }
    if(teacher!==frame?.teacher && frame?.teacher){teacher=frame.teacher;label.write(teacher);}
    guide.visible=label.object.visible=Boolean(room);
    if(room){
      guide.userData.landmarkId=label.object.userData.landmarkId='lesson/'+room.id;
      move(guide,room.x-77,-room.y+10,room.z-17);move(label.object,room.x-77,-room.y+22,room.z-17);
    }
    dummies.forEach((body,index)=>{
      const pose=frame?.poses?.[index];
      body.visible=Boolean(room && pose);
      if(!body.visible)return;
      body.material.color.set(pose.color);
      // Keep the initial camera sightlines distinct. Every lane uses the same
      // physical scale; straight motion runs into depth and jumps lift.
      const center=laneCenter(room,index);
      const x=center+pose.z*10,y=-room.y+TUTORIAL_BENCH_HEIGHT+5-pose.y*35,z=room.z-24-pose.x*38;
      move(body,x,y,z);
    });
  };
}
