// A museum entrance is the origin in authored court pixels. Positive height
// rises above it; simulation Y increases downward. The same slabs supply the
// renderer, the workshop, the movement solver and both arms of each route.
function parish(slab) {
  const ash=0x786e64,limestone=0xa09882,slate=0x585664,iron=0x615b54;

  slab('shrine-court','Shrine court',ash,-216,126,-48,32);
  slab('shrine-landing','Return landing',ash,-36,126,-146,-48);
  slab('west-ascent','Parish ascent',ash,-216,-132,-300,-48,76,24,0,76);
  slab('west-turn','Aqueduct turn',limestone,-216,-132,-372,-300,76);
  slab('aqueduct','Ascending aqueduct',limestone,-132,64,-372,-300,76,18,-64);
  slab('church','Parish church gallery',slate,64,126,-442,-254,140);
  slab('return-walk','Return gallery',slate,64,126,-254,-126,140,12);
  slab('return-lip','Drop to the shrine',limestone,68,122,-126,-84,140,10);

  // The shrine landing extends beneath the gallery. A rider can drop straight
  // back onto it, while the church is reached on foot by the western ascent.
  slab('brazier-base','Shrine brazier',iron,-30,-6,-116,-92,7,7);
  slab('brazier-coals','Brazier coals',0xb06c3d,-26,-10,-112,-96,14,7);
  for (const [index,z] of [-240,-156,-72].entries()) {
    const rise=Math.round(76*(-48-z)/252);
    slab('ascent-buttress-'+index,'Aqueduct buttress',slate,-216,-201,z-6,z+6,rise+22,48);
  }
  // Paired piers and lintels mark the elevated door without obstructing the
  // center of the arch. The nearest pair is beyond the aqueduct junction.
  for (const [index,z] of [-420,-289].entries()) {
    slab('church-west-pier-'+index,'Parish pier',ash,64,68,z-6,z+6,203,63);
    slab('church-east-pier-'+index,'Parish pier',ash,122,126,z-6,z+6,203,63);
    slab('church-lintel-'+index,'Parish lintel',limestone,64,126,z-6,z+6,215,12);
  }
}

function cartographer(slab) {
  const sand=0xb6a783,wetSand=0x958e76,grass=0x70826b,rock=0x59666a,alloy=0x6f8390;

  slab('landing','Landing beach',sand,-182,184,-118,32);
  // The wide coast stays at shore level. Its shoreline bends west and then
  // back around the headland to the common landing at the installation.
  slab('outer-shore','Outer shoreline',wetSand,-214,-78,-270,-118);
  slab('far-shore','Far beach',sand,-190,-88,-382,-270);
  // The narrower interior approach climbs a natural saddle and descends the
  // other side. Both routes admit the sphere without jumping or a vehicle.
  slab('inland-ascent','Inland ascent',grass,110,174,-234,-118,42,18,0,42);
  slab('saddle','Island saddle',grass,110,174,-280,-234,42);
  slab('inland-descent','Inland descent',grass,110,174,-382,-280,0,18,0,-42);
  slab('installation-apron','Installation apron',wetSand,-190,180,-436,-382);
  slab('threshold','Cartographer entrance',alloy,-56,56,-480,-436);

  // A broad headland splits the two approaches. Its stepped silhouette and
  // the recessed metal portal distinguish shore, ridge and installation.
  slab('headland-base','Island headland',rock,-66,82,-352,-142,90,100);
  slab('headland-shelf','Headland shelf',grass,-58,74,-330,-172,110,20);
  slab('headland-crown','Headland crown',rock,-34,42,-292,-192,132,22);
  slab('tidal-rock','Tidal rock',rock,-207,-188,-242,-216,14,14);
  for (const [id,left] of [['west',-56],['east',42]]) {
    slab('portal-'+id,'Installation jamb',alloy,left,left+14,-479,-452,60,60);
  }
  slab('portal-lintel','Installation lintel',alloy,-56,56,-479,-452,72,12);
}

const excerpts=new Map([['dark-souls',parish],['halo',cartographer]]);

export function museumExcerptPlates(gameId,anchor) {
  const author=excerpts.get(gameId);
  if (!author) return [];
  const result=[],region='museum-'+gameId;
  function slab(part,name,color,minX,maxX,minZ,maxZ,height=0,thickness=14,gradeX=0,gradeZ=0) {
    result.push({id:region+'-'+part,name,region,gameId,museumId:region,color,
      minX:anchor.x+minX,maxX:anchor.x+maxX,minZ:anchor.z+minZ,maxZ:anchor.z+maxZ,
      floor:anchor.y-height,thickness,...(gradeX?{gradeX}:{}),...(gradeZ?{gradeZ}:{})});
  }
  author(slab);
  return result;
}
