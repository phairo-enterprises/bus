import {EXTRA_JUMP_STAGES} from './zero-jumps.js';
import {addZeroLandmarks} from './zero-cast.js';
import {createSafesideDepth,createDoomlandDepth,createSweeperDepth,createSongOfAgesDepth,createCartownDepth,createMeadowsDepth,createGardenDepth,createHardlandDepth,createLacksMomentumDepth,createAlrendPassDepth,createMarkBridgeDepth,createLostHeartwayDepth} from './course-depth.js';
// Authored names and progression come from MAX! Subgame Zero and Subgame Zero v4.
// The manuscripts do not supply collision coordinates. These playable blockouts
// use inexpensive ledges, with coordinates measured in world pixels, y down.

// Each contour is an ordered set of platform elevations, in increments of 43 px.
// Its caption describes this build's playable route.
const contours = {
  jungle:   { levels: [0, 0, 1, 1, 2, 1, 0, 1, 0], caption: 'Climb the low terraces through the jungle clearing.' },
  hollow:   { levels: [2, 1, 0, 0, 0, 1, 1, 2],    caption: 'Drop into the hollow and climb the far bank.' },
  climb:    { levels: [0, 1, 2, 2, 3, 4, 4, 5],    caption: 'Follow the staircase to the upper landing.' },
  slide:    { levels: [5, 5, 4, 3, 3, 2, 1, 0],    caption: 'Follow the descending shelves to the lower landing.' },
  meadow:   { levels: [0, 0, 0, 1, 0, 0, 0, 0],    caption: 'Cross the clearing over its single low rise.' },
  ridge:    { levels: [0, 1, 2, 3, 3, 2, 1, 0],    caption: 'Reach the crest and descend the opposite slope.' },
  terraces: { levels: [0, 1, 1, 2, 2, 1, 2, 3],    caption: 'Move between pairs of staggered terraces.' },
  crossing: { levels: [1, 1, 1, 2, 1, 1, 1, 1],    caption: 'Cross the broken span one section at a time.' },
  islands:  { levels: [0, 1, 0, 2, 1, 2, 0, 1],    caption: 'Hop between the alternating high and low islands.' },
  mine:     { levels: [3, 2, 1, 1, 2, 1, 0, 0],    caption: 'Descend into the workings, crossing the middle rise.' },
  halls:    { levels: [1, 1, 0, 0, 1, 1, 0, 0],    caption: 'Step down and back up between the broad landings.' },
  switchback: { levels: [0, 1, 2, 1, 0, 1, 2, 1],  caption: 'Climb and descend the two successive ridges.' },
  spires:   { levels: [0, 2, 1, 2, 3, 2, 4, 3],    caption: 'Pick a landing on each of the rising spires.' },
  skywalk:  { levels: [4, 4, 5, 4, 4, 5, 4, 4],    caption: 'Cross the upper spans and mind the open drops.' },
};

