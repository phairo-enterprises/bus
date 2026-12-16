# Rat Race opponents in the connected World

## What must stay true

*Super Jump Ball* describes a field of 100, numbered seats, the tradeoff between speed and collecting, place at the line, and distinct team and item rules. The numbered Jungle stage, the separate World competition and all previous practice options stay in place. The added drivers in this cabinet are local practice partners. They carry no public title, ticket or record.

Select **World → Cabinets → Practice Safe Side Jungle → Map → Trials**. Trials with a checked second start offer a practice rival. Keep a course-only choice wherever it was available. The desk must name the available field and its limitations before entry. A rival must use a free numbered seat, the same start signal and the same MAX body step. It steers, jumps, uses legal actions and lands on the course. A replay may never set a pose, make a checkpoint current, claim an item without touching it or produce a finish by time alone.

## Walk the lines before adding drivers

1. Start two distinct bodies on the real numbered ground. At an open start a neighboring rider can turn into the racing line. Use the actual rail entrance on Level 40 and the staggered street start on Level 98. Preserve the direction of travel on the first ledge.
2. Keep speed and height through the branch. Prefer a different viable line where it has a distinct payoff. Compare the pool exit with the ridge, the summit with the outside shoulder and the long nine with the north cut. Reject a cut that misses the necessary approach.
3. A public trigger can help or hurt both entrants. Check the boarding clock, paired doors, shared ice, switches, coins and a crossing with another heat. A visitor can affect local movement but has no claim to this race's pickups or places.
4. Let a rival arrive while the driver falls behind. Verify order, a late player finish and denial of a finisher that needs first. Run the opposite case. If a body falls, keep the loss or actual recovery. An exhausted input stream is never a win.
5. Report verified coverage by number including skipped cases. A successful route check measures ability to finish under the stated conditions. Online play and a full rated field remain separate. The physical controller checks the same actors and turns on the released site.

## Proposed controls and tuning

The entry choice, opponent names, exact seat allocation outside the measured stage and the timing of the recorded controls are local decisions. Each route uses the [existing layout](RAT-RACE-WALKS.md) and the [trial rule](RAT-RACE-TRIALS.md) for its own course. No map labels or additional homeball names come from this exercise.

In a two-sided **Castle Heist** start, use the flag control at the court. Being parked on top of the spawn cannot reserve both flags indefinitely. The solo climb still uses contact. The opponent has to return from the first summit and take the second flag. At **Fried Rice**, holding the open summit with another player still in the match earns no finish. A real departure, elimination or shunt matters. Removing the last competitor only settles the match when one player also holds the open platform. These inputs and proposed timing keep the two different source conditions from lines 1108 and 2053–2060.

## How to race

Choose **Trials → Levels → 61–70 → 69**. Open **Entry → Rivals → Side route** to send the other driver up the north cut. Enter the race. The rival starts when you move. A clear run around both digits took 21,908 ticks. The rival returned in 11,737. On the next start, jumping up the spring in front of the other driver took 11,617 and won. The two results are in the [mounted test](tests/rat-trial-opponents.test.mjs).

**Race** picks the regular line. **Side route** picks a different line when available. Where there is no second line it follows the regular one. **Solo** removes this rival. These choices last for the visit. The separate Jungle, Chaos Spiral, team and special rules still have their own controls. Retire through **Map → Actions**. A finished race can be released. Backspace backs out one layer.

On **92 Molten Prison**, choose **Entry → Last leg → Teams**. Collect the final exchange from the ninth runner. The first team to complete all ten steps advances. When both choices light up, the spark on the left starts four jumps through the shaft. The longer line goes by the forge, furnace and crown. The gold route follows the first landing. In the 20-person replay the player took first via the shaft at 5,811 and fourth via the forge at 8,136. Three teammates had taken the shaft. Waiting at the start stalled the home team at eight exchanges. The visitors advanced at 5,828 and all ten reached the summit in the independent heat check. Only the winners race up. The cabinet stops advancing the heat when the player is eliminated.

