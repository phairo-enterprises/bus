// Course X and Z are horizontal pixels. Height increases toward negative Y.
// The original terraces and their saved input path occupy the 48-pixel-wide
// central strip. New land joins that strip at its actual rendered edges.
export const courseHalfWidth=24;
const profiles=new WeakMap();

function course(style,terraces) {
  const plates=terraces.map(([id,minX,maxX,minZ,maxZ,floor,gradeX,color])=>
    ({id,minX,maxX,minZ,maxZ,floor,gradeX,color}));
  return {style,minZ:Math.min(...plates.map(p=>p.minZ)),maxZ:Math.max(...plates.map(p=>p.maxZ)),plates};
}

export function createSafesideDepth(map) {
  const first=map.spawn[1],trail=map.pickup.position[1],high=map.secret[1];
  const terraces=[
    // The north branch climbs away from the clearing to two exposed jumps.
    // Its last ramp returns to the same high shelf that holds the discovery.
    ['fern-bank',108,188,-110,-24,first,0,0x4f735a],
    ['fern-incline',188,342,-101,-51,first,-24,0x587660],
    ['split-root-turn',342,400,-191,-51,first-24,0,0x506954],
    ['canopy-incline',400,540,-180,-122,first-24,-35,0x66886a],
    ['canopy-vista',540,618,-246,-122,409,0,0x77936a],
    ['upper-root-ramp',618,741,-238,-178,409,-31,0x657e58],
    ['upper-root-landing',774,863,-234,-165,360,0,0x70875b],
    ['upper-root-lip',807,856,-165,-125,360,0,0x7c9161],
    ['hanging-ledge',813,862,-99,-56,341,0,0x809767],
    ['high-shelf-ascent',862,932,-96,-57,341,high-341,0x8ca06d],
    ['high-shelf-turn',932,977,-96,-57,high,0,0x8ba36c],
    ['high-shelf-return',932,977,-57,-24,high,0,0x849767],
    // The other side descends to the existing lower trail and its Jump pickup.
    ['clearing-side',66,139,24,111,first,0,0x547361],
    ['ravine-descent',139,286,58,107,first,37,0x566f60],
    ['ravine-turn',286,350,47,175,first+37,0,0x48675b],
    ['ravine-incline',350,480,125,173,first+37,trail-first-37,0x43665a],
    ['low-clearing',480,561,24,178,trail,0,0x4d7062],
    ['lower-lookout',505,570,178,260,trail,0,0x546b55],
    ['stone-root-rise',570,706,212,256,trail,-56,0x62745a],
    ['stone-root-landing',739,797,135,260,452,0,0x65795e],
    ['stone-root-rim',797,898,149,206,452,-27,0x688363],
    ['far-canopy-shoulder',898,969,127,206,425,0,0x738b65],
    ['far-canopy-traverse',969,1115,126,169,425,0,0x6b8462],
    ['far-canopy-return',1080,1140,24,126,425,0,0x668566]
  ];
  return course('canopy',terraces);
}

