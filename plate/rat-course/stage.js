// Rat Race Looking Glass · Safe Side Jungle adaptation. MAX units, Y down.
// s9-lg-* identifies adapted MAX boxes in the registered S9 replay format.
// The R11 capture stays immutable. R06 00:15.750–19.933 establishes the
// turn and uphill direction. R11 02:35.567–35.700 establishes the side
// plank. The splice, lane, clearances and seat assignments are adaptations.
import {standingOn} from '../survey-support.js';

export const openingId='rat-001/safe-side-practice-1';
export const openingDigest='fd2fc945f569de442f276812ec5f604d9ab5b9b5a077b343c4f88cfe2d249eca';

// Use the existing graded board primitive. The same four points supply
// both the visible cap and the continuous floor for the body center.
export function openingPlate({id,points:v,box,group,ink}){
  if(!/^(?:s9-lg-(outlet|rise|hills|track)-|s9-basin-04-00[23]$)/.test(id))return;
  const {minX,maxX,minZ,maxZ}=box,floor=v[3][1],gradeZ=v[7][1]-floor;
  const thickness=v[0][1]-floor;
  return {id,region:group,color:ink,minX,maxX,minZ,maxZ,floor,gradeZ,thickness,
    corners:[3,7,6,2].map(j=>[v[j][0],v[j][2]])};
}