// Retain the manuscript's two entries numbered 26 and the independent #34 Voice
// of the Future. V4 renumbers the intervening levels to omit Voice and assigns
// its wallet to Lord of Ages. Original names and wallet location take precedence.
// Original #28 and #62 are both "Horned Statue". V4 disambiguates #62 as
// "Golden Secret Horned Statue". Stable map IDs come from the displayed names.
// In the note column, equipment and bosses identify the authored stages. Their
// names in the catalog do not imply implemented equipment systems or encounters.
const stages = [
  [1, 'Safeside Jungle', 'jungle', 'The opening pre-hub holds the Jump, a 100-Glob Smwallet and an optional route to Tangy Tie.'],
  [2, 'Doomland', 'hollow', 'Doomland holds Dash. A fall from Sweeper Slide leads back here.'],
  [3, 'Sweeper Slide', 'climb', 'Sarget Drill watches the climb. A sweeper can send a Newb sliding back into Doomland.'],
  [4, 'Song of Ages', 'terraces', 'Height sends the Newb back to Sweeper Slide for more practice.'],
  [5, 'Cartown', 'halls', 'Authored rewards include the Magnet Shield and the first extra jump.'],
  [6, 'Laughing Meadows', 'meadow', 'The first major hub catches falls from Deadly Skywalk.'],
  [7, 'Garden Grows', 'terraces', 'The garden holds the second extra jump.'],
  [8, 'Hardland', 'climb', 'The original route allows a return from here to search for the optional gun.'],
  [9, 'Lacks Momentum', 'islands'],
  [10, 'Alrend Pass', 'ridge'],
  [11, 'Mark Bridge', 'crossing'],
  [12, 'Lost Heartway', 'halls', 'The third extra jump and a Gun Power Unit belong here.'],
  [13, 'Holden Over', 'skywalk'],
  [14, 'Hover Hound Ridgeway', 'ridge'],
  [15, 'Almond Cliff', 'slide', 'The Shotgun Nozzle belongs on the cliff.'],
  [16, 'Disk Drag', 'terraces'],
  [17, 'Dupeland', 'switchback', 'A Gun Power Unit belongs in Dupeland.'],
  [18, 'Skyview Isle', 'islands', 'The isle holds the fourth extra jump.'],
  [19, 'Good Luck Empire', 'hollow', 'The original route drops into the Empire to find the optional gun.'],
  [20, 'Force Field', 'crossing'],
  [21, 'Handle Bar', 'skywalk'],
  [22, 'Olden Daze', 'meadow'],
  [23, 'Harmony Homes', 'halls'],
  [24, 'Lasting Tension', 'spires'],
  [25, 'Open Maze', 'switchback', 'The fifth extra jump and a Gun Power Unit belong in the maze.'],
  [26, 'Card Tower', 'climb'],
  [26, 'Oldy but Goody', 'terraces'],
  [27, 'Lessons Learned', 'switchback'],
  [28, 'Horned Statue', 'spires'],
  [29, 'Left Overs', 'mine'],
  [30, 'Right Over', 'ridge', 'A Gun Power Unit is the authored reward.'],
  [31, 'Golden Greens', 'meadow', 'Air Dash and the first boss, Hardened Toad, belong in Golden Greens.'],
  [32, 'Lamp Slide', 'slide', 'The original boss is Lava Toad.'],
  [33, 'Lord of Ages', 'halls'],
  [34, 'Voice of the Future', 'skywalk', 'The original manuscript places the 1,800-Glob Fat Wallet here.'],
  [35, 'Heaven’s Gates', 'climb', 'The original encounter is the lance-wielding Centurion. The Repulsion Shield belongs here.'],
  [36, 'Underside Slums', 'mine', 'The slums introduce the single-charge Super Jump.'],
  [37, 'Abandoned Slums', 'terraces', 'Super Jump, the 3,800-Glob Fancy Wallet and Evil Slumlord belong here.'],
  [38, 'Carton Expeller', 'switchback', 'Spicy Spy and the Sniper Scope belong here. V4 places a difficult shortcut near Laughing Meadows and Deadly Skywalk.'],
  [39, 'Core Exchange Labyrinth', 'mine', 'The labyrinth is the base-game location of Dicey Dive and Super Dash.'],
  [40, 'Infiltration', 'spires', 'The authored stage has the sixth extra jump, Minigun and Enraged Centurion.'],
  [41, 'Admittance Center', 'halls', 'The authored stage has the SMG Nozzle and Senior Administrator.'],
  [42, 'Lost Callway', 'mine', 'The authored stage has the Combat Shotgun Nozzle and Orphaned Mummy.'],
  [43, 'Croissant Coval', 'hollow', 'The Vacuum Nozzle and Infinity Wallet belong here.'],
  [44, 'Holdout Village', 'terraces'],
  [45, 'Aardvark Ridge', 'ridge'],
  [46, 'Young Windlands', 'switchback'],
  [47, 'Cold Surface', 'crossing'],
  [48, 'Mistaken Marsh', 'islands'],
  [49, 'Final Pass', 'ridge'],
  [50, 'Rush Legend Land', 'meadow'],
  [51, 'Long Way', 'crossing'],
  [52, 'Castle Line', 'climb'],
  [53, 'Locked Cove', 'hollow'],
  [54, 'Old Pathway', 'terraces'],
  [55, 'Forgotten Glooms', 'mine'],
  [56, 'Large Way', 'meadow'],
  [57, 'Homebound', 'halls'],
  [58, 'Rest Easy', 'meadow'],
  [59, 'Begin Again', 'ridge', 'The original encounter is Revenge Titan.'],
  [60, 'Locked Secret', 'hollow'],
  [61, 'City of Weight', 'climb'],
  [62, 'Golden Secret Horned Statue', 'spires', 'The second Horned Statue stage is the home of Awakened Monster.'],
  [63, 'Lemon Ridge', 'ridge', 'The original encounter is Evil Angel.'],
  [64, 'Court of Insanity', 'halls', 'The original encounter is The Justifier.'],
  [65, 'Severed Land', 'islands', 'V4 places Janky Jai in Severed Land.'],
  // V4 relocates Puzzlemaster to Severed Land; the original specifies Hardcoded.
  [66, 'Hardcoded', 'terraces', 'The earlier manuscript places Puzzlemaster here.'],
  [67, 'Out of Time', 'skywalk'],
  [68, 'Out Sight', 'hollow'],
  [69, 'Mind Mine', 'mine'],
  [70, 'Serenity Slide', 'slide'],
  [71, 'Alliteration Alps', 'spires'],
  [72, 'Hold Off', 'crossing'],
  [73, 'Doubt Rising', 'climb'],
  [74, 'Deadly Skywalk', 'skywalk', 'Laughing Meadows lies below. The Infinity Scope and Wrecked Angler belong on the Skywalk.'],
  [75, 'The New Hall of Legends', 'halls', 'The final authored stage holds the Ultra Vacuum and Distraught Spectre.'],
];

