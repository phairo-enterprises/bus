import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {avatarScreenAnchor,zoomAbout} from '../plate/plate-camera.js';
import {createAvatarHud} from '../plate/avatar-hud.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' ≠ '+b);
function element(id,x,y,w,h){
  const style={setProperty(k,v){style[k]=v;},removeProperty(k){delete style[k];}};
  return {id,style,dataset:{},classList:{contains:k=>k===id},children:[],
    offsetLeft:x,offsetTop:y,offsetWidth:w,offsetHeight:h,
    hasAttribute:()=>false,getAttribute:()=>null,removeAttribute(name){
      assert.equal(name,'data-avatar-plane');delete this.dataset.avatarPlane;
    },
    matrix:()=>style['--avatar-transform']?.slice(7,-1).split(',').map(Number)};
}
function fixture(){
  const scene=new T.Scene(),eye=new T.Vector3(98,-414,-32);
  const state={mapId:'backup-strats',arrival:1,actor:{lookX:30,lookZ:-900,lookRoll:.13}};
  const w=1280,h=645;
  const key=element('key',12,3,52,33);
  const widget=element('widget',804,201,192,128);widget.children.push(key);
  const map=element('observation-map',0,0,144,72),status=element('toast',450,121,260,30);
  const nodes={'.cb-widgets .cb-widget':[widget],'#playhud,#playbar,#toast.visible':[status],
    '#map-dock .observation-map':[map]};
  const root={dataset:{viewLayout:'second'},querySelectorAll(selector){
    assert.ok(Object.hasOwn(nodes,selector),'Unexpected HUD owner '+selector);
    return nodes[selector];
  }};
  const hud=createAvatarHud(T,root,scene);
  function draw(zoom,view='director',visible=true){
    const camera=new T.PerspectiveCamera(46,w/h,1,1e10);
    camera.position.copy(eye).add(new T.Vector3(230,160,200));
    camera.lookAt(eye);zoomAbout(camera,eye,zoom);camera.updateMatrixWorld();
    const anchor=avatarScreenAnchor(camera,eye,w,h,false);
    const matrix=camera.matrixWorld.toArray(),pose=structuredClone(state);
    hud.update(state,camera,eye,anchor,view,zoom,w,h,visible);
    assert.deepEqual(state,pose);
    assert.deepEqual(camera.matrixWorld.toArray(),matrix);
    return camera;
  }
  return {draw,hud,scene,eye,state,widget,key,map,status,nodes,h,w,root};
}

test('avatar vehicle owns projected widgets, status and map, leaving keyboard, bumper and pressure controls alone',()=>{
  const {draw,hud,scene,eye,state,widget,map,status,key,w,h}=fixture();
  const camera=draw(.5);
  assert.equal(scene.children.length,1);
  assert.equal(hud.vehicle.parent,scene);
  assert.equal(hud.vehicle.userData.kind,'vehicle');
  assert.ok(hud.vehicle.position.equals(eye));
  const [grid]=hud.vehicle.children;
  assert.equal(grid.children.length,3);
  assert.equal(new Set(grid.children.map(p=>p.position.z)).size,3);
  const mesh=grid.children[0].children[0];
  assert.ok(mesh.isMesh && mesh.material.map===null);
  const corner=new T.Vector3(-.5,.5,0).applyMatrix4(mesh.matrixWorld).project(camera);
  const [sx,,,sy,dx,dy]=widget.matrix();
  close((1+corner.x)*w/2,widget.offsetLeft+dx+sx*key.offsetLeft);
  close((1-corner.y)*h/2,widget.offsetTop+dy+sy*key.offsetTop);
  const faces=[];
  hud.paint({save(){},restore(){},fillRect(...args){faces.push(args);}},camera,w,h);
  assert.equal(faces.length,1);
  close(faces[0][0],(1+corner.x)*w/2);close(faces[0][1],(1-corner.y)*h/2);
  close(faces[0][2],sx*key.offsetWidth);close(faces[0][3],sy*key.offsetHeight);
  assert.ok(status.matrix()[0]>sx && sx>map.matrix()[0]);
  const rest=mesh.material;
  const initialX=widget.matrix()[4];
  state.actor.lookX=800;
  draw(.5);
  assert.notEqual(widget.matrix()[4],initialX,'turning the avatar must move the mounted plane');
  key.hasAttribute=k=>k==='data-held';
  eye.x+=140;state.arrival=2;draw(.5);
  assert.equal(hud.vehicle.userData.arrival,2);
  assert.ok(hud.vehicle.position.equals(eye));
  assert.notEqual(mesh.material,rest);
  hud.destroy();
  assert.equal(scene.children.length,0);
  for(const el of [widget,map,status])assert.equal(el.matrix(),undefined);
});

