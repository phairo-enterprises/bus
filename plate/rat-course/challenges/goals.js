// Super Jump Ball defines objectives and many destinations, not final contact
// coordinates. Each sequence is a practice adaptation. All contact
// names below resolve in the same terrain model as the player.
import {isExhibition} from './missions.js';
import {coils} from '../atlas/chaos.js';
import {gauntletChecks} from '../atlas/gauntlet.js';
import {cityMarks} from '../atlas/metropolis.js';
const short=k=>k.slice(8);
const list=a=>a.map(x=>Array.isArray(x)?x:[x]);
const names=(prefix,n,start=1)=>Array.from({length:n},(_,i)=>prefix+(i+start));
const specials={
 1:['ordered','Pass the three gold gates in order and cross the separate finish.'],
 4:['ring','Launch through the center of the suspended ring.'],
 8:['flag','Carry the flag to the peak. Return the new flag to the peak to win.'],
 18:['market','Take the goods back to the bank. Highest value wins after the last delivery.'],
 22:['maze','Reach the lit galleries. Find the rotating exit.'],
 25:['pairs','Use MAP at each door and its far exit. Collect five surface marks in any order.'],
 28:['target','Claim the ring on each shrinking target. Land on the sixth.'],
 30:['sudden','Reach 10,000. Simultaneous leaders race for another 10.'],
 32:['elimination','Survive the skatepark. Last racer still in play wins.'],
 35:['vessel','Reach the ship before the last switch opens the goal.'],
 38:['hills','Visit all four summits in order. Clear the three tests in any order on the third.'],
 39:['wings','Solve the entrance, visit all four wings, then use the exit lift.'],
 53:['defense','Open both switches on either climb. Take the summit and clear the challengers.'],
 76:['vessel','Be aboard the train as the last signal opens the destination.'],
 91:['survival','Stay on the ice. The last survivor wins.'],
 92:['relay','Ten runners hand off. The winning team splits for the final climb.'],
 93:['eyes','Both eyes and the brain open the top for everyone.'],
 94:['team','Five per team. One side must remain.'],
 95:['elimination','Survive the upper cups and return maze.'],
 96:['relay','Four runners carry one relay through the drag course.'],
 99:['endure','Keep coins in reserve. Super radar costs five and pays all survivors five.'],
 100:['duel','One against the field. Pass either wing above the court and loop back to the mansion.']
};
// The named destinations and checks in this table are proposed practice
// rules. Open courses keep their direct lines unless the circuit would
// terminate early or a required landmark needs an approach. Side routes
// stay available. A description of a path does not assert a ball ability.
const courseNotes={
 2:['Cross the notch or the narrow rear ledge. Reach the upper peak and take the descent.',['upper-cap']],
 3:['Chain jumps up the left, center or right column. All three meet at the summit.'],
 5:['Race downhill through eight banks. The low garage road climbs back to the launchers.'],
 6:['Keep your line through nine steep wall turns. A wide turn can throw you off the next ledge.'],
 7:['Run the beach or climb the scaffold. Both routes finish at the last quay.'],
 10:['Round the crescent along the quay, over the scaffold or across the roof. Meet at the far dock.'],
 17:['Follow the grass in the open or dip into the crevice. Return to the grass at the far side.'],
 19:['Climb from the coast to the second city. Cross west, circle the tower and cross back east to the beach.',['east-head','west-head','tower-b','west-head','east-head','lip']],
 20:['Ride the hills to the last valley. Go over the peak or skirt its shoulder for the finish.'],
 26:['Drop through the slope or take a side tunnel. Round the crest and find the downhill exit.',['crest']],
 29:['Take the fast, medium or slow spool. Cross to the fast spool for a shorter final stretch.'],
 31:['Pick a tunnel. Meet at the roller and cross the island to finish on the far lip.',['roller']],
 33:['Pass beneath the grate, cross the cliff bridge and choose a spiral at the gazebo.',['bridge','gazebo']],
 34:['Use the slopes for long jumps. Small potato landings let you skip a runway.'],
 36:['Cross the upper loop or take the cable below the tunnel to the far side of the hills.'],
 41:['Cross the loading shed. Take the east door or find the overhead path to dispatch.'],
 42:['Follow four long ridges. The visible cuts begin near the end of each of the first three ridges.'],
 43:['Reach the last terrace. The narrow shelf outside the second bend cuts across to the sixth.'],
 44:['Climb to the second summit, then take the rib or the slower third climb to the fourth.',['summit-2']],
 45:['Climb the steps to the high garden. The outside path starts halfway up the staircase.'],
 47:['Circle the volcano from inside or take the longer outside path. Pass the forge near the peak.',['forge']],
 48:['Wind through the well or skirt the outside. Cross the grate at the far end.',['grate']],
 49:['Glide past the spire or land in the basin and climb from the wash. Both reach the south landing.'],
 51:['Ride the high ridge out over the bay or cross the low wash beyond the first bank.'],
 52:['Descend four long spans. A missed jump adds a climb to the next high platform.'],
 54:['Enter the tent and head for the pool. A fall from the rope sends you down to a return maze.',['door']],
 56:['Climb to the launch and aim across the cups. The maze below leads back to the starting hill.',['launch']],
 57:['Follow the wall across the meadows. Cross the ford or climb the haystacks to cut a bend.'],
 58:['Climb from the chin to the high rim. Cross the crest to the platform.',['high-rim']],
 59:['Follow the ridge or jump from the window over the hollow. Descend from the upper peak.'],
 61:['Reach the far end of the horn through the narrow throat or around its outer tip.'],
 62:['Rise above the terraces into the canopy. Cut past the nest to land on the final perch.'],
 63:['Cross the market on the sixth span or stay in the air to the last platform.'],
 64:['Cross the clearing and bridge. Come back through the forest and stop at the original gate.'],
 65:['Join the six from the cliff. Jump to the nine and exit by the narrow path to the apron.',['nine-0']],
 66:['Cross the square and climb to the Cupcake Capitol by way of the arcade or gardens.'],
 67:['Take the upper conduit or lower canal. The cut at the top rejoins at the island.',['island']],
 68:['Leave the first peak for the gallery or suspended climb. Pass the third summit on the way to the fourth.',['summit-1','summit-3']],
 69:['Trace the six to its far bend. Jump across the gap or take the north cut. Circle the nine before returning.',['six-15','nine-3']],
 70:['Descend sixteen spans. A chute beyond the tenth leads to the final landing.'],
 71:['Find the crossing where the two tunnels meet. Stay outside the last bend to avoid the return subway.',['confluence']],
 72:['Run through the three caverns to the balcony. A high path crosses the center of the dome.'],
 73:['Meet the rails at the refuge. Take the bridges around the stump or jump across its crown.',['safe']],
 74:['Cross the suspended bridge. Follow the icy shelf or take the narrow outside turn.',['bridge']],
 75:['Pass the refuge, then follow the pool or climb over the crown. Turn east at the porch.',['safe','east']],
 77:['Head east through the junction. The lower lane rejoins the main street at the underpass.',['underpass']],
 78:['Ride the wire toward the east bend. Launch from the high shelf to the final platform.',['wire-east']],
 79:['Reach the bank by rail. Choose the fast branch or the long elbow to the far shoulder.'],
 80:['Rise from the bowl toward the ramp. Clear three landings or use the return chute.'],
 81:['Sprint past the cafeteria and across the summit. The lower cable leads straight to the finish.'],
 82:['Follow the eight downhill banks. The cheese counter cuts from the second to the seventh.'],
 83:['Descend through the rail tower. Take the grotto exit from the tunnel or follow the drainage run.'],
 85:['Run through the buried fairground to the pool. Cross above the maze or climb back through the cart.'],
 86:['Cross the exposed spine to the snowfield. The sheltered slope stays below the windward route.'],
 90:['Reach the jaw from the docks. Enter the brain by the mouth, either eye or the nose.',['jaw']],
 97:['Jump down to the slopes and aim for the last lip. Missing the transfers costs a climb back to the launch.'],
};
function checkpoints(c){
 const n=c.number,end=short(c.terminal);
 switch(n){
  case 9:return ['hall-end',['shaft','west-rail-end','east-rail-end'],'arena-one',['far-rim','side-vault','office'],['arena-two','training'],'outer-door'];
  case 11:return ['records','castle-door'];
  case 12:return ['roll-6','roll-9','roll-13'];
  case 13:return [4,9,13].map(i=>['west-','ice-','east-'].map(p=>p+i));
  case 15:return ['catacomb','base','middle-lip','back-face','window','roof'];
  case 14:return ['rim-4','rim-8','rim-12','rim-0'];
  case 16:case 64:return ['clearing','bridge-end','gate'];
  case 21:return ['mark-4'];
  case 23:return ['bough-8','crown','summit'];
  case 24:return ['west-lip',['balcony','needle'],'east-lip','east'];
  case 27:return [['inner-10','outer-10'],'inner-21','neck','inner-0'];
  case 29:return [['fast-exit','medium-exit','slow-exit']];
  case 37:return ['turn','kitchen','bar'];
  case 40:return [names('subway-',8,0)];
  case 46:return ['core','highest'];
  case 55:return ['low-tunnel',['wall','near-wall'],'lip','arch','edge','goal'];
  case 60:return ['wall-2','wall-5',['wall-8','lip-end'],'wall-9'];
  case 50:return gauntletChecks;
  case 88:return ['east','west'];
  case 98:return [...cityMarks,'far-exit'];
  case 89:return ['south','west','north','prism'];
  default:return [...(courseNotes[n]?.[1]??[]),end];
 }
}
const hints={
 9:'Dive or ride down a rail. Reach the first arena. Jump, go under or use the offices to reach the exit.',
 11:'Visit the records and take the castle passage.',
 12:'Ride to the sixth roll, take high or low snow to the ninth and finish at the far slope.',
 13:'Cross the fourth and ninth rows. Land on any floe on the far shore.',
 15:'Dive to the catacombs and climb the tower. Jump the gap and set the dial before climbing outside.',
 14:'Round all four corners above or below the ice.',
 16:'Cross the clearing and bridge. Return to the gate three times.',
 21:'Beat a registered rival with Neverbrake active at the finish.',
 23:'Climb around the tree twice. Cross the crown to the summit. A missed jump costs five or a garage return.',
 24:'Pass the west lip. Take the balcony or the needles. Round the east lip to finish.',
 27:'Cross the horn inside or outside. Return through the neck for three laps.',
 37:'Return through the kitchen to the bar for three laps.',
 40:'Take any of the eight subway lines to the far end.',
 46:'Activate the center before reaching the rooftop.',
 55:'Sneak below, gather coins on the high walls and cross the narrowing arc with coins left.',
 60:'Stay above zero from the signal. Pass the second and fifth walls, then the final wall or high lip.',
 50:'Cross the pass, inlet, third ridge, borough and turn on each of three tiers.',
 87:'Follow all 99 shared places, starting and ending at the fourth hill.',
 84:'Follow the spiral into the city and climb to its highest roof.',
 88:'Take the perimeter or cut through the court. Return from the east post.',
 98:'Pass the sixteen district landmarks, then return to the eastern finish.',
 89:'Complete the high circuit and return to the prism.'
};
export function goalPlan(model,n){
 const c=model.courses[n-1];
 if(!c||c.number!==n)throw Error('Unknown course');
 const [mode,description]=specials[n]??['path',hints[n]??courseNotes[n]?.[0]];
 const steps=mode==='duel'?list(coils):mode!=='path'?[]:n===87?
  list(model.stops.flatMap(p=>p.from===p.to?[short(p.from)]:[short(p.from),short(p.to)]).concat(short(c.entry))):list(checkpoints(c));
 const laps=[16,27,37].includes(n)?3:1;
 const contacts=mode==='pairs'?names('port-',5).concat(names('surface-',5)):
  mode==='target'?names('target-',6):mode==='eyes'?['eye-left','eye-right','brain','top']:
  mode==='hills'?['summit-1','summit-2','north-test','east-test','south-test','summit-3','summit-4']:
  mode==='flag'?['court','peak','east-post','west-post','north-post']:
  mode==='maze'?c.volumes.map(v=>short(v.id).replace('goal','gallery')).concat(['maze-east','maze-west','maze-end']):
  mode==='defense'?['switch-a-2','switch-a-7','switch-b-2','switch-b-7','platform']:
  mode==='market'?['ice-bay','north-snow','market-west','market-east','east-snow','long-dock','bank']:
  mode==='wings'?['foyer','east','lift','kitchen','stairs','hub','lava-door','river-door','forest-door','stars-door','yard','exit']:
  mode==='vessel'?['stern','deck','bow','switch-site-0','switch-site-1','switch-site-2']:
  mode==='relay'?names(n===96?'mark-':'handoff-',n===96?5:11,0).concat(n===92?['summit']:[]):
  steps.flat();
 for(const k of contacts)if(!c.sites[k])throw Error('Missing site '+n+'/'+k);
 const notes=n===1?'Gates and separate finish from the manuscript. Geometry adapted.':
  n===87?'Crossings specified for 38, 88, 89 and 98. Remaining street order and scoring are provisional.':
  n===91?'Survival above the wall. The starting ice and low shelves crack under weight in this adaptation.':
  isExhibition(n)?'Exhibition course. No authored winning condition.':
  courseNotes[n]?'Practice route. The destination and any required landings are local choices. Powers and ranking rules remain open.':
  'Based on the source objective. Contact choices, timing and tiebreaks are provisional.';
 return {mode,n,laps,steps,description,contacts,notes,reference:c.reference,
  exhibition:isExhibition(n),relaySize:n===92?10:n===96?4:0};
}
