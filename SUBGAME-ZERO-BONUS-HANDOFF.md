# Subgame Zero Bonus

## The Finish Line Is Early

AiAi rolls through a finish tape that prints the winner too soon. He chases its stamp through Super Mario 64 and Spyro, then rewinds the spool to a wireframe arcade in 1980. Each crossing leaves a different impression. Seventy games later, AiAi has to paint the final mark himself.

The architect specified the original Super Mario 64 and Spyro as the opening and a selection of 70 iconic 3D games through time. The next portal deliberately rewinds to Atari’s 1980 Battlezone. From there the route advances by release year through Clair Obscur: Expedition 33 in 2025. Within a release year, scene pacing determines the order. AiAi retains his identity and the Subgame Zero rolling movement component throughout.

The ticket begins with a summit declaring itself the winner. Spyro’s rescue releases the spool. A radar sweep, a docking slot, a finish gantry, a shift clock and a goal-line replay each teach it a different way to recognize a crossing. At stop 69 Astro’s bots hand AiAi a brush. At stop 70 he deliberately rolls over a blank tape, turns back and paints it from the far bank. That is the first time the finish is printed after the runner crosses.

## Access and implementation status

The release destination is the World’s Fastest web game on backupstrats.com. In the game, choose **Local play → Subgame Zero Bonus → Play as AiAi** or activate the clock at the foot of board 36. Push the gallery portrait from behind, take the mountain switchback and cross the summit hinge. The stamp releases the dragon’s ribbon. Ride the ribbon and ring the bell on the far ledge. The clock opens onto the wireframe pyramid in Battlezone. Follow the two blips to the periscope and cross east between the pylons alongside the green sweep. The exit returns AiAi to board 36. **Menu → Leave to Dev Spiral** returns the outer avatar at any point. The existing story file retains its progression.

Open **World destinations → Creator area → Community maps and Subgame Zero Bonus**. The game map lists 70 selections, two beats per selection and a Spiral board per station. Six chapters have playable scenes in the source build. The remaining 64 have written scenarios on the route map. Each mounted chapter has a Play action.

Board 36 at +54 m anchors Mario, and board 74 at +68 m anchors Spyro. The rewind lands above board 80. Later chapters use six-board spacing up to board 482. The height on each chapter is relative to its board. Use `worldToPlate` and `plateToWorld` for the game’s downward Y axis. The portals connect one route above the existing Dev Spiral. Let the traveler leave voluntarily from any active scene.

## Course scale and player actions

The bonus menu opens six mounted chapters directly. Each single-chapter visit gives AiAi the incoming story prop and returns to the clock on board 36. The continuous route follows Mario into Spyro and Battlezone. Star Wars is the next planned stop. Direct chapter entry starts a separate visit.

| Game | How the space plays |
| --- | --- |
| Battlezone | Follow the blips around a wireframe pyramid, climb to the periscope, then match the moving radar bar during an eastbound crossing between two pylons. A missed sweep leaves the timing gate available for another pass. |
| Quake | The lower vaults split around a void. A lift puts AiAi on a gallery above his earlier path. The clerk’s switch and the marked face of the slipgate are on separate parts of the upper loop. The arrival shelf overlooks the start. |
| Gran Turismo | The ball is toy-sized beside a parked coupe. Choose the high tyre-gauge ramp or the offset socket slalom. Round the bumper, enter the brake strip in the correct direction and come to rest inside the calipers. An overshoot can be retried locally. |
| Shenmue | Read the roster upstairs and the clock below to select a shift. AiAi’s weight operates one forklift pedal at a time. Steer around a real stack, pick up and unload the pallet in Bay 3, then walk back to punch the card. |
| Tomb Raider (planned) | See the trophy from the entrance, descend into its cistern and push a block onto the tile. The rising counterweight gives access to the rim. Dropping the trophy into its tray brings the mechanism back down beside the exit. |

For the next early chapters, try the quickest direct line before adding length. Keep the recognizable player decision: choose a bank and meet the printout in Wipeout, lure the opponent off the Virtua Fighter ring, or read the security camera from cover in GoldenEye. Record an ordinary-input clear and what happens when the player cuts straight to the exit. Keep measured simulation times separate from human playtest times.

## Selected games and worker scenes

