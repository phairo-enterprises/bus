import {arcadeColors,arcadeFinish,stageStone,tesseractLook} from './arcade-palette.js';

// Course tuples use positive-down map y. The rendered top joins the same
// authored endpoint heights as the continuous collision surface.
export function addCourseSlope(T,stage,own,[x,leftY,width,rightY],surface){
  const section=new T.Shape();
  section.moveTo(0,0);section.lineTo(width,leftY-rightY);
  section.lineTo(width,leftY-rightY-12);section.lineTo(0,-12);section.closePath();
  const mesh=new T.Mesh(own(new T.ExtrudeGeometry(section,{depth:48,bevelEnabled:false})),surface);
  mesh.position.set(x,-leftY,-24);mesh.userData.staticGround=true;stage.add(mesh);
  return mesh;
}

// Both renderers read the same finite terrace footprints as the input replay.
// One faceted mesh per ledge retains the individual near/mid/far transitions.
export function addDepthCourse(T,stage,own,course){
  if(!course)return;
  const hollow=course.style==='hollow';
  const surface=own(new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.94}));
  for(const p of course.plates){
    const w=p.maxX-p.minX,d=p.maxZ-p.minZ,thickness=14;
    const points=[],colors=[],indices=[],base=new T.Color(stageStone(p.color,course.style));
    const corner=(x,z,below=0)=>[x,-p.gradeX*x/w-below,z];
    const face=(vertices,color)=>{
      const start=points.length/3;
      for(const v of vertices){points.push(...v);colors.push(color.r,color.g,color.b);}
      for(let i=2;i<vertices.length;i++)indices.push(start,start+i-1,start+i);
    };
    const rim=[corner(0,0),corner(0,d),corner(w,d),corner(w,0)];
    const foot=rim.map(([x,y,z])=>[x,y-thickness,z]);
    face(rim,base);
    face([...foot].reverse(),base.clone().multiplyScalar(.48));
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      face([rim[i],foot[i],foot[j],rim[j]],base.clone().multiplyScalar(i%2?.68:.76));
    }
    // Painted roads, mineral seams and leaf prints follow the same terrace grade.
    if(course.style==='streets'){
      const stripe=base.clone().lerp(new T.Color(tesseractLook?arcadeFinish(arcadeColors.yellow).shine:0xf0e1b4),.8);
      const paint=(x,z,width,depth)=>face([corner(x,z,-.3),corner(x,z+depth,-.3),
        corner(x+width,z+depth,-.3),corner(x+width,z,-.3)],stripe);
      if(p.id.endsWith('-crossing')){
        for(let z=5;z+5<d;z+=12)paint(5,z,w-10,5);
      }else if(p.id.endsWith('-street') || p.id.endsWith('-grade')){
        for(let x=8;x+15<w;x+=33)paint(x,d/2,15,2);
      }else if(p.id==='cartown-station-platform'){
        paint(0,5,w,2);
      }
    }else if(course.style==='garden' && p.id.endsWith('-bed')){
      const soil=base.clone().multiplyScalar(.72), leaves=base.clone().lerp(new T.Color(tesseractLook?arcadeFinish(arcadeColors.green).accent:0x9cbc7c),.75);
      for(let x=6;x+7<w;x+=15){
        face([corner(x,6,-.25),corner(x,d-6,-.25),corner(x+7,d-6,-.25),corner(x+7,6,-.25)],soil);
        for(let z=11;z+5<d;z+=15)
          face([corner(x+1,z,-.4),corner(x+3,z+5,-.4),corner(x+6,z,-.4)],leaves);
      }
    }else if(course.style==='meadow'){
      const grass=base.clone().multiplyScalar(.83);
      const blossom=base.clone().lerp(new T.Color(tesseractLook?arcadeFinish(arcadeColors.purple).accent:0xf0d399),.7);
      for(let x=13;x+6<w;x+=28){
        const z=6+(x*7)%Math.max(1,d-16);
        face([corner(x,z,-.3),corner(x+3,z+7,-.3),corner(x+6,z+1,-.3)],grass);
        face([corner(x+2,z+2,-.4),corner(x+3,z+4,-.4),corner(x+5,z+2,-.4)],blossom);
      }
    }else if(hollow){
      const seam=base.clone().lerp(new T.Color(arcadeFinish(arcadeColors.red).edge),.38);
      face([corner(0,d+.2,4),corner(0,d+.2,6),corner(w,d+.2,8),corner(w,d+.2,6)],seam);
    }else if(course.style==='canopy'){
      const leaf=base.clone().lerp(new T.Color(arcadeFinish(arcadeColors.yellow).accent),.33);
      for(let x=16;x<w-8;x+=35){
        face([corner(x,7,-.35),corner(x+2,10,-.35),corner(x+9,5,-.35)],leaf);
        face([corner(x+1,10,-.35),corner(x-3,15,-.35),corner(x+3,12,-.35)],leaf);
      }
    }
    const g=own(new T.BufferGeometry());
    g.setAttribute('position',new T.Float32BufferAttribute(points,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();
    const mesh=new T.Mesh(g,surface);mesh.position.set(p.minX,-p.floor,p.minZ);
    mesh.userData.staticGround=true;mesh.userData.plateId=p.id;stage.add(mesh);
  }
}
