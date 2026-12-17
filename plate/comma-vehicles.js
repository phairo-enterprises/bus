import {arcadeColors as ink} from './arcade-palette.js';
import {atCarDoor} from './driving-avatars.js';
import {clearCameraSight} from './cinematic-camera.js';
import {avatarRadius} from './plate-camera.js';
import {vehicleFinish,vehicleSurface} from './vehicle-finish.js';

// Comma 4 MAX 2299 / 8e243fcb, mici/onroad/world_trail.py, _CAR.
// These are marker offsets in original paint order, not screen-facing art.
// The rear elevation supplies x and v. Give each point a depth or height,
// solving v = offset + z sin(elevation) - y cos(elevation) for the other.
export const commaMarker=Object.freeze({
  rim:[[-21,18],[-17,25],[17,25],[21,18],[18,-10],[13,-23],[-13,-23],[-18,-10]],
  bumper:[[-18,19],[-14,22],[14,22],[18,19],[18,8],[-18,8]],
  coach:[[-18,14],[18,14],[18,-4],[14,-19],[10,-22],[-10,-22],[-14,-19],[-18,-4]],
  windshield:[[-13,-11],[13,-11],[11,-17],[-11,-17]],
  roof:[[-12,-1],[12,-1],[12,-10],[9,-12],[-9,-12],[-12,-10]],
  backlight:[[-14,7],[14,7],[11,-1],[-11,-1]],
  reflection:[[-11,1],[-1,6],[11,6],[9,1]],
  left:[[-18,9],[-14,7],[-11,-1],[-14,-15],[-18,-4]],
  right:[[14,7],[18,9],[18,-4],[14,-15],[11,-1]],
  deck:[[-17,12],[17,12],[14,8],[-14,8]],
  bar:[[-18,16],[18,16],[18,12],[-18,12]],
  tailL:[[-17,15],[-8,15],[-6,12],[-17,12]],
  tailR:[[8,15],[17,15],[17,12],[6,12]],
  plate:[[-5,20],[5,20],[5,17],[-5,17]]
});
// Fit only the displayed resident inside the close car. The actual eye,
// collision radius and survey retain their normal world coordinates.
export const seatedShell=Object.freeze({lower:6,scale:.5});
const seatedForms=new Set(['compact','tourer','runabout','launch','coupe','van']);
// The smaller passenger cells use the local car's seated portrait size.
// Never scale the actual occupant, its locator, or the two existing pilots.
export function passengerScale(form){
  return seatedForms.has(form)?seatedShell.scale:1;
}
const m=commaMarker,sine=.455,cosine=Math.sqrt(1-sine*sine),offset=13.4;
const atDepth=([x,v],z)=>[x,(offset+z*sine-v)/cosine,z];
const atHeight=([x,v],y)=>[x,y,(v-offset+y*cosine)/sine];
const front=[0,0,-1],back=[0,0,1],up=[0,1,0],down=[0,-1,0];
const sides=[-1,1];
const side=s=>[s,0,0];
const along=(p,q,k)=>p.map((x,i)=>x+(q[i]-x)*k);
const other=([x,y,z])=>[-x,y,z];
const pairs=(a,b)=>[a,other(a),other(b),b];
const top=28,hood=-33,rear=28,tail=37,nose=-55.5,roadScale=1.16;

// At the LA cabinet the car door is exactly beside the observer, bisected
// by the rear plane. The selected vehicle can share the subject pass while
// within boarding reach. Keep normal world cuts elsewhere and across walls.
// The resident stays in charge of the World, including every other object.
const witnesses=[[0,0],[0,nose],[0,tail],[m.rim[0][0],0],[m.rim[3][0],0]];
export function focusedCar(state,lens){
  const {actor,map,drivingBodies:d}=state,car=d?.car;
  if(!car)return false;
  if(d.mounted)return true;
  if(!lens || lens.target!==car || !atCarDoor(actor,car))return false;
  if((car.x-actor.x)*actor.lookX+(car.z-actor.z)*actor.lookZ<0)return false;
  const eye={x:actor.x,y:actor.y-avatarRadius,z:actor.z};
  const c=Math.cos(d.bearing??0)*roadScale,s=Math.sin(d.bearing??0)*roadScale;
  return witnesses.every(([x,z])=>clearCameraSight(map,eye,
    {x:car.x+x*c+z*s,y:car.y-avatarRadius,z:car.z-x*s+z*c}));
}

// The two outside edges meet at the rear haunch. Recover their width at
// each door and wing corner instead of imposing a constant-width chassis.
function flankWidth(y,z){
  const v=offset+z*sine-y*cosine;
  const [a,b]=z< -22 && v<m.rim[4][1]?[m.rim[5],m.rim[4]]:[m.rim[4],m.rim[3]];
  return a[0]+(b[0]-a[0])*(v-a[1])/(b[1]-a[1]);
}

// A triangular section leaves a highlight and two sides at any bearing.
// Both ends meet the body or another section unless explicitly capped.
function strut(shape,a,b,wa,wb,paint,shade,caps=0){
  const axis=b.map((x,i)=>x-a[i]),vertical=Math.abs(axis[1])>Math.abs(axis[2]);
  const section=([x,y,z],[w,h])=>vertical?
    [[x-w,y,z-h],[x+w,y,z-h],[x,y,z+h]]:
    [[x-w,y+h,z],[x+w,y+h,z],[x,y-h,z]];
  const start=section(a,wa),end=section(b,wb);
  const normals=vertical?[front,side(1),side(-1)]:[up,side(1),side(-1)];
  for(let i=0;i<3;i++){
    const j=(i+1)%3;
    shape.face([start[i],start[j],end[j],end[i]],i===1?shade:paint,normals[i]);
  }
  if(caps&1)shape.face(start,shade,axis.map(v=>-v));
  if(caps&2)shape.face(end,paint,axis);
  return end;
}


