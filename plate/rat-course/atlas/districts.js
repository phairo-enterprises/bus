import {start,pt,circle,turn,ringPt} from './block.js';

export function voyage(ctx,n=35){
 const train=n===76,vehicle=train?'carriage':'ship';
 const V=start(n,ctx,{title:train?'Midnight train':'Pirate ship',material:train?'steel':'oak',edge:'sun',parent:train?35:null,
  known:train?'Train replaces ship. The parent is named Dare to Dream, printed as Level 36, numbered 35 in the list.':'Start on the docks. The goal travels with the ship. Leave the ship for switches along the route.',
  open:'Boarding clock, motion, switch count and final docking position.',format:'moving-goal'});
 const d=train?361:656;
 if(train){
  V.design='Railway yard • turntable siding to express';
  V.source='Manuscript train substitution • boarding station and siding proposed';
  V.path('board',[pt('quay',-4400,138,-3070,816,971,'steel'),pt('points',-2165,67,-2450,566,596,'violet'),
   pt('stairs',-3470,277,-1514,338,423,'navy'),pt('departure',-3024,233,79,639,795,'steel'),
   pt('platform',-2338,200,80,375,681,'amber'),pt('coupling',-1640,172,54,253,338,'sun'),pt('stern',-1070,159,82,511,d,'navy'),
   pt('deck',0,123,0,1160,d),pt('bow',1140,183,0,644,d,'sun',103,'moving-goal')],
   {width:239,steps:{5:'jump'},note:'Proposed train stopping position.'});
  V.path('signal',['points',pt('bridge',745,390,-2730,660,664,'steel'),
   pt('gate',1350,349,-1770,409,455,'amber'),'bow'],{role:'detour',width:302});
  V.box('shed',-3630,924,-1640,1764,3794,152,'navy');
  V.arch('walkway','stairs','z',582,414,60,'sun');
 }else V.path('board',[pt('quay',-2850,0,1220,1064,571,'stone'),pt('departure',-1140,45,950,655,592,'sand'),
  pt('stern',-1070,159,82,511,d,train?'navy':'copper'),pt('deck',0,123,0,1160,d),
  pt('bow',1140,183,0,644,d,'sun',103,'moving-goal')],{width:251,steps:{2:'jump'},
   note:'Boarding pose at one instant. The ship or train carries the goal.'});
 for(const [j,name]of ['stern','deck','bow'].entries()){
  const x=V.axis(name).x-V.origin[0],z=-880-j*27;
  V.path('switch-'+j,[name,pt('switch-site-'+j,x-42,97,z,382,384,'amber',88,'switch')],{role:'switch-detour',step:'jump'});
 }
 if(train){
  for(let i=-1;i<=1;i++)V.box('car-roof-'+i,1060*i,544,i===-1?82:0,809,d+115,77,'navy');
  for(const sign of [-1,1])V.box('running-rail-'+sign,0,-90,sign*122,7720,60,185,'steel');
 }else{
  V.prism('keel',[[-1548,-249],[1344,-310],[1784,38],[-1140,334]],-44,483,'copper');
  V.box('mast',-201,2040,-220,77,87,1996,'oak');
  V.box('top-yard',-201,1780,-214,697,92,80,'cream');
  V.box('bridge-cabin',388,659,59,400,540,175,'cream');
 }
 V.volume('terminal-berth','destination-reserve',3180,216,0,516,141,371);
 V.endpoint='moving-goal';V.option('alignment',train?['Walk the bent turntable siding to the far car','Stretch the cars along a shallow turn']:['Ship parallel to the dock','Bow-in boarding from the pier end'],
   train?'M739 names the vehicle swap. M574 locates the named original at 35. The printed 36 remains a source conflict.':'M575 requires a boardable moving finish and separate switch approaches. The departure pose leaves the water open.',0);
}
export function rolling(ctx,n=36){
 const R=start(n,ctx,{title:'Folded hill road',material:n===36?'leaf':'amber',edge:'cream',parent:n===36?null:36,
  known:n===36?'Rolling hills with stacked paths, loops, tunnel routes and plug-dependent travel.':'Cordial Upbringing remix.',
  open:'Plug locations, cord reach, loop mechanics and exact upper line.',source:n===36?'manuscript':'parent-template'});
 if(n===81){
  R.design='5 am Sprint • service road rising above the boulevard';
  R.source='Cordial remix • street forks and exposed descent proposed';
  R.path('road',[pt('field',-5210,44,3400,842,716,'amber'),
   pt('sweep',-3240,230,3460,704,637,'clay'),pt('rise',-1140,672,3140,648,675,'coral'),
   pt('pass',267,348,1810,565,668,'sky'),pt('under',460,78,284,720,661,'slate'),
   pt('tunnel-out',-597,324,-847,639,585,'navy'),pt('cross',-267,980,-1920,417,571,'coral'),
   pt('summit',1270,1454,-2610,538,538,'amber'),pt('back-bank',2320,837,-925,485,694,'clay'),
   pt('plaza',2490,473,1280,773,847,'amber'),pt('terminal',4880,138,1370,839,852,'sun')],
   {width:i=>i<3?467:i===7?187:280});
  R.path('upper',['sweep',pt('cafeteria',-2600,1011,1590,961,986,'cream'),
   pt('plug',-2690,1320,-740,519,497,'copper',75,'socket'),'cross'],{role:'skill',width:163});
  R.path('low',['under',pt('hollow',1510,-280,401,603,468,'plum'),
   pt('cable',3500,-73,397,397,507,'sun',88,'socket'),'terminal'],{role:'detour',width:201});
  R.at('lower-plug','hollow',128,-82,'secret-socket');
  R.arch('street','under','z',837,359,84,'steel');
  R.box('sign',456,762,309,1654,944,275,'copper');
  R.endpoint='sprint-end';return;
 }
 const path=[pt('field',-5410,0,500,616),pt('sweep',-3940,378,380,424),pt('rise',-2910,745,-604,454),
  pt('under',-1700,225,-1250,483),pt('tunnel-out',-520,210,-1190,493),
  pt('turn-east',740,567,-1660,439),pt('crown',2190,907,-660,429),
  pt('cross',1340,979,590,502),pt('turn-back',136,1200,701,410),pt('round',-470,1286,-270,449),
  pt('high-pass',-590,1370,-1370,472),pt('summit',1270,1454,-2610,538),
  pt('back-bank',3420,651,-1720,445),pt('terminal',5280,69,1310,576)];
 R.path('road',path,{width:299});
 R.path('upper',['sweep',pt('upper-lane',-3000,1085,1220,541,584,'olive'),
   pt('plug',-1790,1431,1550,377,367,'amber',54,'socket'),'turn-back'],{role:'skill',width:148});
 R.path('low',['under',pt('hollow',-919,-398,387,660),pt('cut',1040,-211,2130,447,522),
   pt('cable',3820,224,1900,465,484,'sun',74,'socket'),'terminal'],{role:'detour',width:195});
 R.arch('tunnel','tunnel-out','x',711,354,81,'oak',-247,237);
 R.box('roof',-1310,790,-1240,1320,950,152,'moss');
 R.at('lower-plug','hollow',197,0,'secret-socket');
 R.endpoint='road-end';R.option('stack',['Upper return crosses the tunnel roof','Outer loop curves away from the tunnel'],'The course needs vertical alternatives and rolling travel. A separated return protects the low opening and reveals the high fork.',0);
}

