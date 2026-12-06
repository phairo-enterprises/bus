import {createNeutralIKRig} from './neutral-ik-rig.js';
import {createNeutralHoverBike} from './neutral-hover-bike.js';
import {accountPlateBody} from '../plate-body-budget.js';
import {yardPlacements} from '../hollow-soul-yard.js';

export function addPartyProps(T,parent,own,room) {
  if(!room.editionYard&&!room.editionParkedBike&&!room.occupants?.length) return;
  const {minX,maxY,scale}=room.editionTransform;
  const stage=new T.Group();
  stage.scale.set(scale,scale,-scale);
  stage.position.set(-minX*scale,-room.floor,maxY*scale);
  if(room.editionYard) {
    const art=own(createYardArt(T));
    art.update(room.editionYard);
    if(room.editionYardOrigin)art.group.position.set(room.editionYardOrigin.x,0,room.editionYardOrigin.y);
    if(room.editionYardOrigin)art.measure(room.editionYard);
    stage.add(art.group);
  }
  for(const p of [room.editionParkedBike,...(room.occupants??[])].filter(Boolean)){
    const onFoot=p.component==='walk';
    const body=own(onFoot?createNeutralIKRig(T):createNeutralHoverBike(T));
    if(onFoot){
      body.update({heading:p.facing});
      body.group.position.set(p.x,p.height??0,p.y);
    }else{
      body.update({position:{x:p.x,y:p.height??0,z:p.y},headingRadians:p.heading??p.facing,bodyId:p.id});
    }
    body.group.userData.plateBodyBudget=accountPlateBody(body.group,p.wireState??{...p,plateId:p.plateId??room.plateId});
    stage.add(body.group);
  }
  parent.add(stage);
}

// Reuse one set of meshes while the actor moves through B0. All positions
// arrive from the saved yard; the rendering step never changes custody.
export function createYardArt(THREE) {
  const group = new THREE.Group();
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const tire = new THREE.CylinderGeometry(.26, .26, .13, 10);
  const colors = [0x735b49,0x2d4144,0xc1b4a1,0xe2d689,0x9c5a40,0x524841,0x345b61];
  const material = colors.map(color => new THREE.MeshBasicMaterial({color}));
  const part = parent => { const obj = new THREE.Group(); parent.add(obj); return obj; };
  function bar(parent, x, y, z, w, h, d, ink, roll=0) {
    const obj = new THREE.Mesh(unit, material[ink]);
    obj.position.set(x,y,z); obj.scale.set(w,h,d); obj.rotation.z = roll; parent.add(obj);
    return obj;
  }
  function rim(parent,x,z) {
    const mesh=new THREE.Mesh(tire,material[1]);
    mesh.position.set(x,.28,z); mesh.rotation.z=Math.PI/2; parent.add(mesh);
  }
  function rack(parent, y) {
    bar(parent,0,y,.38,1.35,.08,.08,2); bar(parent,0,y,-.38,1.35,.08,.08,2);
    for(const x of [-.6,0,.6]) bar(parent,x,y,0,.09,.08,.8,2);
  }
  function displayFrame(parent, x, y, z, color) {
    const stand=part(parent); stand.position.set(x,y,z);
    for (const end of [-.5,.5]) bar(stand,end,.47,0,.065,.94,.08,color);
    for (const end of [0,.94]) bar(stand,0,end,0,1.05,.065,.08,color);
    return stand;
  }
  const counter=part(group), fork=part(group), forkBody=part(fork), fixedRack=part(fork);
  bar(counter,0,.65,.65,2.5,.16,.84,0);
  for(const x of [-1,1]) bar(counter,x,.32,.65,.12,.64,.62,5);
  for(const z of [-.19,.19]) {
    bar(forkBody,.2,.36,z,1.45,.12,.12,4,.22);
    bar(forkBody,-.33,.33,z,.72,.11,.12,4,-.55);
  }
  bar(forkBody,-.4,.49,-.2,.14,.15,.14,3); rack(fixedRack,.59);
  const looseRack=part(group); rack(looseRack,.45);
  const cart=part(group), cartBody=part(cart), cartRack=part(cart);
  for(const x of [-.56,.56]) rim(cartBody,x,0);
  bar(cartBody,0,.4,0,1,.13,.7,6); rack(cartRack,.55);
  bar(cartRack,.74,.70,0,.91,.12,.12,0,.39);
  const frames=part(group); displayFrame(frames,0,.09,0,0);
  const stack=part(group);
  for(let n=0;n<3;n++) displayFrame(stack,0,.12,n*.13,6);
  bar(stack,.13,.58,.13,.10,.96,.46,5,.12);
  const weight=part(group); bar(weight,0,.21,0,.54,.42,.56,1);
  const line=part(group);
  for (const x of [-1.2,1.2]) bar(line,x,.02,0,.05,.03,2.4,3);
  for (const z of [-1.2,1.2]) bar(line,0,.02,z,2.4,.03,.05,3);
  const sill=part(group); bar(sill,0,.035,0,.16,.05,3.7,2);
  const lio = createNeutralIKRig(THREE);
  group.add(lio.group);
  const place=(object,p,dx=0,dy=0,dz=0)=>{
    object.visible=Boolean(p);
    if(p)object.position.set(p.u+dx,dy,p.v+dz);
  };
  return {group, update(data) {
    group.visible=Boolean(data);
    if(!data)return;
    const delivered=['delivered','at-gate'].includes(data.phase);
    const rackOff=!['queue','reserved','loaded','tested','cart-agreed','pieces-agreed'].includes(data.phase);
    place(counter,data.bench); place(fork,data.frame); fixedRack.visible=!rackOff;
    place(line,data.bay); place(sill,data.gate); place(looseRack,data.rack);
    place(cart,data.cart??data.wheels); cartRack.visible=Boolean(data.cart);
    place(weight,data.phase==='loaded' ? data.frame : data.bay,.32,data.phase==='loaded' ? .6 : 0,-.65);
    place(stack,delivered ? data.cart : data.bench,.05,delivered ? .50 : .12,.08);
    place(frames,data.display,.45,data.carryingFrame ? .85 : .22,-.36);
    place(lio.group,data.lio,data.carryingFrame ? .91 : .63,0,-.34);
    lio.update({heading:data.carryingFrame?Math.PI/2:-.4});
  }, measure(data) {
    const parts={counter,fork:forkBody,rack:data.cart?cartRack:data.rack?looseRack:fixedRack,cart:cartBody,
      display:frames,stack,weight,line,sill,lio:lio.group};
    for(const placement of yardPlacements(data)){
      const part=parts[placement.id.slice('tinwater-yard/'.length)];
      part.userData.plateBodyBudget=accountPlateBody(part,placement);
    }
  }, dispose() {
    lio.dispose(); unit.dispose(); tire.dispose(); for (const m of material) m.dispose();
  }};
}
