// Proposed landforms for five named manuscript remixes. Keep all five
// borrowed street contacts at their previously checked world bearings.
import {pt} from './block.js';

export function updraft(P){
 P.design='Drafting ledge and the blind descent';
 P.source='Peaks remix • ledge and return proposed';
 P.path('ridge',[
  pt('approach',2410,307,3280,769,600,'slate'),pt('wind-tail',2510,354,1670,447,467,'ice'),
  pt('cut-line',2320,449,-80,319,521,'ice'),pt('brow',2460,558,-1950,493,459),
  pt('lower-cap',1310,730,-2920,360,381,'snow'),pt('sickle',-510,822,-2538,403,380,'ice'),
  pt('knife',-1270,968,-1610,259,312,'sky'),pt('ice-brow',-3140,1110,-1260,379,449,'snow'),pt('upper-cap',-2110,1192,-344,323,377,'snow'),
  pt('flute',-3430,686,-527,328,395,'lilac'),pt('slide',-4190,187,-1310,493,426,'stone'),
  pt('down',-4760,-336,-2900,820,643,'snow')],{width:i=>i<4?196:i<8?112:[189,287]});
 P.path('jump-cut',['cut-line',pt('window',1370,624,-390,327,367,'ice'),
  pt('icicle',705,705,-1050,207,269,'snow'),pt('hollow',-200,760,-1040,239,215,'ice'),
  pt('gap',-1280,965,-660,248,267,'ice'),'upper-cap'],{role:'skill',step:'jump'});
 P.path('rear-shelf',['brow',pt('scree',3560,59,-2340,667,485,'stone'),
  pt('balcony',3120,348,-3440,389,404,'basalt'),'lower-cap'],{role:'recovery',width:231});
 P.prism('cliff-face',[[1630,570],[1830,1500],[1280,2930],[720,2170]],1285,2420,'stone');
 P.prism('black-cornice',[[-1030,-2150],[-490,-2190],[-750,-1470],[-1180,-1560]],1092,1924,'basalt');
 P.box('mist-basin',-1842,-730,-1753,5370,4404,260,'ice');
 P.path('from-basin',[P.site('toe',P.world(-3690,-730,-2970),P.id+'-mist-basin','recovery'),
  pt('step',-4430,-526,-3720,289,333,'sky'),'down'],{role:'recovery',step:'jump'});
 P.arch('window-jaws','window','x',460,598,80,'slate');
 P.endpoint='cliff-foot';
}
export function meadowBanks(R){
 R.design='Meadow • west bank across a field of dry stone';
 R.source='Ripsaw remix • bank widths and recess proposed';
 R.path('ravine',[
  pt('wall-0',-4570,143,2430,590,496,'olive'),pt('wall-1',-3740,838,1180,447,428,'moss'),
  pt('wall-2',-2620,470,170,308,600,'clay'),pt('wall-3',-1048,1321,-208,167,228,'sand',141),
  pt('grass-finger',192,1472,-1050,464,339,'leaf'),pt('wall-4',1357,520,-1820,904,710,'olive'),
  pt('wall-5',2930,1291,-630,441,652,'moss'),pt('wall-6',3050,456,660,658,348,'sand'),
  pt('wall-7',2400,839,2230,430,428,'olive'),pt('wall-8',1020,184,2580,510,687,'leaf'),
  pt('wall-9',-255,736,3004,757,535,'sun')],{width:i=>i===3||i===4?150:i===6?[498,262]:358});
 R.path('dry-stone',['wall-2',pt('drift',-2580,63,-1120,610,514,'stone'),
  pt('ford',-1510,44,-2020,1159,929,'sand'),pt('reed',-294,153,-2220,382,377,'leaf'),'wall-4'],
  {role:'recovery',width:261});
 R.path('hay-cut',['grass-finger',pt('first-stack',630,1300,-350,282,241,'sun',490),
  pt('second-stack',1350,1150,140,239,204,'sand',618),pt('third-stack',1630,957,948,264,262,'sun',656),
  pt('loft',1760,810,1710,242,260,'oak'),'wall-7'],{role:'skill',step:'jump'});
 R.prism('south-ledge',[[-1730,1790],[-370,1860],[117,2320],[-1320,2520]],859,1600,'moss');
 R.prism('east-ledge',[[3460,-1702],[4170,-2190],[4016,705],[3540,980]],1550,2750,'pine');
 R.arch('loft-door','loft','z',380,520,72,'oak');
 R.endpoint='overlook';
}
export function sawPit(R){
 R.design='Collectors around a ripsaw pit';
 R.source='Ripsaw remix • pit, collector locations and cost triggers proposed';
 R.path('ravine',[pt('wall-0',-4050,48,-1090,739,598,'copper'),
  pt('wall-1',-3200,980,-1607,441,357,'sun'),pt('wall-2',-1780,264,-1040,489,470,'slate'),
  pt('wall-3',-1048,1321,208,167,228,'sand',141),pt('wall-4',-565,486,1710,446,387,'steel'),
  pt('wall-5',1020,1191,2270,478,359,'amber'),pt('wall-6',2500,63,1710,430,629,'slate'),
  pt('wall-7',3120,1080,145,327,343,'sun'),pt('wall-8',2400,205,-1330,643,468,'steel'),
  pt('wall-9',1260,1250,-2480,563,515,'amber')],{width:i=>i===3||i===4?148:[222,311]});
 R.at('garage','wall-0',-193,34,'garage');
 R.arch('garage-door','wall-0','x',514,364,51,'steel',-215);
 for(const j of [1,3,5,7,9]){
  const tag='wall-'+j,q=R.axis(tag);
  R.at('collector-site-'+j,tag,10,72,'collector',{cost:j===5?5:null});
  R.arch('scoop-'+j,tag,j===3||j===7?'z':'x',447,422,86,j===5?'jade':'brick');
  R.box('rim-'+j,q.x-R.origin[0],R.origin[1]-q.y-32,q.z-R.origin[2],128,173,860,'steel');
 }
 R.prism('chute',[[16,-718],[1303,-741],[1707,520],[296,1015]],-200,710,'shadow');
 R.pad('launch',431,685,715,241,265,'jade',549,'catch');
 R.path('flight',['wall-5',pt('coin-throat',725,1020,1520,214,185,'jade'),'launch',
   pt('tooth',-103,921,-165,169,214,'sun'),pt('lip',150,1052,-1100,302,265,'amber'),
   pt('lip-end',803,1168,-1820,199,191,'amber'),'wall-9'],{role:'skill',step:'jump'});
 R.site('pit',R.world(1185,-200,-272),R.id+'-chute','pit');
 R.path('sump',['pit',pt('side-grate',1670,-174,-885,333,337,'steel'),
  pt('catch',2102,-40,-792,316,326,'clay'),'wall-8'],{role:'recovery',step:'jump'});
 R.endpoint='collector-exit';
}
export function caldera(H){
 H.design='Pepperoni Mountain • caldera rim';
 H.source='Four-hill remix • bowl and aperture proposed';
 H.path('summits',[
  pt('foot',-4906,60,920,714,630,'clay'),pt('flue',-3640,482,1840,447,367,'brick'),
  pt('summit-1',-2480,837,2140,434,411,'sand',762),pt('ash',-1250,481,3000,771,846,'stone'),
  pt('summit-2',186,1510,3245,503,512,'coral',1221),pt('flank',2010,859,2150,617,686,'clay'),
  pt('apron',3140,1120,840,627,503,'brick'),pt('summit-3',3550,2121,-780,440,409,'sand',1780),
  pt('wisp',2650,1806,-2370,352,401,'clay'),pt('crack',1480,2460,-3230,416,336,'sun'),
  pt('summit-4',0,2867,-2752,467,507,'cream',72,'hill')],{width:i=>i>7?156:i===3?[202,436]:290});
 H.path('top-link',['summit-2',pt('rib',-382,1730,2430,237,237,'sun'),
  pt('ledge',-894,1906,1635,225,233,'coral'),pt('shard',-950,2104,629,252,286,'clay'),
  pt('neck',-747,2237,-410,247,201,'sun'),pt('teeth',-228,2441,-1205,172,274,'brick'),
  pt('last',-336,2707,-2067,193,201,'clay'),'summit-4'],{role:'skill',step:'jump'});
 H.path('basin',['ash',pt('bowl',-1500,54,1060,985,987,'basalt'),pt('sink',-612,-160,-390,1810,1530,'stone'),
  pt('pool',1075,60,-361,1189,1240,'clay'),pt('fan',1646,375,924,837,712,'coral'),'flank'],{role:'recovery',width:334});
 for(const [i,x,z,h] of [[1,-3100,380,1683],[2,-2360,-1310,1440],[3,2030,-1330,1600],[4,250,1140,796]]){
  H.prism('crag-'+i,[[x-351,z-210],[x+242,z-348],[x+311,z+142],[x-277,z+262]],h,2200,i===2?'copper':'brick');
 }
 H.endpoint='crater-rim';
}
export function hollow(H){
 H.design='The Calling • a gallery into the mesa';
 H.source='Four-hill remix • hanging gallery and open tower proposed';
 H.path('summits',[
  pt('foot',-2580,0,-3110,634,657,'plum'),pt('skyline',-3370,337,-1140,302,465,'violet'),
  pt('summit-1',-2410,891,783,472,460,'lilac',713),pt('scree',-2678,217,2426,445,764,'stone'),
  pt('mouth',-1202,102,2720,815,632,'slate'),pt('gallery',113,-68,2160,1200,522,'navy'),
  pt('well',107,360,658,603,608,'plum'),pt('vault',1520,941,740,700,553,'lilac'),
  pt('summit-2',2310,1590,1883,644,605,'sky',1547),pt('turn',3532,905,3291,651,833,'violet'),
  pt('cord',4506,1808,886,268,312,'sky'),pt('summit-3',3516,2370,-1380,446,523,'lilac',1960),
  pt('horn',2584,2527,-1793,486,408,'plum'),pt('bell-bend',180,2730,-1590,447,360,'lilac'),pt('summit-4',0,2867,-2752,467,507,'cream',72,'hill')],
  {width:i=>[5,6,7].includes(i)?328:i>9?181:245});
 H.path('choir',['summit-1',pt('hang',-1570,1170,613,249,316,'sky'),
  pt('high-vault',-510,1410,472,279,283,'violet'),pt('elbow',396,1668,854,246,318,'sky'),
  pt('frame',1436,1781,1301,244,190,'lilac'),'summit-2'],{role:'skill',step:'jump'});
 H.box('gallery-roof',-223,734,2220,2125,1306,179,'slate');
 H.box('gallery-screen',177,835,3172,1620,111,1090,'stone');
 H.box('gallery-reveal',-971,810,980,224,1600,1269,'violet');
 H.arch('ring','well','z',640,453,78,'lilac',303,172);
 H.arch('bell','horn','x',617,960,95,'violet');
 H.path('hanging',['vault',pt('chime',2225,1334,-314,337,365,'sky'),
  pt('pass',2938,1810,-601,306,378,'violet'),'summit-3'],{role:'detour',width:124});
 H.endpoint='upper-choir';
}