export function createDoomlandDepth(map) {
  const entrance=map.spawn[1],dash=map.pickup.position[1],bottom=map.platforms[2][1],exit=map.exit[1];
  return course('hollow',[
    // The cut in the north lip descends to the original Dash on its lower
    // landing. The rim above and hollow below reconnect on the opposite bank.
    ['doom-notch',62,124,-101,-24,entrance,0,0x755d61],
    ['doom-cut',124,240,-100,-50,entrance,30,0x865e5a],
    ['doom-cut-turn',240,289,-158,-50,412,0,0x755c64],
    ['doom-cut-descent',289,355,-153,-101,412,dash-412,0x826366],
    ['doom-cut-bench',355,397,-153,-101,dash,0,0x6e5963],
    ['doom-dash-recess',355,388,-101,-24,dash,0,0x77626d],
    ['doom-rim-rise',397,483,-147,-111,dash,413-dash,0x8a6961],
    ['doom-rim-turn',483,555,-223,-111,413,0,0x796370],
    ['doom-rim-climb',555,686,-220,-165,413,-18,0x986f68],
    ['doom-rim-crown',686,759,-234,-160,395,0,0x9c796e],
    ['doom-rim-overlook',716,754,-160,-95,395,0,0xa28376],
    ['doom-rim-descent',759,882,-219,-180,395,39,0x86646a],
    ['doom-rim-fork',882,948,-221,-145,434,0,0x836778],
    ['doom-rim-return',908,948,-145,-92,434,0,0x7e6574],
    ['doom-rim-return-bend',887,955,-92,-55,434,0,0x786370],
    ['doom-rim-return-grade',761,887,-90,-56,bottom,434-bottom,0x6c5868],
    ['doom-rim-return-foot',718,761,-96,-24,bottom,0,0x756170],
    ['doom-rim-crossing',948,1101,-215,-172,434,-29,0x927270],
    ['doom-rim-bridgehead',1101,1164,-215,-123,405,0,0x9a7c75],
    ['doom-rim-bridge',1113,1158,-123,-74,405,0,0x896c6c],
    ['doom-rim-bridge-turn',1113,1164,-74,-33,405,0,0x856575],
    ['doom-rim-final-grade',1164,1240,-74,-42,405,20,0x806675],
    ['doom-upper-bank',1240,1282,-74,-24,425,0,0x8e7078],
    ['doom-inner-access',340,390,24,108,dash,0,0x76606b],
    ['doom-inner-bank',390,510,64,106,dash,480-dash,0x795e63],
    ['doom-inner-turn',510,583,64,189,480,0,0x69555f],
    ['doom-hollow-grade',583,704,128,188,480,26,0x65515d],
    ['doom-hollow-bottom',704,804,112,188,506,0,0x594e60],
    ['doom-hollow-finger',734,798,188,279,506,0,0x685867],
    ['doom-far-bank-ascent',804,950,120,175,506,bottom-506,0x826570],
    ['doom-far-bank',950,1014,78,180,bottom,0,0x826d79],
    ['doom-far-bank-return',915,979,24,78,bottom,0,0x8b7078],
    ['doom-runway-grade',1014,1090,91,152,bottom,442-bottom,0x97736f],
    ['doom-dash-lip',1090,1158,98,150,442,0,0xa67d70],
    ['doom-dash-landing',1220,1294,88,156,454,0,0x946e6d],
    ['doom-exit-ascent',1294,1410,107,146,454,-49,0x94736d],
    ['doom-exit-bend',1410,1470,84,158,405,0,0x9c8171],
    ['doom-exit-ramp-foot',1410,1460,40,84,405,0,0x8c7077],
    ['doom-exit-ramp',1460,1502,40,80,405,exit-405,0x997f75],
    ['doom-exit-rim',1502,1548,24,80,exit,0,0x9a8277]
  ]);
}

export function createSweeperDepth(map) {
  const entrance=map.spawn[1], sweep=map.sweeper.from[1], summit=map.exit[1];
  return course('drill',[
    // The lower switchback joins the near end of the patrolled stair.
    // The opposing switchback starts at its far end; the gap remains open.
    ['drill-foot',86,158,-104,-24,entrance,0,0x687b80],
    ['drill-lower-grade',158,329,-102,-58,entrance,-43,0x708790],
    ['drill-lower-turn',329,394,-198,-58,entrance-43,0,0x78909b],
    ['drill-exposed-grade',394,523,-196,-143,entrance-43,sweep-entrance+43,0x748c98],
    ['drill-approach',523,656,-194,-141,sweep,0,0x81929a],
    ['drill-stair-entry',618,656,-141,-24,sweep,0,0xb18e63],
    ['drill-stair-exit',701,727,24,97,sweep,0,0xb18e63],
    ['drill-upper-grade',727,912,55,97,sweep,-43,0x84939d],
    ['drill-upper-turn',912,979,55,183,sweep-43,0,0x8197a1],
    ['drill-high-grade',979,1138,132,183,sweep-43,-43,0x8095a0],
    ['drill-lookout',1138,1212,122,208,sweep-86,0,0x95a8a9],
    ['drill-summit-grade',1212,1404,133,181,sweep-86,summit-sweep+86,0x92a3a7],
    ['drill-summit-turn',1404,1534,105,187,summit,0,0xa8b2a9],
    ['drill-summit-return',1482,1534,24,105,summit,0,0x9eafad],
    // A missed step off the outside of the approach can land on this chute.
    // Its exposed end falls through the stage's existing Doomland transition.
    ['drill-chute-mouth',523,590,-249,-194,sweep+52,0,0x926957],
    ['drill-chute',323,523,-245,-203,sweep+152,-100,0xa66b51],
    ['drill-chute-lip',261,323,-245,-203,sweep+152,0,0xaa7659]
  ]);
}

