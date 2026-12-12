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

// Assemble rigid pieces into one vertex-colored solid. Face shading is baked
// in local coordinates so the same body and trims work in the Canvas renderer.
function assembly(T) {
  const vertices=[],colors=[],indices=[];
  const matrix=new T.Matrix4(),v=new T.Vector3(),n=new T.Vector3(),color=new T.Color(),q=new T.Quaternion(),e=new T.Euler();
  const up=new T.Vector3(0,1,0),points=new T.Vector3(),scale=new T.Vector3();
  const box=new T.BoxGeometry(1,1,1),roller=new T.CylinderGeometry(.5,.5,1,8);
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
  function build(own) {
    box.dispose();roller.dispose();
    const g=own(new T.BufferGeometry());g.setIndex(indices);
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));return g;
  }
  return {build,box:(...args)=>add(box,...args),cylinder:(...args)=>add(roller,...args),
    shape:add};
}

export function cockpitBody(T,own,device,f=courtyardFinish(device.color),carrier=false) {
  const a=assembly(T);
  a.box(0,4,35,47,7,74,f.dark);
  for(const s of [-1,1]) {
    a.box(s*21,12,37,4,13,65,f.enamel,-.03);
    a.box(s*21,18.7,36,3,1.4,63,f.accent,-.03);
    a.box(s*16,10,53,5,6,22,f.edge);
  }
  a.box(0,12,51,31,6,22,f.enamel);a.box(0,24,63,32,25,5,f.dark,.19);
  a.box(0,38,66,21,6,4,f.edge,.19);
  const wheel=new T.TorusGeometry(1,.18,4,10);
  a.shape(wheel,0,44,26,8,8,8,f.shine,-.43);wheel.dispose();
  a.box(0,43,25,14,1.8,2,f.dark,-.43);a.box(0,41,24,2,6,2,f.dark,-.43);
  if(carrier){
    for(const s of [-1,1])a.box(s*19,44,64,4,54,5,f.edge);
    a.box(0,71,58,42,4,20,f.accent);
    a.cylinder(0,76,51,7,10,7,f.dark);
  }
  return new T.Mesh(a.build(own),own(new T.MeshBasicMaterial({vertexColors:true})));
}

function carriage(T,f){
  const cabin=assembly(T);
  cabin.box(0,14,0,44,6,40,f.enamel);cabin.box(0,18,-13,38,8,8,f.dark);
  for(const s of [-1,1]){
    cabin.box(s*21,24,-1,3,16,34,f.edge);cabin.box(s*21,32,-1,3,2,34,f.accent);
    cabin.box(s*16,46,-15,3,48,4,f.dark);
  }
  cabin.box(0,69,-7,40,4,20,f.edge);cabin.cylinder(0,74,0,6,12,6,f.dark);
  return cabin;
}
function propeller(T,f){
  const blades=assembly(T);
  for(const s of [-1,1]){
    blades.box(s*18,0,0,33,2,6,f.enamel,0,0,s*.045);
    blades.box(s*34,0,0,5,2.4,6,f.accent);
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
    const glass=new T.Mesh(own(new T.BoxGeometry(38,15,2)),own(new T.MeshBasicMaterial({
      color:f.lamp,transparent:true,opacity:.26,depthWrite:false})));
    glass.position.set(0,cockpit?25:14,cockpit?35:17);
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
