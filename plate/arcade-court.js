// Each bank faces its aisle. Positions, collisions and cabinet arrivals share
// the same placement; the side-view course maps keep their own coordinates.
import {arcadeColors,courtyardFinish,enclosureOpacity,mixSwatches,tesseractLook,originalCourtyard} from './arcade-palette.js';
import {distanceGlass} from './plate-materials.js';
import {enamelGeometry,raisedMarkers} from './enamel-geometry.js';
export const court = Object.freeze({width:780, floor:430, minZ:-210, maxZ:256, radius:16});
export const sharedGameStart = Object.freeze({x:390,y:court.floor,z:116});
// The outermost fins and the north arch have footings just past the aisles.
export const courtPlate = Object.freeze({id:'backup-strats',minX:-24,maxX:806,
  minZ:-234,maxZ:court.maxZ,floor:court.floor,thickness:12});
const archZ=court.minZ-15;
// Keep the northern ridge entrance open between the two loaded footings.
export const archFootings=[302,478].flatMap(x=>[
  {x,z:archZ,halfWidth:33,halfDepth:9,top:court.floor-46},
  {x,z:archZ,halfWidth:5,halfDepth:8,top:court.floor-138}
]);
const banks = {
  north:{yaw:0, normalX:0, normalZ:1, color:arcadeColors.orange},
  west:{yaw:Math.PI/2, normalX:1, normalZ:0, color:arcadeColors.cyan},
  east:{yaw:-Math.PI/2, normalX:-1, normalZ:0, color:arcadeColors.blue}
};
const stationLamps={'subgame-2':arcadeColors.yellow,'subgame-4':arcadeColors.green,
  'subgame-6':arcadeColors.purple,'subgame-7':arcadeColors.red};
const positions = {
  'subgame-0':['north',390,-120], 'subgame-2':['north',534,-120], 'subgame-3':['west',76,-184],
  // Walk through the motor hall for the remaining six stations. Leave the
  // north-south quarry crossing open between the two groups of cabinets.
  'subgame-1':['north',-580,-14], 'subgame-4':['north',-750,-14], 'subgame-5':['north',-1080,-14],
  'subgame-6':['north',-1250,-14], 'subgame-7':['north',-1420,-14], 'subgame-8':['north',-1590,-14],
  'hollow-soul':['north',144,-120], 'backup-strats-card':['west',76,212], 'backup-strats-pocket':['east',704,212]
};
export function placeDevice(device) {
  const [bank,x,z]=positions[device.id];
  return Object.freeze({...device, x, y:court.floor, z, bank, ...banks[bank],color:stationLamps[device.id]??banks[bank].color});
}
export function deviceSolid(device) {
  const small=device.kind==='handheld';
  const width=small?28:27, depth=small?12:23;
  return {x:device.x,z:device.z,halfWidth:device.normalX?depth:width,
    halfDepth:device.normalX?width:depth,top:device.y-(small?71:100)};
}

