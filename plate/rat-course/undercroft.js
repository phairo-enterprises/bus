// A lower running line, not a reset point. Geometry proposed for Endure
// Madness. The upper game and its archive do not share this extension.
import {pt} from './block.js';
import {fitLandings} from './landings.js';
export function undercroft(ctx,geometry){
 const b=ctx.blocks.get(99),L=ctx.blocks.get(1);
 const p=(id,x,y,z,w=1024,d=w,tint='slate')=>pt(id,x,-y,z,w,d,tint,104,'deep-contact');
 {
  // The original wrap still catches an easterly fall. A miss between
  // the two new western lips can pass through the gap beside that wrap.
  // Extend the physical landing far enough to meet the existing chamber.
  b.box('well-west',-1570,-1230,-5360,110,2480,11364,'basalt','shaft');
  b.box('well-south',-814,-1090,-3990,1450,135,11210,'slate','shaft');
  L.ground('lower-exit',11400,-430,23200,'rat-001-valley-bend',630,400,'low-stair',{placement:'proposed'});
  // The diagonal truss crosses the northern exit. Leave it visible.
  // Skirt its far end, then run back on the bare floor to the ramp.
  const contact=(name,x,z,support)=>L.ground(name,x,-430,z,'rat-001-'+support,203,152,'recovery-floor');
  contact('truss-foot',4050,23200,'valley-bend');contact('truss-heel',4050,20100,'valley-bend');
  contact('vine-floor',6900,4920,'low-vine');
  L.path('river-return',['lower-exit','truss-foot','truss-heel','east-foot','vine-floor','sun-foot'],{
   role:'recovery',step:'shared',note:'The slant of the diagonal Workshop face leaves room to run around the western end.'});
 }
 b.borrow('jungle',1,'lower-exit','rejoin');
 const chain=[
  p('drain',10220,18200,1665,1720,2000,'moss'),
  p('under-bank',10300,17800,6480,1190,1460,'tide'),
  p('lake-wall',15260,16820,14500,1960,1520,'spray'),
  p('dark-beach',28750,15840,13500,1630,2370,'sand'),
  p('pearl-sill',34700,14830,3600,1170,1260,'cream'),
  p('waterfall',30080,14160,-7100,1590,1520,'tide'),
  p('first-split',20040,13720,-15540,1810,1960,'slate'),
  p('ice-cut',25750,12800,-28110,1760,1920,'ice'),
  p('under-city',47200,11260,-30600,2170,2030,'brick'),
  p('rail-yard',62900,9840,-23500,1860,1750,'copper'),
  p('whistle',70800,8760,-7030,1480,1520,'steel'),
  p('hanging-arch',60880,7550,6130,2030,1920,'slate'),
  p('upper-fold',62400,6760,18470,1340,1460,'stone'),
  p('under-hills',53900,5210,25800,2200,2630,'pine'),
  p('high-sill',42900,4460,22600,1270,1520,'moss'),
  p('sun-shaft',32500,3220,32300,1420,1770,'sun'),
  p('porch',18450,1870,30150,2150,1690,'olive'),
  p('stairs',13300,960,24880,1690,1270,'leaf'),p('apron',11400,430,24320,1080,1000,'leaf'),'jungle'];
 const widths=[0,840,821,1360,860,706,960,716,960,1240,765,984,748,903,1160,818,865,808,516,516];
 b.path('way-up',chain,{width:i=>widths[i],role:'recovery',
  steps:{1:{kind:'walk',tint:'tide'},3:{kind:'walk',tint:'sand'},4:{kind:'walk',tint:'cream'},
   7:{kind:'walk',tint:'ice'},8:{kind:'walk',tint:'ice'},9:{kind:'walk',tint:'brick'},
   10:{kind:'walk',tint:'copper'},13:{kind:'walk',tint:'pine'},14:{kind:'walk',tint:'moss'},
   15:{kind:'walk',tint:'olive'},16:{kind:'walk',tint:'moss'},17:{kind:'walk',tint:'leaf'},18:{kind:'walk',tint:'leaf'}},
  note:'A climb under the districts, then a return through the wall. No reset, teleport or change of race.'});
 b.path('substage',[p('plank-bottom',-458,12600,-5285,2300,2920,'olive'),
  p('low-eye',1450,13640,-8890,990,1120,'moss'),p('whorl',4220,14610,-10650,1300,1130,'oak'),
  p('dry-bed',9160,15990,-9700,1320,1210,'slate'),p('throat',10620,17240,-5540,1410,930,'spray'),'drain'],
  {role:'recovery',tint:'tide',width:i=>[0,612,420,718,410,665][i],
   note:'The gap west of the old wrap descends to this landing. Cross under the stone basin to the underground river.'});
 b.path('washed-out',['lake-wall',p('sandbar',18050,16690,18600,980,1120,'sand'),
  p('sea-cave',25900,16100,19220,1130,980,'tide'),'dark-beach'],{role:'alternative',width:453,tint:'tide'});
 b.path('rail-spur',['under-city',p('switchyard',56200,10520,-32140,1410,1200,'steel'),
  p('platform',61900,10110,-30420,1210,1300,'brick'),'rail-yard'],
  {role:'alternative',width:350,tint:'copper'});
 // The vault, yard and ridge all reveal the rise from the preceding valley.
 for(const [name,x,z,y,w,d,t,color] of [
 ['cave-roof',24000,14800,14000,12100,7200,720,'basalt'],
 ['salt-face',23000,11120,13500,7930,780,5700,'stone'],
 ['salt-far',23200,20800,13500,10890,1120,5400,'slate'],
 ['old-chute',40100,-28500,8270,3520,1920,7330,'spray'],
 ['lower-concourse',52500,-28900,7580,15000,10400,860,'brick'],
 ['green-top',38000,26400,1000,10220,4100,601,'moss'],
 ['look-through',23000,27350,922,7730,525,3080,'oak']])
  b.box(name,x,-y,z,w,d,t,color,'district');
 for(let i=0;i<5;i++){
  b.box('yard-pier-'+i,48200+i*2700,-8100,-25550+i*805,370,680,4210,'steel','rail-column');
  b.box('high-rim-'+i,19760+i*2200,-11400,10050,420,310,6170,'sky','pillar');
 }
 // The cabinet and the expanded course must agree before the depth
 // footprints are made. Leave the drain, the crossing and the catch alone.
 fitLandings(b,geometry,[
  ['s9-wrap-04-012','way-up'],['s9-wrap-03-001','washed-out'],['s9-plank-01-001','rail-spur']
 ],new Set(['rat-099-drain','rat-099-apron','rat-099-stairs','rat-099-stage-toe']));
 const chamber=[
  {minX:-1610,maxX:700,minZ:-6745,maxZ:-3790,bottom:13240},
  {minX:9480,maxX:11100,minZ:1050,maxZ:2440,bottom:18400},
  {minX:9330,maxX:11250,minZ:2360,maxZ:6900,bottom:18400},
 ];
 // Restrict fluid depth to the well and the actual strips. Do not fill
 // the exterior Void or make unrelated World surfaces part of the shaft.
 for(const a of b.plates)if(['landing','link'].includes(b.roles[a.id])){
  const {minX,maxX,minZ,maxZ,corners}=a;
  chamber.push({minX:minX-80,maxX:maxX+80,minZ:minZ-80,maxZ:maxZ+80,
   ...(corners?{corners}:{}),bottom:Math.max(a.floor,a.floor+(a.gradeX||a.gradeZ||0))+640});
 }
 return chamber;
}