// Four long faces connect each pair of rims. A pocket replaces the matching
// opening in its parent panel, so nothing fills or overprints the opening.
const shift=(p,n,d)=>p.map((v,i)=>v+n[i]*d);
const sample=([a,b,c,d],u,v)=>along(along(a,b,u),along(d,c,u),v);
const cut=(q,u,v,w=1-u,h=1-v)=>[sample(q,u,v),sample(q,w,v),sample(q,w,h),sample(q,u,h)];
const step=(q,n,depth,u,v)=>cut(q,u,v).map(p=>shift(p,n,depth));
function band(shape,outer,inner,n,colors){
  for(let i=0;i<outer.length;i++){
    const j=(i+1)%outer.length;
    shape.face([outer[i],outer[j],inner[j],inner[i]],colors[i]??colors,n);
  }
}
function lamp(hull,near,rim,n,color,accent){
  if(!near){hull.face(rim,color,n);return;}
  // A thinner bezel keeps both short rear lenses readable from the LA seat.
  const tail=color===ink.red;
  const socket=tail?step(rim,n,-.56,.025,.044):step(rim,n,-.86,.055,.12);
  const lens=tail?step(socket,n,.31,.017,.035):step(socket,n,.49,.045,.075);
  band(hull,rim,socket,n,[ink.ambient,ink.cave,ink.cave,ink.ambient]);
  band(hull,socket,lens,n,[accent,ink.ambient,color,ink.cave]);
  hull.face(lens,color,n);
}

// Use the Pylon's construction at the actual body stations. The enamel
// foot and cap turn into a stepped reveal. A white spine sits *behind*
// the tinted pane. Leave the rest of the opening clear through the shell.
function insetPanel(hull,cover,outer,n,accent){
  if(!cover){
    // At range keep the colored centre between two solid enamel rails.
    hull.face(cut(outer,0,0,1,.16),ink.wire,n);
    hull.face(cut(outer,0,.16,1,.86),accent,n);
    hull.face(cut(outer,0,.86,1,1),ink.wire,n);
    return;
  }
  const rim=step(outer,n,-.08,.075,.116);
  const pane=step(rim,n,-.42,.049,.064);
  band(hull,outer,rim,n,[accent,ink.wire,accent,ink.wire]);
  band(hull,rim,pane,n,[ink.cave,ink.ambient,ink.wire,ink.cave]);
  // Fold the wire back into the foot and cap at the edges of the opening.
  const roots=cut(pane,.25,0,.41,1);
  const spine=step(roots,n,-.22,.12,.06);
  band(hull,roots,spine,n,[accent,ink.ambient,ink.wire,ink.ambient]);
  hull.face(spine,ink.wire,n);
  cover.face(pane,accent,n);
}

// The trailing stile carries the pull. Split the skin at the stile so
// neither the door skin nor the pocket fills the new glass opening.
function doors(hull,cover,s,span,y0,y1,z0,z1,accent,single=false,seamAt=[.463,.506]){
  const n=side(s),point=(y,z)=>[s*span(y,z),y,z];
  const frame=[point(y0,z0),point(y0,z1),point(y1,z1),point(y1,z0)];
  const sill=cut(frame,0,0,1,.16),bay=cut(frame,0,.16,1,1);
  const seam=[sample(bay,seamAt[0],0),sample(bay,seamAt[1],1)];
  const leaves=single?[bay]:[[bay[0],seam[0],seam[1],bay[3]],[seam[0],bay[1],bay[2],seam[1]]];
  const split=single?.7:.575;
  if(!cover){
    hull.face(sill,ink.cave,n);
    for(const panel of leaves){
      insetPanel(hull,null,cut(panel,0,0,split,1),n,accent);
      hull.face(cut(panel,split,0,1,1),ink.wire,n);
    }
    return;
  }
  // Anchor the outside fold on the original flank station so the lower
  // sill keeps exactly the previous maximum beam and wheel clearance.
  const chine=cut(frame,.024,.042,.976,.128).map(p=>shift(p,n,.53));
  band(hull,sill,chine,n,[ink.cave,ink.ambient,accent,ink.ambient]);
  const slot=cut(chine,.377,.16,.612,.91);
  band(hull,chine,slot,n,ink.ambient);
  const a=shift(sample(slot,.32,.17),n,-.47),b=shift(sample(slot,.42,.86),n,-.47);
  const c=shift(sample(slot,.63,.17),n,-.25),d=shift(sample(slot,.76,.86),n,-.25);
  hull.face([slot[0],a,b,slot[3]],ink.purple,n);
  hull.face([a,c,d,b],ink.cyan,n);
  hull.face([c,slot[1],slot[2],d],ink.green,n);
  hull.face([slot[0],slot[1],c,a],ink.cave,n);
  hull.face([slot[3],slot[2],d,b],ink.cave,n);
  for(const panel of leaves){
    const joint=step(panel,n,-.49,single?.007:.014,.016);
    const skin=step(joint,n,.68,single?.005:.01,.012);
    band(hull,panel,joint,n,ink.cave);
    band(hull,joint,skin,n,[ink.ambient,ink.ambient,accent,ink.ambient]);
    const grip=cut(skin,single?.764:.647,.681,single?.873:.841,.789);
    const pocket=step(grip,n,-.87,.075,.16);
    insetPanel(hull,cover,cut(skin,0,0,split,1),n,accent);
    band(hull,cut(skin,split,0,1,1),grip,n,ink.wire);
    band(hull,grip,pocket,n,[accent,ink.ambient,ink.cave,ink.ambient]);
    hull.face(pocket,ink.cave,n);
  }
}

