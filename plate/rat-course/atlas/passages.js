// Covered shoulders use the existing MAX grade. The roof and side faces
// occupy actual space. Leave the turns open inside, with a solid landing cap.
import {pt} from './block.js';

export function enclose(b,route,{height=606,wall=58,roof=92,color='basalt',sideColor='slate',ends=true}={}){
 const parts=new Set();
 for(const edge of route.transitions)if(edge.mode==='walk')parts.add(edge.via);
 for(const q of route.sites.slice(ends?0:1,ends?undefined:-1))parts.add(b.context.sites.get(q).support);
 for(const id of parts){
  const p=b.context.pieces.get(id);
  if(!p||p.region!==b.id)continue;
  const name='ceiling-'+id.slice(8);
  if(b.roles[b.id+'-'+name])continue;
  const {minX,maxX,minZ,maxZ,corners,gradeX,gradeZ,floor}=p;
  const slab={minX,maxX,minZ,maxZ,...(corners?{corners}:{}),...(gradeX?{gradeX}:{}),...(gradeZ?{gradeZ}:{})};
  b.add(name,{...slab,floor:floor-height-roof,thickness:roof},color,'ceiling');
  if(b.roles[id]!=='link')continue;
  const x=gradeX?true:gradeZ?false:corners?corners[0][0]!==corners[1][0]:maxX-minX>=maxZ-minZ;
  const shape=corners??(x?[[minX,minZ],[maxX,minZ],[maxX,maxZ],[minX,maxZ]]:
   [[minX,minZ],[minX,maxZ],[maxX,maxZ],[maxX,minZ]]);
  for(const d of [-1,1]){
   const a=shape[d===1?3:0],q=shape[d===1?2:1];
   const shift=([a,b])=>[a+(x?0:d*wall),b+(x?d*wall:0)];
   const boundary=[a,q,shift(q),shift(a)];
   const xx=boundary.map(v=>v[0]),zz=boundary.map(v=>v[1]);
   b.add('face-'+id.slice(8)+(d===1?'-outer':'-inner'),
    {...slab,minX:Math.min(...xx),maxX:Math.max(...xx),minZ:Math.min(...zz),maxZ:Math.max(...zz),
     corners:boundary,floor:floor-height-roof,thickness:height+roof+34},sideColor,'wall');
  }
 }
}

