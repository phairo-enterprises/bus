import test from 'node:test';
import assert from 'node:assert/strict';
import {hollowSoulLocations,hollowSoulLinks} from '../plate/hollow-soul-atlas.js';
import {hollowSoulPlaceAt,hollowSoulWorldPlates} from '../plate/hollow-soul-world.js';
import {supportBelow,platesAtFixed} from '../plate/tectonic-plates.js';
import {worldSpace} from '../plate/world-landmarks.js';
import {BASIS_SCALE,PLATE_SCALE,MOVEMENT_COMPONENTS,compileMovement,spawnPlateBody,stepPlateBody} from '../plate/plate-movement.js';

test('the complete Hollow Soul register is physically connected and every named space has a clear floor',()=>{
  const anchor={x:-4000,y:430,z:5400},plates=hollowSoulWorldPlates(anchor),map={space:{plates}};
  const regions=hollowSoulLocations.filter(site=>!site.id.startsWith('PORT_'));
  assert.equal(regions.length,36);
  assert.equal(regions.reduce((n,site)=>n+site.spaces.length,0),108);
  assert.equal(hollowSoulLocations.length-regions.length,3);
  assert.equal(new Set(plates.map(p=>p.id)).size,plates.length);
  const pending=['C0'],seen=new Set(pending);
  while(pending.length){
    const id=pending.pop();
    for(const edge of hollowSoulLinks){
      if(!edge.includes(id))continue;
      const neighbor=edge.find(other=>other!==id);
      if(!seen.has(neighbor)){seen.add(neighbor);pending.push(neighbor);}
    }
  }
  assert.equal(seen.size,hollowSoulLocations.length);
  for(const site of hollowSoulLocations){
    for(const [index,[name]] of site.spaces.entries()){
      const floor=plates.find(p=>p.id==='hollow-'+site.id+'-'+index);
      const x=(floor.minX+floor.maxX)/2,z=(floor.minZ+floor.maxZ)/2;
      assert.ok(hollowSoulPlaceAt(anchor,x,z).includes(name),site.id+' '+name);
      assert.equal(supportBelow(map,{x,z,y:anchor.y})?.id,floor.id);
      for(const p of platesAtFixed(map,x,z,1))assert.ok(p.floor>=anchor.y || p.floor+p.thickness<=anchor.y-32,
        name+' must clear the standing body');
      assert.ok(plates.some(p=>p.id.startsWith(floor.id+'-prop-')),name);
    }
  }
  const centers=new Map(hollowSoulLocations.map(s=>[s.id,[anchor.x+Math.round(s.column*820),anchor.z+Math.round(s.row*665)]]));
  for(const [a,b] of hollowSoulLinks){
    const [x,z]=centers.get(a),[xx,zz]=centers.get(b);
    for(const [sx,sz,ex,ez] of [[x,z,xx,z],[xx,z,xx,zz]]){
      const checks=Math.ceil(Math.hypot(ex-sx,ez-sz)/12)||1;
      for(let i=0;i<=checks;i++){
        const point=supportBelow(map,{x:Math.round(sx+(ex-sx)*i/checks),z:Math.round(sz+(ez-sz)*i/checks),y:anchor.y});
        assert.ok(point,a+' to '+b+' contains a break');
      }
    }
  }
});

test('World’s Fastest walking inputs cross Kilnreach, leave by its exterior bike apron and walk back without jumping',()=>{
  const anchor={x:-4000,y:430,z:5400},map={platforms:[],space:{...worldSpace,spawnZ:anchor.z}};
  const body=spawnPlateBody(anchor.x+170,anchor.y,map),plan=compileMovement(MOVEMENT_COMPONENTS.gravy);
  const basis={rightX:BASIS_SCALE,rightZ:0},places=[];
  let tick=0;
  function walk(input,until){
    for(let i=0;i<1200;i++){
      stepPlateBody(body,input,plan,map,worldSpace.width*PLATE_SCALE,false,basis,tick++);
      const place=hollowSoulPlaceAt(anchor,body.x/PLATE_SCALE,body.z/PLATE_SCALE);
      if(place && place!==places.at(-1))places.push(place);
      if(place===until)return;
    }
    assert.fail('Could not walk to '+until);
  }
  walk({left:true},'Kilnreach Road Apron');
  walk({right:true},'Kilnreach · Public cistern');
  assert.deepEqual(places,[
    'Kilnreach · Public cistern','Kilnreach · Kiln League','Kilnreach · Packing yard','Kilnreach · Kiln street',
    'Kilnreach Road Apron','Kilnreach · Kiln street','Kilnreach · Packing yard','Kilnreach · Kiln League','Kilnreach · Public cistern'
  ]);
});
