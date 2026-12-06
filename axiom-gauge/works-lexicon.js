// Every claim belongs to one edition. Only claims about the selected criterion
// participate in a comparison. A source's discovery label contributes no score.
export const functionalAxes = [
  {id:'real-time-combat', medium:'game', name:'Fight while the opponent acts',
    test:'During an encounter, can an opponent attack while the player is moving or choosing a response?'},
  {id:'stat-resolution', medium:'game', name:'Change combat strength through stats',
    test:'Does changing a character stat alter offensive or defensive strength in battle?'},
  {id:'timed-command', medium:'game', name:'Time an input to change its result',
    test:'During the same action or incoming attack, does the moment of a button press change the result?'},
  {id:'party-turns', medium:'game', name:'Choose party actions in turns',
    test:'Does combat wait for a party member to select an action on an assigned turn?'},
  {id:'local-versus-seats', medium:'game', name:'Compete on one split screen', unit:'players',
    test:'How many people can compete simultaneously on one console in a local split-screen match?'},
  {id:'co-op-campaign', medium:'game', name:'Play the campaign together on one console', unit:'players',
    test:'How many people can simultaneously play campaign missions on a single console in local co-op?'},
  {id:'tire-contact-samples', medium:'game', name:'Model tire contact with the track', unit:'points per tire',
    test:'How many separate tire-to-track contact points does the physics model sample per tire per update?'},
  {id:'collision-boost', medium:'game', name:'Gain speed by bumping a rival',
    test:'Under a stated track condition, does contact with a rival trigger a speed boost?'},
  {id:'vector-traversal', medium:'game', name:'Vector Traversal',
    test:'Does the player steer a moving body through space to reach a destination? Record the start, allowed movement and finish condition.'},
  {id:'finish-order', medium:'game', name:'Place by finish order',
    test:'If two competitors swap finishing positions, does the outcome of that race change?'},
  {id:'elapsed-time', medium:'game', name:'Compare elapsed times',
    test:'Does completing the same course in less time improve the recorded result?'},
  {id:'time-limit', medium:'game', name:'Meet a deadline',
    test:'Does reaching a time limit before the objective change the outcome? Record what happens when time expires.'},
  {id:'health-bar', medium:'game', name:'Read health from a bar',
    test:'Does damage change the filled length of a bar that represents remaining health? Identify whose health the bar displays.'},
  {id:'health-depletion', medium:'game', name:'Trigger an outcome at zero health',
    test:'Does exhausting a character’s health trigger an observable change? Record who loses health and what happens next.'},
  {id:'run-reset', medium:'game', name:'Restart a run after defeat',
    test:'After defeat, does the player start a fresh run from its opening? Record what progress resets.'},
  {id:'layout-generation', medium:'game', name:'Generate a route for each run',
    test:'Does the game generate the arrangement of playable spaces for a new run? Identify how the arrangement is selected.'},
  {id:'persistent-upgrade', medium:'game', name:'Carry an upgrade into a new run',
    test:'After a run ends, does an upgrade earned during that run still change the character’s abilities in the next one?'},
  {id:'journeying-party', medium:'anime', name:'Follow a group on a continuing journey',
    test:'Does a recurring group travel together across locations in pursuit of a shared objective?'},
  {id:'family-rescue', medium:'anime', name:'Set out to rescue a family member',
    test:'Does a threat to a named relative set the central journey in motion?'}
];

// These prompts group independent observations. Only edition-level claims can
// establish that a game has a mechanic or qualify it in a comparison.
export const genreQuestions = [
  {name:'Racing and Vector Traversal',
    guidance:'Racing is an example of Vector Traversal. Trace one route, then check how the event determines its result.',
    axes:['vector-traversal','finish-order','elapsed-time']},
  {name:'Timers',
    guidance:'Record when the clock starts and stops, what the displayed number measures, and what changes at expiry.',
    axes:['elapsed-time','time-limit','timed-command']},
  {name:'Health',
    guidance:'Identify the character, observe how damage is displayed, and follow the same health value down to zero.',
    axes:['health-bar','health-depletion']},
  {name:'What is an RPG?',
    guidance:'The RPG definition awaits the architect’s review. Compare two encounters in a named edition and record the effects of stats, turn order and input timing.',
    axes:['stat-resolution','party-turns','real-time-combat','timed-command']},
  {name:'What is a roguelike?',
    guidance:'The roguelike definition awaits the architect’s review. Compare two runs of the same edition and record changes in layout, losses at defeat and progress carried forward.',
    axes:['run-reset','layout-generation','persistent-upgrade']}
];

