import {start,pt,turn} from './block.js';

// Reflected lemniscates use opposite handedness. At a neck the same plan
// position occurs twice, with separate approaches and 1,320 units of rise.
export function figures(ctx,n=69){
 const orig=n===69;
 const F=start(n,ctx,{title:orig?'Concept Art':'Carmel Lands',material:orig?'sky':'copper',edge:orig?'lilac':'cream',parent:orig?null:69,
  known:orig?'Two figure eights with a large jump compose the digits 69.':'Earlier-numbered remix of Concept Art.',
  open:'Relative orientation, takeoff direction, exact scale of both loops and the remix difference.',
  source:orig?'manuscript':'parent-template'});
 const frames=[],m=orig?1:-1;
 for(let i=0;i<2;i++){
  const row=[],d=i?-1:1,start=i?15:3;
  for(let k=0;k<24;k++){
   const j=(start+k)%24,t=turn(j,24),shift=i?Math.PI:0;
   const rad=1778+308*Math.sin(t),x=d*(-2440+rad*Math.sin(2*t));
   const h=1160+660*Math.cos(t+shift)+(i?-163:128),z=d*m*3420*Math.sin(t);
   const label=(i?'nine-':'six-')+j;
   row.push(pt(label,x,h,z,294,j%12===0?366:294,j%12===0?'glass':i?F.edge:F.material,85,'curve'));
  }
  frames.push(row);
 }
 const [six,nine]=frames,lip=six[0][0],receive=nine[0][0];
 const seq=[...six,lip,...nine,receive];
 F.path('digits',seq,{width:i=>i===24?[247,150]:i===26?[308,225]:212,steps:{25:'jump'}});
 // A smaller optional jump on the opposite pair of inner arcs.
 F.path('north-cut',['six-15',pt('spring',-416,961,-2164*m,199,214,'sun'),
   pt('arc',319,1206,-2122*m,178,198,'amber'),'nine-3'],{width:146,role:'skill',steps:{2:'jump',3:'jump',1:'jump'}});
 F.void('gap',0,1320,m*2418,568,345,'Open air between the two number forms.');
 F.endpoint='second-neck';
 if(!orig){
  F.design='Carmel Lands • raised feeder around the left lobe and right-hand drop';
  F.source='Concept Art remix • entry curl, two cut exits and timing proposed';
  const around=F.routes[0];
  around.role='long-option';
  F.path('feeder',[pt('entry',-5790,58,2017,895,1084,'sand'),pt('bank',-4800,468,3720,535,615,'copper'),
   pt('cliff',-2440,996,4320,604,657,'cream'),'six-18'],{role:'climb',width:337});
  F.path('finish',['nine-0',pt('inside',1180,127,18,626,606,'copper'),
   pt('narrow',440,209,-1140,271,403,'sun'),pt('puddle',-674,-81,-1430,547,653,'tide'),
   pt('apron',-1096,-241,413,1127,1166,'cream')],{role:'exit',width:225});
  const through=around.transitions.slice(around.sites.indexOf(F.axis('six-18').id),around.sites.indexOf(F.axis('nine-0').id));
  const transitions=[...F.routes[2].transitions,...through,...F.routes[3].transitions];
  const sites=[transitions[0].from,...transitions.map(v=>v.to)];
  F.routes.push({id:F.id+'/carmel',role:'primary',sites,transitions});
  F.entry=sites[0];F.terminal=sites.at(-1);F.endpoint='lower-apron';
  F.arch('mill','apron','z',887,502,81,'copper');
 }
 F.option('reading',['Side-by-side mirrored eights with a jump across the inner lobes','Offset eights with a jump from an elevated neck to a lower lobe'],
 'M713 and M722 establish the family, two loops and a combined number. The opposed large lobes preserve the top view of 69.',0);
}