// Shared swept brow, inset eyes and a short intake above the splitter.
// Return the outside profile so the adjoining fenders meet every edge.
function nosePanel(hull,near,heel,cap,accent){
  // Tuck the splitter beneath the original smile. The sockets stay
  // attached to the old cheek line and the leading point stays fixed.
  const cheek=along(heel,cap,.43),lip=shift(along(heel,cap,.16),front,1.2);
  const chin=[heel[0]-.92,heel[1]+.96,heel[2]+1.15];
  lip[0]-=.44;lip[1]+=.46;
  const mid=p=>[0,p[1],p[2]];
  if(!near){
    // One cut per eye holds the expression a few pixels across.
    hull.face(pairs(chin,cheek),ink.cave,front);
    for(const s of sides){
      const a=s<0?other(cheek):cheek,b=s<0?other(cap):cap;
      const x=along(mid(a),a,.43),y=along(mid(b),b,.28);
      hull.face([mid(a),x,y,mid(b)],ink.ambient,front);
      hull.face([x,a,b,y],ink.wire,front);
    }
    return [chin,cheek,cap];
  }
  const smile=shift(mid(cheek),front,.94),spine=shift(mid(lip),front,1.14);
  for(const s of sides){
    const p=v=>s>0?v:other(v);
    const brow=[smile,p(cheek),p(cap),mid(cap)];
    const eye=[sample(brow,.32,.17),sample(brow,.92,.28),
      sample(brow,.975,.9),sample(brow,.19,.72)];
    band(hull,brow,eye,front,[ink.cave,accent,ink.ambient,ink.ambient]);
    lamp(hull,near,eye,front,ink.wire,accent);
    const jaw=[spine,p(lip),p(cheek),smile];
    const inner=sample(jaw,.62,0),outer=sample(jaw,.82,1);
    hull.face([inner,p(lip),p(cheek),outer],accent,front);
    const scoop=[spine,inner,outer,smile];
    const socket=cut(scoop,0,.18,.89,.84).map(v=>shift(v,front,-1.24));
    for(let i=0;i<3;i++)hull.face([scoop[i],scoop[i+1],socket[i+1],socket[i]],
      i===0?ink.ambient:ink.cave,front);
    hull.face(socket,ink.cave,front);
    hull.face([mid(chin),p(chin),p(lip),spine],ink.ambient,front);
  }
  return [chin,lip,cheek,cap];
}

function markerCabin(){
  const roof=m.roof.map(p=>atHeight(p,top));
  const [bl,br,fr,fl]=m.backlight;
  const backPlane=p=>atDepth(p,rear+(p[1]-bl[1])*(rear-roof[0][2])/(bl[1]-fl[1]));
  const aft=[bl,br,fr,fl].map(backPlane),shine=m.reflection.map(p=>atDepth(p,backPlane(p)[2]-.36));
  const forward=m.windshield.map((p,i)=>atDepth(p,i<2?roof[3][2]:hood));
  return {roof,aft,shine,forward};
}

// The parked MAX coupé (bonus-gran-turismo.js) and Workshop van
// (brief-preview.js) supply the body types. Use the Comma stations and inks.
// Axles move out by halfStretch on each end, in unscaled road coordinates.
const coupe={halfStretch:-4.5,beam:.94,height:25.5,header:-14,hatch:13,roofHalf:12,
  post:[.57,.65],sill:[.33,.39]};
const van={halfStretch:13.5,beam:1.08,height:40,header:-25,hatch:26,roofHalf:15,
  // The top of the door joint and the middle of the pillar both land at z=1.03.
  post:[.38,.42],sill:[.04,.10],seam:[.615,.658]};

function axleStation(z,halfStretch){
  const stretch=Math.min(1,Math.max(-1,(z+4.5)/17.5));
  return z+halfStretch*stretch;
}

// The shoulder spans the end of the stretched section. Interpolate its
// width and height at the final station so the window meets the fender.
function sillPoint(a,b,t,body){
  if(!body)return along(a,b,t);
  const {halfStretch}=body;
  const z=a[2]+(b[2]-a[2])*t,start=axleStation(a[2],halfStretch);
  const fraction=(axleStation(z,halfStretch)-start)/(axleStation(b[2],halfStretch)-start);
  const [x,y]=along(a,b,fraction);
  return [x,y,z];
}

function roadCabin({height,header,hatch,roofHalf}){
  // Retain the marker's six roof corners. Rake both panes from their
  // original lower edges to the new roof rails.
  const [backX,backV]=m.roof[1],frontV=m.roof[3][1],taper=roofHalf/backX;
  const roof=m.roof.map(([x,v])=>[x*taper,height,hatch+(header-hatch)*(backV-v)/(backV-frontV)]);
  const forward=m.windshield.map((p,i)=>i<2?[p[0]*taper,height-1.2,header]:atDepth(p,hood));
  const aft=m.backlight.map((p,i)=>i<2?atDepth(p,rear):[p[0]*taper,height,hatch]);
  // Transfer the marker's diagonal reflection to the new rear pane.
  const shine=m.reflection.map(([x,v])=>{
    const t=(m.backlight[0][1]-v)/(m.backlight[0][1]-m.backlight[3][1]);
    const half=m.backlight[1][0]*(1-t)+m.backlight[2][0]*t;
    return shift(sample(aft,(1+x/half)/2,t),front,.36);
  });
  return {roof,aft,shine,forward};
}

