import {start,pt} from './block.js';
import {caldera,hollow} from './ridge-forks.js';
// Ascent comparators are relative to the saddle below each hill. The fourth
// straight is a shared surface on 38 only, never an inherited circuit crossing.
export function hills(ctx,n=38){
 const original=n===38;
 const H=start(n,ctx,{title:original?'Four summits and the straight':'Four summit family',material:n===44?'brick':n===68?'plum':'moss',edge:'cream',parent:original?null:38,
  known:original?'Four compulsory summits. First overhang, three approaches to the second, reorderable cruxes on the third, shared final ascent.':'Freaks of the Hills ancestry only.',
  open:original?'Obstacle sizes and ordering beyond the named cruxes.':'Number of retained ascents, overhangs and height changes.',source:original?'manuscript':'parent-template'});
 if(n===44)return caldera(H);
 if(n===68)return hollow(H);
 const mat=H.material,a=1;
 const knot=(name,x,h,z,w=490,d=w,t=mat)=>pt(name,x*a,h*a,z*a,w*a,d*a,t,72,'hill');
 H.path('summits',[
   knot('foot',-16500,0,910,660),knot('first-face',-15000,320,1040),knot('summit-1',-14620,550,837,322,370,'cream'),
   knot('saddle-1',-13350,0,745),knot('left-1',-12670,265,-472),knot('left-2',-11790,651,-706),
   knot('first-crux',-11020,908,-531,414),knot('summit-2',-10650,1100,-126,444,416,'cream'),
   knot('saddle-2',-9380,0,-121,560),knot('hub',-7750,985,516,942,771),
   knot('north-test',-7690,1510,-1480,553),knot('east-test',-5680,1972,140,528),
   knot('south-test',-7050,2290,2040,499),knot('upper-catch',-4830,2740,2310,506),
   knot('major-crux',-3700,3060,1430,426),knot('summit-3',-3340,3300,1730,350,338,'cream'),
   knot('ridge-back',-2250,1750,4200,522),knot('fourth-base',0,0,4900,840,780,'olive'),
   knot('fourth-crux',-1190,1860,1280,380),knot('shoulder',-1290,4080,-3330,336),
   knot('summit-4',0,4480,-4300,730,792,'cream')],{width:Math.round(230*a),steps:{2:'jump',7:'jump',15:'jump'}});
 H.endpoint='fourth-summit';
 for(const [k,z] of [['middle',801],['outer',1990]]){
  H.path(k+'-option',['saddle-1',knot(k+'-1',-12600,286,z,401),knot(k+'-2',-11730,644,z+240,382),
    knot(k+'-crux',k==='middle'?-11000:-10316,970,z*.48,312),'summit-2'],{role:'alternative',width:Math.round(177*a)});
 }
 // Three independent return spokes allow a different challenge order.
 H.path('south-link',['hub','south-test'],{width:Math.round(a*201),role:'unordered'});
 H.path('east-link',['hub','east-test'],{width:Math.round(a*190),role:'unordered'});
 H.path('top-link',['east-test','upper-catch'],{width:Math.round(a*168),role:'unordered'});
 H.path('straight',['fourth-base',knot('fourth-run',0,2250,300,680,690,'olive'),'summit-4'],{width:Math.round(438*a),role:original?'world-crossing':'alternative'});
 H.box('first-overhang',-14772*a,528*a,657*a,505*a,256*a,120*a,'stone');
 for(const [k,x,h,z,w,d]of [[1,-14683,460,710,350,326],[2,-10540,978,-203,366,396],[3,-3260,3164,1830,326,320],[4,360,4020,-4030,586,646]]){
  H.box('crag-'+k,x*a,h*a,z*a,w*a,d*a,h*a+140,k%2?'stone':mat);
 }
 if(original)H.link('shared-ascent',87,'fourth-base','foot');
 H.option('third-crux',['Three spokes to a common hub','Three consecutive returns by opposite ridges'],'Three obstacle sections must remain accessible in a different order. The straight is reserved for the original circuit.',0);
}
