import {arcadeColors,courtyardFinish,originalCourtyard} from './arcade-palette.js';

// Stock Safe Side and atlas swatches only. These are the numeric results of
// MAX's retroSwatch hue bands (09e5aac) for block, stage, level-one-stage and
// safe-side. Keep explicit colors and the registered R11 survey independent.
const inks=new Map();
if(originalCourtyard){
  const stock={
    neutral:[0x464a57,0x929394],
    blue:[0x323845,0x5d667a,0x324865,0xa990c7,0x684a82,0x7a73ba],
    orange:[0xdbb979,0xbd7350,0xf1d8a5,0xe98a64,0xf5ad46,0xa36042,0x76533e,0xdca966,
      0xd4c18a,0xcfbe8d,0xd6c799,0xc9b78e,0x957955,0xe6d9b9],
    red:[0x934957,0xc56280],
    cyan:[0x235d57,0x37a68e,0x2a7188,0x8cd4cf,0x88bfe2,0x68a5c2,0x758da1,0x7fb8c0],
    yellow:[0x78914f],
    green:[0x57a067,0x487055,0xacffaa,0x9be784,0x73de56,0x9aee82,0x81e066,0x7be854,
      0x96c980,0x89cb69,0x92cb73,0x75b966,0x87c173],
    wire:[0xd7ebef]
  };
  for(const [name,values] of Object.entries(stock)){
    const ink=arcadeColors[name],finish={ink,enamel:courtyardFinish(ink).enamel};
    for(const value of values)inks.set(value,finish);
  }
}

// Glass receives the lamp hue before the pane's own tint and opacity.
// Opaque enamel uses the existing channel scaling without a second cave mix.
export function coursePaint(value,glass){
  const finish=inks.get(value);
  return finish?(glass?finish.ink:finish.enamel):value;
}

export function insertPaint(part,value,glass){
  // The split divider inherits the original tee faces, even in practice.
  const id=part.assembly;
  if(id==='s9-gallery' || (id?.startsWith('s9-lg-') && id!=='s9-lg-divider'))
    return coursePaint(value,glass);
  return value;
}
