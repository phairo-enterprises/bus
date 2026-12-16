# Course trials and practice results

Open **World → Cabinets → Practice Safe Side Jungle → Map → Trials → Levels**. Pick a range and number. Use **Entry** for a starting position, field or ball. This visit keeps a single connected ground and a separate record for each race. For another driver or a second relay crew, see [practice opponents](RAT-RACE-OPPONENTS.md). Read [the mission notes](RAT-RACE-MISSIONS.md) for the first reward set and [the walking register](RAT-RACE-WALKS.md) for the terrain, neighboring routes and gaps in the source.

## How to read the results

Names follow the numbered *Super Jump Ball* headings. Every rule here is local practice. **Adaptation** means a specific source rule or objective informs the trial. **Layout** means the finish or intermediate landings are practice choices based on the route. **Exhibition** means a visit with an optional local finish where the original has no clear winning condition. Trials 11 and 84 count toward the local Shadow exercise only. No entry changes live titles, passes, wallets or records.

The table records the original practice replay with optional rivals off. The [input replay](tools/rat-trial-drive.mjs) used one cabinet and 104 starts. It took first in the 100 Shadow Ball trials below over **2,323,021 ticks** at 120 ticks per second. 91 runs had one entrant and 9 had other competitors or relay runners. A solo result measures completion. The five neighboring races at Mystic Cave keep their own clocks and never join the tally. Level 87 crosses 99 other districts. Its timed run stops on the return to the fourth hill, before the walking replay comes to rest.

The other four starts were the opening win at 100, a deliberate retirement from the plank using the retry earned at 1, the Jungle finisher and a new closing win at 100. Crazy Ball and the Jungle prize remained locked until that last win. The 100-seat final used one input driver and 99 cabinet runners. The driver joined the field side. These native control replays leave the physical PC check open.

Run `node tools/rat-trial-drive.mjs 19 21 25 69` for selected entries. Use `node tools/rat-trial-drive.mjs --shadow` for the full campaign. The [projection and approach tests](tests/rat-trial-view.test.mjs) also check failed early arrivals at 50, 69 and 98, and a legal north cut at 69. [Moving ground tests](tests/rat-trial-changing-ground.test.mjs) compare support, minimap and Three.js geometry.

## Replayed entries

