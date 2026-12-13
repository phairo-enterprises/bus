import {getArcadeLook} from './arcade-look.js';

// The original entrance supplies the blue cave, gray keys, RGB glass and white wire.
export const arcadeColors=Object.freeze({
  cave:0x223366, neutral:0x555555, ambient:0x404080, wire:0xffffff,
  red:0xff0000,blue:0x0000ff,green:0x00ff00,cyan:0x00ffff,
  purple:0xff00ff,yellow:0xffff00,orange:0xff8000
});
const look=getArcadeLook();
export const tesseractLook=look!=='vanilla';
export const originalCourtyard=look==='tesseract';
// These tints share a peak of 255. Scale the selected family to the value of
// each authored face, so a shadow stays a shadow and a bevel catches the light.
const families=arcadeColors;
const dominant=families[look];
export function mixSwatches(a,b,t){
  let c=0;
  for(const shift of [16,8,0]){
    const lo=(a>>shift)&255,hi=(b>>shift)&255;
    c|=Math.round(lo+(hi-lo)*t)<<shift;
  }
  return c;
}

export function dominantSwatch(source,strength=.64){
  if(dominant===undefined)return source;
  const peak=Math.max(source>>16,(source>>8)&255,source&255)/255;
  return mixSwatches(source,mixSwatches(0,dominant,peak),strength);
}

export const swatchCss=color=>'#'+color.toString(16).padStart(6,'0');
const {cave,neutral,ambient,wire,blue,cyan,red,purple,yellow,green,orange}=arcadeColors;
const legacyFinishes=new Map(), finishes=new Map();

// This is also the source palette of saved workshop parts and the streamed map catalog.
// A player's selected look never changes the serialized map or its layout signature.
export function vanillaFinish(accent=cyan) {
  if(typeof accent==='string')accent=parseInt(accent.slice(1),16);
  if(!legacyFinishes.has(accent)){
    const base=mixSwatches(neutral,cave,.40);
    const enamel=mixSwatches(base,accent,.075),edge=mixSwatches(enamel,wire,.23);
    legacyFinishes.set(accent,Object.freeze({shadow:mixSwatches(enamel,0x08121c,.65),dark:mixSwatches(enamel,0x131e2c,.43),
      enamel,edge,shine:mixSwatches(edge,wire,.20),accent:mixSwatches(edge,accent,.58),lamp:accent}));
  }
  return legacyFinishes.get(accent);
}

export function arcadeFinish(accent=cyan) {
  if(!tesseractLook)return vanillaFinish(accent);
  if(typeof accent==='string')accent=parseInt(accent.slice(1),16);
  if(!finishes.has(accent)){
    const base=vanillaFinish(accent);
    // Reflect a low-value version of the lamp hue across the enamel. A blue
    // cast on every base used to turn orange and yellow cabinets gray.
    const reflected=mixSwatches(0,accent,.60);
    const enamel=dominantSwatch(mixSwatches(0x343b46,reflected,.32));
    const edge=dominantSwatch(mixSwatches(base.edge,accent,.11));
    finishes.set(accent,Object.freeze({shadow:mixSwatches(0x090d15,enamel,.36),dark:mixSwatches(0x111620,enamel,.62),
      enamel,edge,shine:mixSwatches(edge,wire,.47),
      accent:mixSwatches(base.accent,accent,.45),lamp:accent}));
  }
  return finishes.get(accent);
}

// Only presentation uses the original entrance colors. Layout records retain
// the serialized finishes even when a client selects a different palette.
const courtFinishes=new Map();
export function courtyardFinish(accent=cyan){
  if(!originalCourtyard)return arcadeFinish(accent);
  if(typeof accent==='string')accent=parseInt(accent.slice(1),16);
  if(courtFinishes.has(accent))return courtFinishes.get(accent);
  const ink=accent===neutral?cave:accent;
  // Scale the lamp channels together. A second mix with the cave changes
  // orange into brown and introduces gray into the magenta faces.
  const finish=Object.freeze({shadow:cave,dark:mixSwatches(0,ink,.65),
    enamel:mixSwatches(0,ink,.92),edge:ink,
    shine:wire,accent:ink,lamp:ink});
  courtFinishes.set(accent,finish);
  return finish;
}

// A builder's explicit paint takes precedence over the viewer's color family.
export function paintedFinish(paint){
  if(!tesseractLook)return vanillaFinish(paint);
  const edge=mixSwatches(paint,wire,.28);
  return {shadow:mixSwatches(0,paint,.30),dark:mixSwatches(0,paint,.65),
    enamel:paint,edge,shine:mixSwatches(edge,wire,.45),accent:mixSwatches(paint,wire,.12),lamp:paint};
}

