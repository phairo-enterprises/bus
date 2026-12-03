import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlateGame} from '../plate/plate-runtime.js';
import {BASIS_SCALE, MOVEMENT_COMPONENTS, PLATE_SCALE, compileMovement, gravyReplayPlan, spawnPlateBody, stepPlateBody} from '../plate/plate-movement.js';
import {plateFloorAtFixed} from '../plate/tectonic-plates.js';

function startOn(id, clearance=0) {
  const game=createPlateGame(null,{cameraBasis:()=>({rightX:BASIS_SCALE,rightZ:0})});
  const {map}=game.start({mode:'play'});
  const plate=map.space.plates.find(p=>p.id===id);
  const x=(plate.minX+plate.maxX)/2, z=(plate.minZ+plate.maxZ)/2;
  const top=(x,z)=>plateFloorAtFixed(plate,x*PLATE_SCALE,z*PLATE_SCALE,PLATE_SCALE)/PLATE_SCALE;
  assert.ok(game.placeActor({x,y:top(x,z)-clearance,z},{arrival:true}));
  assert.equal(game.getState().actor.grounded,clearance===0);
  function advance(ticks=1) {
    game.step(ticks);
    return game.getState().actor;
  }
  return {game,advance,top,map};
}

for (const [plate,axis,sign] of [['east-climb','x',-1],['north-climb','z',1],['quarry-descent','x',-1]]) {
  test('holding the clutch starts a stationary ball downhill on '+plate,()=>{
    const {game,advance,top}=startOn(plate);
    const cross=axis==='x'?'z':'x';
    const start=game.getState().actor;
    assert.equal(advance(20)[axis],start[axis]);
    game.press('clutch',true);
    const early=advance(6);
    assert.ok((early[axis]-start[axis])*sign>0);
    const later=advance(12);
    assert.ok(later['v'+axis]*sign>early['v'+axis]*sign);
    assert.equal(later[cross],start[cross]);
    assert.ok(later.y>start.y && later.grounded);
    assert.equal(later.y,top(later.x,later.z));
    assert.ok(Number.isSafeInteger(later[axis]*PLATE_SCALE));
  });
}

test('a solid sphere on the lower basin follows both components of its downhill acceleration',()=>{
  const id='basin-panel-3-3';
  const {game,advance,map,top}=startOn(id);
  const plate=map.space.plates.find(p=>p.id===id);
  const start=game.getState().actor;
  assert.ok(start.y>map.space.gravityFluid.bottom);
  const gx=plate.gradeX/(plate.maxX-plate.minX),gz=plate.gradeZ/(plate.maxZ-plate.minZ);
  const gravity=compileMovement(MOVEMENT_COMPONENTS.gravy).gravity/PLATE_SCALE;
  const ticks=16;
  const factor=(5/7)*gravity*ticks/(1+gx*gx+gz*gz);
  game.press('clutch',true);
  const rolled=advance(ticks);
  // The terrain grade and the resulting velocities are independently quantized.
  const tolerance=(1+gravity*ticks)/PLATE_SCALE;
  assert.ok(rolled.grounded && gx!==0 && gz!==0);
  assert.equal(rolled.y,top(rolled.x,rolled.z));
  assert.ok(Math.abs(rolled.vx-factor*gx)<tolerance);
  assert.ok(Math.abs(rolled.vz-factor*gz)<tolerance);
});

test('an uphill jump on a compound basin grade carries the full rise and renews at the approached rim',()=>{
  const id='basin-panel-1-1', {map}=startOn(id);
  const p=map.space.plates.find(plate=>plate.id===id),scale=PLATE_SCALE;
  const cx=Math.round((p.minX+p.maxX)*scale/2),cz=Math.round((p.minZ+p.maxZ)*scale/2);
  const plan=gravyReplayPlan(13),skills={groundJump:true,airJump:true};
  for(const [keys,rim] of [[{left:true},'x'],[{left:true,forward:true},'x'],[{left:true,forward:true},'z']]){
    const body=spawnPlateBody(cx/scale,plateFloorAtFixed(p,cx,cz,scale)/scale,map);
    body.z=cz;body.grounded=true;
    const step=input=>stepPlateBody(body,input,plan,map,map.space.width*scale,skills);
    for(let i=0;i<300;i++)step(keys);
    // Put the warmed running stride one and a half steps from the open rim.
    body.x=rim==='x'?p.minX*scale+Math.floor(3*Math.abs(body.vx)/2):cx;
    body.z=rim==='z'?p.minZ*scale+Math.floor(3*Math.abs(body.vz)/2):cz;
    body.y=plateFloorAtFixed(p,body.x,body.z,scale);
    const initialY=body.y;
    step({...keys,jump:true});
    const rise=plateFloorAtFixed(p,body.x,body.z,scale)-initialY;
    assert.ok(rise<0 && !body.grounded);
    assert.ok(Math.abs(body.vy-(-plan.leap+plan.gravity+rise))<=2);
    assert.equal(body.pendingLip?.axis,rim);
    step(keys);
    assert.ok(body[rim]<p[rim==='x'?'minX':'minZ']*scale && body.lipJump);
  }
});