// Join the arch to the first fin in each bank. Both wings share the
// same two draws. The existing aisles and northern exits stay open.
function northGallery(T,stage,own) {
  const shell={points:[],colors:[],indices:[]},glass={points:[],colors:[],indices:[]};
  const color=new T.Color();
  function face(mesh,vertices,paint){
    const start=mesh.points.length/3;
    color.setHex(paint);
    for(const v of vertices){mesh.points.push(...v);mesh.colors.push(color.r,color.g,color.b);}
    for(let i=2;i<vertices.length;i++)mesh.indices.push(start,start+i-1,start+i);
  }
  // Each section gives the ridge and sill height above the deck. The
  // roof widens toward the cabinets and tapers at both existing supports.
  for(const side of [-1,1]){
    const outer=side<0?-14:court.width+16,post=side<0?302:478;
    const sections=[
      [post,archZ,140,92,8],[post+side*47,-224,167,115,19],
      [outer-side*81,-213,167,115,25],[outer-side*34,-191,140,95,16],
      [outer,-160,side<0?114:104,84,6]
    ];
    if(side<0)sections.reverse();
    const {cyan,orange}=arcadeColors;
    function beam(profile,path=sections){
      let prior;
      for(const section of path){
        const row=profile(...section);
        const vertices=row.map(([x,y,z])=>[x,y,z]);
        if(!prior)face(shell,vertices,0x1264df);
        else for(let i=0;i<row.length;i++){
          const j=(i+1)%row.length;
          face(shell,[prior[i],vertices[i],vertices[j],prior[j]],row[i][3]);
        }
        prior=vertices;
      }
      face(shell,prior.reverse(),0x1264df);
    }
    beam((x,z,high,low,d)=>[
      [x,high-19,z-d,0x173cce],[x,high-19,z+d-5,cyan],
      [x,high-15,z+d,0x1254df],[x,high-6,z+d,0x18bfff],
      [x,high,z+d-6,0x0878ef],[x,high,z-d,0x1254df]
    ]);
    beam((x,z,high,low)=>[
      [x,low-4,z-3,0x173cce],[x,low-4,z+4,orange],
      [x,low,z+4,0xffbd16],[x,low,z-3,0x1853de]
    ]);
    // The two haunches cradle the raised ring on the original lintel.
    const brace=[[post,archZ,136],[post-side*22,archZ,139],[390+side*43,archZ,157]];
    if(side>0)brace.reverse();
    beam((x,z,y)=>[
      [x,y-6,z-5,0x173cce],[x,y-6,z+5,0x1184ff],
      [x,y+2,z+5,cyan],[x,y+5,z+2,0x14aeff],[x,y+5,z-5,0x1244cd]
    ],brace);
    const pane=([x,z,high,low])=>[[x,low,z],[x,high-19,z]];
    for(let i=1;i<sections.length;i++){
      const [a,b]=pane(sections[i-1]),[c,d]=pane(sections[i]);
      face(glass,[a,c,d,b],i===2?0x124cd9:0x109aff);
    }
  }
  for(const mesh of [shell,glass]){
    const shape=own(new T.BufferGeometry());
    shape.setAttribute('position',new T.Float32BufferAttribute(mesh.points,3));
    shape.setAttribute('color',new T.Float32BufferAttribute(mesh.colors,3));
    shape.setIndex(mesh.indices);shape.computeVertexNormals();
    const material=own(new T.MeshBasicMaterial({vertexColors:true,...(mesh===glass?
      {transparent:true,opacity:.77,depthWrite:false,side:T.DoubleSide}:{})}));
    const wing=new T.Mesh(shape,material);
    wing.name=mesh===glass?'North gallery glass':'North gallery canopy';
    wing.position.y=-court.floor;
    stage.add(wing);
  }
}