function cargoPanel(hull,near,wall,n,accent){
  if(!near){hull.face(wall,ink.wire,n);return;}
  const fold=step(wall,n,-.7,.055,.085);
  band(hull,wall,fold,n,[accent,ink.ambient,ink.cave,ink.ambient]);
  hull.face(fold,ink.wire,n);
}

// One open wall per window. Opaque pillars meet the edges of the glass.
function canopy(hull,cover,accent,fly,body){
  const glass=cover??hull;
  const {roof,aft,shine,forward}=body?roadCabin(body):markerCabin();
  const noseL=roof[4];
  const [postA,postB]=body?.post??[.27,.37];
  const [lowA,lowB]=body?.sill??[.29,.35];
  hull.face(roof,ink.wire,up);
  glass.face(forward,ink.cave,front);
  hull.face([noseL,roof[3],forward[1],forward[0]],accent,front);
  // Bend the backlight into the marker's diagonal facet. The inner lip
  // moves in depth along the reference projection, preserving all four corners.
  band(glass,aft,[shine[1],shine[2],shine[3],shine[0]],back,ink.cave);
  glass.face(shine,accent,back);
  for(const s of sides){
    const bright=s>0?ink.wire:accent,wing=s>0?m.right:m.left;
    const rearEdge=atDepth(wing[s>0?1:0],rear);
    const frontEdge=atDepth(wing[3],hood);
    const waist=atDepth(wing[s>0?2:4],-1);
    const c=roof[s>0?1:0],b=roof[s>0?2:5],a=roof[s>0?3:4];
    const wp=forward[s>0?1:0],foot=forward[s>0?2:3];
    const low=aft[s>0?1:0],high=aft[s>0?2:3];
    const frontPost=sillPoint(frontEdge,waist,.14,body),backPost=sillPoint(waist,rearEdge,.80,body);
    const left=along(b,c,postA),right=along(b,c,postB);
    const sillA=sillPoint(waist,rearEdge,lowA,body),sillB=sillPoint(waist,rearEdge,lowB,body);
    hull.face([foot,frontEdge,frontPost,b,wp],bright,side(s));
    hull.face([a,wp,b],bright,side(s));
    // Fan the new side glazing from the roof, clear of the bend at the waist.
    const sideGlass=body?[b,frontPost,waist,sillA,left]:[frontPost,waist,sillA,left,b];
    glass.face(sideGlass,fly?ink.blue:ink.ambient,side(s));
    hull.face([sillA,sillB,right,left],ink.cave,side(s));
    const quarter=[sillB,backPost,c,right];
    if(body===van)cargoPanel(hull,!!cover,quarter,side(s),accent);
    else glass.face(quarter,ink.cave,side(s));
    hull.face([backPost,rearEdge,low,high],bright,side(s));
    hull.face([backPost,high,c],bright,back);
  }
}

function wheels(hull,near){
  const segments=near?10:6;
  for(const s of sides)for(const z of [-31,22.5]){
    const x=z<0?16.2:18.65,r=7.5,n=side(s);
    const rim=(distance,radius)=>Array.from({length:segments},(_,i)=>{
      const a=i*Math.PI*2/segments;
      return [s*distance,r+radius*Math.cos(a),z+radius*Math.sin(a)];
    });
    const outside=rim(x,r),inside=rim(x-(z<0?3.85:4.8),r);
    hull.face(near?inside:inside.slice(1,6),ink.cave,side(-s));
    for(let i=0;i<segments;i++){
      const j=(i+1)%segments,mid=(i+.5)*Math.PI*2/segments;
      if(near||Math.cos(mid)<0)hull.face([outside[i],outside[j],inside[j],inside[i]],ink.cave,[0,Math.cos(mid),Math.sin(mid)]);
    }
    // One annular surface from tyre to recessed spindle, with no discs
    // stacked on a closed wheel. Lose the machined edges at range.
    if(near){
      const bead=rim(x+.41,4.75),lip=rim(x+.61,3.63),hub=rim(x-.47,1.8);
      band(hull,outside,bead,n,ink.cave);
      band(hull,bead,lip,n,ink.wire);
      band(hull,lip,hub,n,ink.ambient);
      hull.face(hub,ink.cyan,n);
    }else hull.face(outside,ink.cave,n);
  }
}

function tailPanel(hull,near){
  const point=p=>atDepth(p,tail),panel=(points,c)=>hull.face(points.map(point),c,back);
  const [a,b,c,d]=m.bar,[e,f,g,h]=m.tailL,[i,j,k,l]=m.tailR;
  panel([a,b,[18,15],[-18,15]],ink.cave);
  panel([[-18,15],e,h,d],ink.cave);
  panel([f,i,l,g],ink.cave);
  for(const opening of [m.tailL,m.tailR])lamp(hull,near,opening.map(point),back,ink.red,ink.red);
  panel([j,[18,15],c,k],ink.cave);
  const [p,q,r,t]=m.plate,[lb,lo,ro,rb]=m.bumper;
  panel([a,b,[18,17],[-18,17]],ink.ambient);
  panel([[-18,17],t,p,lo,lb],ink.ambient);
  panel([[18,17],r,q,ro,rb],ink.ambient);
  panel([lo,ro,q,p],ink.ambient);
  if(near){
    const frame=m.plate.map(point),plate=step(frame,back,-.54,.065,.12);
    band(hull,frame,plate,back,[ink.cave,ink.ambient,ink.cave,ink.ambient]);
    hull.face(plate,ink.wire,back);
  }else panel(m.plate,ink.wire);
  const low=atDepth(m.rim[2],tail-1);
  hull.face(pairs(point(ro),low),ink.cave,back);
  for(const s of sides)hull.face([point(s<0?lb:rb),point(s<0?lo:ro),s<0?other(low):low,
    [s*18,4,32]],ink.cave,back);
}