export function stump(ctx,n=73){
 const S=start(n,ctx,{title:n===73?'The Hard Way':n===75?'Dark Reputation':'Am Until the Am',
  material:n===75?'shadow':n===79?'tide':'pine',edge:'sun',parent:n===73?null:73,
  known:n===73?'Rails and narrow route converge at refuge. Triangular bridges skirt a large stump. High-risk path over the top.':'The Hard Way remix.',
  open:'Bridge facets, rail merger, top landing and inherited changes.',source:n===73?'manuscript':'parent-template'});
 if(n===75){
  S.source='The Hard Way remix • hollow log and flanking rails proposed';
  S.design='Dark Reputation • hollow log over a steep gully';
  S.path('bridges',[pt('outer',-3190,138,3170,807,763,'pine'),
   pt('ledge',-4580,453,1690,545,533,'copper'),pt('safe',-3430,301,-61,888,764,'leaf',270,'refuge'),
   pt('corner',-2240,116,-1167,545,647,'slate'),pt('knee',-431,-547,-780,910,631,'shadow'),
   pt('dark',740,-694,317,667,695,'navy'),pt('pool',2230,-243,1173,828,663,'slate'),
   pt('shoulder',3220,113,2280,719,618,'oak'),pt('east',3650,298,711,521,549,'leaf'),pt('porch',3850,498,-617,537,598,'clay'),
   pt('end',5210,597,-135,545,620,'cream')],{width:i=>i<4?[341,158]:261});
  S.path('inside',['outer',pt('short',-2560,285,1790,273,254,'steel'),'safe'],{role:'rail',width:96});
  S.path('outside',['outer',pt('rim',-5309,404,3740,533,639,'steel'),
   pt('point',-5900,601,-1170,410,411,'steel'),'safe'],{role:'rail',width:126});
  S.path('crown',['safe',pt('bark',-2420,475,303,237,251,'copper'),pt('tooth',-1570,763,567,258,270,'oak'),
   pt('root',-911,837,174,441,482,'oak'),pt('split',60,1070,29,333,409,'sand'),
   pt('branch',980,990,-288,393,340,'oak'),pt('spur',1800,772,-91,305,215,'copper'),
   pt('ring',2790,433,286,243,233,'oak'),'east'],{role:'skill',step:'jump'});
  S.box('shell',134,630,-279,2825,1690,349,'oak');
  S.box('heart',55,286,-274,2480,1431,197,'copper');
  for(const [i,x,z]of [[1,-1260,816],[2,-1494,-1888],[3,1710,-892]]){
   S.box('stub-'+i,x,514,z,410,466,1420,'oak');
  }
  S.arch('gully','knee','x',840,477,128,'copper');
  S.endpoint='beyond-gully';return;
 }
 if(n===79){
  S.design='Am Until the Am • high rail around a flooded root';
  S.source='The Hard Way remix • flooded root and lower return proposed';
  S.path('bridges',[pt('outer',-5710,260,-350,760,697,'steel'),
   pt('rail',-4370,232,-984,338,383,'ice'),pt('safe',-3230,711,-2100,996,903,'jade',128,'refuge'),
   pt('corner',-1410,483,-3224,593,605,'ice'),pt('bank',429,716,-3025,462,642,'sky'),
   pt('knee',743,975,-1761,562,472,'tide'),pt('needle',-100,1307,-761,427,419,'oak'),
   pt('crown',300,1460,649,487,468,'sand',1221),pt('elbow',1590,995,1950,792,698,'oak'),
   pt('shoulder',3110,761,1183,739,621,'steel'),pt('end',5210,597,-135,545,620,'cream')],
   {width:i=>i<3?120:i<7?[413,156]:249});
  S.path('outer-rail',['outer',pt('north',-5240,481,-2250,383,410,'steel'),
   pt('crossbar',-4320,714,-3510,345,334,'steel'),'safe'],{role:'rail',width:83});
  S.path('fast',['bank',pt('splinter',1240,1006,-2470,218,255,'sand'),
   pt('branch',2010,1258,-1780,211,220,'oak'),pt('frond',2614,1074,-889,276,319,'jade'),
   pt('second',2670,823,118,232,237,'leaf'),'shoulder'],{role:'skill',step:'jump'});
  S.path('waterline',[pt('shore',-1850,-331,-690,1990,2640,'tide'),
   pt('sandbar',-1630,121,1290,643,656,'sand'),pt('moss',-622,433,2390,637,613,'jade'),
   pt('stone',600,710,2740,375,392,'slate'),'elbow'],{role:'recovery',width:232});
  S.prism('bark',[[129,-62],[851,-180],[775,1089],[-448,1210]],999,2510,'oak');
  S.box('far-root',1722,685,-534,728,1498,1638,'copper');
  S.box('leaf',-2659,1420,1885,913,1157,111,'moss');
  S.endpoint='far-refuge';return;
 }
 const d=1;
 S.path('bridges',[pt('outer',-5420,0,75,545,574,'oak'),pt('ledge',-4040,150,-25,298,163),
   pt('safe',-2450,303,0,870,799,'leaf',379,'refuge'),
   pt('corner',-1796,393,d*1747,501,420,'olive'),
   pt('knee',24,476,d*2294,508,485,'moss'),
   pt('shoulder',1941,543,d*1682,556,418,'olive'),
   pt('east',2968,458,81,770,679,'leaf'),pt('end',5210,597,-135,545,620,'cream')],
   {width:i=>i<3?125:i<7?(i%2?[452,88]:[87,450]):321});
 for(const j of [-1,1]){
  const key=j<0?'inside':'outside';
  S.path(key,['outer',pt('rail-'+key,-4381,236,j*784,116,177,'steel'),
   pt('second-'+key,-3480,270,j*636,121,163,'steel'),'safe'],{role:'rail',width:66});
 }
 // Square approach lips occupy the same top as the bevels of the cut trunk.
 S.path('crown',['safe',pt('knot',-1650,587,106,152,165,'copper',413),
   pt('bark',-1148,936,62,165,134,'oak',603),pt('top',-498,1272,40,300,281,'sand',1792),
   pt('ring',547,1280,107,223,174,'sand',1717),pt('fracture',1476,1060,-74,153,137,'oak',1708),
   pt('splinter',2185,802,11,131,134,'copper',632),'east'],{step:'jump',role:'skill'});
 S.prism('heart',[[-782,-863],[765,-901],[1003,1025],[-760,1100]],1038,2042,'oak');
 S.prism('bark-north',[[-479,-1325],[712,-1264],[766,-900],[-783,-862]],1128,2133,'copper');
 S.prism('bark-south',[[-760,1100],[1003,1025],[620,1214],[-521,1405]],1063,1965,'copper');
 for(const j of [-1,1])S.box('stub-'+(j<0?'west':'east'),j*1119,715,-668,497,819,1668,'oak');
 for(const id of ['corner','knee','shoulder'])S.at('span-'+id,id,0,0,'coin-bridge');
 S.endpoint='beyond-stump';
 S.option('flank',d===1?['South ledges around the stump','Reflected route around the north face']:['North ledges around the stump','Reflected route around the south face'],
 'M732 puts valuable bridges on the safer route. Reflection changes the visible face while keeping the shortcut over the crown.',0);
}