// Keep the terrain's authored hue and value. A regional accent only tints
// the stone; replacing its hue loses distinctions such as ochre and quarry green.
export const vanillaStone=(source,accent)=>mixSwatches(source,vanillaFinish(accent).enamel,.38);
export function stoneTone(source,accent){
  if(!tesseractLook)return vanillaStone(source,accent);
  return dominantSwatch(mixSwatches(source,vanillaFinish(accent).accent,.09));
}
const stoneRegions={
  'concourse':[0x485d60,cyan], 'north-ridge':[0x536c79,blue],
  'east-ridge':[0x79624c,orange], 'west-quarry':[0x5c705e,green],
  'south-viaduct':[0x5b637a,blue], 'outer-ridge':[0x6f6980,purple],
  'outer-shelf':[0x596f70,cyan], 'split-mountain':[0x63767a,blue],
  'ochre-basin':[0x967859,orange], 'southern-escarpment':[0x786f80,purple],
  'quarry-headland':[0x718071,green],
  'hollow-soul-crosswell':[0x6c635b,orange], 'hollow-soul-tinwater':[0x526770,blue],
  'east-roof-ward':[0x78717b,orange], 'west-roof-ward':[0x657780,blue]
};
const terrainColors=new Map();
// Keep the existing view through the enclosure and four observation panes.
export const enclosureColor=originalCourtyard?cave:tesseractLook?0x242e3b:0x576281;
export const enclosureOpacity=.84;
// One solid blue face holds the depth under the glass ticks. Keep the
// older cyan composite when the player selects a different color family.
export const courtDeck=originalCourtyard?0x075ecc:dominantSwatch(mixSwatches(cave,cyan,.23));
export const walkingPaneTint=ink=>mixSwatches(cave,ink,.72);
export const courtGlass=Object.freeze([cyan,green].map(ink=>dominantSwatch(walkingPaneTint(ink))));
const routes=[cyan,orange,purple,red,blue,green,yellow];
const routeColors=Object.freeze(originalCourtyard?[
  ...routes.map(ink=>courtyardFinish(ink).enamel),0x1461dc,0x802cee
]:[
  arcadeFinish(cyan).enamel, arcadeFinish(orange).edge, arcadeFinish(purple).enamel,
  arcadeFinish(red).edge, arcadeFinish(blue).enamel, arcadeFinish(green).edge,
  arcadeFinish(yellow).enamel, arcadeFinish(cyan).edge, arcadeFinish(red).enamel
]);
// The broad bowl reads as one blue glass surface. Small shifts from
// turquoise to violet keep the facets distinct without a rainbow grid.
const basinChecks=originalCourtyard?[0x123ace,0x1244d4,0x1051da,0x1443cb,0x174ed4,0x135bdb,0x2046c7,0x1d54ce,0x1c60db]:[...routes.map(ink=>arcadeFinish(ink).dark),
  enclosureColor,0x414c70];
// The west market uses petrol enamel and amber trim. The warm east ward
// reverses that pairing. Custom workshop paint keeps its authored swatch.
const wardFinishes=new Map(originalCourtyard?[
  ['west-roof-ward',{body:courtyardFinish(cyan).enamel,trim:cyan,glass:cave}],
  ['east-roof-ward',{body:courtyardFinish(purple).enamel,trim:purple,glass:ambient}]
]:[
  ['west-roof-ward',{body:0x34777b,trim:0xe6a853,glass:0x388fa5}],
  ['east-roof-ward',{body:0x9b5948,trim:0x64c5b9,glass:0x538ca5}]
]);
export function wardFinish(plate){
  if(!tesseractLook || plate.color!==terrainColors.get(plate.region)?.[0])return;
  return wardFinishes.get(plate.region);
}
// The seven approaches meet in the same sightline. Their paint also feeds
// the streamed terrain and the minimap through terrainPaint.
const approachPaint=new Map([
  ['court-link',0],['spiral-walk',1],['peer-walk',5],['house-walk',2],
  ['city-spine',3],['halo-walk',4],['gears-walk',6],
  ['arcade-west-bridge',7],['arcade-motor-hall',1],['arcade-gallery-ramp',2],['arcade-flight-gallery',5],
  ['west-market-front-roof',0],['west-market-middle-roof',1],['west-market-high-roof',2],['west-market-low-roof',5],
  ['east-market-roof',8],['east-market-upper-roof',6],['east-market-annex',4],['east-terrace-roof',3]
]);
export const isEnclosure=({region})=>region==='mountain-rim'||region==='undercourt-basin'||region==='basin-skin';
for(const [region,[source,accent]] of Object.entries(stoneRegions)){
  // Keep the ochre and quarry green legible against the void without lighting
  // the entire valley like a cabinet lamp. Serialized and custom paint stay exact.
  const serialized=vanillaStone(source,accent);
  const display=originalCourtyard?courtyardFinish(accent).enamel:
    tesseractLook?dominantSwatch(mixSwatches(source,0x0b1320,.29)):serialized;
  terrainColors.set(region,[serialized,display]);
}
for(const [region,accent,role] of [['undercourt-basin',cyan,'edge'],['mountain-rim',blue,'shine'],['arcade',blue,'enamel']])
  terrainColors.set(region,[vanillaFinish(accent)[role],courtyardFinish(accent)[role]]);
