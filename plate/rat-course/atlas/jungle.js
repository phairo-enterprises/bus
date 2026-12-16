import {start,pt,ringPt,circle,turn} from './block.js';
import {measured} from './measured.js';

export function opening(ctx){
 const L=start(1,ctx,{title:'Audience, green line, open jungle and tower recovery',material:'moss',edge:'leaf',
  known:'Registered T, green transition, 100 paired placements, three ordered gates, finish and lower recovery. Quest tree remains separate.',
  open:'The farther unfinished slopes and full cup boundary remain unmeasured. The upper wall flight and the climb timings lack an exact control match.',
  source:'R21 historical landmarks and manuscript',siteMode:'adapted',format:'ordered-gates'});
 for(const [name,s] of Object.entries(measured.sites)){
  L.site(name,s,s.support,s.role,{stamp:s.stamp,association:s.association});
 }
 L.path('opening',['stage','deck','board-3','board-2','pair-3','gate-1','gate-2','gate-3','finish'],
  {step:'measured',evidence:'R21, R06 and two registered race traces',note:'Trace samples establish gate order. Named board marks are nearby observations.'});
 L.endpoint='registered-finish';
 L.path('through-the-hole',['stage','wrap-2','wrap-10','wrap-11','wrap-17','wrap-21','amber-1','stone-shuffle-3'],
  {role:'secret',step:'measured',evidence:'R01 01:51–03:04 and 05:22',note:'Outer spiral blades rise to the opening. The underside of blade 017 pinches shut.'});
 L.path('lower-return',['low-shelf-1','low-turn-10','low-turn-12','high-turn-14','wrap-21','deck','stage'],
  {role:'recovery',step:'measured',evidence:'R02 lower return and R04 finish of ascent',note:'Separate stitched movement proof. Recovery follows the original tower.'});
 L.path('treetop-wall',['stage','upper-board-5','upper-board-2','crown-catch','crown-launch','crown-turn','crown-return','skip-lip','wall-lip','rock-1','rock-3'],
  {role:'skill',step:'measured',evidence:'R01 09:02–09:37',note:'The unnumbered wall skip stays open. Native Gravy used two extra intermediate contacts on the long diagonal.'});
 L.link('contains',25,null,'mouth');L.link('ascent',23,null,'root');L.link('overlook',100,null,'parapet');
 L.link('race-order',2,'finish',null,'authored','No physical exit inferred from the qualification rule.');
 L.option('upper-wall-destination',['reachable adjoining shelf, course unassigned','Level 5 approach pending a cannon or garage tie'],'R01 09:16–09:37 reaches the neighboring stone. No identifying destination feature survives.',0);
 return L;
}

