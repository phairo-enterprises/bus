import {motionWindow} from './comma-input.js';
import {cityView} from './la-map.js';

// Right and forward become east and negative south on the manual map.
// All placement lives here in presentation metres, outside the recorder.
function placement(getPoints){
  let start,real,imaginary,version=0;
  function reset(){
    start={...cityView,source:'local'};
    real=1;imaginary=0;version++;
  }
  reset();
  return {
    reset,
    copyPlacement(other){
      start={...other.start};
      real=other.scale*Math.cos(other.heading);imaginary=other.scale*Math.sin(other.heading);
      version++;
    },
    place(x,y){
      if(!Number.isFinite(x)||!Number.isFinite(y))return false;
      start={x,y,source:'manual'};version++;return true;
    },
    finish(x,y){
      // The chosen endpoint gives a rotation and one uniform scale. Keep
      // the coefficients fixed when the next point arrives in a live trip.
      const p=getPoints().at(-1);
      if(!p || !Number.isFinite(x) || !Number.isFinite(y))return false;
      const d=p.x*p.x+p.y*p.y,dx=x-start.x,dy=y-start.y;
      if(!d || !(dx||dy))return false;
      const a=(dx*p.x+dy*p.y)/d,b=(dy*p.x-dx*p.y)/d;
      if(!Number.isFinite(a)||!Number.isFinite(b)||!(a||b))return false;
      real=a;imaginary=b;start={...start,source:'manual'};version++;return true;
    },
    get start(){return start;},
    get scale(){return Math.hypot(real,imaginary);},
    get heading(){return Math.atan2(imaginary,real);},
    get points(){return getPoints();},
    get version(){return version;},
    position(p=getPoints().at(-1)){
      if(!p)return {x:start.x,y:start.y};
      return {x:start.x+real*p.x-imaginary*p.y,y:start.y+imaginary*p.x+real*p.y};
    }
  };
}

export function createLAPath(){
  let trip,points=[],anchor;
  const path=placement(()=>points);
  path.observe=input=>{
    if(!input || typeof input.trip!=='string' || !Number.isSafeInteger(input.segment))return false;
    const {segment,sample}=input;
    if(!sample || ![sample.tMs,sample.xMm,sample.yMm].every(Number.isSafeInteger))return false;
    if(trip!==input.trip){
      if(trip!==undefined)path.reset();
      trip=input.trip;points=[];anchor=null;
    }
    const before=points.length;
    for(const point of motionWindow(sample)??[sample]){
      const last=points.at(-1);
      const {index,tMs,xMm,yMm}=point;
      if(last && (segment<last.segment || segment===last.segment &&
         (tMs<=last.tMs || index<=last.index)))continue;
      const reset=last?.segment!==segment;
      if(reset)anchor={forward:xMm,right:yMm,x:last?.x??0,y:last?.y??0};
      const missing=last?.index!=null && index!=null && index!==last.index+1;
      points.push({x:anchor.x+(yMm-anchor.right)/1000,y:anchor.y-(xMm-anchor.forward)/1000,
        segment,index,tMs,move:reset||missing});
    }
    return before!==points.length;
  };
  return path;
}

// Preserve every original gap. Only a record with no measured positions
// uses a verified fit, explicitly identified as such in the selector.
export function recordedLAPath(record){
  const fitted=!record.paths.observed.some(run=>run.length);
  const paths=fitted?record.paths.fitted:record.paths.observed;
  const origin=paths.find(run=>run.length)?.[0];
  if(!origin)throw Error('No saved positions for LA.');
  const relative=p=>({x:(p.yMm-origin.yMm)/1000,y:(origin.xMm-p.xMm)/1000});
  const points=[];
  for(const run of paths)for(let i=0;i<run.length;i++){
    const p=run[i];
    points.push({...relative(p),tMs:p.tMs,move:i===0});
  }
  return Object.assign(placement(()=>points),{fitted,relative});
}
