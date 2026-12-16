import {pt,ringPt,turn,circle} from './block.js';
// Remixes preserve their identified parent landmarks and the shared 87
// crossing. All in-between positions and trades are candidate geometry.
export function marketSquare(B){
 B.design='Candy City • lowered market and spiral arcade';
 B.source='Hub 4 • market, garage and arcade layout proposed';
 B.endpoint='market-roof';
 B.path('city',[pt('gate',-4980,193,1870,820,979,'rose'),pt('fountain',-2900,68,1870,1720,1671,'cream'),pt('mint-step',-3010,154,3510,748,622,'cream'),
  pt('maze-3-outer',-1290,244,3360,829,544,'lilac'),pt('basement',560,-312,2110,1102,984,'plum'),
  pt('core',-16,-610,0,839,899,'jade'),pt('turn',-1340,-211,-1420,632,525,'sky'),
  pt('alley',-3210,442,-798,585,611,'sun'),pt('ramp',-3410,774,-2970,468,429,'cream'),
  pt('candy-wheel',-694,1224,-3620,857,688,'rose'),pt('queue',2060,1557,-2350,576,727,'coral'),
  pt('balcony',3210,1980,370,801,841,'cream'),pt('east',2310,2260,2690,424,460,'lilac'),
  pt('window',-188,2690,2790,404,481,'sky'),pt('cupola',-1310,2940,1350,543,533,'rose'),
  pt('highest',501,3270,650,240,224,'sun',145,'goal')],{width:i=>i===4?415:i<11?304:186});
 B.at('garage-site','maze-3-outer',54,70,'garage-candidate');
 B.path('arcade',['fountain',pt('stall',-2280,589,179,538,782,'rose'),
  pt('passage',-1780,902,-1205,550,592,'cream'),'candy-wheel'],{role:'detour',width:239});
 B.path('spiral',['core',pt('well',1010,-211,-511,658,641,'plum'),
  ...Array.from({length:12},(_,i)=>ringPt('arc-'+i,1210,0,1150,turn(i,8),123+i*172,361,327,i%2?'lilac':'rose')),
  pt('ledge',122,2387,1647,368,304,'ice'),pt('flute',-662,2708,1786,334,438,'cream'),'cupola'],{role:'skill',width:138});
 for(const [i,x,h,z,tint]of [[1,-4420,1604,100,'rose'],[2,-1770,1728,2330,'copper'],[3,2707,1703,1681,'lilac'],
   [4,3970,2806,-2150,'cream'],[5,-1861,1490,-4148,'coral']]){
  B.box('shop-'+i,x,h,z,613,695,h+789,tint);
  B.box('awning-'+i,x,h+178,z,850,899,207,'cream');
 }
 B.arch('garage','maze-3-outer','x',617,400,64,'rose',-214,117);
 B.arch('exit-arcade','alley','z',673,804,93,'amber');
 B.option('transport',['Leave the garage visible and sealed','Open a passage when the destination is known'],
  'The candy names a garage behavior but does not name the destination. No automatic travel.',0);
}
export function teamSpiral(B){
 B.design='Death Spiral • opposed balconies around a clear central court';
 B.source='Spiral City team remix • gates, lanes and placement proposed';
 B.endpoint='arena-terminal';
 B.path('city',[pt('green',-4720,517,2104,1049,787,'jade'),pt('west',-2690,777,2971,662,853,'slate'),
  pt('beam',-2530,1293,304,473,736,'steel'),pt('center',0,1460,0,1558,1500,'copper'),
  pt('box-east',2900,1568,431,605,844,'steel'),pt('bridge',3644,2035,-1685,711,683,'slate'),
  pt('red',2000,2250,-3230,1114,819,'brick'),pt('coil-head',-429,2461,-3520,515,631,'sky'),
  pt('box-west',-2613,2736,-2160,530,702,'slate'),pt('high-gate',-1782,3040,731,424,594,'cream'),
  pt('highest',501,3270,650,240,224,'sun',145,'goal')],{width:i=>i===4?361:i===9?160:257});
 B.path('down',['red',pt('pit',580,-332,-1826,963,915,'navy'),
  pt('core',330,-610,0,1630,1660,'slate'),pt('east',1890,-147,1341,651,623,'steel'),
  pt('hide',1770,178,3100,615,577,'shadow'),'west'],{role:'descent',width:258});
 B.path('coil',['core',...Array.from({length:12},(_,i)=>ringPt('arc-'+i,0,0,1640,turn(i,9)+1.9,-465+i*246,
   429,391,i%2?'copper':'sky')),'box-west'],{role:'ascent',width:227});
 B.path('balcony',['green',pt('gallery',-4520,1137,-871,733,764,'jade'),
  pt('stairs',-3370,1761,-3125,666,628,'sky'),'box-west'],{role:'flank',width:284});
 B.path('rim',['box-east',pt('cover',4230,1834,2346,747,797,'brick'),pt('outer',3870,711,4030,704,596,'slate'),'hide'],
  {role:'flank',width:271});
 for(const side of ['green','red'])for(let i=0;i<5;i++)B.at(side+'-'+(i+1),side,-320+i*160,92*(i%2?1:-1),'team-start');
 B.arch('gate-a','green','x',892,1060,137,'jade');
 B.arch('gate-b','red','x',954,1037,136,'brick');
 B.box('overhang',4170,2312,2361,1130,1280,174,'navy');
}
export function prison(R){
 R.design='Molten Prison • ten-person yard relay and individual summit';
 R.source='Hub 5 • relay sectors, handoff sites and final slope proposed';
 R.endpoint='relay-terminal';
 const yard=[[-3860,109,-3310],[-2140,429,-4270],[1170,616,-3540],[3610,956,-1960],[3550,963,590],
  [1990,1242,2774],[-469,1510,3283],[-3370,1925,2480],[-3860,2249,16],[-2410,2770,-1996],[-668,3040,-1050]];
 R.path('inside',yard.map(([x,h,z],i)=>pt('handoff-'+i,x,h,z,777,735,i===10?'sun':i%2?'slate':'brick',189,'relay')),
  {width:i=>i<5?412:i===9?210:322});
 R.path('final',['handoff-10',pt('forge',0,3320,0,1270,1350,'sun',178,'crafting-station'),
  pt('furnace',1610,3460,-666,503,531,'amber'),pt('crown',1280,3715,611,582,591,'slate'),
  pt('summit',0,4150,1700,681,667,'coral',157,'summit')],{role:'final',width:201});
 R.terminal=R.axis('summit').id;
 R.path('shaft',['handoff-10',pt('spark',-1050,3210,-94,211,184,'sun'),
  pt('flint',-858,3560,594,214,233,'amber'),pt('ember',-356,3860,990,194,213,'coral'),'summit'],{role:'skill',step:'jump'});
 R.path('outer',['handoff-3',pt('guard',4771,440,-1044,603,806,'stone'),
  pt('cells',4417,531,2240,660,854,'slate'),'handoff-5'],{role:'detour',width:267});
 R.path('return',['handoff-7',pt('grille',-1380,256,1778,710,627,'steel'),
  pt('drain',482,29,890,873,932,'brick'),pt('trap',1230,345,-1528,649,635,'stone'),'handoff-2'],
  {width:290,role:'recovery'});
 for(const i of [1,3,5,7,9]){
  R.arch('bars-'+i,'handoff-'+i,i===3?'z':'x',919,1071,154,'basalt');
  const p=yard[i];R.box('pillar-'+i,p[0],p[1]-165,p[2],327,362,1356,'brick');
 }
 R.link('competition-sequence',47,null,null,'authored','The team winners earn an individual contest. No transport on arrival.');
}
export function unprepared(L){
 L.design='Unprepared • suspended cups over a divided arena';
 L.source='Longshot deathmatch remix • covers, rostrums and cup order proposed';
 L.endpoint='arena-terminal';
 L.path('suspended',[pt('start',-3950,850,0,970,823,'tide'),
  pt('launch',-3180,1200,-1360,480,443,'cream'),pt('bowl-1',-2280,980,-2000,589,613,'sky',141,'cup'),
  pt('bowl-2',-1280,936,-1710,531,634,'ice',153,'cup'),pt('lip',-760,1051,-821,287,334,'cream'),
  pt('center',0,1160,0,902,926,'sun'),pt('bowl-3',614,880,913,427,653,'steel',102,'cup'),
  pt('bowl-4',1423,772,1560,552,698,'ice',190,'cup'),pt('bowl-5',2450,716,1660,496,618,'sky',176,'cup'),
  pt('bowl-6',2990,851,770,406,499,'steel',147,'cup'),pt('bowl-7',3710,691,132,375,551,'stone',1209,'tower'),
  pt('bowl-8',4650,840,0,364,478,'stone',1510,'tower')],{width:302,steps:{2:'jump',3:'jump',4:'jump',6:'jump',7:'jump',8:'jump',9:'jump',10:'jump',11:'jump'}});
 L.path('return',['bowl-8',pt('vestibule',4060,290,-1510,794,631,'slate'),
  pt('gallery',2815,-71,-2780,1210,887,'navy'),pt('square',1050,-290,-1170,809,873,'steel'),
  pt('side',-1157,-336,274,531,572,'tide'),pt('elbow',-1755,207,2350,615,693,'slate'),
  pt('ramp',-3280,331,1400,419,456,'sky'),'start'],{role:'recovery',width:215});
 L.path('north',['gallery',pt('back',130,394,-3420,754,645,'navy'),pt('step',-1708,728,-2980,486,345,'slate'),
   'bowl-1'],{role:'flank',width:248});
 L.path('south',['elbow',pt('bluff',750,465,2580,925,920,'sun'),'bowl-4'],{role:'flank',width:314});
 L.path('jump',['square',pt('lower',125,92,-1491,382,437,'ice'),pt('step-two',-525,369,-1017,335,360,'slate'),
  pt('step-three',-103,706,-566,211,198,'sky'),'center'],{role:'skill',step:'jump'});
 for(const [i,x,h,z,w,d]of [[1,1450,804,-622,547,311],[2,-988,402,-1020,225,867],[3,360,591,1640,1230,318]]){
  L.box('wall-'+i,x,h,z,w,d,h+795,'basalt');
 }
}
