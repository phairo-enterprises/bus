import {recordedRunner} from '../plate/archived-runner.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {compileMovement,MOVEMENT_COMPONENTS,PLATE_SCALE,spawnPlateBody} from '../plate/plate-movement.js';
import {consumeFurnitureStep,furnitureFoundation,furnitureRoute,moveFurniture,stepFurnitureCarrier}
  from '../plate/furniture-movement.js';
import {createFurnitureEconomy} from '../plate/furniture-economy.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldSandbox} from '../plate/world-sandbox.js';

const scale=PLATE_SCALE,runner=recordedRunner;
function scenario(){
  const slab={id:'housing-yard',minX:-150,maxX:150,minZ:-150,maxZ:150,floor:100,thickness:10};
  const map={platforms:[],space:{plates:[slab],floor:100,spawnZ:0,radius:4,solids:[]}};
  const item={id:'bed',plateId:'bed-plate',x:0,z:0,plateX:0,plateZ:0,
    delivery:{carrierId:'courier',dock:{x:0,z:8},x:0,z:16}};
  const legs=[];
  const economy={
    item:id=>id===item.id ? item : null,
    haul(itemId,carrierId,leg,from,to,proof){
      assert.equal(consumeFurnitureStep(proof,{itemId,carrierId,leg,from,to}),true);
      assert.equal(consumeFurnitureStep(proof,{itemId,carrierId,leg,from,to}),false);
      if(leg==='plate'){
        item.plateX=to.x;item.plateZ=to.z;
        item.x+=to.x-from.x;item.z+=to.z-from.z;
      }else{item.x=to.x;item.z=to.z;}
      legs.push(leg);return true;
    }
  };
  const body=spawnPlateBody(0,100,map);
  const step=(input)=>stepFurnitureCarrier(body,input,runner,map,150*scale,false,null);
  const move=sample=>moveFurniture(economy,item.id,'courier',sample);
  return {map,body,item,legs,economy,move,step};
}

test('actual depth-axis steps carry a plate, then unload its contents onto the exact destination',()=>{
  const {map,move,step,item,legs}=scenario();
  for(let i=0;i<12 && furnitureRoute(item);i++)assert.equal(move(step({backward:true})),true);
  assert.equal(furnitureRoute(item),null);
  assert.deepEqual([item.plateX,item.plateZ,item.x,item.z],[0,8,0,16]);
  assert.equal(legs[0],'plate');
  assert.equal(legs.at(-1),'furniture');
  const foundation=furnitureFoundation(item,map);
  assert.deepEqual([foundation.id,foundation.floor,foundation.minZ,foundation.maxZ],['bed-plate',100,0,16]);
});

test('warps, pasted poses, forged steps, duplicate samples and distant carriers cannot credit a load',()=>{
  const {map,body,item,economy,move,step}=scenario();
  assert.equal(move({}),false);
  const wrong=step({right:true});
  assert.equal(moveFurniture(economy,item.id,'someone-else',wrong),false);
  const edited=step({right:true});
  body.z+=scale;
  assert.equal(move(edited),false);
  const stale=step({left:true}),current=step({left:true});
  assert.equal(move(stale),false);
  assert.equal(move(current),true);
  assert.equal(move(current),false);
  const before={x:item.plateX,z:item.plateZ};
  assert.equal(move(step({teleport:true,right:true})),false);
  assert.equal(move(step({right:true})),false);
  assert.deepEqual({x:item.plateX,z:item.plateZ},before);
  assert.equal(furnitureFoundation(item,{...map,space:{plates:[]}}),null);
});

test('diagonal unloading keeps a completed axis aligned and a deliberate detour can move it again',()=>{
  const {move,step,item}=scenario();
  assert.ok(move(step({backward:true,right:true})));
  assert.equal(item.plateX,0);
  assert.ok(item.plateZ>0);
  assert.ok(move(step({right:true})));
  assert.ok(item.plateX>0);
});

test('an offset load stops at a solid or an unsupported edge even if the carrier can pass',()=>{
  for(const obstacle of ['solid','edge']){
    const {map,body,item,move,step}=scenario();
    body.z=-16*scale;
    if(obstacle==='solid')map.space.solids=[{x:11,z:4,halfWidth:2,halfDepth:2,top:80}];
    else map.space.plates=[{...map.space.plates[0],maxX:9}];
    // The first pixel is clear; the second would put the plate over the edge or cabinet.
    move(step({right:true}));
    assert.ok(item.plateX<=1);
    assert.equal(move(step({right:true})),false);
    assert.ok(body.x>4*scale);
  }
});

test('the courtyard control moves an ordered load and settles title, custody and credits',()=>{
  const economy=createFurnitureEconomy();
  for(const id of ['seller','courier','buyer'])economy.enroll(id);
  assert.ok(economy.license('seller'));
  const game=createPlateGame(null,{isHaulingFurniture:()=>true,cameraBasis:()=>({rightX:1024,rightZ:0}),
    onFurnitureStep:sample=>moveFurniture(economy,'chair','courier',sample)});
  const {actor}=game.start({mode:'play'}),{x,z}=actor;
  assert.ok(economy.build('seller',{id:'chair',plateId:'chair-plate',kind:'chair',x,z}));
  assert.ok(economy.order('chair','seller',{buyerId:'buyer',carrierId:'courier',x:x+26,z,price:3}));
  game.press('right');
  for(let tick=0;tick<600 && !economy.settle('chair');tick++)game.step();
  const delivered=economy.item('chair');
  assert.deepEqual([delivered.plateX,delivered.x,delivered.ownerId,delivered.holderId],[x+18,x+26,'buyer','buyer']);
  assert.deepEqual([economy.account('buyer').credits,economy.account('seller').credits],[7,13]);
  game.destroy();
});

test('a grounded courtyard rider stays on a bot-driven furniture plate through a delivery',()=>{
  const sandbox=createWorldSandbox({}),game=createPlateGame(null,{stepSandbox:sandbox.step});
  game.start({mode:'play'});
  game.step(30);
  const item=sandbox.housing.view().furniture[0];
  assert.ok(item);
  const {plateX:x,plateZ:z,y}=item;
  game.placeActor({x:x+2,y,z:z-3},{arrival:true});
  let moved=item;
  for(let tick=0;tick<180 && !moved.sales;tick++){
    game.step();
    moved=sandbox.housing.view().furniture.find(p=>p.id===item.id);
    const actor=game.getState().actor;
    assert.deepEqual([actor.x,actor.y,actor.z,actor.grounded],[moved.plateX+2,y,moved.plateZ-3,true]);
  }
  assert.ok(moved.plateX>x && moved.sales===1);
  sandbox.housing.destroy();game.destroy();
});
