import {start,pt,ringPt} from './block.js';

export function madHouse(ctx){
 const H=start(100,ctx,{title:'The Mad House #1',material:'plum',edge:'sun',format:'all-against-one',
  known:'Front door on finish axis. Rear glass, yard and battlement overlook jungle. Two side rooms, lower balconies, horizontal windows, double pool and cascade. Source capacity 300.',
  open:'Spiral course geometry, team staging, water behavior and adjoining levels. Guest capacity lacks a crowd trial.',
  source:'manuscript-house / course candidate'});
 // The spiral is a replaceable test approach. The manuscript specifies the mansion instead of the race line.
 const path=[];
 for(let i=0;i<=14;i++){
  const t=Math.PI*1.5+(i-14)*Math.PI/4,r=1370+21*i;
  path.push(ringPt('approach-'+(i+1),-4520,1664,r,t,-1204+i*86,330,316,i%4?'plum':'violet'));
 }
 path.push(pt('finish',-1660,0,0,660,980,'sun',65,'finish-axis'));
 H.path('spiral',path,{width:i=>i===15?306:232,role:'primary',note:'Provisional spiral reaches the documented finish axis. No victory condition inferred.'});
 H.endpoint='finish-axis';
 H.pad('entrance',-910,0,0,840,740,'cream',84,'front-door');
 H.pad('hall',70,0,0,1120,1010,'sand',105,'hall');
 H.pad('rear-glass',847,0,0,434,764,'cream',83,'rear-door');
 H.pad('garden',1664,0,0,1200,1792,'olive',120,'yard');
 H.pad('parapet',2440,0,0,352,1830,'stone',150,'overlook');
 H.path('through-view',['finish','entrance','hall','rear-glass','garden','parapet'],{step:'shared',role:'overlook'});
 H.arch('front','entrance','x',500,474,80,'oak',-120,158);
 H.arch('garden-glass','rear-glass','x',608,497,45,'glass',0,49);
 H.box('glass-transom',842,504,0,39,609,70,'glass');
 H.box('ceiling',-125,710,0,2310,1060,140,'plum');
 for(const sign of [-1,1]){
  const wing=sign<0?'north':'south';
  H.pad(wing+'-room',70,0,sign*1027,1070,1044,'cream',105,'gathering-room');
  H.arch(wing+'-door',wing+'-room','z',282,264,49,'copper',-sign*509,98);
  H.box(wing+'-soffit',70,476,sign*1009,1100,1080,62,'plum');
  for(const side of [-1,1]){
   const corner=wing+(side<0?'-west':'-east');
   H.box(corner+'-partition',70+side*361,419,sign*540,331,80,419,'sand');
   H.box(corner+'-side',70+side*506,436,sign*1032,68,951,436,'clay');
   H.box(corner+'-pillar',70+side*449,440,sign*1500,108,82,440,'sun');
  }
  H.box(wing+'-window-sill',70,66,sign*1516,860,68,66,'stone');
  H.path(wing+'-wing',['hall',wing+'-room'],{role:'interior',step:'shared'});
  for(let i=0;i<6;i++)H.box(wing+'-merlon-'+i,2590,158,sign*(126+i*143),58,84,158,'stone');
 }
 H.box('battlement',2594,78,0,58,1846,78,'slate');
 // The central embrasure stays open. No scenery plate fills the valley beyond.
 H.box('pool-rim-far',1694,58,865,940,57,58,'stone');
 H.pad('pool-one',1570,22,621,567,408,'tide',28,'upper-pool');
 H.box('spill',1850,22,625,72,320,334,'spray');
 H.pad('pool-two',2000,-312,954,521,620,'tide',59,'lower-pool');
 H.box('cascade',2260,-309,960,21,405,685,'spray');
 for(let k=1;k<=3;k++){
  const y=-485*k,n='floor-'+k;
  H.pad(n,650,y,0,1750,1692,'sand',105,'lower-hall');
  H.pad(n+'-balcony',2030,y,0,1010,1088,'clay',87,'balcony');
  for(const sign of [-1,1]){
   H.box(n+'-jamb-'+sign,1455,y+379,sign*681,82,285,379,'copper');
   H.box(n+'-balustrade-'+sign,sign===-1?1830:2030,y+75,sign*530,sign===-1?545:930,40,75,'sun');
   H.box(n+'-wall-'+sign,145,y+374,sign*815,737,84,374,'plum');
  }
  H.box(n+'-lintel',1470,y+387,0,76,1150,85,'sun');
  H.box(n+'-glass-sill',1498,y+36,-345,72,367,36,'glass');
  H.path(n+'-view',[n,n+'-balcony'],{step:'shared',role:'interior'});
 }
 // Alternating exterior flights stay north of the occupied floor footprints.
 H.at('garden-edge','parapet',-50,-761,'gallery-exit');
 H.path('balcony-descent',['parapet','garden-edge',pt('stair-top',2320,0,-1370,196,212,'stone'),
    pt('landing-one',1130,-485,-1370,196,212,'stone'),pt('landing-one-turn',1130,-485,-1780,196,212,'stone'),
    pt('landing-two',2320,-970,-1780,196,212,'stone'),pt('landing-two-turn',2320,-970,-2190,196,212,'stone'),
    pt('landing-three',1130,-1455,-2190,196,212,'stone')],{role:'interior',width:147,steps:{1:'shared'}});
 for(const [i,a]of ['landing-one','landing-two','landing-three'].entries()){
  const n='floor-'+(i+1)+(i===1?'-balcony':'');
  H.at(a+'-door',n,i===1?290:480,i===1?-455:-760,'hall-opening');
  H.path(a+'-access',[a,a+'-door',n],{role:'interior',width:150,steps:{2:'shared'}});
 }
 H.link('looks-over',1,'parapet',null,'authored','No assigned identity for House #2 or neighboring levels.');
 H.option('west-cliff',['Front faces west, yard east across the straight','Front faces northwest with an oblique view to the tree'],'M843 and RR-08 require a line through the glass and open sky past the parapet.',0);
 H.option('spiral',['An open climb curling to the front landing','A descending coil feeding the same landing'],'M841–847 specify a finish bearing and asymmetric game. The approach geometry remains unresolved.',0);
 H.void('garden-view',3020,-50,0,720,628,'Open cliff over the jungle, no invented recovery floor');
}
