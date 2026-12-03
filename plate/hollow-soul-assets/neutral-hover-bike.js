import {createFaceShadedGeometry} from './face-shading.js';
/** Original reusable display stand-in. No retrofit state, exhaust animation, physics or authority. */
export function createNeutralHoverBike(THREE,{shaded=true}={}){
 const group=new THREE.Group(),base=new THREE.BoxGeometry(1,1,1),result=shaded?createFaceShadedGeometry(THREE,base):{geometry:base,shaded:false},geometry=result.geometry;if(geometry!==base)base.dispose();
 const shell=new THREE.MeshBasicMaterial({color:0x789a9f,vertexColors:result.shaded}),trim=new THREE.MeshBasicMaterial({color:0x343e43,vertexColors:result.shaded});
 group.name='original-neutral-hover-bike';group.userData={role:'neutral-hover-bike',candidateArt:true,presentationOnly:true,collisionShape:false};
 // Front is +z, matching the accepted bike heading convention. Shapes are original.
 const parts=[['chassis',[0,.38,0],[.64,.28,1.65],shell],['nose',[0,.43,.8],[.48,.2,.5],shell],['seat',[0,.61,-.22],[.4,.18,.68],trim],['steering-stem',[0,.76,.48],[.09,.45,.09],trim],['handlebar',[0,.98,.48],[.8,.09,.1],trim],['left-pod',[-.47,.26,-.15],[.25,.28,1.05],shell],['right-pod',[.47,.26,-.15],[.25,.28,1.05],shell],['rear-vent',[0,.39,-.87],[.46,.18,.08],trim]];
 for(const [name,position,scale,material]of parts){const mesh=new THREE.Mesh(geometry,material);mesh.name='neutral-bike-'+name;mesh.position.set(...position);mesh.scale.set(...scale);group.add(mesh);}
 let disposed=false,last=null;
 return {group,update({position,headingRadians,bodyId,parkedPocketCounterpart=false}){
 if(disposed)return;if(!position||!['x','y','z'].every(k=>Number.isFinite(position[k]))||!Number.isFinite(headingRadians)||typeof bodyId!=='string')throw Error('BIKE_DISPLAY_POSE');
 group.position.set(position.x,position.y,position.z);group.rotation.set(0,headingRadians,0);Object.assign(group.userData,{bodyId,parkedPocketCounterpart});last={position:{...position},headingRadians,bodyId,parkedPocketCounterpart};
 },snapshot:()=>last?structuredClone(last):null,dispose(){if(disposed)return;disposed=true;group.clear();geometry.dispose();shell.dispose();trim.dispose();}};
}
