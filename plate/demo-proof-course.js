import {locusText} from './locus-canvas.js';
import {arcadeColors,arcadeFinish} from './arcade-palette.js';
// The hosted proof course is a 13 × 5 grid. Its authority encodes changed
// cells in seven bits after the server tick, including waits between moves.
const COLUMNS = 13, ROWS = 5, TICK_STRIDE = 128;
const CELL = 58, FLOOR = 430, STEP_MM = 30;
const cell = (column,row) => ({x:column*STEP_MM,z:row*STEP_MM});
export const PROOF_COURSE = Object.freeze({
  id:'cns-fastest-proof-v1.hosted-30mm-v1', name:'World’s Fastest · Four-Gate Proof Course',
  stepMm:STEP_MM, tickMs:20, modelHz:50, spawn:cell(0,2),
  bounds:{minX:0,maxX:12*STEP_MM,minZ:0,maxZ:4*STEP_MM},
  gates:[cell(3,2),cell(6,1),cell(9,3),cell(12,2)]
});

export function proofPosition(xMm,zMm) {
  return {x:(xMm/STEP_MM+.5)*CELL,y:FLOOR,z:(2-zMm/STEP_MM)*CELL};
}
const start=proofPosition(PROOF_COURSE.spawn.x,PROOF_COURSE.spawn.z);
export const PROOF_MAP = Object.freeze({
  id:'world-proof-course',worldActivity:'course',name:'Four-Gate Proof Course',campaign:'World’s Fastest',
  description:'Cross each numbered gate from the left.',spawn:[start.x,FLOOR],
  platforms:[[0,FLOOR,COLUMNS*CELL]],exit:null,next:null,
  space:{width:COLUMNS*CELL,floor:FLOOR,minZ:-ROWS*CELL/2,maxZ:ROWS*CELL/2,radius:16,spawnZ:start.z,solids:[]}
});

export function buildProofCourseScene(T,stage,own,box) {
  const cyan=arcadeFinish(arcadeColors.cyan),orange=arcadeFinish(arcadeColors.orange),green=arcadeFinish(arcadeColors.green);
  const shades=new Map();
  function paint(color) {
    if (!shades.has(color)) shades.set(color,own(new T.MeshBasicMaterial({color})));
    return shades.get(color);
  }
  function part(x,y,z,w,h,d,color) {
    const mesh=new T.Mesh(box,paint(color));
    mesh.position.set(x,-FLOOR+y,z);
    mesh.scale.set(w,h,d);
    stage.add(mesh);
    return mesh;
  }
  // Tile borders and the colored gate footprints represent exact authority cells.
  for(let col=0;col<COLUMNS;col++) for(let row=0;row<ROWS;row++) {
    const p=proofPosition(col*STEP_MM,row*STEP_MM);
    part(p.x,-3,p.z,CELL-1.2,6,CELL-1.2,cyan.enamel).userData.staticGround=true;
  }
  const gates=PROOF_COURSE.gates.map((gate,index)=>{
    const {x,z}=proofPosition(gate.x,gate.z);
    const foot=part(x,.35,z,CELL*.96,.7,CELL*.96,cyan.dark);
    const frame=[part(x,31,z-26,3,62,3,cyan.edge),part(x,31,z+26,3,62,3,cyan.edge),
      part(x,62,z,3,3,55,cyan.edge)];
    const labelCanvas=globalThis.document?.createElement('canvas');
    if(labelCanvas) {
      labelCanvas.width=64;labelCanvas.height=64;
      const ctx=labelCanvas.getContext('2d');
      if(ctx) {
        ctx.font='bold 48px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.fillStyle='white';locusText.fill(ctx,String(index+1),32,34);
        const texture=own(new T.CanvasTexture(labelCanvas));
        texture.magFilter=T.NearestFilter;
        const label=new T.Sprite(own(new T.SpriteMaterial({map:texture,depthWrite:false})));
        label.position.set(x,-FLOOR+77,z);label.scale.set(25,25,1);stage.add(label);
      }
    }
    return {frame,foot};
  });
  let drawn;
  function updateGate(index=0) {
    if(drawn===index) return;
    drawn=index;
    gates.forEach(({frame,foot},i)=>{
      const color=i<index?green.accent:i===index?orange.accent:cyan.edge;
      for(const beam of frame) beam.material=paint(color);
      foot.material=paint(i<index?green.dark:i===index?orange.enamel:cyan.dark);
    });
  }
  updateGate();
  return updateGate;
}

export function readProofReplay(record) {
  const course=PROOF_COURSE;
  if(record?.courseId!==course.id || record.encoding!=='cell7-tick-v1' ||
      !Number.isSafeInteger(record.elapsedTicks) || !Array.isArray(record.moves) || record.moves.length>2048 ||
      !Array.isArray(record.splits) || record.splits.length!==course.gates.length) return null;

  let previous=course.spawn,lastTick=0,gateIndex=0;
  const positions=[{tick:0,gate:0,...start,lookX:1024,lookZ:0}];
  for(const packed of record.moves) {
    if(!Number.isSafeInteger(packed)) return null;
    const tick=Math.floor(packed/TICK_STRIDE), id=packed%TICK_STRIDE;
    if(tick<=lastTick || tick>record.elapsedTicks || gateIndex===course.gates.length || id>=COLUMNS*ROWS) return null;
    const next=cell(id%COLUMNS,Math.floor(id/COLUMNS));
    const dx=next.x-previous.x,dz=next.z-previous.z,target=course.gates[gateIndex];
    if(Math.abs(dx)+Math.abs(dz)!==STEP_MM) return null;
    if(previous.x<target.x && next.x===target.x && next.z===target.z) {
      if(record.splits[gateIndex]!==tick) return null;
      gateIndex++;
    }
    positions.push({tick,gate:gateIndex,...proofPosition(next.x,next.z),lookX:Math.sign(dx)*1024,lookZ:-Math.sign(dz)*1024});
    previous=next;lastTick=tick;
  }
  if(gateIndex!==course.gates.length || lastTick!==record.elapsedTicks) return null;
  return {elapsedTicks:lastTick,sample(plateTicks){
    const tick=Math.floor(plateTicks*course.modelHz/120)%(lastTick+1);
    const pose=sampleAt(positions,tick);
    return {...pose,tick};
  }};
}

// Exact sample-and-hold keeps teleports and time spent waiting intact.
export function sampleAt(poses,tick) {
  let low=0,high=poses.length;
  while(high-low>1) {
    const mid=Math.floor((low+high)/2);
    if(poses[mid].tick<=tick) low=mid; else high=mid;
  }
  return poses[low];
}
