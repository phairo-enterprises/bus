import {start,pt} from './block.js';

export function citadel(ctx){
 const T=start(9,ctx,{title:'Citadel and double gap',material:'sand',edge:'copper',
  known:'Long hall, deep shaft with side rails, second airborne tunnel and a third line inside the gap. Offices and stadiums flank the race.',
  open:'Exact occupant-controlled passages, event entry locks, stadium count and training access.'});
 T.path('dive',[pt('entry',-3200,1210,-4300,1040,920,'cream'),pt('hall-end',-3200,1210,-1130,1020,508),
   pt('shaft',-3200,0,120,1210,1280,'slate',190,'dive-target'),
   pt('arena-one',-2270,55,1880,960,946,'sand'),pt('tunnel-lip',-568,141,2250,522,502,'copper'),
   pt('far-rim',413,137,2250,540,518,'copper'),pt('arena-two',2260,261,1830,1350,1090,'cream'),
   pt('terrace',3250,610,230,484,580),pt('outer-door',2820,684,-2070,730,670,'sand')],
   {width:i=>i===1?900:397,steps:{2:'drop',5:'jump'}});
 T.endpoint='far-terrace';
 T.void('upper-hole',-3200,1210,-60,900,1450,'Open center between the side rails.');
 T.void('air-tunnel',-75,140,2250,438,440,'Open at the main lip. A separate path crosses underneath.');
 for(const sign of [-1,1]){
  const side=sign<0?'west':'east';
  T.box(side+'-hall-wall',-3200+sign*536,1810,-3098,110,3030,604,'clay');
  T.path(side+'-rail',['hall-end',pt(side+'-shelf',-3200+sign*973,1210,-1060,268,368,'sun'),
    pt(side+'-bend',-3200+sign*986,592,199,188,245,'copper'),
    pt(side+'-rail-end',-3200+sign*813,143,1130,201,256,'sun'),'arena-one'],{role:'collection',width:88});
  T.box(side+'-shaft-wall',-3200+sign*1336,1220,8,130,2280,1960,'slate');
  T.box(side+'-arena-steps',-2270+sign*470,214,2560,382,355,284,'clay');
  T.arch(side+'-lip-arch',sign<0?'tunnel-lip':'far-rim','x',673,582,131,'clay',0,472);
  for(let i=0;i<4;i++){
   T.box(side+'-stands-'+i,(sign===-1?877:2080)+i*345,435+i*84,1830+sign*(903+i*37),348,285,470+i*84,i%2?'stone':'cream');
  }
 }
 T.box('hall-vault',-3200,1940,-2680,1274,4160,175,'brick');
 T.path('tunnel-under',['tunnel-lip',pt('secret-throat',-75,-540,2250,408,404,'slate',40,'secret-route'),
  pt('side-vault',55,-410,3180,410,440,'slate'),pt('stairs',1134,-38,3410,440,380,'clay'),'arena-two'],
  {role:'secret',steps:{1:'drop'},width:199});
 T.path('office-doors',['terrace',pt('meeting-room',1580,644,-536,1030,994,'clay'),pt('office',-168,705,-450,1050,854,'slate'),
  pt('training',-330,908,-2454,1180,1180,'stone'),'outer-door'],{role:'conditional',width:207,note:'A visitor crosses between two rooms. Live occupant scheduling remains external.'});
 T.path('petitioner',['arena-one',pt('tribunal',-1220,355,1382,505,391,'cream'),
  pt('antechamber',-1128,560,390,431,394,'sand'),'office'],{role:'conditional',width:201});
 T.arch('tribunal-gate','tribunal','z',402,464,49,'copper',-133);
 T.arch('training-arch','training','z',360,340,65,'sun',490);
 T.arch('council','meeting-room','x',410,352,76,'stone',-390);
 T.box('records-soffit',-145,1220,-487,1200,940,123,'brick');
 T.link('second-basement',11,'shaft','records');
 T.option('busy-door',['Office to training wing','Committee room to the east stadium'],'M410 ties doors to other occupants. Both routes can intercept the race without blocking the dive.',0);

 const R=start(11,ctx,{title:'Old Hall of Legends • second basement',material:'slate',edge:'sun',
  known:'Second basement below the temple. Records for 100 courses and starting places, house tunnel, castle passage and a pyramid passage.',
  open:'Which pyramid, house arrival slots, record display mapping and upper stair location.',format:'records-hall'});
 R.borrow('temple',9,'shaft');R.borrow('castle-door',8,'basement');
 R.path('descent',['temple',pt('basement-one',-2530,-485,-1400,570,490,'stone'),
   pt('records',-720,-1110,-1490,1210,1042,'navy',95,'records'),
   pt('junction',419,-1110,-820,689,825,'slate'),
   pt('castle-ramp',2220,-710,-485,628,568,'sand'),pt('under-wall',4160,-70,820,582,644,'stone'),
   'castle-door'],{width:276});
 R.endpoint='castle-passage';
 R.path('pyramid-tunnel',['junction',pt('below',340,-1180,0,431,444,'slate'),
  pt('pyramid-mouth',-1105,-1230,498,562,434,'sand',84,'unassigned-exit')],{role:'exit',width:208});
 R.path('house-tunnel',['records',pt('house-threshold',-711,-1110,-3316,595,492,'violet',62,'warp-arrival')],{role:'entrance',width:290});
 // Ten galleries with ten stable bays. Rows refer to placements, not live records.
 for(let i=0;i<10;i++){
  const x=-1208+i*109;
  R.box('index-'+(i+1),x,-792,-1054,88,66,318,i%2?'sun':'amber');
  for(let j=0;j<10;j++)R.box('bay-'+(i*10+j+1),x,-803-j*30,-1095,70,24,16,'cream','records');
 }
 R.arch('pyramid','pyramid-mouth','x',338,269,50,'sand',-128,138);
 R.arch('warp','house-threshold','z',339,362,60,'violet',-154,93);
 R.box('ramp-roof',1128,-387,-709,935,813,90,'basalt');
 R.link('below',9,'temple','shaft');R.link('passage',8,'castle-door','basement');R.link('pyramid',null,'pyramid-mouth',null);
 R.option('pyramid-bearing',['West turn beneath the central gap','South turn under the stadium'],'The records hall must reach a pyramid passage. Neither the manuscript nor the gazetteer names a pyramid.',0);
}
