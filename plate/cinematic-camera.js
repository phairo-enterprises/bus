import {plateFloorAt,plateContains,platesInBounds,solidsInBounds,supportBelow} from './tectonic-plates.js';
import {avatarRadius} from './plate-camera.js';
import {bonusCameraStations} from './bonus-scene.js';

export function cameraStations({map,devices}){
  if(map.bonus)return bonusCameraStations(map);
  if(devices?.length)return devices;
  return [{id:'start',name:'Start',x:map.spawn[0],y:map.spawn[1],z:map.space?.spawnZ??0},
    ...(map.checkpoints??[]).map((g,i)=>({id:'gate-'+i,name:g.label||'Gate '+(i+1),x:g.x,y:g.y,z:g.z??0})),
    ...(map.exit?[{id:'finish',name:'Finish',x:map.exit[0],y:map.exit[1],z:map.exit[2]??0}]:[])];
}

// Station data uses the same X, downward Y and Z as authored map positions.
// A fixed shot has one frame, a rail has two, a path may have any number.
// map.cameras = [{id,name,adjustable,frames:[{tick,eye:[x,y,z],target:[x,y,z]}]}]
// Time is the existing map clock. A redraw, pause or dropped frame cannot
// advance the path. Manual stations keep their authored aim after a crossing.
const point=([x,y,z])=>({x,y,z});
const valid=v=>Array.isArray(v) && v.length===3 && v.every(Number.isFinite);
function validTrack(track){
  return typeof track?.id==='string' && track.id && track.id!=='auto' &&
    typeof track.name==='string' && Array.isArray(track.frames) && track.frames.length &&
    track.frames.every((frame,i,list)=>Number.isSafeInteger(frame?.tick) && frame.tick>=0 &&
      (!i || frame.tick>list[i-1].tick) && valid(frame.eye) && valid(frame.target) &&
      frame.eye.some((n,j)=>n!==frame.target[j]));
}
function atTick(track,tick){
  const {frames}=track;
  const index=frames.findIndex(frame=>frame.tick>=tick);
  const b=frames[index<0?frames.length-1:index];
  if(index<=0 || b.tick===tick)return {...track,eye:point(b.eye),target:point(b.target)};
  const a=frames[index-1],t=(tick-a.tick)/(b.tick-a.tick);
  // Ease into each authored turn. A single straight rail has constant speed.
  const k=frames.length===2?t:t*t*(3-2*t);
  const blend=(start,end)=>point(start.map((v,i)=>v+(end[i]-v)*k));
  return {...track,eye:blend(a.eye,b.eye),target:blend(a.target,b.target)};
}

const degrees=180/Math.PI;
const halfAngle=Math.tan(23/degrees);
// A portrait window keeps the same minimum *horizontal* shot width.
export const cinematicFov=aspect=>2*degrees*Math.atan(halfAngle/Math.min(1,aspect));

// Clip the sight segment against a footprint before testing its height.
// In particular the space below a bridge is open. Extending its top down
// to the lowest floor would reject every opposing view of an underpass.
function crosses(eye,at,x0,x1,z0,z1,top,bottom,plate){
  let lo=0,hi=1;
  const dx=at.x-eye.x,dy=at.y-eye.y,dz=at.z-eye.z;
  if(dx){
    const l=(x0-eye.x)/dx,h=(x1-eye.x)/dx;
    lo=Math.max(lo,Math.min(l,h));hi=Math.min(hi,Math.max(l,h));
  }else if(eye.x<x0 || eye.x>x1)return false;
  if(dz){
    const l=(z0-eye.z)/dz,h=(z1-eye.z)/dz;
    lo=Math.max(lo,Math.min(l,h));hi=Math.min(hi,Math.max(l,h));
  }else if(eye.z<z0 || eye.z>z1)return false;
  if(lo>hi)return false;
  if(!plate)return Math.max(eye.y+lo*dy,eye.y+hi*dy)>=top && Math.min(eye.y+lo*dy,eye.y+hi*dy)<=bottom;
  const corners=plate.corners;
  if(corners){
    // Convex board footprints, including oblique ramps and Nook track.
    const [a,b,c]=corners;
    const sign=Math.sign((b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]));
    for(let i=0;i<corners.length;i++){
      const [x,z]=corners[i],[u,v]=corners[(i+1)%corners.length];
      const d=sign*((u-x)*(eye.z-z)-(v-z)*(eye.x-x)),rate=sign*((u-x)*dz-(v-z)*dx);
      if(rate>0)lo=Math.max(lo,-d/rate);
      else if(rate<0)hi=Math.min(hi,-d/rate);
      else if(d<0)return false;
      if(lo>hi)return false;
    }
  }
  const delta=t=>eye.y+dy*t-plateFloorAt(plate,eye.x+dx*t,eye.z+dz*t);
  const start=delta(lo),end=delta(hi);
  let lower=Math.min(start,end),upper=Math.max(start,end);
  if(corners && plate.nookTrack){
    // The two triangles meet at the first-to-third corner diagonal.
    const [x,z]=corners[0],[u,v]=corners[2];
    const t=((v-z)*(eye.x-x)-(u-x)*(eye.z-z))/((u-x)*dz-(v-z)*dx);
    if(t>lo && t<hi){const mid=delta(t);lower=Math.min(lower,mid);upper=Math.max(upper,mid);}
  }
  return upper>=0 && lower<=(plate.thickness??0);
}

