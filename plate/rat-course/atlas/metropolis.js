// Metrotropicalus, manuscript 2812–2825. The sixteen assignments and
// receipt locations below are proposed. Retain the original downtown roads,
// northern 87 crossing, service block and measured front/rear station logic.
import {mark,primary,connectWalk,streets} from './boulevards.js';

// The street axis is in thousands of MAX units. Height is local and upward.
// Each district has a long continuous entry and at least one other way out.
const wards=[
 [40,'viaduct','Rail yard','steel',[
  ['switchyard',0,540,-16],['signal-hill',8,1030,-27],['three-tracks',10,1500,-49],
  ['pallet-turn',32,1630,-58],['plateau',39,910,-40],['sidings',33,410,-28],
  ['viaduct',23,1900,-31],['rail-head',19,3060,-53],['end-points',22,2630,-68]]],
 [18,'exchange-hall','Covered market','copper',[
  ['salt-dock',10,1590,-77,2630],['canopy-hall',4,1800,-101,2210],['old-counter',28,1520,-105],
  ['wholesale',35,2530,-91],['exchange-hall',27,2410,-82,2310],['delivery-road',48,2000,-76],
  ['under-stalls',61,460,-88],['dye-pier',60,340,-118],['far-dock',32,1120,-122]]],
 [14,'glacier','Frozen lake','ice',[
  ['lake-mouth',11,2460,-128],['wind-bank',3,3350,-149],['frozen-flats',10,2940,-172,2890],
  ['houseboat',33,3520,-179],['glacier',42,4320,-168,2560],['ice-turn',34,3740,-143],
  ['low-ice',21,2300,-139,1920],['ice-tube',33,1490,-157],['dune-road',58,1910,-180]]],
 [7,'derrick','Dark harbor','navy',[
  ['barge-way',45,1080,-191],['lamp-pier',26,670,-190],['beach-walk',6,580,-204,3200],
  ['strand',13,370,-221,2800],['long-quay',33,970,-228],['rigging',47,1920,-222,800],
  ['derrick',46,2980,-205],['crane',62,3870,-199],['dry-slip',77,2670,-211]]],
 [10,'water-stairs','Old crescent','oak',[
  ['stave',83,1990,-230],['hook',72,1320,-250],['boathouse',60,770,-252],
  ['boiler',48,300,-243],['ferry',34,470,-244],['lock-gate',19,1460,-260],
  ['water-stairs',20,2590,-278,1730],['stores',37,3070,-290],['cooper',56,3620,-284],
  ['mast-walk',66,4680,-267],['high-bollard',83,5140,-271]]],
 [39,'ballroom','Hotel annexe','lilac',[
  ['porter',90,4800,-288,1830],['red-room',111,4760,-291],['luggage',116,3860,-275],
  ['wrong-floor',100,4380,-266],['banquet',95,5000,-245],['ballroom',117,6200,-245,3590],
  ['lounge',122,6870,-266],['clerestory',140,7600,-269],['attic',145,8260,-292],
  ['hotel-roof',126,9010,-307]]],
 [15,'minute-hand','Clock quarter','plum',[
  ['rooftop-train',158,7930,-328],['old-yard',184,6170,-322],['bell-tower',192,6670,-302],
  ['clock-rim',181,7810,-283],['minute-hand',166,8500,-278,2050],['small-hand',159,9200,-291],
  ['alarm',163,9910,-306],['chimes',177,11020,-304],['clock-walk',199,11800,-287]]],
 [29,'flywheel','Pumping works','steel',[
  ['overflow',210,9720,-309],['flume',227,7860,-324],['catchment',241,5990,-317,2710],
  ['pumps',232,5290,-291],['flywheel',221,5600,-282],['ballast',216,6850,-263],
  ['catwalk',236,7820,-254,820],['power-house',246,8450,-277],['spillway',252,7710,-299]]],
 [47,'foundry','Crater works','brick',[
  ['quarry-stack',274,7410,-319],['pour',296,8040,-316],['crater',307,8990,-303],
  ['crater-rim',296,9510,-284,1460],['chimney',276,10600,-287],['foundry',274,11800,-301,2480],
  ['smokestack',294,13390,-313],['kiln',315,14580,-302],['furnaces',318,15110,-274]]],
 [19,'headland','Cliff highway','tide',[
  ['spill',302,12110,-258],['sea-gate',281,9310,-255],['cutback',268,7570,-243],
  ['docks',281,5620,-230],['coast-wall',310,4130,-239],['headland',326,3580,-227],
  ['white-coast',322,2720,-208],['north-beach',298,1180,-204,2860],['lagoon',273,710,-213]]],
 [76,'tram-stop','Tramway','sky',[
  ['tram-depot',253,1530,-204],['junction',244,1810,-189],['steam',249,2360,-169],
  ['tram-stop',274,2870,-171,1780],['bridge-box',296,3640,-187],['yard-arm',321,4220,-180],
  ['shunting',332,3880,-158],['turntable',304,3200,-148],['lift-bridge',280,4590,-149]]],
 [3,'gravel-heap','Quarry','sand',[
  ['lower-pit',254,2420,-136,2100],['ore',270,3290,-120],['upper-pit',291,4470,-123],
  ['bedrock',314,5560,-131],['loose-stone',330,6500,-117],['crusher',325,7480,-96],
  ['gravel-heap',303,8980,-87,1530],['pebble',281,9910,-92],['blue-stone',263,10760,-103]]],
 [63,'roof-fair','Rooftop market','jade',[
  ['four-corners',244,9550,-83],['shutters',256,8930,-62],['cornice',279,8300,-69,910],
  ['roof-fair',298,9180,-62,2740],['canopy',327,9670,-71],['water-tower',334,10340,-46],
  ['upper-deck',309,9450,-33],['bandstand',281,8250,-39],['market-edge',262,7930,-19]]],
 [73,'tree-house','Garden ruins','olive',[
  ['plaza',241,6970,-24,1890],['steps',224,6710,-11],['roots',201,5580,-18],
  ['stump',207,6690,-36],['tree-house',222,7980,-41,940],['hollow-tree',235,9110,-58],
  ['lookout',224,9950,-75],['bough-sale',206,10560,-71],['gatehouse',190,9440,-54]]],
 [1,'green-bank','Canal return','leaf',[
  ['canal-wall',171,8170,-35],['paired-beams',163,7610,-16],['ledge',143,6470,-12],
  ['green-bank',128,6090,-28],['cascade',134,5100,-47],['archway',146,4270,-64],
  ['reed-island',129,2870,-73],['canal-island',105,1880,-59,2460],['aqueduct',101,3120,-36]]],
 [46,'office-bridge','Twin offices','violet',[
  ['east-office',109,4340,-15],['entry-ramp',95,5390,-7],['skylight',82,6600,-16],
  ['office-bridge',90,7310,-33,1790],['west-office',80,8490,-50],['archive',67,9550,-51],
  ['office-loop',58,10590,-36],['elevator',65,11640,-20],['night-window',78,12330,-31],
  ['exit-flyover',84,9660,-2],['night-road',35,7080,-5],['service-stairs',22,5700,-9]]]
];
export const cityMarks=Object.freeze(wards.map(d=>d[1]));
export const assignments=Object.freeze(wards.map(([parent,mark,title,tint,path])=>
 ({parent,mark,title,entry:path[0][0],exit:path.at(-1)[0],tint,source:'proposed'})));

