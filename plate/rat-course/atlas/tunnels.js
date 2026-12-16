import {start,pt,ringPt,circle,turn} from './block.js';

import {spiralSplit,highCross,elbow} from './passages.js';

// A covered passage has a supported floor, solid ribs and a roof with real headroom.
// The center remains empty. Each family can change the enclosing section independently.
export function tubes(ctx,n=31){
 const T=start(n,ctx,{title:'Correlating Misguides family',material:n===31?'violet':n===48?'copper':n===67?'steel':'navy',edge:'sky',
 parent:n===31?null:31,known:n===31?'Splitting tunnels meet on a sloping path and cross the void.':'Remix of the splitting tunnel course.',
 open:'Route-specific warp, original curvature and risk cut lengths.',source:n===31?'manuscript':'parent-template'});
 if(n===48)return spiralSplit(T);
 if(n===67)return highCross(T);
 if(n===71)return elbow(T);
 const mirror=1,wide=1;
 T.pad('split',-5100,0,0,807,723,'navy');
 T.pad('confluence',1180,89,0,601,778,'sun');
 for(const d of [-1,1]){
  const id=d===-1?'inner':'outer',y=d===-1?520:860;
  const sign=d*mirror,offset=Math.round((d===1?1750:1300)*wide)*sign;
  T.path(id,['split',pt(id+'-curl',-4010,y/2,sign*761,445,436),
    pt(id+'-entrance',-2960,y,offset,540,544),pt(id+'-exit',-850,y,offset,532,521),
    pt(id+'-curve',261,-27,sign*1091,433,409),'confluence'],{role:'tube',width:263});
  for(const side of [-1,1])T.box(id+'-wall-'+side,-1910,y+431,offset+side*296,1996,88,546,d===1?'plum':'navy');
  T.box(id+'-roof',-1910,y+543,offset,2000,686,144,'slate');
  T.arch(id+'-collar',id+'-entrance','x',538,378,74,'sky',-49,132);
 }
 T.path('crossing',['confluence',pt('roller',2050,685,-520*mirror,361,340),
  pt('edge',3140,640,-1900*mirror,453,418,'steel'),pt('island',3790,476,-2670*mirror,275,263,'sand'),
  pt('outer-lip',4830,455,-2800*mirror,452,446),pt('terminal',5520,24,-1500*mirror,470,554,'sky')],
  {role:'exit',width:215,steps:{3:'jump',4:'jump'}});
 T.path('cut',['inner-exit',pt('pin',0,612,-2013*mirror,212,218,'sky'),
   pt('edge-two',925,676,-1450*mirror,148,177,'sky'),'roller'],{role:'skill',step:'jump'});
 const a=T.routes[0],b=T.routes[2];
 T.routes.push({id:T.id+'/tunnels',role:'primary',sites:[...a.sites,...b.sites.slice(1)],transitions:[...a.transitions,...b.transitions]});
 T.entry=a.sites[0];T.terminal=b.sites.at(-1);T.endpoint='outer-lip';
 T.void('failed-shortcut',768,421,-1339*mirror,441,410,'Void between the joined slopes and the upper cutoff');
 T.option('warp',['Two opposed banks and a single exposed landing','Mirrored entrances with higher outside crown'],'M550 fixes the split, tunnel cover, confluence and void. The remix envelope preserves the same constraints.',0);
}
export function carbon(ctx){
 const C=start(33,ctx,{title:'Carbon Footprint',material:'stone',edge:'olive',
  known:'Cave slit under large-ball tracks, grate and crease transfers, secrets in the tunnel, cliff bridge, gazebo and two spiral routes.',
  open:'Size limits, oversized contacts, underside pickups and cliff dimensions.'});
 C.path('small',[pt('slit',-5300,0,0,450,328,'slate'),pt('tunnel',-3830,0,0,660,372,'basalt'),
  pt('grate',-2640,101,-612,476,391,'steel'),pt('crease',-1510,172,0,606,605,'stone'),
  pt('clearing',-860,-181,1260,619,570,'olive'),pt('cliff',720,61,1448,477),
  pt('bridge',2390,52,638,432),pt('runout',3220,-263,-283,458,597,'olive'),pt('gazebo',4210,-654,-800,630,620,'olive')],{width:157,steps:{8:'drop'}});
 C.path('giant',[pt('overhead',-5300,191,0,561,611,'steel'),pt('overpass',-3830,191,0,626,621,'steel'),
  pt('rim',-3090,440,782,541,616,'steel'),'crease'],{role:'overhead',width:416});
 C.path('slit-secret',['tunnel',pt('notch',-3600,43,951,217,218,'sun',44,'secret-route'),'rim'],{role:'secret',width:111,steps:{2:'jump'}});
 for(const sign of [-1,1]){
  C.box('slit-jamb-'+sign,-4740,176,sign*143,1407,79,207,'slate');
  C.box('lintel-'+sign,-3890,97,sign*218,398,56,126,'slate');
 }
 C.box('slit-ceiling',-4770,155,0,1508,350,74,'stone');
 for(let i=0;i<4;i++)C.box('grate-'+i,-2770+i*88,90,-608,47,426,131,'slate');
 const base=4300,z=-2890;
 for(let k=0;k<2;k++){
  const tag=k===0?'internal':'external',path=['gazebo'];
  for(let i=0;i<(k?12:10);i++)path.push(ringPt(tag+'-'+i,base,z,k===0?714:1370,Math.PI*.5+turn(i,8),-561+i*91+(k?130:0),k?321:239,k?265:251,k?'steel':'oak'));
  if(k===0)path.push(pt('finish',base,539,z,371,466,'sun'));else path.push('finish');
  C.path(tag,path,{role:k?'outside':'inside',width:k?220:127,steps:k?{11:'walk'}:{}});
 }
 for(let i=0;i<6;i++){
  const [x,z1]=circle(base,z,1030,turn(i,6));
  C.box('pavilion-'+i,x,1040,z1,76,76,1790,'oak');
 }
 C.box('gazebo-canopy',base,1210,z,2256,2256,192,'olive');
 const main=C.routes[0],rise=C.routes[3];
 main.role='approach';C.routes.push({id:C.id+'/through',role:'primary',sites:[...main.sites,...rise.sites.slice(1)],transitions:[...main.transitions,...rise.transitions]});
 C.terminal=rise.sites.at(-1);C.endpoint='gazebo-finish';
 C.option('size-split',['An 81-unit slit under the steel bridge','A low opening between two track banks'],'M564–567 require vertically related tracks and a meeting point. An upper slab preserves the view toward the underside.',0);
}

export function mash(ctx){
 const B=start(34,ctx,{title:'Diving runways',material:'sand',edge:'copper',
  known:'Sloped runways and long jumps. A longer jump can exchange distance for small potato landings.',
  open:'Length, landing angles and crux count.'});
 const a=[];
 for(let i=0;i<5;i++){
  const x=-5400+i*2240,h=1260-i*288,z=i%2?-452:350;
  a.push(pt('crest-'+i,x,h,z,573,623,'copper'),pt('lip-'+i,x+1460,h-412,z,426,455,'sand'));
 }
 const steps={};for(let i=2;i<10;i+=2)steps[i]='jump';
 B.path('runways',a,{steps,width:281});
 B.path('potatoes',['lip-1',pt('potato-in',-836,690,-712,186,165,'sand'),pt('potato-a',-15,721,-923,253,236,'copper'),
  pt('potato-b',858,692,-1040,178,191,'cream'),pt('potato-c',1668,573,-918,235,181,'sand'),
  'crest-3'],{role:'skill',step:'jump'});
 B.endpoint='last-lip';B.option('long-jump',['Offset chain beside the middle runway','Two steep landings across the inside bend'],'The shortcut trades a full runway for precision jumps with no automatic recovery.',0);
}
