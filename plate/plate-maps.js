import { ZERO_MAPS } from './zero-maps.js?v=courtyard-2';
import { RAT_MAPS } from './rat-maps.js';
import {jungleStory,jungleRace} from './shared-jungle.js';

// The July 2025 "Game Design: Implementation Details" describes the Dev
// Challenge beyond a moat after mastering Zero, and a shared portal that ends one race and starts
// the next. The September 19 account describes building a chunk and running
// the course. The following dimensions and sequence are playtest blockouts.
// Portal numbers describe their role in this build; they are not recovered
// titles for lost maps. Keep the two separately authored campaigns intact.
const spiral = [
  {
    id: 'dev-spiral',
    name: 'Dev Spiral',
    campaign: 'Dev Spiral',
    description: 'Follow the climbing outside lane or jump to the inside ledges. Portal 2 finishes this run and starts the next.',
    platforms: [
      [0, 458, 230], [264, 426, 154], [457, 389, 146], [636, 351, 150],
      [836, 313, 140], [1009, 281, 172], [1220, 308, 150], [1405, 342, 169],
      [1606, 367, 245], [346, 367, 85], [493, 306, 89], [621, 252, 130],
      [800, 237, 122], [973, 214, 136]
    ],
    spawn: [80, 458],
    exit: [1790, 367],
    next: 'spiral-portal-two',
    feature: 'Shared finish and start portal'
  },
  {
    id: 'spiral-portal-two',
    name: 'Portal 2',
    campaign: 'Dev Spiral',
    description: 'Drop to the broad lower plate or cross the capstones overhead. The routes rejoin before Portal 3.',
    platforms: [
      [0, 331, 208], [255, 355, 101], [393, 403, 157], [580, 451, 359],
      [969, 420, 171], [1172, 381, 159], [1368, 338, 155], [1553, 310, 249],
      [245, 282, 100], [385, 253, 104], [532, 219, 98], [673, 201, 100],
      [807, 232, 140], [991, 270, 100], [1130, 308, 116], [1290, 336, 95]
    ],
    spawn: [74, 331],
    exit: [1750, 310],
    next: 'spiral-portal-three',
    feature: 'Two routes between portals'
  },
  {
    id: 'spiral-portal-three',
    name: 'Portal 3',
    campaign: 'Dev Spiral',
    description: 'Run the long outer ledges as the spiral turns back downhill. The final portal returns to the arcade.',
    platforms: [
      [0, 284, 197], [231, 242, 143], [414, 205, 135], [585, 187, 182],
      [811, 222, 150], [1001, 260, 185], [1217, 302, 159], [1413, 353, 176],
      [1628, 392, 274], [670, 307, 99], [807, 348, 154], [1002, 380, 266]
    ],
    spawn: [56, 284],
    exit: [1857, 392],
    next: null,
    feature: 'Outer return lane'
  },
  {
    id: 'dev-challenge',
    name: 'Dev Challenge',
    campaign: 'Dev Spiral',
    description: 'Cross the moat on low stepping stones, then climb the far bank to the gate. This is a practice layout for the challenge beyond the moat.',
    platforms: [
      [0, 321, 253], [284, 370, 135], [454, 422, 100], [592, 469, 115],
      [750, 482, 98], [890, 450, 104], [1034, 405, 111], [1184, 359, 119],
      [1345, 308, 133], [1517, 259, 144], [1705, 217, 224]
    ],
    spawn: [61, 321],
    exit: [1880, 217],
    next: null,
    feature: 'Moat crossing practice'
  }
];

export const PLATE_MAPS = [
  ...spiral.map(map => ({ ...map, geometrySource: 'blockout' })),
  ...ZERO_MAPS.map(map => map.id===jungleStory.id?jungleStory:map),
  ...RAT_MAPS.map(map => ({ ...(map.id===jungleRace.id?jungleRace:map), geometrySource: 'blockout' }))
];
