import {earlyStops} from './bonus-route-origins.js';
import {middleStops} from './bonus-route-millennium.js';
import {modernStops} from './bonus-route-modern.js';

const opening = [
    {
      id: 'painting', game: 'Super Mario 64', year: 1996, edition: 'Nintendo 64 original',
      objectives: ['seat-frame', 'cross-summit'], carryOut: 'first-stamp',
      title: 'The portrait finisher', board: 36, heightMetres: 54,
      beats: [
        {title: 'Wrong side of the painting', action: 'In a tiny castle gallery, roll behind a freestanding painting and push its loose frame onto the lit floor mark.', result: 'The painted summit becomes a doorway. The tape slips through carrying a FIRST stamp.'},
        {title: 'The mountain signs itself', action: 'Climb a miniature switchback, then cross the hinged summit plate from its high side.', result: 'The summit stamps the tape before AiAi crosses. The stamp comes loose and opens the outgoing portal.'}
      ],
      handoff: 'AiAi carries the FIRST stamp. Beyond the portal, a dragon statue already has a first-place ribbon.'
    },
    {
      id: 'dragon', game: 'Spyro the Dragon', year: 1998, edition: 'PlayStation original',
      objectives: ['release-ribbon', 'ring-bell'], carryOut: 'ribbon-spool',
      title: 'Rescue the trophy', board: 74, heightMetres: 68,
      beats: [
        {title: 'Awards before rescue', action: 'In a little stone courtyard, roll the stamp onto the plinth below a ribbon-wrapped stone dragon.', result: 'The plinth awards itself first place. The ribbon unspools across the gap and the dragon points out the other end.'},
        {title: 'The spectator landing', action: 'Take the newly unfurled ribbon ramp and steer through the bell arch on the far ledge.', result: 'The bell shakes a spool from the arch. The free end disappears into a portal small enough for the spool.'}
      ],
      handoff: 'The spool unwinds backward through the portal. AiAi follows the loose end into Battlezone in 1980. A wireframe radar sweep is the first machine he can ask to timestamp the crossing.'
    }
];

const timeline = [...earlyStops, ...middleStops, ...modernStops];
const chapters = [...opening, ...timeline.map((stop, i) => {
  const next = timeline[i+1];
  return {
    ...stop,
    board: 80 + 6*i,
    heightMetres: 72 + 3*Math.floor(i/6) + [0,4,8,12,8,4][i%6],
    objectives: stop.beats.map((_, beat) => stop.id+'-beat-'+(beat+1)),
    handoff: next
      ? 'The strip carries the '+stop.carryOut.replaceAll('-', ' ')+' into '+next.game+'. '+next.beats[0].title+' is the next signal.'
      : 'Back on the Dev Spiral, the ticket finally lists AiAi as the runner who crossed before the ink dried. All seventy stops are printed in the order he visited.'
  };
})];

export const bonusRoute = {
  title: 'The Finish Line Is Early',
  traveler: 'AiAi · Super Monkey Ball',
  id: 'zero-bonus-finish-line',
  campaign: 'Subgame Zero Bonus',
  parentCampaign: 'Subgame Zero',
  movement: 'gravy',
  premise: 'AiAi rolls through a finish tape that prints the winner too soon. He chases its stamp through Super Mario 64 and Spyro, then rewinds the spool to a wireframe arcade in 1980. Each crossing leaves a different impression. Seventy games later, AiAi has to paint the final mark himself.',
  // The mounted Finish Line stories have their own objectives and scripts.
  // Keep the selected edition in the identity used by the evidence keyboard.
  chapters:chapters.map(chapter=>({...chapter,sourceScenario:{
    sourceGameId:chapter.game+' · '+chapter.edition,destinationScenarioId:'bonus-'+chapter.id,
    relationship:'different-scenario'
  }}))
};
