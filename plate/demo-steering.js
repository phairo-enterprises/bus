import {PLATE_HZ} from './plate-movement.js';

// The 1024-unit stick and basis are the normal Gravy input channels.
// Four ticks at launch, then ordinary three-tick blends. Each arm moves
// 282/16 units along its axis and zero across it, including both signed
// remainders. Mirror the stick and reverse the approach for a departure.
// [relative look, stick horizontal, stick depth, target speed]
const arm=[
  [16,24,-1024,8],
  [15,37,-1023,16],
  [14,-48,-1023,18],
  [12,-70,-1022,20],
  [10,-175,-1009,22],
  [8,-332,-969,24],
  [6,-481,-904,26],
  [4,-511,-887,28],
  [3,-497,-895,28],
  [2,-403,-941,28],
  [1,-245,-994,28],
  [0,-104,-1019,28],
  [0,0,-1024,28]
];
const forward=[[1024,0],[1024,25],[1021,75],[1016,125],[1009,175],[999,224],[987,273],[972,321],[955,369],[936,415],[915,460],[891,505],[865,548],[837,590],[807,630],[775,669],[742,706]];
const masks=[4,2,8,1],axes=[[0,-1],[1,0],[0,1],[-1,0]];
const quarter=33,turn=4*quarter;
const wrap=i=>(i+turn)%turn;
const difference=(to,from)=>wrap(to-from+turn/2)-turn/2;
const bearings=[],vectors=new Map(),sticks=[null];
for(const [quadrant,[x,z]] of axes.entries()){
  for(let j=-16;j<=16;j++){
    const [f,l]=forward[Math.abs(j)],side=Math.sign(j);
    const u=x*f-z*side*l||0,v=z*f+x*side*l||0,index=wrap(quadrant*quarter+j);
    bearings[index]={rightX:-v||0,rightZ:u};
    vectors.set((u+1024)*2049+v+1024,index);
  }
}
// Nearest stick intensity for a requested speed in the 108-unit range.
const limit=s=>Math.floor((1024*s+54)/108);
for(let s=1;s<=108;s++)sticks.push({x:0,z:-1024,strength:limit(s)});
for(const side of [-1,1])for(const [,x,z,s] of arm){
  sticks.push({x:x*side||0,z,strength:limit(s)});
}
// Initial four-tick blend uses full intent. Six speed units over
// four ticks covers the same distance as eight units over three.
for(const side of [-1,1])sticks.push({x:side*arm[0][1],z:arm[0][2],strength:1024});
export const steeringTable={bearings,sticks};
export const bearing=b=>vectors.get((b.lookX+1024)*2049+b.lookZ+1024);
const axis=mask=>masks.indexOf(mask)*quarter;
const heading=code=>(Math.abs(code)-1)%turn;
export const rowBearing=row=>heading(row[9]);
export function commandAt(code){
  const basis=bearings[heading(code)],stick=code>0?sticks[Math.floor((code-1)/turn)]:null;
  return {basis,stick};
}
// An ordinary blend covers speed / 16 world units in three ticks. Build a
// bounded accelerate / brake sequence whose integral reaches the exact mark.
// Steering uses gear two. Coast for one blend before re-engaging a bend
// from higher gears. Every proposed command is checked by the native body.
function cruise(units,start,limit,end){
  const up=s=>s===6?16:s<30?Math.min(s+2,30):s<62?Math.min(s+3,62):s+5;
  const ramp=[];
  for(let i=0,v=start;i<Math.ceil(units/limit)+80;i++){
    v=Math.min(up(v),limit);ramp.push(v);
    if(v<end || ramp.length*limit<units)continue;
    const row=ramp.map((s,i)=>Math.min(s,end+15*(ramp.length-1-i)));
    let extra=row.reduce((a,b)=>a+b,0)-units;
    if(extra<0)continue;
    while(extra){
      let count=0;
      // Finish braking on the far side of the opening. Leave the early
      // drive and the seven constrained steps at the lip unchanged.
      const earliest=row.length>=80?Math.floor(row.length/2):0;
      for(let j=row.length-2;j>=earliest&&extra;j--){
        const lower=row[j]-1;
        if(lower<7||lower<(j?row[j-1]:start)-15||row[j+1]>up(lower))continue;
        row[j]=lower;
        --extra;++count;
      }
      if(!count)break;
    }
    if(!extra)return row;
  }
}
function center(n,head,tail,allowance){
  const units=44*n-allowance-(head?282:8)-(tail?282:0),start=head?28:6;
  if(units<=0)return;
  for(const limit of [108,60,28]){
    if(limit===108&&units<1500||limit===60&&units<660)continue;
    const coast=tail&&limit>28;
    const travel=cruise(units-(coast?65:0),start,limit,tail?(coast?(limit===108?65:44):26):8);
    if(travel)return coast?travel.concat([0,27]):travel;
  }
}
export function controls(mask,n,head=0,tail=0,allowance=0){
  const middle=center(n,head,tail,allowance);
  if(!middle)return;
  const eye=[],push=[],dir=axis(mask);
  function blend(index,angle=0){
    const length=push.at(-1)?3:4;
    for(let i=0;i<length;i++){eye.push(wrap(dir+angle));push.push(index);}
  }
  function bend(side,entry){
    for(let j=0;j<arm.length;j++){
      const i=entry?j:arm.length-j-1;
      blend(entry&&i===0?135+Number(side>0):109+(side>0?arm.length:0)+i,side*arm[i][0]);
    }
  }
  if(head)bend(head,true);else blend(108);
  for(const index of middle)blend(index);
  if(tail)bend(tail,false);
  // Releasing the stick keeps the final bearing. A straight-ahead look
  // in this last braking blend would undo the approach to the next leg.
  blend(0,tail*armEnd);
  // The sampled stick is applied three ticks later with that tick's look.
  // Let the final blend finish braking before the next action.
  return push.concat([0,0,0]).map((index,i)=>{
    const look=eye[Math.max(0,i-3)]+1;
    return index?index*turn+look:-look;
  });
}
export function waitForScan(clock,codes){
  // Neither startup may straddle a shortened followup scan at the clock
  // boundary. Wait in place rather than changing the movement cadence.
  const starts=[0];
  for(let i=1;i<codes.length;i++)if(codes[i]>0&&codes[i-1]<0)starts.push(i);
  let pad=0;
  while(starts.some(i=>[8,9].includes(PLATE_HZ-(clock+pad+i+3)%PLATE_HZ)))pad++;
  return pad;
}
// A route contains only measured alternatives. Select both halves of a turn
// only when departure and arrival stay on their original registered faces.
export const variant=(head,tail)=>3*(head+1)+tail+1;
const armEnd=arm[0][0];
const idle=(plate,heading)=>[0,0,0,0,0,5,true,plate,false,-(1+heading)];
export function steer(edge,from,following,plate,clock){
  const direction=axis(edge.mask);
  const entry=from===undefined?0:difference(from,direction);
  const head=Math.abs(entry)===quarter-armEnd?Math.sign(entry):0;
  const angle=following&&difference(axis(following.mask),direction);
  const tail=Math.abs(angle)===quarter&&following.arcs?.[variant(-Math.sign(angle),0)]?Math.sign(angle):0;
  const rows=edge.arcs?.[variant(head,tail)]??edge.arcs?.[variant(head,0)]??
    edge.arcs?.[variant(0,tail)]??edge.steps;
  if(!rows.length)return rows;
  const prefix=aimCodes(rows.map(row=>row[9]),from,clock);
  return prefix.length?prefix.map(code=>idle(plate,heading(code))).concat(rows):rows;
}
function aimCodes(codes,from,clock){
  const target=heading(codes[0]),align=[];
  const delta=from===undefined?0:difference(target,from),slew=3*Math.sign(delta);
  for(let d=slew;Math.abs(d)<Math.abs(delta);d+=slew)align.push(-(1+wrap(from+d)));
  const wait=waitForScan(clock+align.length,codes);
  for(let i=0;i<wait;i++)align.push(-(1+target));
  return align;
}

// The two established occupied-stage patrols use the same native inputs.
export function patrol(mask,marks,side,from,clock){
  const entry=from===undefined?0:difference(from,axis(mask));
  const head=Math.abs(entry)===quarter-armEnd?Math.sign(entry):0;
  const codes=controls(mask,marks,head,side)??controls(mask,marks,head);
  return aimCodes(codes,from,clock).concat(codes);
}
export function walk(parts,from,plate,clock){
  const rows=[];
  for(let i=0;i<parts.length;i++){
    const path=steer(parts[i],from,parts[i+1],plate,clock+rows.length);
    rows.push(...path);
    from=rowBearing(path.at(-1));
  }
  return rows;
}