**96 Staring Contest** uses the same two choices with four runners per team. The player finished at 2,285. When the last runner stayed at the line the other team won at 2,765. There is no individual climb. On both courses **Last leg** by itself brings one crew. **Solo** still lets the driver rehearse every exchange. Separate relay controls and lane choices are drafts based on lines 2,715 and 2,782 of the manuscript export.

### Other fields

| Courses | How the other racers enter |
|---|---|
| 1 and 100 | The current five or 100 starters, or the existing single-driver option. The Jungle stage still has the numbered pairs and the last plank. |
| 21 | The named pace racer is part of the Neverbrake condition. |
| 32, 91, 95, 99 | One existing practice challenger. |
| 94 | The existing two five-person sides. |
| 92, 96 | Rehearse, join one team or add another team. |
| 90 courses below | One optional rival. 64 offer an alternate as well. |

### Contested results

- **3** gave second place to the player at tick 1,497 after the left-column rival arrived at 1,301. Both entries stayed in the practice book with their own numbers. No world record or finishing prize was granted.
- **8** requires a claim in a match. The rival took the first flag at 119, triggered its replacement at 5,660, returned for it at 11,295 and won at 16,926. The player can take the first one instead.
- **19** accounts for the real crossing boost. **25** gave the player ten independent contacts while the rival visited the same doors. Five visiting heats did not gain an entry.
- **30** had 9,500 for the player and 1,000 for the rival when the first driver arrived at the last shelf. It took two reopenings to reach 10,000 and win at 18,721. This tests shared awards and the finish. Motion of the three park platforms remains separate work.
- **53** uses a proposed 60-coin practice stake. Both racers must contest the open platform. Holding still lost after 20 opposing contacts. Steering into 18 counterattacks won at 19,715. In the route check below the waiting driver deliberately left the far edge once the rival held the platform.
- **64** earned ten coins via the pit. The first attempt overshot the grove and fell at tick 10,800. Ending the stroke across the bridge 78 ticks earlier kept the ball on the forest return. The revised line finished at 12,922.

## Measured input lines

The [check](tools/rat-opponents.mjs) keeps the player at seat 1, except for the departure described above on 53. It runs the same heat and movers as the cabinet. The displayed number belongs to the rival. Every number in a time column is the recorded finish tick at 120 ticks per second. A minus sign means the second line was faster. Of 64 alternatives, 36 were faster, 27 slower and one tied. A fresh race with different actors, inputs or inventory can interrupt any of them.

Rebuild the [control book](tools/rat-opponent-lines.mjs) from existing walks with `node tools/rat-opponent-lines.mjs`. Check its bytes with `--check`. To inspect a specific passage, run `node tools/rat-opponents.mjs --branches --trace 64`. To put the driver in a different seat, add `--seat=2`. The second-seat drive also returned a finish for each of the 64 alternatives. A case without an alternative is rejected by the branch check.

