// A term describes a player's observable action and its completion condition.
// Game titles and conventional search names stay outside the functional terms.
export const gameFunctions = [
  {id:'linked-route', name:'Traverse linked places', actions:['Enter a place', 'Cross a connection', 'Reach a landmark'], complete:'The player reaches the named landmark from the starting place.'},
  {id:'shortcut-return', name:'Return by a shortcut', actions:['Leave a known place', 'Reach a new approach', 'Return to the known place'], complete:'The return takes a different, shorter path than retracing the outward journey.'},
  {id:'approach-choice', name:'Choose an approach', actions:['Identify a destination', 'Choose between traversable routes', 'Reach the destination'], complete:'At least two routes with different terrain connect the same start and destination.'},
  {id:'ability-gate', name:'Acquire access to a passage', actions:['Encounter a blocked passage', 'Acquire an ability', 'Traverse the passage'], complete:'The same passage becomes traversable when the player gains the ability.'},
  {id:'place-ball', name:'Place a ball in a target', actions:['Take control of a ball', 'Place it in the hole'], complete:'The ball enters the target.'},
  {id:'find-place-ball', name:'Find and place a ball', actions:['Find the ball', 'Take control of it', 'Place it in the hole'], complete:'The player locates a previously unknown ball and puts it in the target.'},
  {id:'pursuit', name:'Pursue and defeat a target', actions:['Locate a target', 'Chase it', 'Defeat it'], complete:'The pursued target is defeated.'}
];

export const retrospective = {
  title:'The Guardian · 50 best games of the 21st century',
  date:'2019-09-19', size:50,
  url:'https://www.theguardian.com/games/2019/sep/19/50-best-video-games-of-the-21st-century',
  basis:'Both original releases appear in the same dated editorial list. Positions retain the full list’s scale.',
  positions:{'dark-souls':3,halo:7}
};

export const museumGames = [
  {id:'dark-souls', title:'Dark Souls', edition:'2011 original', terms:['linked-route','shortcut-return'],
    excerpt:'Undead Parish and Firelink Shrine', neighbor:'Crosswell',
    adaptation:'Climb the aqueduct to the Parish gallery, then drop to the shrine landing. The original church lift is compressed into a playable one-way descent.',
    visits:[['museum-dark-souls','Visit the Parish shortcut']],
    sources:[
      {title:'Dark Souls Design Works · developer interview',url:'https://www.barnardtranslations.com/post/dark-souls-design-works',basis:'Miyazaki describes Firelink as a small hub connected to many places. This explains the choice of a hub-and-return excerpt.'},
      {title:'DS Map · Undead Parish',url:'https://dsmap.link/en/ds1/undead-parish/',basis:'The area guide identifies the Parish lift and its Firelink endpoint. It supplies the particular connection used for the adaptation.'}
    ]},
  {id:'halo', title:'Halo: Combat Evolved', edition:'2001 original', terms:['linked-route','approach-choice'],
    excerpt:'The Silent Cartographer', neighbor:'West community dock',
    adaptation:'Roll along the open beach or climb the inland saddle. Both approaches lead to the installation entrance.',
    visits:[['museum-halo','Visit the Cartographer landing']],
    sources:[
      {title:'Halo Waypoint · Inside Infinite, February 2021',url:'https://www.halowaypoint.com/news/inside-infinite-february-2021',basis:'Gameplay director Troy Mashburn recalls the island landing and the choice to travel on foot or in a vehicle. He identifies the mission as an influence on later design. The exhibit adapts that freedom into two routes for the sphere.'}
    ]},
  {id:'hollow-soul', title:'Hollow Soul', edition:'MAX Engine campaign', terms:['linked-route'],
    excerpt:'Crosswell and Tinwater', neighbor:'Parish shortcut',
    adaptation:'Two outdoor cuts preserve the native order of rooms from an opening to its dungeon. Enter the cabinet to explore the broader campaign.',
    visits:[['native-dock-crosswell','Visit Crosswell'],['native-dock-tinwater','Visit Tinwater'],['hollow-soul-cabinet','Open the Hollow Soul cabinet']],
    sources:[
      {title:'Hollow Soul · native room survey',url:'https://github.com/phairo-enterprises/bus/blob/gh-pages/plate/hollow-soul-native-geometry.js',basis:'The campaign export supplies the room boundaries, positions and contacts.'},
      {title:'Hollow Soul · Crosswell and Tinwater cuts',url:'https://github.com/phairo-enterprises/bus/blob/gh-pages/plate/hollow-soul-supercuts.js',basis:'The authored selection names the five connected spaces in each cut and projects their original coordinates into the courtyard.'}
    ]}
];

export function gamesForFunction(id) {
  return museumGames.filter(game=>game.terms.includes(id));
}
