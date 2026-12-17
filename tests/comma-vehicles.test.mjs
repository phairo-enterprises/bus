import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {arcadeColors as ink} from '../plate/arcade-palette.js';
import {createVehicleFleet,commaMarker,focusedCar,passengerScale} from '../plate/comma-vehicles.js';
import {createVehicleRaster,vehicleSurface,positionSeat} from '../plate/vehicle-finish.js';
import {selectGlass} from '../plate/plate-materials.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
// Total visible triangles, including the two independently moving rotors.
// Each door adds 28 near triangles. A marine opening replaces two existing
// triangles. Preserve the original solid distant hulls.
const budgets={car:[1044,250],compact:[920,250],tourer:[1044,250],coupe:[920,250],van:[1060,250],
  cockpit:[572,206],lift:[572,206],runabout:[404,148],launch:[400,156]};
const forms=Object.keys(budgets);
const legal=new Set(Object.values(ink));
function setup(t){
  const resources=new Set();
  const fleet=createVehicleFleet(T,value=>{resources.add(value);return value;});
  t.after(()=>{for(const resource of resources)resource.dispose();});
  return {fleet,resources};
}

test('the Comma 4 roof, rear glass, deck, tail splits and plate survive the depth lift',t=>{
  const {fleet}=setup(t),path=Object.values(commaMarker);
  assert.equal(path.length,14);
  assert.equal(path.flat().length,70);
  // Hash the ordered native coordinate arrays independently of the MAX colors.
  assert.equal(createHash('sha256').update(JSON.stringify(path)).digest('hex'),
    '88b68575e6796d139c9641bc239da2caabfedcd3f057ad374727d4b79173b05f');
  const [hull,pane,distant]=fleet.create('car').children;
  for(const group of [[hull,pane],[distant]]){
    const points=[];
    for(const mesh of group){
      const p=mesh.geometry.attributes.position;
      for(let i=0;i<p.count;i++){
        const x=p.getX(i)/1.16,y=p.getY(i)/1.16,z=p.getZ(i)/1.16;
        points.push([x,13.4+.455*z-Math.sqrt(1-.455**2)*y]);
      }
    }
    for(const key of ['roof','windshield','backlight','reflection','left','right','deck','bar','tailL','tailR','plate']){
      for(const [x,v] of commaMarker[key]){
        assert.ok(points.some(([a,b])=>Math.hypot(x-a,v-b)<.00001),key+' '+x+','+v);
      }
    }
    const size=group[0].geometry.boundingBox.getSize(new T.Vector3());
    assert.ok(size.z>2*size.x && size.x>size.y && size.y>29);
    assert.equal(group[0].geometry.boundingBox.min.y,0);
  }
});

