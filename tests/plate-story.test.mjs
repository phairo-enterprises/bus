import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame, readStoryAbilities} from '../plate/plate-runtime.js';
import {PLATE_MAPS} from '../plate/plate-maps.js';

function play() {
  const game = createPlateGame(null,{maps:PLATE_MAPS});
  game.start({mode:'play'});
  return game;
}
function walkUntil(game, direction, reached) {
  game.press(direction);
  for (let i=0; i<800; i++) {
    game.step();
    if (reached(game.getState())) {
      game.press(direction,false);
      return;
    }
  }
  assert.fail('Destination unreachable on '+game.getState().mapId+' at '+JSON.stringify(game.getState().actor));
}
function usePassage(game, direction, destination) {
  walkUntil(game,direction,s=>s.passage?.to===destination);
  assert.ok(game.interact());
  assert.equal(game.getState().mapId,destination);
}
const jungle='safeside-jungle';
const locations={groundJump:jungle, groundDash:'doomland', airJump:'cartown', airDash:'golden-greens'};
test('the six extra jumps can be collected independently and reset on landing',()=>{
  const game=play(),routes=['infiltration','garden-grows','skyview-isle','open-maze','lost-heartway','cartown'];
  for(const level of routes){
    game.enterMap(level);
    const pickup=game.getState().pickup;
    assert.ok(pickup,level);
    game.placeActor({x:pickup.position[0],y:pickup.position[1],z:0},{arrival:true});
    game.step();
    assert.equal(game.getState().pickup,null);
    assert.equal(game.getState().hasJump,true);
  }
  const abilities={...game.getState().abilities};
  assert.equal(abilities.extraJumps,31);
  assert.equal(abilities.airJump,true);
  game.enterMap('safeside-jungle',{abilities:{...abilities,groundJump:true}});
  const press=()=>{game.press('jump',true);game.step();game.press('jump',false);game.step();};
  press();
  for(let i=0;i<6;i++){
    while(game.getState().actor.vy < -2)game.step();
    const before=game.getState().actor.vy;
    press();
    assert.ok(game.getState().actor.vy<before,i+1);
  }
  const spent=game.getState().actor.vy;
  press();assert.ok(game.getState().actor.vy>spent);
  for(let i=0;i<7000&&!game.getState().actor.grounded;i++)game.step();
  assert.equal(game.getState().actor.grounded,true);
  press();const next=game.getState().actor.vy;press();assert.ok(game.getState().actor.vy<next);
});

function orders(keys) {
  return keys.length ? keys.flatMap(key=>orders(keys.filter(k=>k!==key)).map(rest=>[key,...rest])) : [[]];
}

test('courtyard and cabinet use the Gravy component and preserve the parked avatar',()=>{
  let used;
  const game=createPlateGame(null,{maps:PLATE_MAPS,onDevice:device=>{used=device.id;}});
  const start=game.start();
  assert.equal(start.movement,'gravy');
  game.step(120);
  assert.deepEqual(game.getState().actor,start.actor);
  game.takeControl();
  game.selectDevice('subgame-0');
  assert.ok(game.interact());
  assert.equal(used,'subgame-0');
  const parked=game.getState().actor;
  game.enterMap(jungle,{});
  const fresh=game.getState();
  for (const key of ['jump','dash','teleport']) {game.press(key); game.step(); game.press(key,false);}
  assert.deepEqual(game.getState().actor,fresh.actor);
  assert.equal(game.setMovement('runner'),false);
  walkUntil(game,'right',s=>!s.actor.grounded && s.actor.y>fresh.actor.y);
  game.enterMap('backup-strats');
  assert.deepEqual(game.getState().actor,parked);
});

test('every acquisition order is reachable on foot through story passages',()=>{
  for (const order of orders(Object.keys(locations))) {
    const game=play();
    game.enterMap(jungle,{});
    const earned=[];
    for (const ability of order) {
      const destination=locations[ability];
      if (destination!==jungle) {
        const direction=game.getState().actor.x>500 ? 'left' : 'right';
        usePassage(game,direction,destination);
      }
      walkUntil(game,'right',s=>s.abilities[ability]);
      earned.push(ability);
      assert.deepEqual(Object.keys(game.getState().abilities).filter(k=>game.getState().abilities[k]).sort(),[...earned].sort());
      if (destination!==jungle) usePassage(game,'left',jungle);
    }
    game.enterMap('backup-strats');
    assert.ok(game.getState().hasJump && game.getState().hasDash);
    game.enterMap('dev-spiral');
    assert.deepEqual(Object.values(game.getState().abilities),[true,true,true,true]);
  }
});