export function iceBridge(ctx){
 const I=start(91,ctx,{title:'Ice Bridge',material:'ice',edge:'snow',format:'survival',parent:88,source:'parent-template',
  known:'High Wall survival remix with harsher falls.',open:'Same castle or separate crossing. Extent of recovery and ice behavior.'});
 const seq=[];
 const corners=[[-4100,0],[-4100,-3700],[-1250,-3050],[900,-1630],[4100,0],[3630,3160],[221,2060],[-1710,929]];
 for(let i=0;i<8;i++){
  const [x,z]=corners[i],h=[902,963,1320,798,902,450,387,1023][i];
  seq.push(I.pad('watch-'+i,x,h,z,512,512,'snow',101,'bridge-head'));
  if(i%2===1){
    I.box('pier-'+i,x,h-100,z,298,295,3120,'steel');
    I.arch('tower-'+i,'watch-'+i,'x',528,557,89,'sky',121,99);
  }
 }
 I.source='High Wall survival remix • fractured east ice proposed';
 I.path('traverse',[...seq.slice(0,3),pt('spur-north',-335,1160,-2490,277,232,'sky'),
  pt('pale',281,1032,-1970,211,201,'snow'),...seq.slice(3,6),pt('slide',2250,288,3850,338,429,'ice'),
  pt('sliver',1540,345,3180,288,320,'glass'),...seq.slice(6),'watch-0'],
  {width:i=>i%2?[278,141]:[141,278],steps:{4:'jump',9:'jump'}});
 I.path('hanging-ice',[pt('chasm-edge',2062,-960,3380,1480,972,'sky'),pt('fold',3270,-410,4770,673,798,'ice'),
  pt('incline',4730,-130,4280,485,519,'snow'),pt('fissure',5040,308,3110,495,580,'sky'),'watch-5'],
  {role:'recovery',width:187});
 I.path('central',['watch-0',pt('short',-2180,584,105,509,501,'sky'),
  pt('inner-rim',-732,597,51,357,299),pt('shard',46,641,47,234,232,'glass'),
  pt('spur',804,531,-36,344,333),pt('narrow',2652,585,-371,484,423,'sky'),'watch-4'],
  {role:'skill',width:125,steps:{3:'jump',4:'jump'}});
 for(const d of [-1,1]){
  I.prism(d<0?'ridge':'cliff',[[-2231,-2514*d],[2017,-2571*d],[2487,-1607*d],[-1971,-1284*d]],
   -1188,654,'sky','lower-ice');
 }
 I.void('open',0,-867,0,7340,6181,'No castle court beneath the exposed crossing.');
 I.endpoint='survival-line';
 I.option('survival',['Broken ice arch with a lower chasm landing','Overlay a detachable loop outside the existing battlements'],
 'M793–794 require harsher falls without specifying the same castle. Detached spans leave the level 8 courtyard and perimeter intact.',0);
}