Years identify the selected release. Counter-Strike uses the 2000 retail 1.0 edition and Minecraft uses the 2011 full Java release. The scenes below are original playable parody designs. Detailed actions, outcomes and their handoffs live in `plate/bonus-route.js` and its three era modules.

| Stop | Year | Game | First miniature scene | Second miniature scene | Spiral board |
| ---: | ---: | --- | --- | --- | ---: |
| 1 | 1996 | Super Mario 64 | Wrong side of the painting | The mountain signs itself | 36 |
| 2 | 1998 | Spyro the Dragon | Awards before rescue | The spectator landing | 74 |
| 3 | 1980 | Battlezone | Find the solid line | Catch the sweep | 80 |
| 4 | 1983 | Star Wars | A gate in the stars | Switch off the shortcut | 86 |
| 5 | 1984 | Elite | Match the slot | Deliver one second | 92 |
| 6 | 1993 | Star Fox | Fly the arches | Fold the last gate | 98 |
| 7 | 1993 | Virtua Fighter | Stay in the ring | Win from inside | 104 |
| 8 | 1995 | Wipeout | Take the grid | Collect the printout | 110 |
| 9 | 1996 | Quake | Read the shadows | Take the other side | 116 |
| 10 | 1996 | Tomb Raider | Wake the counterweight | Trade the trophy | 122 |
| 11 | 1996 | Crash Bandicoot | Mind the fruit | Collect the receipt | 128 |
| 12 | 1997 | GoldenEye 007 | Get past reception | Finish the briefing | 134 |
| 13 | 1997 | Gran Turismo | Read the cones | Pass the box test | 140 |
| 14 | 1998 | The Legend of Zelda: Ocarina of Time | Find the missing note | Answer from tomorrow | 146 |
| 15 | 1998 | Metal Gear Solid | Get inside the box | Wait out the alert | 152 |
| 16 | 1998 | Half-Life | Ride the tram | Complete the sample run | 158 |
| 17 | 1998 | Sonic Adventure | Catch the coast | Give the pier back | 164 |
| 18 | 1999 | Tony Hawk’s Pro Skater | Spell the route | Land the line | 170 |
| 19 | 1999 | Shenmue | Read the noticeboard | Make the delivery | 176 |
| 20 | 2000 | Counter-Strike | Spend the warm-up | Play the objective | 182 |
| 21 | 2000 | Jet Set Radio | Catch the rail | Finish the tag | 188 |
| 22 | 2001 | Halo: Combat Evolved | Meet the landing party | Read the cartographer | 194 |
| 23 | 2001 | Grand Theft Auto III | Answer the fare light | Find the right street | 200 |
| 24 | 2001 | Ico | Keep the crossing open | Wait at the door | 206 |
| 25 | 2001 | Silent Hill 2 | Follow the static | Turn the map around | 212 |
| 26 | 2001 | Final Fantasy X | Enter the sphere pool | Time the pass | 218 |
| 27 | 2001 | Pikmin | Call the carriers | Bring it home | 224 |
| 28 | 2002 | Metroid Prime | Read the ruin | Roll the conduit | 230 |
| 29 | 2002 | Kingdom Hearts | Follow the stars | Turn the town key | 236 |
| 30 | 2002 | The Elder Scrolls III: Morrowind | Read the directions | Earn passage | 242 |
| 31 | 2003 | Prince of Persia: The Sands of Time | Run the wall | Spend one rewind | 248 |
| 32 | 2003 | Star Wars: Knights of the Old Republic | Choose a story | Keep your word | 254 |
| 33 | 2004 | The Sims 2 | Fix the floor plan | Clear the queue | 260 |
| 34 | 2004 | Half-Life 2 | Balance the crossing | Return the crate | 266 |
| 35 | 2004 | World of Warcraft | Accept the parcel | Turn it in | 272 |
| 36 | 2004 | Burnout 3: Takedown | Build a boost | Wait for the replay | 278 |
| 37 | 2005 | Shadow of the Colossus | Find the foothold | Reach the sigil | 284 |
| 38 | 2005 | Resident Evil 4 | Find the shutters | Ring out | 290 |
| 39 | 2006 | Wii Sports | Read the lane | Pick up the spare | 296 |
| 40 | 2006 | Gears of War | Cross the arcade | Beat the shutter | 302 |
| 41 | 2007 | Portal | Put both ends in sight | Keep the momentum | 308 |
| 42 | 2007 | BioShock | Descend to arrivals | Restore the flow | 314 |
| 43 | 2007 | Mass Effect | Chart the jump | Make the appointment | 320 |
| 44 | 2007 | Super Mario Galaxy | Find the underside | Launch between laps | 326 |
| 45 | 2008 | Mirror’s Edge | Read the roof | Deliver the message | 332 |
| 46 | 2009 | Batman: Arkham Asylum | Read the room | Change the signal | 338 |
| 47 | 2009 | Uncharted 2: Among Thieves | Climb the carriage | Catch the next car | 344 |
| 48 | 2010 | Red Dead Redemption | Dry platform | Last carriage | 350 |
| 49 | 2011 | Minecraft | The missing cube | Detector rail | 356 |
| 50 | 2011 | Dark Souls | Undead Burg stair | Bell return | 362 |
| 51 | 2011 | The Elder Scrolls V: Skyrim | Barrow door | Word wall | 368 |
| 52 | 2012 | Journey | The buried hem | The answering note | 374 |
| 53 | 2013 | The Last of Us | The flooded underpass | Ladder from above | 380 |
| 54 | 2013 | Grand Theft Auto V | Los Santos overhead | Under the flyover | 386 |
| 55 | 2014 | Mario Kart 8 | Sideways grandstand | Glider gate | 392 |
| 56 | 2015 | Rocket League | Backboard pass | Goal-line replay | 398 |
| 57 | 2015 | The Witcher 3: Wild Hunt | The notice board | Witcher senses | 404 |
| 58 | 2015 | Splatoon | Wet wall | The last patch | 410 |
| 59 | 2016 | Overwatch | King’s Row corner | Overtime | 416 |
| 60 | 2017 | The Legend of Zelda: Breath of the Wild | Magnetic bridge | After the updraft | 422 |
| 61 | 2017 | Fortnite Battle Royale | Bus fare | Last safe tile | 428 |
| 62 | 2018 | God of War | Lake of Nine | Realm travel room | 434 |
| 63 | 2018 | Red Dead Redemption 2 | Horseshoe Overlook | Leave the frame | 440 |
| 64 | 2019 | Outer Wilds | An Hourglass Twin | Same window, later sky | 446 |
| 65 | 2020 | Animal Crossing: New Horizons | One fossil short | Island time | 452 |
| 66 | 2020 | Half-Life: Alyx | Gravity gloves | The fabricator tray | 458 |
| 67 | 2022 | Elden Ring | The golden trail | Spiritspring crest | 464 |
| 68 | 2023 | Baldur’s Gate 3 | Initiative order | End turn | 470 |
| 69 | 2024 | Astro Bot | Dual Speeder landing | Rescue stack | 476 |
| 70 | 2025 | Clair Obscur: Expedition 33 | The painted number | After the crossing | 482 |