function road(hull,cover,accent,single,body){
  const near=!!cover;
  canopy(hull,cover,accent,false,body);
  const cap=atDepth(m.rim[5],nose),base=atDepth(m.windshield[2],hood);
  // Carry the hood's rise through the fender. Keep the original front
  // edge, windscreen and axle stations fixed.
  const tip=[10.65,12.96,nose+2],corner=[12.75,14.22,-47];
  const brow=atDepth(m.right[3],hood),sill=atDepth(m.right[2],-1),hip=atDepth(m.right[1],rear);
  const windowHeel=atDepth(m.backlight[1],rear);
  const shelf=m.deck.map((p,i)=>atDepth(p,i<2?tail:rear+1));
  hull.face(pairs(cap,tip),accent,up);
  hull.face(pairs(tip,corner),ink.wire,up);
  hull.face(pairs(corner,base),ink.wire,up);
  hull.face(shelf,ink.wire,up);
  hull.face(pairs(windowHeel,shelf[2]),accent,up);
  const profile=nosePanel(hull,near,[11.8,4,nose+1.6],cap,accent),chin=profile[0];
  const pan=[chin,[flankWidth(15.4,-40),4,-40],[flankWidth(4,-22),4,-22],
    [flankWidth(4,13),4,13],[18,4,32],atDepth(m.rim[2],tail-1)];
  for(let i=1;i<pan.length;i++){
    const p=pan[i-1],q=pan[i];
    hull.face(pairs(i%2?p:[12,p[1],p[2]],i%2?q:[12,q[1],q[2]]),ink.cave,down);
  }
  if(near)hull.face(pairs([14,12,-33],[17,12,28]),ink.cave,up);
  for(const s of sides){
    const out=side(s),right=p=>s>0?p:other(p);
    const edge=s>0?accent:ink.blue;
    const start=right(cap),pillar=right(brow),mid=right(sill),end=right(hip);
    const arch=[[-40,15.4],[-22,17],[13,17],[32,17]].map(([z,y])=>[s*flankWidth(y,z),y,z]);
    const [a,b,c,d]=arch;
    const stop=atDepth([s*18,12],tail);
    hull.face([start,right(tip),right(corner),a],edge,up);
    hull.face([right(corner),right(base),pillar,a],accent,up);
    hull.face([pillar,mid,b,a],edge,up);
    hull.face([mid,end,c,b],edge,up);
    hull.face([end,d,c],edge,up);
    hull.face([right(windowHeel),end,d,stop,right(shelf[1]),right(shelf[2])],edge,up);
    const joint=right(profile[1]);
    hull.face([right(chin),right(pan[1]),joint],near?ink.cave:accent,out);
    const cheek=right(profile.at(-2));
    if(near)hull.face([joint,right(pan[1]),cheek],ink.wire,out);
    hull.face([cheek,right(pan[1]),a],ink.wire,out);
    hull.face([a,cheek,start],edge,out);
    const ridge=right(atDepth(m.rim[3],32)),flank=right(pan[4]),lower=atDepth([s*18,19],tail);
    hull.face([d,stop,lower,ridge],ink.wire,out);
    hull.face([ridge,lower,flank],ink.cave,out);
    // Open arches expose the tyre shoulders instead of overlaying discs
    // on top of a box. Keep the same ground contacts in both LODs.
    for(const [first,last,z] of [[a,b,-31],[c,d,22.5]]){
      const pts=[right(pan[z<0?1:3]),[s*flankWidth(9,z-8.5),9,z-8.5],[s*flankWidth(15.4,z-5),15.4,z-5],
        [s*flankWidth(15.4,z+5),15.4,z+5],z<0?[s*flankWidth(9,z+8.5),9,z+8.5]:ridge,
        z<0?right(pan[2]):flank];
      const well=pts.map(([,y,z])=>[s*12,y,z]);
      if(near)hull.face(well,ink.cave,out);
      else{
        const start=[s*12,15.4,first[2]],end=[s*12,15.4,last[2]];
        hull.face([well[0],well[5],end,start],ink.cave,out);
        hull.face([pts[0],well[0],start,first],ink.cave,back);
        hull.face([pts[5],well[5],end,last],ink.cave,front);
        hull.face([first,last,end,start],ink.cave,down);
        hull.face(z<0?[first,last,pts[3]]:[first,last,pts[3],pts[2]],ink.wire,out);
        hull.face([first,pts[2],pts[0]],ink.wire,out);
        hull.face([last,pts[5],pts[3]],ink.wire,out);
        continue;
      }
      const span=last[2]-first[2];
      for(let i=0;i<5;i++){
        const p=pts[i],q=pts[i+1];
        const u=along(first,last,(p[2]-first[2])/span),v=along(first,last,(q[2]-first[2])/span);
        if(i<4||z<0)hull.face([p,q,v,u],ink.wire,out);
        hull.face([p,well[i],well[i+1],q],ink.cave,i===0?back:i===4?front:down);
      }
    }
    doors(hull,cover,s,flankWidth,4,17,-22,13,accent,single,body?.seam);
    if(near)strut(hull,[s*7,11,8],[s*7,20,11],[5,3],[4.5,2.6],ink.ambient,ink.cave,2);
  }
  tailPanel(hull,near);wheels(hull,near);
}

