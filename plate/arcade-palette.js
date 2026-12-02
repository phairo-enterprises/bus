import {getArcadeLook} from './arcade-look.js';

// The original entrance supplies the blue cave, gray keys, RGB glass and white wire.
export const arcadeColors=Object.freeze({
  cave:0x223366, neutral:0x555555, ambient:0x404080, wire:0xffffff,
  red:0xff0000,blue:0x0000ff,green:0x00ff00,cyan:0x00ffff,
  purple:0xff00ff,yellow:0xffff00,orange:0xff8000
});
export const tesseractLook=getArcadeLook()==='tesseract';
export function mixSwatches(a,b,t){
  let c=0;
  for(const shift of [16,8,0]){
    const lo=(a>>shift)&255,hi=(b>>shift)&255;
    c|=Math.round(lo+(hi-lo)*t)<<shift;
  }
  return c;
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
    // Broad faces keep the indigo of the cave. The return and bevel lift in
    // value before a narrow wire or lamp takes the full local hue.
    const enamel=mixSwatches(cave,accent,.25);
    const edge=mixSwatches(mixSwatches(ambient,accent,.28),wire,.32);
    finishes.set(accent,Object.freeze({shadow:mixSwatches(0x070b1e,enamel,.16),
      dark:mixSwatches(0x17203e,enamel,.32),enamel,edge,shine:mixSwatches(edge,wire,.48),
      accent:mixSwatches(accent,wire,.25),lamp:accent}));
  }
  return finishes.get(accent);
}

// The old stone color retains a ledge's authored lightness. Transfer that
// lightness onto its regional enamel so neighboring ledges keep their relief.
export const vanillaStone=(source,accent)=>mixSwatches(source,vanillaFinish(accent).enamel,.38);
export function stoneTone(source,accent){
  if(!tesseractLook)return vanillaStone(source,accent);
  const finish=arcadeFinish(accent);
  const luma=(54*(source>>16)+183*((source>>8)&255)+19*(source&255))/(256*255);
  return mixSwatches(finish.dark,finish.edge,luma);
}
const stoneRegions={
  'concourse':[0x485d60,cyan], 'north-ridge':[0x536c79,blue],
  'east-ridge':[0x79624c,orange], 'west-quarry':[0x5c705e,green],
  'south-viaduct':[0x5b637a,blue], 'outer-ridge':[0x6f6980,purple],
  'outer-shelf':[0x596f70,cyan], 'split-mountain':[0x63767a,blue],
  'ochre-basin':[0x967859,orange], 'southern-escarpment':[0x786f80,purple],
  'quarry-headland':[0x718071,green]
};
const terrainColors=new Map();
for(const [region,[source,accent]] of Object.entries(stoneRegions))
  terrainColors.set(region,[vanillaStone(source,accent),stoneTone(source,accent)]);
for(const [region,accent,role] of [['undercourt-basin',cyan,'edge'],['mountain-rim',blue,'shine'],['arcade',blue,'enamel']])
  terrainColors.set(region,[vanillaFinish(accent)[role],arcadeFinish(accent)[role]]);
export const authoredTerrainColor=region=>terrainColors.get(region)[0];
export function terrainPaint(plate){
  const pair=terrainColors.get(plate.region);
  return pair && plate.color===pair[0] ? pair[1] : plate.color;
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
  paving:Object.freeze(tesseractLook?[0x202c5d,0x495b8d,0x313367,0x506b91]:[cool.dark,aqua.enamel,cool.enamel,aqua.edge])
});
export const sceneColors=Object.freeze(tesseractLook?{
  skyUpper:0x171f50,skyHorizon:0x8793bd,skyLower:0x292b59,
  backdrop:0x6a76a1,void:0x0c1128,skyLight:0xd8dfff,groundLight:ambient,keyLight:0xffedf7
}:{
  skyUpper:0x264257,skyHorizon:0xa8b0a6,skyLower:0x42575c,
  backdrop:0x627781,void:0x101926,skyLight:0xe2f2ef,groundLight:0x566078,keyLight:0xffdbab
});

export function stageColors(style){
  if(!tesseractLook)return courseColors;
  const finish=stageFinish(style);
  return {platform:finish.enamel,slope:finish.edge,gate:finish.accent,wire:finish.shine};
}
