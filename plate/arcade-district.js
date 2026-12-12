import {arcadeColors,courtyardFinish,authoredTerrainColor} from './arcade-palette.js';
import {court} from './arcade-court.js';

const courtFloor=court.floor,upper=courtFloor-48;
const floor=(id,minX,maxX,minZ,maxZ,y,gradeZ=0)=>Object.freeze({
  id:'arcade-'+id,minX,maxX,minZ,maxZ,floor:y,gradeZ,gradeX:0,thickness:11,
  region:'arcade',color:authoredTerrainColor('arcade')
});
export const arcadeDistrictPlates=Object.freeze([
  floor('west-bridge',-82,-24,44,87,courtFloor),floor('motor-hall',-484,-82,-60,112,courtFloor),
  floor('gallery-ramp',-481,-408,-206,-60,upper,48),
  floor('flight-gallery',-483,-79,-317,-206,upper)
]);
export const extraStations=Object.freeze([
  {id:'drive-rat-race',targetId:'subgame-2',name:'Rat Race driving cabinet',slot:2,form:'cockpit',x:-163,y:courtFloor,z:-26,color:arcadeColors.orange},
  {id:'drive-revive',targetId:'subgame-3',name:'MAX! Level Revive driving cabinet',slot:3,form:'cockpit',x:-322,y:courtFloor,z:-26,color:arcadeColors.cyan},
  {id:'propeller-ride',name:'Propeller ride',slot:null,form:'propeller',x:-305,y:upper,z:-277,color:arcadeColors.purple}
].map(d=>Object.freeze({...d,kind:'cabinet',category:'Arcade',availability:'playable',title:d.name,
  bank:'annex',yaw:0,normalX:0,normalZ:1,badge:d.form==='propeller'?'Lift':undefined})));
const ride=extraStations.at(-1);
const travel=240,hold=72;
export const rideDuration=travel*2+hold;
export function rideHeight(tick) {
  const t=Math.max(0,Math.min(travel,tick,rideDuration-tick));
  return Math.round(154*t*t*(3*travel-2*t)/(travel**3));
}
export function stationApproach(d) {
  return d.form==='cockpit'?{x:d.x+47,z:d.z+42}:{x:d.x+60*d.normalX,z:d.z+60*d.normalZ};
}
export function stationSeat(d,tick) {
  return d.form==='propeller' ? {x:d.x+57,y:d.y-17-rideHeight(tick),z:d.z+8}
    : {x:d.x,y:d.y-12,z:d.z+51};
}

// Join two rectangular sections with the original six box faces. Endpoints
// give a center and the two transverse spans in XYZ order. Shared corner
// copies move together, including across the flat-shaded seams.
function taper(box,axis,low,high,corners=box.attributes.position){
  const p=box.getAttribute('position');
  for(let i=0;i<p.count;i++){
    const u=corners.getX(i),v=corners.getY(i),w=corners.getZ(i);
    const [x,y,z,a,b]=(axis==='x'?u:axis==='y'?v:w)<0?low:high;
    if(axis==='x')p.setXYZ(i,x,y+a*v,z+b*w);
    else if(axis==='y')p.setXYZ(i,x+a*u,y,z+b*w);
    else p.setXYZ(i,x+a*u,y+b*v,z);
  }
  box.computeVertexNormals();
  return box;
}