export function metropolitan(ctx){
 const b=ctx.blocks.get(98),{terrace,crown,wall}=streets(b);
 const nodes=['five-way','boulevard','exchange','cross-center'];
 const widths=[582,1180,1490,940,640,1640,645,533,755,1200,560,739,810,526,430,925];
 const ink=new Map(),span=new Map();
 for(const [i,[parent,receipt,title,color,rows]] of wards.entries()){
  for(const [id,x,h,z,w=1230] of rows){
   const on=id===receipt;
   nodes.push(mark(id,x,h,z,w,on?'sun':color,w,on?'ward':'street'));
   ink.set(id,color);span.set(id,widths[i]);
  }
 }
 nodes.push('block-12-ramp','north-station','far-exit');
 const name=i=>typeof nodes[i]==='string'?nodes[i]:nodes[i][0];
 const route=primary(b,'metropolis',nodes,{note:'Draft outer circuit through sixteen remixed districts. The old avenue is still a downtown road.',
  width:i=>span.get(name(i))??405,tint:i=>ink.get(name(i))??'slate'});
 b.open='The selected neighborhood identities, their street sequence and every marked stop are proposals. Keep the old city center as an optional approach.';
 for(let i=1;i<=16;i++){
  const old=b.routes.find(r=>r.id===b.id+'/block-'+i);
  old.role='local-street';old.note='Downtown service spur. See '+assignments[i-1].title+' for its proposed larger district.';
 }
 // The rear grid can approach the first junction from the right. Both
 // choices reach the same moving field without touching the finish line.
 const side=(id,from,to,color,width,rows)=>connectWalk(b,id,[from,...rows.map(([k,x,h,z,w=810])=>
  mark(k,x,h,z,w,color)),to],{role:'shortcut',width,tint:color});
 side('right-transfer','right-exit','signal-hill','amber',340,[['rail-market',5.2,270,-8.8],['milk-depot',8,480,-15.8]]);
 side('freight-chute','three-tracks','viaduct','slate',227,[['freight',14,1960,-42],['switchback',30,2370,-43]]);
 side('below-market','salt-dock','exchange-hall','navy',501,[['auction',18,390,-90]]);
 side('meltwater','wind-bank','glacier','tide',857,[['snowdrift',15,1240,-152],['under-ice',29,820,-164],['vent-hole',39,2410,-165]]);
 side('scaffold','lamp-pier','derrick','copper',213,[['crab-pot',30,2060,-201],['sling',37,3350,-214],['net',43,3070,-212]]);
 side('harbor-cut','hook','water-stairs','sand',385,[['foghorn',61,1020,-269],['old-hull',41,1290,-275]]);
 side('staff-only','red-room','ballroom','stone',266,[['guest-lift',109,6290,-267]]);
 side('clock-cut','bell-tower','minute-hand','rose',302,[['counterweight',175,6290,-297],['faces',169,7450,-287]]);
 side('thin-spool','overflow','flywheel','sky',209,[['reservoir',213,8860,-297]]);
 side('reverse-loop','flywheel','pumps','spray',339,[['sluice',217,4400,-299]]);
 side('inside-crater','quarry-stack','foundry','clay',294,[['mold',281,8540,-311],['red-hot',288,10100,-297]]);
 side('coast-cut','spill','headland','ice',429,[['chalk',308,8950,-248],['underpass',312,5370,-229]]);
 side('side-track','tram-depot','tram-stop','stone',211,[['valve',258,2450,-185]]);
 side('up-dump','ore','gravel-heap','steel',300,[['crusher-a',281,5840,-110],['dump',300,8250,-101]]);
 side('upper-arcade','four-corners','roof-fair','pine',296,[['fair-lift',260,10890,-76],['race-club',282,11460,-78]]);
 side('ruin-wall','plaza','tree-house','leaf',267,[['tree-fort',230,8160,-29]]);
 side('fast-green','canal-wall','green-bank','jade',282,[['weir',152,8940,-33],['lock',141,7590,-29]]);
 side('office-walk','east-office','office-bridge','cream',333,[['annex',118,5190,-26]]);
 side('after-hours','west-office','night-window','glass',297,[['signwalk',69,10640,-39]]);
 // Retain the short city journeys available to an arriving visitor.
 side('rail-footbridge','block-1-ramp','cross-west','amber',230,[['trestle',-2.42,513,-6.36,481]]);
 side('canal-walk','block-2-ramp','block-3-ramp','tide',226,[['flood-clock',-6.6,-60,-1.4,430]]);
 side('barge-walk','block-4-ramp','block-5-ramp','copper',231,[['boat-ramp',-4.1,70,6.72,533]]);
 side('arena-tram','block-6-ramp','block-7-ramp','steel',182,[['fan-ramp',1.8,605,6.38,511]]);
 side('flower-stair','block-8-ramp','block-9-ramp','moss',279,[['rose-bay',7.42,361,5.87,495]]);
 side('night-bus','block-10-ramp','block-11-ramp','navy',265,[]);
 side('station-tunnel','block-13-ramp','block-12-ramp','sky',285,[['under-step',9.02,-170,-4.74,449]]);
 side('office-exit','block-14-ramp','block-15-ramp','slate',314,[['evening',5.54,673,-.85,468]]);
 side('rear-fold','block-16-ramp','grid-corner','clay',266,[]);
 // The distinctive motifs have actual side walls and landing surfaces.
 // Keep the center of the empty lake and the open cliff visible from above.
 terrace('three-tracks','x',-1,5,'navy',[950,1350,740,780,970],2760);
 wall('three-tracks','z',-1,17200,1880,'steel');
 crown('signal-hill','z',1880,'amber');
 terrace('canopy-hall','x',-1,7,'brick',[900,740,1590,720,1190],2320);
 terrace('old-counter','x',-1,3,'sand',[680,930,680],2110);
 crown('exchange-hall','x',2950,'jade',1250);
 wall('frozen-flats','z',-1,11800,560,'ice',6700,2300);
 b.prism('glacier-fin',[[53400,-169000],[58000,-168000],[58100,-156400],[54500,-157000]],5800,5430,'glass');
 crown('ice-tube','z',1620,'ice');crown('vent-hole','x',1190,'tide',580);
 terrace('beach-walk','z',-1,4,'steel',[870,1490,5110,3900],3250);
 crown('rigging','z',1300,'copper');
 b.box('harbor-boom',47500,6100,-215500,800,23400,390,'copper','structure');
 wall('boiler','x',1,8400,2500,'oak');
 crown('water-stairs','z',1960,'cream');
 terrace('porter','z',-1,4,'plum',[4010,6900,3120,5130],3040);
 b.box('ballroom-ceiling',117000,8310,-245000,15600,16600,380,'plum','ceiling');
 crown('ballroom','x',4600,'cream',1630);
 terrace('hotel-roof','x',-1,5,'plum',[970,1120,2650,1880,3200],5100);
 wall('bell-tower','z',1,9100,6500,'brick',3550,4700);
 crown('minute-hand','x',3050,'sun');
 b.box('counterweight-beam',174000,13200,-291000,300,13600,420,'oak');
 wall('flume','x',-1,12700,1450,'steel',3090);
 crown('flywheel','x',1770,'steel',2160);
 terrace('catwalk','x',1,4,'tide',[3000,6800,5900,2900],2680);
 terrace('chimney','z',1,3,'copper',[2600,5200,3900],4260);
 crown('foundry','z',3200,'coral',1800);
 b.prism('lava-mouth',[[285000,-300000],[295000,-303000],[299000,-295000],[289000,-293000]],420,800,'coral');
 terrace('cutback','z',-1,4,'navy',[1200,2410,8700,5100],2800);
 wall('white-coast','z',1,19600,970,'stone',4570,1840);
 crown('headland','z',1890,'cream');
 terrace('junction','z',-1,5,'steel',[920,4010,1830,6060,3800],3700);
 crown('tram-stop','x',2370,'amber');
 terrace('turntable','x',1,3,'tide',[3300,3150,3000],2410);
 wall('crusher','z',1,12000,4850,'sand',2760,1520);
 b.prism('reclaimed-hill',[[299000,-115000],[308000,-116000],[307000,-97000],[303000,-98000]],7200,7810,'olive');
 terrace('roof-fair','x',1,6,'amber',[1080,700,590,1150,760,1290],2970);
 crown('shutters','z',1960,'jade');
 crown('water-tower','z',2460,'glass');
 wall('stump','z',-1,13400,6310,'oak',7040,1900);
 terrace('roots','z',-1,5,'moss',[3200,6300,9700,7100,5200],2910);
 crown('hollow-tree','z',1720,'olive');
 wall('paired-beams','z',1,13200,1510,'pine',4800);
 crown('green-bank','z',1900,'leaf');
 crown('archway','z',1570,'amber');
 terrace('east-office','z',1,6,'steel',[6100,7880,6200,8120,9900,1220],4700);
 terrace('west-office','x',-1,6,'glass',[4300,6100,7920,10020,8120,8800],4070);
 crown('office-bridge','z',2160,'violet',930);
 b.link('remix',40,'viaduct','rail-3-1-bend','proposed','One of sixteen unsourced parent choices.');
 b.option('ward-order',['North rail yard then market','Water stairs first'],'The manuscript names the count. Parent choices remain provisional.',0);
 return route;
}