test('both airborne forms reuse the car cutouts and keep independent rider and rotor transforms',t=>{
  const {fleet,resources}=setup(t);
  assert.equal(resources.size,0);
  assert.equal(fleet.create('unknown'),undefined);
  const car=fleet.create('car'),glass=car.children[1].geometry.attributes.position;
  for(const form of ['lift','cockpit']){
    const a=fleet.create(form),count=resources.size,b=fleet.create(form);
    assert.equal(resources.size,count);
    assert.notEqual(a,b);
    for(const [i,m] of a.children.entries()){
      assert.equal(m.geometry,b.children[i].geometry);
      assert.equal(m.material,b.children[i].material);
      assert.ok(resources.has(m.geometry) && resources.has(m.material));
    }
    assert.equal(a.userData.enamelAccent,form==='lift'?ink.purple:ink.cyan);
    const [,pane,,main,tail]=a.children;
    const pt=pane.geometry.attributes.position;
    const lift=form==='lift';
    // Both forms share the original canopy. The last four quads are now
    // fitted to each airframe's own doors, below the canopy.
    assert.equal(pt.count,glass.count);
    for(let i=0;i<pt.count-16;i++){
      const x=glass.getX(i)/1.16,y=glass.getY(i)/1.16,z=glass.getZ(i)/1.16;
      assert.ok(Math.abs(pt.getX(i)+x*(lift?1.1:1.18))<.00001);
      assert.ok(Math.abs(pt.getY(i)-((lift?41:44)+(y-28)*2.48))<.00001);
      assert.ok(Math.abs(pt.getZ(i)+(z+1)*(lift?.73:.84))<.00001);
    }
    assert.deepEqual(main.position.toArray(),[0,lift?63:66,0]);
    const box=new T.Box3().setFromObject(a);
    assert.ok(box.min.y<0 && box.max.y>60);
    const pilot=new T.Group();
    pilot.position.set(201,63,40);pilot.add(a);
    fleet.pose(a,{heading:Math.PI/2,elapsed:3});pilot.updateMatrixWorld(true);
    assert.deepEqual(a.getWorldPosition(new T.Vector3()).toArray(),pilot.position.toArray());
    assert.equal(a.rotation.y,Math.PI/2);
    assert.equal(main.rotation.y,Math.PI/4);
    assert.equal(tail.rotation.x,Math.PI/2);
    assert.equal(b.children[3].rotation.y,0);
    fleet.pose(a,{heading:-1,elapsed:27});
    assert.equal(main.rotation.y,Math.PI/4);
    assert.equal(a.rotation.y,-1);
  }
});

test('each vehicle face has one named ink with no maps or UVs at any distance',t=>{
  const {fleet,resources}=setup(t);
  const seen=new Set(),points=[new T.Vector3(),new T.Vector3(),new T.Vector3()];
  const c=new T.Color(),triangle=new T.Triangle(...points);
  const face=vehicleSurface(T,x=>x);
  assert.throws(()=>face.face([[0,0,0],[1,0,0],[0,1,0]],0x123456,[0,0,1]),/Unregistered/);
  for(const form of forms){
    const model=fleet.create(form),[hull,pane,distant]=model.children;
    assert.equal(hull.material.transparent,false);
    assert.equal(pane.material.transparent,true);assert.equal(pane.material.depthWrite,false);
    assert.equal(pane.material.opacity,.52);assert.equal(pane.glassLod.length,9);
    for(const m of model.children){
      const {geometry:g,material:paint}=m;
      assert.equal(paint.blending,m===pane?T.NormalBlending:T.NoBlending);
      assert.equal(paint.toneMapped,false);assert.equal(paint.fog,false);
      assert.equal(paint.color.getHex(),ink.wire);
      assert.deepEqual(Object.keys(g.attributes).sort(),['color','position']);
      assert.equal(paint.map,null);assert.equal(paint.alphaMap,null);
      assert.equal(paint.transparent,m===pane);
      const positions=g.attributes.position,indices=g.index.array;
      assert.ok(positions.array.every(Number.isFinite));
      for(let i=0;i<indices.length;i+=3){
        const colors=points.map((p,j)=>{
          const index=indices[i+j];
          p.fromBufferAttribute(positions,index);
          return c.fromBufferAttribute(g.attributes.color,index).getHex();
        });
        assert.ok(triangle.getArea()>.000001,'nondegenerate '+form+' triangle '+i/3);
        assert.equal(new Set(colors).size,1,'constant face ink');
        assert.ok(legal.has(colors[0]));seen.add(colors[0]);
      }
    }
    assert.equal(hull.material,distant.material);
    assert.ok(![...resources].some(value=>value.isTexture));
    for(const level of pane.glassLod)assert.ok(!Object.values(level).some(v=>v?.isTexture));
    for(let step=0;step<=8;step++){
      selectGlass(pane,12+step,12,20);
      assert.deepEqual([hull.visible,pane.visible,distant.visible],[step!==8,step!==8,step===8]);
      const active=model.children.filter(m=>m.visible);
      const total=active.reduce((sum,m)=>sum+m.geometry.index.count/3,0);
      assert.equal(active.length,(step===8?1:2)+(form==='lift'||form==='cockpit'?2:0));
      assert.equal(total,budgets[form][step===8?1:0]);
      if(step===8)continue;
      assert.equal(pane.material,pane.glassLod[step]);
      assert.equal(pane.material.transparent,true);
      assert.equal(pane.material.blending,T.NormalBlending);
      assert.equal(pane.material.depthTest,true);
      assert.equal(pane.material.depthWrite,false);
      assert.equal(pane.material.opacity,.52+.48*step/8);
      assert.equal(pane.material.onBeforeCompile,T.Material.prototype.onBeforeCompile);
    }
    selectGlass(pane,0,12,20);
    assert.ok(!distant.visible && pane.visible && hull.visible);
  }
  assert.deepEqual(seen,new Set([ink.ambient,ink.blue,ink.cave,ink.cyan,ink.green,ink.purple,ink.red,ink.wire]));
});