terrainColors.set('basin-skin',[0x414c70,0x414c70]);
// Only replace stock plate finishes at display time. The authored values
// still identify network floors, archived plates and workshop overrides.
const districtPaint=new Map([
  ['west-cabinet-gallery',[0x405269,0x1461dc]],['tutorial-terrace',[0x4b616b,0x00b4c8]],
  ['newsroom-floor',[0x384f61,0x104cd6]],['newsroom-window-sill',[0x526a7e,cyan]],
  ['newsroom-canopy',[0x476a83,0x00bddd]],['axiom-hall',[0x40566c,0x7237f4]],
  ...['east-street-turn','newsroom-walk','axiom-hall-walk'].map(id=>[id,[0x4a6170,0x017edc]]),
  ...[0,1,2].map(i=>['newsroom-mullion-'+i,[0x38485b,0x145dff]])
]);
const basinPaint=new Map([
  [0x394968,0x1662dd],[0x494666,0x253be1],[0x345464,0x007cdd],[0x51465a,0x4a2fd8],
  [0xa97440,orange],[0x8a6dac,purple],[0x458e95,cyan],[0xae6060,red]
]);
export const authoredTerrainColor=region=>terrainColors.get(region)[0];
export function terrainPaint(plate){
  if(plate.workshop)return plate.color;
  if(originalCourtyard){
    if(plate.region==='starting-district'){
      const finish=districtPaint.get(plate.id);
      return finish && finish[0]===plate.color?finish[1]:plate.color;
    }
    if(plate.region==='creator-walk' && plate.color===0x557193)return 0x1372ef;
    if(plate.region==='museum-dock' && plate.color===0x596e84)return 0x0ab4d8;
    if(plate.region==='basin-skin' && basinPaint.has(plate.color))return basinPaint.get(plate.color);
  }
  const pair=terrainColors.get(plate.region);
  if(!pair || plate.color!==pair[0])return plate.color;
  if(tesseractLook && plate.region==='basin-skin'){
    const cell=/^basin-panel-(\d+)-(\d+)$/.exec(plate.id);
    if(cell)return basinChecks[(Number(cell[1])+3*Number(cell[2]))%basinChecks.length];
  }
  const approach=tesseractLook?approachPaint.get(plate.id):undefined;
  if(approach!==undefined)return routeColors[approach];
  const ward=wardFinish(plate);
  if(ward)return dominantSwatch(ward.body);
  if(originalCourtyard && isEnclosure(plate))return plate.region==='undercourt-basin'?courtyardFinish(cyan).edge:0x3246c6;
  return tesseractLook && isEnclosure(plate)?mixSwatches(enclosureColor,pair[0],.65):pair[1];
}

const styleAccents={canopy:green,hollow:purple,drill:blue,terraces:orange,streets:cyan,meadow:yellow,garden:green};
export function stageFinish(style){return arcadeFinish(styleAccents[style]??cyan);}
export function stageStone(source,style){
  const accent=tesseractLook?styleAccents[style]??cyan:style==='hollow'?purple:green;
  return stoneTone(source,accent);
}

const cool=arcadeFinish(blue),aqua=arcadeFinish(cyan),warm=arcadeFinish(orange),forest=arcadeFinish(green);
export const courseColors=Object.freeze({
  platform:aqua.dark,slope:aqua.enamel,gate:warm.edge,roomFloor:forest.dark,
  roomMark:warm.edge,barrier:warm.accent,wire,
  paving:Object.freeze([cool.dark,aqua.enamel,cool.enamel,aqua.edge])
});
export const sceneColors=Object.freeze(tesseractLook?{
  skyUpper:dominantSwatch(mixSwatches(0x264257,cave,.25)),skyHorizon:dominantSwatch(mixSwatches(0xa8b0a6,0xb6b9cd,.25)),
  skyLower:dominantSwatch(mixSwatches(0x42575c,cave,.20)),backdrop:dominantSwatch(mixSwatches(0x627781,cave,.15)),
  void:0x0c1128,skyLight:0xe0e6ed,groundLight:mixSwatches(0x566078,ambient,.16),keyLight:0xffefe0
}:{
  skyUpper:0x264257,skyHorizon:0xa8b0a6,skyLower:0x42575c,
  backdrop:0x627781,void:0x101926,skyLight:0xe2f2ef,groundLight:0x566078,keyLight:0xffdbab
});

export function stageColors(style){
  if(!tesseractLook)return courseColors;
  const finish=stageFinish(style);
  return {platform:finish.enamel,slope:finish.edge,gate:finish.accent,wire:finish.shine};
}
