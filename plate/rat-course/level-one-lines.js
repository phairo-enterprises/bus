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

// The filmed return runs along the face of the plank, around the end of
// the upright, down the sloping join and back across the audience. The
// historic paired line retains its original turn centers.
const bends=[93,91,87,83,81,79,77,75,51,47,45,43,41,33,31,29,27,25,23,17,15,11,9,7,5];
function departure(lineup,number){
 const turns=[];
 if(lineup.firstSingle&&number>=lineup.firstSingle){
  const single=n=>{const {x,z}=lineup.seats[n-1];turns.push([x,z]);};
  if(number>93)single(93);
  if(number>=93)turns.push([12,-4967],[83,-4931]);
  if(number>=92)single(91);
  if(number>=91)single(90);
  if(number>=90)single(89);
 }
 return turns;
}
export function galleryTurns(lineup,number){
 const a=lineup.seats,row=number-(number%2===0?1:0);
 const pairs=bends.filter(n=>n<=row&&n<(lineup.firstSingle??101)).map(n=>{
  const left=a[n-1],right=a[n];
  return [(left.x+right.x)/2,(left.z+right.z)/2];
 });
 return departure(lineup,number).concat(pairs);
}

// Optional approaches, drawn through existing solids. The stage jump can
// cost time at the very front of the turn. The lower gap and the gallery
// pass the same audience board on different flight paths.
export function stageShortcut(lineup,number,choice){
 const aims=(points,near=16)=>points.map(([x,z,launch,again])=>({x,z,near,launch,again}));
 if(choice==='stage'&&number>=29&&number<=50){
  const n=galleryTurns(lineup,number),row=number-(number%2===0?1:0);
  const count=bends.filter(i=>i>=33&&i<=row).length;
  return [...aims(n.slice(0,count),15),...aims([[495,-6930],[480,-6670,-6920,8],[500,-6520],
   [337,-6250],[185,-5790],[198,-5350],[247,-5148],[270,-4950],[261,-4734]])];
 }
 if(choice==='under'&&number>=51&&number<=79)return aims([[630,-5430],[500,-5300],
  [412,-5130],[310,-4900,-5160,8],[261,-4734]]);
 if(choice==='gallery'&&number>=81&&number<=100){
  const n=galleryTurns(lineup,number),row=number-(number%2===0?1:0);
  const count=departure(lineup,number).length+bends.filter(i=>i>=87&&i<=row&&i<(lineup.firstSingle??101)).length;
  return [...aims(n.slice(0,count),15),...aims([[235,-5140],[273,-4945,-5132],[261,-4734]],8)];
 }
 throw RangeError('No surveyed departure for '+number+' on '+choice);
}
