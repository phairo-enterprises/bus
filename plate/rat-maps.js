// The numbered Rat Race courses come from the architect’s Super Jump Ball manuscript.
// These are original side-view training blockouts. The notes describe the terrain
// that can be practiced here. Match formats, item rules and full-distance races
// are separate from this compact local traversal.
// Heights are measured in 40-pixel tiers; larger tier numbers sit above smaller ones.
// The optional lane list marks spans of the main line with a second playable route.
const courses = [
  // [title, blockout description, main tiers, lane family]
  ['Jungle Cliffside', 'Carry 25 coins to the first gate, 50 to the second and 75 to the third. Then sprint to the finish.', [1,1,2,2,3,3,4,4,3,2], 'cliff'],
  ['Peaks (2x)', 'Cross narrow shelves over two distinct summits.', [1,2,4,5,3,2,3,5,4,2], 'ridge'],
  ['Crunchtop Clamor', 'Chain jumps across a mountain of uneven nuggets. Upper footholds offer a second ascent.', [1,2,3,2,4,4,5,6,5,7], 'ridge'],
  ['Spicewheels', 'Climb the opening hill, split at the garage pedestal and choose a high or low approach to the finish.', [1,3,4,4,3,4,3,4,4,5], 'split'],
  ['Starsparkle Ignition', 'Eight downhill landings mark the cannon stops of the full track.', [8,7,6,5,4,3,2,1,0], 'jump'],
  ['Ripsaw Ravine', 'Steep sequences of narrow ledges face each other across a ravine.', [4,3,1,2,4,6,4,2,4,5], 'ridge'],
  ['Shadow Harbor', 'Run the low beach or climb scaffolding above the harbor.', [1,1,1,2,1,1,1,1], 'split'],
  ['Castle Heist', 'Climb from the courtyard to the flag peak, then descend the castle terraces.', [1,2,3,5,6,5,3,2], 'tower'],
  ['Temple of the Ancients', 'A straight entrance hall opens above a pit. Drop to its floor or take a high line into the stadium passage.', [6,6,6,3,1,1,2,3,4], 'cave'],
  ['Blasted Barge', 'A crescent harbor unfolds into decks at several heights.', [2,3,4,5,5,4,3,2,2], 'split'],
  ['Old Hall of Legends', 'Follow the temple basement through low passages with a second tier of connections.', [2,2,1,1,2,2,3,2,1], 'cave'],
  ['Snowfall Frenzy', 'Follow fast rolling snow hills over the broken ice shelves.', [3,4,3,1,3,5,4,2,3,1], 'ridge'],
  ['Frozen Wake', 'Separate ice floes break up a frozen lake between desert hills.', [2,1,1,1,2,3,1,1,2], 'jump'],
  ['Iced Out', 'A snowy upper rim wraps above a lower route through the hill.', [2,3,4,4,3,2,2,3,4,3], 'under'],
  ['Clock of Doom', 'Leave the graveyard, traverse the catacomb ledges and scale the clock tower.', [3,3,1,1,2,3,4,6,7,8], 'tower'],
  ['Ruined Clearing', 'Follow the jagged canyon to the clearing and cross the bridge. A low shelf catches missed canyon jumps.', [4,4,3,4,2,2,3,3,3,2], 'under'],
  ['Monsoon Meadows', 'Cross open ground between sheltered cracks in the meadow floor.', [3,3,1,2,3,1,2,3,2,2], 'under'],
  ['Snowbank Marketside', 'Jump between market docks and the open snow where the full course stages its treasure hunt.', [3,3,2,2,3,3,2,3], 'split'],
  ['Techno bridge', 'Leave the beach, climb the coast road through the canyon and drop from the bridge back to the sand.', [1,1,2,3,5,4,3,3,3,1], 'cliff'],
  ['Jiggler Jam', 'Cross a series of valleys. The last mountain has a lower approach and a summit shortcut.', [1,2,1,3,1,3,5,6,3,1], 'under'],
  ['Void Dragrace', 'Sprint down a level drag strip suspended in the void.', [4,4,4,4,4,4,4,4,4], 'dash'],
  ['Fortress Maze', 'Stacked fortress walls carry an upper route above a second layer of passages.', [1,2,4,4,3,4,5,4,3,4], 'split'],
  ['Treetop Galaxy', 'Rise from the jungle floor to the crown. Catch ledges beneath the upper jumps give a second chance.', [1,2,3,4,5,6,7,7,8], 'under'],
  ['Jungle Skyway', 'Race along the canopy and test a shorter line above the trees.', [5,5,4,5,5,4,5,5,4], 'split'],
  ['Mystic Cave', 'A cave inside Jungle Cliffside contains five portal sites. This training line connects their landings.', [2,3,2,4,3,4,2,3,2], 'cave'],
  ['Welcome to MAX! Lvl Madness!', 'Jump from the entrance ramp to a perforated slope, then ride the hillside freeride line.', [1,2,4,6,5,5,4,3,2,1], 'under'],
  ['Horn', 'Trace the rim of a giant horn. An inner ledge offers shelter beneath the outer arc.', [2,3,4,5,6,6,5,4,3,2], 'under'],
  ['Hard to Believe', 'Jump across the shrinking targets. A catch deck below the gaps leads to a striped side ramp and back to the finish.', [2,3,3,4,4,4,5,5], 'target'],
  ['Exactly', 'Three parallel spool paths converge on the same exit. Change height to swap lines.', [3,3,3,3,3,3,3,3,3], 'triple'],
  ['Unleaving Terror', 'Leave a skate bowl by way of its central tabletop and line up the next three platforms.', [3,2,1,2,4,2,1,2,3,4], 'split'],
  ['Correlating Misguides', 'Split into tunnel routes, meet on a slope and cross the void.', [3,2,2,3,4,3,4,3,4,3], 'cave'],
  ['Dastardly Device', 'Traverse a succession of skatepark bowls and raised trick tables.', [4,3,1,2,4,3,1,2,4], 'split'],
  ['Carbon Footprint', 'Leave a low cave, cross the bridge and drop into the gazebo clearing. An overhead route parallels the track.', [2,2,3,5,4,3,3,2,1,3], 'split'],
  ['Bangars and Mash', 'Dive down each runway and jump between potato-shaped stepping stones.', [5,4,2,3,5,4,2,3,4,2], 'jump'],
  ['Dare to Dream', 'Start on the dock. Follow the main ship deck or detour to the outer switch landings.', [2,2,3,3,3,3,3,3,3], 'split'],
  ['Cordial Upbringing', 'Rolling green hills link stacked routes with a low tunnel through the center.', [2,3,4,3,2,3,4,3,2], 'triple'],
  ['Sleep', 'A diner floor leads to a two-tier jungle road and a fork around the central mountain.', [2,2,3,3,2,3,4,5,3,2], 'split'],
  ['Freaks of the Hills', 'Four hills rise in sequence. Cross the summit of each before taking on the next.', [2,3,1,3,4,2,4,5,3,5,7], 'ridge'],
  ['Random House', 'Cross the front yard and climb the giant interior staircase towards the upstairs kitchen.', [1,1,2,3,4,5,5,6,7], 'tower'],
  ['Rail City Express', 'Metro rails converge as the route rises from underground stations to elevated track.', [2,2,3,4,5,5,4,3,3], 'triple'],
  ['Unholy Payload', 'A provisional sequence of low freight platforms connects the start and exit.', [2,2,3,2,2,1,2,2], 'dash'],
  ['Pizza Hills', 'A longer cliffside route has exposed ledges above a safer winding line.', [2,2,3,4,3,2,3,4,5,3,2], 'cliff'],
  ['Cheese Pizza Hills', 'A Jungle Cliffside remix with three broad hill terraces.', [1,2,2,3,3,4,4,3,2], 'cliff'],
  ['Pepperoni Mountain', 'A Freaks of the Hills remix with successive summit jumps.', [1,3,2,4,2,4,5,3,5,7], 'ridge'],
  ['Foothill Trail', 'Stride up staggered stairs and over short hurdles.', [1,2,3,3,4,5,5,6], 'ridge'],
  ['Spiral City', 'Two rising tracks meet at a rooftop. Descend towards the jungle and climb again for the finish.', [1,2,4,5,6,5,3,2,4,6], 'split'],
  ['Forged with Intention', 'Climb the volcano chamber to its forge. An outer route catches falls below the rim.', [1,2,3,4,5,6,6,7], 'under'],
  ['All for what?', 'A Correlating Misguides remix links separated tunnel shelves across the void.', [2,3,2,4,3,4,2,3,4], 'cave'],
  ['Mega Jump', 'Practice gliding between launch shelves and broad landing decks.', [4,5,4,2,3,5,4,2], 'jump'],
  ['Endurance Gauntlet', 'Practice the three heights of the cliff course before it levels out into the town.', [1,2,2,3,3,4,4,5,5,4,4], 'triple'],
  ['Friend of the Jumpball', 'This Mega Jump remix puts an alternate line above the main landing decks.', [3,5,4,3,4,6,5,3], 'split'],
  ['Flying Forever', 'Descend along the glide line, using raised shelves to regain height.', [7,6,5,5,4,5,4,3,2,1], 'jump'],
  ['Fried Rice', 'Climb the bowl into a tower. Switch between two stairways on the way to the peak.', [1,1,2,3,4,5,5,6,7,8], 'split'],
  ['Flea Circus', 'Ascend from the tent to the tightrope, cross the midway and drop to the pool.', [1,2,4,5,5,4,3,4,6,2], 'under'],
  ['Free from Tyranny', 'Skirt the upper wall of a maze and follow the high arch back down.', [2,3,4,5,6,6,6,5,4,2], 'under'],
  ['Longshot', 'Practice the six principal jump landings above the return maze.', [3,3,4,3,4,5,4,3], 'jump'],
  ['Slanted Meadows Dash', 'Ripsaw Ravine becomes a rising sequence of slanted meadow shelves.', [1,2,4,3,2,4,5,3,4], 'ridge'],
  ['Smiling Face Mountain', 'A Fried Rice remix with twin ascents to the mountain crown.', [1,2,2,3,4,5,6,7,7], 'split'],
  ['Skycliff Escapade', 'A Peaks remix with two ridge crests and a narrow middle saddle.', [1,3,4,6,4,2,3,5,6,4], 'ridge'],
  ['Super Blade Ball', 'Trace the Ripsaw shelves between the original course’s blade-collector positions.', [4,3,2,4,6,4,3,2,4], 'ridge'],
  ['Balloon', 'This Horn remix has a broad outer curve above an interior path.', [1,2,3,4,5,6,6,5,3,2], 'under'],
  ["Monkey's Revenge", 'A Jungle Cliffside remix with taller terraces above the jungle floor.', [1,2,2,4,4,5,5,4,3], 'cliff'],
  ['Sky Market Raceway', 'A Flying Forever remix strings auction platforms along the downhill glide route.', [7,6,6,5,5,4,4,3,2], 'jump'],
  ['Wartorn Chasm', 'A longer Ruined Clearing remix follows broken ledges to a bridge across the chasm.', [4,4,3,4,2,3,2,3,3,3,2], 'under'],
  ['Carmel Lands', 'This Concept Art remix crosses two linked figure-eight routes.', [2,3,5,3,2,3,5,3,2], 'split'],
  ['Long Way Home', 'A provisional road uses low rolling hills on the approach to the Cupcake Capitol.', [2,1,2,3,2,3,2,2,1,1], 'dash'],
  ['Lords of Convolution', 'A Correlating Misguides remix with branching tunnels and a high crossing.', [2,3,2,3,4,3,5,4,3,2], 'cave'],
  ['The Calling', 'A Freaks of the Hills remix climbs four uneven crests.', [1,2,1,3,2,4,5,3,5,6], 'ridge'],
  ['Concept Art', 'Twin figure eights intersect at a central takeoff. The crossover is visible in side view.', [2,3,5,4,2,3,5,4,2], 'split'],
  ['Hold Please', 'A Flying Forever remix with stepped glide entries above a long descent.', [8,7,6,5,5,6,5,4,3,2], 'jump'],
  ['Wrong Number', 'A Correlating Misguides remix climbs from the lower tunnel to the void crossing.', [1,2,2,3,2,3,4,5,3], 'cave'],
  ['Dial Tone', 'A provisional line of level decks alternates short and long jumps.', [3,3,3,4,4,4,3,3,3], 'jump'],
  ['The Hard Way', 'Narrow rails reach the giant stump. Take the high shortcut or cross the safer bridge shelves.', [2,2,3,3,4,5,4,3,2], 'under'],
  ['Void', 'Jungle Cliffside’s three terrain sections reappear as shelves over a void.', [2,2,3,3,4,4,5,4,3], 'cliff'],
  ['Dark Reputation', 'A Hard Way remix pairs the high stump shortcut with a low bridge route.', [1,2,2,3,4,5,5,4,2], 'under'],
  ['Midnight Rush', 'Dare to Dream’s ship becomes a train. Race along its roofs or use the trackside platforms.', [2,3,3,3,3,3,3,3,2], 'split'],
  ["Night Cruisin'", 'A provisional night road follows a long shallow rise and curves downhill.', [2,2,2,3,3,4,3,3,2], 'dash'],
  ['After Midnight', 'This Fried Rice remix uses two paths up the tower and a shared summit.', [1,1,2,3,4,4,5,6,7], 'split'],
  ['Am until the Am.', 'A Hard Way remix links narrower rail shelves to a high stump crossing.', [2,2,2,3,4,6,4,3,2], 'under'],
  ['4 am Freestyle', 'An Unleaving Terror remix repeats bowl-to-tabletop transitions.', [4,2,1,2,4,4,2,1,2,3], 'split'],
  ['5 am Sprint', 'A Cordial Upbringing remix follows tiered paths through the rolling hills.', [1,2,4,3,2,2,4,3,2], 'triple'],
  ['Screaming Dawn', 'A Starsparkle Ignition remix descends through eight launch shelves.', [8,7,7,6,5,4,3,2,1], 'jump'],
  ['Eternal Night', 'A Welcome to MAX! remix rises to a ramp, then descends broken hillside track.', [2,3,4,6,6,5,4,4,2,1], 'under'],
  ['Candy City', 'A Spiral City remix climbs twin candy tracks before returning to a higher finish.', [1,3,4,5,6,4,3,2,4,5], 'split'],
  ['Ant Farm', 'Flea Circus becomes a network of tunnels. Take either height through the central section.', [2,3,4,3,3,2,3,4,2], 'cave'],
  ['Ultra Jump', 'Practice a succession of gliding approaches with stepping-stone landings below.', [4,5,3,4,6,5,3,4,5], 'under'],
  ['End of Worlds', 'Practice the world circuit’s transitions between a high wall, a sky trail and city streets.', [2,2,3,4,4,5,5,4,3,3,2], 'dash'],
  ['High Wall', 'Follow the castle perimeter or cut across its interior shelves.', [3,4,5,5,5,5,5,4,3], 'under'],
  ['Sky Prizm Trail', 'The End of Worlds circuit rises into the sky with a smoother elevated route.', [5,5,6,6,7,7,6,6,5], 'dash'],
  ['Skull Island', 'Leave the docks, climb into the skull’s eye openings and reach the brain cavity.', [1,1,2,3,5,5,4,5,6], 'cave'],
  ['Ice Bridge', 'A High Wall remix practices the exposed bridge approach and narrow ice shelves.', [4,5,5,6,6,6,5,5,4], 'jump'],
  ['Molten Prison', 'Train on the ascending volcanic route used in the relay and its Forged with Intention finale.', [1,2,3,3,4,5,6,7], 'under'],
  ['Skull Island 2', 'Enter the alien skull through its eye-height openings, then climb the rear terraces to the crown.', [1,2,3,5,5,4,4,5,6,7], 'cave'],
  ['Death Spiral', 'A Spiral City team arena folds two winding routes above one another.', [2,3,5,6,5,3,2,3,5], 'split'],
  ['Unprepared', 'Longshot’s suspended landings form a short practice route for the arena variant.', [2,3,4,3,5,4,3,2], 'jump'],
  ['Staring Contest', 'The four-racer relay follows four level stretches of the void drag strip.', [3,3,3,3,3,3,3,3], 'dash'],
  ['Omega Jump', 'Drop from the main deck and line up each descending bridge before the next takeoff.', [8,7,5,4,5,4,3,4,3,2], 'jump'],
  ['Metrotropicalus', 'The five-way city intersection opens beside a triangular tower. Explore the stacked streets in miniature.', [2,2,3,4,5,4,3,3,2,2], 'triple'],
  ['Endure Madness', 'Practice climbing from the bottom of the world through successively higher terrain tiers.', [0,1,2,3,4,4,5,6,7,8], 'cliff'],
  ['Chaos Spiral', 'Finish opposite the cliffside mansion. A stepped approach passes the lower balconies and the terraced pool.', [2,3,4,5,4,3,3,4,5,5], 'under'],
];