| Level | Name | Basis | Practice objective | Rule | Field | Seat | Ticks |
|---:|---|---|---|---|---:|---:|---:|
| 1 | Jungle Cliffside | Adaptation | Pass the three gold gates in order and cross the separate finish. | ordered | 1 | 1 | 17,536 |
| 2 | Peaks (2x) | Layout | Cross the notch or the narrow rear ledge. Reach the upper peak and take the descent. | 2 checks | 1 | 1 | 5,019 |
| 3 | Crunchtop Clamor | Layout | Chain jumps up the left, center or right column. All three meet at the summit. | Finish | 1 | 1 | 1,136 |
| 4 | Spicewheels | Adaptation | Launch through the center of the suspended ring. | ring | 1 | 1 | 7,880 |
| 5 | Starsparkle Ignition | Layout | Race downhill through eight banks. The low garage road climbs back to the launchers. | Finish | 1 | 1 | 4,626 |
| 6 | Ripsaw Ravine | Layout | Keep your line through nine steep wall turns. A wide turn can throw you off the next ledge. | Finish | 1 | 1 | 3,778 |
| 7 | Shadow Harbor | Layout | Run the beach or climb the scaffold. Both routes finish at the last quay. | Finish | 1 | 1 | 3,200 |
| 8 | Castle Heist | Adaptation | Carry the flag to the peak. Return the new flag to the peak to win. | flag | 1 | 1 | 16,806 |
| 9 | Temple of the Ancients | Adaptation | Dive or ride down a rail. Reach the first arena. Jump, go under or use the offices to reach the exit. | 6 checks | 1 | 1 | 5,312 |
| 10 | Blasted Barge | Layout | Round the crescent along the quay, over the scaffold or across the roof. Meet at the far dock. | Finish | 1 | 1 | 9,815 |
| 11 | Old Hall of Legends | Exhibition | Visit the records and take the castle passage. | 2 checks | 1 | 1 | 5,072 |
| 12 | Snowfall Frenzy | Adaptation | Ride to the sixth roll, take high or low snow to the ninth and finish at the far slope. | 3 checks | 1 | 1 | 6,183 |
| 13 | Frozen Wake | Adaptation | Cross the fourth and ninth rows. Land on any floe on the far shore. | 3 checks | 1 | 1 | 1,599 |
| 14 | Iced Out | Adaptation | Round all four corners above or below the ice. | 4 checks | 1 | 1 | 9,979 |
| 15 | Clock of Doom | Adaptation | Dive to the catacombs and climb the tower. Jump the gap and set the dial before climbing outside. | 6 checks | 1 | 1 | 9,287 |
| 16 | Ruined Clearing | Adaptation | Cross the clearing and bridge. Return to the gate three times. | 3 laps | 1 | 1 | 33,428 |
| 17 | Monsoon Meadows | Layout | Follow the grass in the open or dip into the crevice. Return to the grass at the far side. | Finish | 1 | 1 | 5,017 |
| 18 | Snowbank Marketside | Adaptation | Take the goods back to the bank. Highest value wins after the last delivery. | market | 1 | 1 | 11,429 |
| 19 | Techno Bridge | Layout | Climb from the coast to the second city. Cross west, circle the tower and cross back east to the beach. | 7 checks | 1 | 1 | 12,279 |
| 20 | Jiggler Jam | Layout | Ride the hills to the last valley. Go over the peak or skirt its shoulder for the finish. | Finish | 1 | 1 | 6,704 |
| 21 | Void Dragrace | Adaptation | Beat a registered rival with Neverbrake active at the finish. | Finish | 2 | 1 | 1,248 |
| 22 | Fortress Maze | Adaptation | Reach the lit galleries. Find the rotating exit. | maze | 1 | 1 | 14,080 |
| 23 | Treetop Galaxy | Adaptation | Climb around the tree twice. Cross the crown to the summit. A missed jump costs five or a garage return. | 3 checks | 1 | 1 | 2,257 |
| 24 | Jungle Skyway | Adaptation | Pass the west lip. Take the balcony or the needles. Round the east lip to finish. | 4 checks | 1 | 1 | 4,187 |
| 25 | Mystic Cave | Adaptation | Use MAP at each door and its far exit. Collect five surface marks in any order. | pairs | 1 | 1 | 7,657 |
| 26 | Welcome to MAX! Lvl Madness! | Layout | Drop through the slope or take a side tunnel. Round the crest and find the downhill exit. | 2 checks | 1 | 1 | 7,359 |
| 27 | Horn | Adaptation | Cross the horn inside or outside. Return through the neck for three laps. | 3 laps | 1 | 1 | 51,743 |
| 28 | Hard to Believe | Adaptation | Claim the ring on each shrinking target. Land on the sixth. | target | 1 | 1 | 4,830 |
| 29 | Exactly | Layout | Take the fast, medium or slow spool. Cross to the fast spool for a shorter final stretch. | Finish | 1 | 1 | 5,313 |
| 30 | Unleaving Terror | Adaptation | Reach 10,000. Simultaneous leaders race for another 10. | sudden | 1 | 1 | 16,629 |
| 31 | Correlating Misguides | Layout | Pick a tunnel. Meet at the roller and cross the island to finish on the far lip. | 2 checks | 1 | 1 | 5,793 |
| 32 | Dastardly Device | Adaptation | Survive the skatepark. Last racer still in play wins. | elimination | 2 | 1 | 542 |
| 33 | Carbon Footprint | Layout | Pass beneath the grate, cross the cliff bridge and choose a spiral at the gazebo. | 3 checks | 1 | 1 | 8,406 |
| 34 | Bangars and Mash | Layout | Use the slopes for long jumps. Small potato landings let you skip a runway. | Finish | 1 | 1 | 4,089 |
| 35 | Dare to Dream | Adaptation | Reach the ship before the last switch opens the goal. | vessel | 1 | 1 | 7,920 |
| 36 | Cordial Upbringing | Layout | Cross the upper loop or take the cable below the tunnel to the far side of the hills. | Finish | 1 | 1 | 9,129 |
| 37 | Sleep | Adaptation | Return through the kitchen to the bar for three laps. | 3 laps | 1 | 1 | 21,408 |
| 38 | Freaks of the Hills | Adaptation | Visit all four summits in order. Clear the three tests in any order on the third. | hills | 1 | 1 | 11,901 |
| 39 | Random House | Adaptation | Solve the entrance, visit all four wings, then use the exit lift. | wings | 1 | 1 | 20,601 |
| 40 | Rail City Express | Adaptation | Take any of the eight subway lines to the far end. | Finish | 1 | 1 | 1,911 |
| 41 | Unholy Payload | Layout | Cross the loading shed. Take the east door or find the overhead path to dispatch. | Finish | 1 | 1 | 4,341 |
| 42 | Pizza Hills | Layout | Follow four long ridges. The visible cuts begin near the end of each of the first three ridges. | Finish | 1 | 1 | 10,863 |
| 43 | Cheese Pizza Hills | Layout | Reach the last terrace. The narrow shelf outside the second bend cuts across to the sixth. | Finish | 1 | 1 | 5,543 |
| 44 | Pepperoni Mountain | Layout | Climb to the second summit, then take the rib or the slower third climb to the fourth. | 2 checks | 1 | 1 | 7,684 |
| 45 | Foothill Trail | Layout | Climb the steps to the high garden. The outside path starts halfway up the staircase. | Finish | 1 | 1 | 2,374 |
| 46 | Spiral City | Adaptation | Activate the center before reaching the rooftop. | 2 checks | 1 | 1 | 18,914 |
| 47 | Forged with Intention | Layout | Circle the volcano from inside or take the longer outside path. Pass the forge near the peak. | 2 checks | 1 | 1 | 12,894 |
| 48 | All for What? | Layout | Wind through the well or skirt the outside. Cross the grate at the far end. | 2 checks | 1 | 1 | 8,893 |
| 49 | Mega Jump | Layout | Glide past the spire or land in the basin and climb from the wash. Both reach the south landing. | Finish | 1 | 1 | 1,766 |
| 50 | Endurance Gauntlet | Adaptation | Cross the pass, inlet, third ridge, borough and turn on each of three tiers. | 15 checks | 1 | 1 | 733,907 |
| 51 | Friend of the Jumpball | Layout | Ride the high ridge out over the bay or cross the low wash beyond the first bank. | Finish | 1 | 1 | 2,372 |
| 52 | Flying Forever | Layout | Descend four long spans. A missed jump adds a climb to the next high platform. | Finish | 1 | 1 | 1,662 |
| 53 | Fried Rice | Adaptation | Open both switches on either climb. Take the summit and clear the challengers. | defense | 1 | 1 | 17,640 |
| 54 | Flea Circus | Layout | Enter the tent and head for the pool. A fall from the rope sends you down to a return maze. | 2 checks | 1 | 1 | 7,901 |
| 55 | Free from Tyranny | Adaptation | Sneak below, gather coins on the high walls and cross the narrowing arc with coins left. | 6 checks | 1 | 1 | 9,676 |
| 56 | Longshot | Layout | Climb to the launch and aim across the cups. The maze below leads back to the starting hill. | 2 checks | 1 | 1 | 5,212 |
| 57 | Slanted Meadows Dash | Layout | Follow the wall across the meadows. Cross the ford or climb the haystacks to cut a bend. | Finish | 1 | 1 | 7,311 |
| 58 | Smiling Face Mountain | Layout | Climb from the chin to the high rim. Cross the crest to the platform. | 2 checks | 1 | 1 | 13,220 |
| 59 | Skycliff Escapade | Layout | Follow the ridge or jump from the window over the hollow. Descend from the upper peak. | Finish | 1 | 1 | 7,802 |
| 60 | Super Blade Ball | Adaptation | Stay above zero from the signal. Pass the second and fifth walls, then the final wall or high lip. | 4 checks | 1 | 1 | 6,580 |
| 61 | Balloon | Layout | Reach the far end of the horn through the narrow throat or around its outer tip. | Finish | 1 | 1 | 10,837 |
| 62 | Monkey’s Revenge | Layout | Rise above the terraces into the canopy. Cut past the nest to land on the final perch. | Finish | 1 | 1 | 6,501 |
| 63 | Sky Market Raceway | Layout | Cross the market on the sixth span or stay in the air to the last platform. | Finish | 1 | 1 | 1,755 |
| 64 | Wartorn Chasm | Layout | Cross the clearing and bridge. Come back through the forest and stop at the original gate. | 3 checks | 1 | 1 | 12,306 |
| 65 | Carmel Lands | Layout | Join the six from the cliff. Jump to the nine and exit by the narrow path to the apron. | 2 checks | 1 | 1 | 13,229 |
| 66 | Long Way Home | Layout | Cross the square and climb to the Cupcake Capitol by way of the arcade or gardens. | Finish | 1 | 1 | 3,435 |
| 67 | Lords of Convolution | Layout | Take the upper conduit or lower canal. The cut at the top rejoins at the island. | 2 checks | 1 | 1 | 7,650 |
| 68 | The Calling | Layout | Leave the first peak for the gallery or suspended climb. Pass the third summit on the way to the fourth. | 3 checks | 1 | 1 | 10,853 |
| 69 | Concept Art | Layout | Trace the six to its far bend. Jump across the gap or take the north cut. Circle the nine before returning. | 3 checks | 1 | 1 | 21,908 |
| 70 | Hold Please | Layout | Descend sixteen spans. A chute beyond the tenth leads to the final landing. | Finish | 1 | 1 | 2,393 |
| 71 | Wrong Number | Layout | Find the crossing where the two tunnels meet. Stay outside the last bend to avoid the return subway. | 2 checks | 1 | 1 | 7,915 |
| 72 | Dial Tone | Layout | Run through the three caverns to the balcony. A high path crosses the center of the dome. | Finish | 1 | 1 | 4,588 |
| 73 | The Hard Way | Layout | Meet the rails at the refuge. Take the bridges around the stump or jump across its crown. | 2 checks | 1 | 1 | 6,080 |
| 74 | Void | Layout | Cross the suspended bridge. Follow the icy shelf or take the narrow outside turn. | 2 checks | 1 | 1 | 7,203 |
| 75 | Dark Reputation | Layout | Pass the refuge, then follow the pool or climb over the crown. Turn east at the porch. | 3 checks | 1 | 1 | 7,425 |
| 76 | Midnight Rush | Adaptation | Be aboard the train as the last signal opens the destination. | vessel | 1 | 1 | 10,560 |
| 77 | Night Cruisin’ | Layout | Head east through the junction. The lower lane rejoins the main street at the underpass. | 2 checks | 1 | 1 | 2,529 |
| 78 | After Midnight | Layout | Ride the wire toward the east bend. Launch from the high shelf to the final platform. | 2 checks | 1 | 1 | 10,265 |
| 79 | Am Until the Am | Layout | Reach the bank by rail. Choose the fast branch or the long elbow to the far shoulder. | Finish | 1 | 1 | 7,584 |
| 80 | 4 am Freestyle | Layout | Rise from the bowl toward the ramp. Clear three landings or use the return chute. | Finish | 1 | 1 | 6,057 |
| 81 | 5 am Sprint | Layout | Sprint past the cafeteria and across the summit. The lower cable leads straight to the finish. | Finish | 1 | 1 | 8,757 |
| 82 | Screaming Dawn | Layout | Follow the eight downhill banks. The cheese counter cuts from the second to the seventh. | Finish | 1 | 1 | 5,409 |
| 83 | Eternal Night | Layout | Descend through the rail tower. Take the grotto exit from the tunnel or follow the drainage run. | Finish | 1 | 1 | 11,153 |
| 84 | Candy City | Exhibition | Follow the spiral into the city and climb to its highest roof. | Finish | 1 | 1 | 11,790 |
| 85 | Ant Farm | Layout | Run through the buried fairground to the pool. Cross above the maze or climb back through the cart. | Finish | 1 | 1 | 9,354 |
| 86 | Ultra Jump | Layout | Cross the exposed spine to the snowfield. The sheltered slope stays below the windward route. | Finish | 1 | 1 | 1,199 |
| 87 | End of Worlds | Adaptation | Follow all 99 shared places, starting and ending at the fourth hill. | 109 checks | 1 | 1 | 317,001 |
| 88 | High Wall | Adaptation | Take the perimeter or cut through the court. Return from the east post. | 2 checks | 1 | 1 | 3,359 |
| 89 | Sky Prizm Trail | Adaptation | Complete the high circuit and return to the prism. | 4 checks | 1 | 1 | 119,205 |
| 90 | Skull Island | Layout | Reach the jaw from the docks. Enter the brain by the mouth, either eye or the nose. | 2 checks | 1 | 1 | 4,102 |
| 91 | Ice Bridge | Adaptation | Stay on the ice. The last survivor wins. | survival | 2 | 1 | 4,516 |
| 92 | Molten Prison | Adaptation | Ten runners hand off. The winning team splits for the final climb. | relay | 10 | 10 | 8,136 |
| 93 | Skull Island 2 | Adaptation | Both eyes and the brain open the top for everyone. | eyes | 1 | 1 | 19,632 |
| 94 | Death Spiral | Adaptation | Five per team. One side must remain. | team | 10 | 1 | 897 |
| 95 | Unprepared | Adaptation | Survive the upper cups and return maze. | elimination | 2 | 1 | 313 |
| 96 | Staring Contest | Adaptation | Four runners carry one relay through the drag course. | relay | 4 | 4 | 2,285 |
| 97 | Omega Jump | Layout | Jump down to the slopes and aim for the last lip. Missing the transfers costs a climb back to the launch. | Finish | 1 | 1 | 3,894 |
| 98 | Metrotropicalus | Adaptation | Pass the sixteen district landmarks, then return to the eastern finish. | 17 checks | 1 | 1 | 325,396 |
| 99 | Endure Madness | Adaptation | Keep coins in reserve. Super radar costs five and pays all survivors five. | endure | 2 | 1 | 2,244 |
| 100 | Chaos Spiral | Adaptation | One against the field. Pass either wing above the court and loop back to the mansion. | duel | 100 | 49 | 33,663 |