// The same cabin becomes a shorter, taller passenger cell. Keep the rider at
// the route's existing origin. Vehicle headings in the dining simulation face
// +Z, the measured car faces -Z, so the aircraft is turned in the mesh.
function air(hull,cover,accent,form){
  const lift=form==='lift',roof=lift?41:44,rotor=lift?63:66;
  const xScale=lift?1.10:1.18,zScale=lift?.73:.84;
  const pt=([x,y,z])=>[x*xScale,roof+(y-top)*2.48,(z+1)*zScale];
  const project=surface=>surface && ({face:(points,color,n)=>surface.face(points.map(pt),color,n)});
  canopy(project(hull),project(cover),accent,true);
  const foot=pt(atDepth(m.windshield[2],hood)),chin=pt(atDepth(m.right[3],hood));
  const waist=pt(atDepth(m.right[2],-1)),heel=pt(atDepth(m.right[1],rear));
  const aft=pt(atDepth(m.backlight[1],rear));
  const w=lift?20:21;
  const cap=[lift?12.2:13, lift?10.5:12, foot[2]-10.5];
  const stern=[13,1,heel[2]-2];
  const profile=nosePanel(hull,!!cover,[11,.6,cap[2]+2.6],cap,accent),bow=profile[0];
  const crease=[cap[0]-1.32,cap[1]+(foot[1]-cap[1])*.185,cap[2]+1.95];
  hull.face(pairs(foot,crease),ink.wire,up);
  hull.face(pairs(crease,cap),accent,up);
  hull.face(pairs(bow,stern),ink.cave,down);
  hull.face(pairs(aft,heel),accent,back);
  hull.face(pairs(heel,stern),ink.ambient,back);
  for(const s of sides){
    const point=p=>s<0?other(p):p,normal=side(s),edge=s<0?ink.blue:accent;
    const a=[s*w,12,-16],b=[s*w,12,14],c=[s*w,-1,14],d=[s*w,-1,-16];
    hull.face([point(foot),point(chin),a,point(crease)],edge,up);
    hull.face([point(crease),a,point(cap)],edge,up);
    const joint=point(profile[1]);
    hull.face([point(bow),d,joint],cover?ink.cave:ink.wire,normal);
    const cheek=point(profile.at(-2));
    if(cover)hull.face([joint,d,cheek],ink.wire,normal);
    hull.face([cheek,d,a],ink.wire,normal);
    hull.face([a,cheek,point(cap)],edge,normal);
    hull.face([point(chin),point(waist),a],ink.wire,normal);
    hull.face([a,point(waist),point(heel),b],edge,normal);
    hull.face([b,point(heel),point(stern),c],ink.wire,normal);
    hull.face([d,c,point(stern),point(bow)],edge,down);
    doors(hull,cover,s,()=>w,-1,12,-16,14,accent);
    const leg=s*(lift?16:18),skid=lift?-15:-13;
    for(const z of [-11,10])strut(hull,[leg,skid,z],[s*12,0,z],[1.1,1.3],[1.7,2.3],accent,ink.cave);
    strut(hull,[leg,skid,-20],[leg,skid,20],[1.5,1.3],[1.2,1.05],ink.wire,ink.cave,2);
    const tip=[leg,skid+3,-26],edgeL=[leg-1.5,skid+1.3,-20],edgeR=[leg+1.5,skid+1.3,-20];
    hull.face([tip,edgeL,edgeR],accent,up);
    for(const t of sides)hull.face([tip,[leg,skid-1.3,-20],t<0?edgeL:edgeR],ink.blue,side(t));
  }
  // Raked tail boom, fin, and the same red tip as the road car's light bar.
  strut(hull,[0,12,heel[2]-5],[0,26,52],[7,6],[2,2.4],ink.wire,accent);
  const fin=strut(hull,[0,24,49],[0,41,55],[2,4],[1.22,2.8],accent,ink.blue);
  if(cover){
    const well=fin.map(p=>along(p,[0,39.6,55],.23));
    const tip=well.map(([x,,z])=>[x*.91,43,z+.4]);
    band(hull,fin,well,up,ink.cave);
    for(let i=0;i<3;i++){
      const j=(i+1)%3;
      hull.face([well[i],well[j],tip[j],tip[i]],ink.red,[front,side(1),side(-1)][i]);
    }
    hull.face(tip,ink.red,up);
  }else strut(hull,[0,41,55],[0,43,55.5],[1.22,2.8],[1,2.3],ink.red,ink.red,2);
  strut(hull,[0,roof,3],[0,roof+9,4],[11,10],[7,7],accent,ink.wire,2);
  strut(hull,[0,roof+4,0],[0,rotor,0],[2.4,2.4],[1.25,1.25],ink.ambient,ink.cave);
}


