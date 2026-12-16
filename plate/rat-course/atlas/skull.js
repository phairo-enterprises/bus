import {start,pt} from './block.js';

export function skull(ctx,n=90){
 const alien=n===93;
 const K=start(n,ctx,{title:alien?'Skull Island 2':'Skull Island',material:alien?'plum':'stone',edge:alien?'jade':'sand',
  parent:alien?90:null,format:alien?'switch-route':'race',
  known:alien?'Alien skull. Two eye switches and a brain switch. Finish on top with an approach from behind.':
   'Docks lead into the brain cavity. Shortcuts reach the eye and nose openings.',
  open:'Scale of the head, facial climb, cavity floor and rear ascent. Switch timing and finish authority remain outside the map.'});
 const cheek=alien?2070:1650,outer=cheek+1096,a=alien?'sky':'cream',bone=alien?'jade':'sand';
 const low=[pt('dock',-282,-472,5351,691,1153,'oak',123),pt('jetty',0,-291,3933,442,624,'copper'),
   pt('jaw',0,0,2824,886,741,bone,463),pt('mouth',0,101,1571,829,784,'shadow',156),
   pt('inner',0,236,467,612,521,'slate'),pt('spiral',-1092,542,109,481,561,bone),
   pt('brainstem',-1216,864,-1061,580,377,'lilac'),pt('brain',0,1226,-904,1132,879,'rose',219,alien?'brain-switch':'brain-cavity')];
 const ascent=alien?[pt('nape',695,1421,-1980,634,539,'violet'),
  pt('rear',1351,1750,-3206,538,516,'plum'),pt('ridge',-84,2287,-3811,510,478,a),
  pt('crest',-1354,2860,-2845,455,483,bone),pt('top',-532,3275,-1625,987,835,a,478,'finish-site')]:[];
 K.path('cavity',[...low,...ascent],{width:i=>i<=4?365:i<8?251:225});
 for(const side of [-1,1]){
  const tag=side<0?'left':'right';
  K.path(tag+'-orbit',['jaw',pt('fang-'+tag,side*680,311,2945,278,341,a,742),
    pt('lower-'+tag,side*1317,623,2658,423,337,bone,1041),
    pt('temple-'+tag,side*cheek,938,2403,359,312,bone),
    pt('eye-'+tag,side*cheek,1228,1538,697,582,'shadow',191,alien?'eye-switch':'eye'),
    pt('inside-'+tag,side*cheek,1356,67,590,634,K.edge),'brain'],
    {role:'skill',steps:{1:'jump',2:'jump',3:'jump',4:'jump'},width:191});
  // Frontal openings, cheekbones and the pair of receding temple walls.
  K.box('cheek-'+tag,side*cheek,1228,1617,1467,407,1691,bone);
  K.box('brow-'+tag,side*cheek,alien?3032:2740,1539,2015,683,alien?754:630,a);
  K.box('bridge-'+tag,side*(476+(cheek-476-607)/2),2258,1627,cheek-476-607,439,2712,bone);
  K.box('orbit-'+tag,side*(cheek+865),2274,1559,507,566,2742,bone);
  K.prism('crown-'+tag,[[side*(outer-311),1641],[side*(outer+125),1656],[side*(outer+650),-892],[side*(outer+154),-1237]],
   alien?3204:2661,alien?3701:3210,a);
  K.prism('back-'+tag,[[side*(outer+505),-945],[side*(outer+85),-933],[side*(outer-983),-2312],[side*(outer-695),-2719]],
   2584,2960,bone);
  K.box('molar-'+tag,side*928,190,2666,248,507,661,a);
  if(alien){
   K.prism('flare-'+tag,[[side*(outer-586),1763],[side*outer,1815],[side*(outer+1228),324],[side*(outer+607),-24]],3337,436,'sky');
  }
 }
 K.path('nose',['jaw',pt('tooth',297,377,2337,213,223,bone,231),pt('nose',0,768,1614,611,494,'shadow',116),
   pt('septum',0,996,616,251,254,bone),'brain'],{role:'skill',steps:{1:'jump',2:'jump',3:'jump'},width:171});
 K.box('forehead',0,2846,1518,1433,616,1297,a);
 K.prism('cap',[[-2814,1276],[2814,1276],[2156,-1111],[-2156,-1111]],alien?3031:2782,322,a);
 if(alien){
  K.at('wait','top',296,200,'upper-wait');
  K.void('rear-approach',1274,1867,-2771,933,511,'Clear route behind both temples.');
 }
 K.endpoint=alien?'upper-switch-finish':'brain';
 K.option('eye-spacing',alien?['Flared orbital rims with a western rear landing','Shallow rear turn with the upper landing on the east']:
  ['Paired frontal eyes opening into the cavity','Oblique orbital ramps entering from the temples'],
  alien?'M800 requires two separate eye positions, a brain position and a free waiting space above. The western crest leaves the brain visible from below.':
    'M790 places the shortcuts in the face. A frontal approach exposes both climbs from the docks.',0);
}