export function clearCameraSight(map,eye,at,local=null){
  const x0=Math.min(eye.x,at.x),x1=Math.max(eye.x,at.x),z0=Math.min(eye.z,at.z),z1=Math.max(eye.z,at.z);
  const highest=Math.min(eye.y,at.y),lowest=Math.max(eye.y,at.y);
  if(map.space){
    for(const s of local?.solids??solidsInBounds(map,x0,x1,z0,z1)){
      if(local && (x1<s.x-s.halfWidth || x0>s.x+s.halfWidth || z1<s.z-s.halfDepth || z0>s.z+s.halfDepth))continue;
      const bottom=s.bottom??map.space.floor??Infinity;
      if(s.top>lowest || bottom<highest)continue;
      if(crosses(eye,at,s.x-s.halfWidth,s.x+s.halfWidth,s.z-s.halfDepth,s.z+s.halfDepth,s.top,bottom))return false;
    }
    for(const p of local?.plates??platesInBounds(map,x0,x1,z0,z1)){
      if(local && (x1<p.minX || x0>p.maxX || z1<p.minZ || z0>p.maxZ))continue;
      const y=p.floor;
      if(!p.nookTrack && (y+Math.min(0,p.gradeX||0)+Math.min(0,p.gradeZ||0)>lowest ||
         y+Math.max(0,p.gradeX||0)+Math.max(0,p.gradeZ||0)+(p.thickness??0)<highest))continue;
      if(crosses(eye,at,p.minX,p.maxX,p.minZ,p.maxZ,null,null,p))return false;
    }
  }else if(map.room){
    const top=map.room.floor-21;
    if(lowest>=top && highest<=top+6)for(const {from,to} of map.room.barriers??[]){
      const dx=to.x-from.x,dz=to.z-from.z,length=Math.hypot(dx,dz);
      if(!length)continue;
      const local=p=>({x:((p.x-from.x)*dx+(p.z-from.z)*dz)/length,y:p.y,
        z:((p.z-from.z)*dx-(p.x-from.x)*dz)/length});
      if(crosses(local(eye),local(at),0,length,-3,3,top,top+6))return false;
    }
  }else for(const [x,y,width] of map.platforms??[]){
    if(y>lowest || y+12<highest || x>x1 || x+width<x0)continue;
    if(crosses(eye,at,x,x+width,-24,24,y,y+12))return false;
  }
  return true;
}

// Project the whole physical sphere against the four sides of the lens.
// Never choose a shot by the player's heading or by the nearest cabinet.
function inFrame({eye,target},at,aspect){
  const x=target.x-eye.x,y=target.y-eye.y,z=target.z-eye.z;
  const horizontal=Math.hypot(x,z),length=Math.hypot(horizontal,y);
  if(!length)return false;
  const dx=at.x-eye.x,dy=at.y-eye.y,dz=at.z-eye.z;
  const side=horizontal?(dx*z-dz*x)/horizontal:dx;
  const up=horizontal?(dy*horizontal-y*(dx*x+dz*z)/horizontal)/length:dz;
  const depth=(dx*x+dy*y+dz*z)/length;
  const v=halfAngle/Math.min(1,aspect),h=v*aspect;
  return depth*h-Math.abs(side)>=avatarRadius*Math.hypot(1,h) && depth*v-Math.abs(up)>=avatarRadius*Math.hypot(1,v);
}

