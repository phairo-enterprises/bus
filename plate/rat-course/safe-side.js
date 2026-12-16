// Safe Side Jungle. Keep the registered Gravy frame (Y down), bank and T.
// Route joins are adaptations. The lower walk stays coin-free.
// Position a contact using the *same* axis as plate-movement and the renderer.
import {pt} from './block.js';
import {jungleRace} from '../shared-jungle.js';
const gateBook=jungleRace.checkpoints.map((p,i)=>({...p,
 pool:jungleRace.coins.slice(i*9,i*9+9).reduce((v,q)=>v+q.value,0)}));

const green=0x7be854, mint=0x9be784, leaf=0x73de56, shadow=0x487055, deep=0x235d57;
const chalk=0xe6d9b9, ridge=0xc9b78e, bark=0x957955, dark=0x464a57, gold=0xffce55;
const level='rat-001';
const E=(id,x,y,z,w=355,d=w,c=green,t=36,role='raised')=>pt(id,x,-y,z,w,d,c,t,role);
const floor=(L,id,x,z,p,w=200,d=w)=>L.ground(id,x,-430,z,p,w,d,'recovery-floor',{placement:'proposed'});
const rect=(L,id,x0,x1,z0,z1,y=430,c=shadow,thickness=126,kind='recovery-ground')=>
 L.box(id,(x0+x1)/2,-y,(z0+z1)/2,x1-x0,z1-z0,thickness,c,kind);
