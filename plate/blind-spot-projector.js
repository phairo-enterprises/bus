import {arcadeColors,arcadeFinish,swatchCss,terrainPaint} from './arcade-palette.js';
import {getArcadeLook} from './arcade-look.js';

const vanilla=getArcadeLook()==='vanilla';
const violet=arcadeFinish(arcadeColors.purple),cyan=arcadeFinish(arcadeColors.cyan);
const mapInk=Object.freeze(vanilla?{
  ground:0x485d60,cabinet:'#34405b',block:'#37515a',selected:'#ead08b',edge:'#8fbdc0',body:'#b6c9bd',observer:'#ffce72'
}:{
  ground:arcadeColors.cave,cabinet:swatchCss(violet.enamel),block:swatchCss(cyan.dark),
  selected:swatchCss(arcadeColors.yellow),edge:swatchCss(cyan.accent),body:swatchCss(cyan.shine),observer:swatchCss(arcadeColors.purple)
});

// A spatial attachment in the arcade scene. Layer 30 has its own blind-spot
// lens because the main lens deliberately clips geometry behind the avatar.
export function createBlindSpotProjector(T,scene){
  const object=new T.Group(),frame=new T.Group(),surface=new T.Group(),parts=[];
  object.name='Blind spot projector';scene.add(object);object.add(surface);surface.add(frame);
  const box=new T.BoxGeometry(1,1,1),axis=new T.Vector3(1,0,0),v=new T.Vector3();
  const lens=new T.PerspectiveCamera(),orientation=new T.Matrix4();
  const right=new T.Vector3(),up=new T.Vector3(),backward=new T.Vector3();
  lens.name='Blind spot optics';lens.layers.set(30);
  function aim(eye,b,aspect){
    lens.position.set(eye.x,eye.y,eye.z);
    orientation.makeBasis(right.copy(b.right),up.copy(b.up),backward.copy(b.forward).negate());
    lens.quaternion.setFromRotationMatrix(orientation);lens.up.copy(up);
    lens.fov=Math.max(2,Math.min(b.fov||48,175));lens.aspect=aspect;
    lens.near=.01;lens.far=24000;lens.updateProjectionMatrix();lens.updateMatrixWorld(true);
  }
  const materials=[];
  function coat(color,opacity){
    const m=new T.MeshBasicMaterial({color,opacity,transparent:true,side:T.DoubleSide,depthWrite:false});
    materials.push(m);return m;
  }
  const rail=coat(vanilla?0x819a9b:arcadeColors.wire,.80),bracket=coat(vanilla?0xbbccc5:cyan.accent,.84);
  const foil=coat(vanilla?0x345564:violet.accent,.10),lock=coat(vanilla?0xf5d08b:arcadeColors.yellow,.98);
  function part(parent,geometry,material){
    const mesh=new T.Mesh(geometry,material);parent.add(mesh);parts.push(mesh);return mesh;
  }
  function beam(a,b,thickness,material){
    const mesh=part(frame,box,material),p=new T.Vector3(...a),q=new T.Vector3(...b);
    mesh.position.addVectors(p,q).multiplyScalar(.5);
    mesh.scale.set(p.distanceTo(q),thickness,thickness);
    mesh.quaternion.setFromUnitVectors(axis,q.sub(p).normalize());
  }
  const rim=[[-.91,-1],[.91,-1],[1,-.85],[1,.85],[.91,1],[-.91,1],[-1,.85],[-1,-.85]];
  for(let i=0;i<rim.length;i++){
    const [x,z]=rim[i],[xx,zz]=rim[(i+1)%rim.length];
    beam([x,0,z],[xx,0,zz],.014,rail);
  }
  for(const i of [0,1,4,5]){
    const [x,z]=rim[i];
    beam([x,-.39,z],[x,.49,z],.004,rail);
    for(const height of [-.39,.49]){
      beam([x,height*.74,z],[x,height,z],.009,bracket);
      beam([x,height,z],[x*.91,height,z],.009,bracket);
    }
    beam([x,-.016,z],[x,.016,z],.027,bracket);
  }
  const plane=new T.BufferGeometry();
  plane.setAttribute('position',new T.Float32BufferAttribute(rim.flatMap(([x,z])=>[x,0,z]),3));
  plane.setIndex([0,1,2,0,2,3,0,3,4,0,4,5,0,5,6,0,6,7]);
  part(frame,plane,foil).name='Hologram datum';
  const socketGeometry=new T.OctahedronGeometry(.057,0),socket=part(surface,socketGeometry,lock);
  socket.name='Minimap lock';socket.userData.mapLock=true;
  const pin=part(surface,box,rail);pin.scale.set(.09,.06,.09);
  object.traverse(n=>n.layers.set(30));
  const geometryVertices=new WeakMap();
  function vertices(geometry){
    if(!geometryVertices.has(geometry)){
      const attr=geometry.getAttribute('position');
      geometryVertices.set(geometry,Array.from({length:attr.count},(_,i)=>new T.Vector3().fromBufferAttribute(attr,i)));
    }
    return geometryVertices.get(geometry);
  }
  function configure(primary,azimuth,unit,gain,breadth,front,back,offset){
    object.position.set(primary.x*unit,primary.y*unit,primary.z*unit);
    object.rotation.y=azimuth;object.scale.set(-gain*unit,gain*unit,gain*unit);
    surface.position.z=offset;
    frame.position.z=(front+back)/2;frame.scale.set(breadth,1,(front-back)/2);
    socket.position.set(breadth*.84,0,frame.position.z);
    pin.position.copy(socket.position);pin.position.y=-.035;
    object.updateWorldMatrix(true,true);
  }
  function localPoint(p){
    v.set(p.x,p.y,p.z).applyMatrix4(surface.matrixWorld);return {x:v.x,y:v.y,z:v.z};
  }
  function geometry(draw,project){
    for(const mesh of parts){
      const vs=vertices(mesh.geometry).map(p=>project(v.copy(p).applyMatrix4(mesh.matrixWorld)));
      const indices=mesh.geometry.index?.array,n=indices?.length??vs.length;
      const color='#'+mesh.material.color.getHexString(),alpha=mesh.material.opacity;
      for(let i=0;i<n;i+=3){
        const a=vs[indices?.[i]??i],b=vs[indices?.[i+1]??i+1],c=vs[indices?.[i+2]??i+2];
        if(a && b && c)draw([a,b,c],color,alpha);
      }
    }
  }
  // The case and the lock share the same bevels and projector transform.
  const casing={rim,wall:swatchCss(cyan.dark),base:swatchCss(cyan.shadow),lip:swatchCss(cyan.edge)};
  function dispose(){scene.remove(object);box.dispose();plane.dispose();socketGeometry.dispose();for(const m of materials)m.dispose();}
  return {ink:mapInk,casing,terrainPaint,object,socket,lens,configure,aim,localPoint,geometry,dispose};
}