// New geometry uses the actual west portion of floor-open. The established quest
// tree remains at the registered monkey site. No new copy of a jungle floor.
const floor='s9-basin-01-001';
function earth(b,name,x,z,w=190,d=190,role='jungle-floor'){
 return b.ground(name,x,0,z,floor,w,d,role,{placement:'provisional-on-measured-ground'});
}
export function jungle(ctx){
 const T=start(23,ctx,{title:'Big tree and crown',material:'oak',edge:'leaf',
  known:'Jungle start, harder second half, extra catches only near the crown.',
  open:'Big-tree identity, branch coordinates, missed-jump destinations and garage routing.'});
 T.box('trunk',0,1960,0,418,442,1960,'oak');
 T.prism('heartwood',[[-122,-236],[194,-142],[245,98],[-200,208]],2160,225,'copper');
 // Two open forks around a faceted trunk. Successive pads turn by an eighth turn.
 earth(T,'root',0,940,270,290,'start');
 const rows=['root'];
 for(let i=0;i<16;i++){
  const t=Math.PI/2+turn(i,8),r=[700,725,742,700,654,677,707,680,632,612,592,610,638,648,640,630][i];
  const [x,z]=circle(0,0,r,t),y=[55,125,228,319,415,526,636,749,844,932,1033,1129,1232,1340,1440,1535][i];
  rows.push(pt('bough-'+(i+1),x,y,z,i<7?260:184,i<7?226:168,i%3?'olive':'leaf',52));
  // Short roots terminate inside the trunk. A 36-unit step leaves the outer jump edge distinct.
  const [u,v]=circle(0,0,r*.54,t);
  T.prism('root-beam-'+(i+1),beamCorners(0,0,u*1.62,v*1.62,i<8?110:76),y-40,i?70:15,'oak');
 }
 rows.push(pt('crown',0,1630,618,284,230,'leaf',86),pt('upper-fork',-536,1715,690,242,222,'leaf',54),
  pt('sun-branch',-918,1795,434,245,225,'olive',48),pt('summit',-1120,1838,78,306,284,'leaf',72));
 // All high jumps use the real open space between successive branches.
 T.path('climb',rows,{step:'jump',steps:{1:'jump'},note:'Full ascent around the original jungle. The lower outside edge has no catch deck.'});
 T.endpoint='summit';
 for(let i=0;i<4;i++){
  const [x,z,w,d]=[[-1140,290,460,830],[-628,912,780,366],[74,895,506,334],[-1135,-262,395,286]][i];
  T.pad('catch-'+(i+1),x,1450+i*28,z,w,d,'moss',43,'crown-catch');
 }
 T.path('crown-retry',['upper-fork','catch-2','catch-1','sun-branch'],{role:'recovery',steps:{1:'drop',2:'jump',3:'jump'}});
 earth(T,'understory',1660,-452,225,204,'lower-bonus');
 T.link('starts-on',1,'root',null);T.link('below',24,'summit','lookout','candidate','Proposed crossing on the Jungle basin below the crown.');
 T.option('tree-identity',['Distinct tree on the broad western shelf','A second climb beside the existing quest tree'],'RR-02 leaves identity open. A separate trunk preserves the monkey return and surveyed control traces.',0);
 const S=start(24,ctx,{title:'Skyway above the crown',material:'jade',edge:'sun',
  known:'Broad upper race, demanding shortcut over trees, lower garage.',
  open:'Course direction, garage landing and exact shortcut transfer points.'});
 S.path('upper-road',[pt('north',-1320,2200,-1640,375,332,'pine'),pt('lookout',-1100,2250,-525,310,435),
  pt('west-lip',-1280,2290,660,314,386),pt('bend',-1150,2240,1890,384,425),
  pt('balcony',-80,2220,2160,555,338),pt('east-rise',1000,2320,1920,492,386),
  pt('east-lip',1320,2290,720,362,380),pt('east',1380,2260,-880,434,452,'leaf')],{width:252});
 S.path('split-canopy',['west-lip',pt('needle-west',-662,2390,900,158,112,'sun'),pt('needle',0,2474,960,141,116,'sun'),
  pt('needle-east',638,2380,890,112,121,'sun'),'east-lip'],{role:'skill',step:'jump'});
 S.borrow('landing-leaves',23,'catch-2','tree-catch');
 S.at('fall-leaves','landing-leaves',214,0,'tree-catch');
 earth(S,'garage',1020,1420,360,360,'garage');earth(S,'garage-entry',1020,1800);
 S.path('down-to-garage',['needle-west','fall-leaves','garage-entry','garage'],{role:'recovery',steps:{1:'drop',2:'jump',3:'shared'}});
 S.arch('garage-door','garage','z',396,270,47,'pine',180,175);
 S.box('garage-back',1020,288,1198,492,40,288,'pine');
 S.box('garage-roof',1020,340,1410,498,475,36,'moss');
 T.borrow('repair-desk',24,'garage','service');
 earth(T,'east-yard',1660,1800,215,220,'garage-yard');
 T.borrow('desk-turn',24,'garage-entry','service');
 T.path('jungle-service',['root','understory','east-yard','desk-turn','repair-desk'],{role:'recovery',step:'shared'});
 S.link('falls-through',23,'needle-west','catch-2','candidate');
 S.link('garage-on',1,'garage',null);S.endpoint='road-end';
 S.option('garage-bearing',['Southeast door below the needle','Southwest door beyond the catch boughs'],
 'M484–486 and RR-02 require a lower garage after a fall through trees. The southeast door leaves the lower tree start open.',0);
 cave(ctx);
}
function beamCorners(x1,z1,x2,z2,w){
 const r=Math.hypot(x2-x1,z2-z1),dx=(z1-z2)*w*.5/r,dz=(x2-x1)*w*.5/r;
 return [[x1+dx,z1+dz],[x2+dx,z2+dz],[x2-dx,z2-dz],[x1-dx,z1-dz]];
}
function cave(ctx){
 const M=start(25,ctx,{title:'Mystic Cave, five paired sites',material:'slate',edge:'jade',
  known:'Inside Jungle Cliffside. Five portals, five surface associations and access in any order.',
  open:'Remote race identities, arrival behavior and location of the historic cave mouth.',format:'unordered-portals'});
 earth(M,'mouth',-2420,0,310,400,'mouth');earth(M,'fork',-1390,0);earth(M,'cross',-125,0);earth(M,'east',1140,0);
 M.path('hall',['mouth','fork','cross','east'],{step:'shared',note:'Open central hall on the existing jungle floor. Endpoint marks the eastern junction.'});
 M.endpoint='junction-only';
 M.arch('entrance','mouth','x',760,416,128,'slate',0,380);
 // Paired stone ribs shelter the five side chambers. The existing basin floor continues under every vault.
 const ports=[[-1390,-1130],[-125,-1130],[1140,-1130],[-1390,1130],[1140,1130]];
 for(const [i,[x,z]] of ports.entries()){
  const k=i+1,sign=Math.sign(z),a='port-'+k,b='surface-'+k;
  earth(M,a,x,z,386,290,'portal-site');earth(M,b,x,sign*2110,390,300,'surface-checkpoint');
  M.arch('recess-'+k,a,'z',396,334,65,i%2?'tide':'jade',sign*122,166);
  M.path('spur-'+k,[[ 'fork','cross','east','fork','east' ][i],a,b],{role:'unordered',step:'shared'});
  M.link('portal-site',null,a,null,'authored','No source address. Each entrance is a walkable recess.');
  M.link('surface-pair',1,b,null,'authored','Correspondence '+k);
  M.box('vault-'+k,x,648+45*(i%2),sign*1010,1130,1260,168,'basalt');
 }
 // The five visits can be taken in any order. Trace one real return to
 // each junction in the map, so a straight hallway never hides the recesses.
 M.routes[0].role='corridor';
 M.path('chambers',['mouth','fork','port-1','surface-1','port-1','fork','port-4','surface-4',
  'port-4','fork','cross','port-2','surface-2','port-2','cross','east','port-3','surface-3',
  'port-3','east','port-5','surface-5','port-5','east'],{role:'primary',step:'shared',
  note:'A walking example. Five pairings remain unordered.'});
 M.box('roof',-148,709,0,4240,916,254,'slate');
 M.box('back',1968,630,0,344,3195,630,'basalt');
 for(const sign of [-1,1])for(const [i,x] of [-2018,-760,500,1736].entries()){
  M.box((sign===1?'south-':'north-')+'fin-'+i,x,647,sign*1190,211,930,647,i%2?'slate':'basalt');
 }
 M.box('central-tooth',-125,645,1160,775,1000,645,'basalt');
 M.link('inside',1,'mouth',null);
 M.option('portal-layout',['Three recesses north, two south','Two north, three south with the center tooth mirrored'],'M497–501 enumerate five slots without destinations. The western aisle and surface associations must remain clear.',0);
}