export function createSongOfAgesDepth(map) {
  const entrance=map.spawn[1], first=map.platforms[1][1], middle=map.platforms[3][1], top=map.exit[1];
  // Each gallery meets the original stairs at floor height. A player who has
  // yet to acquire Jump can still visit the practice gate or reach Cartown.
  return course('terraces',[
    ['song-entrance',100,174,24,106,entrance,0,0x627f7a],
    ['song-first-ascent',174,291,57,102,entrance,first-entrance,0x75938a],
    ['song-practice-landing',291,370,24,168,first,0,0xa8a17c],
    ['song-gallery-ascent',370,646,117,168,first,middle-first,0x79968e],
    ['song-gallery',646,782,117,178,middle,0,0x8aa69c],
    ['song-middle-landing',732,782,24,117,middle,0,0x92a9a0],
    ['song-far-terrace',732,795,-111,-24,middle,0,0x829e99],
    ['song-far-ascent',795,1000,-107,-57,middle,-23,0x87a19d],
    ['song-overlook',1000,1060,-178,-57,middle-23,0,0x9cb1a8],
    ['song-crest-ascent',1060,1286,-173,-111,middle-23,top-middle+23,0x92a99b],
    ['song-crest',1286,1557,-173,-111,top,0,0xa6b49d],
    ['song-cartown-landing',1499,1557,-111,-24,top,0,0xb5bba1]
  ]);
}

export function createCartownDepth(map) {
  const street=map.spawn[1], trail=map.pickup.position[1], station=map.exit[1];
  // The southern market and the lower service lane meet the original upper
  // and lower landings separately. Crossing above the alley does not take its pickup.
  return course('streets',[
    ['cartown-entry-walk',94,164,24,125,street,0,0xb6ab94],
    ['cartown-market-street',164,448,75,125,street,0,0x7e8284],
    ['cartown-market-front',303,406,24,75,street,0,0xc3966e],
    ['cartown-loading-dock',354,405,-131,-24,street,0,0x9b9889],
    ['cartown-service-grade',405,585,-127,-76,street,trail-street,0x877f74],
    ['cartown-service-turn',585,652,-201,-76,trail,0,0x92816b],
    ['cartown-lower-alley',307,585,-201,-147,trail,0,0x757374],
    ['cartown-trail-entrance',307,342,-147,-24,trail,0,0xb99973],
    ['cartown-station-grade',652,852,-195,-146,trail,street-trail,0x8e8b80],
    ['cartown-crossroads',852,940,-196,-121,street,0,0xb0aa93],
    ['cartown-north-crossing',881,932,-121,-24,street,0,0x969792],
    ['cartown-south-crossing',881,932,24,134,street,0,0x969792],
    ['cartown-terminal-grade',932,1169,86,134,street,station-street,0x888281],
    ['cartown-station-platform',1169,1312,79,145,station,0,0xb29980],
    ['cartown-local-stop',1272,1312,24,79,station,0,0xbdac95],
    ['cartown-terminal-walk',1312,1549,84,137,station,0,0x988e81],
    ['cartown-meadows-gate',1492,1549,24,84,station,0,0xb5ad93]
  ]);
}