// The entrance aisles span four separate activities and several closely
// spaced cabinets. A shot covers the traversal, not a cabinet's nearest cell.
const distance2=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2;
const byFramingDistance=(a,b)=>distance2(a.eye,a.target)-distance2(b.eye,b.target);
const courtAngles=[
  ['Court aisle',[390,94,810],[390,375,24]],
  ['East bank',[1104,38,482],[360,364,22]],
  ['West bank',[-362,-16,468],[363,366,16]],
  // The slalom finishes facing the north edge. Look back through the
  // arch across the usable aisle, clear of the adjacent cabinet bank.
  ['North arch',[39,-398,-566],[375,375,16]],
  ['Court overhead',[920,-621,523],[371,381,21]],
  ['From the city',[272,-467,1152],[390,378,24]]
].map(([name,eye,target],i)=>({name,id:'court/'+i,eye:point(eye),target:point(target),adjustable:true}));
const entranceRoute=new Map([['Rat Race dash',1],['Hollow Soul jump',2],['Center jump',4],['Revive slalom',3]]);
const galleryAngles=[
  ['Motor hall',[1034,-244,382],[145,347,36]],
  ['West aisle',[-833,-1050,1242],[-818,350,38]],
  ['Gallery overlook',[-1024,-681,578],[-420,324,-96]]
].map(([name,eye,target],i)=>({name,id:'gallery/'+i,eye:point(eye),target:point(target),adjustable:true}));
const withinCourt=(map,p)=>map.id==='backup-strats' && !map.waitRoom && p.x>=-24 && p.x<=806 &&
  p.z>=-234 && p.z<=256 && p.y>=180 && p.y<=430;

