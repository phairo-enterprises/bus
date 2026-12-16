// The through race has no separate room. Its official waypoints are borrowed
// from the actual surfaces of the other 99 blocks. Intermediate shoulders and
// streets define the long bearings. All new alignments are design proposals.
import {bends} from './splines.js';
import {pt} from './block.js';
export const order=`38 fourth-base
19 high-turn
18 east-snow
10 upper-6
7 quay-0
33 rim
26 crest
36 summit
12 roll-0
39 yard
13 ice-7
14 rim-0
2 upper-cap
100 finish
23 summit
24 lookout
1 canopy-return
25 surface-5
99 apron
3 summit
37 turn
5 section-1
62 terrace-5
6 wall-3
4 launch
32 pipe
52 flight-0
17 grass-7
27 inner-5
16 bridge-end
8 court
11 under-wall
9 shaft
88 west
91 watch-1
22 maze-end
15 roof
30 moving-three
28 target-6
29 fast-exit
43 terrace-5
34 crest-0
20 summit
53 platform
42 fold-3-3
31 roller
40 rail-7-2-sky
41 dispatch
44 summit-4
45 high-garden
49 prow
59 upper-cap
60 wall-3
51 rise
61 inner-5
78 platform
75 end
63 flight-0
54 rim
56 bowl-8
47 summit
48 roller
21 mark-0
46 highest
57 wall-3
65 six-0
58 platform
50 tier-3-turn
55 arch
64 bridge-end
98 cross-west
68 summit-4
69 six-0
70 flight-0
66 capitol
67 roller
72 balcony
73 end
71 terminal
89 prism
74 terrace-6
77 crossover
76 bow
79 end
81 summit
80 moving-three
82 section-1
84 highest
83 crest
85 rim
90 brain
93 top
92 summit
97 launch
96 mark-4
95 bowl-8
86 awning
35 bow
94 highest`.split('\n').map(s=>{const [n,local]=s.split(' ');return [+n,local]});
const known=new Set([38,88,89,98]);
const shared={
 38:['foot','face','crest'],88:['west','nw','north'],
 98:['city-west','city-center','city-east'],89:['inner-bend','prism','sunrise']
};
// Shoulder keys are the NEXT level. Coordinates are east, height, south.
// Capped ridges and diagonal flares open a sightline before a transfer.
const ways={
 19:[['treeline',-108000,8180,97500,870,'olive']],
 10:[['sandbank',-94000,3440,57520,676,'sand']],
 7:[['graving',-96100,5100,52040,870,'steel'],['reach',-91300,4890,43480,786,'steel']],
 26:[['flare-coast',-70800,6710,35400,740,'sun']],
 12:[['snowcut',-61400,6130,57100,740,'ice']],
 39:[['drift',-79080,5780,79500,730,'snow']],
 14:[['wake',-40600,4280,75700,659,'tide']],
 2:[['ridge-mouth',-36200,6270,40350,752,'stone']],
 100:[['gatehouse',-28960,4170,33000,596,'plum']],
 23:[['iron-fence',-21920,3220,29750,485,'oak'],['fruit',-17640,2970,27910,489,'leaf']],
 1:[['under-leaves',-14580,2140,26940,494,'olive']],
 25:[['swing',-12790,2290,31000,523,'leaf'],['vault',-9000,940,32400,639,'slate']],
 99:[['south-swing',-4350,2430,40600,1040,'clay'],['sun-spur',-1450,3240,52900,960,'oak'],['sun-spine',6650,3700,50750,863,'steel'],['under-sun',8790,1650,41040,812,'sand'],['south-apron',11320,-430,27800,812,'sand']],
 3:[['pier-exit',15100,-430,24260,556,'oak'],['east-passage',22200,2300,17710,802,'sun'],
   ['approach-jungle',23740,5560,-9240,893,'leaf'],['headland',-2040,7600,-18220,1025,'moss'],
   ['above-jungle',-21250,9650,-13730,1115,'olive'],['granite',-39600,6020,8460,655,'stone']],
 37:[['east-dream',-34700,5280,9770,678,'lilac']],
 5:[['sky-lane',-47620,7390,-6400,838,'sky']],
 6:[['low-saddle',-76375,6450,-4920,805,'sand']],
 4:[['bay-seven',-76000,7840,3970,812,'steel']],
 32:[['airfield',-67850,9210,-22200,866,'steel'],['acrobat',-87200,6800,-27300,1002,'ice']],
 17:[['above-wind',-94850,6460,-42770,933,'moss']],
 27:[['tower-catch',-75780,7460,-41000,831,'steel']],
 16:[['moonrise',-100410,13050,-65520,1180,'stone'],['southern-turret',-103400,8190,-87760,824,'stone']],
 88:[['outer-arena',-123290,3890,-104770,645,'stone'],['west-watch',-123880,5750,-108000,798,'stone']],
 91:[['north-exit',-108000,8640,-130000,1440,'navy'],['flag-drop',-101800,4840,-112140,778,'snow']],
 22:[['drum',-89300,8600,-96980,913,'violet']],
 15:[['clock-sill',-72180,9880,-83100,710,'steel']],
 30:[['run-out',-61490,5540,-66500,760,'sky']],
 28:[['lightwell',-49980,6180,-39500,755,'ice']],
 29:[['back-lane',-42780,4610,-26860,518,'steel']],
 34:[['backspin',-21800,5930,-53980,721,'ice']],
 20:[['flare-hill',-41410,6010,-55310,862,'cream']],
 42:[['top-latch',-51600,9310,-97630,765,'sand']],
 31:[['junction',-36300,5640,-104230,654,'copper']],
 40:[['stacks',-26450,7070,-85430,635,'steel']],
 41:[['signal',-22640,9380,-90640,619,'steel'],['grain',-14510,5010,-78240,663,'copper']],
 45:[['plunge',1890,4340,-56300,506,'olive']],
 59:[['wing',12580,6340,-29120,708,'spray']],
 60:[['razor',25320,5430,-10640,598,'stone']],
 61:[['air-collar',49750,7200,-34500,700,'ice']],
 78:[['smoke',59810,10140,-10300,940,'rose']],
 75:[['dawn',75510,6340,-4160,819,'navy']],
 54:[['string',83910,7620,-32470,750,'jade']],
 47:[['beam',70160,8270,-59410,717,'amber']],
 48:[['cold-flank',44570,7540,-51820,848,'tide']],
 21:[['noise',43500,6450,-65450,671,'lilac']],
 57:[['uphill',22280,7100,-93120,763,'olive']],
 58:[['six-survey',20500,8290,-107880,1002,'sky'],['north-yard',51250,10070,-106950,1073,'ice']],
 55:[['high-window',83910,7900,-82940,709,'sky']],
 98:[['city-mouth',111000,4380,-115330,1440,'navy']],
 68:[['outbound',140170,6310,-107110,829,'slate'],['lean',126380,7030,-81860,821,'plum']],
 70:[['leeward',135430,7230,-51580,926,'ice']],
 66:[['sugar',112030,6430,-44500,652,'rose']],
 72:[['third-bell',121650,5710,-22680,768,'lilac']],
 71:[['dusk',150240,4930,-17820,738,'slate']],
 89:[['sea-east',166840,8020,-22830,1230,'sky']],
 74:[['low-sea',177220,14520,8070,985,'spray'],['seaward',166820,11340,14480,783,'sky']],
 77:[['blue',145660,5710,21590,706,'navy']],
 79:[['green',110630,5400,24210,716,'olive']],
 80:[['end-street',139810,4690,39500,742,'lilac']],
 82:[['blast',163800,8380,53940,872,'ice']],
 83:[['toffee',146990,7120,73050,810,'rose']],
 85:[['burrow',133100,6550,82210,695,'brick']],
 90:[['eye',155130,6310,103170,751,'steel']],
 93:[['tide',152170,6180,128180,755,'tide'],['deep-air',131470,8060,138520,1030,'sky']],
 92:[['lava',101400,8000,126380,1100,'brick']],
 97:[['arc',60500,8840,135460,800,'sand']],
 96:[['straightening',37030,5900,128300,799,'slate']],
 95:[['exit-lights',19820,7000,138330,1065,'rose'],['home-wind',-16750,5360,136000,1160,'sky']],
 86:[['night-air',-17110,6530,106100,763,'ice']],
 35:[['sail',-36440,6200,87090,739,'tide']],
 94:[['ember',-56400,6400,112010,803,'rose']],
 38:[['dusk-return',-76640,6450,129910,1025,'navy'],['last-corner',-108000,4850,139000,1440,'navy']]
};
export function thoroughfare(ctx){
 const R=ctx.blocks.get(87),outer=R.routes.find(p=>p.id.endsWith('/world-loop'));
 outer.role='express';
 const stops=new Map(),exchange=[];
 // Pass through the actual gate, castle basement, records and temple floor.
 const through={
  16:['bridge-end','grove','forest','shortcut-rim','apron','gate'],
  8:['court','cistern','well','basement'],
  11:['under-wall','castle-ramp','junction','records','basement-one'],
  9:['shaft','arena-one'],
  90:['brain','brainstem','spiral','inner','mouth','jaw','jetty','dock']
 };
 const reusedLanes=new Map();
 for(const n of [16,8,11,9,89,90])for(const route of ctx.blocks.get(n).routes)for(const e of route.transitions){
  if(e.mode!=='walk')continue;
  const a=ctx.sites.get(e.from).support,b=ctx.sites.get(e.to).support;
  reusedLanes.set(a+' '+b,e.via);reusedLanes.set(b+' '+a,e.via);
 }
 R.borrow('inner-bend',89,'inner-bend','sky-crossing');R.borrow('sunrise',89,'sunrise','sky-crossing');
 for(const [n,key]of order){
  const B=ctx.blocks.get(n);
  if(!B||!B.sites[key]||stops.has(n))throw Error('Missing exchange '+n+' '+key);
  let names=shared[n];
  if(!names){
   const tag='via-'+n;
   R.borrow(tag,n,key,'through');
   R.link('shared-run',n,tag,key,'proposed');names=[tag];
   for(const place of through[n]?.slice(1)??[]){
    const street='lane-'+place;
    R.borrow(street,n,place,'through');names.push(street);
   }
  }
  stops.set(n,names);
  B.link('street',87,key,names[0],known.has(n)?'authored':'proposed','Exact location is a proposed road alignment.');
  exchange.push({n,local:B.axis(key).id,from:R.axis(names[0]).id,to:R.axis(names.at(-1)).id,
   alignment:'proposed',crossing:known.has(n)?'manuscript':'current direction'});
 }
 if(stops.size!==99)throw Error('Incomplete route through the World');
 const sequence=[],steps={},reused=new Map([['treeline','upper-bank'],['city-mouth','approach'],['last-corner','rise-in'],['north-exit','north-bend']]);
 const corner=(name,x,h,z,w,t)=>pt(name,x,h,z,w,w,t,82,'district-corner');
 const code=name=>Array.isArray(name)?name[0]:name;
 const append=name=>{
  const previous=sequence.at(-1);
  if(typeof previous==='string'&&typeof name==='string'){
   const segment=outer.transitions.find(e=>e.from===R.axis(previous).id&&e.to===R.axis(name).id);
   const lane=reusedLanes.get(R.axis(previous).support+' '+R.axis(name).support);
   if(segment||lane)steps[sequence.length]={kind:'shared',via:segment?.via??lane};
  }
  if(previous&&!steps[sequence.length]){
   const key=code(previous)+'/'+code(name);
   for(const row of bends[key]??[])sequence.push(corner(...row));
  }
  sequence.push(name);
 };
 append('foot');
 for(const [n]of order.slice(1).concat([order[0]])){
  const last=exchange.find(e=>e.from===R.axis(sequence.at(-1)).id);
  if(last)for(const name of stops.get(last.n).slice(1))append(name);
  for(const row of (ways[n]??[]))append(reused.get(row[0])??corner(...row));
  append(stops.get(n)[0]);
 }
 // Width ramps into contact. The original four crossings use the exact
 // through faces and are never drawn or collided twice.
 const size=key=>{
  if(Array.isArray(key))return Math.min(608,Math.round(key[4]*.66));
  const p=R.contacts[R.axis(key).id];return Math.min(628,Math.max(140,Math.round(Math.min(p.maxX-p.minX,p.maxZ-p.minZ)*.8)));
 };
 R.path('everywhere',sequence,{role:'primary',steps,tint:'steel',width:i=>[size(sequence[i-1]),size(sequence[i])],
  note:'Through every other course. Stations are shared ground. No independent race room.'});
 R.stops=exchange;R.open='Bearing, street placement and entry speeds are proposed. No separate level room.';
 R.known='Current direction calls for a continuous race through the World. The manuscript identifies the fourth hill and crossings of 88, 89 and 98.';
 R.source='M596, M780, M786 + current direction / alignment proposed';
 return exchange;
}
