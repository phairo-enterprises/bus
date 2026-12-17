import {engineSystemLessons} from './tutorial-lessons-systems.js';
import {engineFieldLessons} from './tutorial-lessons-field.js';

const categories = [
  {id:'movement', title:'Movement', color:'#79e5c6'},
  {id:'render', title:'Camera & rendering', color:'#80c8ff'},
  {id:'editor', title:'Map editor', color:'#e2cf82'},
  {id:'world', title:'World & plates', color:'#d3a5fa'},
  {id:'network', title:'Multiplayer & proof', color:'#9baeff'},
  {id:'field', title:'Field delivery', color:'#f4b77e'},
  {id:'play', title:'Games & controls', color:'#f39eaf'}
];

// A script can be taught by any guide. Its location, links and exercise belong
// to the lesson, so changing the instructor cannot change the route or rules.
function room(category,id,title,script,exercise,related=[],status='engine'){
  return {category,id,title,script,exercise,related,status};
}

const worldLessons = [
  room('world','world-plates','Standing on a plate',[
    'A plate supplies a footprint and a supporting surface. Its height can vary along either axis. The simulation checks the surface beneath the feet at the current position.',
    'Two plates can overlap in plan view. A bridge above a cave gives the same horizontal coordinates two different routes. Height and approach determine which floor supports the sphere.'
  ],'Take the lower route beneath a raised slab. Compare its floor height with the upper route at the same horizontal position.',['editor-footprint','render-minimap','world-gravity']),
  room('world','world-gravity','The gravity boundary',[
    'Gravity occupies the space above the courtyard’s starting elevation, including gaps. Below the boundary, a falling body carries its velocity through the void.',
    'A jump from the void can carry the sphere back into gravity. Follow the ascent, its reversal and the return below the field. A recall breaks the trajectory and clears the drift.'
  ],'Predict where an upward-moving sphere starts to slow. Compare that height with the tops of neighboring slabs.',['world-plates','move-teleport']),
  room('world','world-mobile','Moving ground & parked bodies',[
    'A position on moving ground has a local offset and a world position. A rider standing still relative to a slab can travel as the slab moves.',
    'Parking a body leaves it at its own station. Taking another seat or returning to a cabinet has to preserve the association between body, place and session.'
  ],'Track a spot on a moving plate and a spot on the courtyard floor. Which coordinate stays constant for a rider on the plate?',['world-plates','net-arrival','play-cabinets']),
  room('world','world-stack','Stacking and plate budgets',[
    'The plate design budgets geometry, collision work, strength and motion. Stacking plates lets builders put more resources in one location. A linked construction can behave differently from a single mobile plate.',
    'A detailed chair and a chair that is expensive to push use different parts of that budget. More polygons alone do not specify mass or collision strength.'
  ],'Allocate a limited geometry budget between a chair silhouette and its contact surfaces. Identify which change affects hauling.',['world-furniture','world-seam','editor-shapes'],'lesson'),
  room('world','world-seam','Seams, witnesses & schisms',[
    'A seam is a boundary between coordinate spaces. Two sides can describe the same crossing from their local frames. The traversal and its witnesses give a basis for reconciling those descriptions.',
    'The schism design freezes disputed time. Ordinary streaming of a verified terrain chunk is a different event and can finish without a dispute.'
  ],'Follow a rider across a seam. If the two sides disagree, preserve the last agreed tick, both claimed poses and the supporting observations.',['editor-streaming','net-replay','field-traversal'],'lesson'),
  room('world','world-dev','Point, link & digital world portals',[
    'A new player starts with no owned portals. Earn a point portal and place it where others can use it. Two point portals can form a race link. The network tracks point and link uses separately.',
    'Earn the digital world tier to place a walk-through opening. Each opening has its own landing near the center of its owner’s world. The unnamed architect’s openings lead to the central area of World’s Fastest. Owners control access and can share permissions.'
  ],'Follow a route between two points. At a digital world portal, identify its owner, cross the opening and locate its return mouth.',['field-passapp','play-cabinets','move-teleport'],'lesson'),
  room('world','world-furniture','License, haul & handoff',[
    'In the local housing scenario the issuer sets a furniture license and participants set sale terms. The furnishing has its own support plate. A sale creates a destination.',
    'Move the supporting plate to its dock, then move the contents to the requested spot. The carrier, current holder and eventual owner can be different people.'
  ],'Inspect a furnishing before and after its plate docks. Which position must still change before the recipient can accept it?',['field-custody','world-mobile','world-stack']),
  room('world','world-bots','Resident population',[
    'The sandbox has a register of humans and bots. Only a small selection of nearby residents needs a visible body at once. A resident can have a route, a preferred meal or a period of rest.',
    'A teaching script can be assigned to a registered bot. Changing the instructor in this room reuses the same script and demonstration.'
  ],'Change the instructor, then repeat the lesson. Compare the bot identifier and the words it teaches.',['play-teach','world-dining','net-straw']),
  room('world','world-dining','Restaurant stops & routing',[
    'A resident can go from a home position to a restaurant, pause for a meal and return. The resident register records hunger, the chosen food and the activity.',
    'The player can also carry a parcel between counters. The food remains assigned to its delivery until the right counter receives it.'
  ],'In Restaurants & routing, inspect a resident’s hunger and recent foods. Compare this with the carried parcel shown at a counter.',['field-delivery','world-bots']),
  room('world','world-support','Whole-plate subscriptions',[
    'The editor can direct a whole plate’s support toward another plate or a named cause. Separately, a shared library subscription imports a published plate or one published item.',
    'Players choose which published map excerpts meet in the world. Several plates can represent the same game. Gravy Globs pay for handles and renames. Community support decides which excerpts appear.'
  ],'Inspect the support destination on a local plate. Then find the subscription control for a single item in a published plate.',['editor-shapes','net-proof']),
  room('world','world-svr','Scaling Veridical Realities',[
    'SVR relates a claim to the observations that support it. A local simulation, a recorded traversal and an independently witnessed event carry different evidence.',
    'For a delivery, separate the location claim, the travel claim and the claim that a particular parcel changed hands. Each can be checked on its own.'
  ],'Give one piece of evidence for each of those three claims at the same porch. Identify which evidence another observer could reproduce.',['field-custody','field-traversal','net-proof'],'lesson')
];