// Assemble rigid pieces into one vertex-colored solid. Face shading is baked
// in local coordinates so the same body and trims work in the Canvas renderer.
function assembly(T) {
  const vertices=[],colors=[],indices=[];
  const matrix=new T.Matrix4(),v=new T.Vector3(),n=new T.Vector3(),color=new T.Color(),q=new T.Quaternion(),e=new T.Euler();
  const up=new T.Vector3(0,1,0),points=new T.Vector3(),scale=new T.Vector3();
  const box=new T.BoxGeometry(1,1,1),section=box.clone(),roller=new T.CylinderGeometry(.5,.5,1,8);
  function add(shape,x,y,z,w,h,d,paint,rx=0,ry=0,rz=0) {
    const pos=shape.getAttribute('position'),normal=shape.getAttribute('normal'),start=vertices.length/3;
    q.setFromEuler(e.set(rx,ry,rz));
    matrix.compose(points.set(x,y,z),q,scale.set(w,h,d));
    for(let i=0;i<pos.count;i++){
      v.fromBufferAttribute(pos,i).applyMatrix4(matrix);vertices.push(v.x,v.y,v.z);
      n.fromBufferAttribute(normal,i).applyQuaternion(q);
      const shade=.73+.20*Math.max(0,n.dot(up))+.12*Math.max(0,-n.x)+.10*Math.max(0,n.z);
      color.setHex(paint).multiplyScalar(shade);colors.push(color.r,color.g,color.b);
    }
    if(shape.index)for(const j of shape.index.array)indices.push(start+j);
    else for(let j=0;j<pos.count;j++)indices.push(start+j);
  }
  function sweep(axis,low,high,paint){
    add(taper(section,axis,low,high,box.attributes.position),0,0,0,1,1,1,paint);
  }
  function build(own) {
    box.dispose();section.dispose();roller.dispose();
    const g=own(new T.BufferGeometry());g.setIndex(indices);
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));return g;
  }
  return {build,sweep,box:(...args)=>add(box,...args),cylinder:(...args)=>add(roller,...args),
    shape:add};
}

export function cockpitBody(T,own,device,f=courtyardFinish(device.color),carrier=false) {
  const a=assembly(T);
  a.sweep('z',[0,5,-2,23,4],[0,4,72,47,7],f.dark);
  for(const s of [-1,1]) {
    a.sweep('z',[s*11,9,3,3,6],[s*21,14,70,4,18],f.enamel);
    a.sweep('z',[s*11,12,3,3,1.4],[s*21,23,70,4,1.4],f.accent);
    a.sweep('z',[s*14,9,42,4,5],[s*16,11,64,5,8],f.edge);
  }
  a.sweep('z',[0,12,40,27,6],[0,12,62,31,6],f.enamel);
  a.sweep('y',[0,11,60,32,6],[0,36,66,22,4],f.dark);
  a.sweep('y',[0,35,66,22,4],[0,41,67,16,3],f.edge);
  const wheel=new T.TorusGeometry(1,.18,4,10);
  a.shape(wheel,0,44,26,8,8,8,f.shine,-.43);wheel.dispose();
  a.box(0,43,25,14,1.8,2,f.dark,-.43);
  a.sweep('y',[0,6,18,5,6],[0,43,25,2,2],f.dark);
  if(carrier){
    for(const s of [-1,1])a.sweep('y',[s*19,17,64,4,6],[s*14,71,59,3,4],f.edge);
    a.sweep('z',[0,71,48,25,3],[0,71,68,42,4],f.accent);
    a.cylinder(0,76,51,7,10,7,f.dark);
  }
  return new T.Mesh(a.build(own),own(new T.MeshBasicMaterial({vertexColors:true})));
}

function carriage(T,f){
  const cabin=assembly(T);
  cabin.sweep('z',[0,14,-20,44,6],[0,15,20,25,4],f.enamel);
  cabin.sweep('y',[0,14,-13,38,8],[0,22,-15,31,6],f.dark);
  for(const s of [-1,1]){
    cabin.sweep('z',[s*21,26,-18,3,20],[s*13,20,16,3,9],f.edge);
    cabin.sweep('z',[s*21,36,-18,3,2],[s*13,24.5,16,3,2],f.accent);
    cabin.sweep('y',[s*16,22,-15,4,5],[s*13,70,-7,3,4],f.dark);
  }
  cabin.sweep('z',[0,69,-17,40,4],[0,69,3,24,3],f.edge);
  cabin.cylinder(0,74,0,6,12,6,f.dark);
  return cabin;
}
function propeller(T,f){
  const blades=assembly(T);
  for(const s of [-1,1]){
    const root=[s*1.5,-.7,0,2,6],end=[s*32,.6,s*1,1.4,4],tip=[s*36.5,1,s*2,1,2];
    blades.sweep('x',s<0?end:root,s<0?root:end,f.enamel);
    blades.sweep('x',s<0?tip:end,s<0?end:tip,f.accent);
  }
  blades.cylinder(0,0,0,7,5,7,f.shine);
  return blades;
}

