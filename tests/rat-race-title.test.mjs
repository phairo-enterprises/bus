import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const source=readFileSync(new URL('../cave-controls.js',import.meta.url),'utf8');

test('the original four shapes clear the phone edges and the title prompt even at the limits of the camera sway',()=>{
  const artifactGroup=new T.Group(),artifacts=[];
  const piece=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
  const install=new Function('THREE','artifactGroup','artifacts',
    'const immersionEntry=true;let targetArtifactIndex;'+
    piece('const CAROUSEL_RADIUS','const colorPalette')+
    piece('function artifactLineMaterial','createArtifacts();')+
    'createArtifacts();return CAROUSEL_RADIUS;');
  const radius=install(T,artifactGroup,artifacts);
  const fit=new Function('window','camera',
    'const immersionEntry=true,diagnosticsVisible=false,cameraMode="bob";'+
    piece('function frameTitle()','function onWindowResize()')+'frameTitle();');
  assert.deepEqual(artifacts.map(a=>a.name),['Cube','Sphere','Pyramid','Hypercube']);
  const edges=artifacts.at(-1).children.filter(node=>node.material.visible);
  assert.equal(edges.length,1);
  assert.equal(edges[0].geometry.index.count,32*6*6);
  artifactGroup.scale.setScalar(Number(source.match(/artifactGroup\.scale\.setScalar\(([.0-9]+)\)/)[1]));
  artifactGroup.position.z=-radius*artifactGroup.scale.z;
  for(const [i,a] of artifacts.entries())a.scale.setScalar(i===3?1.1:1.22);
  artifactGroup.updateMatrixWorld(true);
  const rig=new T.Group(),camera=new T.PerspectiveCamera(75,1,.1,1000);
  rig.add(camera);
  for(const [w,h] of [[280,480],[320,568],[390,844],[480,280],[568,320],[640,360],[844,390],[720,720],[818,720],[1280,720],[1920,1080]]){
    camera.aspect=w/h;
    camera.fov=360/Math.PI*Math.atan(Math.tan(75*Math.PI/360)/Math.min(1,w/h));
    fit({innerWidth:w,innerHeight:h},camera);
    for(const dx of [-.28,.28])for(const dy of [-.18,.18]){
      rig.position.set(dx,dy,5);rig.updateMatrixWorld(true);
      camera.lookAt(0,0,0);camera.updateMatrixWorld(true);
      for(const shape of artifacts)for(const part of shape.children){
        if(!part.material.visible)continue;
        const pos=part.geometry.getAttribute('position'),p=new T.Vector3();
        for(let i=0;i<pos.count;i++){
          p.fromBufferAttribute(pos,i).applyMatrix4(part.matrixWorld).project(camera);
          const where=shape.name+' '+w+'×'+h+' '+p.x+' '+p.y;
          assert.ok(Math.abs(p.x)<.985&&p.y<.985,where);
          const button=Math.min(h/2+Math.min(w,h)*.33,h-38);
          const halfHeight=16+.6*Math.max(12,Math.min(24,.05*w,.06*h));
          assert.ok((1-p.y)*h/2<button-halfHeight,where);
        }
      }
    }
  }
});

test('the title has a stable faceted interior behind the objects in one geometry',()=>{
  const wall=new Function('THREE',source.slice(source.indexOf('function caveWall('),
    source.indexOf('const caveGeometry = caveWall('))+'return caveWall;')(T);
  const a=wall(true),b=wall(true),ordinary=wall(false);
  assert.equal(ordinary.index.count,36*3);
  assert.equal(a.getAttribute('position').count,132*3);
  assert.equal(a.groups.length,0);
  const colors=a.getAttribute('color'),positions=a.getAttribute('position');
  assert.deepEqual(positions.array,b.getAttribute('position').array);
  assert.deepEqual(colors.array,b.getAttribute('color').array);
  for(let i=0;i<positions.count;i+=3){
    assert.equal(colors.getX(i),colors.getX(i+1));
    assert.equal(colors.getX(i),colors.getX(i+2));
    const v=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(positions,i+j));
    const tri=new T.Triangle(...v);
    assert.ok(tri.getArea()>.01);
    const mid=tri.getMidpoint(new T.Vector3()),normal=tri.getNormal(new T.Vector3());
    if(mid.z>20)assert.ok(normal.z<0);
    else assert.ok(normal.dot(new T.Vector3(mid.x,mid.y,0))<0);
  }
  a.dispose();b.dispose();ordinary.dispose();
});
