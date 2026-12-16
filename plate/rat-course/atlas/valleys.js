import {start,pt,circle,turn,ringPt} from './block.js';

export function meadow(ctx){
 const R=start(17,ctx,{title:'Monsoon Meadows',material:'olive',edge:'jade',
  known:'An exposed crossing with shelter in wandering crevices, under shadows of other courses.',
  open:'Overhead identities, wind response and branching of the shelter.'});
 const route=[];
 for(let i=0;i<8;i++){
  const x=-5090+i*1440,h=180+[0,46,38,81,126,41,6,0][i];
  const z=[0,721,2334,3190,1800,970,84,0][i];
  route.push(pt('grass-'+i,x,h,z,966,1358,i%2?'leaf':'olive',468));
  R.box('south-bank-'+i,x,h+37,z+1332,1175,995,480,'moss');
  R.box('north-bank-'+i,x,h-62,-2450,874,646,540,'olive');
 }
 R.path('wind',route,{width:784});
 R.path('gust',['grass-1',pt('hump',-2470,482,885,447,391,'leaf'),
  pt('split',-1120,542,467,582,433,'moss'),pt('east-crook',270,312,479,508,491,'leaf'),'grass-5'],
  {width:216,role:'skill'});
 R.path('crack',['grass-0',pt('low-start',-4570,-328,-1250,710,560,'moss'),
  pt('notch-a',-2260,-380,-1830,415,333,'stone'),pt('notch-b',-910,-276,-1050,312,278,'moss'),
  pt('notch-c',1170,-311,-1630,416,390,'stone'),pt('notch-d',2710,-313,-1040,429,387,'moss'),
  pt('low-end',4380,-330,-1710,561,549,'slate'),'grass-7'],{role:'shelter',width:196,steps:{1:'drop'}});
 for(const [i,[x,z,w]]of [[-3490,-972,822],[-2029,-926,757],[-580,-1720,953],[1230,-865,619],[3210,-1830,646]].entries()){
  R.box('shelter-'+i,x,174,z,w,437,710,'olive');
 }
 R.option('shadows',['An unassigned high arc over the northern crack','Two unassigned approaches over the outer grass'],'M449 leaves all upper identities open. The current Horn projection is a reversible vertical study.',0);
 R.endpoint='meadow-edge';
}
export function mountain(ctx){
 const H=start(20,ctx,{title:'Jiggler Jam',material:'lilac',edge:'sun',
  known:'Hills and valleys build to a mountain with a goal on the far side. Players can go over or around.',
  open:'Final grade, side detour and the cost of crossing the summit.'});
 const waves=[0,244,88,461,92,620,158,767,132].map((h,i)=>pt('wave-'+i,-5860+869*i,h,[0,-691,-1510,-2380,-2570,-2545,-1560,-950,45][i],424,439,i%2?'plum':'lilac'));
 H.path('mountain',[...waves,pt('mid',2050,914,355,405,473),pt('summit',3160,1900,-24,536,594,'snow',1742),
  pt('far-lip',4290,1180,-384,342),pt('goal',5510,86,-125,682,680,'sun')],{width:275});
 H.path('around',['wave-8',pt('outside',1590,281,1900,443,571),pt('wide',3400,418,2540,501,491),
  pt('shoulder',5230,251,1910,465,418),'goal'],{role:'detour',width:215});
 for(let i=0;i<4;i++){
  const x=2650+344*i,z=i%2?1010:-1230;
  H.prism('fold-'+i,[[x-351,z-358],[x+119,z-411],[x+425,z+476],[x-397,z+362]],1336+i*79,1884,'plum');
 }
 H.endpoint='far-side-goal';
 H.option('bypass',['Low sweep past the east shoulder','Saddle behind the paired folds'],'The summit hides the goal on the back side. A wide bypass keeps the two choices visible at the fork.',0);
}
export function drag(ctx,n=21){
 const D=start(n,ctx,{title:n===21?'Void Dragrace':'Staring Contest',material:'navy',edge:'jade',parent:n===21?null:21,
  known:n===21?'A drag in the void. Defeat a rival and finish under never-brake for the secret mission.':'A four-person relay on the Void Dragrace family.',
  open:'Exact track isolation, visibility thresholds, handoff positions and display effects.',format:n===21?'drag':'four-person-relay'});
 if(n===96){
  D.source='Four-person drag remix • exchange sequence proposed';
  D.path('sprint',[pt('mark-0',-3890,0,-4070,836,816,'navy',65,'start'),
   pt('mark-1',682,220,-4070,1106,741,'rose',76,'handoff'),
   pt('mark-2',682,-291,1430,888,981,'jade',70,'handoff'),
   pt('mark-3',6432,-343,1430,1020,753,'rose',62,'handoff'),
   pt('mark-4',6432,0,0,786,602,'jade',65,'finish')],{width:440});
  for(const [i,axis]of ['x','z','x','z'].entries()){
   D.arch('signal-'+i,'mark-'+i,axis,716,584,57,i%2?'rose':'jade',i===3?-264:272);
   const target=D.axis('mark-'+(i+1));
   D.volume('handoff-'+(i+1),i===3?'finish':'exchange',target.x-D.origin[0],D.origin[1]-target.y,target.z-D.origin[2],268,55,268);
  }
  D.path('standby',['mark-1',pt('pit-lane',3440,630,-3960,618,658,'slate'),
    pt('spectators',4420,1100,-1310,1477,760,'violet'),pt('aisle',6835,604,-1850,416,514,'rose'),
    pt('service',7600,-411,-1000,487,561,'navy'),pt('under',7780,-412,975,803,449,'slate'),'mark-3'],{role:'pit-access',width:259});
  D.endpoint='relay-end';return;
 }
 const a=Array.from({length:5},(_,i)=>pt('mark-'+i,-6432+i*3216,0,0,786,602,i===4?'jade':'navy',65,i===0?'start':i===4?'finish':'section'));
 D.path('sprint',a,{width:415});
 for(let i=0;i<4;i++){
  const x=-6432+i*3216;
  for(const sign of [-1,1]){
   D.box('edge-'+i+'-'+sign,x+1608,27,sign*226,2440,22,51,i%2?'rose':'jade');
  }
  D.arch('signal-'+i,'mark-'+i,'x',709,586,32,i%2?'rose':'jade');
 }
 if(n===21)D.at('mission-contact','mark-4',-124,0,'mission-finish');
 D.endpoint=n===21?'drag-end':'relay-end';
 D.option('handoffs',['Four equal-length intervals','Offset intermediate slots near the light frames'],'The parent defines the void drag. The relay team size is four, with no marked exchange positions.',0);
}
export function fortress(ctx){
 const F=start(22,ctx,{title:'Fortress Maze',material:'stone',edge:'violet',format:'rotating-goals',
  known:'Maze on top of high layered walls. Caverns and vertically stacked arenas. Multiple goals and a random exit.',
  open:'Rotation conditions, exit selection and hidden upper links.'});
 // Four walls, six galleries on each wall. The top route crosses the open shaft.
 const n=24,walk=[];
 for(let i=0;i<n;i++){
  const h=i*310;
  const [x,z]=[[-2740,-2390],[2650,-2390],[2650,2420],[-2740,2420]][i%4];
  const name='gallery-'+(i+1);
  walk.push(pt(name,x,h,z,1060,1112,i%2?'slate':'stone',109,'arena'));
  const outer=x<0?-1:1;
  F.box('buttress-'+i,x+outer*601,h+673,z,115,1124,831,'basalt');
  F.box('gallery-cap-'+i,x,h+874,z,1251,1265,137,'slate');
  F.box('arcade-'+i,x+outer*150,h+92,z+Math.sign(z)*474,371,59,91,'violet');
  if(i%4===2)F.volume('goal-'+i,'rotating-goal-site',x,h+38,z,155,105,133);
 }
 F.path('walled-ascent',[...walk,pt('maze-rim',-2790,7470,446,621,594),
  pt('maze-west',-1350,7510,419,645,579),pt('maze-south',-1430,7510,1851,518,618),
  pt('maze-court',710,7510,1790,628,580),pt('maze-east',660,7510,-1700,609,710),
  pt('maze-end',2158,7510,-1650,630,576,'violet')],{width:i=>i<24?333:270});
 F.path('cave',['gallery-5',pt('crypt',-705,1510,-706,904,945,'basalt'),pt('sill',1010,1730,160,645,755,'slate'),
  'gallery-7'],{role:'shortcut',width:203});
 const ribs=[[-2130,-1200,2280,147],[-340,88,155,2750],[1630,110,129,2380],[-370,2560,4210,152]];
 ribs.forEach(([x,z,w,d],i)=>F.box('maze-wall-'+i,x,7960,z,w,d,655,'stone'));
 F.option('goal-sequence',['Six reserved arena goals','A rotating pair on each of three tiers'],'The manuscript links goal rotation to missions but leaves the switch pattern open. Both arrangements use the same six apertures.',0);
 F.endpoint='unbound-goal';
}
export function horn(ctx,n=27){
 const H=start(n,ctx,{title:n===27?'Horn':'Balloon',material:n===27?'sand':'rose',edge:'cream',
  known:n===27?'Long inner and outer wall paths sweep over unnamed lower courses. Isolated entry and exit. Three laps.':'Horn remix.',
  open:'Identity of underlying races, direction and span of the arcs.',parent:n===27?null:27,
  source:n===27?'manuscript':'parent-template',format:n===27?'three-laps':'remix'});
 if(n===61){
  H.design='Balloon • neck and suspended hall';
  H.source='Horn remix • side curl and three rising levels proposed';
  H.path('inner',[pt('inner-0',4670,318,314,668,503,'rose'),pt('inner-1',4330,453,2310,684,669),
   pt('inner-2',3220,686,3190,559,587),pt('inner-3',1756,730,3610,448,409),
   pt('inner-4',805,801,4260,441,439),pt('inner-5',-142,1233,3723,500,500,'sand'),
   pt('inner-6',-1840,1492,3880,432,463,'rose'),pt('neck',-3810,2140,2970,351,512,'coral'),
   pt('top',-3000,3137,1440,553,486,'lilac'),pt('lip',-1160,2540,1160,636,839,'rose'),
   pt('inner-10',1260,1980,1480,489,492,'cream'),pt('throat',1360,1366,-480,448,391,'plum'),
   pt('mortar',-267,1026,-1340,638,616,'slate'),pt('inner-21',-2070,740,-897,772,619,'rose')],{width:248});
  H.path('outer',['inner-1',pt('fin',2720,813,1040,284,307,'amber'),
   pt('ornament',240,542,1305,355,348,'sun'),pt('tip',-1610,398,848,552,476,'sun'),
   'inner-21'],{role:'risk',width:118});
  H.path('close',['inner-21',pt('mouth',-3478,115,-3040,864,665,'stone'),
   pt('jet',1718,-463,-3610,802,731,'brick'),'inner-0'],{role:'lap-return',width:358});
  H.arch('brass','throat','z',565,812,110,'copper',141,223);
  H.prism('basket',[[-679,386],[251,148],[456,673],[-330,861]],-412,928,'oak');
  H.endpoint='suspended-mouth';return;
 }
 const primary=[],outside=[],a=1;
 for(let i=0;i<=21;i++){
  const r=(4560+i*290)*a,theta=turn(i,24)+.3,h=Math.round((1250+740*Math.sin(theta))*a);
  const w=i===0||i===21?802:500;
  primary.push(ringPt('inner-'+i,0,0,r,theta,h,w,w,i%3?'sand':'cream'));
  if(i>0&&i<21){
   outside.push(ringPt('outer-'+i,0,0,r+1260*a,theta,h+521,341,336,i%2?'clay':'copper'));
   const [x,z]=circle(0,0,r-376,theta);
   H.box('inner-wall-'+i,x,h+297,z,190,190,849,'stone');
  }
 }
 H.path('inner',primary,{width:368});H.path('outer',['inner-0',...outside,'inner-21'],{role:'risk',width:161});
 H.path('close',['inner-21',pt('neck',7360*a,-740,-1160*a,698,672,'stone'),'inner-0'],{role:'lap-return',width:368});
 H.option('shadow',['Sweep above a long crack with arched sidewalls','Sweep above a vacant slot clear of existing circuits'],'M509 leaves lower identities unassigned. The proposed placement retains a wide vertical gap.',0);
 H.endpoint='lap-line';
}