| No. | Course | Seat | Regular | Other line | Other ticks | Difference |
|---:|---|---:|---:|---|---:|---:|
| 2 | Peaks (2x) | 2 | 5,139 | rear shelf | 5,498 | +359 |
| 3 | Crunchtop Clamor | 2 | 1,256 | left column | 1,301 | +45 |
| 4 | Spicewheels | 2 | 8,000 | upper inside | 6,869 | -1,131 |
| 5 | Starsparkle Ignition | 2 | 4,746 | — | — | — |
| 6 | Ripsaw Ravine | 2 | 3,898 | — | — | — |
| 7 | Shadow Harbor | 2 | 3,320 | scaffold | 2,594 | -726 |
| 8 | Castle Heist | 21 | 16,926 | — | — | — |
| 9 | Temple of the Ancients | 2 | 5,432 | west rail | 6,790 | +1,358 |
| 10 | Blasted Barge | 2 | 9,935 | roof deck | 9,505 | -430 |
| 11 | Old Hall of Legends | 2 | 5,192 | — | — | — |
| 12 | Snowfall Frenzy | 2 | 6,303 | chute | 6,700 | +397 |
| 13 | Frozen Wake | 2 | 1,719 | — | — | — |
| 14 | Iced Out | 2 | 10,099 | first cave | 9,018 | -1,081 |
| 15 | Clock of Doom | 2 | 9,407 | tomb | 10,190 | +783 |
| 16 | Ruined Clearing | 2 | 33,548 | — | — | — |
| 17 | Monsoon Meadows | 2 | 5,137 | notches | 5,665 | +528 |
| 18 | Snowbank Marketside | 2 | 11,549 | — | — | — |
| 19 | Techno Bridge | 2 | 12,455 | — | — | — |
| 20 | Jiggler Jam | 2 | 6,824 | shoulder | 8,255 | +1,431 |
| 22 | Fortress Maze | 2 | 14,200 | cave | 14,656 | +456 |
| 23 | Treetop Galaxy | 2 | 2,377 | lower catch | 2,728 | +351 |
| 24 | Jungle Skyway | 2 | 4,307 | needle | 2,475 | -1,832 |
| 25 | Mystic Cave | 2 | 7,777 | — | — | — |
| 26 | Welcome to MAX! Lvl Madness! | 2 | 7,479 | north | 8,255 | +776 |
| 27 | Horn | 2 | 51,863 | — | — | — |
| 28 | Hard to Believe | 2 | 4,950 | — | — | — |
| 29 | Exactly | 2 | 5,433 | — | — | — |
| 30 | Unleaving Terror | 2 | 16,749 | — | — | — |
| 31 | Correlating Misguides | 2 | 5,913 | outer curl | 6,100 | +187 |
| 33 | Carbon Footprint | 2 | 8,526 | outer wall | 11,595 | +3,069 |
| 34 | Bangars and Mash | 2 | 4,209 | potatoes | 3,843 | -366 |
| 35 | Dare to Dream | 2 | 7,920 | — | — | — |
| 36 | Cordial Upbringing | 2 | 9,249 | cable | 4,366 | -4,883 |
| 37 | Sleep | 2 | 21,528 | — | — | — |
| 38 | Freaks of the Hills | 2 | 12,021 | outer crux | 12,973 | +952 |
| 39 | Random House | 2 | 20,721 | — | — | — |
| 40 | Rail City Express | 25 | 2,031 | — | — | — |
| 41 | Unholy Payload | 2 | 4,461 | hoist | 5,145 | +684 |
| 42 | Pizza Hills | 2 | 10,983 | exposed ledge | 10,238 | -745 |
| 43 | Cheese Pizza Hills | 2 | 5,663 | shelf | 4,345 | -1,318 |
| 44 | Pepperoni Mountain | 2 | 7,804 | rib | 3,877 | -3,927 |
| 45 | Foothill Trail | 2 | 2,494 | rim | 1,234 | -1,260 |
| 46 | Spiral City | 2 | 19,034 | second drop | 18,978 | -56 |
| 47 | Forged with Intention | 2 | 13,014 | outer slope | 22,201 | +9,187 |
| 48 | All for What? | 2 | 9,013 | outer lip | 4,977 | -4,036 |
| 49 | Mega Jump | 2 | 1,886 | second flight | 1,885 | -1 |
| 50 | Endurance Gauntlet | 2 | 734,027 | dry quarry | 725,231 | -8,796 |
| 51 | Friend of the Jumpball | 2 | 2,492 | low tide | 5,891 | +3,399 |
| 52 | Flying Forever | 2 | 1,782 | lower knuckle | 2,617 | +835 |
| 53 | Fried Rice | 2 | 18,190 | — | — | — |
| 54 | Flea Circus | 2 | 8,021 | drain | 10,507 | +2,486 |
| 55 | Free from Tyranny | 2 | 9,796 | — | — | — |
| 56 | Longshot | 2 | 5,332 | — | — | — |
| 57 | Slanted Meadows Dash | 2 | 7,431 | hay cut | 4,983 | -2,448 |
| 58 | Smiling Face Mountain | 2 | 13,340 | — | — | — |
| 59 | Skycliff Escapade | 2 | 7,922 | jump cut | 4,385 | -3,537 |
| 60 | Super Blade Ball | 2 | 6,700 | launch | 4,454 | -2,246 |
| 61 | Balloon | 2 | 10,957 | fin | 4,907 | -6,050 |
| 62 | Monkey’s Revenge | 2 | 6,621 | nest | 3,856 | -2,765 |
| 63 | Sky Market Raceway | 2 | 1,875 | auction | 4,496 | +2,621 |
| 64 | Wartorn Chasm | 2 | 12,426 | pit track | 12,922 | +496 |
| 65 | Carmel Lands | 2 | 13,349 | six | 35,143 | +21,794 |
| 66 | Long Way Home | 2 | 3,555 | garden | 3,125 | -430 |
| 67 | Lords of Convolution | 2 | 7,770 | canal | 5,513 | -2,257 |
| 68 | The Calling | 2 | 10,973 | chime | 9,468 | -1,505 |
| 69 | Concept Art | 2 | 22,028 | north cut | 11,737 | -10,291 |
| 70 | Hold Please | 2 | 2,513 | return chute | 2,202 | -311 |
| 71 | Wrong Number | 2 | 8,035 | outer dial | 7,477 | -558 |
| 72 | Dial Tone | 2 | 4,708 | dome | 1,198 | -3,510 |
| 73 | The Hard Way | 2 | 6,200 | crown | 3,433 | -2,767 |
| 74 | Void | 2 | 7,323 | fingertip | 3,805 | -3,518 |
| 75 | Dark Reputation | 2 | 7,545 | short cut | 7,299 | -246 |
| 76 | Midnight Rush | 2 | 10,560 | bridge | 10,560 | 0 |
| 77 | Night Cruisin’ | 2 | 2,649 | low exit | 3,908 | +1,259 |
| 78 | After Midnight | 2 | 10,385 | — | — | — |
| 79 | Am Until the Am | 2 | 7,704 | outer rail | 9,321 | +1,617 |
| 80 | 4 am Freestyle | 2 | 6,177 | coping | 5,485 | -692 |
| 81 | 5 am Sprint | 2 | 8,877 | lower cable | 5,931 | -2,946 |
| 82 | Screaming Dawn | 2 | 5,529 | cheese counter | 5,143 | -386 |
| 83 | Eternal Night | 2 | 11,273 | north | 12,050 | +777 |
| 84 | Candy City | 2 | 11,910 | arcade | 6,874 | -5,036 |
| 85 | Ant Farm | 2 | 9,474 | drain | 11,960 | +2,486 |
| 86 | Ultra Jump | 2 | 1,319 | shelter | 3,467 | +2,148 |
| 87 | End of Worlds | 2 | 317,121 | — | — | — |
| 88 | High Wall | 2 | 3,479 | courtyard cut | 6,131 | +2,652 |
| 89 | Sky Prizm Trail | 2 | 119,325 | — | — | — |
| 90 | Skull Island | 2 | 4,222 | left orbit | 3,421 | -801 |
| 93 | Skull Island 2 | 2 | 19,752 | — | — | — |
| 97 | Omega Jump | 2 | 4,014 | — | — | — |
| 98 | Metrotropicalus | 3 | 325,636 | office walk | 324,856 | -780 |

## Physical follow-up

Use the normal website entry on the designated PC after release. Confirm the title and mounted Start identifiers before the run. In the map on 69, turn until the spring passes behind the driver, then pitch down. The pink competitor should be on the same side of the junction in the map and the world. Try 92 with two teams. Look for the two choices at the last exchange, the gold route through the spark and individual placement. Check the restored website tab after leaving. The control results here do not substitute for that viewing pass.
