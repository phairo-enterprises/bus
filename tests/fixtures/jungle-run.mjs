// Reference control tape visits the fern bank, earns Jump and collects nine Globs.
export function runJungle(game) {
  const tape=[[2,209],[64,90],[128,222],[0,21],[2,303],[5,1],[1,325],[5,1],[1,103],
    [2,242],[6,1],[2,165],[6,1],[2,87],[6,1],[2,102],[6,1],[2,76],[6,1],[2,90],[6,1],[2,64],[6,1],[2,74]];
  for(const [mask,ticks] of tape){
    for(const [action,bit] of [['left',1],['right',2],['jump',4],['forward',64],['backward',128]])
      game.press(action,Boolean(mask&bit));
    game.step(ticks);
  }
}
