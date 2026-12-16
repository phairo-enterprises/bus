import {start,pt,ringPt,circle,turn} from './block.js';

export function snowfall(ctx){
 const S=start(12,ctx,{title:'Snowfall Frenzy',material:'ice',edge:'snow',
  known:'Snow hills on a fast rolling course. Ice can break and avalanches can redirect the line.',
  open:'Avalanche footprint, broken ice sequence and route changes.'});
 const path=[];
 for(let i=0;i<14;i++){
  const x=-5330+i*813,z=Math.round(1120*Math.sin(i*.645));
  const h=[1220,870,410,320,670,1050,671,386,410,840,615,185,92,0][i];
  path.push(pt('roll-'+i,x,h,z,398,455,i===3||i===8?'ice':'snow'));
  if(i%3===0)S.box('snowpack-'+i,x,h+253,z+(i===9?855:-652),660,620,750,'ice');
 }
 S.path('powder',path,{width:311});
 S.path('upper-line',['roll-6',pt('cut',-96,494,-2110,421),pt('chute',1440,402,-2170,448),'roll-9'],{role:'detour',width:181});
 // A broken top must leave actual snow or rock below. Each basin extends
 // out from under the lip so a moving rider can also enter it deliberately.
 S.path('windbreak',['roll-3',pt('pine-basin',-2891,-208,1490,720,1360,'spray'),
   pt('pine-bank',-2199,74,1880,404,420,'slate'),'roll-4'],{role:'recovery',width:226,steps:{1:'drop'}});
 S.path('snow-fence',['roll-6',pt('drift-runout',-39,35,-1285,569,834,'snow'),
  pt('scree',615,190,-1716,310,325,'spray'),'roll-7'],{role:'recovery',width:222,steps:{1:'drop'}});
 S.path('blue-cave',['roll-8',pt('late-basin',1174,-202,-1406,762,1340,'ice'),
   pt('blue-spur',2220,68,-1840,357,363,'spray'),'chute'],{role:'recovery',width:180,steps:{1:'drop'}});
 S.at('ice-sheet','roll-8',0,0,'conditional-ice');
 S.volume('avalanche-reserve','moving-snow',-451,615,-706,398,396,434);
 S.endpoint='runout';S.option('fracture',['Inner ice over a narrow chute','Open return beneath the late hill'],'Breakage must leave a second line on snow. The inner chute keeps both options visible from the preceding roll.',0);
}
export function lake(ctx){
 const L=start(13,ctx,{title:'Frozen Wake',material:'ice',edge:'snow',
  known:'A desert lake, sparse hills and traffic-sensitive moving icebergs.',
  open:'Floe cycle, motion envelopes and desert shoreline.'});
 // Fields of deep submerged ice catch a broken approach. The three
 // fixed transfer rows stay visible above them. The shelves stop short
 // of the banks. A launch is needed to rejoin the race.
 for(const [j,x,w,h]of [[1,-3310,3390,-332],[2,22,3230,-380],[3,3350,3390,-347]])
  L.box('water-'+j+'-glass',x,h,0,w,3300,175,'tide','lower-ice');
 for(let row=0;row<3;row++){
  const prefix=['west','ice','east'][row],a=[];
  for(let i=0;i<=13;i++){
   const x=-5030+i*780,z=Math.round((row-1)*920+255*Math.sin(i*.9+row));
   const h=75+Math.round(70*Math.cos(i*.8+row)),w=i===0||i===13?653:460+38*((row+i)%4);
   a.push(pt(prefix+'-'+i,x,h,z,w,491,i%3?'ice':'snow',120,'iceberg'));
  }
  L.path(prefix,a,{role:row===1?'primary':'alternative',step:'jump'});
 }
 for(const k of [0,4,9,13])L.path('cross-'+k,['west-'+k,'ice-'+k,'east-'+k],{step:'jump',role:'transfer'});
 for(let i=0;i<14;i++){
  const [x,z]=circle(0,0,7440,turn(i,14));
  L.prism('dune-'+i,[[x-1092,z*.58-536],[x+267,z*.58-1010],[x+1210,z*.58+642],[x-833,z*.58+915]],
   i%3?116:665,1065,'sand');
 }
 L.endpoint='far-ice';
 L.option('iceberg-cycle',['Three independent strings of floes','Two broad fields and a narrow chain'],'M433 implies traffic-dependent changes. The moving trial keeps a steady road berth and cycles the other interior floes over submerged shelves.',0);
}
export function iced(ctx){
 const I=start(14,ctx,{title:'Iced Out',material:'snow',edge:'ice',
  known:'Snowy corner hills around a lap. Alternate descent through ice, interior shortcuts and sheltered exterior routes.',
  open:'Break timing, corner count and inside returns.',format:'lap'});
 const line=[];
 for(let i=0;i<16;i++){
  const a=turn(i,16),h=[167,312,508,328][i%4],r=3180+Math.round(293*Math.cos(a*4));
  line.push(ringPt('rim-'+i,0,0,r,a,h,496,457,i%4===0?'ice':'snow'));
  if(i%4===2){
   const [x,z]=circle(0,0,1990,a);
   I.box('hill-'+i,x,1060,z,1026,1026,1183,'ice');
   I.box('drift-'+i,x,1337,z,550,633,302,'snow');
   I.box('overhang-'+i,x,945,z,1940,1950,311,'snow');
  }
 }
 I.path('hill-loop',[...line,'rim-0'],{width:284});I.endpoint='lap-line';
 for(let i=0;i<4;i++){
  const a=turn(i,4);
  const path=['rim-'+(4*i),ringPt('hole-'+i,0,0,2700,a+.165,-443,682,641,'ice'),
    ringPt('cave-'+i,0,0,1480,a+Math.PI/2-0.18,-407,449,410,'steel'),'rim-'+((4*i+4)%16)];
  I.path('inside-'+i,path,{role:'shortcut',steps:{1:'drop'},width:161});
  I.arch('pipe-'+i,'rim-'+(i*4+1),i%2?'x':'z',716,351,75,'ice');
 }
 I.option('ice-drop',['Cut through the side of each hill','Single spiral under a common hill'],'M437 allows interior or exterior travel. Independent corner routes preserve the upper lap.',0);
}
export function clock(ctx){
 const C=start(15,ctx,{title:'Catacombs and clock tower',material:'basalt',edge:'amber',
  known:'False ground, catacomb maze, interior climb, central jump, clock puzzle, exterior ascent and a dive after finishing.',
  open:'Puzzle logic, masked grave placements and exact shaft shape.'});
 C.path('tower',[pt('cemetery',-4360,0,1060,989,904,'slate'),pt('open-grave',-3460,0,1080,362,392,'stone'),
  pt('catacomb',-2640,-714,1010,850,908,'basalt'),pt('cross',-2700,-711,-787,512,492,'slate'),
  pt('stair',-1300,-362,-1140,544,566),pt('base',-825,-126,-93,400,468),
  pt('wall-1',-845,385,1140,442),pt('wall-2',1050,801,1040,541),pt('wall-3',1050,1242,-978,532),
  pt('wall-4',-769,1680,-896,519),pt('middle-lip',-487,1920,0,355,425),
  pt('back-face',406,2020,0,426,463,'copper',87,'puzzle'),
  pt('window',1475,2100,0,380,552,'sun'),pt('balcony',2230,2305,0,514,511,'slate'),
  pt('outer',2270,2880,-1490,540),pt('roof',786,3410,-1790,621,545,'amber')],{width:243,steps:{2:'drop',11:'jump'}});
 C.endpoint='roof';
 C.path('loot',['roof',pt('raiders',-113,-711,-2070,1080,830,'slate'),
   pt('crypt',-1910,-716,-2480,605,497,'stone'),'cross'],{role:'return',width:254,steps:{1:'drop'}});
 C.path('maze',['catacomb',pt('tomb',-4070,-711,-375,631,531),'cross'],{role:'detour',width:186});
 for(const [j,[x,z,w,d]] of [[0,1540,2990,196],[1510,933,177,946],[1510,-925,177,922],[-1158,237,130,2397],[0,-1440,1966,181]].entries()){
  C.box('tower-face-'+j,x,3070,z,w,d,j===3?2960:3540,'slate');
 }
 for(let i=0;i<12;i++){
  const [z,y]=circle(0,2280,560,turn(i,12));
  C.box('hour-'+i,1457,y+83,z,125,142,166,i%3?'copper':'sun');
 }
 C.arch('tomb-gate','cross','x',462,286,60,'stone',373);
 for(let i=0;i<5;i++)C.box('marker-'+i,-4780+i*249,162,1638,108,124,191,'stone');
 C.option('tower-exit',['East-facing dial to the exterior cornice','North-facing dial to a rear ledge'],'M440 needs a fall, a central crossing and a passage through the face. The east opening separates the return dive from the first gap.',0);
}
