# Rat Race route register

[Open the playing notes](RAT-RACE-ATLAS.md) for the cabinet controls and the first complete walk.

## Safe Side road test

The [placement ledger](review/rat-race/links.md) separates named connections from provisional alignments and rejected joins. The [100-place start](review/rat-race/level-one.md) feeds one route through the world. On the assigned line use the raised 003 approach, turn to 004, rise onto 002, follow the green pairs and drop to the wide hook. The ordinary lane crosses the bank, canopy and wall. To spend the jump early, aim left at the flare, launch at X −5400 near Z 11400, jump again eight ticks later and carry the landing toward the overlook. Consult the blue return, travel north through the second gate, then take the wall road south. A skip without the first receipt does not register at the second gate. The late straight can reach the finish while still owing two gates.

These runs use the terrain from 70120090 on the 9113c724 field source, expanded through the existing atlas. All 100 courses occupy the same support index. The 120 Hz Gravy revision is 14. The straight unassisted pace is 270 MAX units/s. A paid dash can sustain 1,230 on a straight. The bound uses the relevant reference pace over the whole measured horizontal path. It omits acceleration, turns, air time and the limited windows for boosting. A target rounds a successful solo drive up to the next whole second. These are practice estimates.

| Rider and line | Horizontal units | Straight bound, s | Native run, s | Bot target, s | Outcome |
| --- | ---: | ---: | ---: | ---: | --- |
| 7 · bank and canopy | 50,642.06 | 187.56 | 188.47 | 189 | 75 collected, three forward receipts |
| 7 · inside fan | 50,523.86 | 187.13 | 188.09 | 189 | 200 collected |
| 7 · ferns and outer ledges | 53,919.06 | 199.70 | 200.66 | 201 | 490 collected |
| 7 · paid western cut | 55,139.01 | 44.83 | 159.26 | 160 | Two bursts, 25 forward, 50 reverse, 75 forward |
| 7 · straight bypass | 46,907.97 | 173.73 | 174.34 at exit | — | Finish denied, two receipts missing |
| 36 · jump onto the T | 52,857.71 | 195.77 | 196.94 | 197 | Three forward receipts |
| 55 · lower gap | 52,004.94 | 192.61 | 193.79 | 194 | Three forward receipts |
| 100 · gallery to board 001 | 51,489.48 | 190.70 | 191.89 | 192 | Three forward receipts |

### What a fall actually costs

The paired three-rider cases start with the same 101-coin wallets, one debit at GO and active three-coin dashes. Seat 50 follows the queue, seat 1 misses the elevated cut, and 100 comes off the inclined plank at tick 96. Only eight neutral ticks separate the wood catch from the lower exit. A timer never adds a penalty.

| Miss | Landed on | Physical way back | Measured time from landing | Effect |
| --- | --- | --- | ---: | --- |
| 1 · slipped off the west lip | 1 · empty basin, Y 430 | Low lip, turn back, lead-in, retry and land | 23.62 s | Finished at 225.94 s |
| 100 · early correction | 1 · wood toe, Y 552 | Moss shelf to the open floor | 11.75 s | Finished second at 212.23 s behind seat 50 at 202.77 s |
| 100 · late correction | 99 · below the plank, Y 12600 | Low eye, drain, ice cut, rail yard, hanging arch, stairs and apron to the Jungle valley bend | 223.19 s across 249,698.73 horizontal units | Seat 1 moved up to second. 100 recovered third via the outer ledges at 470.32 s |

The lower rider crossed the drain while a different Level 99 entrant was running there. Both bodies shared that floor at tick 3,925. Five nearby pickup sites in 99 added zero to the Level 1 wallet. Returning by the stripped inside wall left the late rider below the final threshold. The alternate line earned the missing balance at the flint. The 99 climb is a measured return, separate from the survival duration of an Endure Madness match. The existing field model keeps separate heats independent during this encounter. It does not resolve inter-heat sphere contact at the drain.

Run `node --test tests/rat-level-one.test.mjs` for the cases above and `node tools/rat-level-one-drive.mjs ordinary reverse/7/1/fast bypass debt miss ordinary/36/1/base/stage ordinary/55/1/base/under ordinary/100/1/base/gallery` for individual drives. The earlier cabinet practice and original records retain their own course registrations.

## Original walking guide

