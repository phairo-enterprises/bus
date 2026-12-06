import {nookCourses} from './nook-courses.js';
import {nookProfiles} from './nook-profiles.js';
import {worldToPlate} from './world-coordinates.js';
import {unitsPerMetre} from './community-geometry.js';
import {arcadeColors,arcadeFinish} from './arcade-palette.js';
import {TERRAIN_OVERVIEW} from './courtyard-catalog.js';
import {courtPlate} from './arcade-court.js';
import {startingDistrictFloors} from './starting-district.js';
import {arcadeDistrictPlates} from './arcade-district.js';

const crowns=new Map([...TERRAIN_OVERVIEW,...startingDistrictFloors,...arcadeDistrictPlates,courtPlate].map(p=>[p.id,p]));

const themes={
  prism:[arcadeColors.purple,arcadeColors.blue],foundry:[arcadeColors.orange,arcadeColors.red],
  signal:[arcadeColors.cyan,arcadeColors.blue],garden:[arcadeColors.green,arcadeColors.yellow],
  switchback:[arcadeColors.yellow,arcadeColors.orange],ribbon:[arcadeColors.red,arcadeColors.purple]
};
const surface=([x,h,z])=>{
  const p=worldToPlate(x,h,z);
  return [Math.round(p.x),Math.round(p.y),Math.round(p.z)];
};
function direction(a,b){
  const dx=b[0]-a[0],dz=b[2]-a[2],length=Math.hypot(dx,dz);
  return [dx/length,dz/length];
}
function crossSections(path,width,profile,catchEnd=false){
  return path.map((p,i)=>{
    const before=direction(path[Math.max(0,i-1)],i?p:path[1]);
    const after=i===path.length-1?before:direction(p,path[i+1]);
    const cosine=Math.max(-1,Math.min(1,before[0]*after[0]+before[1]*after[1]));
    const turnout=i===path.length-1 && catchEnd ? profile.catchWidth : 1+profile.turnWidth*(1-cosine);
    const factor=width*turnout/(2*(1+cosine));
    const x=Math.round(-(before[1]+after[1])*factor),z=Math.round((before[0]+after[0])*factor);
    return [[p[0]+x,p[2]+z],[p[0]-x,p[2]-z]];
  });
}

function buildRun(course,run,index){
  const path=run.path.map(surface),width=course.width*unitsPerMetre;
  const profile=nookProfiles[course.style];
  const junction=run.fork?.[0];
  const branch=run.fork?[path[junction],surface(run.fork[1]),path[junction+2]]:null;
  const joins=crossSections(path,width,profile,true);
  const prefix='nook-'+course.host+'-'+(index+1)+'-';
  const ink=themes[course.style][index%2],color=arcadeFinish(ink).enamel;
  const plates=[];
  function segment(suffix,from,to,start,end,detail,next,entry=false){
    const corners=[start[0],end[0],end[1],start[1]];
    const xs=corners.map(p=>p[0]),zs=corners.map(p=>p[1]);
    const minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
    const dx=to[0]-from[0],dz=to[2]-from[2],slope=(to[1]-from[1])/(dx*dx+dz*dz);
    // Nominal tangent is used by ordinary walking/rolling. Feet and rendering
    // sample the actual two triangles between the mitered end sections.
    plates.push({id:prefix+suffix,region:'nook-track',color,corners,minX,maxX,minZ,maxZ,
      floor:from[1]+slope*(dx*(minX-from[0])+dz*(minZ-from[2])),
      gradeX:slope*dx*(maxX-minX),gradeZ:slope*dz*(maxZ-minZ),thickness:8,
      lightingRevision:'nook-crown-3/'+course.style+'/'+detail,
      nookTrack:{from,to,width,ink,style:course.style,detail,entry,next:next.map(id=>prefix+id)}});
  }
  // Divide the shared lip into two lanes at a switch. Each lane opens to full
  // width on its first flight and narrows to half the shared lip at the merge.
  // The switch tip lies on both physical surfaces at exactly the same height.
  function switchLips(i,elbow,mainNeighbor){
    const [left,right]=joins[i],tip=[path[i][0],path[i][2]];
    const towardBranch=direction(path[i],elbow),towardMain=direction(path[i],mainNeighbor);
    const onLeft=(towardBranch[0]-towardMain[0])*(left[0]-right[0])+
      (towardBranch[1]-towardMain[1])*(left[1]-right[1])>0;
    const halves=[[left,tip],[tip,right]];
    return onLeft?{main:halves[1],branch:halves[0]}:{main:halves[0],branch:halves[1]};
  }
  const split=branch&&switchLips(junction,branch[1],path[junction+1]);
  const merge=branch&&switchLips(junction+2,branch[1],path[junction+1]);
  for(let i=0;i<path.length-1;i++){
    const last=i===path.length-2;
    const next=last?[]:[i+1];
    if(i+1===junction)next.push('fork-1');
    const detail=i===0?'mouth':last?'runout':i+1===junction?'fork':
      profile.sections[(i+index)%profile.sections.length];
    segment(i,path[i],path[i+1],i===junction?split.main:joins[i],
      branch&&i+1===junction+2?merge.main:joins[i+1],detail,next,i===0);
    const track=plates.at(-1).nookTrack;
    if(next.length===2)track.branchSide=split.branch[0]===joins[junction][0]?-1:1;
    if(branch && i===junction+2)track.rejoin=true;
  }
  if(run.fork){
    const elbow=crossSections(branch,width,profile)[1];
    segment('fork-1',branch[0],branch[1],split.branch,elbow,'bridge',['fork-2']);
    segment('fork-2',branch[1],branch[2],elbow,merge.branch,'tunnel',[junction+2]);
  }
  if(run.access){
    const start=surface(run.access),sections=crossSections([start,path[0]],width,profile);
    segment('approach',start,path[0],sections[0],joins[0],'approach',[0]);
  }
  const crown=crowns.get(course.host);
  // The opening stays attached to the roof even on a wide map view where
  // only the signed-grade overview of that district is resident.
  if(crown)plates[run.access?plates.length-1:0].nookTrack.crown=crown;
  return plates;
}
export const nookTrackPlates=nookCourses.flatMap(course=>course.runs.flatMap((run,i)=>buildRun(course,run,i)));