// Landing widths and spacing distinguish rail lines, jumping courses and open ground.
const spacing = {
  cave:   {width: 120, gaps: [24, 34, 30]},
  cliff:  {width: 138, gaps: [26, 40, 24]},
  dash:   {width: 146, gaps: [0, 8, 0]},
  jump:   {width: 112, gaps: [32, 48, 54]},
  ridge:  {width: 104, gaps: [26, 34, 24]},
  split:  {width: 126, gaps: [28, 24, 36]},
  target: {width: 150, gaps: [36, 44, 50]},
  tower:  {width: 108, gaps: [20, 28, 26]},
  triple: {width: 124, gaps: [20, 28, 32]},
  under:  {width: 124, gaps: [30, 40, 28]},
};

function jungleCliffsideGates(main, platforms) {
  // Each terrace has a direct 25-coin line and a richer lower detour. The three
  // regions contain 250, 350 and 400 coins respectively in the original course.
  const detourValues = [[25, 50, 50, 100], [50, 75, 100, 100], [75, 100, 100, 100]];
  const coins = [];
  const checkpoints = [];
  for (const [area, bonuses] of detourValues.entries()) {
    const start = area * 3;
    const directLine = [[0, 58], [0, 109], [1, 35], [1, 91], [2, 38]];
    for (const [step, offset] of directLine) {
      const [left, top] = main[start + step];
      coins.push({x: left + offset, y: top, value: 5});
    }
    for (const [index, value] of bonuses.entries()) {
      const [left] = main[start + 1 + Math.floor(index / 2)];
      const [shelfX, shelfY] = platforms.find(([x]) => x === left + 15);
      coins.push({x: shelfX + (index % 2 ? 87 : 32), y: shelfY, value});
    }
    const [left, top, width] = main[start + 2];
    const requiredCoins = 25 * (area + 1);
    checkpoints.push({x: left + width - 23, y: top, requiredCoins, label: requiredCoins + '-coin gate'});
  }
  return {coins, checkpoints};
}

