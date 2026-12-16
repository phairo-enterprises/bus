import {start,pt} from './block.js';

// Tunnel geometry follows the playable grade. Side walls stop short of junctions.
// The ceiling of the rope chamber leaves open air down to the lower passages.
function passage(b,p,height,side,trim=0){
 const dx=p.maxX-p.minX,dz=p.maxZ-p.minZ;
 const along=('gradeX' in p)||(!('gradeZ' in p)&&(!p.corners?dx>dz:p.corners[0][0]!==p.corners[1][0]));
 const axis=along?0:1;
 const corners=p.corners??[[p.minX,p.minZ],along?[p.maxX,p.minZ]:[p.minX,p.maxZ],[p.maxX,p.maxZ],along?[p.minX,p.maxZ]:[p.maxX,p.minZ]];
 const k=p.id.slice(b.id.length+1);
 const span=Math.abs(corners[0][axis]-corners[1][axis]);
 function shell(suffix,push,a,c,t,h,tint){
  const points=corners.map((q,i)=>{
   const far=i===1||i===2;
   const dest=corners[[1,0,3,2][i]],w=q.slice();
   for(let j=0;j<2;j++)w[j]+=Math.round((dest[j]-q[j])*push/span);
   w[1-axis]+=i<2?a:c;return w;
  });
  const X=points.map(q=>q[0]),Z=points.map(q=>q[1]);
  const grade=p.gradeX??p.gradeZ??0;
  const retreat=Math.round(grade*(push/span));
  b.add(k+'-'+suffix,{floor:p.floor-h+retreat,thickness:t,
   minX:Math.min(...X),maxX:Math.max(...X),minZ:Math.min(...Z),maxZ:Math.max(...Z),corners:points,
   ...(grade?{[along?'gradeX':'gradeZ']:grade-2*retreat}:{})},tint,'tunnel');
 }
 shell('vault',0,-side-47,side+47,45,height+45,'copper');
 const cut=Math.min(Math.floor(span/4),trim);
 for(const d of [-1,1]){
  // A wall is a thin offset strip, independent of plan shear.
  const q=corners[d<0?0:3][1-axis],r=corners[d<0?3:0][1-axis];
  shell(d<0?'left':'right',cut,d<0?-side-47:q-r+side,d<0?q-r-side:side+47,height,height,'oak');
 }
}
export function circus(ctx,n=54){
 const tunnel=n===85;
 const B=start(n,ctx,{title:tunnel?'Ant Farm':'Flea Circus',material:tunnel?'clay':'rose',edge:'sun',parent:tunnel?54:null,
  known:tunnel?'The Flea Circus sequence is enclosed in tunnels.':'Tent, trapeze, rope over maze, two-seat cart, second floor, carnival and wheel beside a castle. A small pool ends the course. Clowntown is Mad House #3.',
  open:'Trapeze, cart and wheel timing. Bypass cost and exact seat location. Tunnel counterparts remain provisional.',
  source:tunnel?'parent-template':'manuscript'});
 const ledge=tunnel?315:181,main=[
  pt('door',-5960,0,0,492,481,'cream'),pt('left-rig',-5300,182,-455,354),
  pt('high-rig',-4600,458,-452,332),pt('bar',-4170,667,46,213,184,'sun'),
  pt('crown',-3500,978,0,357,391,'cream'),pt('rope-in',-2860,951,0,322),
  pt('balance',-1990,986,0,135,108,'amber'),pt('rope-out',-975,947,0,330),
  pt('cart',-121,885,0,498,424,'steel'),pt('floor-two',850,1314,0,501,436,'sun'),
  pt('bailout',1480,1277,-314,373),pt('midway',2240,1098,0,652,568,'cream'),
  pt('wheel-base',3080,1121,31,371),pt('wheel-rise',3541,1543,0,284),
  pt('rim',4150,2010,0,337),pt('diving-side',4742,1681,0,256,246,'amber'),pt('pool',5426,301,0,154,154,'tide',84,'tiny-pool')];
 if(tunnel){
  B.design='Ant Farm • return under the gallery';
  B.source='Tunnel remix • branch-chamber heights and order proposed';
  main.splice(0,2,pt('door',-3670,-189,-3870,698,728,'clay'),pt('first-down',-5770,59,-3000,793,758,'stone'),
   pt('left-rig',-5360,182,-1235,597,568,'slate'));
  main.splice(13,0,pt('burrow',2806,654,2100,517,634,'copper'),
   pt('hospital',3820,813,2240,629,593,'clay'),pt('bend',3330,976,1070,555,450,'copper'));
 }
 B.path('show',main,{width:i=>(tunnel?[7,8]:[6,7]).includes(i)?94:i===(tunnel?10:9)?129:ledge,
   steps:tunnel?{4:'jump',5:'jump',11:'jump',20:'drop'}:{3:'jump',4:'jump',10:'jump',16:'drop'}});
 if(!tunnel){
  const entrance=B.routes[0];
  entrance.role='tent';
  B.path('queue',[pt('fair',-4370,26,3070,971,923,'rose'),pt('circus-gate',-6570,70,2380,678,708,'cream'),
   pt('turnstile',-6790,110,357,457,483,'lilac'),'door'],{role:'entrance',width:320});
  B.arch('front','circus-gate','z',747,1010,110,'cream');
  const line=B.routes[1],sites=[...line.sites,...entrance.sites.slice(1)];
  B.routes.push({id:B.id+'/performance',role:'primary',sites,transitions:[...line.transitions,...entrance.transitions]});
  B.entry=sites[0];B.terminal=sites.at(-1);
 }
 B.at('left-seat','cart',0,-57,'cart-seat');
 B.at('right-seat','cart',0,57,'cart-seat');
 B.at('house-three','floor-two',0,111,'clowntown');
 B.path('maze',['balance',pt('drain',-2144,-240,223,464,529,'slate'),
   pt('box-turn',-2719,-214,565,284),pt('nook',-2600,-174,1381,311),
   pt('blind-turn',-1644,-131,1480,311),pt('short-wall',-1452,-88,549,244),
   pt('outlet',-484,0,611,332),pt('return',157,335,1063,342),'cart'],
    {role:'recovery',steps:{1:'drop'},width:167});
 B.path('pool-miss',['diving-side',pt('return-drain',5240,-146,679,613,552,'stone'),
  pt('outside-wall',4465,-51,1565,587),pt('rear-lane',2807,146,1410,625),
  pt('rear-gate',1114,427,1203,469),'cart'],{role:'recovery',steps:{1:'drop'},width:242});
 // Four branch routes retain four separate entry and return points.
 for(const [i,from,to,x,h,z] of [[1,'door','crown',-5239,413,-2110],[2,'crown','rope-out',-2020,1054,-1275],
    [3,'rope-out','midway',848,1130,-1880],[4,'midway','pool',3890,893,-1540]]){
  B.path('tokens-'+i,[from,pt('coin-path-'+i,x,h,z,455,366,'sun',47,'coin-lane'),to],{width:147,role:'bypass'});
 }
 if(tunnel){
  const links=B.plates.filter(p=>B.roles[p.id]==='link');
  for(const p of links)passage(B,p,350,p.id.includes('show')?213:141,81);
  // Connect the tubes with real caverns above bends, turns and drops.
  for(const [i,q] of main.entries()){
   const [key,x,h,z,w,d]=q;
   if(['bar','crown','rim','pool','diving-side','bailout','floor-two'].includes(key))continue;
   B.box('vault-'+i,x,h+681,z,w+316,d+310,122,'copper','ceiling');
  }
  // Larger chambers cover the gaps at the bar, bailout and pool.
  for(const [key,x,h,z,w,d,t] of [
   ['trapeze',-4102,1872,-77,1259,1780,113],['drop',5170,2471,293,1446,1716,167],
   ['cart-tunnel',1168,2218,-331,1155,1566,167]])B.box(key,x,h,z,w,d,t,'clay','tunnel');
 }else{
  B.arch('tent-entry','door','x',570,754,51,'coral',-26,79);
  for(const d of [-1,1]){
   B.box('awning-'+(d<0?'left':'right'),-4790,1426,975*d,3130,482,97,d<0?'rose':'cream');
   B.box('tower-'+(d<0?'left':'right'),6030,2000,600*d,511,484,2148,'stone');
   B.box('post-'+(d<0?'left':'right'),4150,1945,d*475,117,116,2020,'steel');
  }
  B.box('carnival-wall',6330,1303,0,303,1749,1462,'brick');
  B.arch('second-floor','floor-two','x',817,471,88,'plum',-69,121);
  B.arch('wheel','rim','x',893,346,78,'amber',12,124);
  B.box('axle',4150,1094,0,285,1094,247,'steel');
 }
 B.box('maze-wall',-2002,373,948,84,733,610,tunnel?'copper':'brick');
 B.box('maze-bend',-956,280,1169,811,97,524,tunnel?'copper':'brick');
 B.endpoint='pool';B.option('return',['Lower outer loop to cart platform','Parallel switchback under the wheel to the cart entrance'],
 'M667–668 put a missed rope into the maze and a missed pool back at the madhouse. Separate drains preserve both setbacks.',0);
}
