// Registered Runner controls, in the same 1024-unit basis as the player's
// look and stick. Sixteen ticks cover exactly ten straight strides while
// turning the eye through half a right angle. The path eases out, leans
// into the turn and slows at the common foot. Mirror for the departure.
// [look forward, look right, stick right, stick depth, stick strength]
const frames=[
  [1024,25,-79,-1021,982],
  [1021,75,-227,-998,980],
  [1016,125,-353,-961,968],
  [1009,175,-451,-919,943],
  [999,224,-520,-882,901],
  [987,273,-559,-858,841],
  [972,321,-567,-853,767],
  [955,369,-541,-870,686],
  [936,415,-474,-908,608],
  [915,460,-367,-956,543],
  [891,505,-233,-997,499],
  [865,548,-99,-1019,473],
  [837,590,3,-1024,460],
  [807,630,60,-1022,450],
  [775,669,70,-1022,438],
  [742,706,34,-1023,426]
];
export const span=10;
const axes=[[0,-1],[1,0],[0,1],[-1,0]];
const masks=[4,2,8,1];
const quarter=2*frames.length+1,turn=4*quarter;
const wrap=i=>(i+turn)%turn;
const difference=(to,from)=>wrap(to-from+turn/2)-turn/2;
const directions=[],codes=new Map();
function add(index,x,z,stick){
  const basis={rightX:-z||0,rightZ:x||0};
  directions[index]={basis,stick};
  codes.set((x+1024)*2049+z+1024,index);
}
for(const [i,[x,z]] of axes.entries()){
  add(i*quarter,x*1024,z*1024,null);
  for(const side of [-1,1])for(const [j,[f,l,sx,sz,strength]] of frames.entries()){
    add(wrap(i*quarter+side*(j+1)),x*f-z*side*l,z*f+x*side*l,{x:side*sx,z:sz,strength});
  }
}
export const steeringTable=directions;
export const bearing=b=>codes.get((b.lookX+1024)*2049+b.lookZ+1024);
const axis=mask=>masks.indexOf(mask)*quarter;
export const rowBearing=row=>row[9]?Math.abs(row[9])-1:axis(row[0]);
// Positive codes admit a stick with the look. A negative code is a
// deliberate reorientation on departure, with no travel key held.
export const commandAt=code=>directions[Math.abs(code)-1];
export function bendCodes(mask,side,leaving){
  const list=frames.map((_,j)=>1+wrap(axis(mask)+side*(j+1)));
  return leaving?list.reverse():list;
}

// Only the first admitted movement of a new leg may need alignment. No
// generated look while watching, parked, suspended or waiting for a task.
export function orient(steps,from,plate){
  if(!steps.length || from===undefined)return steps;
  const target=rowBearing(steps[0]);
  if(target<0)return steps;
  const delta=difference(target,from),slew=3*Math.sign(delta);
  if(Math.abs(delta)<=3)return steps;
  const rows=[];
  for(let d=slew;Math.abs(d)<Math.abs(delta);d+=slew)
    rows.push([0,0,0,0,0,5,true,plate,false,-(1+wrap(from+d))]);
  return rows.concat(steps);
}

// Each outgoing edge has at most four premeasured pieces. A turn is
// chosen only when BOTH halves clear the real plates. The ordinary walk
// remains available at short edges, landings and obstructed corners.
export function steer(edge,from,following,plate){
  let rows=edge.steps;
  if(!rows.length)return rows;
  const forward=axis(rows[0][0]),entry=from===undefined?0:difference(from,forward);
  const previous=Math.abs(entry)===frames.length+1;
  const head=previous && edge.bends?.[entry>0?1:0];
  const next=following?.steps[0],corner=next && difference(axis(next[0]),forward);
  const room=rows.length>=(head?2:1)*span;
  const tail=room && Math.abs(corner)===quarter && following.bends?.[corner>0?0:1] &&
    edge.bends?.[corner>0?3:2];
  if(head||tail)rows=(head||[]).concat(rows.slice(head?span:0,tail?-span:undefined),tail||[]);
  return orient(rows,from,plate);
}