function targetRecovery(main) {
  const [start] = main[0];
  const [last, finishY, width] = main.at(-1);
  const end = last + width;
  const deckY = 520;
  // Keep the original targets above a continuous catch deck. The outer
  // track climbs across the depth of the course and rejoins the finish.
  const plates = [
    ['catch-deck', start, end, 24, 86, deckY, 0, 0x4d7584],
    ['ramp-crossing', 520, 600, 86, 160, deckY, 0, 0x739394],
    ['lower-grade', 600, 832, 100, 160, deckY, 436 - deckY, 0x748e91],
    ['ramp-rest', 832, 876, 100, 160, 436, 0, 0x9bb3aa],
    ['upper-grade', 876, 1052, 100, 160, 436, 356 - 436, 0x839a92],
    ['finish-grade', 1052, 1150, 100, 160, 356, finishY - 356, 0x9fb1a2],
    ['finish-crossing', 1150, end, 24, 160, finishY, 0, 0xafbfad],
  ].map(([id,minX,maxX,minZ,maxZ,floor,gradeX,color])=>({id,minX,maxX,minZ,maxZ,floor,gradeX,color}));
  return {
    platforms:[...main, [start, deckY, end - start]],
    depthCourse:{style:'streets', minZ:-24, maxZ:160, plates},
  };
}

