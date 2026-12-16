// One castle. Three borrowers can approach the same joints at the same time.
import {start,pt,ringPt} from './block.js';

export function castle(ctx){
 const K=start(8,ctx,{title:'Castle Heist • flag court',material:'stone',edge:'sun',format:'team-return-the-flag',
   known:'Flag posts, peak, timed wall openings and the shared exterior of High Wall.',
   open:'Breakable spans, reset schedule bindings, team entries and post count.'});
 K.path('ascent',[pt('court',0,0,2160,960,720,'sand',330,'flag-yard'),
  pt('east-stair',1810,255,1720,438,538,'clay',512),
  pt('east-post',2220,493,-280,544,610,'cream',815,'flag-post'),
  pt('keep-turn',1640,810,-2080,454,462,'stone',1100),
  pt('north-post',-225,1090,-1910,380,410,'cream',1360,'flag-post'),
  pt('back-stair',-1400,1350,-1220,570,457,'clay',1495),
  pt('high-porch',-1200,1670,130,444,420,'sand',1850),
  pt('peak',100,2080,90,630,670,'sun',292,'flag-peak')],{width:i=>i<4?290:211});
 K.endpoint='flag-peak';
 K.path('west-approach',['court',pt('west-post',-1990,468,1900,610,506,'cream',730,'flag-post'),
   pt('watch',-2570,970,625,550,602,'brick',1200),pt('inner-step',-1910,1320,310,264,276,'copper'),'high-porch'],{role:'skill',width:177,steps:{3:'jump',4:'jump'}});
 K.path('castle-passage',[pt('basement',-3820,-640,830,554,780,'slate'),pt('well',-2690,-400,1200,400,376,'stone'),
  pt('cistern',-1260,-195,1310,480,440,'slate'),'court'],{role:'tunnel',width:212});
 K.path('south-door',['court',pt('sally',0,0,3700,720,621,'sand',128,'clearing-door')],{role:'connection',width:380});
 K.arch('court-portal','sally','z',516,464,96,'slate',-92,241);
 K.arch('records-door','basement','x',456,317,69,'slate',-115,108);
 K.arch('flag-crown','peak','x',368,475,54,'amber',192,74);
 for(const [i,[x,z,w,d,h]] of [[-710,-606,294,375,1990],[714,-530,247,300,1850],
    [811,376,304,370,1416],[-640,758,324,382,1272],[2860,1135,476,908,890],[-2790,-1160,560,1090,921]].entries()){
  K.box('tower-'+i,x,h,z,w,d,h+78,i%2?'slate':'brick');
  K.box('cap-'+i,x,h+110,z,w+60,d+60,110,'sand');
 }
 K.link('same-castle',88,'east-post','east');K.link('passage',11,'basement','castle-door');K.link('touches',16,'sally','gate');
 K.option('breakaway',['Gatehouse sides around the two posts','A pair of court partitions below the peak'],'M407 gives progressive wall loss. Both choices preserve the perimeter and the flag axis.',0);
 const W=start(88,ctx,{title:'High Wall • perimeter and chord',material:'slate',edge:'sun',parent:8,
   known:'Race around the perimeter of the same castle. Interior shortcut and crossing with End of Worlds.',
   open:'Exact corner, route direction and structural consequences of Castle Heist wall breaks.'});
 W.path('ramparts',[pt('west',-4100,960,0,624,750,'cream',274),pt('nw',-4100,960,-3700,725,725,'stone',1740),
  pt('north',0,960,-3700,740,625,'cream',1740),pt('ne',4100,960,-3700,725,725,'stone',1740),
  pt('east',4100,960,0,624,750,'cream',1740),pt('se',4100,960,3700,725,725,'stone',1740),
  pt('south',0,960,3700,740,625,'cream',296),pt('sw',-4100,960,3700,725,725,'stone',1740),'west'],
  {width:443,steps:Object.fromEntries(Array.from({length:8},(_,i)=>[i+1,{kind:'walk',thickness:i===7?351:1350}]))});
 W.endpoint='lap-line';
 W.borrow('watch',8,'watch');W.borrow('post',8,'east-post');
 W.path('courtyard-cut',['west','watch',pt('inner-mouth',-1670,641,1075,342,294,'copper'),
  pt('court-cross',170,440,1210,432,256,'sand'),pt('post-step',1135,415,724,255,310,'brick'),'post','east'],
  {role:'skill',width:151});
 for(let j=0;j<4;j++){
  const dir=j<2?-1:1,zAxis=j%2===0;
  for(let i=0;i<10;i++){
   const along=(i-4.5)*(zAxis?700:650);
   if((j===0&&along<0&&along>-680)||(j===1&&Math.abs(along)<670))continue;
   W.box('crenel-'+j+'-'+i,zAxis?along:dir*4290,1130,zAxis?dir*3890:along,zAxis?269:70,zAxis?70:269,170,'stone');
  }
 }
 W.link('same-castle',8,'watch','watch');W.link('shared-run',87,'west','west');
 W.option('circuit-corner',['Northwest outer wall to north road','North wall to northeast outer wall'],'The circuit must share a perimeter lane. The west option keeps the southern doorway and tower approach independent.',0);
}
export function clearing(ctx,n=16){
 const remix=n!==16,k=remix?1.65:1;
 const C=start(n,ctx,{title:remix?'Long clearance and canyon':'Jagged canyon and bridge',material:remix?'basalt':'moss',edge:'sand',
  known:remix?'Longer Ruined Clearing remix. The source sentence breaks off.':'Pitted canyon, lower track, clearing, bridge and jungle lap touching the castle. Three laps.',
  open:remix?'Extension bearing, bridge count and connection to the citadel.':'Bridge width, pit intervals and contact position on the shared castle.',
  format:remix?'remix':'three-laps',parent:remix?16:null,source:remix?'parent-template':'manuscript'});
 if(!remix)C.borrow('gate',8,'sally','castle-joint');else C.pad('gate',0,0,-3100,638,524,'slate');
 const g=(name,x,h,z,w=380,d=w,t='moss')=>pt(name,x*k,h,z,w,d,t);
 C.path('circuit',['gate',g('apron',0,0,-2360,520,400,'sand'),g('cut',-1430,70,-2370),g('gap-west',-2720,134,-2730,560,430,'sand'),
   g('gap-east',-3390,106,-2530,445,440,'clay'),g('bend',-4860,120,-1790),
   g('rocks',-5050,185,440),g('clearing',-4020,210,1970,1090,1044,'olive'),
   g('bridge-head',-2010,340,2180),g('bridge-end',1910,360,2180),g('grove',3110,250,1390,790),
   g('forest',3270,280,-640),g('shortcut-rim',2260,150,-2310),'apron','gate'],
   {width:i=>i===9?209:264,steps:{4:'jump',14:{kind:'shared',via:C.id+'-circuit-link-1'}}});
 C.endpoint='lap-line';
 C.path('pit-track',['gap-west',g('pit',-3080,-544,-2610,1170,730,'slate'),g('low-canyon',-4290,-425,-1480,458),
   g('escape',-3810,-116,250,444),'clearing'],{role:'recovery',width:223,steps:{1:'drop'}});
 C.path('far-side',['clearing',g('side-cache',-2640,334,3340),g('ledge',-1190,367,3230),'bridge-head'],{role:'detour',width:179});
 for(let i=0;i<6;i++){
  const x=-(1580+580*i)*k,z=-3430-90*(i%3)+(i>=4&&!remix?154:0);
  C.prism('crag-'+i,[[x-343,z-512],[x+198,z-461],[x+351,z+225],[x-298,z+110]],510+187*(i%3),1350,'clay');
 }
 for(let i=0;i<4;i++){
  const x=(i%2?3900:2500)*k,z=1340-648*i;
  C.box('trunk-'+i,x,870,z,188,214,950,'oak');
  C.box('canopy-'+i,x,1250,z,882,702,516,i%2?'moss':'leaf');
 }
 if(!remix)C.link('touches',8,'gate','sally');
 C.option('canyon-bearing',remix?['Stretch the long canyon','Double the wooded return']:['Pit in the west turn','Pit on the first straight'],'A real recovery floor must sit below the failed jump and return to the clearing.',0);
}
