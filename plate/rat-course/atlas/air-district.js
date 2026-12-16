// Auction and waiting lines for the two Flying Forever remixes. A clean
// flight never needs a recovery. Players can see the cost from each lip.
import {pt} from './block.js';
export function airMarket(F){
 F.design='Windward stalls • Sky Market Raceway';
 F.source='Auction House #4 • stall positions, flight and drops proposed';
 F.path('direct',[pt('flight-0',-5760,1970,0,378,410,'ice',74),
  pt('flight-1',-4670,1775,230,400,417,'sky'),pt('flight-2',-3860,1551,950,357,440,'sky'),
  pt('flight-3',-3410,1223,1930,394,383,'ice'),pt('flight-4',-2420,907,2370,404,412,'violet'),
  pt('flight-5',-1410,768,2142,452,328,'lilac'),pt('flight-6',-552,510,1424,651,554,'sun'),
  pt('flight-7',-183,130,462,471,403,'ice'),pt('flight-8',-298,-208,-621,337,463,'sky'),
  pt('flight-9',-67,-469,-1616,320,346,'ice'),pt('flight-10',861,-664,-2130,385,374,'sky'),
  pt('flight-11',1916,-951,-2240,547,378,'sky'),pt('flight-12',2973,-1124,-1980,1014,863,'violet')],
  {step:'jump'});
 F.path('auction',['flight-6',pt('sales',890,547,1874,1583,1502,'sun',105,'auction-house'),
  pt('trade',2620,434,2015,809,758,'plum'),pt('awning',2800,210,553,488,626,'lilac'),
  pt('dock',3119,-595,-917,557,548,'slate'),'flight-12'],{role:'market',width:293});
 F.arch('auction-entry','sales','x',669,537,88,'violet',-517,140);
 for(let j=0;j<4;j++){
  const x=430+j%2*780,z=(j<2?1:-1)*510+1874;
  F.box('stall-'+j,x,640,z,532,276,126,'clay');
  F.box('canopy-'+j,x,925,z,708,473,55,j%2?'rose':'cream');
  for(const s of [-1,1])F.box('pole-'+j+'-'+s,x+227*s,898,z,26,26,297,'oak');
 }
 F.path('recover-0',[pt('wind-rack',-4240,400,1350,2606,2045,'steel'),
  pt('receipt',-4660,746,3110,543,653,'ice'),pt('step',-3510,1233,3380,461,461,'slate'),
  'flight-4'],{role:'recovery',width:236});
 F.path('recover-1',[pt('rack',-303,-1341,-540,1744,2924,'steel'),
  pt('rail',1162,-738,-695,363,409,'ice'),pt('shutter',1992,-692,-1175,327,337,'lilac'),
  'flight-11'],{role:'recovery',width:184});
 F.endpoint='delivery-dock';
}
export function hold(F){
 F.design='Hold Please • descending flight around a vertical magazine';
 F.source='Flying Forever remix • ring, magazine and landing proposed';
 const p=[[-5760,1970,0],[-4650,1803,-232],[-3650,1642,-690],[-2560,1361,-738],[-1550,1186,-360],
  [-853,983,468],[-704,838,1493],[-914,572,2528],[-1774,333,3213],[-2873,174,3310],[-3820,-58,2835],
  [-4380,-238,1900],[-4440,-563,833],[-3880,-750,-25],[-3020,-1050,-557],[-2260,-1240,-78],[-2050,-1580,924]];
 F.path('direct',p.map(([x,h,z],i)=>pt('flight-'+i,x,h,z,i===16?927:378,i===16?1121:410,
  i===16?'sun':i%4?'sky':'ice',74)),{step:'jump'});
 F.path('recover-0',[pt('west',-4960,467,-1020,2630,1688,'plum'),
  pt('bounce',-4380,928,-2664,594,677,'violet'),pt('hinge',-2305,986,-2380,435,569,'slate'),'flight-4'],
  {width:248,role:'recovery'});
 F.path('recover-1',[pt('tray',-1026,-920,1910,1930,1948,'steel'),pt('outside',825,-524,1660,517,504,'slate'),
  pt('side',1200,-210,3950,875,510,'violet'),pt('latch',-1368,157,4520,359,417,'lilac'),'flight-9'],
  {role:'recovery',width:193});
 F.prism('pole',[[-2720,1442],[-2330,1230],[-2100,1495],[-2500,1882]],2830,3930,'steel');
 for(let i=0;i<6;i++)F.box('collar-'+i,-2430,2250-i*504,1530,855,737,115,i%2?'lilac':'cream');
 F.path('return-chute',['flight-10',pt('receiver',-3520,-392,1750,376,341,'amber'),
   pt('almost',-3375,-750,881,221,342,'copper'),pt('catch',-2670,-980,702,214,235,'sun'),'flight-16'],{step:'jump',role:'skill'});
 F.endpoint='lower-tray';
}
export function face(B){
 B.design='Smiling Face Mountain • opposing pools over a cliff arc';
 B.source='Fried Rice remix • high basins, switch and ridge proposed';
 B.pad('platform',0,6406,0,1200,1200,'sun',190,'summit');
 B.path('climb-a',[pt('ramp-0',-4260,0,-2100,711,787,'stone'),pt('tooth',-4970,415,48,622,668,'moss'),
  pt('chin',-3690,891,2430,494,662,'leaf'),pt('latch',-1750,1297,3420,642,520,'pine'),
  pt('lip',510,1811,3905,698,470,'moss'),pt('dimple',2340,2012,2835,379,408,'olive'),
  pt('cheek',4010,2593,1054,774,680,'leaf'),pt('scarp',3750,3116,-1770,607,813,'olive'),
  pt('lower-arch',1560,3540,-2550,470,489,'clay'),pt('pin',-284,4091,-1400,325,411,'coral'),
  pt('first-pool',-2070,4580,-1073,1360,1008,'tide'),pt('ledge',-3110,5108,-2450,594,585,'moss'),
  pt('brow',-1560,5740,-3655,352,497,'pine'),pt('high-rim',704,6040,-2934,336,364,'ice'),
  pt('crest',276,6220,-1274,312,364,'snow'),'platform'],{width:i=>i<6?359:i>12?141:254});
 B.path('climb-b',[pt('ramp-2',3750,0,3190,736,640,'basalt'),pt('climb',1980,759,2016,647,557,'slate'),
  pt('inner',-885,1553,1750,689,586,'pine'),pt('channel',-2250,2420,98,541,691,'olive'),
  pt('first-switch',-1130,3155,-855,416,362,'lilac'),pt('nose',0,3801,320,631,592,'clay'),
  pt('second-pool',1854,4690,-843,1420,965,'tide'),pt('second-switch',3030,5307,-2020,479,579,'lilac'),
  'high-rim'],{width:185,role:'alternative'});
 B.path('wade',['first-pool',pt('stone-one',-1062,4820,-873,281,292,'sun'),
  pt('stone-two',-42,5035,-682,223,211,'sky'),pt('stone-three',1034,4885,-744,284,366,'sun'),
  'second-pool'],{step:'jump',role:'skill'});
 B.arch('first-eye','first-pool','x',984,677,108,'jade');
 B.arch('second-eye','second-pool','x',923,661,125,'jade');
 B.prism('center',[[-1400,567],[1497,415],[1314,1700],[-1016,1514]],599,2040,'stone');
 B.endpoint='high-pools';
}
export function midnight(B){
 B.design='After Midnight • two towers separated by a high wire';
 B.source='Fried Rice remix • split towers and narrow crossing proposed';
 B.pad('platform',0,6406,0,1200,1200,'sun',190,'summit');
 const a=[pt('ramp-0',-5380,0,-2460,732,749,'navy')],b=[pt('ramp-2',4950,0,3140,829,703,'lilac')];
 const rows=[[-3630,-1500],[-1950,-1580],[-1620,390],[-4014,454],[-4150,-2410]];
 for(const [i,[x,z]]of rows.entries()){
  a.push(pt('west-'+i,x,490+i*650,z,586,607,i%2?'plum':'rose'));
  const [u,v]=[[3390,2210],[1490,1734],[1080,-480],[3410,-941],[3940,1110]][i];
  b.push(pt('east-'+i,u,504+i*670,v,574,554,i%2?'violet':'sky'));
 }
 B.path('climb-a',[...a,pt('west-turn',-2000,3570,-2455,348,354,'rose'),
  pt('wire-west',-1490,4030,-1150,290,378,'plum'),pt('wire-east',1306,4185,-94,319,315,'sky'),
  pt('east-bend',3190,4774,-1570,471,506,'sky'),pt('high',1900,5138,-3270,537,590,'lilac'),
  pt('last',-308,6140,-2350,444,390,'rose'),pt('takeoff',-190,6250,-963,150,155,'ice'),'platform'],
  {width:i=>i===8?82:i<7?334:180,steps:{13:'jump'}});
 B.path('climb-b',[...b,pt('east-turn',2380,3424,2064,548,530,'sky'),'wire-east'],
  {role:'alternative',width:238});
 B.path('lower-wire',[pt('net',-10,2480,-624,2510,1117,'navy'),pt('over',-760,2740,1160,494,451,'lilac'),
   pt('east-clip',646,3112,1148,359,421,'steel'),'east-turn'],{role:'recovery',width:161});
 for(const [i,x,z]of [[1,-2720,-595],[2,2350,457]]){
  B.box('spine-'+i,x,3620,z,713,956,4720,'navy');
  for(let j=0;j<5;j++)B.box('band-'+i+'-'+j,x,j*655+411,z,890,1082,137,i===1?'rose':'sky');
 }
 B.endpoint='night-peak';
}
