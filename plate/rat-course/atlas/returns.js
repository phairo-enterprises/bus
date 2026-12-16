// Proposed pedestrian approaches discovered while walking backwards from
// the through road. These never satisfy a missing checkpoint by themselves.
// Preserve falls, one-way exits and the primary race silhouette.
import {pt} from './block.js';
export function publicApproaches(ctx){
 const lane={role:'approach',width:211};
 const clock=ctx.blocks.get(15);
 clock.path('sexton',['tomb',pt('chancel',-5530,-541,-1060,512,690,'basalt'),
  pt('vestry',-6110,-242,770,670,651,'stone'),'cemetery'],{...lane,tint:'slate',
   note:'Proposed route. The crypt has a side climb out behind the headstones.'});
 clock.arch('old-door','chancel','z',542,418,54,'stone',405,122);
 const road=ctx.blocks.get(19);
 road.path('esplanade',['sand',pt('sandbar',2660,0,4230,1250,796,'sand'),
  pt('pier',175,36,3610,465,522,'oak'),pt('promenade',-2730,3,4330,1389,609,'sand'),'beach'],
  {...lane,width:i=>i===2?385:i===3?541:656,tint:'sand',
   note:'Below both bridge crossings. The competition jump down to sand stays one-way.'});
 road.box('pier-roof',116,661,3610,926,821,99,'sky');
 for(const x of [-241,450])road.box('stilt-'+(x<0?'west':'east'),x,591,3410,66,69,905,'oak');
 const ramp=ctx.blocks.get(26);
 ramp.path('sunken-bank',['south-end',pt('wash',795,61,2460,589,642,'stone'),
   pt('roundabout',-1370,394,3570,941,658,'coral'),pt('west-rail',-3660,550,2750,414,387,'steel'),
   pt('outside-turn',-5410,303,1630,694,572,'sky'),'start'],
   {...lane,width:179,tint:'sky',note:'Outer bank rises around the three drops without closing a mouth.'});
 ramp.box('old-drain',-470,597,2860,534,953,99,'sky');
 const night=ctx.blocks.get(83);
 night.path('lamplight',['out',pt('viaduct',2326,-301,-3250,703,759,'violet'),
   pt('roadside',1130,60,-4890,446,678,'lilac'),pt('watchman',-271,655,-5880,618,443,'plum'),'start'],
   {...lane,width:291,tint:'navy',note:'The return crosses under the outer bend before climbing past the high lamps.'});
 for(const [x,h,z] of [[1130,60,-4890],[-271,655,-5880]]){
  const k=x>0?'low':'high';
  night.box('light-'+k,x+181,h+559,z-161,43,56,680,'steel');
  night.box('light-cap-'+k,x+164,h+626,z-161,159,116,94,'cream');
 }
 const carbon=ctx.blocks.get(33);
 carbon.path('fern-bed',['gazebo',pt('fern',4680,-578,608,455,634,'olive'),
  pt('bone',3810,-321,1350,493,532,'cream'),'runout'],{...lane,width:135,tint:'moss',
   note:'Clamber up the outer fossil bed to the bridge. The short fall stays open.'});
 carbon.prism('vertebra',[[4250,1210],[4820,1140],[5280,1321],[4820,2010]],37,993,'stone');
 const hill=ctx.blocks.get(38);
 hill.path('around-the-roots',['saddle-2',pt('burrow',-8250,-514,-2550,631,677,'stone'),
   pt('roots',-10650,-420,-3600,812,669,'basalt'),pt('field',-13800,-82,-2990,1030,709,'olive'),
   pt('garden',-16600,0,-1630,559,661,'moss'),'foot'],
   {...lane,width:327,tint:'moss',note:'Footpath around the crags. It never visits the second summit.'});
 hill.box('roof-of-roots',-10860,128,-3520,3240,1945,208,'olive');
 for(const sign of [-1,1])hill.box('root-wall-'+sign,-10860,123,-3520+sign*803,2760,214,925,'oak');
 const city=ctx.blocks.get(40);
 const line=Array.from({length:8},(_,i)=>i);
 city.path('booking-hall',line.flatMap(i=>[0,1,2].map(j=>'rail-'+i+'-'+j+'-sky')),
  {...lane,width:266,tint:'steel',note:'All twenty-four separate starts share a transverse booking hall.'});
 city.path('transfer',line.map(i=>'subway-'+i),{...lane,width:235,tint:'copper',
  note:'All eight subway platforms share an exit after the narrowing race.'});
 city.path('last-train',['subway-7',pt('south-step',7080,-181,4440,578,501,'navy'),
   pt('conductor',5640,314,6040,606,448,'steel'),pt('local',1570,849,5710,970,460,'sun'),
   pt('clock-face',-1630,1320,6240,806,761,'steel'),
   pt('high-rail',-4430,1790,5160,433,639,'ice'),'rail-7-2-sky'],
   {...lane,width:i=>i===4?157:291,tint:'steel',note:'Return from the south subway by the long outside station stair.'});
 city.arch('pedestrian-bridge','local','x',457,492,87,'navy',50,160);
 // The large tower has open air at its edge. The lower approach catches
 // the falling racer directly. No bridging plate over the summit pit.
 ctx.blocks.get(53).path('summit-drop',['platform','ramp-0'],
  {role:'recovery',step:'drop',note:'Aim east over the lower coils onto the first of the four approaches.'});
 const caramel=ctx.blocks.get(65);
 caramel.path('floodway',['apron',pt('undercut',-2740,-717,710,535,617,'tide'),
   pt('pool',-4910,-450,68,614,952,'spray'),'entry'],
   {...lane,width:335,tint:'tide',note:'Below the western digit. The high gap has no tread.'});
 const art=ctx.blocks.get(69);
 art.path('negative-space',['nine-15',pt('press',1980,1109,4950,417,514,'plum'),
   pt('margin',1442,1450,6090,271,427,'lilac'),pt('fold',41,1640,4860,488,501,'sky'),
   'six-3'],{...lane,width:i=>i===3?104:209,tint:'sky',note:'Trace an outer border under the title. Leave the jump open in plan.'});
 ctx.blocks.get(97).path('missed-turn',['lip-4','bottom'],
  {role:'recovery',step:'drop',note:'Catch the bottom beyond the last lip. Use the existing climb. No landing on the descending bridges.'});
}