test('momentum persists across a level deck until both the script and the player release the clutch',()=>{
  const {game,advance}=startOn('east-mesa');
  game.press('right',true);
  assert.ok(advance(90).vx>0);
  game.setClutchForced(true);
  game.press('right',false);
  const forced=advance(10);
  assert.ok(forced.clutch && forced.clutchForced && forced.vx>0);
  game.press('clutch',true);
  game.setClutchForced(false);
  const held=advance(20);
  assert.equal(held.clutch,true);
  assert.equal(held.clutchForced,false);
  assert.equal(held.vx,forced.vx);
  assert.equal(held.x-forced.x,20*forced.vx);
  game.setClutchForced(true);
  game.press('clutch',false);
  assert.equal(advance(8).vx,forced.vx);
  game.setClutchForced(false);
  const stopped=advance(120);
  assert.equal(stopped.clutch,false);
  assert.equal(stopped.vx,0);
  assert.equal(advance(12).x,stopped.x);
});

test('an uphill roll spends its approach speed, reverses, and follows the same surface back downhill',()=>{
  const {game,advance,top}=startOn('east-climb');
  game.press('right',true);
  const approach=advance(90);
  assert.ok(approach.vx>0);
  game.press('right',false);
  game.press('clutch',true);
  const first=advance();
  assert.ok(first.x>approach.x);
  let turned=first;
  for(let i=0;i<240 && turned.vx>=0;i++) {
    const next=advance();
    assert.ok(next.grounded && next.vx<=turned.vx);
    assert.equal(next.y,top(next.x,next.z));
    turned=next;
  }
  assert.ok(turned.vx<0);
  const down=advance(12);
  assert.ok(down.x<turned.x && down.y>turned.y && down.vx<turned.vx);
});

test('the east-climb roll crosses onto the flat approach without bouncing or losing momentum',()=>{
  const {game,advance,top,map}=startOn('east-climb');
  const approach=map.space.plates.find(p=>p.id==='east-approach');
  const {z}=game.getState().actor, x=approach.maxX+12;
  game.placeActor({x,y:top(x,z),z},{arrival:true});
  game.press('clutch',true);
  let actor=game.getState().actor;
  for(let i=0;i<240 && actor.x>=approach.maxX;i++) {
    actor=advance();
    assert.ok(actor.grounded);
  }
  assert.ok(actor.x<approach.maxX && actor.vx<0);
  assert.equal(actor.y,approach.floor);
  const flat=advance(8);
  assert.equal(flat.vx,actor.vx);
  assert.equal(flat.y,approach.floor);
  assert.ok(flat.grounded && flat.x<actor.x);
});

test('a ball dropped above a slope starts rolling only after the feet meet the slope',()=>{
  const {game,advance,top}=startOn('north-climb',16);
  game.press('clutch',true);
  const start=game.getState().actor;
  let landed=start;
  for(let i=0;i<240 && !landed.grounded;i++) {
    landed=advance();
    assert.equal(landed.z,start.z);
    assert.equal(landed.vz,0);
  }
  assert.ok(landed.grounded && landed.y>start.y);
  assert.equal(landed.y,top(landed.x,landed.z));
  const down=advance(18);
  assert.ok(down.grounded && down.z>landed.z);
});

test('releasing the brakes on a grade only produces downhill acceleration while gravity is present',()=>{
  const {game,advance}=startOn('north-climb');
  game.setCourtyardGravity(false);
  game.press('clutch',true);
  const start=game.getState().actor;
  const weightless=advance(24);
  assert.ok(weightless.clutch && weightless.grounded);
  assert.equal(weightless.z,start.z);
  game.setCourtyardGravity(true);
  const down=advance(12);
  assert.ok(down.grounded && down.z>start.z);
});

test('a rolling jump carries horizontal momentum through the ordinary rising-jump arc',()=>{
  function jump(clutch) {
    const {game,advance}=startOn('east-mesa');
    game.press('right',true);
    const start=advance(60);
    game.press('right',false);
    game.press('clutch',clutch);
    const heights=[];
    let actor=start;
    for(let tick=0;tick<240;tick++) {
      game.press('jump',tick===0 || tick===16);
      actor=advance();
      heights.push(actor.y);
      if(actor.grounded)break;
    }
    assert.ok(actor.grounded && actor.y===start.y && heights.length>16);
    return {heights,distance:actor.x-start.x};
  }
  const braked=jump(false),rolling=jump(true);
  assert.deepEqual(rolling.heights,braked.heights);
  assert.ok(rolling.distance>braked.distance);
});

test('revision 12 replays retain their original movement on the same authored grade',()=>{
  const {game,map}=startOn('east-climb');
  const {x,y,z}=game.getState().actor;
  const source=spawnPlateBody(x,y,map);
  source.z=z*PLATE_SCALE;
  source.grounded=true;
  const before={...source};
  const plan=gravyReplayPlan(12);
  for(let i=0;i<60;i++)stepPlateBody(source,{clutch:true},plan,map,map.space.width*PLATE_SCALE);
  assert.deepEqual([source.x,source.y,source.z],[before.x,before.y,before.z]);
  assert.equal(source.grounded,true);
});
