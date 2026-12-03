import {arcadeColors,dominantSwatch,mixSwatches} from './arcade-palette.js';
import {getArcadeLook} from './arcade-look.js';

// Simulation IDs, ranks and character costumes are independent of display ink.
const vanilla={player:0x82bcdb,ghost:0xbeb6ff,localPeople:0xac93cb,localBots:0x89979e,
  loot:0xe7ba59,drop:0x8aead5,shot:0xffbd6e,zeroShot:0x9dcdf6,localRegion:0xa89cba,
  coin:0xffce74,tag:0xddcea1,secret:0x77efd2,sweeper:0xcb785b};
const ink=(role,accent)=>dominantSwatch(mixSwatches(vanilla[role],accent,.20),.45);
export const actorInks=Object.freeze(getArcadeLook()==='vanilla'?vanilla:{
  player:ink('player',arcadeColors.cyan),ghost:ink('ghost',arcadeColors.purple),localPeople:ink('localPeople',arcadeColors.blue),
  localBots:ink('localBots',arcadeColors.cyan),loot:ink('loot',arcadeColors.yellow),drop:ink('drop',arcadeColors.green),
  shot:ink('shot',arcadeColors.orange),zeroShot:ink('zeroShot',arcadeColors.cyan),localRegion:ink('localRegion',arcadeColors.purple),
  coin:ink('coin',arcadeColors.yellow),tag:ink('tag',arcadeColors.purple),secret:ink('secret',arcadeColors.green),
  sweeper:ink('sweeper',arcadeColors.red)
});
