// Photo reconstruction for the July Level One walk. It supplies only a
// local ghost pose. There are no commands, heat participants or results.
import {PLATE_HZ,PLATE_SCALE} from '../plate-movement.js';
import {createTraversal,sampleTraversal} from '../vector-traversal.js';
import {julyId} from './july.js';
import {julyVectors,staggerVectors} from './july-vectors.js';

function section(data,id){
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
function track(id,plateId,rows){
 let current=-1,path;
 return tick=>{
  const n=lastBefore(rows,tick,start);
  if(n<0)return;
  if(n!==current){path=section(rows[n],id);current=n;}
  const {points,legs,space}=path;
  if(tick>points[points.length-1].time)return;
  const i=Math.min(lastBefore(points,tick,stamp),legs.length-1);
  const a=points[i],b=points[i+1];
  const p=sampleTraversal({space,points:[a,b],legs:[legs[i]]},tick-a.time,b.time-a.time);
  return {id,ghost:true,plateId,x:p.x/PLATE_SCALE,y:p.y/PLATE_SCALE,z:p.z/PLATE_SCALE};
 };
}

// Anchors select each recording's actual plate. Do not continue from
// the last recorded point when its clock is between observations.
export function julyDemo(model){
 const scene=model.geometry;
 if(!model.surveyLine||scene.registration!==julyId)return null;
 const tracks=[];
 function bind(id,key,rows){
  const plateId=scene.footprints.get(key)?.plateId;
  if(plateId)tracks.push(track(id,plateId,rows));
 }
 bind('local:jungle-july-7','s9-tee-01-005',julyVectors);
 bind('local:jungle-july-5-stagger','s9-stagger-01-001',staggerVectors);
 if(!tracks.length)return null;
 return tick=>{
  const peers=[];
  for(const at of tracks){
   const actor=at(tick);
   if(actor)peers.push(actor);
  }
  return peers;
 };
}
