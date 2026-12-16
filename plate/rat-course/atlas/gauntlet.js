// Endurance Gauntlet. The manuscript (1978) explicitly asks to recognize
// these same places on three successively higher, precarious passes.
// Local X/Z below are in thousands. Elevations are in native units.
import {mark,connectWalk,primary,streets} from './boulevards.js';
const cliff=[
 ['step-up',-7,716,-17],['tooth',-9,890,-34],['wall',-24,972,-49],
 ['quay',-38,1225,-52],['low-cut',-65,1010,-45],['first-ledge',-81,982,-61],
 ['chimney',-92,1530,-57],['vein',-116,1980,-68],['skirt',-142,1820,-64],
 ['bridge',-168,2480,-84],['blue-corner',-167,2750,-113],['kettle',-185,3020,-126],
 ['dry-falls',-208,2530,-118],['falls-turn',-208,2040,-93],['outer-face',-229,2190,-82],
 ['gully',-254,1920,-96],['gully-floor',-250,1530,-116],['south-spur',-232,2190,-131],
 ['high-notch',-244,3280,-150],['knife',-271,3710,-151],['sun-face',-295,4120,-129],
 ['west-end',-328,4510,-135],['elbow',-352,5060,-156],['high-pass',-353,6100,-188]
];
const inlet=[
 ['blind-turn',-330,6080,-204],['fold',-306,5530,-198],['throat',-282,5110,-222],
 ['shelf',-267,4200,-250],['clapper',-284,3510,-274],['low-wall',-308,3250,-272],
 ['quartz',-320,2730,-253],['ice-basin',-346,2360,-257],['spill',-367,1560,-284],
 ['bell',-354,1160,-318],['inlet',-328,810,-335],['outer-shore',-294,590,-324],
 ['beach',-263,750,-333],['wedge',-247,930,-304],['rockpool',-215,1620,-299],
 ['cape',-202,1900,-276],['neck',-211,2190,-249],['stone-rim',-230,2360,-226],
 ['lip',-216,2030,-199],['reef',-185,1510,-185]
];
const country=[
 ['rise-one',-157,1890,-199],['ridge-one',-133,2460,-221],['valley',-139,1610,-246],
 ['rise-two',-159,2300,-261],['ridge-two',-165,3150,-292],['clear',-141,2250,-312],
 ['paddock',-112,2090,-311],['rise-three',-95,2770,-276],['ridge-three',-66,3250,-264],
 ['tunnel-one',-58,2760,-292],['stair',-64,2470,-320],['tunnel-two',-34,2060,-330],
 ['farm',-7,1660,-303],['orchard',-9,1260,-281],['village',-24,1110,-254],
 ['watermill',-52,820,-231],['barn',-82,1160,-241],['acres',-96,1410,-214],
 ['gate',-87,1680,-187],['millpond',-58,1870,-185],['workshop',-29,1600,-206],
 ['crossroads',2,1330,-203],['borough',19,910,-175]
];
const returnRoad=[
 ['school',1,1200,-145],['church',-32,1450,-141],['ford',-62,1120,-148],
 ['north-station',-98,1610,-153],['ruins',-123,1880,-147],['north-arch',-136,2240,-121],
 ['southern-arch',-122,2070,-100],['caravan',-95,1780,-101],['reservoir',-72,1530,-120],
 ['mill',-53,1230,-107],['graveyard',-45,790,-83],['return-gate',-21,1490,-89],
 ['causeway',3,1260,-111],['viaduct',18,1030,-99],['viaduct-turn',14,830,-74],
 ['foot',7,1080,-51],['chute',12,610,-30],['upper-cut',7,390,-14]
];
export const gauntletChecks=Object.freeze([1,2,3].flatMap(n=>[
 'high-pass','inlet','ridge-three','borough','turn'].map(k=>'tier-'+n+'-'+k)));
