export const modernStops = [
  {
    id:'red-dead-redemption', game:'Red Dead Redemption', year:2010, edition:'Original Xbox 360 / PlayStation 3 release',
    title:'The noon train is already late',
    beats:[
      {title:'Dry platform',action:'Roll up the Armadillo water-tower ramp and tip the spout into the waiting engine.',result:'The locomotive pulls away. The station clock still insists it has arrived.'},
      {title:'Last carriage',action:'Take the baggage lift to the caboose and roll the tape beneath the conductor’s ticket punch.',result:'The ticket gets an actual departure time beside its imaginary arrival.'}
    ], carryOut:'departure-punch'
  },
  {
    id:'minecraft', game:'Minecraft', year:2011, edition:'Java Edition 1.0 full release',
    title:'One block past the detector',
    beats:[
      {title:'The missing cube',action:'Push the loose grass block into a one-block gap and roll the minecart onto the bridge.',result:'A redstone torch goes dark while the cart is still short of the finish.'},
      {title:'Detector rail',action:'Send the cart down the far slope, then roll across the detector rail behind it.',result:'Two redstone pulses leave separate square marks for the cart and for AiAi.'}
    ], carryOut:'redstone-pulse'
  },
  {
    id:'dark-souls', game:'Dark Souls', year:2011, edition:'Original console release',
    title:'The shortcut back to first place',
    beats:[
      {title:'Undead Burg stair',action:'Climb the outer stair from a bonfire and nudge the folded ladder off the upper ledge.',result:'The ladder drops beside the bonfire. From above, AiAi can see both ends of the course.'},
      {title:'Bell return',action:'Cross the tower threshold, then drop onto the hanging bell rope beyond it.',result:'A bell toll prints on the tape after the threshold stamp. Resting at the bonfire leaves the shortcut open.'}
    ], carryOut:'bell-impression'
  },
  {
    id:'skyrim', game:'The Elder Scrolls V: Skyrim', year:2011, edition:'Original PC / console release',
    title:'The claw reads from the other side',
    beats:[
      {title:'Barrow door',action:'Roll a giant golden claw onto its back. Follow the symbols on its palm around the three door rings.',result:'The rings line up and the stone door drops into the floor.'},
      {title:'Word wall',action:'Climb the draugr hall steps and carry the tape through the glowing word on the far wall.',result:'The word leaves an impression that can only be read from inside the opened chamber.'}
    ], carryOut:'barrow-rubbing'
  },
  {
    id:'journey', game:'Journey', year:2012, edition:'PlayStation 3 original',
    title:'A scarf longer than the race',
    beats:[
      {title:'The buried hem',action:'Slide down the dune and touch the cloth creatures caught beneath two fallen arches.',result:'They unfurl into the missing span. The printed finish hangs uselessly below it.'},
      {title:'The answering note',action:'Ride the cloth lift, cross the bridge, then touch the chime beside the other traveler.',result:'Two notes travel back along the cloth. Their meeting point leaves a stitch across the tape.'}
    ], carryOut:'scarf-stitch'
  },
  {
    id:'the-last-of-us', game:'The Last of Us', year:2013, edition:'PlayStation 3 original',
    title:'One more passenger',
    beats:[
      {title:'The flooded underpass',action:'Roll along the dry curb to free a wooden pallet, then push it to the far bank with its passenger aboard.',result:'The passenger reaches the ledge. The tape has already printed AiAi as the only arrival.'},
      {title:'Ladder from above',action:'Wait for the passenger to lower the ladder, climb it, and roll through the opening together.',result:'Two wet tracks cross the ticket side by side. The printer makes room for a second name.'}
    ], carryOut:'paired-watermarks'
  },
  {
    id:'grand-theft-auto-v', game:'Grand Theft Auto V', year:2013, edition:'Original PlayStation 3 / Xbox 360 release',
    title:'Three views of one intersection',
    beats:[
      {title:'Los Santos overhead',action:'Roll over three character-switch discs on the parking roof to see a single junction from three heights.',result:'The street camera sees the finish tape. The rooftop camera reveals its shadow one block early.'},
      {title:'Under the flyover',action:'Take the service ramp under the junction and push the timing board into the stripe’s shadow.',result:'All three views print the same crossing on a single contact sheet.'}
    ], carryOut:'three-view-contact-sheet'
  },
  {
    id:'mario-kart-8', game:'Mario Kart 8', year:2014, edition:'Wii U original',
    title:'The lap counter on the ceiling',
    beats:[
      {title:'Sideways grandstand',action:'Take the blue anti-gravity strip up the wall and follow it above the spectators.',result:'The upside-down lap counter flashes FINISH with the start grid still visible below.'},
      {title:'Glider gate',action:'Leave the high ramp, glide through the hanging ring, and land beyond the checkered stripe.',result:'The landing stamps all four corners of the checkered ticket on the same lap.'}
    ], carryOut:'checkered-lap'
  },
  {
    id:'rocket-league', game:'Rocket League', year:2015, edition:'Original PlayStation 4 / PC release',
    title:'Which ball scored?',
    beats:[
      {title:'Backboard pass',action:'Push the match ball up the curved arena wall and roll underneath its rebound.',result:'The scoreboard follows AiAi’s smaller ball and celebrates at midfield.'},
      {title:'Goal-line replay',action:'Redirect the match ball into the net, then park AiAi outside the goal during the replay.',result:'The replay freezes with the large ball across the line. Its hexagonal print settles the score.'}
    ], carryOut:'goal-line-replay'
  },
  {
    id:'the-witcher-3', game:'The Witcher 3: Wild Hunt', year:2015, edition:'Original Wild Hunt release',
    title:'Contract for a missing minute',
    beats:[
      {title:'The notice board',action:'Roll beneath the crooked Velen notice board and follow the glowing trail into a dry millrace.',result:'The trail splits into bootprints and the much wider track of a runaway stamp wheel.'},
      {title:'Witcher senses',action:'Follow the wheel track behind the mill and press the missing seal into the contract.',result:'The notice records where the wheel actually stopped. Its round impression joins the tape.'}
    ], carryOut:'contract-seal'
  },
  {
    id:'splatoon', game:'Splatoon', year:2015, edition:'Wii U original',
    title:'Turf beyond the stripe',
    beats:[
      {title:'Wet wall',action:'Push the ink roller along the alley, then ride the strip of matching ink up the wall.',result:'A patch of untouched rooftop comes into view above the painted finish.'},
      {title:'The last patch',action:'Roll across the roof patch before dropping onto the judging pad below.',result:'The turf tally flips after the final patch fills. An ink swatch dries on the tape.'}
    ], carryOut:'turf-swatch'
  },
  {
    id:'overwatch', game:'Overwatch', year:2016, edition:'Original 2016 team game',
    title:'Overtime for an empty payload',
    beats:[
      {title:'King’s Row corner',action:'Stay beside the payload as it rounds the street corner. Step away to open the foundry gate.',result:'The cart stops when AiAi leaves it. The tape keeps counting down.'},
      {title:'Overtime',action:'Get back inside the escort ring and walk the cart all the way onto its dock.',result:'The overtime wick burns until the wheels settle. A dock stamp closes the impression.'}
    ], carryOut:'overtime-wick'
  },
  {
    id:'breath-of-the-wild', game:'The Legend of Zelda: Breath of the Wild', year:2017, edition:'Original Nintendo Switch / Wii U release',
    title:'A shrine for the wrong second',
    beats:[
      {title:'Magnetic bridge',action:'Stand on the Magnesis pedestal and slide the metal slab across the gap between shrine platforms.',result:'A draft rises through the open space the slab used to cover.'},
      {title:'After the updraft',action:'Ride the draft, open the borrowed paraglider, and land on the switch beyond the gate.',result:'Only the landing completes the shrine circuit. Its last blue pulse transfers to the tape.'}
    ], carryOut:'shrine-pulse'
  },
  {
    id:'fortnite-battle-royale', game:'Fortnite Battle Royale', year:2017, edition:'Original Battle Royale mode',
    title:'Victory for an empty island',
    beats:[
      {title:'Bus fare',action:'Drop from a miniature Battle Bus, steer the glider toward the hill, and land beside three stacked ramp pieces.',result:'The closing storm ring separates the pieces from a victory banner on the ridge.'},
      {title:'Last safe tile',action:'Snap the three ramps into their marked sockets and climb onto the final safe tile.',result:'The storm reaches the ridge after AiAi. Its circular edge presses through the early victory banner.'}
    ], carryOut:'storm-ring'
  },
  {
    id:'god-of-war-2018', game:'God of War', year:2018, edition:'PlayStation 4 Norse adventure',
    title:'The shore the lake remembers',
    beats:[
      {title:'Lake of Nine',action:'Cross the turning bridge to the serpent marker and roll the sounding stone into its hollow.',result:'The lake drops, exposing an older dock beneath the finish sign.'},
      {title:'Realm travel room',action:'Carry the dock’s tide marker up the temple ramp and align it with the matching branch on the realm table.',result:'The branch lights at the old waterline. The tape keeps both heights in order.'}
    ], carryOut:'two-tide-marks'
  },
  {
    id:'red-dead-redemption-2', game:'Red Dead Redemption 2', year:2018, edition:'Original PlayStation 4 / Xbox One release',
    title:'The photographer waits',
    beats:[
      {title:'Horseshoe Overlook',action:'Roll the camp camera up the bluff and fit its three tripod feet into the lookout stones.',result:'Through the viewfinder the finish tape hides a deer trail behind the grass.'},
      {title:'Leave the frame',action:'Cross the trail, step outside the frame, and wait for the deer to pass before pressing the shutter plate.',result:'The photograph catches the deer crossing AiAi’s fresh wheel track. The camp ledger gets the sequence right.'}
    ], carryOut:'camp-photograph'
  },
  {
    id:'outer-wilds', game:'Outer Wilds', year:2019, edition:'Original Xbox One / PC release',
    title:'Twenty-two minutes on a loop',
    beats:[
      {title:'An Hourglass Twin',action:'Drop down the observatory shaft before the rising sand covers its lower window. Read the star diagram.',result:'The loop starts over on Timber Hearth. AiAi remembers which star the window framed.'},
      {title:'Same window, later sky',action:'Return by the high ledge and align the signalscope with that star over the newly filled shaft.',result:'One note links two visits. The tape retains the interval across the reset.'}
    ], carryOut:'loop-memory'
  },
  {
    id:'animal-crossing-new-horizons', game:'Animal Crossing: New Horizons', year:2020, edition:'Nintendo Switch original',
    title:'The museum opens tomorrow',
    beats:[
      {title:'One fossil short',action:'Follow the star-shaped dig marks to the riverbank and push the last fossil crate onto the museum cart.',result:'Blathers opens a display with one empty footprint beside the skeleton.'},
      {title:'Island time',action:'Follow the beach path back at sunrise and settle the crate in the empty display.',result:'The museum stamp records the new day beside the fossil. The first ticket still has yesterday’s date.'}
    ], carryOut:'museum-date-stamp'
  },
  {
    id:'half-life-alyx', game:'Half-Life: Alyx', year:2020, edition:'Original PC VR release',
    title:'A receipt just out of reach',
    beats:[
      {title:'Gravity gloves',action:'Roll onto the glove rest and pull a resin puck through the gap in the City 17 service grate.',result:'The puck lands on AiAi’s side, leaving the locked door and its timer untouched.'},
      {title:'The fabricator tray',action:'Carry the puck around the service corridor and set it in the fabricator’s recessed tray.',result:'The machine prints a time only when the tray seats. Its embossed receipt sticks to the spool.'}
    ], carryOut:'resin-receipt'
  },
  {
    id:'elden-ring', game:'Elden Ring', year:2022, edition:'Original base game',
    title:'Grace points past the finish',
    beats:[
      {title:'The golden trail',action:'Follow the light from a Site of Grace to a cliff edge and look down for the spiritspring.',result:'The finish flag is visible across the ravine, but its reflection points back to the updraft.'},
      {title:'Spiritspring crest',action:'Drop onto the spring, ride it to the upper shelf, and roll past the little Erdtree marker.',result:'The gold trace curves over the ravine and ends at the landing. AiAi takes its impression.'}
    ], carryOut:'grace-trace'
  },
  {
    id:'baldurs-gate-3', game:'Baldur’s Gate 3', year:2023, edition:'Full release',
    title:'The finish loses initiative',
    beats:[
      {title:'Initiative order',action:'Roll the giant twenty-sided die down the stair. Move the finish token behind AiAi on the turn-order rail.',result:'For once the banner has to wait its turn. A platform stops above the lower gallery.'},
      {title:'End turn',action:'Jump onto the platform, ride it across the gallery, and press End Turn on the opposite bank.',result:'The banner finally takes its action. The die face and the crossing get separate spaces on the tape.'}
    ], carryOut:'initiative-impression'
  },
  {
    id:'astro-bot', game:'Astro Bot', year:2024, edition:'PlayStation 5 original',
    title:'One missing passenger',
    beats:[
      {title:'Dual Speeder landing',action:'Ride the controller-shaped glider through the silver hoops and land beside a stranded bot.',result:'The passenger counter flashes complete while the little bot is still hanging from the ledge.'},
      {title:'Rescue stack',action:'Push the spring drum beneath the bot and give it a bounce onto the waiting stack of passengers.',result:'The bots pass down the printer’s missing brush. Its bristles have room for one final mark.'}
    ], carryOut:'unstamped-brush'
  },
  {
    id:'clair-obscur-expedition-33', game:'Clair Obscur: Expedition 33', year:2025, edition:'Original Expedition 33 release',
    title:'The last mark comes second',
    beats:[
      {title:'The painted number',action:'Carry the brush past the numbered monolith. Dodge each painted wave on its beat to reach the footbridge.',result:'The tape unrolls across the bridge. The printer reaches for its brush and finds AiAi carrying it.'},
      {title:'After the crossing',action:'Roll over the blank finish tape first. From the far bank, sweep the brush back across it once.',result:'The last mark lands after the crossing. Every timer impression prints in order, and AiAi rolls home above the Dev Spiral.'}
    ], carryOut:'last-mark-after-crossing'
  }
];