export function createMeadowsDepth(map) {
  const clearing=map.spawn[1],hill=map.platforms[3][1],garden=map.exit[1];
  const shelf=hill+23;
  // The rise divides the garden footpath from the open jump to the shortcut.
  // Both paths meet the center terraces at the height of their existing gates.
  return course('meadow',[
    ['meadow-landing-green',24,208,24,174,clearing,0,0x82a271],
    ['meadow-low-walk',208,542,94,170,clearing,0,0x9cae7a],
    ['meadow-lower-path',283,363,24,94,clearing,0,0x7f9c72],
    ['meadow-knoll-grade',542,661,107,166,clearing,hill-clearing,0x9ea875],
    ['meadow-knoll',661,743,24,177,hill,0,0xa4ae77],
    ['meadow-north-ridge',659,733,-193,-24,hill,0,0x95ab79],
    ['meadow-garden-grade',733,890,-185,-78,hill,garden-hill,0x8fa77d],
    ['meadow-north-common',890,1184,-186,-72,garden,0,0x8da883],
    ['meadow-center-path',998,1070,-78,-24,garden,0,0x829b78],
    ['meadow-garden-walk',1184,1582,-181,-84,garden,0,0xb2ad7f],
    ['meadow-garden-gate',1494,1582,-84,-24,garden,0,0xb4b88c],
    ['meadow-outer-grade',743,930,107,158,hill,shelf-hill,0xabba82],
    ['meadow-jump-lip',930,1045,92,164,shelf,0,0xaab17a],
    ['meadow-broken-bank',1092,1195,113,166,shelf,0,0x9f9d70],
    ['meadow-shortcut-grade',1195,1307,114,162,shelf,clearing-shelf,0xb3a177],
    ['meadow-shortcut-turn',1307,1350,24,167,clearing,0,0xb39e78]
  ]);
}

export function createGardenDepth(map) {
  const gate=map.spawn[1],low=map.platforms[1][1],high=map.pickup.position[1],exit=map.exit[1];
  // The northern terraces reach the existing extra jump. The crossing from
  // the third center ledge reaches the orchard without passing the pickup.
  return course('garden',[
    ['garden-entry',87,183,-154,-24,gate,0,0x9aa385],
    ['garden-lower-grade',183,337,-140,-63,gate,low-gate,0x949e78],
    ['garden-west-bed',337,465,-189,-56,low,0,0x799267],
    ['garden-west-gate',338,390,-56,-24,low,0,0xa3a985],
    ['garden-terrace-grade',465,710,-179,-103,low,high-low,0x9aa37b],
    ['garden-herb-bed',710,828,-200,-78,high,0,0x858d69],
    ['garden-middle-crossing',714,775,-78,-24,high,0,0xb3ab89],
    ['garden-high-walk',828,975,-173,-88,high,0,0x9eaa81],
    ['garden-jump-landing',901,966,-88,-24,high,0,0xc2b68a],
    ['garden-south-crossing',702,775,24,127,high,0,0xb2ac8c],
    ['garden-cross-path',775,898,78,127,high,0,0xa0a783],
    ['garden-upper-court',898,967,24,167,high,0,0xa7af84],
    ['garden-orchard-grade',967,1143,78,158,high,low-high,0x9ea576],
    ['garden-orchard-bed',1143,1193,78,224,low,0,0x899672],
    ['garden-east-grade',1193,1324,137,216,low,high-low,0xa1ac7d],
    ['garden-east-turn',1324,1383,79,225,high,0,0xa6ae83],
    ['garden-east-crossing',1324,1375,24,79,high,0,0xb4b391],
    ['garden-final-grade',1383,1525,116,196,high,exit-high,0x9faa80],
    ['garden-hardland-terrace',1525,1608,71,211,exit,0,0xb6b48b],
    ['garden-hardland-gate',1525,1605,24,71,exit,0,0xbeb996]
  ]);
}