export function diner(ctx){
 const D=start(37,ctx,{title:'Diner over the ditch',format:'three-laps',material:'moss',edge:'sun',
  known:'Leave a diner wall, pass on a two-tier road over a ditch, cross a mountain or use the tree splits. Return through the kitchen to the bar.',
  open:'Breakable wall segment, tree bearings and service entrance.'});
 D.path('lap',[pt('bar',-4090,322,900,854,806,'sand'),pt('wall',-3070,322,900,352,534,'clay'),
  pt('road',-1260,478,830,848,545,'stone'),pt('flatten',490,317,590,734,637,'moss'),
  pt('trees',1940,290,170,567,577,'olive'),pt('center',3420,394,150,571,592,'oak'),
  pt('bend',4780,376,-880,551,591),pt('turn',3390,578,-2350,516,576),
  pt('west',-1130,316,-2740,617,638),pt('kitchen',-4150,322,-795,1143,1265,'sand'),'bar'],{width:350});
 D.path('lower-road',['wall',pt('dip',-2480,-114,1851,425),pt('ditch-road',-1030,-158,1290,675),pt('climb-back',490,72,1590,414),'flatten'],{role:'lower',width:226});
 D.path('hill',['flatten',pt('foothill',1510,612,1380,587),pt('rise',2980,774,1190,766),'bend'],{role:'summit',width:220});
 D.path('grove',['trees',pt('trees-north',2760,349,-702,538),'center'],{role:'alternative',width:166});
 D.box('ditch',-1280,-616,1230,1840,1880,146,'clay');
 D.arch('break-out','wall','x',528,301,72,'brick');
 D.box('cafe-cover',-4100,839,50,1900,3130,162,'brick');
 D.box('counter',-4390,436,859,160,658,134,'oak');
 D.box('cooker',-3680,503,-550,174,440,190,'steel');
 for(let i=0;i<4;i++){
  const x=[1990,2590,3550,4070][i],z=[-661,544,-701,554][i];
  D.box('trunk-'+i,x,1002,z,158,170,901,'oak');
  D.box('tree-'+i,x,1745,z,908,767,670,'leaf');
 }
 D.endpoint='lap-line';
 D.option('bar',['Service entrance across the north road','Kitchen return along the rear wall'],'M589 returns to the kitchen before the bar. The northern return leaves two separated crossings of the ditch.',0);
}
export function puzzle(ctx){
 const R=start(39,ctx,{title:'Random House',format:'treasure-static-exit',material:'clay',edge:'cream',
  known:'Front entrance puzzle, rooms, lift, upstairs kitchen and a second hub. Four wings return to the yard before a final elevator contest.',
  open:'Gravity orientations, switch order, room count, lift behavior and locked door times.'});
 R.path('visit',[pt('yard',0,0,2670,1061,886,'olive'),pt('foyer',0,120,1320,744,617,'sand'),
  pt('east',1720,221,1074,911,723,'lilac'),pt('lift',2410,327,-272,674,721,'steel'),
  pt('kitchen',1950,680,-1050,692,646,'cream'),pt('stairs',416,951,-1340,580,578,'copper'),
  pt('hub',0,1260,0,900,920,'amber',110,'junction')],{width:239,steps:{4:'jump',6:'jump'}});
 R.arch('front','foyer','z',582,468,95,'copper',246);
 R.arch('upstairs','kitchen','x',515,340,56,'stone',-217);
 const wings=[['lava',-3330,-958,464,'coral'],['river',-2020,261,-2400,'tide'],
  ['forest',82,786,-3780,'leaf'],['stars',3640,2130,-1720,'navy']];
 for(let i=0;i<4;i++){
  const [name,x,h,z,t]=wings[i],w=i<2?-1:1;
  R.path(name,['hub',pt(name+'-door',x,h,z,628,631,t),pt(name+'-return',w*(3780+i*530),h,i===3?5320:1730+i*733,693,630,t),'yard'],
   {role:'puzzle-wing',width:184});
  R.volume('door-'+name,'gravity-door',x,h+83,z,219,137,212);
 }
 R.path('final',['yard',pt('lift-floor',-1360,70,3710,687,615,'steel'),pt('exit',-1340,418,3120,488,441,'sun')],
   {role:'exit',width:206,steps:{2:'jump'},note:'Two lift stops, motion and switches remain external.'});
 R.endpoint='secondary-hub';R.option('wing-order',['Lava and river west, forest and roof east','Mirror the two pairs around the hub'],'All four choices must return through the front yard. The proposed split preserves an exposed central room.',0);
}
