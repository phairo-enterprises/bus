import {arcadeColors,arcadeFinish,mixSwatches} from './arcade-palette.js';
import {getArcadeLook} from './arcade-look.js';

// Simulation IDs, ranks and character costumes are independent of display ink.
const vanilla={player:0x82bcdb,ghost:0xbeb6ff,localPeople:0xac93cb,localBots:0x89979e,
  loot:0xe7ba59,drop:0x8aead5,shot:0xffbd6e,zeroShot:0x9dcdf6,localRegion:0xa89cba,
  coin:0xffce74,tag:0xddcea1,secret:0x77efd2,sweeper:0xcb785b};
const lit=accent=>mixSwatches(arcadeFinish(accent).accent,arcadeColors.wire,.24);
export const actorInks=Object.freeze(getArcadeLook()==='vanilla'?vanilla:{
  player:lit(arcadeColors.cyan),ghost:lit(arcadeColors.purple),localPeople:lit(arcadeColors.blue),
  localBots:arcadeFinish(arcadeColors.cyan).edge,loot:lit(arcadeColors.yellow),drop:lit(arcadeColors.green),
  shot:lit(arcadeColors.orange),zeroShot:lit(arcadeColors.cyan),localRegion:lit(arcadeColors.purple),
  coin:lit(arcadeColors.yellow),tag:arcadeFinish(arcadeColors.purple).shine,secret:lit(arcadeColors.green),
  sweeper:lit(arcadeColors.red)
});
