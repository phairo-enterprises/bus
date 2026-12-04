import {arcadeColors,arcadeFinish,swatchCss,terrainPaint} from './arcade-palette.js';
import {getArcadeLook} from './arcade-look.js';
import {BLIND_SPOT_DROP} from './vision-volume.js';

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
  const object=new T.Group(),surface=new T.Group(),socket=new T.Object3D(),v=new T.Vector3();
  object.name='Blind spot projector';scene.add(object);object.add(surface);surface.add(socket);
  socket.name='Minimap lock';socket.userData.mapLock=true;object.traverse(n=>n.layers.set(30));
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
  function configure(primary,azimuth,unit,gain,breadth,front,back,offset){
    object.position.set(primary.x*unit,primary.y*unit,primary.z*unit);
    object.rotation.set(-(primary.pitch??0),azimuth,primary.roll??0,'YXZ');
    object.scale.set(-gain*unit,gain*unit,gain*unit);
    surface.position.z=offset;
    socket.position.set(breadth*.84,-(BLIND_SPOT_DROP-.05)/(gain*unit),(front+back)/2);
    object.updateWorldMatrix(true,true);
  }
  function localPoint(p){
    v.set(p.x,p.y,p.z).applyMatrix4(surface.matrixWorld);return {x:v.x,y:v.y,z:v.z};
  }
  const casing={wall:swatchCss(cyan.dark),base:swatchCss(cyan.shadow),lip:swatchCss(cyan.edge)};
  function dispose(){scene.remove(object);}
  return {ink:mapInk,casing,terrainPaint,object,socket,lens,configure,aim,localPoint,dispose};
}