test('real cuts in the door leaves, pulls, wheels and lamp sockets survive on both flanks',t=>{
  const {fleet}=setup(t),[car,,distant]=fleet.create('car').children;
  // Interrogate the actual indexed surfaces at design coordinates.
  function probe(mesh,origin,axis,scale=1){
    const ray=new T.Raycaster(new T.Vector3(...origin).multiplyScalar(scale),new T.Vector3(...axis));
    const [hit]=ray.intersectObject(mesh);
    assert.ok(hit,origin.join(','));
    const color=new T.Color().fromBufferAttribute(mesh.geometry.attributes.color,hit.face.a).getHex();
    return {...hit.point.multiplyScalar(1/scale),color};
  }
  for(const s of [-1,1]){
    const side=(y,z,m=car)=>probe(m,[s*35,y,z],[-s,0,0],1.16);
    const width=(y,z)=>18+3*(23.4+.455*z-Math.sqrt(1-.455**2)*y)/28;
    const relief=(y,z,m=car)=>s*side(y,z,m).x-width(y,z);
    for(const z of [-9,8]){
      const skin=relief(12,z),pocket=relief(14,z);
      assert.ok(skin>.18 && pocket<-.66 && skin-pocket>.85);
      assert.equal(side(14,z).color,ink.cave);
      assert.equal(side(14,z,distant).color,ink.wire);
      assert.ok(Math.abs(relief(14,z,distant))<.0001);
    }
    assert.ok(relief(10.5,-5.44)<-.4,'door gap');
    assert.ok(s*(side(11.4,-31).x-side(7.5,-31).x)>.93,'hub sunk inside rim');
    const front=y=>probe(car,[s*7.5,y,-71],[0,0,1],1.16);
    assert.equal(front(10).color,ink.wire);
    assert.ok(front(9.1).z-front(10).z>.32,'socket behind lens');
    assert.ok(front(10).z-front(12).z>.4,'lens behind brow');
    const aft=probe(car,[s*10,19,65],[0,0,-1],1.16);
    assert.equal(aft.color,ink.red);
    assert.ok(Math.abs(aft.z-36.75)<.001,'recessed stop lamp');
    const air=fleet.create('cockpit').children[0];
    const airSide=z=>probe(air,[35*s,9,z],[-s,0,0]);
    // The leading half is glass. The solid stile still holds the pull.
    assert.ok(s*(airSide(3).x-airSide(5).x)>.85);
    const nose=y=>probe(air,[8*s,y,65],[0,0,-1]);
    assert.equal(nose(9).color,ink.wire);
    assert.ok(nose(9).z>nose(7.5).z+.4 && nose(9).z<nose(11).z-.4);
  }
});

