import {start,pt} from './block.js';

export function circuit(ctx){
 const sky=start(89,ctx,{title:'Sky Prizm Trail',material:'sky',edge:'glass',parent:87,
  known:'Extended smoother high circuit, exposed falls and a physical crossing with End of Worlds.',
  open:'Original radius, contact bearing, height profile and point of access.'});
 const s=(name,x,y,z)=>pt(name,x,y,z,1792,1792,'ice',100,'sky-joint');
 sky.path('halo',[s('prism',171400,13280,0),s('sunrise',182800,14600,150),
   s('east-arc',193000,16400,31700),s('east-turn',181000,19200,103000),
   s('southeast',136000,21400,153400),s('south',8500,23400,179000),
   s('southwest',-124500,21200,153000),s('outer-west',-183000,19800,89400),
   s('west',-194800,21500,-6500),s('west-bank',-173000,21700,-108000),
   s('northwest',-119000,20700,-157000),s('north',-16400,21000,-170500),
   s('northeast',91600,18400,-152000),s('dawn',145600,17800,-109000),
   s('inner-east',157300,14500,-46600),s('inner-bend',158500,13900,0),'prism'],{width:875});
 sky.endpoint='lap-line';sky.link('crosses',87,'prism','prism');
 sky.option('sky-crossing',['East tangent turned inward at the prism','South tangent curved over a broad relay deck'],'M780 and M786 demand a shared contact and an otherwise isolated high route.',0);
 const R=start(87,ctx,{title:'End of Worlds',material:'steel',edge:'sun',
  known:'One circuit traverses the fourth hill, castle perimeter, Sky Prizm Trail and city. Shared contacts can carry racers from other events.',
  open:'Exact circuit order, route lengths, additional crossings, city street and event movement profile.'});
 for(const a of ['west','nw','north'])R.borrow(a,88,a,'castle-crossing');
 for(const a of ['west','center','east'])R.borrow('city-'+a,98,'cross-'+a,'city-crossing');
 R.borrow('prism',89,'prism','sky-crossing');
 for(const [tag,key]of [['foot','fourth-base'],['face','fourth-run'],['crest','summit-4']])R.borrow(tag,38,key,'hill-crossing');
 const p=(name,x,h,z)=>pt(name,x,h,z,1440,1440,'navy',98,'outer-joint');
 const same=via=>({kind:'shared',via});
 R.path('world-loop',[p('entry',-132500,7240,-106000),'west','nw','north',
   p('north-bend',-108000,8640,-130000),p('polar',-22500,9250,-140800),
   p('north-curve',92500,7460,-134400),p('approach',111000,4380,-115330),
   'city-west','city-center','city-east',p('departure',151500,5620,-115330),p('east-turn',171400,7860,-76500),
   'prism',p('ocean',171400,10800,74600),p('south-bend',171400,8350,133000),
   p('south-east',141200,7630,151000),p('southern-run',-75000,7260,151000),
   p('rise-in',-108000,4850,139000),'foot','face','crest',p('upper-bank',-108000,8180,97500),
   p('west-return',-143700,9230,97500),p('west-turn',-151800,8570,38100),
   p('final-run',-151800,8300,-81300),'entry'],
   {width:628,steps:{2:same('rat-088-ramparts-link-1'),3:same('rat-088-ramparts-link-2'),
     9:same('rat-098-north-crossing-link-1'),10:same('rat-098-north-crossing-link-2'),
     20:same('rat-038-straight-link-1'),21:same('rat-038-straight-link-2')}});
 R.endpoint='lap-line';
 R.link('shared-ascent',38,'face','fourth-run');R.link('shared-run',88,'nw','nw');
 R.link('crosses',89,'prism','prism');R.link('shared-road',98,'city-center','cross-center');
 R.option('alignment',['Northwest wall → north bypass → east prism → fourth hill','West wall → wider polar bend → north bypass → east prism → fourth hill'],'M596 and M780 fix four crossings and an uphill approach. A tighter north bend keeps extra road away from the sky circuit.',0);
}