const ledges=[...cliff,...inlet,...country,...returnRoad];
const adjustments=[
 {},{'blind-turn':[4,-3,20],'dry-falls':[-2,-6,180],'throat':[3,0,68],gully:[-2,1,170],
  'ridge-one':[2,0,65],'tunnel-two':[-1,4,-90],'north-station':[2,-3,-30]},
 {'dry-falls':[-8,-18,380],'gully':[-7,4,240],'knife':[2,-9,340],'fold':[1,-5,0],
  'blind-turn':[8,-4,40],throat:[6,0,130],clapper:[1,3,30],beach:[-8,-8,20],
  'ridge-one':[3,0,180],'ridge-two':[-5,-1,65],'tunnel-two':[-2,7,-120],
  'farm':[5,0,30],'north-station':[7,-7,-40],church:[7,3,250],'upper-cut':[3,-4,440]}
];

const colors=['clay','stone','copper','slate','sand','basalt','oak','stone'];
function escarpment(b){
 // Broken stone shoulder on the uphill side. Keep the tips clear because
 // later occasional shifts to the cliff edge deliberately expose the drop.
 const mass=(i,j,dx,dz,scale,base,top,shade)=>{
  const [,x,h,z]=cliff[i],[,u,y,v]=cliff[i+1];
  const a=(t,side,depth)=>[Math.round(1000*(x+(u-x)*t+dx*side+dz*depth)),
   Math.round(1000*(z+(v-z)*t+dz*side-dx*depth))];
  const points=[a(base,scale,0),a(top,scale+.19,.12),a(top+.006,scale+1.85,.08),a(base-.015,scale+2.69,0)];
  // Leave the older through race above the first four shoulders.
  const high=h+Math.round((y-h)*(base+top)/2)+(i<=4?1600+shade*54:3100+shade*380);
  b.prism('spine-'+i+'-'+j,points,high,high+1900+shade*130,colors[shade],'stone-wall');
 };
 for(const [i,side] of [[1,-1],[2,-1],[3,1],[4,1],[5,-1],[6,1],[7,1],[8,1],[9,-1],
  [10,-1],[11,1],[12,1],[13,1],[14,-1],[15,-1],[16,-1],[17,1],[18,1],[19,1],[20,1],[21,-1],[22,1]]){
  const [,x,,z]=cliff[i],[,u,,v]=cliff[i+1],len=Math.hypot(u-x,v-z);
  const dx=(v-z)/len*side,dz=(x-u)/len*side;
  const count=Math.ceil(len/5.4);
  for(let j=0;j<count;j++){
   // The emergency winch passes through these two notches in the face.
   if((i===19&&[0,3].includes(j))||(i===18&&[1,2,5].includes(j)))continue;
   const shade=(j*3+i*5)%8;
   mass(i,j,dx,dz,2.48+shade*.106,(j+.23)/count,(j+.93)/count,shade);
  }
 }
}
export function enduranceRoad(ctx){
 const b=ctx.blocks.get(50),nodes=[],widths=new Map(),ink=new Map();
 for(let i=0;i<3;i++){
  const pre='tier-'+(i+1)+'-';
  nodes.push(pre+'start',pre+'cliff',pre+'cut');
  for(const row of ledges){
   const [id,x,h,z]=row,[dx,dz,dh]=adjustments[i][id]??[0,0,0];
   const point=pre+id,stamp=gauntletChecks.includes(point);
   const wide=['gully-floor','step-up','ice-basin','inlet','paddock','acres','village','borough','ford','foot'].includes(id);
   const slim=['knife','elbow','low-wall','bridge','neck','rise-one','ridge-two','mill','chute'].includes(id);
   const w=(wide?[3690,2650,1820]:slim?[1340,920,575]:[2350,1620,957])[i];
   const d=(wide?[2590,1860,1230]:slim?[730,440,246]:[1640,1030,514])[i];
   const color=cliff.includes(row)?slim?'copper':'stone':inlet.includes(row)?wide?'sky':'tide':
    country.includes(row)?id.startsWith('tunnel')?'navy':wide?'leaf':'olive':slim?'clay':'sand';
   nodes.push(mark(point,x+dx,h+i*1250+dh,z+dz,w,stamp?'sun':color,w,stamp?'summit':'ledge'));
   ink.set(point,color);widths.set(point,d);
  }
  for(const id of ['slant','saddle','hills','tunnel','town','return','turn'])nodes.push(pre+id);
 }
 const name=i=>typeof nodes[i]==='string'?nodes[i]:nodes[i][0];
 const route=primary(b,'gauntlet',nodes,{width:i=>widths.get(name(i))??416,tint:i=>ink.get(name(i))??'slate',
  note:'Deliberate recurrence. Three levels of the winding cliff are visible at once, then hills and town.'});
 b.open='Proposed turn order and optional lines. Variable construction, costs of repair and deformation are still open.';
 const {terrace,wall,crown}=streets(b);
 const side=(id,from,to,color,width,rows,role='shortcut')=>connectWalk(b,id,
  [from,...rows.map(([name,x,h,z,w=910])=>mark(name,x,h,z,w,color)),to],{width,role,tint:color});
 side('dry-quarry','tier-1-vein','tier-1-south-spur','copper',431,[
  ['quarry',-148,910,-93],['mine',-167,1200,-150],['cavern',-205,980,-137]]);
 side('fishery','tier-2-inlet','tier-2-neck','ice',319,[
  ['launch',-296,3560,-361],['shoal',-252,4400,-351],['low-reef',-237,4610,-312]]);
 side('toll','tier-3-ridge-three','tier-3-workshop','plum',242,[
  ['toll-gate',-59,6900,-251],['cottage',-52,6910,-211]]);
 side('unload','tier-3-ruins','tier-3-caravan','clay',264,[
  ['dump',-107,5430,-133],['block',-116,4900,-116]]);
 side('town-steps','tier-1-church','tier-2-church','oak',274,[
  ['courtyard',-35,1740,-133],['south-square',-30,2260,-131],['chimney-corner',-30,2550,-137]]);
 side('repair-road','tier-2-gully-floor','tier-3-high-notch','stone',291,[
  ['sling',-264,3440,-120],['bucket',-279,3820,-128],['winch',-284,5010,-171],['shaft',-265,5570,-141]],'recovery');
 side('climb-out','tier-1-low-wall','tier-2-shelf','tide',337,[
  ['scallop',-314,3750,-284],['oyster',-283,4030,-305],['second-shore',-256,5100,-272]],'recovery');
 // A failed cut above the central inlet can pick up the middle deck and
 // leave the third mark behind the rider. The winch permits a return only
 // after going round the first two hundred thousand units or running back.
 side('narrow-road','tier-3-clapper','tier-3-inlet','ice',238,[
  ['fork',-299,5770,-286,664],['shutter',-308,5240,-279,554],['diving',-330,4930,-288,463],['storm',-314,4070,-319,517]]);
 escarpment(b);
 for(const i of [1,2,3]){
  const k='tier-'+i+'-';
  crown(k+'high-pass','z',3110,'amber',825);
  crown(k+'inlet','x',3010,'spray',740);
  crown(k+'ridge-three','x',2570,'leaf',897);
  crown(k+'borough','z',3240,'oak',860);
  crown(k+'watermill','x',2680,'clay',847);
  wall(k+'paddock','x',-1,19400,710,'leaf',3700,1100);
  terrace(k+'village','z',1,5,'brick',[513,645,530,811,620],2960);
  terrace(k+'workshop','x',-1,4,'oak',[560,760,432,692],3250,1620);
  terrace(k+'crossroads','x',-1,4,'copper',[610,702,490],3580);
  terrace(k+'school','z',1,3,'slate',[440,810,490],4510);
  terrace(k+'borough','z',1,9,'oak',[760,640,790,492,845],3930,1760);
  for(const [id,ax,d] of [['tunnel-one','z',9500],['tunnel-two','x',6200]]){
   const site=k+id,p=b.axis(site);
   const x=p.x-b.origin[0],h=b.origin[1]-p.y,z=p.z-b.origin[2];
   const w=ax==='x'?d:9000,l=ax==='x'?9200:d;
   b.box(site+'-cover',x,h+822,z,w,l,186,'basalt','ceiling');
   for(const sign of [-1,1])wall(site,ax,sign,d,760,'stone',ax==='x'?4480:4210,534);
  }
 }
 crown('toll-gate','z',1170,'amber');
 crown('low-reef','z',1640,'ice');
 wall('quarry','z',1,2910,2700,'copper',3290,1300);
 b.option('recover-through',['Climb the winch and reverse at the high notch','Stay on the lower road through the inlet'],
  'Which lead is recoverable depends on the actual landing. No penalty timer applies.',0);
 return route;
}
