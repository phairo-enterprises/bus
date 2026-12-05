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
  const surveyAxes={right:new T.Vector3(),up:new T.Vector3(),forward:new T.Vector3()};
  function configure(primary,azimuth,unit,gain,breadth,front,back,offset){
    object.position.set(primary.x*unit,primary.y*unit,primary.z*unit);
    object.rotation.set(-(primary.pitch??0),azimuth,primary.roll??0,'YXZ');
    object.scale.set(-gain*unit,gain*unit,gain*unit);
    surface.position.z=offset;
    socket.position.set(breadth*.84,-(BLIND_SPOT_DROP-.05)/(gain*unit),(front+back)/2);
    object.updateWorldMatrix(true,true);
    surveyAxes.right.setFromMatrixColumn(object.matrixWorld,0).normalize();
    surveyAxes.up.setFromMatrixColumn(object.matrixWorld,1).normalize();
    surveyAxes.forward.setFromMatrixColumn(object.matrixWorld,2).normalize();
  }
  function localPoint(p){
    v.set(p.x,p.y,p.z).applyMatrix4(surface.matrixWorld);return {x:v.x,y:v.y,z:v.z};
  }
  // Clip the eye's real rear deck before fitting the survey. Its two far
  // corners commonly pass behind the optical camera during ordinary follow.
  const toClip=new T.Matrix4(),toSurvey=new T.Matrix4();
  function visibleDeck(deck){
    if(!deck?.length)return null;
    toClip.multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse);
    toSurvey.copy(surface.matrixWorld).invert();
    let polygon=deck.map(p=>({
      clip:new T.Vector4(p.x,p.y,p.z,1).applyMatrix4(toClip),
      local:new T.Vector3(p.x,p.y,p.z).applyMatrix4(toSurvey)
    }));
    for(const side of [p=>p.w-1,p=>p.w+p.x,p=>p.w-p.x,p=>p.w+p.y,p=>p.w-p.y]){
      if(!polygon.length)return null;
      let prev=polygon.at(-1),a=side(prev.clip);
      const next=[];
      for(const curr of polygon){
        const b=side(curr.clip);
        if((a<0)!==(b<0)){
          const t=a/(a-b);
          next.push({clip:prev.clip.clone().lerp(curr.clip,t),local:prev.local.clone().lerp(curr.local,t)});
        }
        if(b>=0)next.push(curr);
        prev=curr;a=b;
      }
      polygon=next;
    }
    if(polygon.length<3)return null;
    const ndc=polygon.map(p=>[p.clip.x/p.clip.w,p.clip.y/p.clip.w]);
    let twiceArea=0;
    for(let i=0,j=ndc.length-1;i<ndc.length;j=i++){
      twiceArea+=ndc[j][0]*ndc[i][1]-ndc[i][0]*ndc[j][1];
    }
    const visible=polygon.map(p=>p.local);
    function section(axis,at,ordinate){
      const values=[];
      let prev=visible.at(-1);
      for(const curr of visible){
        if(prev[axis]===at)values.push(prev[ordinate]);
        if((prev[axis]<at)!==(curr[axis]<at)){
          const u=(at-prev[axis])/(curr[axis]-prev[axis]);
          values.push(prev[ordinate]+u*(curr[ordinate]-prev[ordinate]));
        }
        prev=curr;
      }
      return values;
    }
    const rear=Math.min(...visible.map(p=>p.z)),middle=section('z',rear/2,'x');
    return {halfWidth:Math.max(...visible.map(p=>Math.abs(p.x))),rear,area:Math.abs(twiceArea)/8,
      centerRear:Math.min(0,...section('x',0,'z')),rightAtMiddle:middle.length?Math.max(...middle):0};
  }
  const casing={wall:swatchCss(cyan.dark),base:swatchCss(cyan.shadow),lip:swatchCss(cyan.edge)};
  function dispose(){scene.remove(object);}
  return {ink:mapInk,casing,terrainPaint,object,socket,lens,surveyAxes,configure,aim,localPoint,visibleDeck,dispose};
}
