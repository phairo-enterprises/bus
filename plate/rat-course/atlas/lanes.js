import {start,pt,circle,turn} from './block.js';

export function wheels(ctx){
 const W=start(4,ctx,{title:'Ten lanes, pedestal and aerial ring',material:'clay',edge:'sun',
  known:'A steep start, ten rolling lanes with three to four rises, a garage, narrowing fork, one-way drop and a hanging finish ring without a floor.',
  open:'Boost magnitudes, roller phase, exact drop length and ring dimensions.'});
 W.pad('entry',-6100,0,0,513,534,'stone');
 W.pad('fan',-5470,1840,0,415,3780,'sand',227,'distributor');
 W.pad('garage',317,1660,0,654,3840,'slate',1500,'garage');
 W.path('boost',['entry','fan'],{role:'approach',width:332});
 W.arch('service','garage','x',3910,495,94,'copper',0,206);
 const lanes=[];
 for(let i=0;i<10;i++){
  const z=(i-4.5)*366;
  W.at('lane-'+i+'-start','fan',0,z,'lane');
  W.at('lane-'+i+'-end','garage',0,z,'lane');
  const lane=['lane-'+i+'-start'],count=i%2?4:3;
  for(let j=0;j<count*2;j++){
   const x=-4900+Math.round(4490*j/(2*count-1)),y=1650+((j%2===0)?232+(i%4)*80:-78)+(j%3)*38;
   lane.push(pt('wave-'+i+'-'+j,x,y,z,205,244,i%3===1?'sand':'clay'));
  }
  lane.push('lane-'+i+'-end');
  W.path('roller-'+i,lane,{width:225,role:'lane'});lanes.push(lane.map(p=>Array.isArray(p)?p[0]:p));
 }
 W.path('taper',['garage',pt('throat',2070,1890,0,509,460,'stone')],{width:[855,370],role:'connection'});
 W.path('high',['throat',pt('upper-fork',3020,2300,-715,392,511,'sand'),
   pt('upper-outer',3490,2550,-2790,300,307),pt('upper-end',4920,2690,-941,427,491,'copper'),
   pt('launch',5820,2760,0,354,493,'amber',188,'takeoff')],{width:222,role:'upper'});
 W.path('high-inner',['upper-fork',pt('upper-inner',4500,2560,-920,296,350),'upper-end'],{role:'alternative',width:174});
 W.path('low',['throat',pt('lower-fork',3010,1740,746,481,573,'clay'),pt('drop-top',4020,2200,460,452,522,'clay'),
   pt('drop-base',4120,1420,-205,535,575,'stone'),pt('low-return',5190,2070,566,517,421,'clay'),'launch'],
  {role:'drop',width:205,steps:{3:'drop'}});
 W.path('shadow',['drop-top',pt('elite',4950,2480,563,173,182,'cream'),'launch'],{role:'skill',step:'jump'});
 // Join existing plates by ID for a single continuous race approach without overlapping duplicates.
 const full=['entry','fan',...lanes[4],'garage','throat','upper-fork','upper-outer','upper-end','launch'];
 const steps={};
 for(let j=1;j<full.length;j++){
  const done=W.routes.flatMap(p=>p.transitions).find(q=>q.from===W.axis(full[j-1]).id&&q.to===W.axis(full[j]).id);
  steps[j]={kind:'shared',via:done?.via??W.axis(full[j-1]).support};
 }
 W.path('to-ring',full,{role:'primary',steps});
 // Twelve faceted blocks in a vertical plane. No contact beneath the finish center.
 for(let i=0;i<12;i++){
  const [z,h]=circle(0,3100,336,turn(i,12));
  W.box('ring-'+i,6380,h+73,z,89,147,146,i%2?'amber':'cream','ring');
 }
 W.volume('ring-center','airborne-finish',6380,3100,0,44,218,218);
 W.void('air-gap',6380,2950,0,490,380,'No finish deck. The player must fly through the ring.');
 W.endpoint='airborne-ring';
 W.option('roller-count',['Alternate three and four crests across ten lanes','A uniform three rises before the pedestal'],'M364 permits three or four oscillations. Alternating lengths exposes timing choices from the neighboring lane.',0);
}

export function launchBanks(ctx,n=5){
 const L=start(n,ctx,{title:'Eight descending cannon banks',material:n===5?'lilac':'plum',edge:'amber',parent:n===5?null:5,
  known:n===5?'Eight downhill sections end in cannon choices. A missed skip can drop a racer to a garage.':'Starsparkle Ignition remix. The manuscript lists a platter of twenty cheeses.',
  open:'Cannon direction, target levels and garage recovery controls. No cheese identities or original locations.',
  source:n===5?'manuscript':'parent-template'});
 const travel=[];
 for(let i=0;i<8;i++){
  const x=-6210+1630*i,h=(7-i)*351,z=(n===5?[-100,240,840,1200,650,-265,-1060,-540]:[100,700,2150,3840,4640,3110,1580,79])[i];
  const a='section-'+(i+1),b='bank-'+(i+1);
  travel.push(pt(a,x,h+252,n===82?[100,660,1410,2940,4210,3860,2360,860][i]:z,302,485,'steel'),pt(b,x+912,h,z,433,974,i%2?'violet':'lilac',52,'cannon-bank'));
  for(let j=-1;j<=1;j++){
   // Launcher mouths stop outside the centered contact. No scripted impulse in geometry.
   const p=b+'-'+(j+1);
   L.box(p+'-socket',x+1120,h+33,z+j*320,86,137,87,'sun');
   L.box(p+'-cap',x+1150,h+69,z+j*320,38,101,47,'copper');
  }
 }
 const steps={};for(let j=2;j<16;j+=2)steps[j]={kind:'jump',note:'Native geometry hop. No cannon effect.'};
 L.path('descent',travel,{width:285,steps});
 for(let i=0;i<8;i++){
  for(let j=0;j<3;j++)L.at('launch-'+(i+1)+'-'+(j+1),'bank-'+(i+1),105,(j-1)*320,'cannon-site');
 }
 L.path('recovery',[pt('lower-entry',-1700,-1180,2210,427,476,'navy'),
  pt('garage',-205,-1180,2330,801,814,'steel',54,'garage'),pt('cannon-row',960,-1120,2280,728,833,'sand')],{role:'garage',width:271});
 L.arch('return-gate','garage','x',606,357,54,'amber');
 if(n===82){
  L.design='Dawn fan and the twenty-cheese shelf';
  L.source='Starsparkle remix • twenty historical items, provisional positions';
  L.path('cheese',['bank-2',pt('board',-2740,1018,-1110,689,892,'steel'),
   pt('ledge',-1050,724,-1410,2142,956,'amber',102,'collection'),
   pt('cheese-counter',1790,576,-1300,2332,874,'cream',169,'collection'),
   pt('table',3790,371,-123,909,986,'violet'),'bank-7'],{width:236,role:'collection'});
  for(let i=0;i<20;i++)L.at('cheese-'+(i+1),i<10?'ledge':'cheese-counter',-841+(i%10)*187,
    i%2?-235:235,'platter',{proposed:true});
  L.path('lift',['cannon-row',pt('bottom',2350,-651,2150,651,757,'plum'),
   pt('landing',3960,-240,2630,764,723,'lilac'),'bank-7'],{role:'recovery',width:245});
 }
 L.endpoint='eighth-bank';
 L.option('bank-alignment',['Fanned lateral banks at alternating bends','Stacked pairs on a straight descent'],'Eight sections require more than one launch choice. Lateral lanes preserve visible queues and a central geometry hop.',0);
}
