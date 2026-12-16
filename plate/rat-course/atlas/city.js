import {start,pt} from './block.js';

export function city(ctx){
 const C=start(98,ctx,{title:'Metrotropicalus • five ways',material:'navy',edge:'amber',format:'FFA',
  known:'Five-way start beside a triangular skyscraper. Through seat 25 the grid faces the straight. The right lane matters behind. Seat 50 starts a wrap around a block. More than fifteen remix areas. End of Worlds crosses the city.',
  open:'City circuit street, crossover order, precise grid spacing, identity and layout of the embedded remixes.'});
 const asphalt='slate';
 C.path('avenue',[pt('five-way',0,0,0,1380,1260,asphalt,52,'intersection'),
  pt('boulevard',0,0,-2820,690,602,asphalt),pt('exchange',0,0,-4890,755,582,'steel'),
  pt('west-park',-3170,0,-4740,690,750),pt('tunnel',-4150,-313,-2050,541,701,'basalt'),
  pt('canal',-4890,-340,1050,600,591,'tide'),pt('upper-dock',-4020,50,3610,836,674),
  pt('south-park',-1010,95,4800,861,714),pt('stadium',3520,125,5090,962,761),
  pt('east-market',6030,160,2670,895,766),pt('station',6830,0,-492,649,705),pt('north-station',6810,0,-4530,817,1170),
  pt('far-exit',4650,0,-4970,818,572,'amber')],{width:402});
 C.endpoint='street-terminal';
 C.path('right-lane',['five-way',pt('right',2710,0,0,640,623,asphalt),pt('colonnade',3100,0,-2380,688,555),
   pt('right-exit',3690,0,-4010,620,544),'far-exit'],{role:'grid-choice',width:405});
 C.path('left',['five-way',pt('west-road',-2310,0,0,672,627,asphalt),'canal'],{role:'side-street',width:368});
 C.path('diagonal',['five-way',pt('northwest',-1750,0,-1910,631,631,asphalt),'west-park'],{role:'side-street',width:348});
 // Fifth arm is the southern approach. The U returns in a line parallel to the first rank.
 C.path('grid-tail',['five-way',pt('grid-corner',0,0,2060,656,731,asphalt),
    pt('grid-far',2710,0,2060,640,731,asphalt),'right'],{width:442,role:'grid'});
 C.box('start-block',1320,1111,1090,1510,1094,1191,'steel');
 C.box('start-block-crown',1320,1240,1090,1360,946,141,'sky');
 // A narrow, cut apex keeps both triangles of the native quadrilateral nondegenerate.
 C.prism('needle-base',[[644,-2584],[2127,-2105],[1024,-648],[973,-649]],5320,5570,'steel');
 C.prism('needle-crown',[[675,-2550],[2077,-2088],[1027,-705],[994,-705]],5730,410,'glass');
 C.box('mast',1170,6280,-1900,92,92,550,'sun');
 // Native, full-footprint rows. Positions remain a provisional geometry grid, never player assignments.
 for(let n=1;n<=100;n++){
  let x,z;
  const d=(n%2?1:-1)*66;
  if(n<50){x=d;z=26+31*n;}
  else if(n<56){x=d;z=1574+77*(n-50);}
  else if(n<83){x=149+(n-56)*93;z=2050+d;}
  else {x=2709+d;z=1960-83*(n-83);}
  const name='seat-'+String(n).padStart(3,'0');
  const loc=C.world(x,0,z);
  const p=C.plates.find(b=>b.floor===loc.y&&loc.x>b.minX&&loc.x<b.maxX&&loc.z>b.minZ&&loc.z<b.maxZ&&
     (b.id.startsWith(C.id+'-grid-')||b.id===C.id+'-five-way'||b.id===C.id+'-right'));
  if(!p)throw Error('Grid gap '+n);
  C.site(name,loc,p.id,'grid-candidate',{seat:n,orientation:n<50?'straight':n<56?'corner':n<83?'across':'parallel'});
 }
 C.path('north-crossing',[pt('cross-west',-4350,0,-7330,1050,900,'sun',94,'circuit-entry'),
  pt('cross-center',-30,0,-7330,962,958,'steel'),pt('cross-east',4580,0,-7330,987,900,'sun',94,'circuit-exit')],{width:586,role:'world-crossing'});
 C.path('north-approach',['exchange','cross-center'],{role:'connection',width:434});
 C.path('east-approach',['far-exit','cross-east'],{role:'connection',width:370});
 C.link('shared-run',87,'cross-center','city-center');
 // Downtown side streets lead to markets, lower paths and the station.
 // The sixteen proposed outer remixes are in metropolis.js.
 const faces=[['west-park',-3300,-5950],['tunnel',-6000,-2900],['canal',-6500,350],['upper-dock',-5800,4520],
  ['south-park',-2000,7000],['south-park',850,6550],['stadium',3000,7210],['stadium',5260,6530],
  ['east-market',7760,3790],['east-market',8250,1980],['station',8920,-250],['north-station',8420,-5870],
  ['north-station',8760,-3590],['right',4350,1050],['colonnade',4940,-2420],['west-road',-2250,1940]];
 for(const [i,[street,x,z]] of faces.entries()){
  const tag='block-'+(i+1),h=[224,80,464,0][i%4];
  C.path(tag,[street,pt(tag+'-ramp',x,h,z,495,i===11?820:458,i%2?'slate':'steel')],{role:'local-street',width:i===11?476:230,
   note:'Downtown spur within the larger city.'});
  const dx=x<0?-1:1,dy=z>0?1:-1;
  C.box(tag+'-wall',x+dx*586,675+147*(i%5),z+dy*526,544,635,948+147*(i%5),['navy','steel','brick','plum'][i%4]);
 }
 C.arch('under-city','tunnel','z',660,477,60,'stone');
 C.option('crossing-street',['North bypass through the transit block','East viaduct at the station'],'M780 names the city. M822 fixes the start and tower. Both alternatives keep circuit traffic outside the starting grid.',0);
 C.option('embedded-remixes',['Sixteen outer neighborhoods','Two eight-bay elevated concourses'],'M823 requires more than fifteen remixes and leaves the level identities unspecified.',0);
}
