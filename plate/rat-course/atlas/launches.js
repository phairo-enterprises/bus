import {start,pt} from './block.js';

export function perforated(ctx,n=26){
 const W=start(n,ctx,{title:'Opening ramp and hillside freeride',material:n===26?'sky':'violet',edge:'sun',parent:n===26?null:26,
  known:n===26?'A launch to a perforated slope. Holes lead to hillside tunnels. The hill feeds the downhill run.':'Welcome to MAX! Lvl Madness! remix.',
  open:'Tunnel count, slope cuts and original shortcut bearings.',source:n===26?'manuscript':'parent-template'});
 const inlet=n===83?[pt('start',-2310,148,-4310,1062,888,'navy'),
   pt('tower',-4340,841,-3360,588,737,'plum'),pt('rail',-5145,1061,-1406,430,401,'lilac'),
   pt('ramp',-3950,754,-364,425,740,'coral')]:
  [pt('start',-5240,250,0,832,922),pt('ramp',-3890,853,0,424,742,'coral')];
 W.path('run',[...inlet,
  pt('slope-entry',-3030,772,0,382,868),pt('lip',-2100,674,0,354,1130),
  pt('tunnel-floor',-1470,-61,0,640,551,'slate'),pt('exit',-324,-38,0,588,571,'stone'),
  pt('slope',920,535,462,537,547,'olive'),pt('crest',2260,1336,1070,484,661,'sun'),
  pt('free-1',3930,921,1780,433,419),pt('free-2',5500,672,1170,446),
  pt('free-3',6320,464,-666,445,545),pt('free-4',5040,193,-2020,429),
  ...(n===83?[pt('gutter',3330,-272,-2125,571,674,'slate'),pt('drain',2380,-403,-1010,371,433,'navy'),
   pt('out',1860,-204,-300,698,784,'amber')]:[pt('out',2130,0,-2280,498,812,'sun')])],
   {width:i=>i<=3?727:307,steps:n===83?{4:'jump',6:'drop'}:{2:'jump',4:'drop'}});
 if(n===83){
  W.design='Eternal Night • aperture ridge to the gutter turn';
  W.source='Level 26 remix • ridge and second lower tunnel proposed';
  W.arch('drain-door','drain','x',673,530,104,'violet',150,246);
  W.path('night-exit',['exit',pt('grotto',606,-350,-636,407,408,'navy'),'out'],{role:'secret',width:169});
 }
 // Three open mouths beneath the same upper slope. The ribs carry the top across the slots.
 for(const sign of [-1,1]){
  const tag=sign===1?'south':'north';
  W.path(tag,['lip',pt(tag+'-edge',-2080,667,sign*1000,366,507,'sky'),
    pt(tag+'-floor',-1470,-95,sign*1000,645,592,'slate'),pt(tag+'-end',-210,-8,sign*994,614,573,'stone'),'slope'],
   {role:'tunnel',width:291,steps:{2:'drop'}});
  W.box(tag+'-divider',-1120,602,sign*508,1615,207,799,'navy');
  W.box(tag+'-rail',-1310,641,sign*1464,1522,151,804,'steel');
 }
 W.box('pitch',-398,597,0,922,3026,146,'sky');
 W.void('middle-hole',-1430,620,0,832,515,'Central open fall window into the tunnel.');
 W.path('free-cut',['free-1',pt('lip-cut',4490,882,982,155,124,'coral'),
   pt('bar-cut',4850,717,160,182,164,'coral'),pt('slot-cut',4990,525,-810,172,127,'coral'),'free-4'],{step:'jump',role:'skill'});
 W.endpoint='runout';
 W.option('holes',['Three parallel tunnels behind separate openings','Offset upper and lower mouths returning to a single hill'],'M504 requires one path per hole. Parallel slots fit the same hillside and leave three distinct fall windows.',0);
}

export function targets(ctx){
 const D=start(28,ctx,{title:'Shrinking targets',material:'violet',edge:'amber',
  known:'Progressively smaller platforms. Every preceding target matters to each racer. Ring collections unlock ramps.',
  open:'Target count, minimum usable radius and exact bonus-ring sizes.'});
 const seq=[pt('inrun',-5420,0,0,513,650,'steel')];
 for(let i=0;i<6;i++){
  const x=-3840+i*1620,z=[-133,-1590,-2150,-368,1070,183][i],r=[604,486,367,244,163,83][i];
  seq.push(pt('launch-'+i,x-804,163+i*117,z,278,Math.min(r+48,355),'sun'));
  seq.push(pt('target-'+(i+1),x,105+i*117,z,r,r,i===5?'amber':'violet',99,'target'));
  const rx=r/2;
  D.volume('ring-'+(i+1),'bonus-site',x,146+i*117,z,rx,46,rx,'y');
 }
 D.path('targets',seq,{width:i=>Math.max(86,213-i*8),steps:{2:'jump',4:'jump',6:'jump',8:'jump',10:'jump',12:'jump'}});
 D.endpoint='last-target';
 D.option('target-count',['Six reduced pads ending on an 83-unit square','Eight targets with smaller reductions'],'M520 requires shrinking targets and personal touches without a count. The final footprint must accommodate a 32-unit body.',0);
}