test('pullback, removal and view switches leave no stale vehicle faces or dock feedback',()=>{
  const {draw,hud,widget,map,status,nodes}=fixture();
  for(let i=0;i<100;i++){
    const zoom=[.99,.4,.05,2**-20][i%4];
    draw(zoom);
    const [sx,,,sy,dx,dy]=map.matrix();
    assert.ok(sx>0 && sx<=1 && sy>0 && sy<=1);
    close(dx+sx*72,72);close(dy+sy*36,36);
    assert.equal(hud.vehicle.children[0].children.length,3);
  }
  nodes['.cb-widgets .cb-widget'].length=0;
  draw(.5);
  assert.equal(widget.matrix(),undefined);
  assert.equal(hud.vehicle.children[0].children.length,2);
  for(const args of [[1],[.5,'follow'],[.5,'director',false]]){
    draw(.5);draw(...args);
    assert.equal(hud.vehicle.visible,false);
    assert.equal(hud.vehicle.children[0].children.length,0);
    assert.equal(status.matrix(),undefined);assert.equal(map.matrix(),undefined);
  }
  hud.destroy();
});

test('cinematic widget projection remembers an empty crop only while the vehicle can display keys',async()=>{
  const {hasAvatarHudProjection}=await import('../plate/avatar-hud.js');
  const {draw,hud,nodes,root,widget}=fixture();
  for(const list of Object.values(nodes))list.length=0;
  draw(.5);assert.equal(hud.vehicle.visible,false);
  assert.equal(hasAvatarHudProjection(root),true);
  nodes['.cb-widgets .cb-widget'].push(widget);
  draw(.5);assert.ok(hud.vehicle.visible);
  draw(.5,'director',false);assert.equal(hasAvatarHudProjection(root),false);
  draw(.5);hud.clear();assert.equal(hasAvatarHudProjection(root),false);
  draw(.5,'follow');assert.equal(hasAvatarHudProjection(root),false);
  draw(.5);hud.destroy();assert.equal(hasAvatarHudProjection(root),false);
});

test('overlapping vehicle faces follow the live controls across crop replacements',()=>{
  const {draw,hud,widget,key,nodes,w,h}=fixture(),[grid]=hud.vehicle.children;
  const widgets=nodes['.cb-widgets .cb-widget'];
  key.hasAttribute=k=>k==='data-held';
  const upper=element('upper',804,201,192,128);
  upper.children.push(element('key',12,3,52,33));
  widgets.push(upper);
  function stack(inks){
    const camera=draw(.5),painted=[];
    hud.paint({save(){},restore(){},fillRect(){painted.push(this.fillStyle);}},camera,w,h);
    assert.deepEqual(painted,inks,'Canvas must paint frontmost controls last');
    const faces=grid.children.flatMap(p=>p.children);
    // The bundled transparent pass breaks equal-depth ties by mesh id.
    faces.sort((a,b)=>a.id-b.id);
    assert.deepEqual(faces.map(m=>'#'+m.material.color.getHexString()),inks);
    for(const m of faces){
      assert.equal(m.renderOrder,0);
      assert.equal(m.parent.renderOrder,0);
      assert.ok(m.material.depthTest && !m.material.depthWrite);
    }
    return faces;
  }
  const held='#25675c',rest='#103745';
  const first=stack([held,rest]);
  for(const width of [224,192]){
    const resized=element('lower',804,201,width,128);
    const face=element('key',12,3,width-140,33);
    face.hasAttribute=key.hasAttribute;resized.children.push(face);
    widgets[0]=resized;
    const current=stack([held,rest]);
    assert.equal(widget.matrix(),undefined);
    assert.equal(current[0].scale.x,width-140);
    assert.equal(current[1],first[1]);
  }
  widgets.reverse();
  stack([rest,held]);
  upper.children.push(element('extra',72,3,52,33));
  stack([rest,rest,held]);
  upper.children[0].offsetWidth=0;
  stack([rest,held]);
  widgets.length=0;stack([]);
  widgets.push(widget);stack([held]);
  hud.destroy();
});
