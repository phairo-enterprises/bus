import {TERRAIN_CELL_SIZE,TERRAIN_CELLS,TERRAIN_CHUNKS} from './courtyard-catalog.js';
import {LIGHT_HUB_CELLS,TUTORIAL_LIGHT_CELLS} from './light-hub-cells.js';

// Both authority and viewer use the authored chunk hashes, even when the
// viewer has only streamed a subset of those chunks into live geometry.
export const BOUNCE_REACH=320;
export const LIGHT_CELL_SIZE=4096;
const current={cellSize:TERRAIN_CELL_SIZE,cells:TERRAIN_CELLS,chunks:TERRAIN_CHUNKS,hub:LIGHT_HUB_CELLS};
const tutorial={cellSize:LIGHT_CELL_SIZE,cells:{},chunks:{},hub:TUTORIAL_LIGHT_CELLS};
export function lightRevision(plate,source=current){
  if(source==='engine-tutorial')source=tutorial;
  const cells=new Set();
  const cell=v=>Math.floor(v/source.cellSize);
  for(let x=cell(plate.minX-BOUNCE_REACH);x<=cell(plate.maxX+BOUNCE_REACH);x++){
    for(let z=cell(plate.minZ-BOUNCE_REACH);z<=cell(plate.maxZ+BOUNCE_REACH);z++){
      for(const id of source.cells[x+','+z]??[])cells.add(id);
    }
  }
  const hub=[];
  for(let x=Math.floor((plate.minX-BOUNCE_REACH)/LIGHT_CELL_SIZE);x<=Math.floor((plate.maxX+BOUNCE_REACH)/LIGHT_CELL_SIZE);x++){
    for(let z=Math.floor((plate.minZ-BOUNCE_REACH)/LIGHT_CELL_SIZE);z<=Math.floor((plate.maxZ+BOUNCE_REACH)/LIGHT_CELL_SIZE);z++){
      const signature=source.hub[x+','+z];if(signature)hub.push(signature);
    }
  }
  const descriptor=JSON.stringify(['rainbow-vertex-1',plate.id,plate.region,plate.minX,plate.maxX,plate.minZ,plate.maxZ,
    plate.floor,plate.previewThickness??plate.thickness,plate.previewGradeX??plate.gradeX??0,
    plate.previewGradeZ??plate.gradeZ??0,plate.color,
    plate.lightingRevision??'',plate.corners,plate.exposed,hub,...Array.from(cells).sort().map(id=>source.chunks[id].integrity)]);
  let hash=2166136261;
  for(let i=0;i<descriptor.length;i++)hash=Math.imul(hash^descriptor.charCodeAt(i),16777619);
  return 'bounce1-'+(hash>>>0).toString(16).padStart(8,'0');
}
