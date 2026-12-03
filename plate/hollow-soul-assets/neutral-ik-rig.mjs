import {createFaceShadedGeometry} from './face-shading.mjs';
/** Original provisional shape and targets. Display coordinates only; no collision or animation clock. */
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,k)=>a.map(v=>v*k),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),len=a=>Math.hypot(...a);
export function solveTwoBone(root,target,pole,a,b){
 if(![root,target,pole].every(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite))||![a,b].every(n=>Number.isFinite(n)&&n>0))throw Error('IK_INPUT');
 const delta=sub(target,root),distance=len(delta),axis=distance>1e-10?mul(delta,1/distance):[0,-1,0];
 const d=Math.max(Math.abs(a-b),Math.min(a+b,distance));
 let bend=sub(sub(pole,root),mul(axis,dot(sub(pole,root),axis)));
 if(len(bend)<1e-10){const helper=Math.abs(axis[0])<.8?[1,0,0]:[0,0,1];bend=sub(helper,mul(axis,dot(helper,axis)));}bend=mul(bend,1/len(bend));
 const along=d>1e-10?(a*a-b*b+d*d)/(2*d):0;
 const elbow=add(root,add(mul(axis,along),mul(bend,Math.sqrt(Math.max(0,a*a-along*along))))),end=add(root,mul(axis,d));
 return {root:[...root],joint:elbow,end,clamped:Math.abs(d-distance)>1e-9};
}
export function neutralRigPose(defending=false,attack=null,gait=null,seated=false){
 if(typeof seated!=='boolean')throw Error('IK_SEATED_SAMPLE');
 if(gait&&(typeof gait.active!=='boolean'||!Number.isFinite(gait.phase)))throw Error('IK_GAIT_SAMPLE');
 const walking=!seated&&gait?.active&&!defending&&(!attack||attack.currentClipIndex===-1);
 const active=attack&&attack.currentClipIndex!==-1;
 if(active&&(![0,1].includes(attack.currentClipIndex)||!Number.isInteger(attack.clipUpdates)||attack.clipUpdates<0||attack.clipUpdates>=12))throw Error('IK_ATTACK_SAMPLE');
 const swing=active?Math.sin(attack.clipUpdates/12*Math.PI):0;
 const limbs={};for(const side of [-1,1]){
 const striking=active&&side===(attack.currentClipIndex===0?1:-1);
 const target=seated?[side*.35,1.13,.70]:striking?[side*(.4-.22*swing),.7+.55*swing,.08+.45*swing]:defending?[side*.18,1.35,.45]:[side*.4,.7,.08];
 limbs['arm'+side]=solveTwoBone([side*.3,1.35,0],target,[side*.8,1,.2],.38,.38);
 const stride=walking?Math.sin(gait.phase+(side===1?0:Math.PI)):0;
 limbs['leg'+side]=solveTwoBone([side*.17,.85,0],seated?[side*.32,.42,.50]:[side*.2,.06+Math.max(0,stride)*.12,.04+stride*.16],[side*.2,.45,.5],.43,.43);
 }if(seated)for(const limb of Object.values(limbs))for(const key of ['root','joint','end']){limb[key][1]-=.15;limb[key][2]-=.22;}return {defending,limbs,...(seated?{seated:true}:{} )};
}
export function createNeutralIKRig(THREE,{shaded=true}={}){
 const group=new THREE.Group(),base=new THREE.BoxGeometry(1,1,1),result=shaded?createFaceShadedGeometry(THREE,base):{geometry:base,shaded:false},geometry=result.geometry,material=new THREE.MeshBasicMaterial({color:0xc2c6bb,vertexColors:result.shaded}),meshes=[];if(geometry!==base)base.dispose();
 group.name='original-neutral-ik-avatar';group.userData={role:'neutral-ik-avatar',candidateArt:true,presentationOnly:true,collisionShape:false};
 const make=()=>{const m=new THREE.Mesh(geometry,material);group.add(m);meshes.push(m);return m;};
 const torso=make(),head=make();torso.position.set(0,1.15,0);torso.scale.set(.48,.6,.26);head.position.set(0,1.67,0);head.scale.set(.28,.3,.28);
 const bones=Array.from({length:8},make),up=new THREE.Vector3(0,1,0);let pose=null,disposed=false;
 return {group,update({defending=false,heading=0,attack=null,gait=null,seated=false,seatHeading=heading}={}){if(disposed)return;if(typeof defending!=='boolean'||!Number.isFinite(heading)||!Number.isFinite(seatHeading))throw Error('IK_PRESENTATION_INPUT');pose=neutralRigPose(defending,attack,gait,seated);group.rotation.set(0,seated?seatHeading:heading,0);torso.position.set(0,seated?1:1.15,seated?-.22:0);head.position.set(0,seated?1.52:1.67,seated?-.22:0);head.rotation.set(0,seated?heading-seatHeading:0,0);let i=0;
 for(const limb of Object.values(pose.limbs))for(const [a,b]of[[limb.root,limb.joint],[limb.joint,limb.end]]){const m=bones[i++],v=new THREE.Vector3(...sub(b,a));m.position.set(...mul(add(a,b),.5));m.scale.set(.12,v.length(),.12);m.quaternion.setFromUnitVectors(up,v.normalize());}
 group.userData.defending=defending;group.userData.seated=seated;group.userData.avatarHeading=heading;group.userData.seatHeading=seated?seatHeading:null;},snapshot:()=>structuredClone(pose),dispose(){if(disposed)return;disposed=true;group.clear();geometry.dispose();material.dispose();}};
}