const cellSize=480;
const cell=(v,start,end)=>Math.max(0,Math.min(Math.ceil((end-start)/cellSize)-1,Math.floor((v-start)/cellSize)));
const midpoint=(start,end,i)=>(start+cellSize*i+Math.min(end,start+cellSize*(i+1)))/2;
function zoneAt(map,actor,support){
  if(withinCourt(map,actor))return {id:'court'};
  // Rounded X and Z can place grounded feet just under a graded surface.
  // Start from the sphere centre to keep the actual supporting station.
  const p=support===undefined?
    supportBelow(map,actor.grounded?{x:actor.x,y:actor.y-avatarRadius,z:actor.z}:actor):support;
  if(map.id==='backup-strats' && !map.waitRoom && (p?.id==='west-cabinet-gallery'||p?.region==='arcade'))
    return {id:'gallery'};
  if(p && typeof p.id==='string' && !p.drifting){
    const i=cell(actor.x,p.minX,p.maxX),j=cell(actor.z??0,p.minZ,p.maxZ);
    const x=midpoint(p.minX,p.maxX,i),z=midpoint(p.minZ,p.maxZ,j);
    if(!p.corners || plateContains(p,x,z))return {id:'plate/'+encodeURIComponent(p.id)+'/'+i+'/'+j,
      surface:p,name:p.name??p.id,x,y:plateFloorAt(p,x,z),z,across:p.maxZ-p.minZ>p.maxX-p.minX};
  }
  const [i,j,k]=[actor.x,actor.y,actor.z??0].map(n=>Math.round(n/cellSize));
  return {id:'area/'+i+'/'+j+'/'+k,name:map.name??map.id,x:i*cellSize,y:j*cellSize,z:k*cellSize};
}
// Large surfaces are divided along their actual axes. Only the occupied
// cell's sightlines are expanded. Even very long decks do not allocate a
// map's worth of cameras, and a fixed bookmark can address a distant cell.
const angles=[
  ['Approach',132,229,597],['Reverse',-273,316,-641],
  ['Overlook',685,574,339],['Overhead',-400,962,405],['Wide',-350,734,-1010]
].map(([name,a,b,c])=>{
  // Nearest angular alternative first. Mirroring either horizontal axis
  // preserves the exact height and distance of the original lens.
  const alternatives=[[-a,c],[a,-c],[c,a],[-c,-a],[c,-a],[-c,a],[-a,-c]];
  alternatives.sort(([x,z],[u,v])=>(u-x)*a+(v-z)*c);
  return {name,a,b,c,alternatives};
});
function zoneViews(map,zone){
  if(zone.id==='court')return courtAngles;
  if(zone.id==='gallery')return galleryAngles;
  const {x,y,z,across,surface}=zone,target={x,y:y-48,z};
  // Collect possible blockers once for all shots in the occupied zone.
  const local={plates:[...platesInBounds(map,x-1100,x+1100,z-1100,z+1100)],
    solids:[...solidsInBounds(map,x-1100,x+1100,z-1100,z+1100)]};
  // Prefer an actual neighbouring surface to an arbitrary remote offset.
  // Look back from above its centre rather than moving the camera with the body.
  let adjacent,nearest=Infinity;
  for(const p of local.plates){
    if(p.drifting || p.id===surface?.id)continue;
    const px=(p.minX+p.maxX)/2,pz=(p.minZ+p.maxZ)/2;
    const distance=(px-x)**2+(pz-z)**2;
    if(distance<480**2 || distance>=nearest || distance>1100**2)continue;
    const py=plateFloorAt(p,px,pz);
    if(Math.abs(py-y)>480)continue;
    const eye={x:px,y:Math.min(py,y)-528,z:pz};
    if(!clearCameraSight(map,eye,target,local))continue;
    adjacent={id:zone.id+'/5',name:'From '+(p.name??p.id),adjustable:true,eye,target};
    nearest=distance;
  }
  const focus=surface?{x,y:y-avatarRadius,z}:null;
  const clear=(eye,at)=>clearCameraSight(map,eye,at,
    Math.abs(at.x-x)<=1100 && Math.abs(at.z-z)<=1100?local:null);
  let crossing;
  if(surface?.nookTrack){
    const {from:[x0,,z0],to:[x1,,z1]}=surface.nookTrack;
    const onTrack=(x,z)=>({x,y:plateFloorAt(surface,x,z)-avatarRadius,z});
    crossing=[onTrack(x0,z0),onTrack(x1,z1),onTrack((x0+x1)/2,(z0+z1)/2)];
  }
  const shots=angles.map(({name,a,b,c,alternatives},i)=>{
    const position=(u,v)=>({x:x+(across?v:u),y:y-b,z:z+(across?-u:v)});
    let eye=position(a,c);
    // A rounded area cell has no known walkable centre. Only reject an
    // embedded eye there. Preserve sight of a track's entry or exit.
    if(map.space && !clear(eye,focus??eye) && !crossing?.some(at=>clear(eye,at))){
      let open;
      for(const [u,v] of alternatives){
        const other=position(u,v);
        if(clear(other,focus??other) && (!crossing || clear(other,crossing[2]))){
          eye=other;open=null;break;
        }
        if(!open && clear(other,other))open=other;
      }
      if(open && !clear(eye,eye))eye=open;
    }
    return {id:zone.id+'/'+i,name:zone.name+' · '+name,adjustable:true,target,eye};
  });
  if(adjacent)shots.push(adjacent);
  return shots.sort(byFramingDistance);
}
// A saved view can point back across an unloaded courtyard tile. Rebuild
// the same sightlines from the stable catalog, including the source grade
// and slab thickness. Only a remote manual lookup needs this index.
const catalogPlates=new WeakMap();
function stationMap(map){
  const sites=map.space?.populationSites;
  if(!sites)return map;
  let plates=catalogPlates.get(sites);
  if(!plates){
    plates=sites.map(p=>p.owner?{...p,thickness:p.previewThickness??p.thickness,
      gradeX:p.previewGradeX??p.gradeX,gradeZ:p.previewGradeZ??p.gradeZ}:p);
    catalogPlates.set(sites,plates);
  }
  return {...map,space:{...map.space,plates}};
}
function lookupZone(map,id){
  const [type,name,a,b]=id.split('/');
  if((type==='court' || type==='gallery') && map.id==='backup-strats')return {id:type};
  if(type==='area' && [name,a,b].every(n=>Number.isSafeInteger(Number(n)*cellSize)))
    return {id,name:map.name??map.id,x:name*cellSize,y:a*cellSize,z:b*cellSize};
  if(type!=='plate' || !Number.isSafeInteger(+a) || !Number.isSafeInteger(+b))return null;
  const match=p=>encodeURIComponent(p.id)===name;
  const p=map.space?.plates?.find(match);
  if(!p || +a<0 || +b<0 || +a>=Math.ceil((p.maxX-p.minX)/cellSize) || +b>=Math.ceil((p.maxZ-p.minZ)/cellSize))return null;
  const x=midpoint(p.minX,p.maxX,+a),z=midpoint(p.minZ,p.maxZ,+b);
  return {id,surface:p,name:p.name??p.id,x,y:plateFloorAt(p,x,z),z,across:p.maxZ-p.minZ>p.maxX-p.minX};
}

