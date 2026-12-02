// The five later pickups add independent charges, even when visited out of order.
// Cartown stays in the original airJump field so existing files keep their unlock.
export const EXTRA_JUMP_STAGES=Object.freeze({
  'garden-grows':2,'lost-heartway':3,'skyview-isle':4,'open-maze':5,'infiltration':6
});
export function validExtraJumps(mask){
  return Number.isInteger(mask) && mask>=0 && mask<=31;
}
export function airJumpBudget(abilities){
  let count=abilities?.airJump===true?1:0, bits=abilities?.extraJumps??0;
  while(bits>0){bits &= bits-1;count++;}
  return count;
}
export function ownsMovePickup(abilities,item){
  return item.tier ? Boolean((abilities.extraJumps??0)&(1<<(item.tier-2))) : abilities[item.kind]===true;
}
export function collectMovePickup(abilities,item){
  if(item.tier)abilities.extraJumps=(abilities.extraJumps??0)|(1<<(item.tier-2));
  else abilities[item.kind]=true;
}
