// Chaos Spiral is named in the manuscript, but only House 100 has a
// specified plan. These coils and the scoring contacts are proposals.
import {mark,connectWalk,primary,streets} from './boulevards.js';
export const coils=Object.freeze(['blind','high-court',['starboard','port'],'house-roof','violet','finish']);
const ascent=[
 ['rise',-6.4,-480,5.4,720,'plum'],['ledge',-10.1,710,7.3,1140,'lilac'],
 ['turn',-15.4,1830,3.5,690,'plum'],['blind',-17.6,2870,-4.9,1060,'sun'],
 ['overlook',-13,4510,-11.6,1230,'oak'],['ivy',-2.2,6300,-14.2,1490,'moss'],
 ['wicket',10,7610,-9,940,'copper'],['crosswind',17,8880,-2.5,715,'brick'],
 ['river',21,9730,7.6,1320,'tide'],['blue-rail',17.8,10140,20.3,843,'spray'],
 ['claw',7,12520,26.5,745,'navy'],['high-court',-8,12600,28.3,1870,'sun']
];
const outer=[
 ['ledger',-21,11270,25.9,945,'jade'],['cape',-30.8,12130,18,850,'stone'],
 ['starboard',-39,14090,3.4,1520,'sun'],['mantle',-35.5,15110,-16.8,990,'plum'],
 ['horn',-22.5,16320,-28.5,967,'copper'],['dart',-4,17130,-34.2,646,'sand'],
 ['call',14.2,18320,-31,710,'sky'],['ring',30.8,19190,-18,1680,'violet'],
 ['funnel',38.9,17850,1,870,'sky'],['shoulder',34,16770,16.7,634,'violet'],
 ['twin',28,14840,25.8,810,'lilac'],['drop-turn',17.3,12840,21.2,1120,'plum']
];
const interior=[
 ['lit-wing',8.2,11090,13.8,1360,'amber'],['column',1.2,9860,8,880,'plum'],
 ['house-roof',.1,8610,.1,1330,'sun'],['dive',-2.2,7100,-6,818,'clay'],
 ['violet',-11.2,5310,-6.8,1050,'sun'],['west',-15.2,4580,.9,846,'violet'],
 ['curl',-12.7,2160,9.7,770,'lilac'],['last',-7.6,1020,8,746,'plum'],
 ['final-drop',-5.6,310,4.5,647,'plum']
];
// On a separate bearing above the court, cross inside the outer curl and
// rejoin at the west side of the mansion's roof. Either contact is valid.
const inside=[
 ['upper-strand',-18,13460,19.3,615,'oak'],['port',-24.8,15450,6,718,'sun'],
 ['dome',-20.1,17380,-14,516,'glass'],['cube',-7.8,19000,-19.7,605,'ice'],
 ['bend',9.7,20000,-18.4,533,'ice'],['oar',17.6,17500,-7,819,'spray'],
 ['cinder',15.5,15200,8.2,463,'copper'],['arrow',12.2,13420,11.3,610,'copper']
];
export function chaosSpiral(ctx){
 const b=ctx.blocks.get(100),{crown,wall,terrace}=streets(b);
 const records=[...ascent,...outer,...interior];
 const all=['approach-1','approach-2','approach-3',...records.map(a=>mark(...a)),
  'approach-12','approach-13','approach-14','approach-15','finish'];
 const route=primary(b,'chaos',all,{note:'Both high arcs lead over the mansion. The little spiral is still a gallery approach.',
  width:i=>[6,10,12,18,22,28,31,35].includes(i)?302:i>33?370:i<16?560:450,
  tint:i=>records[i-3]?.[5]??'violet'});
 b.open='Proposed route, control points, alternative wing and side attribution. Capacity and water behavior still need design review.';
 connectWalk(b,'inside',['high-court',...inside.map(a=>mark(...a)),'lit-wing'],{width:238,role:'shortcut',tint:'ice'});
 // A shorter branch requiring two aimed transfers. The loop below the
 // center gives a fallen racer access to the roof again.
 connectWalk(b,'glass-steps',['river',mark('drop',20.48,9940,8.15,233,'glass'),mark('glide',20.12,10200,8.24,221,'glass'),
  mark('thread',18.6,10780,9.5,823,'lilac'),mark('cutback',13,10300,18.3,901,'sky'),
  mark('steeple',2.3,12060,23,550,'oak'),'high-court'],{width:277,open:[1,2],role:'shortcut',tint:'glass'});
 connectWalk(b,'roof-climb',['dive',mark('flag',3.3,6770,-4.8,590,'brick'),
  mark('transom',4.6,7230,3,713,'copper'),mark('crest',-1.7,8870,4.4,1140,'plum'),'house-roof'],
  {width:401,role:'recovery',tint:'cream'});
 crown('blind','z',1730,'plum',715);
 terrace('overlook','x',-1,4,'oak',[620,1260,2730,4310],2480);
 wall('ivy','x',-1,8400,1290,'pine',2430,580);
 crown('wicket','x',1840,'amber',1210);
 wall('blue-rail','z',1,8860,590,'ice',1330,163);
 crown('high-court','x',2450,'jade',960);
 crown('starboard','z',2040,'amber',1290);
 crown('port','z',1300,'spray',790);
 terrace('mantle','z',-1,5,'plum',[950,1490,2540,3710,5420],4760);
 terrace('ring','z',1,4,'sky',[1260,2390,4280,1780],4110);
 crown('dome','z',1420,'glass',634);
 wall('cube','x',1,4380,4400,'ice',2130,2110);
 crown('house-roof','z',2460,'copper',1070);
 crown('violet','x',1780,'plum',785);
 b.option('coils',['Left through the bright high ice','Right around the purple mantle'],
  'Both wings rejoin above the same house. Geometry and receipt timings are open.',0);
 return route;
}