export function createHardlandDepth(map) {
  const entrance=map.spawn[1],firstRise=map.platforms[1][1],saddle=map.platforms[3][1];
  const crest=map.platforms[5][1],summit=map.exit[1];
  // Double back above the first ramp, then cross the old staircase at its saddle.
  // The upper trail rejoins the original Empire gate and the campaign exit separately.
  return course('terraces',[
    ['hardland-trailhead',83,151,-124,-24,entrance,0,0x967f75],
    ['hardland-lower-grade',151,394,-116,-66,entrance,firstRise-entrance,0xa18d7d],
    ['hardland-hairpin',394,462,-205,-66,firstRise,0,0xaf9683],
    ['hardland-return-grade',247,394,-205,-157,saddle,firstRise-saddle,0xb8a087],
    ['hardland-upper-turn',185,247,-292,-157,saddle,0,0xa28a7b],
    ['hardland-ridge',247,727,-282,-223,saddle,0,0xad9886],
    ['hardland-saddle',727,804,-291,-24,saddle,0,0xbcaa94],
    ['hardland-south-trail',726,803,24,157,saddle,0,0xae9985],
    ['hardland-high-grade',803,1092,96,153,saddle,crest-saddle,0xb49e88],
    ['hardland-ledge',1092,1185,79,221,crest,0,0xb9a58c],
    ['hardland-crest',1185,1327,159,216,crest,0,0xbca689],
    ['hardland-fork',1327,1382,24,224,crest,0,0xc9af92],
    ['hardland-summit-grade',1382,1508,159,210,crest,summit-crest,0xc1ab8e],
    ['hardland-summit',1508,1573,24,217,summit,0,0xcab99e]
  ]);
}

export function createLacksMomentumDepth(map) {
  const low=map.spawn[1], firstIsland=map.platforms[1][1], high=map.platforms[3][1], pass=map.exit[1];
  // The centerline keeps its original islands. The raised crossing has two
  // open spans; a missed jump lands on the shelf leading to the lower route.
  const shelf=low+48;
  return course('islands',[
    ['momentum-entry',78,176,-126,-24,low,0,0x849ea1],
    ['momentum-first-rise',176,314,-125,-68,low,firstIsland-low,0x8fa4a4],
    ['momentum-first-island',314,378,-202,-24,firstIsland,0,0xafbab4],
    ['momentum-lee-slope',378,494,-195,-134,firstIsland,low-firstIsland,0x869a99],
    ['momentum-crossing',494,568,-208,-24,low,0,0x9aaba6],
    ['momentum-south-shore',492,578,24,217,low,0,0x9fada3],
    ['momentum-upper-grade',578,744,60,118,low,high-low,0x94a6a3],
    ['momentum-west-lip',744,805,60,130,high,0,0xafbfb6],
    ['momentum-skipping-stone',847,980,76,139,high,0,0xa5b4ae],
    ['momentum-east-island',1011,1090,65,144,high,0,0xaec0b9],
    ['momentum-east-neck',1014,1079,24,65,high,0,0xb2c0b4],
    ['momentum-catch-shelf',748,1108,38,252,shelf,0,0x697e80],
    ['momentum-low-descent',578,748,148,217,low,shelf-low,0x859997],
    ['momentum-low-rise',1108,1250,182,245,shelf,low-shelf,0x859e9b],
    ['momentum-low-island',1250,1320,24,248,low,0,0x94aaa1],
    ['momentum-east-grade',1090,1250,74,133,high,low-high,0x9aaba5],
    ['momentum-pass-rise',1320,1446,96,164,low,pass-low,0xa5b2a4],
    ['momentum-pass-landing',1446,1519,24,170,pass,0,0xb7bdac]
  ]);
}

