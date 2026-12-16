import {start,pt,circle,turn,ringPt} from './block.js';

export function shore(ctx,n=7){
 const more=n===10,r=more?3930:1670,count=more?12:7;
 const B=start(n,ctx,{title:more?'Barge crescent':'Harbor bend',material:'oak',edge:'sun',
  known:more?'A larger harbor crescent with new levels of travel.':'Short beach dash or scaffolding climb.',
  open:more?'Vertical count and route between decks. No transit to Level 7 established.':'Scaffold side and position of the bend.',
  parent:more?7:null});
 const angle=i=>-.12*Math.PI+1.23*Math.PI*i/count;
 const arc=(name,i,h,dr,w,t)=>ringPt(name,0,0,r+dr,angle(i),h,w,w,t);
 const coast=[],raised=[],upper=[];
 for(let i=0;i<=count;i++){
  const [x,z]=circle(0,0,r,angle(i));
  coast.push(arc('quay-'+i,i,i===0||i===count?0:22*(i%3),0,more?485:353,more?'copper':'sand'));
  if(i>0&&i<count){
   const h=420+97*(i%4),d=-632;
   raised.push(arc('scaffold-'+i,i,h,d,more?384:266,i%2?'oak':'clay'));
   const [a,b]=circle(0,0,r+d,angle(i));
   for(const j of [-1,1]){
    const [u,v]=circle(a,b,97*j,angle(i));
    B.box('post-'+i+'-'+j,u,h-18,v,46,49,h+463,'oak');
   }
   if(more){
    const y=h+607;
    upper.push(arc('upper-'+i,i,y,460,318,'steel'));
    const [u,v]=circle(0,0,r+460,angle(i));
    B.box('hull-'+i,u,y-28,v,210,250,y+517,'navy');
   }
  }
  if(i%2===0)B.box('pier-'+i,x,-26,z,305,270,556,'copper');
 }
 if(more){
  coast.splice(10,0,pt('aft',-1830,356,1080,539,578,'copper'),pt('hatch',-966,783,433,676,778,'oak'),
   pt('bow',-1473,1010,-840,580,682,'oak'),pt('winch',-2710,281,-1407,648,630,'copper'));
  B.box('superstructure',-2200,1390,40,1400,885,2086,'navy');
  B.box('bridge',-2040,1580,77,1511,1200,152,'steel');
 }
 B.path('shore',coast,{width:more?322:241});
 if(more)B.path('gangway',['quay-9',pt('davit',-3870,195,1774,325,355,'steel'),'quay-10'],{role:'skill',step:'jump'});
 B.path('scaffold',['quay-0',...raised,'quay-'+count],{role:'alternative',width:more?189:147});
 if(more)B.path('roof-deck',['quay-0',arc('upper-inlet',0,613,1015,470,'steel'),...upper,arc('upper-outlet',count,652,1050,523,'steel'),'quay-'+count],{role:'alternative',width:182});
 B.option('harbor-tiers',more?['Beach, scaffold and high outboard deck','Four decks above a shared quay']:['Inside scaffolding and outer beach','Outer scaffolding and sheltered beach'],
  'M394 and M418 describe a shared shape, independent runs and a larger remix. No inter-race ferry link is established.',0);
 B.endpoint='harbor-end';
}

export function market(ctx){
 const A=start(18,ctx,{title:'Auction House #1',material:'oak',edge:'snow',format:'treasure-bank',
  known:'Snow beyond a dock market, treasure bank and transferable bonuses for Techno Bridge.',
  open:'Dock count, horde locations and banking zone. Reward transfer alone does not establish a bridge.'});
 A.path('exchange',[pt('bank',0,260,0,1100,1020,'copper',91,'auction-bank'),
  pt('pier-head',0,260,-1910,576,676,'oak'),pt('ice-bay',-1280,3,-3020,1180,994,'ice'),
  pt('north-snow',-3560,52,-3550,880,820,'snow'),pt('left-dock',-3070,244,-1710,530,840),
  pt('market-west',-2330,241,260,774,700,'sand'),'bank'],{width:402});
 A.path('east',['bank',pt('auction',1970,360,567,866,710,'clay'),pt('market-east',3470,255,-810,620,620,'sun'),
  pt('long-dock',3150,233,-2860,619,527),pt('east-snow',2140,0,-4200,940,880,'snow'),
  pt('drift',245,105,-3550,705,780,'ice'),'pier-head'],{role:'treasure',width:282});
 for(const label of ['auction','market-east','market-west','bank']){
  const t=A.axis(label),x=t.x-A.origin[0],z=t.z-A.origin[2],h=A.origin[1]-t.y;
  A.box(label+'-cloth',x,h+375,z,837,736,59,label==='bank'?'jade':'snow');
  for(const sign of [-1,1])A.box(label+'-post-'+sign,x+sign*357,h+330,z+288,34,42,330,'copper');
 }
 A.link('reward-transfer',19,'bank',null,'authored','No spatial passage inferred.');
 A.endpoint='treasure-bank';A.option('snow-line',['Pier above branching drifts','Long frozen shoal between parallel piers'],'The snow substitutes for water. Both placements preserve a route from the outer snow to the bank.',0);
}

export function bridge(ctx){
 const T=start(19,ctx,{title:'Two coasts and a shared return bridge',material:'slate',edge:'tide',
  known:'Beach drag, narrow shore, city, canyon turns, second city, two bridge passes around a checkpoint tower and a jump back to the sand.',
  open:'Highway direction, tower height and the street configuration.'});
 T.path('along-coast',[pt('beach',-4970,0,3980,880,827,'sand'),pt('drag',-4750,24,1230,637,572,'sand'),
  pt('headland',-4640,257,-661,489,579,'stone'),pt('city-one',-3040,377,-1710,796,769,'steel'),
  pt('zig',-4720,672,-3510,585,548),pt('zag',-2110,905,-3910),pt('high-turn',-962,1003,-2630,382),
  pt('east-cut',1030,753,-4150,380),pt('city-two',3370,532,-2760,720,750,'steel'),
  pt('coast',4900,246,-920,427),pt('east-head',3120,650,528,723,636,'sky'),
  pt('west-head',-3190,650,528,630,621,'sky'),pt('tower-a',-3370,626,1820,439),
  pt('tower-b',-2150,586,2370,480),pt('tower-c',-1510,650,1270,435),'west-head','east-head',
  pt('lip',4040,541,1990,498,427,'sky'),pt('sand',4240,0,2940,741,695,'sand')],
   {width:i=>i===2?181:i===11?423:290,steps:{16:{kind:'shared',via:'rat-019-along-coast-link-11'},18:'drop'}});
 T.box('checkpoint-tower',-2610,2460,1520,482,461,2640,'tide');
 for(const sign of [-1,1])for(let i=0;i<5;i++){
  T.box('pier-'+sign+'-'+i,sign*(260+497*i),639,528,138,292,890,'navy');
  T.box('city-'+sign+'-'+i,sign*(2370+295*i),1320+100*i,sign>0?-1700:-660,222,433,2010,'navy');
 }
 T.endpoint='beach-landing';T.option('crossing',['One wide reversible bridge','Parallel decks on one bridge'],'M458 returns to the same bridge. The tower lap must rejoin the bridge before the beach jump.',0);
}
