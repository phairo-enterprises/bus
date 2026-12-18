import {mark} from '../paired-starts.js';
import {filmedSurvey} from './adaptation.js';
import {residence} from './housing.js';

export const levelOneId='rat-001/safe-side-2';
export const levelOneFormation='safe-side-pairs-2';
const deck='s9-tee-02-001';
const board='s9-basin-04-001';
// Pair centers on the green approach. Only the plan and direction carry
// across. Even an unchanged seat needs its normal and height from this deck.
const front=[
 [407,-4852,355,-4878],[296,-4968,243,-4992],[297,-5110,212,-5078],
 [210,-5252,153,-5274],[216,-5380,156,-5410],[173,-5607,124,-5633],
 [147,-5693,100,-5716]
];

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
 // Pass inside the upright at the east edge of the audience before
 // turning across the lip. The next pair stays on the same sloping face.
 [592,-5214,.9,-1],[522,-5222,.9,-1]
];
export function galleryGrid(lineup,space){
 const seats=new Array(100);
 function place(index,x,z,support,fx,fz){
  const seat=mark(space,lineup.seats[index],x,z,support,fx,fz);
  if(!seat||seat.number!==index+1)throw Error('Unsupported gallery seat '+[index+1,x,z,support].join(' '));
  seats[index]=seat;
 }
 function rows(first,places){
  for(const [i,[cx,cz,fx,fz]]of places.entries()){
   const s=1/Math.hypot(fx,fz),a=fx*s,b=fz*s;
   for(const lead of [1,-1]){
    const number=first+2*i+(lead<0?1:0),index=number-1;
    const x=Math.round(cx+lead*(b*34+a*11)),z=Math.round(cz+lead*(b*11-a*34));
    place(index,x,z,deck,a,b);
   }
  }
 }
 // The lead rider is already on the surveyed line at GO. Leave room
 // beside the post for both the first stride and the approach of pair 2.
 const [x,,z]=lineup.start;
 place(0,x,z,'s9-basin-04-003');
 place(1,345,-4758,board);
 if(seats[0].y!==lineup.start[1])throw Error('Unsupported starting line');
 for(const [i,[x,z,u,v]]of front.entries()){
  place(2*i+2,x,z,board);
  place(2*i+3,u,v,board);
 }
 for(let i=16;i<26;i++){
  const {x,z,support}=lineup.seats[i];
  place(i,x,z,support);
 }
 rows(27,behind);
 // The audience crosses the diagonal below the T. Only the first twelve
 // pairs are on this straight segment before the bend toward the plank.
 for(let i=0;i<12;i++){
  const along=7500-78*i,across=Math.round(-4842+(along-6000)*.025)+(i%2?8:-8);
  for(const sign of [1,-1]){
   const a=along+12*sign,b=across-36*sign;
   place(50+2*i+(sign<0?1:0),Math.round((a+b)/2),Math.round((b-a)/2),deck,1,-1);
  }
 }
 rows(75,across);
 // R06 00:11.500–15.883 and the reverse view in R11 02:31.5–35.867.
 // Cross the audience under the T, turn around the lip of the green
 // start, and continue over the exposed plank. No elevated crosswalk.
 const turn=[
  [580,-5128,1,-1,deck],[488,-5148,1,-1,deck],
  [520,-5030,1,-1,deck],[435,-5043,1,-1,deck],
  [381,-4958,1,0,'s9-basin-04-001'],[278,-4922,1,0,'s9-basin-04-001'],
  [171,-4904,1,0,deck],[92,-4882,1,0,'s9-tee-02-007']
 ];
 for(const [i,[x,z,fx,fz,id]] of turn.entries()){
  place(84+i,x,z,id,fx,fz);
 }
 // Follow the long edge of the hanging plank in one continuous line.
 // Keep the last start and the catch beneath it exactly in place.
 for(let i=92;i<100;i++){
  const x=-414+50*(99-i),z=-5005+Math.round((x+414)*62/675);
  place(i,x,z,'s9-plank-01-001',675,62);
 }
 return {...lineup,seats,formation:levelOneFormation,firstSingle:89};
}

const starts=new WeakMap();
export function levelOneStage(hub){
 const geometry=filmedSurvey(residence(hub));
 if(!starts.has(geometry))starts.set(geometry,galleryGrid(hub.sharedJungle.lineup,geometry.space));
 return {geometry,lineup:starts.get(geometry)};
}
