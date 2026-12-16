import {start,pt} from './block.js';

export function tyranny(ctx){
 const T=start(55,ctx,{title:'Free from Tyranny',material:'navy',edge:'sun',
  known:'Hazardous lower passage. Richer, harder jumps on distant upper maze walls. High finish arc with sloped sides, shrinking flat crown and widening descent.',
  open:'Maze plan, distribution of resources and hazards, slope profile, catch heights.'});
 const path=[
  pt('entry',4420,-549,1880,631),pt('first-turn',2150,-549,1900,519),
  pt('low-tunnel',1951,-549,485,412),pt('under',-1441,-549,401,451),
  pt('stairs',-2016,84,1770,621),pt('wall',-3500,424,1880,515,496,'amber'),
  pt('rich',-3976,515,1123,222,208,'sun'),pt('far',-4072,626,279,214,172,'sun'),
  pt('lip',-4650,736,-470,288,246,'amber'),
  pt('up',-5170,806,-1634,533,556,'steel'),
  pt('wide',-2970,1547,-1634,492,606,'cream'),pt('arch',-235,2100,-1634,361,404,'cream'),
  pt('ridge',1914,1834,-1634,242,150,'cream'),pt('edge',3020,1580,-1634,198,48,'cream'),
  pt('goal',5159,698,-1634,756,866,'sun')];
 T.path('cross',path,{steps:{6:'jump',7:'jump',8:'jump'},width:i=>i>=10?[path[i-1][5],path[i][5]]:218});
 // Continuous lateral faces share both edges of the taper. Sum of the original
 // x and z grades gives the same height at the ends of the flat middle strip.
 for(let i=10;i<=14;i++){
  const p=T.context.pieces.get(T.id+'-cross-link-'+i);
  const front=T.axis(path[i-1][0]),back=T.axis(path[i][0]);
  for(const d of [-1,1]){
   const a=front.z+d*path[i-1][5]/2,b=back.z+d*path[i][5]/2;
   const l=d*531,h=Math.round(381*(b-a)/l);
   const ff=p.floor+Math.round(381*(Math.min(a,a+l,b,b+l)-a)/l);
   T.add('flank-'+(d<0?'left':'right')+'-'+i,{minX:p.minX,maxX:p.maxX,minZ:Math.min(a,b,a+l,b+l),maxZ:Math.max(a,b,a+l,b+l),
    corners:[[p.minX,a],[p.maxX,b],[p.maxX,b+l],[p.minX,a+l]],floor:ff,thickness:37,
    gradeX:p.gradeX-h,gradeZ:Math.round(381*(531+Math.abs(b-a))/l)},'steel','bank');
  }
 }
 T.path('short-wall',['low-tunnel',pt('slope',348,16,1554,477),pt('near-wall',-420,461,1904,426,323,'amber'),
   pt('corner',-1146,505,1300,322,278,'amber'),pt('last-wall',-1834,581,318,336),
   pt('inner',-2948,650,-216,438),'lip'],{width:178,role:'alternative',steps:{3:'jump'}});
 for(const [i,t,x,h,j]of [[1,'wide',-2480,703,'arch'],[2,'arch',248,1035,'ridge'],[3,'ridge',2610,884,'edge']]){
  T.path('catch-'+i,[t,pt('shelf-'+i,x,h,-2657,735,494,'moss'),
   pt('return-'+i,i===1?-235:x+797,h+406,-3269,483,416,'leaf'),j],{role:'recovery',width:218,steps:{1:'drop'}});
 }
 for(const [i,x,z,w,d,h]of [[1,3010,815,259,1670,401],[2,1010,169,2730,138,469],[3,-2633,1069,706,127,318],[4,-1543,2216,1573,141,390],[5,-3400,715,128,1554,532],[6,-4836,968,120,3031,625]]){
  T.box('maze-'+i,x,h,z,w,d,h+681,'slate','maze-wall');
 }
 T.endpoint='descent';T.option('arc',['Traverse eastward over the long maze wall','Traverse southward over the short walls, turning at the first catch'],
 'M675–678 put the richer wall away from the finish. The eastward arc puts the difficult jumps beyond the western turn.',0);
}