The selection spans arcade, home computers, consoles and VR, and includes racing, exploration, stealth, role-playing, social simulation, sport, puzzles and competitive play. Museum selections and developer records informed the choices. Recent games were selected for their specific mechanics and contemporary recognition. [The Strong’s arcade history](https://www.museumofplay.org/blog/gone-but-not-forgotten-vector-games/) · [World Video Game Hall of Fame](https://www.museumofplay.org/exhibits/world-video-game-hall-of-fame/inducted-games/) · [Nintendo’s 3D Zelda interview](https://iwataasks.nintendo.com/interviews/3ds/zelda-ocarina-of-time/4/0/) · [BAFTA Best Game](https://www.bafta.org/awards/games/best-game/) · [Team Asobi on Astro Bot](https://blog.playstation.com/2024/05/30/astro-bot-arrives-on-ps5-september-6/) · [Expedition 33 launch](https://www.expedition33.com/post/out-now)

## Worker implementation

1. Register each chapter with stable map and plate IDs. Build the two miniature scenes specified in each chapter’s beat records. A scene can span several plates. The gallery starter is a group of three adjoining pieces shared with the local workshop. Keep a single geometry definition in `plate/bonus-gallery.js`. The setup map draws actual board elevations and lists registered supercuts from their source tables.
2. Use `plate/plate-runtime.js` and its compiled `MOVEMENT_COMPONENTS.gravy` from `plate/plate-movement.js`. Expose AiAi as the bonus traveler and give the player the inputs needed from the start. The regular campaign’s tag roster, file and ability unlocks are separate. The existing Monkey Ball unlock in the base game supplies no entry requirement. The worker’s gameplay checkout uses the campaign label `Subgame Zero Bonus` and the same independent networking policy.
3. Drive the stamp, ribbon, bell and each chapter’s local fixtures from contacts with the actual rolling body and local Use input. The scene scripts request world changes through the game runtime. MAX owns pose, collision, inputs, transitions and saves. Enter a chapter through its real portal. Its outgoing portal becomes usable after that chapter’s two interactions. Crossing issues one handoff. Revisiting or retrying a contact must preserve completed work.
4. Record a safe supported position at entry and after each completed miniature level. A fall beyond the active station’s recovery volume returns the traveler to that position with safe velocity. Voluntary **Leave to Dev Spiral** takes priority over the fall script. Disarm recovery on departure so it cannot pull someone back after leaving. Restore normal controls on the board. A completed run may return or continue through the next mounted chapter. A missing successor gets a visible return.
5. Give each authored non-avatar an owning plate, including the frame, stamp fixture, ribbon, bell, gate, portal furniture and scripted collision shapes. Count the deployed pieces once, including a folded or distant piece that still exists. Treat base-mesh cost as an authoring target. Track current view cost and shared update cost separately. AiAi is the avatar. Decorative attachments and persistent fixtures still need an owner. A vehicle avatar, if a later scene uses one, keeps its plate-owned identity and residency when parked.
6. Keep play available locally, with zero admission, donations, paid registrations, credit accrual or required network connection for this bonus. Opening the bonus and crossing its portals must never invoke the existing paid community-handle or support flows. A creator explicitly chooses any ordinary workshop publication as a separate action. Online spectators may observe the local run. Contacts, objectives and progress resolve locally.

## Mounting the next selected game

Take the next selected entry from `bonusRoute.chapters`. It supplies an edition, stable ID, year, board, height, two beats, objective IDs and the continuation. Define its rooms, checkpoints, physical contacts and portal receiving point in the worker’s map/script registry. A chapter can have multiple plates and more than one path. Use a location and action that tell a small joke about that game. Leave enough story in the outgoing handoff to motivate the next stop. Keep planned entries visible as plans until their bound geometry, actions and return path work.

Players can start with **Community plates → Add gallery starter** on the selected local plate. It saves one editable group, which the workshop can decompile. Existing workshop publication, owner checks and subscriptions supply the normal community map path. Current mounted maps come from `reviewableWorkshopGames`. The map index reads registered editions and excerpts from `compilationMaps()`; series and functional compilations come from the world’s Axiom Gauge roster.

## Acceptance for the current playable slice

Start offline with an ordinary file. Enter at the Spiral, roll as AiAi and push the painting. Miss the upper side of the summit and confirm the gate waits. Complete a beat, fall and recover with the stamp. In Spyro, lower the ribbon, cross the gap and ring the far bell. In Battlezone, reach the raised periscope, stamp the spool at the timing gate and take the return to board 36. Check voluntary departure, original controls, map and unlocks. A delayed spectator receipt leaves the local run advancing. Reserve story completion for stop 70.

## Source handoff

The local setup branch is `setup/subgame-zero-bonus` in the setup chat’s `work/bus` checkout. The worker’s playable branch is `feature/zero-bonus-journey`. The portable setup bundle carries a clean snapshot on `handoff/zero-bonus-70`, based on public revision `2c6a998849e8077e4587e2a95bec0d3b6ae5b9d0`. From a game checkout containing that revision, load the handoff into a review branch.

```powershell
git fetch "C:/path/to/Subgame Zero setup.bundle" refs/heads/handoff/zero-bonus-70:refs/heads/review/zero-bonus-70
```

Regenerate the release with `node tools/build-map-stream.mjs` and check it with `node tools/build-map-stream.mjs --check`. Run the normal movement and portal tests before the repository’s physical browser acceptance pass. The generated offline map is also usable on its own.

The earlier gameplay handoff contains five playable worlds and 70 itinerary entries. The web release also requires the later Battlezone commit from the gameplay branch.

```powershell
git fetch "C:/path/to/Subgame Zero Bonus.bundle" refs/heads/handoff/zero-bonus-playable:refs/heads/review/zero-bonus-playable
```
