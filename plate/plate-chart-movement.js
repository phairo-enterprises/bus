import {compileMovement,PLATE_SCALE,spawnPlateBody,stepPlateBody} from './plate-movement.js?v=void-20261202-1';

export const chartInputs=Object.freeze({north:'forward',south:'backward',west:'left',east:'right'});
const surveyPlan=compileMovement({id:'map-survey',name:'Map survey',script:[['stride',128]]});

// Share the movement tick with the main plate runtime. Charts supply the admission
// surface (door contacts, traversable floors and slopes) in their own coordinates.
export function advanceChartBody(position,action,{bounds,scale,radius,ticks,plan,accepts,heightAt},previous){
  const units=scale*PLATE_SCALE;
  const originX=Math.round((position.x-bounds.minX)*units);
  const originZ=Math.round((bounds.maxY-position.y)*units);
  const width=(bounds.maxX-bounds.minX)*scale,depth=(bounds.maxY-bounds.minY)*scale;
  const map={platforms:[[0,0,width]],space:{minX:0,minZ:0,maxZ:depth,radius:radius*scale,
    floor:0,spawnZ:originZ/PLATE_SCALE,solids:[]}};
  let body=previous?.x===originX && previous.z===originZ ? previous : spawnPlateBody(originX/PLATE_SCALE,0,map);
  let {x,y}=position;
  const point=()=>({x:body.x,y:Math.round((heightAt?.(x,y)??0)*units),z:body.z});
  const points=[point()],input={[chartInputs[action]]:true};
  for(let i=0;i<ticks;i++){
    stepPlateBody(body,input,plan,map,Math.round(width*PLATE_SCALE));
    const nextX=position.x+(body.x-originX)/units,nextY=position.y-(body.z-originZ)/units;
    if(!accepts(nextX,nextY)){body=null;break;}
    x=nextX;y=nextY;points.push(point());
  }
  return {x,y,body,points};
}

// Existing map cursors move one chart unit per survey tick. Preserve exact
// authored contact coordinates by measuring their displacement from this cursor.
export function surveyChartStep(position,action,ticks,accepts){
  if(!Object.hasOwn(chartInputs,action))return position;
  const {x,y}=position,span=ticks+1;
  const bounds={minX:x-span,maxX:x+span,minY:y-span,maxY:y+span};
  const next=advanceChartBody(position,action,{bounds,scale:8,radius:0,ticks,plan:surveyPlan,accepts});
  return next.x===x && next.y===y?position:{...position,x:next.x,y:next.y};
}
