import {start,pt,circle,turn,ringPt} from './block.js';
import {marketSquare,teamSpiral,prison} from './outer-hubs.js';
function chain(B,label,list){
 const steps=[],sites=[];
 for(const name of list){
  const a=B.routes.find(p=>p.id===B.id+'/'+name);
  if(sites.length&&sites.at(-1)!==a.sites[0])throw Error('Missing shared site '+a.id);
  sites.push(...a.sites.slice(sites.length?1:0));steps.push(...a.transitions);
 }
 B.routes.push({id:B.id+'/'+label,role:'primary',sites,transitions:steps});
 B.entry=sites[0];B.terminal=sites.at(-1);
}
export function spiral(ctx,n=46){
 const classic=n===46;
 const B=start(n,ctx,{title:n===84?'Candy City • Hub 4':n===94?'Death Spiral':'Spiral City',material:n===84?'rose':n===94?'slate':'steel',edge:'sky',parent:classic?null:46,
  known:classic?'Two intertwined ascents, four descending spirals, jungle maze and center activation before the vertical ramp.':
    n===84?'Hub 4 remixes Spiral City. Garage destination unassigned.':'Five-person-team deathmatch on Spiral City geometry.',
  open:'Actual spiral handedness, maze contents, vertical sprint behavior, exits and team placements.',
  source:classic?'manuscript':'parent-template',format:n===84?'hub':n===94?'team-deathmatch':'center-activation'});
 if(n===84)return marketSquare(B);
 if(n===94)return teamSpiral(B);
 for(let k=0;k<2;k++){
  const path=[];
  for(let i=0;i<=16;i++)path.push(ringPt('rise-'+k+'-'+i,0,0,1410,Math.PI*k+turn(i,8),148*i,362,373,k?'lilac':B.material));
  path.push(k?'roof':pt('roof',0,2540,-411,1010,692,'sky',98,'roof'));
  B.path('ascend-'+k,path,{width:213,role:'ascent'});
 }
 B.pad('core',0,-610,0,526,629,'olive',95,'center');
 for(let k=0;k<4;k++){
  const angle=turn(k,4)+Math.PI*.25;
  const descend=['roof',ringPt('crown-'+k,0,0,2670,angle,2730,501,516,'sky')];
  for(let i=0;i<=12;i++){
   const r=4220+Math.round(357*Math.sin(i*Math.PI/4));
   descend.push(ringPt('drop-'+k+'-'+i,0,0,r,angle-turn(i,10),2330-181*i,465,463,i%2?'slate':B.material));
  }
  const e=angle-turn(12,10);
  descend.push(ringPt('maze-'+k+'-outer',0,0,2770,e,-195,614,612,'leaf'),
   ringPt('maze-'+k+'-inner',0,0,1310,e+.54,-481,523,523,'moss'),'core');
  B.path('descend-'+k,descend,{width:j=>j<=2?262:196,role:'descent'});
  const [x,z]=circle(0,0,2180,angle);
  B.box('maze-rib-'+k,x,534,z,391,391,1390,k%2?'pine':'olive');
  const [u,v]=circle(0,0,3170,angle+.78);
  B.box('housing-'+k,u,1080,v,460,478,1840,'slate');
 }
 B.path('vertical',['core',pt('vertical-foot',-460,-531,650,160,172,'amber'),
  pt('highest',501,3270,650,240,224,'sun',145,'goal')],{width:185,role:'ascent'});
 chain(B,'city',['ascend-0','descend-0','vertical']);
 B.endpoint=n===94?'arena-terminal':'summit-after-center';
 if(n===84)B.at('garage-site','maze-3-outer',54,70,'garage-candidate');
 B.option('twin-spirals',['Two intertwined rises with spaced quarter-turn descents','Reverse the two helices and swap maze inlets'],'M623–624 require the center before the final vertical run in the parent. The upper deck must stay outside the final climb.',0);
}
export function volcano(ctx,n=47){
 const R=start(n,ctx,{title:n===47?'Crafting chamber':'Molten Prison • Hub 5',material:'brick',edge:'amber',parent:n===47?null:47,
  known:n===47?'Inner ascent, slower exterior, distant caches and a crafting station under peak drop holes.':'Ten-person relay and an individual competition based on Forged with Intention.',
  open:'Location of original drop holes, competing route order and exact handoffs.',format:n===47?'ascent':'relay-then-individual',source:n===47?'manuscript':'parent-template'});
 if(n===92)return prison(R);
 const inside=[],outside=[];
 for(let i=0;i<=15;i++){
  const angle=turn(i,10),r=2850-66*i;
  inside.push(ringPt('magma-'+i,0,0,r,angle,214*i,401,419,i%3?'brick':'copper'));
  if(i<10){
   const [x,z]=circle(0,0,r+802,angle);
   R.prism('rib-'+i,[[x-315,z-290],[x+194,z-406],[x+355,z+292],[x-337,z+281]],475+183*i,375+186*i,'basalt');
  }
 }
 R.pad('forge',0,3320,0,1270,1350,'sun',178,'crafting-station');
 R.pad('summit',0,4150,1700,681,667,'coral',157,'summit');
 R.path('inside',[...inside,'forge',pt('vent',1230,3730,860,561,511,'clay'),'summit'],{width:217});
 for(let i=1;i<20;i++)outside.push(ringPt('outer-'+i,0,0,4630-26*i,turn(i,12),167*i,524,510,'slate'));
 R.path('outside',['magma-0',...outside,'magma-15'],{role:'detour',width:355});
 R.path('cache',['outer-6',pt('cache',-5900,1020,1190,530,489,'amber'),pt('niche',-5940,1210,-3971,487,502,'sand'),'outer-8'],{role:'detour',width:154});
 // The top lip surrounds two through-holes. The forge below remains the only receiving surface.
 for(const side of [-1,1]){
  R.box('outer-edge-'+side,side*725,4150,0,297,1800,140,'slate');
  R.box('retaining-'+side,0,4150,side*740,1400,341,122,'slate');
  R.void('loot-slot-'+side,side*352,4140,0,322,701,'Open drop to the main crafting slab.');
  R.ground('rim-site-'+side,0,4150,side*740,R.id+'-retaining-'+side,250,264,'loot-drop');
 }
 R.box('central-lip',0,4150,0,159,1302,140,'clay');
 R.path('peak-walk',['summit','rim-site-1'],{role:'approach',width:308});
 R.link(n===47?'remix-parent':'competition-sequence',n===47?92:47,null,null,'authored','No live transition in the map.');
 R.endpoint=n===47?'volcano-summit':'relay-terminal';
 R.option('holes',['Two vertical shafts straddling a spine','Broad slot divided into paired end windows'],'M628 places the station beneath the peak. Vertical holes expose the receiving floor with no hidden intermediary.',0);
}
export function enduranceHill(ctx){
 const G=start(50,ctx,{title:'Endurance Gauntlet',material:'slate',edge:'amber',format:'endurance-FFA',
  known:'Three stacked laps above a repeated cliff, hills, tunnels and a town. Later construction can alter the course.',
  open:'Full race distance, falling penalty, evolving construction and exact return shortcuts.'});
 const route=[];
 for(let i=0;i<3;i++){
  const y=i*1250,k='tier-'+(i+1)+'-';
  for(const [name,x,h,z,w,t] of [['start',-6100,0,0,860,'sun'],['cliff',-6410,243,-3860,434,'clay'],
    ['cut',-3920,453,-5480,457,'copper'],['slant',1470,125,-5110,423,'stone'],
    ['saddle',6010,351,-4020,520,'olive'],['hills',6420,617,-285,710,'leaf'],
    ['tunnel',5020,258,3080,704,'slate'],['town',1060,324,4270,948,'sand'],
    ['return',-2670,651,3660,633,'slate'],['turn',-5350,944,1990,631,'stone']]){
   route.push(pt(k+name,x,y+h,z,w,w,t,134));
  }
 }
 G.path('laps',route,{width:309});
 for(let i=0;i<3;i++){
  const p='tier-'+(i+1)+'-',h=i*1250;
  G.arch(p+'portal',p+'tunnel','x',759,432,69,'stone',-25);
  for(let j=0;j<4;j++)G.box(p+'building-'+j,-760+j*1007,815+h,5120,624,514,713,j%2?'copper':'clay');
  G.box(p+'cliff-face',-6900,h+681,-3300,330,4246,1079,'basalt');
 }
 G.path('recovery',['tier-1-cut',pt('peg-1',-3420,817,-6280,273,283,'sun'),pt('peg-2',-2930,1194,-5790,228),
  pt('peg-3',-3555,1499,-5633,179),'tier-2-cut'],{role:'recovery',step:'jump'});
 G.endpoint='upper-turn';G.option('tier-offset',['Aligned start hill and stacked towns','A slight lateral shift between the upper cliff lanes'],'M638 requires recognizable higher passes. The aligned option retains open air below every outside corner.',0);
}