function through(T,a,b){
 T.routes.push({id:T.id+'/tunnels',role:'primary',sites:[...a.sites,...b.sites.slice(1)],transitions:[...a.transitions,...b.transitions]});
 T.entry=a.sites[0];T.terminal=b.sites.at(-1);T.endpoint='outer-lip';
 T.source='Correlating Misguides remix • passage and exits proposed';
}
export function spiralSplit(T){
 T.design='All for What? • two levels of an open spiral';
 T.pad('split',-1600,0,3600,868,834,'copper');
 T.pad('confluence',860,187,466,710,789,'sun');
 T.path('inner',['split',pt('inlet',-3460,214,2380,646,700),pt('turn',-3910,518,361,662,681),
  pt('north',-2480,780,-1460,541,744),pt('east',-818,1064,-1140,547,623),
  pt('well',-650,1330,717,682,740),pt('spout',-2364,1560,1148,715,709),
  pt('exit',-1748,570,-364,668,616),'confluence'],{role:'tube',width:376});
 enclose(T,T.routes[0],{height:451,color:'brick',sideColor:'copper',ends:false});
 T.path('outer',['split',pt('outer-inlet',467,-147,3140,735,606,'slate'),
  pt('outer-lip',1631,-104,2370,606,541,'steel'),pt('outer-exit',1045,85,1390,598,440,'slate'),'confluence'],
  {role:'tube',width:226});
 enclose(T,T.routes[1],{height:338,color:'slate',ends:false});
 T.path('crossing',['confluence',pt('roller',2050,685,520,361,340),
  pt('edge',1685,1018,-489,375,305),pt('island',2030,986,-1421,316,328,'sand'),
  pt('grate',1260,720,-1976,314,314,'steel'),pt('terminal',1581,334,-3567,876,583,'sky')],
  {role:'exit',width:222,steps:{3:'jump',4:'jump'}});
 T.path('cut',['north',pt('claw',-1540,958,-2104,222,281,'sky'),pt('slip',-519,1140,-2471,178,214,'sky'),
  pt('finger',407,990,-2217,275,265,'sun'),'grate'],{step:'jump',role:'skill'});
 through(T,T.routes[0],T.routes[2]);
}
export function highCross(T){
 T.design='Lords of Convolution • tube across the return channel';
 T.pad('split',-4040,74,-2970,835,877,'steel');
 T.pad('confluence',371,161,-719,665,791,'sun');
 T.path('inner',['split',pt('tower',-2780,865,-2100,734,661),pt('cross-in',-1680,1321,-720,532,522),
  pt('cross-top',-1645,1236,1680,607,650,'glass'),pt('chute',-143,738,2390,690,621),
  pt('sink',721,418,780,522,622),'confluence'],{role:'tube',width:327});
 enclose(T,T.routes[0],{height:410,color:'steel',sideColor:'sky',ends:false});
 T.path('outer',['split',pt('foot',-4270,18,-920,556,544,'slate'),pt('sump',-3950,-350,404,724,656,'navy'),
  pt('canal',-1222,-220,388,717,646,'sky'),'confluence'],{role:'tube',width:257});
 enclose(T,T.routes[1],{color:'navy',height:350,ends:false});
 T.path('crossing',['confluence',pt('roller',2050,685,-520,361,340),pt('edge',2460,715,849,401,372,'sky'),
  pt('island',3105,688,1534,242,248,'glass'),pt('outer-lip',3640,634,2440,335,344),
  pt('terminal',2712,323,3790,835,794,'sun')],{role:'exit',width:229,steps:{3:'jump',4:'jump'}});
 T.path('cut',['cross-top',pt('walk-out',-1615,1301,2531,298,320,'steel'),pt('needle',-735,1522,2690,283,224,'steel'),pt('plate',229,1370,2585,176,217,'ice'),
  pt('first-ear',1070,1195,2248,260,217,'sky'),pt('second-ear',1980,920,1880,277,213,'sky'),'island'],{role:'skill',step:'jump',steps:{1:'walk'}});
 through(T,T.routes[0],T.routes[2]);
}
export function elbow(T){
 T.design='Wrong Number • elbow and hidden descent';
 T.pad('split',-4140,59,2540,829,788,'navy');
 T.pad('confluence',-350,810,-2580,572,658,'sand');
 T.path('inner',['split',pt('one',-4810,258,68,617,669,'steel'),pt('two',-4450,481,-1790,618,726),
  pt('three',-3610,716,-3640,608,670,'lilac'),pt('four',-1820,1067,-3180,630,682),'confluence'],{width:354,role:'tube'});
 enclose(T,T.routes[0],{height:397,sideColor:'plum',ends:false});
 T.path('outer',['split',pt('dial-1',-1660,-106,2720,717,745),pt('dial-2',-699,179,1660,555,620),
  pt('dial-3',-1720,276,-440,681,741,'tide'),'confluence'],{width:299,role:'tube'});
 enclose(T,T.routes[1],{height:427,color:'tide',ends:false});
 T.path('crossing',['confluence',pt('roller',1190,1460,-1990,697,568,'sky'),
  pt('edge',1520,1370,-430,461,446,'plum'),pt('island',1162,1190,540,291,217,'glass'),
  pt('outside',1630,1084,1412,392,478,'slate'),pt('inner-edge',3030,862,1569,597,645,'ice'),
  pt('bend',4600,261,543,484,502,'steel'),pt('terminal',6020,24,0,470,554,'sky')],
  {width:231,role:'exit',steps:{3:'jump',4:'jump'}});
 T.path('return',['bend',pt('hidden',4200,-529,-940,748,806,'navy'),pt('subway',1368,-646,-1104,827,629,'plum'),
  pt('rear',-810,-478,-1667,787,623,'navy'),pt('garage',-2580,-366,-664,473,463,'sky'),'dial-3'],
  {width:284,role:'secret'});
 enclose(T,T.routes.at(-1),{height:352,color:'shadow',ends:false});
 through(T,T.routes[0],T.routes[2]);
}