test('the new wheelbases and two hulls share templates and retain individual poses',t=>{
  const {fleet,resources}=setup(t);
  const sizes={};
  for(const form of forms){
    const first=fleet.create(form),count=resources.size,second=fleet.create(form);
    assert.equal(resources.size,count);
    assert.equal(first.children[0].geometry,second.children[0].geometry);
    assert.equal(first.userData.residentVehicle,form);
    const small=['compact','tourer','launch','runabout','coupe','van'].includes(form);
    assert.equal(passengerScale(form),small?.5:1);
    sizes[form]=first.children[0].geometry.boundingBox.getSize(new T.Vector3());
    fleet.pose(first,{heading:.73,elapsed:8});
    assert.equal(first.rotation.y,.73);assert.equal(second.rotation.y,0);
    if(small)assert.equal(first.children.length,3);
  }
  assert.equal(passengerScale(undefined),1);
  assert.ok(sizes.compact.z+15<sizes.car.z && sizes.car.z+20<sizes.tourer.z);
  assert.ok(sizes.tourer.y<sizes.compact.y && sizes.tourer.x>sizes.car.x);
  assert.ok(sizes.runabout.z+32<sizes.launch.z && sizes.runabout.y<sizes.launch.y);
  const [,screen,far]=fleet.create('runabout').children;
  assert.equal(screen.material.side,T.DoubleSide);
  assert.equal(far.material.side,T.FrontSide);
  // Trace every open screen triangle from both sides, just off the pane.
  // The far material itself stays single-sided, with no extra mesh.
  const {index,attributes}=screen.geometry;
  let screens=0;
  for(let i=0;i<index.count;i+=3){
    if(new T.Color().fromBufferAttribute(attributes.color,index.getX(i)).getHex()===ink.purple)continue;
    screens++;
    const vertices=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(attributes.position,index.getX(i+j)));
    const tri=new T.Triangle(...vertices),center=tri.getMidpoint(new T.Vector3());
    for(const sign of [1,-1]){
      const towards=tri.getNormal(new T.Vector3()).multiplyScalar(sign);
      const ray=new T.Raycaster(center.clone().addScaledVector(towards,-.05),towards,0,.06);
      const [hit]=ray.intersectObject(far);
      assert.ok(hit && hit.point.distanceTo(center)<.00001,'screen missing at range');
      const painted=new T.Color().fromBufferAttribute(far.geometry.attributes.color,hit.face.a);
      assert.equal(painted.getHex(),new T.Color().fromBufferAttribute(attributes.color,index.getX(i)).getHex());
    }
  }
  assert.equal(screens,4);
  assert.equal(fleet.create('launch').children[1].material.side,T.FrontSide);
});

test('the nine bodies have mirrored colored openings with no opaque plate over the pane',t=>{
  const {fleet}=setup(t);
  for(const form of forms){
    const model=fleet.create(form),[hull,pane]=model.children;
    const {index,attributes}=pane.geometry;
    const counts=[0,0];
    for(let i=0;i<index.count;i+=3){
      if(new T.Color().fromBufferAttribute(attributes.color,index.getX(i)).getHex()!==model.userData.enamelAccent)continue;
      const pts=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(attributes.position,index.getX(i+j)));
      const tri=new T.Triangle(...pts),normal=tri.getNormal(new T.Vector3());
      if(Math.abs(normal.x)<.5)continue; // Exclude the original rear reflection.
      const center=tri.getMidpoint(new T.Vector3());
      assert.ok(normal.x*center.x>0,form);
      counts[Number(center.x>0)]++;
      const ray=new T.Raycaster(center.clone().addScaledVector(normal,2),normal.clone().negate(),0,2);
      assert.equal(ray.intersectObject(hull).length,0,form+' blocked panel '+i/3);
    }
    const perSide=['runabout','launch'].includes(form)?6:['compact','coupe'].includes(form)?2:4;
    assert.deepEqual(counts,[perSide,perSide],form);
  }
});