// A chine and a hard spray rail run from the pointed bow to the transom.
// The long launch encloses its cabin with the original Comma roof. The
// runabout has a lower, open cockpit and a swept three-pane windscreen.
function boat(hull,cover,accent,enclosed){
  const near=!!cover;
  // The open screen is visible from its stern as well as its bow. In the
  // single-sided distant hull reuse only those four triangles in reverse.
  const glass=cover??(enclosed?hull:{face(q,c,n){
    hull.face(q,c,n);
    hull.face(q,c,n.map(v=>-v));
  }});
  const sx=enclosed?1.08:.91,sz=enclosed?1.14:.82;
  const fit=([x,y,z])=>[x*sx,15+(y-15)*(enclosed?1:.85),z*sz];
  const project=surface=>surface && ({face:(q,c,n)=>surface.face(q.map(fit),c,n)});
  const foot=fit(atDepth(m.windshield[2],hood)),chin=fit(atDepth(m.right[3],hood));
  const hip=fit(atDepth(m.right[2],-1)),heel=fit(atDepth(m.right[1],rear));
  const aft=fit(atDepth(m.backlight[1],rear));
  const stations=[
    [.68,17,-65,13],[9,16,-51,5],[17,15,hood,1],
    [22,15,-1,0],[21,15,rear,0],[17,13,46,2]
  ].map(([w,y,z,k])=>[
    [0,k,(z+(z<hood?4:0))*sz],[w*sx*.79,k+(y-k)*.31,(z+(z<hood?2:0))*sz],
    [w*sx,y-1.65,z*sz],[w*sx*.94,y,z*sz]
  ]);
  const deck=stations.map(q=>q[3]);
  for(const s of sides){
    const p=v=>s<0?other(v):v,n=side(s),edge=s>0?accent:ink.blue;
    for(let j=1;j<stations.length;j++){
      const a=stations[j-1].map(p),b=stations[j].map(p);
      hull.face([a[0],a[1],b[1],b[0]],ink.cave,down);
      const plank=[a[1],b[1],b[2],a[2]];
      if(j===2 && near){
        const rim=[sample(plank,.11,.53),sample(plank,.7,.59),
          sample(plank,.83,.9),sample(plank,.05,.82)];
        band(hull,plank,rim,n,ink.ambient);
        lamp(hull,true,rim,n,ink.wire,accent);
      }else if(j>=3)insetPanel(hull,cover,plank,n,accent);
      else hull.face(plank,ink.ambient,n);
      hull.face([a[2],b[2],b[3],a[3]],edge,n);
    }
    const [keel,rail,lip,top]=stations[0].map(p);
    hull.face([keel,rail,lip,top,[0,top[1],top[2]]],edge,front);
    const [base,corner,sill,rim]=stations.at(-1).map(p);
    const mid=[0,sill[1],sill[2]],bottom=[0,corner[1],corner[2]];
    hull.face([base,bottom,corner],ink.cave,back);
    const transom=[bottom,corner,sill,mid];
    if(near){
      const opening=cut(transom,.28,.32,.91,.85);
      band(hull,transom,opening,back,ink.ambient);
      lamp(hull,true,opening,back,ink.red,ink.red);
    }else{
      // Keep the stern light off the keel as the socket drops away.
      const low=along(bottom,mid,.32),high=along(corner,sill,.32);
      const inner=along(low,high,.32),outer=along(mid,sill,.28);
      hull.face([bottom,corner,high,low],ink.ambient,back);
      hull.face([low,inner,outer,mid],ink.ambient,back);
      hull.face([inner,high,sill,outer],ink.red,back);
    }
    hull.face([mid,sill,rim,[0,rim[1],rim[2]]],accent,back);
    const [tip,bow,start,wide,end,stern]=deck.map(p);
    hull.face([tip,bow,[0,bow[1]+1.5,bow[2]],[0,tip[1],tip[2]]],ink.wire,up);
    hull.face([bow,start,p(chin),p(foot)],ink.wire,up);
    hull.face([bow,p(foot),[0,foot[1],foot[2]],[0,bow[1]+1.5,bow[2]]],ink.wire,up);
    hull.face([start,wide,p(hip),p(chin)],ink.wire,up);
    hull.face([wide,end,p(heel),p(hip)],ink.wire,up);
    hull.face([p(heel),p(aft),stern,end],ink.wire,up);
    if(!enclosed){
      const head=p(fit([12,27,-10])),point=p(fit([9,27,-10]));
      const post=[p(chin),p(foot),point,head];
      hull.face(post,edge,up);
      hull.face(post,ink.cave,back);
      glass.face([p(chin),p(hip),head],ink.ambient,n);
      const floor=v=>[v[0]*.82,8,v[2]*.8];
      hull.face([p(chin),p(hip),floor(p(hip)),floor(p(chin))],ink.cave,side(-s));
      hull.face([p(hip),p(heel),floor(p(heel)),floor(p(hip))],ink.ambient,side(-s));
      hull.face([p(foot),p(chin),floor(p(chin))],ink.cave,back);
      hull.face([p(aft),p(heel),floor(p(heel))],ink.cave,front);
    }
  }
  hull.face(pairs(aft,deck[5]),ink.wire,up);
  if(enclosed)canopy(project(hull),project(cover),accent,false);
  else{
    const a=[chin[0]*.82,8,chin[2]*.8],b=[hip[0]*.82,8,hip[2]*.8],c=[heel[0]*.82,8,heel[2]*.8];
    glass.face(pairs(foot,fit([9,27,-10])),ink.cave,front);
    hull.face(pairs(a,foot),ink.cave,back);
    hull.face(pairs(a,b),ink.cave,up);hull.face(pairs(b,c),ink.cave,up);
    hull.face(pairs(c,aft),ink.ambient,front);
    const aTop=fit([-12,27,-10]),bTop=fit([12,27,-10]);
    if(near){
      const rim=[aTop,bTop,shift(shift(bTop,up,.65),back,.8),shift(shift(aTop,up,.65),back,.8)];
      hull.face(rim,accent,up);
      hull.face([rim[2],rim[3],shift(aTop,down,.55),shift(bTop,down,.55)],ink.wire,back);
    }else{
      const fold=v=>shift(shift(v,down,.54),back,.45);
      hull.face([aTop,bTop,fold(bTop),fold(aTop)],ink.wire,back);
    }
    if(near)for(const s of sides){
      const x=6.7*s;
      strut(hull,[x,8,6],[x,20,10],[5.5,3.6],[4.5,2.8],ink.wire,ink.ambient,2);
    }
  }
}