export function createAlrendPassDepth(map) {
  const [foot, lower, upper, crest] = map.platforms.map(platform => platform[1]);
  // Each turn meets the matching elevation on the original ridge. The two crest
  // terraces connect on the south face; the shorter north crossing needs a jump.
  return course('ridge', [
    ['pass-west-trailhead', 92,172,-118,-24, foot,0,0x738972],
    ['pass-west-foothill', 172,294,-115,-58, foot,lower-foot,0x849577],
    ['pass-west-bench', 294,359,-219,-24, lower,0,0x92a183],
    ['pass-north-ascent', 359,506,-210,-150, lower,upper-lower,0x929684],
    ['pass-overlook', 506,556,-217,-24, upper,0,0xa4a894],
    ['pass-summit-ascent', 556,686,-148,-82, upper,crest-upper,0xafae9d],
    ['pass-west-summit', 686,766,-151,-24, crest,0,0xc9c7af],
    ['pass-notch-lip', 766,815,-140,-78, crest,0,0xbab9a4],
    ['pass-east-summit', 860,939,-149,-78, crest,0,0xc4c3ab],
    ['pass-east-summit-turn', 890,939,-78,-24, crest,0,0xd0cbb1],
    ['pass-south-shoulder', 686,760,24,139, crest,0,0xb9b49c],
    ['pass-south-traverse', 760,890,74,128, crest,0,0xbdb69a],
    ['pass-east-shoulder', 890,952,24,142, crest,0,0xc7bfa1],
    ['pass-east-descent', 952,1110,64,132, crest,upper-crest,0xacaa90],
    ['pass-east-bench', 1110,1174,24,224, upper,0,0xa6aa8d],
    ['pass-lee-descent', 1174,1305,155,209, upper,lower-upper,0x959e81],
    ['pass-lower-bench', 1305,1388,24,221, lower,0,0x97a486],
    ['pass-east-foothill', 1388,1490,90,157, lower,foot-lower,0x8f9e7d],
    ['pass-bridge-approach', 1490,1572,24,163, foot,0,0x849578]
  ]);
}

export function createMarkBridgeDepth(map) {
  const deck = map.spawn[1], crown = map.platforms[3][1];
  // Gangways flank the old broken span. The fourth pier is the one place
  // the two walkable halves meet, at the original raised center deck.
  return course('crossing', [
    ['bridge-west-abutment', 72,150,-144,-24, deck,0,0x9a8f7d],
    ['bridge-west-gangway', 150,322,-136,-88, deck,0,0xb0906b],
    ['bridge-west-pier', 322,391,-151,-24, deck,0,0x8e8c82],
    ['bridge-north-span', 391,548,-136,-88, deck,0,0xb59a76],
    ['bridge-north-pier', 548,611,-151,-24, deck,0,0x92938a],
    ['bridge-crown-rise', 611,742,-136,-88, deck,crown-deck,0xb69f7e],
    ['bridge-crown-north', 742,814,-149,-24, crown,0,0x98958b],
    ['bridge-crown-south', 742,814,24,149, crown,0,0x98958b],
    ['bridge-crown-descent', 814,950,88,136, crown,deck-crown,0xb69f7e],
    ['bridge-south-pier', 950,1014,24,151, deck,0,0x92938a],
    ['bridge-south-span', 1014,1155,88,136, deck,0,0xb59a76],
    ['bridge-east-pier', 1155,1222,24,151, deck,0,0x8e8c82],
    ['bridge-east-gangway', 1222,1338,88,136, deck,0,0xb0906b],
    ['bridge-shore-pier', 1338,1404,24,151, deck,0,0x92938a],
    ['bridge-shore-gangway', 1404,1523,88,136, deck,0,0xb0906b],
    ['bridge-east-abutment', 1523,1606,24,144, deck,0,0x9a8f7d]
  ]);
}