const anchor=(L,id,x,y,z,p,w=140,d=w)=>L.ground(id,x,-y,z,p,w,d,'raised',{placement:'proposed'});
// A three-sided gold face and its cold reverse. A split under the bar
// remains clear of collision. The actual test plane lies between the faces.
function windowFrame(L,id,site){
 const {x,y,z}=L.axis(site);
 for(const [side,offset,c] of [['front',-24,gold],['back',24,0x65d9e6]]){
  for(const s of [-1,1]){
   const name=id+'-'+side+(s<0?'-left':'-right');
   L.box(name,x+s*142,-y+230,z+offset,108,48,230,c,'gold-window');
   L.box(name+'-base',x+s*139,-y+46,z+offset,114,48,46,side==='front'?0xe98a64:0x37a68e,'gold-window');
  }
  L.box(id+'-'+side+'-top',x,-y+251,z+offset,392,48,85,c,'gold-window');
 }
}
// Uncoined landings. The only major early opening is below the actual
// starting cut. An outer slip by the fan stays in this level.
function basin(L){
 const q=(...a)=>rect(L,...a);
 q('low-sun',600,12700,-900,877,430,0x96c980);
 q('low-fern',-736,12700,877,1260,430,0x96c980);
 q('low-west',-736,9820,1260,2070,430,0x89cb69);
 q('low-east',10620,12700,1260,2070,430,0x89cb69);
 q('low-vine',-736,12700,2070,5340,430,0x89cb69);
 q('valley-grass',-736,12700,5340,11200,430,0x92cb73);
 q('valley-moss',-736,12700,11200,18013,430,0x75b966);
 q('valley-bend',-2961,12700,18013,23680,430,0x87c173);
 q('truss-floor',-2961,4748,23680,29400,430,0x96c980);
 // Close the earlier proposal for a second shaft. Keep the amber sill
 // as a route across the hollow and the green outcrop as another way up.
 // Extend the adjoining sides below the floor. An oblique exit must
 // meet the stone rather than slipping underneath its shallow cap.
 q('paddling',9820,10620,1260,2070,728,shadow,72);
 q('pool-north',9730,10710,1170,1260,555,ridge,259,'retaining-wall');
 q('pool-south',9730,10710,2070,2160,555,ridge,259,'retaining-wall');
 q('pool-west',9730,9820,1260,2070,555,bark,259,'retaining-wall');
 q('pool-east',10620,10710,1260,2070,555,bark,259,'retaining-wall');
 L.ground('pool',10220,-728,1590,level+'-paddling',130,128,'recovery-floor');
 q('drain-sill',9820,9950,1260,2070,584,bark,32,'catch');
 q('drain-outcrop',10170,10620,1840,2070,656,mint,38,'catch');
 // Peripheral rails keep ordinary errors inside this level. No hidden walls.
 const wall=(id,x0,x1,z0,z1,c)=>rect(L,id,x0,x1,z0,z1,16,c,520,'cliff');
 wall('east-shelf',12610,12700,-900,23680,deep);
 wall('north-shelf',600,12610,-900,-800,bark);
 wall('outer-shelf',-2961,10800,23580,23680,shadow);
 wall('outer-column',12000,12610,23580,23680,shadow);
 // Deliberate opening on the cliff side. Continuous rise out of the valley.
 floor(L,'drain-foot',9480,1590,level+'-low-west',170);
 L.ground('sill',9888,-584,1590,level+'-drain-sill',80,165,'catch');
 L.ground('drain-bend',10400,-656,1950,level+'-drain-outcrop',235,180,'catch');
 floor(L,'east-foot',8450,8300,level+'-valley-grass',230);
 floor(L,'sun-foot',4940,3140,level+'-low-vine',188);
 floor(L,'west-foot',-5290,8030,'s9-basin-02-001',200);
 floor(L,'lower-fern',-10664,22112,'s9-basin-01-001',260);
 floor(L,'low-pale',-12740,24740,'s9-basin-01-001',252);
 floor(L,'low-cut',-9150,27100,'s9-basin-01-001',232);
 floor(L,'low-finish',-14500,32500,'s9-basin-01-001',280);
}
// Place the strips on the actual old boards. The seam IDs are explicit so
// tests can distinguish a runner below the lip from one on top of it.
function stageCatch(L){
 // The original open well already reaches the three old S9 wraps. Keep
 // both of the surveyed falls at the north end. Protect the exposed west
 // edge and put a wood catch under the low cut next to the last plank.
 const shelf=(id,x0,x1,z0,z1,y,c)=>rect(L,id,x0,x1,z0,z1,y,c,55,'stage-catch');
 shelf('stage-west',-4670,-620,-6410,-3352,430,shadow);
 shelf('stage-corner',-4670,-1520,-7790,-6410,430,deep);
 shelf('stage-rail',-4670,-4560,-7790,-3352,110,bark);
 // One second of ordinary forward input from 51 used to fall straight
 // below the repaired lane. This short shelf ends before the secret arc.
 shelf('stage-stop',-427,-70,-6410,-6155,-61,ridge);
 shelf('stage-toe',-620,-503,-6010,-4760,552,ridge);
 shelf('stage-jaw',-414,-190,-6010,-4760,595,bark);
 shelf('stage-heel',-620,-190,-4760,-4680,630,mint);
 shelf('stage-notch',-620,-190,-6010,-5810,620,leaf);
 L.void('stage-well',-458,-430,-5285,89,1050,'Narrow miss between the catches under the original back rows. Descends into the lower race.');
 L.ground('jaw',-372,-595,-5468,level+'-stage-jaw',60,116,'catch');
 L.ground('toe',-558,-552,-5468,level+'-stage-toe',70,107,'catch');
 floor(L,'west-recovery',-798,-5468,level+'-stage-west');
 floor(L,'back-vine',-752,-5010,level+'-stage-west');
 L.site('under-blade',{x:-810,y:397.047119140625,z:-4140},'s9-basin-05-010','catch',{placement:'repaired-r11'});
 floor(L,'under-hook',-695,-2520,'s9-basin-03-001');
 L.path('behind-stage',['jaw','toe','west-recovery','back-vine','under-blade','under-hook','sprint-foot'],{
  role:'recovery',steps:{1:'jump',2:'jump',3:'shared',4:'jump',5:'drop',6:'shared'},
  note:'Reach the wood under the plank. Jump over the narrow cut and run along the moss shelf to the fan.'});
}
function fan(L){
 floor(L,'hook',-520,-2180,'s9-basin-03-001',156);
 floor(L,'sprint-foot',-4964,-1160,'s9-basin-03-001',260);
 floor(L,'rise-foot',-4964,994,'s9-basin-02-001',180,60);
 anchor(L,'lower-arch',-4964,260,1989,'s9-lg-rise-002');
 anchor(L,'high-arch',-4964,92,3325,'s9-lg-rise-007');
 floor(L,'rise-toe',-4964,4340,'s9-basin-02-001',220,80);
 L.path('bank-line',['hook','sprint-foot',E('palm',-4964,324,-681,262,230,mint),
  E('reed',-4964,324,654,280,185,leaf),'rise-foot','lower-arch','high-arch','rise-toe',
  E('doorstep',-4964,265,4660,330,152,ridge),E('first-gold',-4964,170,5105,520,358,mint)],
  {role:'primary',width:202,steps:{1:'shared',5:'measured',6:'measured',7:'measured'},
   note:'Registered outlet and older rise remain grounded underneath the direct green ramp.'});
 floor(L,'fern-foot',-5240,-1180,'s9-basin-03-001',180);
 L.path('fern-fan',['fern-foot',E('fern-1',-5890,304,-732,340),E('fern-2',-5920,246,850,314,404,mint),
  E('fern-3',-6540,144,1680,370,275,leaf),E('fern-4',-6770,199,2910,250,395,shadow),
  E('fern-5',-6610,240,4300,426,362,green),'first-gold'],
  {width:i=>[0,230,165,187,152,208,218][i],tint:leaf});
 floor(L,'inside-foot',-3670,-1370,'s9-basin-03-001',256);
 L.path('inside-fan',['inside-foot',E('inside-1',-3629,223,-681,293,280,leaf),
  E('inside-2',-3629,160,1099,386,315,mint),E('inside-3',-3629,170,2880,388,308,green),
  E('inside-4',-3629,245,4660,458,316,mint),'first-gold'],{width:206,tint:mint});
 L.path('opposite-fan',['inside-3',E('stone-turn',-1750,118,2850,411,270,deep),
  E('stone-edge',315,90,2710,344,434,leaf),E('vine-tip',2580,68,1990,525,362,mint),
  E('far-fern',5670,40,1710,407,662,green),E('far-tip',8400,12,1580,425,438,green),
  E('far-sill',9190,-50,2520,381,324,bark),E('far-curve',8250,34,3660,329,412,green),
  E('hollow',4940,96,4200,470,324,leaf),E('window-west',1630,129,3890,506,413,mint),
  E('return-bend',-1110,200,4190,453,378,shadow),'inside-4'],
  {width:i=>i===5?138:i===8?398:242,tint:leaf,note:'Out around the stone wall to the far canopy. The deep aperture is beyond the normal line.'});
 L.path('pool-step',['pool','sill'],{step:'jump',role:'recovery'});
 L.path('sill-return',['sill','drain-foot'],{step:'jump',role:'recovery'});
 L.path('sun-rejoin',['sun-foot','hollow'],{role:'recovery',width:234,tint:shadow});
 // Three small skill landings beside the preserved green launch.
 L.path('paired-kicks',[E('left-tap',-985,294,-1450,205,206,mint),
  E('right-tap',-1230,218,-1080,196,150,green),E('tip-tap',-1490,129,-796,159,244,leaf)],
  {role:'skill',step:'jump',evidence:'R06 00:16–00:20. Added branch at hook, dimensions proposed.'});
}
// Get away from the near gate. R04 23:18–24:52 and R10 27:24–28:45
// inform the slats, shoulder, pitched bank and opposing entrance.
function chicane(L){
 L.path('first-out',['first-gold',E('flare',-4964,160,5620,517,312,mint)],{width:268,tint:mint,role:'forward'});
 L.path('long-way',['flare',E('high-fin',-3500,106,6340,420,380,green),
  E('back-fin',-2380,-180,7100,438,350,leaf),E('glance',-1600,-100,5250,530,434,mint),
  E('amber-sill',2290,-130,5370,646,423,bark),E('jib',5140,-390,6800,403,632,mint),
  E('under-wing',8310,-270,6120,594,361,green),E('sun-bend',9580,-525,9620,623,710,leaf),
  E('slot-in',7600,-291,11760,389,453,green),E('slot-out',5770,-110,10100,406,421,ridge),
  E('low-twist',3990,-112,12900,570,480,mint),E('cross-piece',6930,-300,15460,450,640,bark),
  E('bank-high',8350,-500,18400,602,493,leaf),E('pale-face',4330,-570,20280,710,496,chalk),
  E('flyback',1950,-430,19840,444,555,green),E('truss-east',2960,-1240,14000,450,682,green),
  E('truss-cap',3300,-1620,4160,640,520,ridge),E('truss-west',-1520,-1280,4160,560,474,mint),
  E('truss-rail',-1700,-840,10500,448,540,green),E('deep-hook',-1420,-320,14100,462,690,mint),
  E('wicket',-2280,-388,14460,528,330,shadow),E('second-gold',-3629,-310,17123,558,540,green)],
  {role:'forward',width:i=>[0,265,182,208,351,224,284,242,205,161,201,254,212,324,322,194,251,312,204,243,235,226][i],tint:green});
 L.path('lace',['jib',E('weave-a',4820,-650,8210,220,303,leaf),
  E('weave-b',4100,-826,9500,424,340,mint),E('weave-c',2860,-620,10650,228,341,leaf),'low-twist'],
  {role:'skill',width:133,tint:mint});
 L.path('shoulder',['under-wing',E('eaves',10500,-210,6800,404,286,bark),
  E('eave-tip',11420,-160,9740,350,520,mint),E('eave-return',10050,-64,12740,364,440,shadow),
  E('back-bough',7550,-80,13600,371,260,mint),'cross-piece'],
  {width:182,tint:leaf});
 L.path('east-return',['east-foot',E('east-step',7980,70,7070,394,288,shadow),'under-wing'],
  {role:'recovery',width:231,tint:shadow});
 L.path('split-fork',['bank-high',E('outer-rise',11310,-830,19900,282,407,leaf),
  E('outside',11970,-1480,22640,424,280,green),E('rim',6820,-1630,22080,460,355,leaf),'pale-face'],{width:152,tint:mint});
 L.path('valley-side',['west-foot',E('relay-1',-2960,290,8550,381,320,bark),
  E('relay-2',-1680,119,8540,231,353,mint),'back-fin'],{role:'recovery',width:214,tint:shadow});
 // An upright with no giant invisible contact box. Under the slats the
 // lower way remains bright and clear. Each dark side is a finite plate.
 for(const [n,x,z,h] of [['fork',2730,6920,1180],['bar',8990,8380,1670],['spire',4880,11090,2400],
   ['blade',5990,14510,1370],['turn',3200,21100,1610]]){
  L.box('post-'+n,x,h-430,z,143,176,h,bark,'amber-upright');
  L.prism('cap-'+n,[[x-136,z-227],[x+153,z-185],[x+324,z+148],[x-87,z+144]],h-341,92,shadow,'canopy');
 }
 for(let i=0;i<7;i++){
  const k=i-3;
  L.prism('rib-'+i,[[6590+k*252,7000+k*40],[6658+k*252,7028+k*40],[7112+k*252,8540+k*42],[7001+k*252,8690+k*42]],
   670+Math.round(39*k*k),49,i%2?leaf:deep,'overhang');
 }
}