function stageId(name) {
  return name.toLowerCase().replaceAll('’', '').replaceAll(' ', '-');
}

function buildStage([sourceNumber, name, contour, note], index) {
  const id = stageId(name);
  const { levels, caption } = contours[contour];
  const platforms = [];
  let x = 0;
  for (const [i, level] of levels.entries()) {
    // Vary the ledge length and spacing within each contour. Cap gaps before
    // double-height steps so base movement can clear every mandatory landing.
    const width = i === 0 ? 210 : 106 + ((index * 29 + i * 37) % 83);
    const gap = levels[i + 1] - level > 1 ? 22 : 34 + ((index * 11 + i * 9) % 30);
    platforms.push([x, 468 - level * 43, width]);
    x += width + gap;
  }

  const first = platforms[0];
  const last = platforms[platforms.length - 1];
  const map = {
    id, name, campaign: 'Subgame Zero', sourceNumber,
    geometrySource: 'blockout',
    description: caption,
    platforms,
    spawn: [first[0] + 52, first[1]],
    exit: [last[0] + last[2] - 44, last[1]],
    next: index + 1 < stages.length ? stageId(stages[index + 1][1]) : null,
  };
  if (note) map.sourceNotes = note;

  // The four abilities belong to their authored stages. This blockout links
  // their entrances by an optional lower trail reachable by walking off a lip.
  const trail = {
    'safeside-jungle': ['groundJump', 'Ground jump'],
    'doomland': ['groundDash', 'Ground dash'],
    'cartown': ['airJump', 'Air jump'],
    'golden-greens': ['airDash', 'Air dash']
  }[id];
  if (trail) {
    const jungle = id === 'safeside-jungle', floor = first[1] + 58;
    map.platforms.push([180, floor, jungle ? 416 : 210]);
    map.pickup = {kind:trail[0], position:[jungle ? 548 : 338, floor]};
    map.passages = jungle
      ? [{x:252,y:floor,to:'doomland',label:'Doomland'},
         {x:346,y:floor,to:'cartown',label:'Cartown'},
         {x:440,y:floor,to:'golden-greens',label:'Golden Greens'}]
      : [{x:248,y:floor,to:'safeside-jungle',label:'Safeside Jungle'}];
    map.objective = jungle ? 'Walk off the first ledge. Follow the lower trail to find moves.'
      : 'Follow the lower trail for '+trail[1].toLowerCase()+'.';
  }
  const tier=EXTRA_JUMP_STAGES[id];
  if(tier){
    const [left,top,width]=platforms[Math.floor(platforms.length/2)];
    map.pickup={kind:'airJump',tier,position:[left+Math.floor(width/3),top]};
  }
  if (id === 'safeside-jungle') {
    map.feature = 'jump';
    map.description = 'Cross the jungle terraces or climb the high shelf above the clearing.';
    // The lower trail ends in a rising lip just beyond the Jump pickup.
    const lowerTrail=map.platforms.at(-1);
    const lip=lowerTrail[0]+lowerTrail[2];
    map.slopes=[[map.pickup.position[0],lowerTrail[1],lip-map.pickup.position[0],first[1]]];
    // The discovery belongs inside Zero. The exact ledge is a blockout choice.
    const [baseX, baseY, baseWidth] = platforms[4];
    const ledge = [baseX + Math.floor((baseWidth - 90) / 2), baseY - 74, 90];
    map.platforms.push(ledge);
    map.secret = [ledge[0] + 45, ledge[1]];
    map.depthCourse=createSafesideDepth(map);
  }
  if (id === 'doomland') {
    map.feature = 'dash';
    map.description = 'Drop to the lower trail for the Dash pickup, then climb the far bank.';
    map.depthCourse=createDoomlandDepth(map);
  }
  if (id === 'sweeper-slide') {
    map.feature = 'sweeper';
    map.description = 'Climb the switchback to the patrolled stair. Cross to the upper switchback for Song of Ages. The open chute drops to Doomland.';
    map.fallTo = 'doomland';
    const [ledgeX, ledgeY, ledgeWidth] = platforms[3];
    map.sweeper = { from: [ledgeX + 10, ledgeY], to: [ledgeX + ledgeWidth - 10, ledgeY], periodTicks: 180 };
    map.depthCourse = createSweeperDepth(map);
  }
  if (id === 'song-of-ages') {
    map.depthCourse=createSongOfAgesDepth(map);
    map.description='Follow the terraces to Cartown. The practice gate on the first raised landing returns to the foot of Sweeper Slide.';
    const [left,floor,width]=platforms[1];
    map.passages=[{x:left+width-35,y:floor,label:'Sweeper Slide practice',to:'sweeper-slide'}];
  }
  if (id === 'cartown') {
    const [left,floor,width]=platforms[1];
    map.magnetShield=[left+Math.round(width*.70),floor];
    map.depthCourse=createCartownDepth(map);
    map.description='Cross the market for the Magnet Shield. The service ramp leads down to the first extra jump and back up to the station for Laughing Meadows.';
    map.objective='Find the Magnet Shield in the market and the first extra jump on the lower trail.';
  }
  if (id === 'laughing-meadows') {
    map.depthCourse=createMeadowsDepth(map);
    map.description='Deadly Skywalk hangs above this clearing. Climb the grassy knoll for the path to Garden Grows, or jump the break in the outer bank to reach Carton Expeller.';
  }
  if (id === 'garden-grows') {
    map.depthCourse=createGardenDepth(map);
    map.description='Climb the planting terraces. The upper bed holds the second extra jump. Both crossings reach the orchard path to Hardland.';
  }
  if (id === 'hardland') {
    map.depthCourse=createHardlandDepth(map);
    map.description='Double back up the switchback and cross the saddle. At the upper fork, turn toward the stair for Good Luck Empire or keep climbing to Lacks Momentum.';
  }
  if (id === 'lacks-momentum') {
    map.depthCourse=createLacksMomentumDepth(map);
    map.description='Cross the first island and turn south. Jump the two breaks in the high route, or take the shelf below to the landing for Alrend Pass.';
  }
  if (id === 'alrend-pass') {
    map.depthCourse = createAlrendPassDepth(map);
    map.description = 'Climb the north face to the crest. Walk around the south shoulder or jump the notch, then descend the far side to Mark Bridge.';
  }
  if (id === 'mark-bridge') {
    map.depthCourse = createMarkBridgeDepth(map);
    map.description = 'Follow the north gangway up to the raised middle pier. Cross the span there and descend the south gangway to Lost Heartway.';
  }
  if (id === 'lost-heartway') {
    map.depthCourse = createLostHeartwayDepth(map);
    map.description = 'Follow the sunken hall to Holden Over, or take either ramp to the raised alcove for the third extra jump and a Gun Power Unit.';
  }
  if (id === 'deadly-skywalk') {
    map.fallTo = 'laughing-meadows';
    map.description = 'Cross the upper spans. Laughing Meadows lies below the open drops.';
  }
  if(index>0){
    const previous=stages[index-1][1];
    (map.passages??=[]).push({x:first[0]+12,y:first[1],label:previous,to:stageId(previous),arrival:'backtrack'});
  }
  addZeroLandmarks(map);
  return map;
}

export const ZERO_MAPS = stages.map(buildStage);