export function createLostHeartwayDepth(map) {
  const entrance=map.spawn[1], lower=map.platforms[2][1], alcove=map.pickup.position[1];
  // The sunken hall passes the raised reward landing. Both ramps join that
  // landing at its original height, so the player can approach from either end.
  return course('halls',[
    ['heartway-vestibule',     62,150, 24,144, entrance,0,0xa59983],
    ['heartway-west-gallery', 150,336, 78,142, entrance,0,0x9d8c7c],
    ['heartway-west-alcove',  272,336, 24, 78, entrance,0,0xae9b82],
    ['heartway-entry-ramp',   336,432, 78,142, entrance,lower-entrance,0x968176],
    ['heartway-west-junction',432,540, 24,224, lower,0,0x897773],
    ['heartway-lower-hall',   540,1100,160,224, lower,0,0x72696c],
    ['heartway-inner-hall',   540,732, 78,142, lower,0,0x887978],
    ['heartway-low-alcove',   667,732, 24, 78, lower,0,0xa08a7f],
    ['heartway-hall-crossing',667,732,142,160, lower,0,0x918079],
    ['heartway-west-rise',    732,854, 78,142, lower,alcove-lower,0xac917e],
    ['heartway-reward-court', 854,974, 24,142, alcove,0,0xc5ab8a],
    ['heartway-balcony',      974,1100,34, 64, alcove,0,0xb6a084],
    ['heartway-balcony-door',1052,1100,24, 34, alcove,0,0xc5ab8a],
    ['heartway-east-ramp',    974,1100,78,142, alcove,lower-alcove,0xac917e],
    ['heartway-east-junction',1100,1180,78,224, lower,0,0x897773],
    ['heartway-east-gallery',1180,1456,78,142, lower,0,0x978779],
    ['heartway-east-alcove', 1224,1292,24, 78, lower,0,0xb09b81],
    ['heartway-exit-hall',   1456,1570,24,144, map.exit[1],0,0xb39f83],
    // The original Globs sit on the centerline. A short landing beyond each
    // turn lets a player brake after collecting one and enter the hall again.
    ['heartway-entry-recess',   62,150,-66,-24, entrance,0,0xa59983],
    ['heartway-west-recess',   272,336,-66,-24, entrance,0,0xae9b82],
    ['heartway-lower-bay',     456,540,-74,-24, lower,0,0x897773],
    ['heartway-low-recess',    667,732,-66,-24, lower,0,0xa08a7f],
    ['heartway-reward-alcove', 854,974,-92,-24, alcove,0,0xc5ab8a],
    ['heartway-balcony-nook', 1052,1100,-66,-24, alcove,0,0xb6a084],
    ['heartway-east-recess',  1224,1292,-66,-24, lower,0,0xb09b81],
    ['heartway-exit-recess',  1456,1570,-66,-24, map.exit[1],0,0xb39f83]
  ]);
}

function depthProfiles(map) {
  const bounds=new Set([-courseHalfWidth,courseHalfWidth]);
  const ledges=map.depthCourse.plates.map(p=>{
    bounds.add(p.minZ);bounds.add(p.maxZ);
    const profile=[p.minX,p.floor,p.maxX-p.minX];
    if(p.gradeX)profile.push(p.floor+p.gradeX);
    return {p,profile};
  });
  const levels=[...bounds].sort((a,b)=>a-b);
  // Exact seams contain the touching surfaces on both sides. Cache only one
  // profile per interval and boundary, independent of subpixel precision.
  const slices=[];
  for(let n=0;n<=2*levels.length;n++){
    const i=n>>1;
    const z=n%2 ? levels[i] : i===0 ? -Infinity : i===levels.length ? Infinity : (levels[i-1]+levels[i])/2;
    const central=Math.abs(z)<=courseHalfWidth;
    const active=ledges.filter(({p})=>p.minZ<=z && z<=p.maxZ);
    if(central && !active.length){slices.push(map);continue;}
    const platforms=central?[...map.platforms]:[],slopes=central?[...(map.slopes??[])]:[];
    for(const {p,profile} of active)(p.gradeX?slopes:platforms).push(profile);
    slices.push({...map,platforms,slopes});
  }
  const profile={levels,slices};profiles.set(map,profile);return profile;
}

export function courseDepthSlice(map,zFixed,scale) {
  if(!map.depthCourse || Math.abs(zFixed)<courseHalfWidth*scale)return map;
  const {levels,slices}=profiles.get(map)??depthProfiles(map);
  let first=0,last=levels.length;
  while(first<last){
    const mid=(first+last)>>1;
    if(levels[mid]*scale<zFixed)first=mid+1;else last=mid;
  }
  return slices[2*first+(first<levels.length && levels[first]*scale===zFixed?1:0)];
}