const networkLessons = [
  room('network','net-arrival','Local play & online admission',[
    'The title, local courtyard and shared world use the same game shell. A player can enter and move locally before requesting a network seat.',
    'Admission requires a reachable host. A failed join should leave local play and the active local body available. A successful join establishes a shared seat.'
  ],'Move a few steps in local play. At Backup Strats, choose Play online, type a player name, and choose Play. Online session shows nearby players when live. With a second player on the same host, take turns moving and have each person confirm the other sphere moved; your own motion alone can also happen locally. Watch Rat Race uses a feed without taking a racer seat. If Shared connection interrupted appears, choose Rejoin shared world, Resume saved World position when offered, or Continue locally.',['world-mobile','net-straw','play-cabinets']),
  room('network','net-straw','Strawmen & peer rendezvous',[
    'A strawman gives a participant a cheaper representation between observations. The rendezvous introduces peers. A direct channel can then carry eligible nearby interactions.',
    'A predicted pose can be drawn while the next sample is in flight. Record the last observed tick so the prediction can be revised.'
  ],'Mark one observed position and two predicted positions on a short route. When a new observation arrives, identify which marks can be replaced.',['net-packs','net-replay','render-bands']),
  room('network','net-packs','Front, middle & back packs',[
    'Rat Race groups a field of up to 100 racers into front, middle and back packs. Racers in another pack can appear through lower-frequency strawman updates.',
    'Physical rank and projected rank have separate meanings. A projected pass can appear between updates before an actual gate result establishes the order.'
  ],'Follow two racers on opposite sides of a pack boundary. Which new observation would confirm a projected overtake?',['net-contact','net-straw','play-rat']),
  room('network','net-contact','Contact & rollback',[
    'One racer can see an overlap that the other racer never claims. Under the pack rule, unilateral contact phases through. Reciprocal claims can trigger reconciliation and rollback.',
    'A corrected result needs the participating bodies, input history and disputed tick. A screenshot of overlap gives only one view.'
  ],'Compare two runs at the same corner. In one, a single peer reports contact. In the other, both peers report it. Predict which run needs reconciliation.',['net-packs','net-replay']),
  room('network','net-rings','Proximity & handoff',[
    'The design uses tunable rings to change a remote player’s update and interaction level as distance closes. Two nearby players can exchange the detail needed for a shared event.',
    'Whisper has its own contact condition. Seeing a strawman or entering the visible range does not establish permission to whisper or to act as a witness.'
  ],'Place a distant observer, a nearby racer and a body in whisper contact. For each, name the observation or action the distance permits.',['net-speech','net-straw','world-seam'],'lesson'),
  room('network','net-speech','Spatial speech & whisper',[
    'World speech has a position and a draw distance. Text attached to a distant body can disappear when it is out of view. Local speech and direct peer delivery have different recipients.',
    'Whisper checks the eligible pair’s positions. Regular chat, a private whisper and an audio entry each carry information about the speaker and its intended audience.'
  ],'Compare a speech marker beside its speaker with the same marker beyond the draw distance. Before sending a whisper, check body contact and the connection.',['net-rings','render-minimap','net-wait']),
  room('network','net-wait','Wait 4 Me & admission',[
    'Rooms can be nested. Capacity, approval, visibility and speech permissions apply to the selected room. Waiting for a seat and occupying a seat are distinct states.',
    'When an occupant leaves, an eligible queued visitor can advance. A child room can still count toward the enclosing room’s occupancy.'
  ],'Give an outer room one seat. Place one visitor inside a child room and another in the queue. Predict what changes when the first visitor leaves.',['field-wait','net-speech']),
  room('network','net-replay','Replays, Rationalizer & leagues',[
    'A Gravy Glob replay records admitted inputs and timing under an identified physics and terrain revision. Replaying that sequence can establish whether the same contacts occur.',
    'The wider Rationalizer design compares a claimed history with what the inputs and observations permit. A league can admit a particular ruleset and distinguish a stock run from a custom one.'
  ],'Hold the input tape fixed and change the movement table. Explain why a different result needs its own ruleset identity.',['move-properties','net-proof','play-globs']),
  room('network','net-proof','Encyclopedia of Proofs',[
    'A source receipt binds a source identity, a version fingerprint and an excerpt to a claim. The excerpt gives another reader a precise place to inspect.',
    'Two copies of one receipt trace back to one observation. Independent witnesses can add evidence from a different origin.'
  ],'Trace an invoice and its receipt to the cited source. Count how many separate observations actually support the stated delivery.',['net-textme','world-svr','field-custody']),
  room('network','net-textme','TextMe & Axiom Gauge',[
    'TextMe represents invoices and receipts. A receipt can refer to an invoice by identifier and fingerprint. A document can also cite an Encyclopedia of Proofs excerpt.',
    'Software and protocols can compete as candidate standards. A ballot and an Axiom Gauge assessment identify a version, criteria and evidence. A popular candidate and a successful usability trial answer different questions.',
    'In the courtyard Gauge, open a category to see its definition and measured viewing cost. Subscribe to cover that cost. A super subscription adds a donation while preserving one vote per subscriber.'
  ],'Compare two versions of one invoicing standard. Attach a trial result to the version that was actually tried.',['net-proof','field-custody']),
  room('network','net-tariff','Metering a network action',[
    'A network receipt can report observed bytes, time or other measurements. A publisher can specify rates per transport and a fixed fee in integer subunits.',
    'A missing measurement leaves a cost unresolved if its rate is nonzero. A known zero rate gives that term a cost of zero.'
  ],'A request has a known byte count and an unknown energy reading. Predict what can be quoted with a zero energy rate, then with a positive rate.',['net-textme','net-arrival']),
  room('network','net-spectate','Spectator & official screens',[
    'A race viewer samples a feed without taking a player seat. A local program view or cabinet feed can display the result from its own camera.',
    'The official Rat Race screen design adds a limited count, viewer-based size and authentication. An attached video source alone supplies none of those guarantees.'
  ],'Compare the identity of a racer, the source of a screen and the audience of a broadcast. Identify which record would authorize an official screen.',['play-screens','play-rat','net-proof'])
];