## Proposed mission contacts

The middle column identifies the ball and line of the manuscript export. The asterisk on Level 4 marks the adjacent Spicewheels draft. 37 assignments remain open and earn no invented home prize. The two right columns are draft tests, including on entries without a named reward. Their presence here does not mean that every optional challenge has been replayed. The Wooden Ball trial needs a side landing or a jump. Tech Ball needs a fast reading and then a slow roll. Camera Ball needs film. All three need a finish. A starred finisher needs first place.

| Level | Homeball and source line | Wooden Ball | Tech or Camera Ball |
|---:|---|---|---|
| 1 | Monkey Ball · 805 | Via cut land | low twist |
| 2 | Doughball · 906 | Via minor rock | first saddle |
| 3 | Nuggetball · 953 | Via left 1 | center 4 |
| 4 | Crunchball · 971 * | Via upper inner | wave 4 4 |
| 5 | Sparkle Ball · 1023 | Jump from bank 4 | bank 4 |
| 6 | Chainsaw Ball · 1054 | Jump from wall 4 | wall 4 |
| 7 | Shadow Ball · 1080 | Via scaffold 1 | quay 3 |
| 8 | Knight Ball · 1096 | Via west post | keep turn |
| 9 | Shinobi Ball · 1135 | Via west shelf | tunnel lip |
| 10 | Pirate Ball · 1148 | Via davit | quay 8 |
| 11 | Legendary Wooden Ball · 1168 | Jump from junction | junction |
| 12 | Foxball · 1196 | Via cut | roll 6 |
| 13 | Topball · 1218 | Jump from ice 6 | ice 6 |
| 14 | Open | Via hole 0 | rim 8 |
| 15 | Clockball · 1255 | Via raiders | wall 2 |
| 16 | Dustball · 1274 | Via pit | clearing |
| 17 | Storm Ball · 1290 | Via hump | grass 3 |
| 18 | Treasureball · 1314 | Via auction | north snow |
| 19 | Lightball · 1343 | Jump from coast | coast |
| 20 | Spotted Ball · 1362 | Via outside | wave 6 |
| 21 | Open | Jump from mark 2 | mark 2 |
| 22 | Crazy Ball · 1387 | Via crypt | gallery 15 |
| 23 | Cosmicball · 1412 | Via catch 2 | bough 10 |
| 24 | Jumpball · 1437 | Via needle west | bend |
| 25 | Mystic Ball · 1455 | Jump from cross | cross |
| 26 | Air Ball · 1503 | Via north edge | slope |
| 27 | Unicorn Ball · 1520 | Via outer 1 | inner 10 |
| 28 | Hard Ball · 1543 | Jump from target 3 | target 3 |
| 29 | Tech Ball · 1564 | Jump from fast 2 | fast 2 |
| 30 | Fear Ball · 1614 | Via step | upper park |
| 31 | Camera Ball · 1630 | Via outer curl | confluence |
| 32 | Trick Ball · 1658 | Via side park | center |
| 33 | Ballasaurus · 1681 | Via external 0 | internal 0 |
| 34 | Cannon Ball · 1715 | Via potato in | crest 2 |
| 35 | Rainbow Ball · 1746 | Jump from stern | stern |
| 36 | Corded Ball · 1762 | Via upper lane | crown |
| 37 | Open | Via dip | center |
| 38 | Open | Via middle 1 | north test |
| 39 | Open | Via lava door | lift |
| 40 | Open | Jump from rail 3 1 dip | rail 3 1 dip |
| 41 | Farmball · 1857 | Via hook | inside |
| 42 | Grease Ball · 1870 | Via crux 0 1 | fold 1 7 |
| 43 | Cheese Ball · 1885 | Via rise | terrace 4 |
| 44 | Meat Ball · 1894 | Via rib | flank |
| 45 | Football · 1903 | Via source | vista |
| 46 | Open | Via crown 1 | roof |
| 47 | Open | Via outer 1 | magma 9 |
| 48 | Open | Via outer inlet | spout |
| 49 | Fly Ball · 1959 | Via look | under |
| 50 | Slime Ball · 1985 | Via peg 1 | tier 2 rockpool |
| 51 | Open | Via wash | high |
| 52 | cottonball · 2029 | Via lower 0 | flight 6 |
| 53 | Riceball · 2050 | Jump from a 5 3 | a 5 3 |
| 54 | Furball · 2079 | Via drain | balance |
| 55 | Crystal Ball · 2108 | Via slope | far |
| 56 | Open | Jump from bowl 4 | bowl 4 |
| 57 | Open | Via drift | wall 4 |
| 58 | Open | Jump from scarp | scarp |
| 59 | Open | Via window | sickle |
| 60 | Shredderball · 2199 | Via coin throat | wall 4 |
| 61 | Open | Via fin | inner 6 |
| 62 | Sickball · 2234 | Via nest | bough |
| 63 | Open | Via sales | flight 6 |
| 64 | Open | Via pit | clearing |
| 65 | Open | Via six 4 | nine 15 |
| 66 | Open | Via steps | fountain |
| 67 | Open | Via foot | sink |
| 68 | Open | Via hang | vault |
| 69 | Open | Via spring | six 2 |
| 70 | Open | Via receiver | flight 8 |
| 71 | Open | Via dial 1 | roller |
| 72 | Open | Via cove | second |
| 73 | Open | Via rail inside | corner |
| 74 | Open | Via hinge | frost |
| 75 | Blackoutball · 2396 | Via short | dark |
| 76 | Midnightball · 2410 | Via bridge | platform |
| 77 | Crushball · 2426 | Via exit | slope |
| 78 | Neonball · 2440 | Jump from west turn | west turn |
| 79 | Open | Via north | knee |
| 80 | Flameball · 2469 | Via foot | center |
| 81 | Shameball · 2495 | Via cafeteria | tunnel out |
| 82 | Wedgeball · 2518 | Via board | bank 4 |
| 83 | Dawnball · 2539 | Via grotto | slope |
| 84 | Swirlball · 2563 | Via stall | alley |
| 85 | Antennaball · 2582 | Via drain | floor two |
| 86 | Cloudball · 2602 | Via shelter | ledge |
| 87 | Open | Jump from bank 102b shore | bank 102b shore |
| 88 | Open | Via watch | east |
| 89 | Skyball · 2664 | Jump from west | west |
| 90 | Skull Ball · 2683 | Via fang left | mouth |
| 91 | Open | Via short | watch 4 |
| 92 | Open | Via guard | handoff 5 |
| 93 | Fireball · 2732 | Via fang left | brainstem |
| 94 | Open | Via pit | bridge |
| 95 | Open | Via vestibule | center |
| 96 | Open | Via pit lane | mark 2 |
| 97 | Open | Jump from catch 2 | catch 2 |
| 98 | Open | Via west park | ballast |
| 99 | Nukeball · 2836 | Via sandbar | rail yard |
| 100 | Batball · 2885 | Via approach 4 | horn |