export function createCinematicCamera(){
  let map,stations=[],tracks=[],nearby=[],zoneId,current,lastRoute,previousOpening,subject;
  let yaw=0,pitch=0,parked;
  function release(){current=lastRoute=previousOpening=parked=null;yaw=pitch=0;}
  function observe(actor,opening=false){
    subject=actor;
    if(previousOpening===opening)return;
    // Manual orbits belong to the same lens as the saved station and zoom.
    // A temporary title camera may be moved without rewriting that angle.
    if(opening){parked={yaw,pitch};yaw=pitch=0;}
    else if(parked){({yaw,pitch}=parked);parked=null;}
    current=lastRoute=null;previousOpening=opening;
  }
  function mount(scene,legacy){
    if(map?.id!==scene.id)release();
    else current=null;
    map=scene;nearby=[];zoneId=null;
    tracks=Array.isArray(map.cameras)?map.cameras.filter(validTrack):[];
    stations=legacy.map(({id,name,x,y,z=0,normalX=0,normalZ=1})=>({
      id,name,adjustable:true,eye:{x:x+normalX*610,y:y-263,z:z+normalZ*610},target:{x,y:y-42,z}
    }));
  }
  function refresh(actor,support){
    const zone=zoneAt(map,actor,support);
    if(zone.id===zoneId)return;
    zoneId=zone.id;nearby=zoneViews(map,zone);
  }
  function lookup(id){
    if(typeof id!=='string' || !id || id==='auto' || !map)return null;
    const existing=tracks.find(s=>s.id===id)??stations.find(s=>s.id===id)??nearby.find(s=>s.id===id);
    if(existing)return existing;
    const key=id.slice(0,id.lastIndexOf('/'));
    const source=stationMap(map);
    const zone=lookupZone(source,key);
    if(zone)return zoneViews(source,zone).find(s=>s.id===id);
    // Runtime additions such as a chat slab only exist in the live map.
    const live=source!==map && lookupZone(map,key);
    return live && zoneViews(map,live).find(s=>s.id===id);
  }
  function choices(id){
    if(subject && map)refresh(subject);
    // The menu progresses from close framing to an overshot. Keep the
    // automatic route's authored crossing order and saved ids intact.
    const ordered=nearby===courtAngles || nearby===galleryAngles?nearby.slice().sort(byFramingDistance):nearby;
    const list=[...tracks,...ordered,...stations];
    if(id && id!=='auto' && !list.some(s=>s.id===id)){
      const fixed=lookup(id);
      if(fixed)list.push(fixed);
    }
    return list;
  }
  function select(state,id,opening,aspect){
    const {actor}=state,previous=subject;
    observe(actor,opening);
    map=state.map;
    if(state.demoCamera?.shot)return current=state.demoCamera.shot;
    if(!opening && id && id!=='auto'){
      const shot=current?.id===id?current:lookup(id);
      if(shot)return current=shot.frames?atTick(shot,state.mapTick??0):shot;
    }
    const at={x:actor.x,y:actor.y-avatarRadius,z:actor.z??0};
    const usable=(s,p=at)=>inFrame(s,p,aspect) && clearCameraSight(map,s.eye,p);
    const route=opening && state.openingActivity;
    const change=route && lastRoute && route.finished!==lastRoute.finished;
    if(route)lastRoute=route;
    if(current && !change && usable(current))return current;
    const floor=supportBelow(map,at);
    refresh(actor,actor.grounded?floor:undefined);
    const options=nearby;
    if(zoneId==='court' && change){
      const i=entranceRoute.get(route.last?.name??route.name);
      // Make the cut at a completed activity, while the ball rests.
      const preferred=options[i];
      if(preferred && preferred!==current && usable(preferred))return current=preferred;
    }
    // Prefer cover of the incoming leg. A nearer view of a single point
    // must not cause rapid cuts when crossing adjacent cabinet boundaries.
    const ramp=floor && (floor.gradeX || floor.gradeZ || floor.nookTrack)?floor:null;
    let middle,near,next=route?.target && {...route.target,y:430-avatarRadius};
    if(!opening && current && previous){
      // A diagonal walk alternates rounded step directions at pixel
      // boundaries. Use the movement vector when aligned with actual travel.
      let x=actor.x-previous.x,z=at.z-(previous.z??0);
      const y=actor.y-previous.y,vx=actor.vx??0,vz=actor.vz??0;
      if(actor.grounded && vx*x+vz*z>0){
        const scale=Math.hypot(x,z)/Math.hypot(vx,vz);
        x=vx*scale;z=vz*scale;
      }
      const travel=Math.hypot(x,y,z);
      const distance=actor.grounded && (x || z)?Math.hypot(x,z):travel;
      if(distance && travel<=cellSize){
        const ahead=k=>{
          const p={x:at.x+x*k,y:at.y+y*k,z:at.z+z*k};
          // At a ramp exit the next supported position may be level.
          if(actor.grounded && ramp){
            const ground=supportBelow(map,p);
            if(ground){
              const h=plateFloorAt(ground,p.x,p.z)-avatarRadius;
              if(Math.abs(h-p.y)<avatarRadius)p.y=h;
            }
          }
          return p;
        };
        // Check the near half of the segment for thin intervening posts.
        middle=ahead(avatarRadius/distance);
        near=ahead(2*avatarRadius/distance);
        next=ahead(4*avatarRadius/distance);
      }
    }
    const height=ramp && plateFloorAt(ramp,at.x,at.z);
    // A rounded pose can just clear a lip for one frame. At a cut also
    // verify the centre ray at the continuous support height.
    const contact=near && ramp && actor.grounded!==false && height!==actor.y && Math.abs(height-actor.y)<avatarRadius
      ?{...at,y:height-avatarRadius}:null;
    let candidate,leg;
    const covers=shot=>{
      candidate??=shot;
      if((near && (!usable(shot,near) || !usable(shot,middle))) || (contact && !usable(shot,contact)))return false;
      leg??=shot;
      return !next || usable(shot,next);
    };
    for(const shot of options)if(usable(shot) && covers(shot))return current=shot;
    if(leg)return current=leg;
    // In a cramped passage, acquire a fixed eye *inside* the opening.
    // Keep that pose on subsequent frames until the subject leaves it.
    // Under a low bridge the horizontal shoulder ray may be the only
    // opening. Even the last resort must frame a complete 32-unit sphere.
    // On an uphill exit the far end of a level eye can be buried under
    // the ramp. Measure lift from the higher floor within that same slab.
    for(const reach of [224,96,3*avatarRadius])for(const lift of [reach/3,0]){
      for(const [dx,dz] of [[0,1],[1,0],[0,-1],[-1,0]]){
        const eye={x:at.x+reach*dx,y:at.y-lift,z:at.z+reach*dz};
        if(ramp && plateContains(ramp,eye.x,eye.z)){
          eye.y+=Math.min(0,plateFloorAt(ramp,eye.x,eye.z)-height);
        }
        if(!clearCameraSight(map,eye,at))continue;
        const shot={id:'passage',name:map.name,eye,target:at,adjustable:true};
        if(!near || covers(shot))return current=shot;
      }
    }
    // No eye can see a centre inside a solid. Keep a framed view while
    // crossing the overlap instead of alternating blind stations.
    if(!candidate && current && inFrame(current,at,aspect))return current;
    return current=leg??candidate??options.find(s=>inFrame(s,at,aspect))??options[0];
  }
  function frame(camera,center,state,id,opening,aspect){
    const shot=select(state,id,opening,aspect);
    const {target,eye}=shot;
    center.set(target.x,-target.y,target.z);
    const x=eye.x-target.x,y=target.y-eye.y,z=eye.z-target.z;
    if(!shot.adjustable || (!yaw && !pitch)){
      camera.position.set(eye.x,-eye.y,eye.z);
    }else{
      const angle=Math.atan2(x,z)+yaw,tilt=Math.atan2(y,Math.hypot(x,z))+pitch;
      const radius=Math.hypot(x,y,z),plan=radius*Math.cos(tilt);
      camera.position.set(target.x+plan*Math.sin(angle),-target.y+radius*Math.sin(tilt),target.z+plan*Math.cos(angle));
    }
    return shot;
  }
  function orbit(dx,dy){
    if(current && !current.adjustable)return;
    if(Number.isFinite(dx))yaw=(yaw-dx*.008)%(2*Math.PI);
    if(Number.isFinite(dy))pitch=(pitch+dy*.006)%(2*Math.PI);
  }
  return {mount,choices,frame,release,orbit,has:id=>!!lookup(id),
    observe,
    get yaw(){return yaw;},get pitch(){return pitch;},
    restore(a,b){yaw=a;pitch=b;}};
}
