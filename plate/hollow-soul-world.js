import {hollowSoulDistrictLocations as hollowSoulLocations,hollowSoulLinks} from './hollow-soul-atlas.js';
import {hollowSoulScenery,hollowSoulFloorColors} from './hollow-soul-scenery.js';
export {hollowSoulLocations};

// World placement in plate pixels. Each named space has its own usable footprint
// and physical scenery. The centre lane stays open as furniture rises along the wall.
const spaceWidth=116,spaceDepth=150;
const sites=new Map(hollowSoulLocations.map(site=>[site.id,{...site,
  x:Math.round(site.column*820),z:Math.round(site.row*665)}]));
function plate(id,region,color,minX,maxX,minZ,maxZ,floor,thickness) {
  return {id:'hollow-'+id,region:'hollow-'+region,color,minX,maxX,minZ,maxZ,floor,thickness};
}
function spaceCenter(site,index){
  return site.x+(index-(site.spaces.length-1)/2)*spaceWidth;
}
const landforms={
  A0:'yard',A1:'market',A2:'sluice',A3:'sluice',B0:'yard',B1:'market',B2:'reservoir',B3:'sluice',
  W0:'bank',D1:'works',R1:'terrace',C0:'kiln',W1:'chalk',W2:'terrace',E0:'gatehouse',E1:'works',E2:'yard',
  EA:'gatehouse',EB:'works',C1:'bank',R2:'viaduct',W3:'ridge',D2:'flood',R3:'bank',C2:'terrace',
  W4:'sluice',D3:'reservoir',W5:'viaduct',D4:'works',D5:'sluice',R4:'bank',K1:'dripcut',
  K2:'splitback',K3:'bore',O1:'cellar',O2:'flood'
};
function addLandform(result,site,anchor){
  const type=landforms[site.id];
  if(!type)return;
  const x=anchor.x+site.x,z=anchor.z+site.z,half=spaceWidth*site.spaces.length/2;
  function piece(id,color,x0,x1,z0,z1,height,thickness,gradeZ=0){
    const p=plate(site.id+'-land-'+id,'land',color,x+x0,x+x1,z+z0,z+z1,anchor.y-height,thickness);
    if(gradeZ)p.gradeZ=gradeZ;
    result.push(p);
  }
  const stone=0x616d76,rock=0x465761,pale=0xb5b5a9,brick=0x895f56,iron=0x4f5966,wood=0x937954;
  if(['dripcut','splitback','bore','cellar','gatehouse'].includes(type)){
    const vault=type==='bore'?iron:type==='gatehouse'?brick:rock;
    const roofline=type==='cellar'?71:type==='gatehouse'?95:112;
    // Elevated roof spans leave the original floor and every central junction
    // open underneath. Splitback has a real skylight between its two shelves.
    const gap=type==='splitback'?56:4;
    piece('west-vault',vault,-half+9,-gap,-57,56,roofline,17);
    piece('east-vault',vault,gap,half-9,-57,56,roofline+(type==='splitback'?22:0),17);
    for(const [i,px] of [-half+22,half-22].entries()){
      piece('north-pier-'+i,vault,px-9,px+9,-63,-48,roofline,roofline);
      piece('south-pier-'+i,stone,px-9,px+9,48,63,roofline,roofline);
    }
    if(type==='dripcut')piece('seep',0x558d91,-half+14,half-14,67,94,-4,8);
    return;
  }
  if(['bank','flood','reservoir','sluice'].includes(type)){
    piece('water',0x537b80,-half,half,75,141,-14,9);
    piece('outer-bank',stone,-half,half,136,155,6,28);
    const count=type==='reservoir'?3:type==='sluice'?2:1;
    for(let i=0;i<count;i++){
      const at=Math.round(half*(-.68+1.36*i/Math.max(1,count-1)));
      piece('crosswalk-'+i,wood,at-15,at+15,69,145,1,9);
    }
    if(type==='flood')piece('tide-line',0x9fa397,-half+5,half-5,136,141,10,3);
    return;
  }
  if(['terrace','chalk','ridge','viaduct'].includes(type)){
    const top=type==='viaduct'?53:39,lip=type==='chalk'?pale:stone;
    piece('approach',lip,-half+10,-half+63,74,166,0,13,-top);
    piece('crest',lip,-half+10,half-10,166,205,top,type==='viaduct'?11:48);
    if(type==='viaduct'){
      for(const [i,px] of [-half+27,half-27].entries())piece('pillar-'+i,stone,px-11,px+11,171,199,top-11,top-11);
    }
    return;
  }
  if(type==='works'||type==='kiln'){
    // A raised header runs parallel to the district floor. Its outlet sleeves
    // and stack vary with the ironworks or the ceramic street it serves.
    const color=type==='kiln'?brick:iron;
    piece('header',color,-half+9,half-9,75,91,47,10);
    for(const [i,px] of [-half+20,half-20].entries()){
      piece('stack-'+i,color,px-9,px+9,73,94,50+24*i,50+24*i);
      piece('rim-'+i,stone,px-12,px+12,70,97,55+24*i,5);
    }
    return;
  }
  piece('covered-bay',type==='market'?0x75876d:wood,-half+8,half-8,77,125,54,8);
  for(const [i,px] of [-half+18,half-18].entries())piece('post-'+i,wood,px-5,px+5,109,122,46,46);
  piece('bay-floor',stone,-half+8,half-8,74,125,0,12);
}
export function hollowSoulPlaceAt(anchor,x,z){
  const localX=x-anchor.x,localZ=z-anchor.z;
  for(const site of sites.values()){
    if(Math.abs(localZ-site.z)>spaceDepth/2)continue;
    const index=Math.floor((localX-site.x)/spaceWidth+site.spaces.length/2);
    if(index>=0 && index<site.spaces.length){
      const space=site.spaces[index][0];
      return space===site.name?site.name:site.name+' · '+space;
    }
  }
  return null;
}

