// Native MAX coordinates (Y down). The measured stage and rear plank stay
// in place. New clearance, gangway and pair positions are course design.
import {survey} from '../recovered-blocks.js';
import {surveyPoint} from '../recovered-terrain.js';
import {openingGroups} from './stage.js';
import {mark} from '../paired-starts.js';
import {practiceSurvey} from './adaptation.js';

export const levelOneId='rat-001/safe-side-1';
export const levelOneFormation='safe-side-pairs-1';
const deck='s9-tee-02-001';
const [ox,oy,oz]=survey.registration;
const encode=(ink,points)=>[ink,points.flatMap(([x,y,z])=>[x-ox,oy-y,z-oz].map(Math.round))];
const mix=(a,b,t)=>a.map((v,k)=>Math.round(v+(b[k]-v)*t));
function open(id,row){
 if(!['s9-tee-01-001','s9-tee-01-002','s9-tee-02-004','s9-basin-04-008'].includes(id))return row;
 const [ink,v]=row,q=Array.from({length:8},(_,i)=>surveyPoint(v.slice(3*i,3*i+3)));
 if(id==='s9-tee-01-001'){
  // Set the low transverse support back from the northeast entrance.
  for(const i of [0,3,4,7]){
   const u=q[i],v=q[i^1];q[i]=mix(u,v,.42);q[i^1]=mix(v,u,.125);
  }
 }else if(id==='s9-tee-01-002'){
  // Keep every upper vertex of the diagonal T. Thin its leading edge
  // so there is a body-height passage down the audience slope.
  for(const i of [0,4])q[i]=mix(q[i],q[i+3],.84);
 }else if(id==='s9-tee-02-004'){
  // Lift the bottom edge above the crosswalk. Preserve the upper ridge.
  for(const i of [4,5])q[i]=mix(q[i],q[11-i],.88);
 }else{
  for(const i of [0,1,4,5])q[i]=mix(q[i],q[i^3],.78);
 }
 return encode(ink,q);
}
function span(x,y,u,v,z0,z1,ink,t=18){
 const edge=z=>[[x,y+t,z],[u,v+t,z],[u,v,z],[x,y,z]];
 return encode(ink,[...edge(z0),...edge(z1)]);
}
export function levelOneStage(){
 const tables=survey.groups.map(([name,kind,rows])=>[name,kind,
  name.startsWith('s9-tee-')||name==='s9-basin-04'?
   rows.map((v,i)=>open(name+'-'+String(i+1).padStart(3,'0'),v)):rows]);
 // The raised first bank carries the same coin sites as Safe Side Jungle.
 // Leave the original 001, 003, 004 and 002 turn completely intact.
 for(const row of openingGroups(survey))if(['s9-lg-rise','s9-lg-hills','s9-lg-track','s9-lg-span'].includes(row[0]))tables.push(row);
 tables.push(['s9-gallery','gallery',[
  span(338,8,610,228,-5280,-5100,0xd4c18a),
  span(83,8,338,8,-5280,-5100,0x9be784),
  span(-92,208,83,8,-5280,-5100,0xcfbe8d),
  // The landing extends over the high edge of the slanted board. Its top
  // meets the native swept top before the first numbered plank pair.
  span(-201,208,-92,208,-5280,-5027,0xd6c799)
 ]]);
 // A single MAX grade across both triangles avoids an internal lip on
 // the crosswalk. Both collision and the renderer use these same corners.
 return practiceSurvey(tables,levelOneId,part=>{
  if(part.assembly!=='s9-gallery'||part.id==='s9-gallery-004')return;
  const {minX,maxX,minZ,maxZ}=part.box,points=part.points;
  return {id:part.id,region:part.group,color:part.ink,minX,maxX,minZ,maxZ,
   floor:points[3][1],gradeX:points[2][1]-points[3][1],thickness:points[0][1]-points[3][1]};
 });
}

// Ordered pair centers with a short longitudinal stagger. In the first turn
// the forward column looks back toward the front of the audience. On the
// last span the direction is east, toward the shaded half of the T.
const behind=[
 [145,-6635,.27,1],[156,-6830,-.25,1],[300,-7005,-1,.35],
 [502,-7040,-1,0],[719,-7005,-1,-.15],[942,-6960,-1,-.22],
 [1160,-6890,-1,-.26],[1376,-6850,-1,-.4],[1497,-6740,-.5,-1],
 [1514,-6550,.1,-1],[1470,-6400,.32,-1],[1413,-6260,.66,-1]
];
const across=[
 [753,-5580,1,-1],[622,-5443,.8,-1],[561,-5315,.14,-1],
 [513,-5190,1,-.27,1],[413,-5190,1,0,1],[226,-5164,1,0,2],
 [142,-5164,1,0,2],[38,-5190,1,0,3],[-140,-5190,1,0,4]
];
export function galleryGrid(lineup,space){
 const seats=lineup.seats.slice();
 function rows(first,places){
  for(const [i,[cx,cz,fx,fz,segment]]of places.entries()){
   const s=1/Math.hypot(fx,fz),a=fx*s,b=fz*s;
   for(const lead of [1,-1]){
    const number=first+2*i+(lead<0?1:0),index=number-1;
    const x=Math.round(cx+lead*(b*34+a*11)),z=Math.round(cz+lead*(b*11-a*34));
    const support=segment?'s9-gallery-00'+segment:deck;
    const seat=mark(space,seats[index],x,z,support,a,b);
    if(!seat)throw Error('Unsupported gallery seat '+[number,x,z,support].join(' '));
    seats[index]=seat;
   }
  }
 }
 // The lead rider is already on the surveyed line at GO. Leave room
 // beside the post for both the first stride and the approach of pair 2.
 const [x,,z]=lineup.start;
 seats[0]=mark(space,seats[0],x,z,'s9-basin-04-003');
 seats[1]=mark(space,seats[1],345,-4758,'s9-basin-04-001');
 if(!seats[0]||!seats[1]||seats[0].y!==lineup.start[1])throw Error('Unsupported starting line');
 rows(27,behind);
 rows(75,across);
 return {...lineup,seats,formation:levelOneFormation};
}
