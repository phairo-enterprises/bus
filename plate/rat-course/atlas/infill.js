// Proposed interpretations of sparse manuscript headings. No new title, bonus
// value or story is inferred from an emote. Source and open choices travel
// with each block, including the deliberately related jump pair.
import {start,pt} from './block.js';
const site=(id,x,h,z,w,d,c,t=59)=>pt(id,x,h,z,w,d,c,t);
const build=(ctx,n,title,material,known,open,parent=null)=>start(n,ctx,{
 title,material,known,open,source:'manuscript / geography proposed',parent
});

function payload(ctx){
 const b=build(ctx,41,'Low freight yard','copper','Farmball and ARM.',
  'No course shape or challenge survives. Two ways through an open loading shed are proposed.');
 b.path('unload',[
  site('sorting',-4630,96,-1420,748,650,'steel'),site('down',-2630,-108,-1420,541,817,'slate'),
  site('east-door',-1000,-208,-970,746,571,'oak'),site('inside',-1000,-208,2200,563,443,'oak'),
  site('switch',980,-114,2050,643,603,'sand'),site('scale',2650,110,1260,870,774,'steel'),
  site('dispatch',4560,318,140,754,671,'cream')],{width:i=>[0,421,276,303,210,350,315][i]});
 b.path('overhead',['down',site('hook',-2680,234,-360,469,409,'brick'),
  site('beam',-2520,830,1700,478,364,'sun'),site('hoist',225,853,2740,363,363,'amber'),
  site('cattle',2450,638,2460,451,410,'copper'),'scale'],{role:'skill',width:128,steps:{1:'jump'}});
 b.box('tin',-1000,448,120,1780,3510,83,'navy','roof');
 for(let i=0;i<5;i++)for(const d of [-1,1]){
  b.box('post-'+i+(d===1?'a':'b'),-1000+775*d,369,-1450+i*770,104,136,825,'brick');
  b.box('box-'+i+(d===1?'a':'b'),-1000+502*d,175+i%3*54,-1270+i*548,289,457,389+i%3*54,'oak');
 }
 b.arch('weigh','scale','x',700,490,71,'steel');
 b.endpoint='dispatch';
}
function foothill(ctx){
 const b=build(ctx,45,'Steps around the spring','stone','Football specializes in hurdling stairs.',
  'The landing count, spring and outside scramble are proposed.');
 const rows=[site('ford',-2340,15,2150,686,497,'sand')];
 for(let i=0;i<7;i++)rows.push(site('step-'+i,-2300,96+i*90,1570-i*406,581-i*27,338,'stone',306));
 rows.push(site('vista',-2240,722,-1680,773,676,'olive'));
 for(let i=0;i<6;i++)rows.push(site('cut-'+i,-1490+i*486,775+96*i,-1770-i*68,341,460-i*18,i%2?'sand':'cream',420));
 rows.push(site('ledge',1740,1400,-2050,763,653,'olive'),site('high-garden',2670,1530,-780,746,872,'leaf'));
 b.path('stairs',rows,{step:'jump',steps:{16:'walk'},width:363});
 b.path('outside',['step-3',site('source',-1350,478,370,517,402,'tide'),
  site('toe',-662,671,319,317,326,'stone'),site('rim',91,913,151,277,290,'olive'),
  site('face',800,1108,-230,291,278,'stone'),site('fern',1596,1280,-371,395,308,'moss'),
  'high-garden'],{step:'jump',role:'skill'});
 b.box('pool',-168,112,-412,2970,1820,342,'tide','pool');
 for(const [i,x]of [-1790,-1170,-310,810,1540].entries()){
  b.box('rim-rock-'+i,x,250+i*122,-1128,395,284,841,'slate');
 }
 b.path('from-pool',[b.ground('pool-tip',-633,112,3,b.id+'-pool',170,180),'source'],{role:'recovery',step:'jump'});
 b.endpoint='spring-view';
}
function mega(ctx){
 const b=build(ctx,49,'Glide over the cut','sky','Fly Ball specializes in long airtime.',
  'The canyon and direction of glide are proposals. Native Gravy can use the intermediate landing.');
 b.path('glide',[site('cliff',-4340,1760,700,800,659,'ice'),site('prow',-3000,1970,-220,470,530,'sky'),
  site('fin',-2290,1890,-740,231,255,'snow'),site('saddle',-1550,1620,-1110,523,413,'moss'),
  site('under',-535,1290,-1310,560,401,'spray'),site('spire',390,1260,-1200,347,380,'stone'),
  site('nose',1190,970,-442,413,385,'sun'),site('south',1690,803,403,390,394,'moss'),
  site('alight',2740,430,180,697,559,'snow')],{width:314,steps:{2:'jump',3:'jump',4:'jump',5:'jump',6:'jump',7:'jump',8:'jump'}});
 b.path('sink',[site('basin',-2240,-350,-510,2990,2360,'slate',238),
  site('ledge',-2360,-270,1900,1274,866,'spray'),site('feet',-124,45,2510,1021,970,'moss'),
  site('wash',2780,277,2310,704,608,'moss'),'alight'],{role:'recovery',width:448});
 b.path('second-flight',['saddle',site('look',-1120,1770,-177,343,330,'ice'),
  site('thread',-225,1550,330,291,285,'sky'),site('blue',625,1150,824,358,241,'ice'),'south'],
  {step:'jump',role:'alternative'});
 b.box('under-spire',390,1189,-1200,235,306,1669,'stone');
 b.prism('cliff-face',[[-4900,342],[-4190,432],[-3660,1099],[-4730,1530]],1653,2220,'slate');
 b.endpoint='landing';
}
function jumpball(ctx){
 const b=build(ctx,51,'Split jump valley','jade','Mega Jump remix with higher coin lines favoring Jumpballs.',
  'A steep side ascent keeps the raised rewards visible. Height and quantities are proposed.',49);
 b.path('updraft',[site('jetty',-3860,138,1340,630,642,'sky'),site('bank',-2740,350,680,580,551,'tide'),
  site('west',-2550,670,-246,454,467,'jade'),site('lift',-1960,950,-867,365,410,'spray'),
  site('peak',-1070,1190,-1080,412,385,'cream'),site('high',-307,1310,-614,341,370,'sun'),
  site('tip',31,1610,109,313,329,'sun'),site('rise',651,1810,743,405,468,'spray'),
  site('far',1510,1790,688,335,420,'jade'),site('lip',2190,1560,107,590,445,'sky'),
  site('bay',2450,960,-1370,737,624,'tide')],{step:'jump',steps:{1:'walk',10:'walk'},width:254});
 b.path('low-tide',['bank',site('wash',-2130,74,1930,622,574,'sky'),
  site('flat',284,25,2380,1204,884,'stone'),site('lee',2720,114,2050,797,784,'olive'),
  site('roots',3480,517,1180,724,610,'leaf'),site('wall',3710,886,-922,483,433,'moss'),'bay'],
  {role:'alternative',width:345,tint:'olive'});
 b.coins=['lift','peak','high','tip','rise','far','lip'].map(name=>{
  const {x,y,z,id,support}=b.axis(name);
  return {course:b.id,id:id+'/air',support,value:5,x,y:y-228,z,airborne:true};
 });
 b.endpoint='jump-bay';
}
function capitol(ctx){
 const b=build(ctx,66,'Procession to the Capitol','rose','Destination is the Cupcake Capitol.',
  'A long arcade below its gardens and a public square are proposed.');
 b.path('procession',[site('port',-5120,19,2450,811,864,'copper'),site('square',-2430,133,3040,1324,913,'sand'),
  site('arcade',-1140,217,940,621,773,'cream'),site('fountain',-880,239,-1680,819,880,'spray'),
  site('south-face',1700,360,-2180,1061,721,'sand'),site('court',3520,590,-700,761,960,'rose'),
  site('capitol',4410,734,1600,1105,930,'cream')],{width:i=>[0,465,421,334,525,425,499][i]});
 b.path('garden',['square',site('steps',-420,370,2900,660,611,'leaf'),
  site('flower',770,723,1850,606,509,'rose'),site('hedge',1770,953,1540,297,360,'moss'),
  site('window',2840,1130,1640,420,412,'ice'),'capitol'],{role:'skill',width:171,steps:{3:'jump',4:'jump'}});
 for(let i=0;i<8;i++){
  const z=1514-i*397;
  for(const s of [-1,1])b.box('pier-'+i+(s===1?'a':'b'),-1050+s*548,925,z,133,149,1118,i%2?'brick':'clay');
  b.box('arc-'+i,-1050,1042,z,1410,182,126,'rose');
 }
 b.arch('hall','capitol','z',635,698,141,'cream',184,110);
 b.box('lantern',4410,1820,1930,1410,708,246,'rose');
 b.box('roof',4410,2011,1930,749,532,211,'cream');
 b.endpoint='capitol-entry';
}
function dial(ctx){
 const b=build(ctx,72,'Three resonant bays','lilac','Only the name and WHO emote survive.',
  'Three linked caverns with a high route over the center are provisional.');
 b.path('echo',[site('entrance',-4460,115,2950,470,780,'sky'),site('first',-3010,-77,540,853,842,'lilac'),
  site('first-neck',-1680,0,1350,413,363,'slate'),site('second',100,189,1760,1291,1034,'plum'),
  site('second-neck',1650,91,600,345,483,'sky'),site('third',2120,206,-1100,923,918,'lilac'),
  site('balcony',752,514,-2590,815,675,'ice')],{width:i=>[0,317,241,286,221,276,252][i]});
 b.path('dome',['first',site('cove',-2420,190,-165,365,384,'steel'),
  site('box',-1800,550,-659,364,368,'sky'),site('top',-950,785,-941,409,383,'snow'),
  site('spire',-58,768,-1180,387,415,'sky'),site('far',618,590,-1840,378,296,'slate'),'balcony'],
  {step:'jump',role:'secret'});
 for(const [i,k]of ['first','second','third'].entries()){
  const q=b.axis(k),x=q.x-b.origin[0],z=q.z-b.origin[2],h=b.origin[1]-q.y;
  b.box('roof-'+i,x,h+620,z,1590,1330,97,i===1?'rose':'slate','vault');
  for(const s of [-1,1])b.box('wall-'+i+(s<0?'l':'r'),x+s*545,h+563,z+(i===1?470:0),135,218,998,'basalt');
 }
 b.endpoint='balcony';
}
function cruise(ctx){
 const b=build(ctx,77,'Avenue over the lights','navy','Crushball and CRUZIN.',
  'Long straight, two intersecting streets and lower skylight lane are design choices.');
 b.path('avenue',[site('square',-5110,448,-1320,906,922,'navy'),site('span',-2460,559,-1240,903,708,'sky'),
  site('crossover',870,758,-1010,925,742,'violet'),site('east',3480,731,-810,701,711,'navy'),
  site('slope',4480,350,1720,704,652,'plum'),site('lamps',2300,86,2960,1047,905,'navy'),
  site('underpass',830,35,550,680,690,'slate'),site('tunnel',805,30,-2730,654,603,'steel'),
  site('night',-1780,210,-3850,730,760,'lilac')],{width:459});
 b.path('lower',['span',site('exit',-3080,127,710,696,685,'plum'),site('straight',-820,10,885,602,594,'navy'),
  'underpass'],{role:'alternative',width:317,tint:'slate'});
 for(const [i,x]of [-4470,-3280,-1850,-630,2260,3520].entries()){
  const h=966+532*(i%3);
  b.box('house-'+i,x,h,-2080,635,422,h+760,'slate');
  for(let j=0;j<3;j++)b.box('light-'+i+'-'+j,x,h-156-j*283,-1851,415,46,51,i%2?'rose':'lilac');
 }
 b.endpoint='street-end';
}
function ultra(ctx){
 const b=build(ctx,86,'Windward and lee','ice','Cloudball responds to wind, encouraging a separate route. Ultra Ball trades gliding for stats.',
  'Specific downdrafts and the windward line are choices. Stay on the lee platforms to recover.');
 b.path('windward',[site('bench',-2860,761,-1790,688,632,'snow'),site('tooth',-1960,950,-1670,286,332,'ice'),
  site('turn',-1250,1080,-1040,379,307,'steel'),site('flight',-1200,1167,-70,321,397,'snow'),
  site('ledge',-1070,1410,870,304,334,'ice'),site('up',-532,1570,1630,415,468,'sky'),
  site('awning',327,1485,1790,508,405,'snow'),site('draft',945,1540,1160,224,338,'sun'),
  site('spine',1580,1390,550,450,390,'steel'),site('snowfield',2390,1050,128,798,699,'snow')],{step:'jump'});
 b.path('lee',['bench',site('shelter',-2610,125,950,668,735,'slate'),
  site('slope',-1190,10,2760,720,699,'steel'),site('pass',1365,290,2610,686,658,'sky'),
  site('boulder',2750,504,2340,571,597,'ice'),'snowfield'],{role:'recovery',width:300});
 b.volume('wind','crosswind',-995,1400,220,515,622,1140);
 b.volume('updraft','updraft',683,1630,1560,682,573,454);
 b.endpoint='snowfield';
}
export function individual(ctx){
 payload(ctx);foothill(ctx);mega(ctx);jumpball(ctx);capitol(ctx);dial(ctx);cruise(ctx);ultra(ctx);
}