const haloManual = {title:'Bungie and Microsoft · Halo Xbox manual, Multiplayer',
  url:'https://www.halopedia.org/images/2/2a/HCE_Xbox_Manual.pdf#page=14'};
const gearsManual = {title:'Microsoft · Gears of War Xbox 360 manual',
  url:'https://www.gamesdatabase.org/Media/SYSTEM/Microsoft_Xbox_360/Manual/formated/Gears_of_War_-_2006_-_Microsoft.pdf#page=13'};
const darkSoulsManual = {title:'FromSoftware · Dark Souls PS3 manual, actions and character stats (Japanese)',
  url:'https://media.fromsoftware.jp/fromsoftware/jp/static/pdf/086_DARK_SOULS.pdf'};
const marioBattle = {title:'Nintendo · Battling in Super Mario RPG',
  url:'https://www.nintendo.com/us/whatsnew/heres-all-you-need-to-know-about-battling-in-super-mario-rpg/'};
const marioKartManual = {title:'Nintendo · Mario Kart 8 Wii U manual, Grand Prix and Time Trials',
  url:'https://csassets.nintendo.com/noaext/image/private/t_KA_PDF/manual-WiiU-Mario_Kart_8#page=24'};
const forzaPhysics = {title:'Forza Support · Changes to the tire simulation',
  url:'https://support.forza.net/hc/en-us/articles/17466893801619-Forza-Motorsport-June-2023-Update'};
const jojoSynopsis = {title:'JoJo official portal · Stardust Crusaders series introduction',
  url:'https://jojo-portal.com/en/anime/sc/'};

function present(axisId, detail, source, value) {
  return value === undefined ? {axisId, status:'present', detail, source}
    : {axisId, status:'present', detail, source, value};
}