const playLessons = [
  room('play','play-teach','Teach a script',[
    'A lesson is a title, a sequence of teaching lines and a practical exercise. The bot supplies the voice and identity. The same lesson can be taught by any selected instructor.',
    'Open Write a teaching script, give the lesson a title and enter one line per step. Save it in this room, then switch instructors and read the same script again.',
    'Return to local play. Open Saved work, MAX Studio, Game brief and New brief. Describe loading a van in 60 seconds, choose trunk space and supplies, then select Draft locally.',
    'In Review edits, check the six placements. Choose Swap east and west, then check the new positions. Approve the private fork, press Play, carry an item to the van and Stow. Discard to return to your parked World.'
  ],'Write two lines that distinguish arriving at a porch from handing over a meal. Ask two different bots to teach them.',['world-bots','field-delivery']),
  room('play','play-input','QWERTY, touch & gamepad',[
    'The command board presents the actions available in the current context. A physical key, a gamepad or a touch control can invoke the same game action.',
    'The input bumper has keyboard and pointer functions. A camera change, a text field and an active lesson change where input should go.',
    'In play, Tilde opens or closes the menu. The bumper can pin it open. Inside a menu, Back goes up one level. While typing, Backspace edits the current field and Enter submits it.',
    'To reopen the input grid from the menu, choose System, then Grid. Entering a game by name uses that same keyboard: choose the destination, type the name, then press Enter.',
    'In local play, open Saved work, MAX Studio and Flight. Choose Record, name the flight, then press Rise and Finish recording. Replay from the same view and compare the trace. Back restores your player.'
  ],'Move in the world, open a lesson and focus its text field. Type a movement key there. Close the lesson and try the movement binding again.',['move-properties','play-title']),
  room('play','play-title','Title inside the world',[
    'Initiate Immersion opens the title experience. Entering the arcade reveals playable cabinets inside World’s Fastest. The same sphere can approach a screen before an online seat exists.',
    'The outer title also has an artifact-control tutorial for rotation, color and free camera. The physical rooms here teach the engine behind the world.'
  ],'Locate a cabinet’s title while standing in the courtyard. Identify the outer world that still holds the avatar.',['play-cabinets','net-arrival']),
  room('play','play-cabinets','Cabinet portals & loading zones',[
    'A distant cabinet can display a small image. Up close, supported cabinets show the destination through the glass. Moving the viewpoint changes the preview.',
    'Load opens a two-ended pill. The departure end preserves the view from World’s Fastest. The far end shows the selected game’s start. Crossing its green gate removes the pill and begins play. The amber gate leads back.'
  ],'Load Rat Race, look back at the departure end, then walk across the pill. Compare the terrain at the green gate with the race start.',['world-dev','render-bands','play-screens']),
  room('play','play-screens','Screen feeds & OBS',[
    'A cabinet can display its game feed, inherit a shared source or use a source assigned to that cabinet. Capture resolution belongs to the display separately from the source.',
    'The OBS program view is another observer. What the observer sees, which feed a cabinet uses and who may operate the seat are separate choices.'
  ],'Trace a shared source to two screens. Change one screen’s source and identify which screen still inherits the shared feed.',['net-spectate','play-cabinets']),
  room('play','play-zero','Subgame Zero & Tag Pads',[
    'The campaign follows Gravy Guy and the recruitable Tangy Tie, Spicy Spy, Dicey Dive and Janky Jai. Unlocks and equipment belong to the active file and character.',
    'A Tag Pad gives access to available members. Matching numbered pads can connect destinations. Carrying or placing a pad changes where the player can switch.'
  ],'At a Tag Pad, compare the recruited characters and their inventory. Switch character, then inspect the equipment again.',['move-gears','play-globs','move-teleport']),
  room('play','play-globs','Gravy Globs & equipment',[
    'A Glob is collected by contact in three dimensions. The Magnet Shield can move nearby Globs toward the player. Replaying a collection needs the applicable terrain, equipment and input history.',
    'Gun Power Units and nozzle modes belong to the save file. World’s Fastest uses proof of Subgame Zero objectives to mine the unnamed architect’s currency, Gravy Globs. Printing makes a reserve. An earned award releases units from that reserve into circulation.',
    'A creator can name a currency and offer it for an objective such as walking, running or driving. Server donations are accounted for separately.'
  ],'Collect a Glob in Subgame Zero. Trace the replay to its World’s Fastest award and compare the reserve and the player balance.',['net-replay','play-zero']),
  room('play','play-rat','Rat Race & course gates',[
    'The local Jungle trial requires its gates in order. A race feed identifies each racer, gate progress and rank. A spectator can watch those records without becoming a competitor.',
    'The larger Rat Race design adds the 100-player field and pack interactions. A solo gate trial exercises course ordering with a single body.'
  ],'In local play open Cabinets → Practice Safe Side Jungle. Press V for Map, choose Levels and its number range, then select 87. Focus the cabinet glass, focus again to drive its map avatar, then enter first person from that same body. Open Map and choose another level without ending the walk: the route changes from where your avatar is standing. Use Map and Backspace to step back through the views; leave the cabinet to return to the parked World player. A walk does not award race wins or secret-mission credit. In the separate Jungle trial, compare skipping a gate with taking them in order.',['net-packs','net-spectate','net-contact']),
  room('play','play-revive','MAX! Level Revive',[
    'Subgame Zero, Rat Race and MAX! Level Revive share the creator district’s starting ground.',
    'The Revive cabinets are exhibits. A visit leaves the player in World’s Fastest.'
  ],'Find the shared starting ground and the two landing pads in the creator district.',['play-cabinets','net-replay']),
  room('play','play-hollow','The Hollow Soul district',[
    'Hollow Soul has its own starting ground on the Dark Souls side of the unnamed architect’s creator area. Its district connects the campaign environments in World’s Fastest.',
    'Across the creator area, Grand Theft Auto AI faces the AI district, near Jet War and the GTA V and VI areas.'
  ],'Find Hollow Soul on the creator-area edge. Compare its starting ground with the shared Subgame Zero, Rat Race and Revive start.',['play-cabinets','world-dev'])
];

const lessons = [...engineSystemLessons,...worldLessons,...networkLessons,...engineFieldLessons,...playLessons];
const byId = new Map(lessons.map(lesson => [lesson.id, lesson]));
export const EngineLessons = {categories, lessons, byId};
