// A walkable cliff address at the T. The registered house station and its
// network arrival remain in their original place. No housing writes.
import {pt} from './block.js';
export function cliffHomes(ctx){
 const b=ctx.blocks.get(1);
 const p=(name,x,h,z,w,d,tint,thickness=82)=>pt(name,x,h,z,w,d,tint,thickness,'home-approach');
 // Contact on the back of the real audience, not another free-standing stage.
 b.site('audience-corner',{x:1160,y:-296.018310546875,z:-7410},'s9-tee-02-001','audience',{placement:'repaired-r11'});
 b.path('skybox-walk',['audience-corner',p('porch',1160,400,-7870,584,414,'oak'),
  p('lookout',950,576,-8790,756,579,'olive'),p('foyer',2200,785,-9280,1000,800,'sky'),
  p('winner-hall',3450,785,-9280,1500,1300,'navy',139),
  p('winner-window',3450,785,-8200,1340,861,'spray')],{width:353,steps:{1:'jump',4:'shared',5:'shared'},
  role:'housing',note:'The Mad House #2, Jungle Skybox. Proposed location near the original spawn.'});
 b.path('jungle-homes',['lookout',p('common',-1070,476,-9240,1960,1540,'moss',156),
  p('seating',-2830,316,-9180,1020,1040,'oak'),p('cliff-balcony',-3620,316,-8040,898,580,'olive')],
  {role:'housing',width:393,tint:'oak',note:'The Jungle. Shared gallery below the blue winner house.'});
 b.path('gallery',['common',p('north-row',-1650,473,-10630,1520,896,'copper'),
  p('gallery-turn',-3250,474,-10630,1436,896,'sand'),'seating'],{role:'interior',width:285});
 b.path('return-to-stage',['porch','audience-corner'],{step:'jump',role:'return'});
 for(const [name,x,h,z,w,d,t,c] of [
  ['buttress',2350,378,-9250,3654,2110,3930,'slate'],['cliff-west',-1710,160,-9350,4100,2260,3860,'stone'],
  ['step-west',-2670,-215,-8570,2060,2440,2880,'moss'],['cliff-ledge',-3290,-420,-7960,1780,1690,2960,'olive'],
  ['rock-face',4320,195,-9160,970,1730,3490,'stone'],['high-wall',3990,1370,-9300,124,1060,583,'sky'],
  ['blue-roof',3450,1474,-9150,1760,1640,124,'navy'],['upper-lamp',3450,1598,-9130,1248,1160,156,'sky'],
  ['house-back',3430,1380,-9810,1370,118,596,'sky'],['strip',3420,1268,-9728,916,57,113,'spray'],
  ['banister',3430,842,-7840,1040,65,58,'sky'],['gallery-roof',-2250,1270,-10630,3110,1160,172,'oak'],
  ['gallery-deck',-940,1077,-9290,1650,614,82,'olive'],['room-end',-3910,955,-10630,78,830,515,'copper']
 ])b.box('home-'+name,x,h,z,w,d,t,c,'housing');
 b.prism('home-fan',[[-4310,-9750],[-3460,-9710],[-3500,-8910],[-4660,-8640]],191,3240,'slate','cliff');
 for(const sign of [-1,1]){
  b.box('home-pillar-'+(sign<0?'west':'east'),3450+sign*565,1365,-8670,87,122,580,'sky','housing');
  b.box('home-rail-'+(sign<0?'west':'east'),3450+sign*589,892,-8200,71,780,106,'steel','housing');
 }
 for(let i=0;i<5;i++){
  b.box('home-niche-'+i,-3510+i*594,744,-11000,391,114,269,i%2?'copper':'cream','housing');
  b.box('home-column-'+i,-3650+i*665,1098,-10766,55,105,623,'oak','housing');
 }
 b.arch('sky-entry','foyer','x',510,388,75,'sky',181,188);
}
