export const earlyStops = [
  {
    id: "battlezone", game: "Battlezone", year: 1980, edition: "Atari arcade original",
    title: "The horizon enters the race",
    beats: [
      {title: "Find the solid line", action: "Follow the radar blip around a wireframe pyramid until both ends of the tape line up in the periscope.", result: "The mountain outline gets a lane number. It stays on the horizon no matter how far AiAi rolls."},
      {title: "Catch the sweep", action: "Roll between the two near pylons as the radar sweep passes them.", result: "The sweep registers a real crossing and inks the first date on the spool."}
    ], carryOut: "radar-sweep"
  },
  {
    id: "star-wars", game: "Star Wars", year: 1983, edition: "Atari vector arcade original",
    title: "Stay in the trench",
    beats: [
      {title: "A gate in the stars", action: "Thread the wireframe towers until their lights trace a corridor down toward the surface.", result: "The tape dives into the trench and starts timing the walls."},
      {title: "Switch off the shortcut", action: "Take the low branch at the trench fork and roll through the small exhaust-ring target.", result: "The target punches a clean hole in the time strip. The walls lose their trophies."}
    ], carryOut: "trench-ring"
  },
  {
    id: "elite", game: "Elite", year: 1984, edition: "BBC Micro original",
    title: "Docking clearance",
    beats: [
      {title: "Match the slot", action: "Watch a wireframe station rotate, then steer the spool through its rectangular docking slot.", result: "The customs desk weighs the finish tape as freight."},
      {title: "Deliver one second", action: "Carry the stamped cargo pod to the departure lane and line up with the rotating slot from inside.", result: "The second is released from customs and travels out on the tape."}
    ], carryOut: "docking-seal"
  },
  {
    id: "star-fox", game: "Star Fox", year: 1993, edition: "Super NES original",
    title: "Do a gate roll",
    beats: [
      {title: "Fly the arches", action: "Steer a temporary glider down a short polygon valley and pass beneath three arches.", result: "A wingmate’s checkpoint sign calls every arch the final one."},
      {title: "Fold the last gate", action: "Bank through the tilted final arch and touch down on the lit corner of the runway.", result: "The glider folds away. A wing-shaped impression lands just past the final arch."}
    ], carryOut: "wing-stamp"
  },
  {
    id: "virtua-fighter", game: "Virtua Fighter", year: 1993, edition: "Sega arcade original",
    title: "The ring-out referee",
    beats: [
      {title: "Stay in the ring", action: "Hold the center of the square ring while a blocky sparring partner's scripted footwork nudges the spool.", result: "The referee points at a finish line painted outside the arena."},
      {title: "Win from inside", action: "Bait the partner toward the boundary, turn on the edge, and stay on the platform until the partner steps out.", result: "The referee finally stamps the competitor still in the ring."}
    ], carryOut: "ring-seal"
  },
  {
    id: "wipeout", game: "Wipeout", year: 1995, edition: "PlayStation original",
    title: "Fast lane, slow printer",
    beats: [
      {title: "Take the grid", action: "Use the banking of a short anti-gravity track to line up with two offset boost pads.", result: "AiAi outruns the printer. Its paper trails over the next bend."},
      {title: "Collect the printout", action: "Ride the outside wall through the chicane and meet the falling sheet at the gantry.", result: "The gantry validates the lap after AiAi reaches it."}
    ], carryOut: "boost-chevron"
  },
  {
    id: "quake", game: "Quake", year: 1996, edition: "MS-DOS original",
    title: "The slipgate clerk",
    beats: [
      {title: "Read the shadows", action: "Take either vaulted arcade around the open shaft. Call the iron cage at the brass plate, then board it and look back down at the arches as it climbs.", result: "The cage tips onto a balcony above the arcade. The slipgate clerk keeps the IN stamp on the opposite wall."},
      {title: "Take the other side", action: "Circle the upper gallery to the clerk’s switch, double back to the striped face, then roll through the lit slipgate.", result: "OUT lands beside IN on the spool. AiAi emerges on a shelf above the doorway where he came in."}
    ], carryOut: "slipgate-rune"
  },
  {
    id: "tomb-raider", game: "Tomb Raider", year: 1996, edition: "Saturn / PlayStation / MS-DOS original",
    title: "The relic on the wrong plinth",
    beats: [
      {title: "Wake the counterweight", action: "From the upper doorway, spot the trophy across the dry cistern. Zigzag down its three ledges, get behind the loose block and push it onto the pressure tile.", result: "The counterweight rises beside the starting doorway. Its stone lip now reaches a shelf halfway up the cistern."},
      {title: "Trade the trophy", action: "Ride the counterweight back up, roll around the rim and tip the trophy into the empty tray below. Follow it down the stairs to collect the impression.", result: "The trophy’s weight lowers the tray beside the exit. The missing relic leaves its shape on the tape."}
    ], carryOut: "relic-rubbing"
  },
  {
    id: "crash-bandicoot", game: "Crash Bandicoot", year: 1996, edition: "PlayStation original",
    title: "The crate audit",
    beats: [
      {title: "Mind the fruit", action: "Follow a Wumpa-fruit trail across a fully three-dimensional jungle clearing and trip three marked crates.", result: "A box-counting sign insists a crate is missing and drops a giant boulder into the return lane."},
      {title: "Collect the receipt", action: "Roll toward the camera ahead of the boulder, veer into the last crate bay, then exit through the carved gate.", result: "The tally finally agrees. The intact crate on the sign stamps the tape."}
    ], carryOut: "crate-tally"
  },
  {
    id: "goldeneye", game: "GoldenEye 007", year: 1997, edition: "Nintendo 64 original",
    title: "On Her Majesty’s timer",
    beats: [
      {title: "Get past reception", action: "Carry the spool across the concrete dam and duck into a checkpoint hut while the security camera looks away.", result: "The objective watch opens. It lists the tape as both agent and objective."},
      {title: "Finish the briefing", action: "Touch the final checkpoint then roll off the marked end of the dam onto the short elastic return line.", result: "The watch waits for the landing before it checks the last box."}
    ], carryOut: "watch-check"
  },
  {
    id: "gran-turismo", game: "Gran Turismo", year: 1997, edition: "PlayStation original",
    title: "A licence to stop",
    beats: [
      {title: "Read the cones", action: "From wheel height in a mechanic’s garage, choose the blue ramp over the tyre gauge or weave between three gold socket gates. Both lines lead to the same timing beam.", result: "The tape takes a photo finish halfway through the test. The instructor still wants a stopping distance."},
      {title: "Pass the box test", action: "Round the nose of the parked coupe. Approach the yellow brake strip from the back straight and bring the whole ball to rest between the mechanic’s caliper jaws.", result: "The licence printer accepts a clean stop. An overshoot sends AiAi back around the yellow strip for another attempt."}
    ], carryOut: "licence-stamp"
  },
  {
    id: "ocarina", game: "The Legend of Zelda: Ocarina of Time", year: 1998, edition: "Nintendo 64 original",
    title: "The door that knew the tune",
    beats: [
      {title: "Find the missing note", action: "Roll across three floor notes in a torchlit hall and listen for the one the echo omits.", result: "A stone door plays the melody backward and opens onto a miniature courtyard."},
      {title: "Answer from tomorrow", action: "Return through the courtyard's time doorway and cross the missing note on the other side.", result: "Two chimes sound in order and the temple lends the tape a measure of time."}
    ], carryOut: "temple-measure"
  },
  {
    id: "metal-gear-solid", game: "Metal Gear Solid", year: 1998, edition: "PlayStation original",
    title: "The cardboard medal",
    beats: [
      {title: "Get inside the box", action: "Slip beneath a cardboard cover on the loading dock and cross when the patrol's sight cone turns.", result: "The cover earns a visitor badge. The spool is still signed out."},
      {title: "Wait out the alert", action: "Pause in the freight lift's blind corner until the alert clears, then roll the box onto the freight scale.", result: "The lift stamps the contents as one passenger and one very punctual box."}
    ], carryOut: "freight-pass"
  },
  {
    id: "half-life", game: "Half-Life", year: 1998, edition: "Windows original",
    title: "An unforeseen arrival",
    beats: [
      {title: "Ride the tram", action: "Roll onto a tiny transit car and stay aboard until a laboratory window passes the spool scanner.", result: "The intercom announces arrival before the car's doors open."},
      {title: "Complete the sample run", action: "Nudge a specimen cart into the test chamber and follow the strip through the short-lived rift it opens.", result: "A late tram ticket comes out with the chamber's resonance trace."}
    ], carryOut: "transit-ticket"
  },
  {
    id: "sonic-adventure", game: "Sonic Adventure", year: 1998, edition: "Dreamcast original",
    title: "The whale signs second",
    beats: [
      {title: "Catch the coast", action: "Follow the ring trail around a beach curve and take a spring onto the boardwalk.", result: "A whale rises behind the pier. The tape has already hung a medal on its fin."},
      {title: "Give the pier back", action: "Race over the remaining boards, then take the sideways spring as the final section tips.", result: "The whale drops its medal, and the loop on the shore prints the actual split."}
    ], carryOut: "coastal-split"
  },
  {
    id: "tony-hawk", game: "Tony Hawk’s Pro Skater", year: 1999, edition: "PlayStation original",
    title: "One last letter",
    beats: [
      {title: "Spell the route", action: "Follow four oversized letters through a warehouse and up the quarter pipe's broad return ramp.", result: "The timer stops after four letters. The fifth is riding the rail overhead."},
      {title: "Land the line", action: "Roll up the kicker, follow the rail under a hanging E, and land on the marked flat.", result: "The word SKATE closes only on the landing. The E embosses the strip."}
    ], carryOut: "landing-letter"
  },
  {
    id: "shenmue", game: "Shenmue", year: 1999, edition: "Dreamcast original",
    title: "Wait for the shift",
    beats: [
      {title: "Read the noticeboard", action: "Climb the office gangway to read the shift roster, check the factory clock downstairs, then choose the dispatch drawer for the next shift.", result: "At 12:45 the morning drawer is closed. The 13:00 card assigns a two-stripe pallet to Bay 3."},
      {title: "Make the delivery", action: "Roll onto the four directional pedals to steer the forklift. Raise the pallet with the middle pedal, work around the container stack, unload in Bay 3, then punch the card on the bell.", result: "The forklift driver gets a delivery receipt. AiAi takes the harbor timecard to the portal."}
    ], carryOut: "harbor-timecard"
  }
];