export function buildCourt(T,stage,own,unitBox,options) {
  const baseY=-court.floor;
  const finishes=new Map();
  function finish(color,lit=true,vertexColors=false) {
    const key=color+':'+lit+':'+vertexColors;
    if (!finishes.has(key)) finishes.set(key, own(lit ?
      new T.MeshStandardMaterial({color,roughness:.88,metalness:.12,flatShading:true}) :
      new T.MeshBasicMaterial({color,vertexColors})));
    return finishes.get(key);
  }
  function part(shape,color,x,y,z,sx=1,sy=1,sz=1,lit=true,vertexColors=false) {
    const object=new T.Mesh(shape,finish(color,lit,vertexColors));
    object.position.set(x,baseY+y,z);
    object.scale.set(sx,sy,sz);
    stage.add(object);
    return object;
  }
  const rails=new Map();
  // Keep every court/N item in the workshop in its original order. The
  // live court only needs the divider ticks, plus the existing gallery bays.
  const assembled=tesseractLook && !options?.workshopCatalog;
  const gallery='west-cabinet-gallery',groups=new Map();
  const ground=!tesseractLook && own(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2));
  function strip(color,x,z,w,d,plateId=courtPlate.id,turn=0) {
    if(assembled){
      if(!groups.has(plateId))groups.set(plateId,{x,z,marks:raisedMarkers(T)});
      const group=groups.get(plateId);
      group.marks.bar(color,x-group.x,z-group.z,turn?d:w,turn?w:d,1.5);
      return;
    }
    let surface;
    if(tesseractLook){
      const key=w+'/'+d;
      if(!rails.has(key)){
        const a=w/2,b=d/2;
        const shape=own(enamelGeometry(T,[
          [-.22,a-.28,b-.28,0,0,0x7285ae],
          [-.35,a,b,0,0]
        ],0xffffff,0x394062));
        const distant=own(new T.PlaneGeometry(w,d).rotateX(-Math.PI/2).translate(0,-.22,0));
        distant.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(12).fill(1),3));
        rails.set(key,{shape,distant});
      }
      const {shape,distant}=rails.get(key);
      surface=part(shape,color,x,.35,z,1,1,1,false,true);
      surface.reliefLod={geometry:distant,error:.6};
    }else surface=part(ground,color,x,.35,z,w,1,d,false);
    surface.userData.staticGround=true;surface.userData.plateId=plateId;
    if(turn){
      surface.rotation.y=turn*Math.PI/2;
      surface.userData.workshopTurn=turn;
    }
    return surface;
  }
  const cyan=courtyardFinish(arcadeColors.cyan),blue=courtyardFinish(arcadeColors.blue),warm=courtyardFinish(arcadeColors.orange);
  if(!assembled)for (const z of [-62,-57]) strip(warm.edge,390,z,566,1.5);
  for (const [x,color] of [[132,cyan.accent],[648,blue.accent]]) {
    if(!assembled)strip(color,x,70,3,318);
    for (let z=-48;z<=208;z+=32) strip(color,x+(x<390?6:-6),z,9,2);
  }
  for (const z of [-30,0,30,60,90,120,150,180,210]) {
    strip(cyan.edge,383,z,7,2); strip(cyan.edge,397,z,7,2);
  }
  // Keep workshop component ordinals stable as the painted bays move.
  for (const id of ['hollow-soul','subgame-1','subgame-0','subgame-2']) {
    const [,x,z]=positions[id],ground=x<0?gallery:courtPlate.id;
    if(assembled && ground===courtPlate.id)continue;
    strip(warm.accent,x,z+32,66,3,ground);
    for (const dx of [-32,32]) strip(warm.edge,x+dx,z+37,2,10,ground);
  }
  for(const [left,right] of [['subgame-3','subgame-6'],['subgame-4','subgame-7'],
    ['subgame-5','subgame-8'],['backup-strats-card','backup-strats-pocket']]){
    for(const [id,tint] of [[left,cyan.accent],[right,blue.accent]]){
      const [bank,x,z]=positions[id];
      if(bank==='north')strip(tint,x,z+34,3,51,gallery,1);
      else if(!assembled)strip(tint,x+(bank==='west'?34:-34),z,3,51);
    }
  }
  if(!assembled)for (const [x,z,angle] of [[304,29,-.74],[476,29,.74]]) {
    const stripe=strip(cyan.edge,x,z,1.8,212);
    stripe.rotation.y=angle;
  }
  // The floor owns the opaque depth. A translucent accent on top can be
  // seen edge-on without cutting the eye's view of the floor behind it.
  const glass=assembled && own(new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:enclosureOpacity,depthWrite:false}));
  for(const [plateId,{x,z,marks}] of groups){
    const mesh=new T.Mesh(own(marks.build()),glass);
    mesh.position.set(x,baseY,z);stage.add(mesh);
    mesh.userData.staticGround=true;mesh.userData.plateId=plateId;
  }
  const ring=own(new T.TorusGeometry(1,.055,8,48));
  const copper=courtyardFinish(arcadeColors.orange).accent, dark=courtyardFinish(arcadeColors.blue).dark;
  const north=archZ;
  // A flared socket carries each upright. The amber collar picks up the
  // ring and the cool edge follows the inner bezel through the aperture.
  // Keep the original four workshop parts, origins and collision envelopes.
  const metal=tesseractLook && own(new T.MeshStandardMaterial({vertexColors:true,roughness:.72,metalness:.10,flatShading:true}));
  const steel=originalCourtyard?0x078eff:mixSwatches(arcadeColors.cave,cyan.accent,.23);
  const foot=tesseractLook && own(enamelGeometry(T,[
    [23,15,8,4,2,cyan.edge],[20,18,9,4,3,steel],
    [5,29,9,7,3,blue.enamel],[0,31,9,7,3,dark],
    [-9,31,9,7,3,copper],[-12,31,9,7,3,steel],
    [-16,33,9,6,3,dark],[-23,33,9,6,3]
  ],steel,dark));
  const post=tesseractLook && own(enamelGeometry(T,[
    [69,5,8,2,2,copper],[61,5,8,2,2,cyan.edge],
    [58,5,8,2,2,steel],[53,4,6,2,2,blue.enamel],
    [-7,4,6,2,2,steel],[-11,5,8,2,2,cyan.edge],
    [-14,5,8,2,2,steel],[-69,5,8,2,2]
  ],copper,dark));
  for(const x of [302,478]){
    if(!tesseractLook)part(unitBox,dark,x,23,north,66,46,18);
    else part(foot,dark,x,23,north).material=metal;
  }
  for(const x of [302,478]){
    if(!tesseractLook)part(unitBox,blue.enamel,x,69,north,10,138,16);
    else part(post,blue.enamel,x,69,north).material=metal;
  }
  part(unitBox,copper,390,136,north,186,4,12);
  // Rest the ring on the lintel to clear the central cabinet marquee.
  const galleryArch=assembled && originalCourtyard;
  const crown=galleryArch?196:138;
  part(ring,copper,390,crown,north,58,58,58,false);
  const bezel=part(ring,cyan.edge,390,crown,north+2,48,48,48);
  if(tesseractLook){
    // The entrance tesseract projects W=±1 from a distance of two. Mount its
    // sixteen vertices inside the existing ring without adding a workshop slot.
    const points=[],segments=[];
    for(let i=0;i<16;i++){
      const r=(i&8)?.52:.52/3;
      points.push(new T.Vector3((i&1)?r:-r,(i&2)?r:-r,(i&4)?r:-r));
      for(const axis of [1,2,4,8])if(!(i&axis))segments.push(i,i|axis);
    }
    const frame=own(new T.BufferGeometry().setFromPoints(points));frame.setIndex(segments);
    const ink=own(new T.LineBasicMaterial({color:arcadeColors.wire,opacity:galleryArch?.92:.62,transparent:true,depthWrite:false}));
    const lattice=new T.LineSegments(frame,ink);
    lattice.rotation.set(.32,.55,.10);bezel.add(lattice);
  }
  // The fins retain a solid footing and center spine. One inset pane per
  // fin replaces its broad upper mass and shares the original silhouette.
  const finFrames=new Map(),finGlass=new Map();
  const framePaint=tesseractLook?own(new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.76,metalness:.12,flatShading:true})):null;
  function finFrame(paint){
    if(finFrames.has(paint))return finFrames.get(paint);
    const points=[],colors=[],indices=[],tint=new T.Color(),{position}=unitBox.attributes;
    // A stepped socket carries the full-width glass. The narrow post leaves
    // a view through the pane from both the crossing and the cabinet aisle.
    for(const [width,height,depth,cy,finish] of [
      [1,.17,1,-.415,paint.dark],[.98,.025,.96,-.3175,paint.shine],
      [.19,.79,.34,.09,paint.accent],[.88,.055,.88,.468,paint.enamel]
    ]){
      const start=points.length/3;tint.setHex(finish);
      for(let i=0;i<position.count;i++){
        points.push(position.getX(i)*width,position.getY(i)*height+cy,position.getZ(i)*depth);
        colors.push(tint.r,tint.g,tint.b);
      }
      for(const i of unitBox.index.array)indices.push(start+i);
    }
    const geometry=own(new T.BufferGeometry());geometry.setIndex(indices);
    geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));geometry.computeVertexNormals();
    finFrames.set(paint,geometry);return geometry;
  }
  function fin(paint,x,y,z,w,h,d){
    const body=part(tesseractLook?finFrame(paint):unitBox,paint.enamel,x,y,z,w,h,d);
    if(!tesseractLook)return;
    body.material=framePaint;
    if(!finGlass.has(paint))finGlass.set(paint,distanceGlass(finish(paint.accent,false),.52,own));
    const levels=finGlass.get(paint),pane=new T.Mesh(unitBox,levels[0]);
    pane.position.y=.09;pane.scale.set(.96,.818,.96);pane.glassLod=levels;
    body.add(pane);
  }
  const finAccents=[cyan,courtyardFinish(arcadeColors.orange),courtyardFinish(arcadeColors.green),
    courtyardFinish(arcadeColors.purple),courtyardFinish(arcadeColors.yellow),blue,courtyardFinish(arcadeColors.red)];
  for (let j=0;j<5;j++) {
    const z=-160+j*90, height=106-j*12;
    const west=tesseractLook?finAccents[j]:cyan,east=tesseractLook?finAccents[(j+3)%finAccents.length]:blue;
    fin(west,-14,height/2,z,18,height,22);
    part(unitBox,west.accent,-14,height,z,19,3,24);
    const x=court.width+16;
    fin(east,x,48,z,18,96,13);
    const cap=part(unitBox,east.accent,x,104,z+13,17,38,9);
    cap.rotation.x=.72;
  }
  if(galleryArch)northGallery(T,stage,own);
}
