import {DIRECTIONAL_DASH_REVISION} from './plate-movement.js';

const layouts=new WeakMap();
export const CLUTCH_REPLAY_BIT=256;
export const CLUTCH_REPLAY_REVISION=13;

export function gravyGlobs(map) {
  if(map?.campaign!=='Subgame Zero' || !map.exit) return [];
  if(layouts.has(map)) return layouts.get(map);
  const finish=map.platforms.findIndex(([left,y,width])=>
    map.exit[1]===y && map.exit[0]>=left && map.exit[0]<=left+width);
  const globs=map.platforms.slice(0,finish+1).map(([left,top,width],index)=>Object.freeze({
    id:map.id+'/glob/'+(index+1),x:left+Math.floor(width/2),y:top-8
  }));
  layouts.set(map,Object.freeze(globs));
  return globs;
}

// Earlier tapes used the original central strip before each depth course arrived.
// Both the recorder and the authority select the terrain by this revision.
export function gravyTerrainRevision(map) {
  if(!map?.depthCourse)return 1;
  if(map.terrainRevision)return map.terrainRevision;
  if(map.id==='lost-heartway')return 12;
  if(map.id==='mark-bridge')return 11;
  if(map.id==='alrend-pass')return 10;
  if(map.id==='lacks-momentum')return 8;
  if(map.id==='hardland')return 7;
  if(map.id==='garden-grows')return 6;
  if(map.id==='laughing-meadows')return 5;
  if(map.id==='cartown')return 4;
  return 2;
}

// Only runs from the ordinary entrance with the same starting movement and
// collection rules compete. Pickups earned during the run belong to that run.
export function globTimeClass(map,character,abilities,magnetShield) {
  return JSON.stringify([1,map.id,gravyTerrainRevision(map),character,!!abilities.groundJump,
    !!abilities.airJump,!!abilities.groundDash,!!abilities.airDash,abilities.extraJumps??0,magnetShield]);
}

// The field extends 64 world pixels from a point eight pixels above the feet. Moved Globs
// remain at their new position if the carrier leaves their range.
export function advanceGravyGlobs(globs,x,y,z,magnetShield) {
  let changed;
  const toward=d=>Math.max(-3,Math.min(3,d));
  for(let i=0;i<globs.length;i++){
    let g=globs[i];
    if(magnetShield){
      const dx=Math.trunc(x)-g.x,dy=Math.trunc(y)-8-g.y,dz=Math.trunc(z)-(g.z??0);
      if(dx*dx+dy*dy+dz*dz<=64*64 && (dx||dy||dz)){
        g={...g,x:g.x+toward(dx),y:g.y+toward(dy),z:(g.z??0)+toward(dz)};
      }
    }
    const hit=Math.abs(x-g.x)<=18 && Math.abs(y-g.y)<=20 && Math.abs(z-(g.z??0))<=20;
    if(!changed && (hit || g!==globs[i]))changed=globs.slice(0,i);
    if(changed && !hit)changed.push(g);
  }
  return changed??globs;
}

// Inputs are recorded at admitted simulation steps. Render frames and
// positions are deliberately absent from the evidence a replayer receives.
export function startGravyRun(map,onBegin,onComplete,initialMagnet=false) {
  const layout=gravyGlobs(map);
  if(!layout.length) return null;
  // Choose the earliest revision that reproduces this run's terrain, shield
  // contacts and extra-jump inventory. Other levels keep their existing tapes.
  let revision=Math.max(gravyTerrainRevision(map),initialMagnet || map.magnetShield?4:3);
  const id=crypto.randomUUID(),runs=[];
  let startTick,initialAbilities,previousTick=0,completed=false;
  let remaining=layout;
  onBegin?.(id,map.id);
  return {
    sample(input,abilities,movementTick,mapTick) {
      if(completed) return;
      if(startTick===undefined){startTick=movementTick;initialAbilities={...abilities};}
      if(input.clutch)revision=Math.max(revision,CLUTCH_REPLAY_REVISION);
      if(input.dash && Boolean(input.left)===Boolean(input.right) &&
          (!map.depthCourse || Boolean(input.forward)===Boolean(input.backward)))revision=Math.max(revision,DIRECTIONAL_DASH_REVISION);
      const mask=(input.left?1:0)|(input.right?2:0)|(input.jump?4:0)|(input.dash?8:0)|
        ((input.shoot || input.shootHeld)?16:0)|(input.switchMode?32:0)|(input.forward?64:0)|(input.backward?128:0)|
        (input.clutch?CLUTCH_REPLAY_BIT:0);
      const delta=mapTick-previousTick;
      previousTick=mapTick;
      const last=runs.at(-1);
      if(last && last[0]===mask && last[1]===delta) last[2]++;
      else runs.push([mask,delta,1]);
    },
    contact(x,y,z=0,magnetShield=false,flatLaunch=false) {
      if(completed)return false;
      if(flatLaunch)revision=Math.max(revision,9);
      const previous=remaining.length;
      remaining=advanceGravyGlobs(remaining,x,y,z,magnetShield);
      if(previous===remaining.length)return false;
      if(!remaining.length){
        completed=true;
        const proof={physicsRevision:revision,startTick,abilities:initialAbilities,runs};
        if(revision>=4)proof.magnetShield=initialMagnet;
        onComplete?.(id,map.id,proof,layout.length);
      }
      return true;
    },
    get elapsedTicks(){return previousTick;},
    get remaining(){return remaining;},get total(){return layout.length;}, get found(){return layout.length-remaining.length;}
  };
}