export function openingGroups(survey){
  const [ox,oy,oz]=survey.registration;
  const add=[];
  const native=([x,y,z])=>[x+ox,oy-y,z+oz];
  const encode=(ink,pts)=>[ink,pts.flatMap(([x,y,z])=>[x-ox,oy-y,z-oz].map(Math.round))];
  const interpolate=(a,b,t)=>a.map((v,j)=>v+t*(b[j]-v));
  const plank=(ink,start,end,h=24)=>{
    const [a,b]=start,[d,c]=end;
    const down=([x,y,z])=>[x,y+h,z];
    return encode(ink,[down(a),down(b),b,a,down(d),down(c),c,d]);
  };
  function revise(id,[ink,vertices]){
    const v=Array.from({length:8},(_,i)=>native(vertices.slice(3*i,3*i+3)));
    // Keep both partition ridges. Shorten the lower edge only over the
    // passage between the lower switchback and the old audience slope.
    if(id==='s9-tee-02-003'||id==='s9-tee-02-004'){
      const tail=id.endsWith('003');
      const split=v.slice(0,4).map((p,i)=>interpolate(p,v[i+4],tail ? .635 : .39));
      const [lo,hi]=tail?[split,v.slice(4)]:[v.slice(0,4),split];
      const raised=s=>[interpolate(s[3],s[0],.34),interpolate(s[2],s[1],.34),s[2],s[3]];
      add.push(encode(ink,[...raised(lo),...raised(hi)]));
      return encode(ink,tail?[...v.slice(0,4),...split]:[...split,...v.slice(4)]);
    }
    // Keep the inside turn at the measured green boundary. Both blades
    // share a complete edge and rise toward the transverse plank.
    if(id==='s9-basin-04-003')return plank(ink,[[100,278,-4632],[428,278,-4632]],
      [[12,224,-4368],[373,224,-4368]],36);
    if(id==='s9-basin-04-002')return plank(ink,[[12,224,-4368],[373,224,-4368]],
      [[64,32,-4112],[350,32,-4112]],27);
    if(id==='s9-basin-04-005')return plank(ink,[[492,267,-4714],[516,258,-4714]],
      [[355,156,-4080],[379,147,-4080]],15);
    return [ink,vertices];
  }
  const groups=survey.groups.map(([name,type,rows])=>
    [name,type,rows.map((row,index)=>name==='s9-tee-02'||name==='s9-basin-04'?
      revise(name+'-'+String(index+1).padStart(3,'0'),row):row)]);
  groups.push(['s9-lg-divider','looking-glass-start',add]);
  groups.push(['s9-lg-line','looking-glass-start',[
    plank(0xacffaa,[[206,306,-4856],[439,306,-4856]],[[100,278,-4632],[428,278,-4632]],32),
    plank(0x9be784,[[172,240,-4820],[312,275,-4820]],[[102,288,-4580],[312,323,-4580]],24)
  ]]);
  groups.push(['s9-lg-audience','looking-glass-start',[
    plank(0xd4c18a,[[441,-318,-6514],[510,-302,-6455]],[[235,-53,-6387],[345,-27,-6290]],24)
  ]]);
  // Descending return bank and transverse head of the switchback. The
  // plank is still exposed over the gap on the outside of the crease.
  groups.push(['s9-lg-bank','looking-glass-start',[
    plank(0xcfbe8d,[[-380,-56,-5708],[-128,-17,-5708]],[[-380,308,-5058],[-128,347,-5058]],34),
    plank(0xd6c799,[[-380,-164,-6140],[-44,-112,-6140]],[[-380,-56,-5708],[-44,-4,-5708]],26)
  ]]);
  // Walkable descent next to the measured paired takeoffs. Leave the
  // transverse jump, tall pillars, outer plank and low route open.
  groups.push(['s9-lg-outlet','looking-glass-start',[
    plank(0x73de56,[[-268,8,-2960],[124,8,-2960]],[[-620,430,-2192],[-425,430,-2192]],36),
    plank(0x9aee82,[[64,32,-4112],[350,32,-4112]],[[-58,48,-3600],[352,48,-3600]],24),
    plank(0x81e066,[[-58,48,-3600],[352,48,-3600]],[[-268,8,-2960],[124,8,-2960]],30)
  ]]);
  // Adapted connections on the existing 25 / 50 / 75 coin route.
  // The track stations are [z, surface Y, left, right]. All transitions
  // share an entire lip. The lower R11 floor remains reachable on misses.
  const edge=([z,y,x0,x1])=>[[x0,y,z],[x1,y,z]];
  const run=(a,b,ink,h)=>plank(ink,edge(a),edge(b),h);
  const chain=(name,path,colors,depth=34)=>{
    const parts=path.slice(1).map((p,i)=>run(path[i],p,colors[i%colors.length],depth));
    groups.push([name,'looking-glass-course',parts]);return parts;
  };
  const stone=0xc9b78e,leaves=0x7be854,moss=0x96c980,bark=0x957955;
  const rise=chain('s9-lg-rise',[
    [1024,430,-5150,-4734],[1810,260,-5360,-4810],[2130,260,-5290,-4700],
    [2520,92,-5310,-4600],[2630,92,-5310,-4600]
  ],[leaves,stone,moss,stone]);
  // A cut in the upper tier. Keep a walk on both sides, including the
  // center coin line. The initial and final cross-pieces span both arms.
  rise.push(run([2630,92,-5310,-5140],[3040,92,-5390,-5190],moss,40),
    run([2630,92,-5078,-4600],[3040,92,-5054,-4700],stone,40),
    run([3040,92,-5390,-4700],[3440,92,-5320,-4790],stone,40),
    run([3440,92,-5320,-4790],[4300,430,-5160,-4650],leaves,40));
  chain('s9-lg-hills',[
    [11712,430,-3880,-3350],[12736,296,-4020,-3330],[13080,296,-3890,-3270],
    [13780,430,-3940,-3370]
  ],[moss,leaves,moss]);
  chain('s9-lg-track',[
    [14400,430,-4030,-3280],[15120,260,-3910,-3350],[15760,260,-3860,-3240],
    [16500,430,-3900,-3380]
  ],[leaves,stone,moss]);
  // Reuse the same three-piece post and span at the tier, hill and rail.
  // Posts terminate in the existing floor. Short bends leave the view
  // open to the next pickup, with the original coils above the last span.
  const lintels=[];
  function span(x0,x1,z,top,depth,slip){
    const part=(a,b,y,h,ink,over=0)=>run([z-over,y,a,b],[z+depth+over,y,a+slip,b+slip],ink,h);
    lintels.push(part(x0,x0+94,top,430-top,bark),part(x1-94,x1,top,430-top,stone),
      part(x0-53,x1+68,top-66,66,moss,44));
  }
  span(-5500,-4530,1800,38,166,65);
  span(-5450,-4450,2380,-126,208,-35);
  span(-5500,-4490,3180,-118,136,-64);
  span(-4170,-3060,12628,80,454,56);
  span(-4060,-3100,15240,82,378,-52);
  groups.push(['s9-lg-span','looking-glass-course',lintels]);
  return groups;
}

const normalized=a=>{const d=Math.hypot(...a);return a.map(v=>v/d);};
export function openingGrid(survey,terrain){
  const seats=survey.lineup.seats.map(seat=>{
    if(seat.number<=50||seat.number>=93)return seat;
    const i=seat.number-51,row=Math.floor(i/2),right=i%2;
    const x=-242-66*right,z=-5994+42*row+9*right+(row>=7?22:0);
    const upper=z< -5708,support=upper?'s9-lg-bank-002':'s9-lg-bank-001';
    const foot=standingOn(terrain.space,x,z,support);
    if(!foot)throw Error('Unoccupied lower lane at block '+seat.number);
    const dx=52/336,dz=upper ? .25 : .56;
    const y=-56+dz*(z+5708)+dx*(x+380);
    return {...seat,x,y:foot[1],z,support,surface:[x,y,z],normal:normalized([dx,-1,dz]),
      forward:normalized([0,-dz,-1])};
  });
  return {...survey.lineup,seats};
}