export function endurance(ctx){
 const B=start(99,ctx,{title:'Endure Madness • whole World',format:'endurance-elimination',
  known:'Start at the bottom and play across the entire World. No sprint finish.',
  open:'Exact bottom, qualifying contacts, match duration, roster and game rules.',
  source:'M832 + R02 contact candidate'});
 // Candidate starting contacts, never a catch floor. First point of R10 registered paleReturn.
 for(const [name,support,x,y,z,stamp]of [
  ['pale-entry','s9-cup-04-001',-3661,10823.853759765625,1554,'R02 08:34.083'],
  ['first','s9-cup-03-001',2046.079345703125,10054.5439453125,-2639.557373046875,'R02 08:41.900'],
  ['middle','s9-cup-03-003',1230.5791015625,9773.94775390625,-2902.503173828125,'R02 08:42.900'],
  ['last','s9-cup-03-005',872.364990234375,9567.51025390625,-3350.300048828125,'R02 08:43.517']
 ])B.site(name,{x,y,z},support,'low-contact',{placement:'registered-candidate',stamp});
 for(const name of ['low-shelf-1','low-turn-10','low-turn-12','high-turn-14','wrap-21','deck','stage'])B.borrow(name,1,name,'shared-world');
 B.path('lower-world',['pale-entry','first','middle','last','low-shelf-1','low-turn-10','low-turn-12','high-turn-14','wrap-21','deck','stage'],
   {step:'measured',evidence:'R10 paleReturn, 5,491 reconstructed steps. R21 footprint checks only.',note:'An escape from one candidate low point. The event continues across the World.'});
 B.option('bottom',['Pale contact at the lower end of the scoped ridge','Upper paired deck below the stage'],'M832 leaves the bottom unnumbered. Both candidate starts have a recorded return to the T without additional ground.',0);
 B.endpoint='no-finish';B.link('uses-world',1,'stage','stage','candidate');
}