function buildCourse([name, description, tiers, family], index) {
  const number = index + 1;
  const {width, gaps} = spacing[family];
  const platforms = [];
  let x = 24;
  for (const [position, tier] of tiers.entries()) {
    const landing = family === 'target' ? width - 11 * position : width;
    const y = 494 - 40 * tier;
    platforms.push([x, y, landing]);
    x += landing + gaps[position % gaps.length];
  }

  const main = platforms.slice();
  function addLane(direction, start, end) {
    for (let step = start; step < end; step++) {
      const [left, y, length] = main[step];
      const offset = step === start || step === end - 1 ? 40 : 62;
      const laneY = y + direction * offset;
      if (laneY < 80 || laneY > 542) continue;
      platforms.push([left + 15, laneY, length - 20]);
    }
  }
  if (['cave', 'split', 'tower', 'triple'].includes(family)) addLane(-1, 1, main.length - 1);
  if (['cave', 'cliff', 'under', 'triple'].includes(family)) addLane(1, 1, main.length - 1);

  const first = main[0];
  const last = main[main.length - 1];
  const id = n => 'rat-' + String(n).padStart(3, '0');
  return {
    id: id(number),
    name,
    campaign: 'Rat Race',
    description,
    platforms,
    spawn: [first[0] + 25, first[1]],
    exit: [last[0] + last[2] - 22, last[1]],
    next: number < courses.length ? id(number + 1) : null,
    ...(number === 1 ? jungleCliffsideGates(main, platforms) : {}),
    ...(family === 'target' ? targetRecovery(main) : {}),
  };
}

export const RAT_MAPS = courses.map(buildCourse);
