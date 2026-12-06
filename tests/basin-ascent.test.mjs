import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {basinAscents,basinPlates} from '../plate/world-basin.js';
import {worldToPlate} from '../plate/world-coordinates.js';
import {buildPaving} from '../plate/world-landmarks.js';
import {BASIS_SCALE} from '../plate/plate-movement.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {plateContains,plateFloorAt} from '../plate/tectonic-plates.js';

for(const route of basinAscents){
  test('walk out of the basin to '+route.dock+' across every return seam',()=>{
    let rightX=BASIS_SCALE,rightZ=0;
    const game=createPlateGame(null,{cameraBasis:()=>({rightX,rightZ})});
    const {map}=game.start({mode:'play'});
    const stops=route.stops.map(([x,h,z])=>worldToPlate(x,h,z));
    assert(game.placeActor(stops[0],{arrival:true}));
    game.press('right');
    let actor=game.getState().actor;
    const dock=map.space.plates.find(p=>p.id===route.dock);
    const last=stops.at(-1),previous=stops.at(-2);
    stops.push({...last,x:last.x+Math.sign(last.x-previous.x)*30,z:last.z+Math.sign(last.z-previous.z)*30});
    for(const [i,target] of stops.slice(1).entries()){
      let reached=false;
      for(let tick=0;tick<3600;tick++){
        const dx=target.x-actor.x,dz=target.z-actor.z,distance=Math.hypot(dx,dz);
        if(distance<10){reached=true;break;}
        rightX=Math.round(dx/distance*BASIS_SCALE);rightZ=Math.round(dz/distance*BASIS_SCALE);
        game.step();actor=game.getState().actor;
        assert(actor.grounded,route.id+' leaves the deck on leg '+(i+1)+' at '+JSON.stringify([actor.x,actor.y,actor.z]));
      }
      assert(reached,route.id+' stalled on leg '+(i+1)+' at '+JSON.stringify([actor.x,actor.y,actor.z]));
    }
    assert(plateContains(dock,actor.x,actor.z));
    assert.equal(actor.y,plateFloorAt(dock,actor.x,actor.z));
  });
}

test('the basin mesh uses the actual collision corners and stays low-poly',()=>{
  const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
  const group=new T.Group();
  buildPaving(T,group,resource=>resource,{plates:basinPlates});
  let triangles=0;
  for(const mesh of group.children){
    const p=basinPlates.find(p=>p.id===mesh.userData.plateId);
    const vertices=mesh.geometry.attributes.position;
    triangles+=mesh.geometry.index.count/3;
    if(!p.basinReturn)continue;
    assert.equal(mesh.material.opacity,1);
    for(const [i,[x,z]] of p.corners.entries()){
      assert.equal(vertices.getX(i)+mesh.position.x,x);
      assert.equal(vertices.getZ(i)+mesh.position.z,z);
      assert(Math.abs(vertices.getY(i)+mesh.position.y+plateFloorAt(p,x,z))<.001);
    }
    const index=mesh.geometry.index;
    const ia=index.getX(index.count-3),ib=index.getX(index.count-2),ic=index.getX(index.count-1);
    const v=i=>new T.Vector3().fromBufferAttribute(vertices,i);
    if(p.basinReturn==='flight')assert(v(ib).sub(v(ia)).cross(v(ic).sub(v(ia))).y>0);
  }
  assert(triangles<2300,'basin triangle count '+triangles);
});
