// Course X and Z are horizontal pixels. Height increases toward negative Y.
// The original terraces and their saved input path occupy the 48-pixel-wide
// central strip. New land joins that strip at its actual rendered edges.
export const courseHalfWidth=24;
const profiles=new WeakMap();

export function createSafesideDepth(map) {
  const first=map.spawn[1],trail=map.pickup.position[1],high=map.secret[1];
  const terraces=[
    // The north branch climbs away from the clearing to two exposed jumps.
    // Its last ramp returns to the same high shelf that holds the discovery.
    ['fern-bank',108,188,-110,-24,first,0,0x4f735a],
    ['fern-incline',188,342,-101,-51,first,-24,0x587660],
    ['split-root-turn',342,400,-191,-51,first-24,0,0x506954],
    ['canopy-incline',400,540,-180,-122,first-24,-35,0x66886a],
    ['canopy-vista',540,618,-246,-122,409,0,0x77936a],
    ['upper-root-ramp',618,741,-238,-178,409,-31,0x657e58],
    ['upper-root-landing',774,863,-234,-165,360,0,0x70875b],
    ['upper-root-lip',807,856,-165,-125,360,0,0x7c9161],
    ['hanging-ledge',813,862,-99,-56,341,0,0x809767],
    ['high-shelf-ascent',862,932,-96,-57,341,high-341,0x8ca06d],
    ['high-shelf-turn',932,977,-96,-57,high,0,0x8ba36c],
    ['high-shelf-return',932,977,-57,-24,high,0,0x849767],
    // The other side descends to the existing lower trail and its Jump pickup.
    ['clearing-side',66,139,24,111,first,0,0x547361],
    ['ravine-descent',139,286,58,107,first,37,0x566f60],
    ['ravine-turn',286,350,47,175,first+37,0,0x48675b],
    ['ravine-incline',350,480,125,173,first+37,trail-first-37,0x43665a],
    ['low-clearing',480,561,24,178,trail,0,0x4d7062],
    ['lower-lookout',505,570,178,260,trail,0,0x546b55],
    ['stone-root-rise',570,706,212,256,trail,-56,0x62745a],
    ['stone-root-landing',739,797,135,260,452,0,0x65795e],
    ['stone-root-rim',797,898,149,206,452,-27,0x688363],
    ['far-canopy-shoulder',898,969,127,206,425,0,0x738b65],
    ['far-canopy-traverse',969,1115,126,169,425,0,0x6b8462],
    ['far-canopy-return',1080,1140,24,126,425,0,0x668566]
  ];
  return {minZ:-246,maxZ:260,plates:terraces.map(([id,minX,maxX,minZ,maxZ,floor,gradeX,color])=>
    ({id,minX,maxX,minZ,maxZ,floor,gradeX,color}))};
}

function depthProfiles(map) {
  const bounds=new Set([-courseHalfWidth,courseHalfWidth]);
  for(const p of map.depthCourse.plates){bounds.add(p.minZ);bounds.add(p.maxZ);}
  const levels=[...bounds].sort((a,b)=>a-b);
  // Exact seams contain the touching surfaces on both sides. Cache only one
  // profile per interval and boundary, independent of subpixel precision.
  const slices=[];
  for(let n=0;n<=2*levels.length;n++){
    const i=n>>1;
    const z=n%2 ? levels[i] : i===0 ? -Infinity : i===levels.length ? Infinity : (levels[i-1]+levels[i])/2;
    const central=Math.abs(z)<=courseHalfWidth;
    const plates=map.depthCourse.plates.filter(p=>p.minZ<=z && z<=p.maxZ);
    if(central && !plates.length){slices.push(map);continue;}
    const platforms=central?[...map.platforms]:[],slopes=central?[...(map.slopes??[])]:[];
    for(const p of plates){
      const w=p.maxX-p.minX;
      if(p.gradeX)slopes.push([p.minX,p.floor,w,p.floor+p.gradeX]);
      else platforms.push([p.minX,p.floor,w]);
    }
    slices.push({...map,platforms,slopes});
  }
  const profile={levels,slices};profiles.set(map,profile);return profile;
}

export function courseDepthSlice(map,zFixed,scale) {
  if(!map.depthCourse || Math.abs(zFixed)<courseHalfWidth*scale)return map;
  const {levels,slices}=profiles.get(map)??depthProfiles(map);
  let first=0,last=levels.length;
  while(first<last){
    const mid=(first+last)>>1;
    if(levels[mid]*scale<zFixed)first=mid+1;else last=mid;
  }
  return slices[2*first+(first<levels.length && levels[first]*scale===zFixed?1:0)];
}