// Shared meshes are anchored to the seat, so the visible rider, carriage
// and rotor all use the same route sample at every observation distance.
export function residentVehicles(T,own){
  const templates=new Map();
  for(const form of ['cockpit','lift']){
    const cockpit=form==='cockpit',f=courtyardFinish(cockpit?arcadeColors.cyan:arcadeColors.purple);
    const body=new T.Group();
    const cabin=cockpit?cockpitBody(T,own,null,f,true):
      new T.Mesh(carriage(T,f).build(own),own(new T.MeshBasicMaterial({vertexColors:true})));
    if(cockpit){cabin.rotation.y=Math.PI;cabin.position.set(0,-15,51);}
    else cabin.position.y=-17;
    const rotor=new T.Mesh(propeller(T,f).build(own),cabin.material);
    rotor.position.y=cockpit?66:63;
    const sill=cockpit?[0,-26.5,0,25,2]:[0,-8,0,27,2];
    const windshield=taper(new T.BoxGeometry(),'y',sill,[0,7.5,0,20,2]);
    const glass=new T.Mesh(own(windshield),own(new T.MeshBasicMaterial({
      color:f.lamp,transparent:true,opacity:.26,depthWrite:false})));
    glass.position.set(0,cockpit?25:14,cockpit?35:14);
    glass.rotation.x=-.25;
    body.add(cabin,rotor,glass);
    body.userData.residentVehicle=form;templates.set(form,body);
  }
  function create(form){return templates.get(form)?.clone();}
  function pose(body,vehicle){
    body.rotation.y=vehicle.heading;
    body.children[1].rotation.y=(vehicle.elapsed%24)*Math.PI/12;
  }
  return {create,pose};
}

export function buildArcadeDistrict(T,stage,own) {
  const f=courtyardFinish(arcadeColors.purple),metal=own(new T.MeshBasicMaterial({vertexColors:true}));
  function finish(a,x,y,z){const m=new T.Mesh(a.build(own),metal);m.position.set(x,y,z);stage.add(m);return m;}
  // The glass marquees sit above the driving bays, with open sides for boarding.
  const frame=assembly(T),glass=own(new T.BoxGeometry(1,1,1));
  for(const d of extraStations.slice(0,2)){
    const p=courtyardFinish(d.color),x=d.x;
    const pane=new T.Mesh(glass,own(new T.MeshBasicMaterial({color:p.lamp,opacity:.10,transparent:true,depthWrite:false})));
    pane.position.set(x,-d.y+114,d.z-4);pane.scale.set(90,20,5);stage.add(pane);
    for(const dx of [-45,45])frame.box(x+dx,86,d.z-7,3,74,4,p.dark);
    frame.box(x,125,d.z-4,94,3,7,p.edge);
    frame.box(x,104,d.z,90,1.2,2,p.lamp);
  }
  finish(frame,0,-courtFloor,0);
  const tower=assembly(T);
  // The two fixed guide rails are behind the carriage and clear of its entrance.
  tower.box(0,4,0,75,8,62,f.dark);tower.box(0,10,0,70,4,55,f.enamel);
  for(const x of [-31,31]){
    tower.box(x,104,-21,6,200,6,f.dark);
    tower.box(x,105,-17.5,2,192,1,f.accent);
  }
  tower.box(0,204,-21,68,6,7,f.edge);
  finish(tower,ride.x+57,-ride.y,ride.z+8);
  const platform=finish(carriage(T,f),ride.x+57,-ride.y,ride.z+8);
  const rotor=finish(propeller(T,f),ride.x+57,-ride.y+80,ride.z+8);
  rotor.geometry.boundingBox=new T.Box3(new T.Vector3(-39,-4,-39),new T.Vector3(39,4,39));
  platform.userData.translatedActivity=true;rotor.userData.translatedActivity=true;
  rotor.userData.spinningRide=true;
  return progress=>{
    const tick=progress?.id===ride.id?progress.tick:0,dy=rideHeight(tick);
    platform.position.y=-ride.y+dy;rotor.position.y=-ride.y+80+dy;
    rotor.rotation.y=tick*Math.PI/12;
  };
}
