// Photo reconstruction for the July Level One walk. It supplies only a
// local ghost pose. There are no commands, heat participants or results.
import {PLATE_HZ,PLATE_SCALE} from '../plate-movement.js';
import {createTraversal,sampleTraversal} from '../vector-traversal.js';
import {julyId} from './july.js';
import {julyVectors} from './july-vectors.js';

const id='local:jungle-july-7';
function section(data){
 const points=[];
 let frame=0,x=0,y=0,z=0;
 for(let i=0;i<data.length;i+=4){
  frame+=data[i];x+=data[i+1];y+=data[i+2];z+=data[i+3];
  points.push({time:frame*PLATE_HZ/60,x,y,z});
 }
 return createTraversal({space:'simulated',mover:id,frame:julyId,unit:'plate-fixed',mode:'runner',points});
}

// Select by observation time, including when the two ends of a leg are
// identical. Equal time per leg would accelerate holds and slow short turns.
function lastBefore(rows,time,at){
 let lo=0,hi=rows.length;
 while(lo<hi){
  const m=(lo+hi)>>>1;
  if(at(rows[m])<=time)lo=m+1;else hi=m;
 }
 return lo-1;
}
const start=row=>row[0]*PLATE_HZ/60,stamp=p=>p.time;
export function julyDemo(model){
 const scene=model.geometry,plateId=scene.footprints.get('s9-tee-01-005')?.plateId;
 if(!model.surveyLine||scene.registration!==julyId||!plateId)return null;
 let current=-1,path;
 return tick=>{
  const n=lastBefore(julyVectors,tick,start);
  if(n<0)return [];
  if(n!==current){path=section(julyVectors[n]);current=n;}
  const {points,legs,space}=path;
  if(tick>points[points.length-1].time)return [];
  const i=Math.min(lastBefore(points,tick,stamp),legs.length-1);
  const a=points[i],b=points[i+1];
  const p=sampleTraversal({space,points:[a,b],legs:[legs[i]]},tick-a.time,b.time-a.time);
  return [{id,ghost:true,plateId,x:p.x/PLATE_SCALE,y:p.y/PLATE_SCALE,z:p.z/PLATE_SCALE}];
 };
}