export function hollowSoulWorldPlates(anchor){
  const result=[];
  const paved=[];
  for(const site of sites.values()){
    for(const [i,[label,kind]] of site.spaces.entries()){
      const x=anchor.x+spaceCenter(site,i),z=anchor.z+site.z,id=site.id+'-'+i;
      const surface=plate(id,site.context,hollowSoulFloorColors[site.context],x-spaceWidth/2,x+spaceWidth/2,
        z-spaceDepth/2,z+spaceDepth/2,anchor.y,12);
      surface.name=site.name+' · '+label;
      result.push(surface);
      const scale=1.8;
      for(const [n,[dx,dy,dz,w,h,d,color]] of hollowSoulScenery(kind).entries()){
        const cx=x+dx*scale,cz=z-44+dz*scale;
        result.push(plate(id+'-prop-'+n,'structure',color,
          Math.round(cx-w*scale/2),Math.round(cx+w*scale/2),Math.round(cz-d*scale/2),Math.round(cz+d*scale/2),
          anchor.y-Math.round((dy+h/2)*scale),Math.max(1,Math.round(h*scale))));
      }
    }
    addLandform(result,site,anchor);
    const half=site.spaces.length*spaceWidth/2;
    paved.push([anchor.x+site.x-half,anchor.x+site.x+half,anchor.z+site.z-spaceDepth/2,anchor.z+site.z+spaceDepth/2]);
  }
  function road(id,rectangle){
    let gaps=[rectangle];
    for(const [ax,bx,az,bz] of paved){
      gaps=gaps.flatMap(([x0,x1,z0,z1])=>{
        const loX=Math.max(x0,ax),hiX=Math.min(x1,bx),loZ=Math.max(z0,az),hiZ=Math.min(z1,bz);
        if(loX>=hiX || loZ>=hiZ)return [[x0,x1,z0,z1]];
        return [[x0,loX,z0,z1],[hiX,x1,z0,z1],[loX,hiX,z0,loZ],[loX,hiX,hiZ,z1]]
          .filter(([left,right,near,far])=>left<right && near<far);
      });
      if(!gaps.length)break;
    }
    for(const [i,rect] of gaps.entries())result.push(plate(id+'-'+i,'road',0x625f59,...rect,anchor.y,12));
    paved.push(rectangle);
  }
  // Outdoor paths represent the authored adjacencies. Entering these exhibition
  // spaces never invokes a campaign action, claims its credits or changes its bike.
  for(const [a,b] of hollowSoulLinks){
    const from=sites.get(a),to=sites.get(b),id=a+'-'+b;
    const x0=anchor.x+from.x,z0=anchor.z+from.z,x1=anchor.x+to.x,z1=anchor.z+to.z;
    if(x0!==x1)road(id+'-x',[Math.min(x0,x1)-22,Math.max(x0,x1)+22,z0-22,z0+22]);
    if(z0!==z1)road(id+'-z',[x1-22,x1+22,Math.min(z0,z1)-22,Math.max(z0,z1)+22]);
  }
  return result;
}
