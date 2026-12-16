import {start,pt,circle,ringPt,turn} from './block.js';
import {airMarket,hold,face,midnight} from './air-district.js';
export function flying(ctx,n=52){
 const F=start(n,ctx,{title:n===63?'Sky Market Raceway':n===70?'Hold Please':'Flying Forever',
  material:n===63?'violet':'sky',edge:'cream',parent:n===52?null:52,
  known:n===52?'Long descent. Clean jumps avoid the height recovery sections.':n===63?'Auction House #4 on a Flying Forever remix.':'Flying Forever remix.',
  open:'Actual flight curve, bank placement, market access and refill position.',source:n===52?'manuscript':'parent-template'});
 if(n===63)return airMarket(F);
 if(n===70)return hold(F);
 const a=[],m=1;
 for(let i=0;i<=12;i++){
  const x=-5760+i*934,z=Math.round(m*669*Math.sin(.71*i)),h=1970-279*i;
  a.push(pt('flight-'+i,x,h,z,378,410,i%3?'sky':'ice',74));
 }
 F.path('direct',a,{step:'jump'});
 for(let j=0;j<4;j++){
  const k=j*3, [,x,h,z]=a[k], [,u,v,w]=a[k+3],side=j%2?-1:1;
  F.path('recover-'+j,['flight-'+k,pt('lower-'+j,x+748,h-927,z+side*764,754,692,'steel'),
    pt('uphill-'+j,x+1586,h-411,z+side*1280,540,689,'lilac'),
    pt('knuckle-'+j,u-416,v+198,w+side*801,484,405,'ice'),'flight-'+(k+3)],
    {role:'recovery',width:281,steps:{1:'drop',4:'jump'}});
 }
 F.endpoint='flight-exit';
 F.option('recoveries',['Alternate shoulders every third flight','One long return ridge below the direct route'],'M650 separates uninterrupted flight from easy jumps. Alternating shoulders leave the direct line open.',0);
}
export function omega(ctx){
 const O=start(97,ctx,{title:'Omega Jump',material:'sky',edge:'amber',format:'FFA',
  known:'Main platform, aimed downhill slopes and descending bridges on pillars. Missed transfers require a climb. Bridges are inaccessible from directly below.',
  open:'Transfer count, underside access, coin spacing and recovery cost.'});
 const path=[pt('launch',-5110,1710,-220,733,801,'sky')],steps={};
 for(let i=0;i<5;i++){
  const x=-4220+2010*i,h=990-i*563,z=i%2?408:-214;
  // Keep the first missed landing below the south rim. The street from
  // the prison crosses the old drop line at avatar height.
  path.push(pt('catch-'+i,i?x:-4970,h,i?z:700,435,511,'navy'),pt('lip-'+i,x+1140,h-421,i?z:582,358,451,'steel'));
  steps[2*i+1]=i?'jump':'drop';
 }
 O.path('aim',path,{width:276,steps});
 const line=['launch'];
 for(let i=0;i<5;i++){
  const x=-4230+i*2060,h=1050-i*507,z=1850;
  const k='bridge-'+i;
  line.push(pt(k,x,h,z,635,383,'amber',120,'coin-bridge'));
  O.box('pier-'+i,x,h-119,z,294,257,h+2930,'stone');
 }
 O.path('descending-bridges',line,{role:'collection',width:144});
 O.path('reclimb',[pt('bottom',4620,-2970,-953,828,580,'navy'),pt('low-track',2360,-2210,-2140,578),
   pt('middle',-770,-930,-2520,590),pt('high',-3320,355,-1860,768),'launch'],{role:'recovery',width:282});
 O.endpoint='last-lip';O.option('pillars',['Separate elevated south line','Alternating piers beside the outer launch banks'],'M815 rules out easy entry from below. The southern line starts on the main deck and has no downward connector.',0);
}
export function rice(ctx,n=53){
 const classic=n===53;
 const B=start(n,ctx,{title:n===58?'Smiling Face Mountain':n===78?'After Midnight':'Fried Rice',
  material:n===78?'plum':n===58?'leaf':'cream',edge:'sun',parent:classic?null:53,format:classic?'summit-defense':'remix',
  known:classic?'Four interior approaches feed counterclockwise climbing routes. Two switch paths cross ten layers with late trap holes, narrow rails and a final jump.':'Fried Rice remix.',
  open:'Switch timing and mapping, trap activation, fall transfers and inherited layer sequence.',
  source:classic?'manuscript':'parent-template'});
 if(n===58)return face(B);
 if(n===78)return midnight(B);
 const approach=[];
 for(let i=0;i<4;i++){
  const t=turn(i,4),k='ramp-'+i;
  const [u,v]=circle(0,0,3230,t);
  approach.push(B.pad(k,u,0,v,678,657,'stone',233,'approach'));
  const [x,z]=circle(0,0,3980,t);
  B.box('rim-'+i,x,490,z,i%2?3110:626,i%2?628:3190,1290,'copper');
 }
 B.pad('platform',0,6406,0,1200,1200,'sun',190,'summit');
 for(let i=0;i<2;i++){
  const seq=[approach[2*i]],steps={},tag=i?'b':'a';
  // A half turn per layer places the other route one level directly below.
  for(let j=0;j<10;j++)for(let k=0;k<4;k++){
    const angle=Math.PI*i-turn(4*j+k,8),y=181+j*614+k*151;
    const rad=j===9?1320-k*148:1196+(k%2)*48;
    const w=j===7?143:j>=6?273:j>=3?357:579;
    const key=tag+'-'+(j+1)+'-'+k;
    seq.push(ringPt(key,0,0,rad,angle,y,w,w,k===0?'sun':i?'coral':'sky'));
    if(j>=3&&j<=6&&k===(j%2?2:1)||j===8&&k===1||j===9&&k===3)steps[seq.length-1]='jump';
  }
  seq.push('platform');steps[seq.length-1]='jump';
  const id='climb-'+tag;
  B.path(id,seq,{role:i?'alternative':'primary',width:t=>t<=13?440:t>=29&&t<=32?92:184,steps});
  for(const j of [2,7]){
   const site=tag+'-'+j+'-0';
   B.at('switch-'+tag+'-'+j,site,0,0,'switch');
   B.arch('glass-'+tag+'-'+j,site,'z',491,203,37,'glass');
  }
  B.path('access-'+tag,[approach[2*i+1],tag+'-1-0'],{role:'approach',width:226});
 }
 // Inter-route transfers are proposed contact pairs. No switch or shunt rules are synthesized.
 for(const k of [4,5,6,7,9])for(const t of ['a','b']){
  const edge=k%2?'0':'1';
  B.link('fall-pair',n,t+'-'+k+'-'+edge,(t==='a'?'b':'a')+'-'+(k-1)+'-'+edge,'candidate','Vertical separation of one prior half-turn.');
 }
 B.endpoint='summit-defense';B.option('tower-pitch',['Opposite starts with half-turns per tier','Quarter-turn switchbacks on opposite tower faces'],'M657–659 place two routes in the same tower. Half turns put the other route beneath alternating upper gaps.',0);
}