export function spools(ctx){
 const E=start(29,ctx,{title:'Three live edges',material:'plum',edge:'amber',
  known:'Fast, medium and slow spool routes. Two deeper detours lead to slowdown controls. Transfer from slow to medium to fast for the alternative exit.',
  open:'Deployment length, control timing, speed ratios and exit locations.'});
 E.pad('start',-4830,0,0,979,2222,'navy');
 E.pad('release',4750,92,0,901,2544,'amber');
 for(const [i,name]of ['fast','medium','slow'].entries()){
  const z=(i-1)*836;
  const a=[name+'-start'];
  E.at(name+'-start','start',0,z);E.at(name+'-exit','release',0,z);
  for(let j=0;j<5;j++){
   const x=-3370+j*1620;
   const bias=i===0?[-814,-2010,-1270,0,-973][j]:i===1?[-118,-430,-288,0,95][j]:0;
   a.push(pt(name+'-'+j,x,183-i*65,z+bias,483,405,['coral','lilac','sky'][i]));
  }
  E.path(name,a.concat(name+'-exit'),{width:254,role:i===0?'primary':'lane'});
  E.box(name+'-spindle',-4340,357,z,125,903,504,'steel');
  // Lower the spindle under the walking surface without adding a second path.
  const spindle=E.plates.at(-1);spindle.floor=E.origin[1]+52;
 }
 E.path('control',['slow-1',pt('slow-control',-1380,198,1830,484,485,'amber',70,'control'),
   pt('slower-control',50,308,2980,410,540,'sun',70,'control'),'slow-2'],{role:'detour',width:164});
 E.path('transfer',['slow-3','medium-3','fast-3',pt('bonus',2380,314,-1690,380,306,'sun'),'fast-exit'],{role:'skill',steps:{1:'jump',2:'jump',3:'jump'},width:144});
 E.endpoint='spool-release';
 E.option('deployment',['Three fully extended strips','Shorter inner strip with a lateral handoff'],'M527–530 distinguish a fast launch from an inter-spool transfer. The full extension verifies all three surfaces.',0);
}

export function skate(ctx,n=30){
 const original=n===30,still=n===32;
 const K=start(n,ctx,{title:still?'Skatepark elimination':'Tabletop and moving landings',material:still?'steel':'lilac',edge:'rose',
  parent:original?null:30,format:original?'coin-sudden-death':still?'elimination':'remix',
  known:original?'Skatepark crusher with a rounded central shelter. The next park contains three moving platforms.':still?'Skatepark-only elimination variant.':'Unleaving Terror remix.',
  open:'Phase of moving platforms, ride timing, hazard reach and park limits.',source:original||still?'manuscript':'parent-template'});
 if(n===80){
  K.design='4 am Freestyle • bowl, coping and a lip above the retry chute';
  K.source='Unleaving Terror remix • aerial run and toe rail proposed';
  K.path('park',[pt('rim',-2970,1140,-2600,582,578,'sun'),pt('bowl',-4190,208,-1490,756,999,'lilac'),
   pt('hollow',-3910,40,710,1136,1228,'plum'),pt('bank',-2300,574,2140,484,595,'rose'),
   pt('table',-970,694,2805,853,605,'steel'),pt('center',730,562,2410,886,588,'rose'),
   pt('ramp',1640,729,1830,618,437,'steel'),pt('moving-one',2200,836,1090,380,335,'rose'),
   pt('moving-two',3080,898,850,335,367,'lilac'),pt('moving-three',3660,916,-54,425,461,'rose'),
   pt('end',3840,627,-1590,1080,749,'violet')],{width:366,steps:{7:'jump',8:'jump',9:'jump'}});
  K.path('retry',['center',pt('foot',2150,33,2450,588,568,'steel'),
   pt('chute',3140,7,260,2060,2004,'navy'),pt('toe',4660,319,7,544,490,'lilac'),'end'],{width:278,role:'recovery'});
  K.path('coping',['hollow',pt('rail',-1903,345,790,483,435,'steel'),pt('kink',-827,576,840,224,243,'sun'),
   pt('nose',430,781,1146,345,335,'steel'),'ramp'],{width:107,role:'skill',steps:{2:'jump'}});
  K.arch('judge','table','x',813,601,64,'sun');K.endpoint='far-bowl';return;
 }
 const p=[pt('rim',-4640,519,760,622,802),pt('bowl',-3220,53,320,820,818,'navy'),
  pt('table',-2040,264,0,798,951,'steel'),pt('center',-1020,314,0,721,726,'rose',105,'safe-spot')];
 if(still){
  p.push(pt('pipe',367,703,-271,436),pt('lip',2680,410,-1170,523),pt('bank',3700,110,-1700,788),pt('last',3340,437,690,644));
  K.path('skate',p,{width:410});
  K.path('bowl-cut',['bowl',pt('side-park',-947,110,1770,816,639,'lilac'),pt('side-rail',1940,205,440,566),'bank'],{role:'alternative',width:165});
 }else{
  p.push(pt('upper-park',-233,572,0,541,623,'slate'),pt('ramp',1250,798,0,574,517),
   pt('moving-one',2030,821,-198,402,487,'rose'),pt('moving-two',2790,881,85,345,378,'rose'),
   pt('moving-three',3660,916,-54,425,461,'rose'),pt('end',4490,832,0,890,727,'violet'));
  K.path('park',p,{width:336,steps:{4:'jump',6:'jump',7:'jump',8:'jump',9:'jump'},note:'Exposed contact poses for the crusher and three moving pieces. All movement phases unbound.'});
  K.path('retry',['upper-park',pt('step',611,650,743,225),pt('vault',1542,806,968,180),
   pt('retry',2460,882,765,211),pt('rail',3457,916,543,165),'end'],{role:'skill',step:'jump'});
  K.box('retry-ledge',2160,294,900,3550,656,112,'navy');
  K.volume('crusher','machine-site',-1020,810,0,315,464,260);
  for(const sign of [-1,1])K.box('crusher-guide-'+sign,-1020,1560,sign*480,183,176,1510,'plum');
 }
 K.endpoint=still?'arena-terminal':'park-terminal';
 K.option('park',['Long tabletop and transverse second park','Compact bowl under an offset second tier'],'A distinct safe area and visible upper lip leave a clear return. Motion phases remain external.',0);
}