test('Canvas retains both glass layers, clips at solid depth and blends each shared edge once',t=>{
  const old=globalThis.Path2D;
  t.after(()=>{if(old)globalThis.Path2D=old;else delete globalThis.Path2D;});
  globalThis.Path2D=class {
    cells=[];
    rect(x,y,w,h){assert.equal(h,1);for(let j=0;j<w;j++)this.cells.push(x+j+200*y);}
  };
  const raster=createVehicleRaster();
  const quad=(left,right,d,opacity=1)=>{
    const a={x:left,y:0,d},b={x:right,y:0,d},c={x:right,y:4,d},e={x:left,y:4,d};
    return [[a,b,c],[a,e,c]].map(([p,q,r])=>({p,q,r,d,vehicleGlass:opacity<1,opacity}));
  };
  for(const reverse of [false,true]){
    // A square puts sample centres exactly on the shared diagonal.
    const sheet=quad(0,4,3,.52);
    if(reverse)sheet.reverse();
    raster.resolve(sheet,0,4,4,1,1);
    const cells=sheet.flatMap(face=>face.vehicleRuns.cells);
    assert.equal(cells.length,16);
    assert.equal(new Set(cells).size,16);
    // Both panes span the 192 pixel tile boundary. The middle rib hides
    // only the rear pane. The front post occludes both.
    const queue=[...quad(0,200,9),...quad(0,200,7,.52),...quad(190,194,5),...quad(0,200,3,.52),...quad(199,200,2)];
    if(reverse)queue.reverse();
    raster.resolve(queue,0,200,4,1,1);
    const hits=Array.from({length:800},()=>[]);
    for(const face of queue.sort((a,b)=>b.d-a.d))for(const k of face.vehicleRuns.cells)hits[k].push([face.d,face.opacity]);
    for(const [k,cell] of hits.entries()){
      const x=k%200;
      assert.deepEqual(cell,x===199?[[2,1]]:x>=190&&x<194?[[5,1],[3,.52]]:[[9,1],[7,.52],[3,.52]]);
    }
  }
});

test('the focused shell can move in front of a verified receding deck, keeping nearer obstacles',()=>{
  const point=(x,y,d)=>({x,y,d});
  const deck={p:point(0,0,220),q:point(200,0,90),r:point(0,200,90),d:400/3,
    item:{object:{userData:{staticGround:true,surveySurface:true}}}};
  const roof=()=>({p:point(5,8,140),q:point(22,8,145),r:point(5,20,138),d:141});
  const complete=roof(),wall=roof(),blocked=roof(),through=roof(),masked=roof();
  positionSeat([deck,complete],1);
  assert.equal(complete.d,deck.d);
  assert.equal(complete.p.d,140);
  positionSeat([{...deck,item:{}},wall],1);
  positionSeat([deck,{d:137,point:{x:10,y:10}},blocked],2);
  through.q=point(180,8,145);
  positionSeat([deck,through],1);
  positionSeat([{...deck,masks:[{}]},masked],1);
  for(const f of [wall,blocked,through,masked])assert.equal(f.d,141);
});

test('View Car shows the whole adjacent body only on the clear side of a wall',()=>{
  const plate={id:'deck',minX:-640,maxX:640,minZ:-640,maxZ:640,floor:0,thickness:12};
  const state={actor:{x:0,y:0,z:0,grounded:true,lookX:0,lookZ:-1024}};
  const car={x:48,y:0,z:0,grounded:true},lens={target:car};
  state.drivingBodies={car,bearing:0};
  const floor=(solids=[])=>({space:{radius:16,plates:[plate],solids}});
  state.map=floor();
  assert.equal(focusedCar(state,null),false);
  assert.equal(focusedCar(state,lens),true);
  car.x=80;assert.equal(focusedCar(state,lens),false);
  car.x=48;car.z=8;assert.equal(focusedCar(state,lens),false);car.z=0;
  const wall={x:24,z:0,halfWidth:1,halfDepth:64,top:-64,bottom:0};
  state.map=floor([wall]);
  assert.equal(focusedCar(state,lens),false);
  state.map=floor([{...wall,z:-32,halfDepth:4}]);
  assert.equal(focusedCar(state,lens),false);
  state.drivingBodies.mounted=true;
  assert.equal(focusedCar(state,null),true);
});
