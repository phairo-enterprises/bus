import {start,pt,circle,turn} from './block.js';
import {updraft,meadowBanks,sawPit} from './ridge-forks.js';

// The title and training models motivate two shoulders. No fixed historical summit count.
export function peaks(ctx,n=2){
 const P=start(n,ctx,{title:'Narrow summit saddles',material:n===2?'stone':'slate',edge:n===2?'snow':'sky',
  known:n===2?'Free-for-all with narrow paths. The archive calls the course Peaks (2x).':'Peaks remix, drafting association.',
  open:'Number and location of crossings, ascent direction and downhill exit.',parent:n===2?null:2,
  format:n===2?'FFA':'remix',source:n===2?'manuscript + practice candidate':'parent-template'});
 if(n===59)return updraft(P);
 const band='ice';
 P.path('ridge',[pt('approach',3800,0,1340,590,610,'slate'),pt('split',2790,188,847,365,350),
  pt('notch',2070,422,-130,221,220),pt('lower-cap',1600,770,-950,315,310,'snow'),
  pt('first-saddle',669,420,-1340,274,290,band),pt('knife',-382,537,-614,188,236),
  pt('corner',-1510,834,-848,271,261),pt('upper-cap',-2110,1192,-344,323,377,'snow'),
  pt('back',-2880,733,640,301,292,band),pt('down',-3770,304,1830,602,598,'slate')],
  {width:i=>[2,3,5,6,7].includes(i)?(n===2?96:113):179});
 P.path('rear-shelf',['split',pt('minor-rock',2210,112,1680,293,325,'basalt'),
  pt('snowline',1050,229,2020,352,358,band),pt('saddle-back',90,337,705,308,303),'knife'],{role:'detour',width:119});
 P.path('jump-cut',['first-saddle',pt('crotch',-82,688,-1545,229,167,band),pt('tooth',-911,727,-1370,183,149,band),'corner'],{step:'jump',role:'skill'});
 for(const [key,x,y,z]of [['lower',1600,770,-950],['upper',-2110,1192,-344]]){
  P.box(key+'-spine',x,y-14,z,246,276,1200,'stone');
  for(let i=0;i<4;i++){
   const [u,v]=circle(x,z,333,turn(i,4)+.32);
   P.prism(key+'-crag-'+i,[[u-246,v-181],[u+61,v-218],[u+197,v+171],[u-152,v+225]],
    y-331-i*91,760,'basalt');
  }
 }
 P.endpoint='ridge-terminal';
 P.option('summits',['Two traversable caps and an intervening saddle','One massif with two approaches to the same notch'],'M328–336 specify narrow paths without a summit count. Training uses two high points.',0);
}
export function nuggets(ctx){
 const N=start(3,ctx,{title:'Nugget ascents',material:'sand',edge:'cream',
  known:'Different chains of jumps reach the same summit. An uneven approach can help or hurt.',
  open:'Spacing, elevation, number of routes and exact common top.'});
 N.pad('base',-2910,0,-175,620,640,'copper');
 N.pad('summit',2610,1530,0,612,681,'cream',1810,'summit');
 for(let i=0;i<3;i++){
  const path=['base'],offset=i-1,k=['left','center','right'][i];
  for(let j=1;j<=8;j++){
   const x=-2910+j*610+(j%3===0?63:0),z=Math.round(offset*(492+753*Math.sin(j*Math.PI/9))+151*Math.sin(j*2.1+i));
   const y=171*j+[0,64,-23,38,20,0,-39,81][(j+i)%8];
   const w=offset===0?314:219+(j%3)*35;
   path.push(pt(k+'-'+j,x,y,z,w,w-21,j%3===0?'cream':i===2?'clay':'sand',144+j*56));
   const side=offset||1;
   N.prism(k+'-facet-'+j,[[x-w/2,z-45],[x+29,z-98],[x+208,z+67],[x-16,z+112]],y-96,y+280,'copper');
  }
  N.path(k,path.concat('summit'),{role:i===1?'primary':'skill',step:'jump'});
 }
 N.endpoint='summit';N.option('nuggets',['Stepped inner crown with two outer chains','Higher western sweep with a low final hop'],'M342 requires different lines to one top. The central landing run allows shorter lateral changes.',0);
}

export function ravine(ctx,n=6){
 const R=start(n,ctx,{title:n===60?'Collectors in the ravine':'Opposed slopes',material:n===57?'olive':'clay',edge:'sun',parent:n===6?null:6,
  known:n===6?'A sustained steep track for wall contact.':n===57?'Named slanted remix.':'Blade and collector positions on a Ripsaw Ravine remix.',
  open:'Pitch sequence, wall contact response and exact ledge rhythm.',source:n===6?'manuscript':'parent-template'});
 if(n===57)return meadowBanks(R);
 if(n===60)return sawPit(R);
 const slope=1;
 const seq=[];
 for(let i=0;i<10;i++){
  const x=-3160+i*704,z=slope*(i%2?208:-208),alt=i%2;
  const y=alt?1120+(i%4)*67:60+(i%3)*78;
  seq.push(pt('wall-'+i,x,y,z,i===0||i===9?277:167,228,alt?'sand':'slate',141));
  R.box('rib-'+i,x,y-116,z,154,190,1410,'basalt');
  R.prism('bank-'+i,[[x-310,z+(alt?451:-1204)],[x+110,z+(alt?330:-1090)],
   [x+340,z+(alt?970:-498)],[x-305,z+(alt?1050:-369)]],y+195,1820,alt?'clay':'slate');

 }
 R.path('ravine',seq,{width:148});
 R.endpoint='rim-end';R.option('tilt',['Steep transverse zigzag','Long alternating side slopes'],'The track must resist sustained flat travel. The transverse version provides separate opposite faces with short crests.',0);
}
