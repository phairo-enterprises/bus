import {GRAVY_PHYSICS_REVISION} from './plate-movement.js';
const layouts=new WeakMap();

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

// Inputs are recorded at admitted simulation steps. Render frames and
// positions are deliberately absent from the evidence a replayer receives.
export function startGravyRun(map,onBegin,onComplete) {
  const layout=gravyGlobs(map);
  if(!layout.length) return null;
  const id=crypto.randomUUID(), found=new Set(), runs=[];
  let startTick,initialAbilities,previousTick=0,completed=false;
  let remaining=layout;
  onBegin?.(id,map.id);
  return {
    sample(input,abilities,movementTick,mapTick) {
      if(completed) return;
      if(startTick===undefined){startTick=movementTick;initialAbilities={...abilities};}
      const mask=(input.left?1:0)|(input.right?2:0)|(input.jump?4:0)|(input.dash?8:0)|
        ((input.shoot || input.shootHeld)?16:0)|(input.switchMode?32:0)|(input.forward?64:0)|(input.backward?128:0);
      const delta=mapTick-previousTick;
      previousTick=mapTick;
      const last=runs.at(-1);
      if(last && last[0]===mask && last[1]===delta) last[2]++;
      else runs.push([mask,delta,1]);
    },
    contact(x,y,z=0) {
      if(completed || Math.abs(z)>20) return false;
      const previous=found.size;
      for(const glob of remaining) if(Math.abs(x-glob.x)<=18 && Math.abs(y-glob.y)<=20) found.add(glob.id);
      if(previous===found.size) return false;
      remaining=layout.filter(g=>!found.has(g.id));
      if(!remaining.length){
        completed=true;
        onComplete?.(id,map.id,{physicsRevision:GRAVY_PHYSICS_REVISION,startTick,abilities:initialAbilities,runs},layout.length);
      }
      return true;
    },
    get remaining(){return remaining;},get total(){return layout.length;}, get found(){return found.size;}
  };
}
