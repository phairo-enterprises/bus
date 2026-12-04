import {sharedGameStart} from './arcade-court.js';
import {isEnclosure} from './arcade-palette.js';

// Coordinates are in the same authored pixels as the arcade and its terrain.
// Only the first story and race starts open directly onto the shared plaza.
// The remaining full courses occupy two wings beyond the south ridge.
export const hollowSoulAnchor = Object.freeze({x:-4000, y:430, z:5400});
export const districtDestinations = [
  ['creator-start','Subgame Zero · Rat Race · Max Level Revive',sharedGameStart.x,sharedGameStart.z,'cyan'],
  ['creator-hollow','Hollow Soul',hollowSoulAnchor.x,hollowSoulAnchor.z,'purple'],
  ['district-crosswell','Enter Crosswell native rooms',-7280,4070,'purple'],
  ['district-tinwater','Enter Tinwater native rooms',-4000,2740,'cyan'],
  ['dark-souls','Dark Souls',-9200,7680,'purple'],
  ['gta-ai','Grand Theft Auto AI',4700,3620,'orange'],
  ['book-six','Book Six · Princess Sweet',4080,3880,'green'],
  ['book-23','Book 23 · Pirate side',4720,4210,'cyan'],
  ['jet-war','Jet War',5310,3940,'red'],
  ['ai-district','AI district',5790,3620,'blue'],
  ['gta-v','Grand Theft Auto V',5980,3990,'orange'],
  ['gta-vi','Grand Theft Auto VI',6490,3990,'orange'],
  ['zero-wing','Subgame Zero courses',1000,19500,'green'],
  ['rat-wing','Rat Race courses',1000,20520,'orange']
];

const columns=10, lane=840, pitch=2130, floor=430;
export function courseStart(campaign,index) {
  if(index===0)return {x:1390,z:campaign==='Subgame Zero'?2090:2770,y:floor};
  const n=index-1,col=n%columns,row=Math.floor(n/columns);
  // Opposite wings grow away from a common concourse. A sidewalk beside each
  // row keeps consecutive starts accessible without crossing other courses.
  return {x:1400+col*pitch,z:campaign==='Subgame Zero'?19500-row*lane:20520+row*lane,y:floor};
}

export function creatorPaths() {
  const result=[],paint=0x557193;
  function walk(id,minX,maxX,minZ,maxZ,y=floor,gradeZ=0){
    result.push({id:'creator-'+id,region:'creator-walk',color:paint,minX,maxX,minZ,maxZ,floor:y,thickness:12,...(gradeZ?{gradeZ}:{})});
  }
  walk('plaza-walk',550,650,1310,2160);
  walk('plaza',550,1440,2010,2170);
  walk('race-approach',1040,1130,2170,2830);
  walk('race-start',1100,1440,2710,2830);
  walk('edge-promenade',1040,1140,2830,5460);
  walk('hollow-walk',-4050,1050,5380,5480);
  walk('souls-approach',-4070,-3960,5450,7730);
  walk('souls-boundary',-9280,-3970,7650,7750);
  walk('ai-walk',1130,5870,3580,3680);
  walk('princess-approach',4030,4130,3680,3950);
  walk('pirate-approach',4670,4770,3680,4280);
  walk('jet-approach',5260,5360,3680,4050);
  walk('gta-approach',5740,5840,3680,4050);
  walk('gta-boundary',5280,6560,3940,4050);
  // Carry the pedestrian route over the existing southern mountain rim.
  walk('ridge-ascent',1190,1290,4250,10070,floor,-3550);
  walk('ridge-entry',1120,1290,4200,4250);
  walk('ridge-span',1190,1290,10070,12300,floor-3550);
  walk('ridge-descent',1190,1290,12300,18500,floor-3550,3550);
  return result;
}

// Group nearby slabs in the draw list without changing their footprints.
// The physical tile retains authority when the player reaches the course.
export function groupCoursePreview(entries) {
  const groups=new Map();
  for(const entry of entries){
    const p={...entry,thickness:entry.previewThickness??entry.thickness,
      gradeX:entry.previewGradeX??0,gradeZ:entry.previewGradeZ??0};
    const kind=isEnclosure(p)?'enclosure':
      p.region.startsWith('course-') && !p.gradeX && !p.gradeZ?'deck':'solid';
    // Keep the existing translucent sort origins. Opaque terrain can share
    // the full 4096-unit streaming cell without reordering blended pixels.
    const cell=kind==='enclosure'?1536:4096;
    const x=Math.floor((p.minX+p.maxX)/(2*cell)),z=Math.floor((p.minZ+p.maxZ)/(2*cell));
    const key=[p.owner,x,z,kind].join('/');
    let group=groups.get(key);
    if(!group){group={owner:p.owner,kind,plates:[]};groups.set(key,group);}
    group.plates.push(p);
  }
  const batches=[];
  function split(group){
    const {plates,owner,kind}=group;
    if(kind==='enclosure' || plates.length<=48){
      batches.push(group);
      return;
    }
    // Keep sparse cells in one draw. Cut dense cells across their longest
    // axis so an offscreen course wing need not submit every triangle.
    let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
    for(const p of plates){
      const x=p.minX+p.maxX,z=p.minZ+p.maxZ;
      minX=Math.min(minX,x);maxX=Math.max(maxX,x);
      minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z);
    }
    const center=maxX-minX>maxZ-minZ?p=>p.minX+p.maxX:p=>p.minZ+p.maxZ;
    plates.sort((a,b)=>center(a)-center(b));
    const middle=Math.floor(plates.length/2);
    split({owner,kind,plates:plates.slice(0,middle)});
    split({owner,kind,plates:plates.slice(middle)});
  }
  for(const group of groups.values())split(group);
  return batches;
}
