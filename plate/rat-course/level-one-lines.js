// Anchors refer to sites on the mounted map. Drivers still have to turn,
// jump, land and earn the ordered gates. No route advances a body or score.
const line=names=>Object.freeze(names.split(' '));
export const levelOneLines=Object.freeze({
 bank:line('hook sprint-foot palm reed rise-foot lower-arch high-arch rise-toe doorstep first-gold flare'),
 inside:line('hook inside-foot inside-1 inside-2 inside-3 inside-4 first-gold flare'),
 fern:line('hook fern-foot fern-1 fern-2 fern-3 fern-4 fern-5 first-gold flare'),
 canopy:line('high-fin back-fin liana fold arch-step wicket second-gold'),
 cut:line('cut-fork upper-rail lip-lead cut-lip cut-land outer-rail overlook cut-return'),
 debt:line('miss-one cut-fork'),
 return:line('opposite south second-gold'),
 final:line('south pale-bend slit blade nook wall-turn pre-gold third-gold last-run finish-line'),
 outer:line('south pale-bend slit flint outcrop pearl limestone wall-turn pre-gold third-gold last-run finish-line'),
 bypass:line('fast-bank long-arc stone-under high-sprint far-lip last-run finish-line'),
 catch:line('miss-lip low-lip turn-back lip-lead')
});

// Passing through these pair centers connects the inclined plank to the
// front without any jumping. A driver can choose a shorter line on the way.
const bends=[93,91,87,83,81,79,77,75,51,47,45,43,41,33,31,29,27,25,23,17,15,11,9,7,5];
export function galleryTurns(lineup,number){
 const a=lineup.seats,row=number-(number%2===0?1:0);
 return bends.filter(n=>n<=row).map(n=>{
  const left=a[n-1],right=a[n];
  return [(left.x+right.x)/2,(left.z+right.z)/2];
 });
}
