import {rotate} from './workshop-parts.js';

const integer=n=>Number.isInteger(n)&&Math.abs(n)<=2**25;
function vector(v){
  if(!Array.isArray(v)||v.length!==3||!v.every(integer))throw Error('Use integer X, height and Z within ±33554432.');
  return v;
}
export function assemblyPivot(doc,ids,pivot){
  const first=doc.placements.find(p=>ids.includes(p.id));
  if(!first)throw Error('Select at least one placement.');
  if(!pivot)return first;
  if(typeof pivot==='string'){
    const row=doc.placements.find(p=>p.id===pivot&&ids.includes(p.id));
    if(!row)throw Error('Select the pivot placement or choose a new pivot.');
    return row;
  }
  const [x,y,z]=vector(pivot);
  return {x,y,z,turn:0};
}
function shifted(p,base,[dx,dy,dz],turn){
  if(!Number.isInteger(turn)||turn<0||turn>3)throw Error('Use zero to three quarter-turns.');
  const [x,z]=rotate(p.x-base.x,p.z-base.z,turn);
  return {...p,x:base.x+x+dx,y:p.y+dy,z:base.z+z+dz,turn:(p.turn+turn)&3};
}
export function assemblyOperations(mutatePlaced,makeId){
  function copies(doc,selected,width,height,offset,row,base,turn){
    if(![width,height].every(n=>Number.isInteger(n)&&n>=1&&n<=512)||width*height<2||
        doc.placements.length+selected.length*(width*height-1)>512)
      throw Error('Use positive counts including the original. Plate limit · 512 placements.');
    vector(offset);vector(row);
    const created=[];
    for(let j=0;j<height;j++)for(let i=0;i<width;i++){
      if(i===0&&j===0)continue;
      const delta=offset.map((v,k)=>v*i+row[k]*j);
      for(const p of selected){
        const id=makeId('instance');
        doc.placements.push({...shifted(p,base,delta,turn),id});
        created.push(id);
      }
    }
    return created;
  }
  return {
    duplicate(ids,offset,turn=0,pivot){
      return mutatePlaced(ids,(doc,selected)=>copies(doc,selected,2,1,offset,[0,0,0],assemblyPivot(doc,ids,pivot),turn));
    },
    array(ids,width,height,step,row){
      return mutatePlaced(ids,(doc,selected)=>copies(doc,selected,width,height,step,row,selected[0],0));
    },
    move(ids,pose,pivot){
      return mutatePlaced(ids,(doc,selected)=>{
        const base={...assemblyPivot(doc,ids,pivot)};
        if(!Number.isInteger(pose.turn)||pose.turn<0||pose.turn>3)throw Error('Use zero to three quarter-turns.');
        vector([pose.x,pose.y,pose.z]);
        const delta=[pose.x-base.x,pose.y-base.y,pose.z-base.z],turn=(pose.turn-base.turn+4)%4;
        for(const p of selected)Object.assign(p,shifted(p,base,delta,turn));
      });
    }
  };
}
