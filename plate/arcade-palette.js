// Backup Strats' entrance uses the blue cave, gray keys and transparent RGB
// bodies from cave-controls.js. The cyan/magenta/green wires follow the
// Initiate Immersion control in style.css. Only thin lamps use full chroma.
export const arcadeColors=Object.freeze({
  cave:0x223366, neutral:0x555555, ambient:0x404080, wire:0xffffff,
  red:0xff0000,blue:0x0000ff,green:0x00ff00,cyan:0x00ffff,
  purple:0xff00ff,yellow:0xffff00,orange:0xff8000
});
export function mixSwatches(a,b,t){
  let c=0;
  for(const shift of [16,8,0]){
    const lo=(a>>shift)&255,hi=(b>>shift)&255;
    c|=Math.round(lo+(hi-lo)*t)<<shift;
  }
  return c;
}
const finishes=new Map();
export function arcadeFinish(accent=arcadeColors.cyan) {
  if(typeof accent==='string')accent=parseInt(accent.slice(1),16);
  if(!finishes.has(accent)){
    const base=mixSwatches(arcadeColors.neutral,arcadeColors.cave,.40);
    const enamel=mixSwatches(base,accent,.075),edge=mixSwatches(enamel,arcadeColors.wire,.23);
    finishes.set(accent,Object.freeze({shadow:mixSwatches(enamel,0x08121c,.65),dark:mixSwatches(enamel,0x131e2c,.43),
      enamel,edge,shine:mixSwatches(edge,arcadeColors.wire,.20),accent:mixSwatches(edge,accent,.58),lamp:accent}));
  }
  return finishes.get(accent);
}

export const swatchCss=color=>'#'+color.toString(16).padStart(6,'0');
// Authored geology retains its own local value shifts and biome tint. The
// shared enamel and the region accent set the surrounding light and shadow.
export const stoneTone=(source,accent)=>mixSwatches(source,arcadeFinish(accent).enamel,.38);
const blue=arcadeFinish(arcadeColors.blue),cyan=arcadeFinish(arcadeColors.cyan);
const orange=arcadeFinish(arcadeColors.orange),green=arcadeFinish(arcadeColors.green);
export const courseColors=Object.freeze({
  platform:cyan.dark,slope:cyan.enamel,gate:orange.edge,roomFloor:green.dark,
  roomMark:orange.edge,barrier:orange.accent,wire:arcadeColors.wire,
  paving:Object.freeze([blue.dark,cyan.enamel,blue.enamel,cyan.edge])
});