The **titles** follow the numbered Super Jump Ball entries. Names are display forms. They keep the original words, including “Peaks (2x)”. Capitalization and punctuation are normalized. The stray trailing letter in the heading for 26, remix annotations, printed durations and hub prefixes stay in the manuscript. The later area name for Jungle Cliffside is Safe Side Jungle.

**Walking directions** below describe the playable adaptation. An end point can be a lookout, an exchange or a return to the entrance. The branch column names one optional route when present. A dash leaves that category open. A named passage does not confer an unlock or enable a remote portal.

The bearing at departure and arrival is clockwise from north. Heights are native plate units above or below zero along the main line. Read the last column left to right for the first encounters at one, two, three and four links. A closure records a connection to an already seen place. For example, after 1 → 25 the route to 99 joins the exit under the plank. It does not add 99 to the next ring a second time.

| Level | Manuscript title | From → to | Example branch | Plan and bearings | Height | Four rings |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | Jungle Cliffside | stage → finish line | through the hole | many turns · 258° → 180° | −430 to 1620 | 24, 25, 99, 23 / 3, 100 / 37, 2 / 5, 14 |
| 2 | Peaks (2x) | approach → down | rear shelf | switchback · 296° → 217° | 1600 to 2792 | 14, 100 / 13, 23 / 39, 24, 1 / 12, 25, 99 |
| 3 | Crunchtop Clamor | base → summit | left | switchback · 107° → 102° | 2160 to 3690 | 99, 37 / 25, 1, 5 / 24, 23, 62 / 100, 6 |
| 4 | Spicewheels | entry → launch | roller 0 | switchback · 90° → 136° | 4560 to 7320 | 6, 32 / 62, 52 / 5, 17 / 37, 27 |
| 5 | Starsparkle Ignition | section 1 → bank 8 | recovery | many turns · 90° → 90° | 3920 to 6629 | 37, 62 / 3, 6 / 99, 4 / 25, 1, 32 |
| 6 | Ripsaw Ravine | wall 0 → wall 9 | — | many turns · 121° → 121° | 2540 to 3801 | 62, 4 / 5, 32 / 37, 52 / 3, 17 |
| 7 | Shadow Harbor | quay 0 → quay 7 | scaffold | open C · 174° → 4° | 2100 to 2144 | 10, 33 / 18, 26 / 19, 36 / 38, 12 |
| 8 | Castle Heist | court → peak | castle passage | returning curve · 76° → 88° | 2940 to 5020 | 16, 11, 88 / 27, 9, 91 / 17, 22 / 52, 15 |
| 9 | Temple of the Ancients | entry → outer door | tunnel under | open C · 180° → 349° | 1920 to 3130 | 11, 88 / 8, 91 / 16, 22 / 27, 15 |
| 10 | Blasted Barge | quay 0 → quay 12 | gangway | switchback · 168° → 11° | 2460 to 3470 | 18, 7 / 19, 33 / 38, 26 / 94, 36 |
| 11 | Old Hall of Legends | temple → castle door | pyramid tunnel | switchback · 24° → 90° | 810 to 2300 | 8, 9 / 16, 88 / 27, 91 / 17, 22 |
| 12 | Snowfall Frenzy | roll 0 → roll 13 | upper line | switchback · 130° → 80° | 3430 to 4650 | 36, 39 / 26, 13 / 33, 14 / 7, 2 |
| 13 | Frozen Wake | ice 0 → ice 13 | west | open arc · 92° → 105° | 2047 to 2182 | 39, 14 / 12, 2 / 36, 100 / 26, 23 |
| 14 | Iced Out | rim 0 → rim 0 | inside 0 | closed loop · 204° → 156° | 3187 to 3528 | 13, 2 / 39, 100 / 12, 23 / 36, 24, 1 |
| 15 | Clock of Doom | cemetery → roof | loot | returning curve · 91° → 281° | 1536 to 5660 | 22, 30 / 91, 28 / 88, 29 / 9, 8, 43 |
| 16 | Ruined Clearing | gate → gate | pit track | closed loop · 180° → 0° | 2940 to 3300 | 27, 8 / 17, 11, 88 / 52, 9, 91 / 32, 22 |
| 17 | Monsoon Meadows | grass 0 → grass 7 | gust | switchback · 117° → 87° | 2120 to 2246 | 52, 27 / 32, 16 / 4, 8 / 6, 11, 88 |
| 18 | Snowbank Marketside | bank → bank | east | closed loop · 0° → 84° | 1873 to 2130 | 19, 10 / 38, 7 / 94, 33 / 35, 26 |
| 19 | Techno Bridge | beach → sand | — | closed loop · 5° → 168° | 2100 to 3103 | 38, 18 / 94, 10 / 35, 7 / 86, 33 |
| 20 | Jiggler Jam | wave 0 → goal | around | switchback · 52° → 102° | 2420 to 4320 | 34, 53 / 43, 42 / 29, 31 / 28, 40 |
| 21 | Void Dragrace | mark 0 → mark 4 | — | straight · 90° → 90° | 4420 to 4420 | 48, 46 / 47, 57 / 56, 65 / 54, 58 |
| 22 | Fortress Maze | gallery 1 → maze end | cave | returning curve · 90° → 92° | 2160 to 9670 | 91, 15 / 88, 30 / 9, 8, 28 / 11, 16, 29 |
| 23 | Treetop Galaxy | root → summit | crown retry | returning curve · 0° → 330° | −430 to 1408 | 100, 24, 1 / 2, 25, 99 / 14, 3 / 13, 37 |
| 24 | Jungle Skyway | north → east | split canopy | open C · 169° → 2° | 1770 to 1890 | 23, 1 / 100, 25, 99 / 2, 3 / 14, 37 |
| 25 | Mystic Cave | mouth → east | spur 1 | closed loop · 90° → 0° | −430 to −430 | 1, 99 / 24, 23, 3 / 100, 37 / 2, 5 |
| 26 | Welcome to MAX! Lvl Madness! | start → out | north | open C · 90° → 275° | 3829 to 5226 | 33, 36 / 7, 12 / 10, 39 / 18, 13 |
| 27 | Horn | inner 0 → inner 21 | outer | returning curve · 191° → 139° | 10611 to 12089 | 17, 16 / 52, 8 / 32, 11, 88 / 4, 9, 91 |
| 28 | Hard to Believe | inrun → target 6 | — | many turns · 80° → 90° | 2970 to 3718 | 30, 29 / 15, 43 / 22, 34 / 91, 20 |
| 29 | Exactly | fast start → fast exit | medium | switchback · 61° → 121° | 2210 to 2393 | 28, 43 / 30, 34 / 15, 20 / 22, 53 |
| 30 | Unleaving Terror | rim → end | retry | switchback · 73° → 94° | 2903 to 3766 | 15, 28 / 22, 29 / 91, 43 / 88, 34 |
| 31 | Correlating Misguides | split → terminal | inner | switchback · 55° → 152° | 2673 to 3385 | 42, 40 / 53, 41 / 20, 44 / 34, 45 |
| 32 | Dastardly Device | rim → last | bowl cut | open arc · 73° → 189° | 2733 to 3383 | 4, 52 / 6, 17 / 62, 27 / 5, 16 |
| 33 | Carbon Footprint | slit → finish | slit secret | many turns · 90° → 45° | 2946 to 4139 | 7, 26 / 10, 36 / 18, 12 / 19, 39 |
| 34 | Bangars and Mash | crest 0 → lip 4 | potatoes | many turns · 90° → 90° | 3616 to 5180 | 43, 20 / 29, 53 / 28, 42 / 30, 31 |
| 35 | Dare to Dream | quay → bow | switch 0 | switchback · 81° → 90° | 3250 to 3433 | 86, 94 / 95, 38 / 96, 19 / 97, 18 |
| 36 | Cordial Upbringing | field → terminal | upper | open C · 85° → 148° | 2010 to 3464 | 26, 12 / 33, 39 / 7, 13 / 10, 14 |
| 37 | Sleep | bar → bar | lower road | closed loop · 90° → 178° | 2770 to 3058 | 3, 5 / 99, 62 / 25, 1, 6 / 24, 23, 4 |
| 38 | Freaks of the Hills | foot → summit 4 | middle option | many turns · 95° → 53° | 2480 to 6960 | 19, 94 / 18, 35 / 10, 86 / 7, 95 |
| 39 | Random House | yard → hub | lava | open C · 0° → 197° | 4160 to 5420 | 12, 13 / 36, 14 / 26, 2 / 33, 100 |
| 40 | Rail City Express | rail 3 1 sky → subway 3 | — | switchback · 60° → 90° | 5432 to 7890 | 31, 41 / 42, 44 / 53, 45 / 20, 49 |
| 41 | Unholy Payload | sorting → dispatch | overhead | switchback · 90° → 60° | 2292 to 2818 | 40, 44 / 31, 45 / 42, 49 / 53, 59 |
| 42 | Pizza Hills | fold 0 0 → fold 3 7 | visible 0 | switchback · 104° → 275° | 2208 to 4036 | 53, 31 / 20, 40 / 34, 41 / 43, 44 |
| 43 | Cheese Pizza Hills | terrace 0 → terrace 8 | outside | switchback · 132° → 133° | 2309 to 2846 | 29, 34 / 28, 20 / 30, 53 / 15, 42 |
| 44 | Pepperoni Mountain | foot → summit 4 | top link | open C · 126° → 252° | 2350 to 5157 | 41, 45 / 40, 49 / 31, 59 / 42, 60 |
| 45 | Foothill Trail | ford → high garden | outside | open C · 4° → 144° | 2175 to 3690 | 44, 49 / 41, 59 / 40, 60 / 31, 51 |
| 46 | Spiral City | rise 0 0 → highest | ascend 0 | many turns · 203° → 90° | 2120 to 6000 | 21, 57 / 48, 65 / 47, 58 / 56, 50 |
| 47 | Forged with Intention | magma 0 → summit | outside | returning curve · 200° → 236° | 1980 to 6130 | 56, 48 / 54, 21 / 63, 46 / 75, 57 |
| 48 | All for What? | split → terminal | inner | returning curve · 303° → 11° | 3520 to 5080 | 47, 21 / 56, 46 / 54, 57 / 63, 65 |
| 49 | Mega Jump | cliff → alight | sink | switchback · 56° → 78° | 4400 to 5940 | 45, 59 / 44, 60 / 41, 51 / 40, 61 |
| 50 | Endurance Gauntlet | tier 1 start → tier 3 turn | dry quarry | returning curve · 355° → 302° | 3600 to 12220 | 58, 55 / 65, 64 / 57, 98 / 46, 68 |
| 51 | Friend of the Jumpball | jetty → bay | low tide | many turns · 59° → 10° | 3518 to 5190 | 60, 61 / 59, 78 / 49, 75 / 45, 63 |
| 52 | Flying Forever | flight 0 → flight 12 | recover 0 | open arc · 115° → 81° | 3992 to 7340 | 32, 17 / 4, 27 / 6, 16 / 62, 8 |
| 53 | Fried Rice | ramp 0 → platform | climb b | returning curve · 270° → 315° | 1960 to 8366 | 20, 42 / 34, 31 / 43, 40 / 29, 41 |
| 54 | Flea Circus | fair → pool | tokens 1 | switchback · 287° → 90° | 2430 to 4440 | 63, 56 / 75, 47 / 78, 48 / 61, 21 |
| 55 | Free from Tyranny | entry → goal | short wall | switchback · 269° → 90° | 1761 to 4410 | 50, 64 / 58, 98 / 65, 68 / 57, 69 |
| 56 | Longshot | start → landing | return | open arc · 158° → 90° | 2839 to 4750 | 54, 47 / 63, 48 / 75, 21 / 78, 46 |
| 57 | Slanted Meadows Dash | wall 0 → wall 9 | dry stone | open C · 34° → 252° | 3043 to 4372 | 46, 65 / 21, 58 / 48, 50 / 47, 55 |
| 58 | Smiling Face Mountain | ramp 0 → platform | climb b | many turns · 198° → 192° | 2360 to 8766 | 65, 50 / 57, 55 / 46, 64 / 21, 98 |
| 59 | Skycliff Escapade | approach → down | jump cut | switchback · 4° → 340° | 1644 to 3172 | 49, 60 / 45, 51 / 44, 61 / 41, 78 |
| 60 | Super Blade Ball | wall 0 → wall 9 | flight | switchback · 59° → 315° | 2458 to 3731 | 59, 51 / 49, 61 / 45, 78 / 44, 75 |
| 61 | Balloon | inner 0 → inner 21 | outer | many turns · 190° → 256° | 6438 to 9257 | 51, 78 / 60, 75 / 59, 63 / 49, 54 |
| 62 | Monkey’s Revenge | terrace 0 → terrace 8 | nest | many turns · 352° → 122° | 2748 to 4200 | 5, 6 / 37, 4 / 3, 32 / 99, 52 |
| 63 | Sky Market Raceway | flight 0 → flight 12 | auction | switchback · 102° → 104° | 4746 to 7840 | 75, 54 / 78, 56 / 61, 47 / 51, 48 |
| 64 | Wartorn Chasm | gate → gate | pit track | closed loop · 180° → 0° | 3500 to 3860 | 55, 98 / 50, 68 / 58, 69 / 65, 70 |
| 65 | Carmel Lands | entry → apron | digits | many turns · 150° → 193° | 2299 to 4488 | 57, 58 / 46, 50 / 21, 55 / 48, 64 |
| 66 | Long Way Home | port → capitol | garden | switchback · 102° → 159° | 2999 to 3714 | 70, 67 / 69, 72 / 68, 73 / 98, 71 |
| 67 | Lords of Convolution | split → terminal | inner | many turns · 125° → 215° | 3124 to 4371 | 66, 72 / 70, 73 / 69, 71 / 68, 89 |
| 68 | The Calling | foot → summit 4 | choir | many turns · 202° → 351° | 1782 to 4717 | 98, 69 / 64, 70 / 55, 66 / 50, 67 |
| 69 | Concept Art | six 3 → nine 15 | north cut | closed loop · 202° → 192° | 2927 to 4538 | 68, 70 / 98, 66 / 64, 67 / 55, 72 |
| 70 | Hold Please | flight 0 → flight 16 | recover 0 | returning curve · 78° → 168° | 3830 to 7380 | 69, 66 / 68, 67 / 98, 72 / 64, 73 |
| 71 | Wrong Number | split → terminal | return | switchback · 345° → 69° | 2594 to 4030 | 73, 89 / 72, 74 / 67, 77 / 66, 76 |
| 72 | Dial Tone | entrance → balcony | dome | switchback · 31° → 317° | 2213 to 2804 | 67, 73 / 66, 71 / 70, 89 / 69, 74 |
| 73 | The Hard Way | outer → end | inside | switchback · 86° → 84° | 1970 to 2567 | 72, 71 / 67, 89 / 66, 74 / 70, 77 |
| 74 | Void | terrace 0 → terrace 8 | outside | switchback · 105° → 184° | 3527 to 4488 | 89, 77 / 71, 76 / 73, 79 / 72, 81 |
| 75 | Dark Reputation | outer → end | inside | open C · 317° → 110° | 1866 to 3157 | 78, 63 / 61, 54 / 51, 56 / 60, 47 |
| 76 | Midnight Rush | quay → bow | signal | switchback · 106° → 90° | 2197 to 2407 | 77, 79 / 74, 81 / 89, 80 / 71, 82 |
| 77 | Night Cruisin’ | square → night | lower | open C · 92° → 293° | 1990 to 2718 | 74, 76 / 89, 79 / 71, 81 / 73, 80 |
| 78 | After Midnight | ramp 0 → platform | climb b | many turns · 119° → 169° | 2370 to 8776 | 61, 75 / 51, 63 / 60, 54 / 59, 56 |
| 79 | Am Until the Am | outer → end | outer rail | switchback · 65° → 58° | 3242 to 4470 | 76, 81 / 77, 80 / 74, 82 / 89, 84 |
| 80 | 4 am Freestyle | rim → end | retry | open C · 228° → 7° | 2650 to 3750 | 81, 82 / 79, 84 / 76, 83 / 77, 85 |
| 81 | 5 am Sprint | field → terminal | upper | many turns · 92° → 92° | 2304 to 3714 | 79, 80 / 76, 82 / 77, 84 / 74, 83 |
| 82 | Screaming Dawn | section 1 → bank 8 | recovery | switchback · 90° → 49° | 4740 to 7449 | 80, 84 / 81, 83 / 79, 85 / 76, 90 |
| 83 | Eternal Night | start → out | night exit | returning curve · 245° → 216° | 4397 to 6136 | 84, 85 / 82, 90 / 80, 93 / 81, 92 |
| 84 | Candy City | gate → highest | arcade | returning curve · 90° → 69° | 1660 to 5540 | 82, 83 / 80, 85 / 81, 90 / 79, 93 |
| 85 | Ant Farm | door → pool | tokens 1 | many turns · 247° → 90° | 1851 to 4050 | 83, 90 / 84, 93 / 82, 92 / 80, 97 |
| 86 | Ultra Jump | bench → snowfield | lee | switchback · 98° → 62° | 4361 to 5170 | 95, 35 / 96, 94 / 97, 38 / 92, 19 |
| 87 | End of Worlds | foot → foot | world loop | closed loop · 0° → 0° | −430 to 14600 | All other levels on the first pass |
| 88 | High Wall | west → west | courtyard cut | closed loop · 0° → 0° | 3900 to 3900 | 9, 91, 8 / 11, 22, 16 / 15, 27 / 30, 17 |
| 89 | Sky Prizm Trail | prism → prism | — | closed loop · 91° → 90° | 13280 to 23400 | 71, 74 / 73, 77 / 72, 76 / 67, 79 |
| 90 | Skull Island | dock → brain | left orbit | switchback · 11° → 97° | 1578 to 3276 | 85, 93 / 83, 92 / 84, 97 / 82, 96 |
| 91 | Ice Bridge | watch 0 → watch 0 | hanging ice | closed loop · 0° → 291° | 3558 to 4590 | 88, 22 / 9, 8, 15 / 11, 16, 30 / 27, 28 |
| 92 | Molten Prison | handoff 0 → summit | shaft | returning curve · 61° → 230° | 2439 to 6480 | 93, 97 / 90, 96 / 85, 95 / 83, 86 |
| 93 | Skull Island 2 | dock → top | left orbit | switchback · 11° → 146° | 1608 to 5355 | 90, 92 / 85, 97 / 83, 96 / 84, 95 |
| 94 | Death Spiral | green → highest | down | returning curve · 113° → 88° | 3007 to 5760 | 35, 38 / 86, 19 / 95, 18 / 96, 10 |
| 95 | Unprepared | start → bowl 8 | return | switchback · 30° → 82° | 3751 to 4260 | 96, 86 / 97, 35 / 92, 94 / 93, 38 |
| 96 | Staring Contest | mark 0 → mark 4 | standby | switchback · 90° → 0° | 3527 to 4090 | 97, 95 / 92, 86 / 93, 35 / 90, 94 |
| 97 | Omega Jump | launch → lip 4 | descending bridges | switchback · 171° → 90° | 2967 to 6360 | 92, 96 / 93, 95 / 90, 86 / 85, 35 |
| 98 | Metrotropicalus | five way → far exit | right transfer | returning curve · 0° → 282° | 2580 to 17690 | 64, 68 / 55, 69 / 50, 70 / 58, 66 |
| 99 | Endure Madness | drain → jungle | lower world | many turns · 179° → 0° | −18200 to −430 | 25, 3, 1 / 37, 24, 23 / 5, 100 / 62, 2 |
| 100 | Chaos Spiral | approach 1 → finish | inside | returning curve · 201° → 90° | 616 to 21010 | 2, 23 / 14, 24, 1 / 13, 25, 99 / 39, 3 |

## Comparing neighboring ground

The audit follows 99 streets and 99 exchanges on the through course, plus the shared local connections. It records 201 unique comparisons. Repeated X and Z with a new floor height mark an overpass. An actual return to the same three coordinates closes a loop. Open C bends are measured by cumulative turn and end separation. Their silhouettes still need comparing at player scale.

Two neighboring pairs have open C bends on both sides. Leaving 26 for 36 changes from a perforated slope and downhill run to stacked hills and tunnel paths. Leaving 44 for 45 changes from the four-hill remix, which loses 1,322 units on its descents, to a sustained 1,515-unit climb. They warrant a visual check from the glass and on foot.

The comparison takes 65 evenly spaced plan samples from each route and tests all 4,950 pairs under translation, scale, rotation, reversal and reflection. No pair coincides within 0.001 normalized plan error. Of 93 pairs below 0.14, none are neighbors along the road or named parent and remix. Similarity in the plan is a prompt to inspect grades and payoffs. It does not establish identical play.

Run `node tools/rat-atlas-rings.mjs routes.json` to export the full entry and exit coordinates, paths, movement types, closure edges, divider locations, turn deltas, elevation and comparison data. The cabinet uses the same addresses. The script does not change the map.