export const outsideWorks = [
  {id:'halo', title:'Halo: Combat Evolved', series:'Halo', medium:'game', edition:'Xbox · 2001',
    discovery:{label:'FPS',url:'https://www.metacritic.com/game/halo-combat-evolved/?platform=xbox'},
    claims:[
      present('real-time-combat','On the Silent Cartographer beach, Marines and enemies exchange fire as the player moves between foot and vehicle combat.',
        {title:'Halo Waypoint · Troy Mashburn recalls the Silent Cartographer',
          url:'https://www.halowaypoint.com/news/inside-infinite-february-2021'}),
      present('local-versus-seats','Four people can join a split-screen multiplayer match on the same Xbox.',haloManual,4),
      present('co-op-campaign','Two people can play through the campaign together on one Xbox.',haloManual,2)
    ]},
  {id:'gears', title:'Gears of War', series:'Gears of War', medium:'game', edition:'Xbox 360 · 2006',
    discovery:{label:'Third Person Shooter',url:'https://www.metacritic.com/game/gears-of-war/?platform=xbox-360'},
    claims:[
      present('real-time-combat','The player can move into cover under fire and lean out to shoot.',gearsManual),
      present('timed-command','A second press during a reload can shorten it. Missing the timing can jam the weapon.',gearsManual),
      present('local-versus-seats','Two people can play a local one-on-one match in split screen.',gearsManual,2),
      present('co-op-campaign','Two people share one Xbox 360 to play the campaign as Marcus and Dom.',gearsManual,2)
    ]},
  {id:'dark-souls', title:'Dark Souls', series:'Dark Souls', medium:'game', edition:'PlayStation 3 · 2011',
    discovery:{label:'Action RPG',url:'https://www.metacritic.com/game/dark-souls/'},
    claims:[
      present('real-time-combat','An enemy swing continues as the player chooses whether to guard or parry.',darkSoulsManual),
      present('stat-resolution','Strength and Dexterity can increase attack power. The weapon determines how strongly each stat contributes.',darkSoulsManual),
      present('timed-command','With a suitable off-hand item, a parry timed to intercept an attack creates an opening for a riposte.',darkSoulsManual)
    ]},
  {id:'super-mario-rpg', title:'Super Mario RPG', series:'Super Mario', medium:'game', edition:'Nintendo Switch · 2023',
    discovery:{label:'JRPG',url:'https://www.metacritic.com/game/super-mario-rpg/details/'},
    claims:[
      present('party-turns','Each ally and enemy takes a turn. On a party turn the player selects a command.',marioBattle),
      {axisId:'real-time-combat',status:'absent',detail:'Enemies wait their turn while the party selects its next command.',source:marioBattle},
      present('timed-command','A precisely timed button press can strengthen an attack or reduce the damage taken from a hit.',marioBattle),
      present('stat-resolution','Building a chain of successful Action Commands can boost the party’s combat stats.',marioBattle)
    ]},
  {id:'mario-kart-8', title:'Mario Kart 8', series:'Mario Kart', medium:'game', edition:'Wii U · 2014',
    discovery:{label:'Auto Racing',url:'https://www.metacritic.com/game/mario-kart-8/?platform=wii-u'},
    claims:[
      present('collision-boost','On an anti-gravity section, bumping another racer activates a Spin Boost.',
        {title:'Nintendo · Anti-gravity racing in Mario Kart 8',
          url:'https://www.nintendo.com/en-gb/News/2014/April/New-items-characters-and-courses-make-for-gravity-defying-fun-in-Mario-Kart-8-launching-May-30th-on-Wii-U-870260.html'}),
      present('vector-traversal','The driver steers from the starting grid around the selected course to its finish.',marioKartManual),
      present('finish-order','In Grand Prix, finishing position determines the points a driver earns for each race.',marioKartManual),
      present('elapsed-time','In Time Trials, a faster solo finish replaces the course record and saves a new ghost.',marioKartManual)
    ]},
  {id:'forza-motorsport', title:'Forza Motorsport', series:'Forza Motorsport', medium:'game', edition:'Xbox Series X|S · 2023',
    discovery:{label:'Auto Racing Sim',url:'https://www.metacritic.com/game/forza-motorsport/?platform=xbox-series-x'},
    claims:[
      present('tire-contact-samples','Each tire samples the track at eight points per update. The simulation runs 360 updates per second.',forzaPhysics,8)
    ]},
  {id:'forza-motorsport-7', title:'Forza Motorsport 7', series:'Forza Motorsport', medium:'game', edition:'Xbox One · 2017',
    discovery:{label:'Auto Racing Sim',url:'https://www.metacritic.com/game/forza-motorsport-7/details/'},
    claims:[
      present('tire-contact-samples','The preceding Motorsport tire model sampled one point on the track per update at 60 updates per second.',forzaPhysics,1)
    ]},
  {id:'disney-illusion-island', title:'Disney Illusion Island', series:'Disney Illusion Island', medium:'game',
    edition:'Nintendo Switch · 2023', brands:['Disney'],
    discovery:{label:'Metroidvania',url:'https://www.metacritic.com/game/disney-illusion-island/details/'},
    claims:[
      present('co-op-campaign','Four people can explore Monoth together on one Switch. A companion can drop a rope so the others can follow.',
        {title:'Nintendo · Disney Illusion Island couch co-op',
          url:'https://www.nintendo.com/us/whatsnew/disney-illusion-island-available-now-on-nintendo-switch/'},4)
    ]},
  {id:'one-piece', title:'One Piece', series:'One Piece', medium:'anime', edition:'TV anime · 1999 series',
    discovery:null, claims:[
      present('journeying-party','Luffy and his crew sail in search of the treasure left by the Pirate King.',
        {title:'Toei Animation · One Piece series catalog',url:'https://www.toei-animation.com/catalog/one-piece/'})
    ]},
  {id:'jojo', title:'JoJo’s Bizarre Adventure: Stardust Crusaders', series:'JoJo’s Bizarre Adventure', medium:'anime',
    edition:'TV anime · Stardust Crusaders', discovery:null, claims:[
      present('journeying-party','Jotaro travels with Joseph and their companions to Egypt in pursuit of DIO.',jojoSynopsis),
      present('family-rescue','Jotaro undertakes the journey to save his mother, Holly, after DIO’s return.',jojoSynopsis)
    ]}
];

// Rank only comparable, documented observations. Membership in a yes/no
// category is a tie. An absent feature and an unassessed work are both
// unranked; the former retains the evidence that established its absence.
export function rankWorks(axisId, works = outsideWorks) {
  const axis = functionalAxes.find(item => item.id === axisId);
  if (!axis) return [];
  const ranked = [], unranked = [];
  for (const work of works) {
    if (work.medium !== axis.medium) continue;
    const claim = work.claims.find(item => item.axisId === axisId) ?? null;
    const row = {work, claim, rank:null};
    if (claim?.status === 'present' && (!axis.unit || Number.isFinite(claim.value))) ranked.push(row);
    else unranked.push(row);
  }
  if (axis.unit) ranked.sort((a,b) => b.claim.value - a.claim.value);
  let rank = 1;
  for (const [index,row] of ranked.entries()) {
    if (axis.unit && index && row.claim.value !== ranked[index-1].claim.value) rank = index + 1;
    row.rank = rank;
  }
  return ranked.concat(unranked);
}