function prop(T,own,accent,vertical){
  const blade=vehicleSurface(T,own);
  // A third main blade keeps a readable sweep when a tip turns end-on.
  const count=vertical?2:3,span=vertical?10:46,width=vertical?1.05:2.6;
  for(let i=0;i<count;i++){
    const angle=2*i*Math.PI/count,c=Math.cos(angle),s=Math.sin(angle);
    const p=(d,w,dip=0)=>[c*d*span-s*w*width,.028*d*span+.42*w*width-dip,s*d*span+c*w*width];
    const a=p(.025,-1),b=p(1,0),root=p(.025,1);
    if(vertical){
      const edge=along(a,b,.83),tip=p(.84,1.6);
      blade.face([a,root,tip,edge],ink.wire,up);
      blade.face([edge,tip,b],accent,up);
    }else{
      blade.face([a,root,b],ink.wire,up);
      blade.face([root,p(.94,1.45),b],accent,up);
    }
    // A folded leading edge retains a real profile in a level fly-by.
    const drop=vertical?.95:1.8;
    blade.face([a,b,p(1,0,drop),p(.025,-1,drop)],accent,[s,0,-c]);
  }
  const r=vertical?2:4;
  const l=[-r,-r*.5,-r],q=[r,-r*.5,-r],b=[0,-r*.5,r],a=[0,r*.6,0];
  blade.face([l,q,a],accent,front);
  blade.face([q,b,a],ink.blue,side(1));
  blade.face([b,l,a],accent,side(-1));
  blade.face([b,q,l],ink.cave,down);
  return blade.finish();
}


// Change the wheelbase between the arches. Wheels and hubs retain their
// circular profiles. Each roof tapers independently above the belt line.
function coachwork(surface,form,body){
  if(!surface || form==='car')return surface;
  const short=form==='compact',halfStretch=body?.halfStretch??(short?-7.5:9);
  const fit=([x,y,z])=>{
    const depth=axleStation(z,halfStretch);
    if(body)return [x*body.beam,y,depth];
    const roof=Math.max(0,(y-17)/11);
    const rake=(short?1.9:-2.7)*Math.max(0,(-40-z)/15.5);
    return [x*((short?.92:1.065)-.043*roof),y-roof*(short?.7:2.2),depth+rake];
  };
  return {face:(q,c,n)=>surface.face(q.map(fit),c,n)};
}

export function createVehicleFleet(T,own){
  const templates=new Map();
  function design(form){
    const flying=form==='cockpit' || form==='lift';
    const marine=form==='runabout' || form==='launch';
    const body=form==='coupe'?coupe:form==='van'?van:null;
    const accent=form==='lift' || form==='compact' || form==='runabout' || body===coupe?ink.purple:ink.cyan;
    const finish=vehicleFinish(T,own);
    // The open windscreen can also be seen from the stern.
    if(form==='runabout')for(const pane of finish.glass.slice(0,-1))pane.side=T.DoubleSide;
    function build(near){
      const hull=vehicleSurface(T,own),cover=near?vehicleSurface(T,own):null;
      if(flying)air(hull,cover,accent,form);
      else if(marine)boat(hull,cover,accent,form==='launch');
      else road(coachwork(hull,form,body),coachwork(cover,form,body),
        accent,form==='compact' || body===coupe,body);
      const shape=hull.finish(),window=cover?.finish();
      // Only the measured Comma car uses local -Z as its travel direction.
      for(const geometry of [shape,window]){
        if(!geometry)continue;
        if(!flying && !marine)geometry.scale(roadScale,roadScale,roadScale);
        if(form!=='car')geometry.rotateY(Math.PI);
      }
      return {shape,window};
    }
    const close=build(true),far=build(false);
    const spinning=flying?own(finish.base.clone()):null;
    if(spinning)spinning.side=T.DoubleSide;
    const rotor=flying?prop(T,own,accent,false):null,tailRotor=flying?prop(T,own,accent,true):null;
    return function instantiate(){
      const root=new T.Group();
      const hull=new T.Mesh(close.shape,finish.base),pane=new T.Mesh(close.window,finish.glass[0]);
      const distant=new T.Mesh(far.shape,finish.base);
      distant.visible=false;
      pane.glassLod=finish.glass;pane.glassDistant={hull,distant};
      root.userData.residentVehicle=form;
      root.userData.enamelAccent=accent;
      root.add(hull,pane,distant);
      if(flying){
        const main=new T.Mesh(rotor,spinning),tail=new T.Mesh(tailRotor,spinning);
        main.position.y=form==='lift'?63:66;
        tail.position.set(-2.4,30,-51);tail.rotation.z=Math.PI/2;
        root.add(main,tail);
      }
      return root;
    };
  }
  function create(form){
    if(form!=='car' && form!=='lift' && form!=='cockpit' && !seatedForms.has(form))return;
    if(!templates.has(form))templates.set(form,design(form));
    return templates.get(form)();
  }
  function pose(body,vehicle){
    body.rotation.y=vehicle.heading;
    const form=body.userData.residentVehicle;
    if(form==='lift' || form==='cockpit'){
      const [, , ,main,tail]=body.children;
      const phase=(vehicle.elapsed%24)*Math.PI/12;
      main.rotation.y=phase;
      tail.rotation.x=phase*3-Math.PI/4;
    }
  }
  return {create,pose};
}