// M681 describes six transfers. M682–690 describe eight numbered forms.
// The tail occupies a separate removable pair of towers. No cannon or reward logic.
import {unprepared} from './outer-hubs.js';
export function longshot(ctx,n=56){
 const arena=n===95;
 const L=start(n,ctx,{title:arena?'Unprepared':'Longshot',material:arena?'slate':'tide',edge:'sun',
  format:arena?'deathmatch':'race',parent:arena?56:null,source:arena?'parent-template':'manuscript',
  known:arena?'Deathmatch using Longshot geometry.':'Launch hill, airborne cups over a return maze, bailout tubes, late towers with descending backs.',
  open:'Six summary jumps versus eight detailed shapes. Tube destinations, wall-run authority, cannon outcomes and arena conversion.'});
 if(arena)return unprepared(L);
 const p=[pt('start',-6950,-1071,-3150,659,690,'stone'),
   pt('climb',-6090,-111,-1020,454,487,'steel'),pt('launch',-5050,693,0,471,490,'sun')];
 const crown=[487,542,398,370,405,529,812,840],cuts={},x=i=>-4170+(i-1)*1260;
 for(let i=1;i<=8;i++){
  const z=0,h=crown[i-1],wide=i===3||i===4;
  const a=x(i),rim=i>6?h-300:h+(i===5?43:154);
  cuts[p.length]='jump';
  p.push(pt('bowl-'+i,a,h,z,arena?364:285,wide?1296:i<3?306:i===6?665:478,i>6?'stone':'sky',i>6?1510:94,i>6?'tower':'cup'));
  p.push(pt('rim-'+i,a+514,rim,z,178,i<3?152:wide?604:313,i===5?'cream':'sun',71,'lip'));
 }
 p.push(pt('landing',x(8)+1310,128,0,641,848,'amber'));cuts[p.length-1]='jump';
 L.path('suspended',p,{steps:cuts,width:i=>i===8?[1260,519]:i===10?[249,162]:i===4?149:i>14?255:203});
 L.path('return',[pt('walkback',6061,-1742,1474,566,804,'slate'),pt('east',4050,-1706,1303,557),
   pt('fork',3615,-1702,2520,534),pt('pocket',1250,-1699,2607,428),
   pt('under',932,-1691,654,468),pt('crook',-710,-1660,579,419),
   pt('far',-1035,-1649,2144,483),pt('turn',-3438,-1525,2323,477),
   pt('west',-4140,-1395,1154,417),'start'],{role:'recovery',width:315});
 L.path('miss',['landing','walkback'],{role:'recovery',step:'drop'});
 for(const [k,X,Z,w,d] of [['a',4575,2350,202,1477],['b',2386,1689,1881,211],
   ['c',-117,1988,153,1761],['d',-2334,1222,1486,183],['e',-4212,2323,199,1157]]){
  L.box('wall-'+k,X,-991,Z,w,d,847,'basalt','maze-wall');
 }
 for(const i of [1,2]){
  const a=x(i),h=crown[i-1];
  for(const d of [-1,1]){
   const side=d<0?'west-':'east-',label=side+i;
   L.path('cup-'+label,['bowl-'+i,pt('cup-'+label,a,h+59,521*d,312,d<0?388:576,'ice'),
    pt('flare-'+label,a+524,h+(d<0?153:110),(d<0?699:562)*d,179,d<0?299:708,'sky')],
    {width:d<0?212:292,role:'cup'});
  }
 }
 // Four outward ramps including the inner left bailout.
 for(let i=0;i<4;i++){
  const offset=2*i-3;
  L.at('launch-'+i,'bowl-4',0,offset*166,'ramp-base');
  const pos='extension-'+i;
  if(i===1||i===2)continue;
  L.path(pos,['launch-'+i,pt(pos,x(4)+553,535,offset*364,191,378,'sky')],{width:265,role:'cup'});
 }
 L.path('wall-run',['bowl-6',pt('small',x(6),666,-774,246,214,'coral'),
  pt('wall-edge',x(6)+541,735,-1060,174,124,'amber')],{role:'skill',steps:{1:'jump'},width:78});
 L.box('tall-side',x(6)+277,1176,-1291,998,128,1269,'brick');
 for(const [i,ref,x0,h,z]of [[0,'start',-5896,-868,-889],[2,'cup-east-2',x(2)+69,533,1378],
  [4,'launch-1',x(4)+612,508,-519],[6,'bowl-6',x(6)+33,583,815],[8,'rim-8',x(8)+1057,388,612]]){
  L.path('bailout-'+i,[ref,pt('tube-'+i,x0,h,z,223,252,'sun',92,'cannon-site')],{role:'bailout',width:136});
  L.arch('barrel-'+i,'tube-'+i,i===2||i===6?'z':'x',259,213,81,'steel',66,145);
 }
 L.endpoint=arena?'arena':'far-landing';
 L.option('tail',['Keep detailed seven and eight beyond the sixth rim','Terminate on a landing past six and reserve the towers outside the line'],
 'M681 names six, M688–690 name two towers before the landing. A removable tail preserves the longer sequence without assigning the sixth cannon a result.',0);
}