test('loading a file replaces its inventory and migrates the old earned Dash',()=>{
  const game=play();
  const blue={map:'doomland',hasDash:true};
  assert.deepEqual(readStoryAbilities(blue),{groundJump:false,airJump:false,groundDash:true,airDash:false});
  game.enterMap(blue.map,blue);
  assert.deepEqual(game.getState().abilities,readStoryAbilities(blue));
  game.enterMap('backup-strats');
  assert.equal(game.getState().hasDash,true);
  game.enterMap(jungle,{});
  assert.deepEqual(game.getState().abilities,readStoryAbilities());
  game.enterMap('backup-strats');
  assert.ok(game.setMovement({id:'guest',name:'Guest component',script:[['stride',26],['gravity',3]]}));
  game.enterMap('dev-spiral');
  assert.equal(game.getState().movement,'guest');
  assert.equal(game.getState().race.ranked,false);
});

test('story recruits, independent moves and matching pads survive a file round trip',()=>{
  let tagOpen;
  const game=createPlateGame(null,{maps:PLATE_MAPS,onTagPad:(members,id)=>{tagOpen=[members,id];}});
  game.start({mapId:jungle,mode:'play'});
  // Walk the complete authored lower trail and use its lip to reach Tangy's raised shelf.
  game.press('right');
  let lip=0,landed=false,lastJump=-2;
  for(let i=0;i<1500 && game.getState().recruit;i++){
    const s=game.getState(),a=s.actor;
    if(!lip && a.x>596 && !a.grounded)lip=i;
    let right=!(lip && i>=lip+10 && i<lip+17),left=false,jump=false;
    if(lip && !landed && a.grounded && a.x>=765 && a.x<802){jump=true;landed=true;}
    if(landed && a.x>850 && a.grounded && i>lastJump+1){
      right=a.x<902;left=a.x>934;jump=true;lastJump=i;
    }
    game.press('right',right);game.press('left',left);game.press('jump',jump);game.step();
  }
  assert.ok(game.storyCast().members.tangy);
  assert.equal(game.getState().abilities.groundJump,true);
  assert.equal(game.storyCast().members.tangy.groundJump,false);
  const stand=(pt)=>game.placeActor({x:pt[0],y:pt[1],z:pt[2]??0},{arrival:true});
  stand(game.getState().map.recruit.position);
  assert.ok(game.interact());assert.deepEqual(tagOpen,[['gravy','tangy'],'gravy']);
  assert.ok(game.tagMember('tangy'));assert.equal(game.getState().actor.name,'Tangy Tie');
  assert.equal(game.getState().abilities.groundJump,false);
  assert.equal(game.tagMember('janky'),false);
  assert.ok(game.moveTag());stand([480,425,0]);assert.ok(game.moveTag());
  const pads=game.getState().map.telepads;
  for(const i of [0,5,0]){stand(pads[i].position);game.step();}
  assert.ok(game.interact());
  assert.equal(game.getState().actor.x,pads[5].position[0]);
  for(const [id,member] of [['carton-expeller','spicy'],['core-exchange-labyrinth','dicey'],['severed-land','janky']]){
    game.enterMap(id);stand(game.getState().map.recruit.position);game.step();
    assert.ok(game.tagMember(member));assert.equal(game.getState().castMember,member);
  }
  const saved={cast:game.storyCast()};
  const next=createPlateGame(null,{maps:PLATE_MAPS});
  next.start({mapId:jungle,mode:'play',storyFile:saved});
  assert.equal(next.getState().castMember,'janky');
  assert.deepEqual(next.getState().recruitTagPosition,[480,425,0]);
  assert.equal(next.storyCast().members.gravy.groundJump,true);
  assert.ok(next.getState().activatedPads & 32);
});