// R01 09:08–09:45 and R04 25:36–27:58. A slender ledge on a
// mottled wall, a wedge projecting into the turn and a two-height fork.
function late(L){
 L.path('rock-turn',['second-gold',E('south',-3629,-210,19310,438,504,mint),
  E('pale-bend',-4340,-320,21840,487,391,chalk),E('slit',-6650,-720,23132,428,480,ridge),
  E('blade',-8700,-1080,23132,504,315,chalk),E('nook',-10600,-1380,23132,430,384,chalk),
  E('wall-turn',-12086,-880,26350,612,479,leaf),E('pre-gold',-12086,-963,28290,540,422,mint),E('third-gold',-12086,-1000,29141,548,504,green),
  E('last-run',-12086,-1070,31000,458,660,mint),E('finish-line',-12086,-1170,33592,816,644,leaf)],
  {role:'forward',width:i=>[0,262,202,187,155,128,193,230,242,293,312][i],tint:chalk});
 L.path('outside-rock',['slit',E('flint',-6240,-760,25000,294,305,chalk),
  E('outcrop',-7560,-450,26500,366,439,ridge),E('pearl',-9190,-450,25980,308,373,chalk),
  E('limestone',-10220,-590,26790,374,256,dark),'wall-turn'],{width:181,tint:ridge});
 L.path('inside-rock',['blade',E('blade-tip',-8420,-1160,21670,262,393,shadow),
  E('pale-fork',-9480,-1380,20220,343,238,leaf),E('rock-crest',-11730,-1590,21360,476,310,mint),'nook'],
  {width:147,tint:leaf});
 L.path('fin-curl',['wall-turn',E('wall-fork',-13770,-1230,25300,494,319,green),
  E('hanging',-15610,-1590,26400,271,443,leaf),E('canopy-return',-15135,-1750,28340,420,288,shadow),
  E('last-fork',-13530,-1390,29040,258,249,mint),'pre-gold'],{width:128,tint:green});
 L.path('pale-rejoin',['low-pale',E('wall-step',-14420,-227,23800,520,367,ridge),'wall-fork'],
  {role:'recovery',width:297,tint:ridge});
 L.path('lower-chalk',['lower-fern',E('chalk-door',-10620,333,23200,335,300,shadow),E('chalk-step',-7990,-13,24100,378,326,bark),'flint'],
  {role:'recovery',width:186,tint:shadow});
 L.path('lower-bough',['low-cut',E('split-step',-9370,-23,25910,375,352,shadow),'wall-turn'],
  {role:'recovery',width:233,tint:leaf});
 L.path('below-finish',['low-finish',E('home-bend',-13620,-348,33700,466,334,mint),'finish-line'],
  {role:'recovery',width:271,tint:leaf});
 // Behind the route the projecting white edges each have an exposed dark underside.
 for(let i=0;i<8;i++){
  if(i===0||i===4)continue; // Open two passage mouths at the fork.
  const x=-10910+534*i,z=22640+[70,30,112,0,95,43,-83,-164][i];
  const top=[1950,1695,1940,1630,1740,2030,1600,1280][i];
  L.prism('rock-'+i,[[x,z-290],[x+507,z-329],[x+542,z-21],[x+27,z]],top,top+430,i%3?ridge:dark,'stone-wall');
  L.prism('shard-'+i,[[x,z],[x+521,z-17],[x+421,z+232],[x+46,z+72]],top-277,53,i%2?chalk:ridge,'stone-ledge');
 }
 L.prism('slit-roof',[[-6700,22510],[-6180,22520],[-6330,23600],[-6760,23440]],1220,122,dark,'overhang');
}
// A real line over the empty low floor. The second coil remains untouched.
// A jump or Gravy's dash lift crosses this lip. Missing it differs from
// missing the far sill. The opening's lower slab catches this miss.
function cut(L){
 L.path('high-cut',['flare',E('cut-fork',-5160,125,6350,374,338,green),
  E('upper-rail',-5400,98,8180,241,420,mint),E('lip-lead',-5400,29,9200,231,349,leaf),
  E('cut-lip',-5400,-20,11370,236,172,green),E('cut-land',-5400,-24,11700,278,185,mint),
  E('outer-rail',-5400,-68,14200,294,441,green),E('overlook',-5400,-130,17200,351,371,leaf),
  E('cut-return',-5400,-250,19310,584,566,green)],
  {role:'skill',steps:{5:'jump'},width:i=>i===4?121:180,tint:leaf,
   note:'The registered coil occupies the literal diagonal. Skirt it and aim for the narrow downhill lip.'});
 L.path('debt',['fern-5',E('miss-one',-5720,166,5550,274,307,mint),'cut-fork'],
  {role:'bypass',width:139,tint:shadow,note:'Reaches the cut without a first receipt. No progress is granted.'});
 L.path('against-flow',['cut-return',E('opposite',-4350,-200,19430,366,392,ridge),'south'],
  {role:'return',width:230,tint:mint,note:'Turn north from the south plate to cross 2 in reverse.'});
 L.path('straight-on',['cut-return',E('fast-bank',-6200,-280,20380,344,276,green),
  E('long-arc',-5610,-300,21540,331,360,leaf),E('stone-under',-5710,-316,24450,278,327,mint),
  E('high-sprint',-10170,-1180,26450,345,314,green),E('far-lip',-12600,-1560,29970,397,437,mint),
  'last-run'],{role:'bypass',width:i=>i===3?124:191,tint:green,note:'Reaches the last runout from the side. Finish alone awards nothing.'});
 L.path('recross-three',['last-run','third-gold'],{role:'return',step:'shared',note:'Turn back from the far straight under the crest of the cut.'});
 floor(L,'miss-lip',-5400,11535,'s9-basin-02-001',136);
 L.path('lost-height',['miss-lip',E('low-lip',-6360,251,11040,313,268,bark),
  E('turn-back',-6250,93,9480,284,289,leaf),'lip-lead'],{role:'recovery',width:198,tint:shadow});
}
// Nominal five-coin groups on elevated branches. Every row records the
// actual support and host course. Lower landings do not carry any groups.
function picks(L){
 const coins=[];
 function on(area,name,value=5,dx=0,dz=0){
  const p=L.axis(name);
  if(p.y>=430||!p.support||p.role==='recovery-floor')throw Error('Low coin '+name);
  coins.push({id:level+'/'+name+'/'+dx+'/'+dz,course:level,area,value,support:p.support,x:p.x+dx,y:p.y,z:p.z+dz});
 }
 const line=(a,names,v=5)=>{for(const name of names.split(' '))on(a,name,v);};
 const flank=(a,names,v=5)=>{for(const name of names.split(' ')){on(a,name,v,-65);on(a,name,v,65);}};
 line(1,'palm reed lower-arch high-arch doorstep');
 line(1,'fern-1 fern-2 fern-3 fern-4 fern-5 inside-1 inside-2 inside-3 inside-4');
 line(1,'stone-turn stone-edge vine-tip far-fern far-tip far-sill far-curve hollow window-west return-bend');
 flank(1,'fern-2 fern-4 fern-5 inside-1 inside-3 stone-turn vine-tip far-fern far-tip far-sill far-curve hollow window-west');
 line(2,'high-fin back-fin glance amber-sill jib');
 line(2,'under-wing sun-bend slot-in slot-out low-twist cross-piece bank-high pale-face flyback deep-hook wicket');
 line(2,'weave-a weave-b weave-c eaves eave-tip eave-return back-bough outer-rise outside');
 line(2,'cut-land outer-rail overlook cut-return opposite');
 flank(2,'back-fin amber-sill under-wing sun-bend slot-in slot-out low-twist cross-piece bank-high pale-face flyback deep-hook weave-b eaves eave-tip eave-return back-bough outer-rise outside wicket');
 line(3,'south pale-bend slit blade nook wall-turn');
 line(3,'flint outcrop pearl limestone blade-tip pale-fork rock-crest wall-fork hanging canopy-return last-fork');
 line(3,'fast-bank long-arc stone-under high-sprint far-lip');
 flank(3,'pale-bend slit blade nook wall-turn flint outcrop pearl limestone blade-tip pale-fork rock-crest wall-fork hanging canopy-return last-fork fast-bank long-arc stone-under high-sprint far-lip');
 for(const name of 'flint outcrop pearl limestone blade-tip pale-fork rock-crest wall-fork'.split(' ')){
  on(3,name,5,0,-68);on(3,name,5,0,68);
 }
 for(let i=1;i<=3;i++)if(coins.filter(p=>p.area===i).reduce((a,c)=>a+c.value,0)!==gateBook[i-1].pool)
  throw Error('Historical pool '+i);
 return coins;
}
export function connectJungle(ctx){
 const L=ctx.blocks.get(1);
 basin(L);fan(L);stageCatch(L);chicane(L);late(L);cut(L);
 const points=['first-gold','second-gold','third-gold'];
 const checkpoints=points.map((p,i)=>{
  windowFrame(L,'frame-'+(i+1),p);
  const {x,y,z}=L.axis(p),{requiredCoins,label}=gateBook[i];
  return {x,y,z,course:level,requiredCoins,label};
 });
 const {x,y,z}=L.axis('finish-line');
 L.entry=L.axis('stage').id;L.terminal=L.axis('finish-line').id;L.endpoint='ordered-finish';
 return {checkpoints,coins:picks(L),exit:[x,y,z]};
}
