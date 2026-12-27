// Earlier design records: PassApp and the delivery-entrance example (2026-10-01),
// Download Patrol title correction (2026-10-05), and Dev Spiral source record (2026-11-30).
// The current delivery workflow and home/drop-point brief come from the architect.
export const engineFieldLessons = [
  {
    id: 'field-delivery', category: 'field', title: 'Food delivery',
    script: [
      'Follow a vegetarian meal from the kitchen to the requested drop point. The map shows where to leave it. Vector Traversal describes the trip. Dire Custody records who holds the meal and who receives it.',
      'The courtyard has a playable counter-to-counter delivery. Its Restaurants & routing panel also has a separate device-local log for participant-reported physical pickups and receipts.'
    ],
    exercise: 'At the Backup Strats counter, choose Fruit bowl, select another restaurant and pick it up. Read the in-transit label before carrying it to the receiving counter. Hand over intact food there and read the receipt.',
    related: ['field-footprint', 'field-traversal', 'field-custody', 'field-qr'], status: 'lab'
  },
  {
    id: 'field-footprint', category: 'field', title: 'House layout & drop point',
    script: [
      'A resident can contribute a small, accurate part of the map by drawing a home to scale. Spend the polygon budget on the turns, floor changes and entrances that determine where a carrier can go.',
      'In this exercise, a front door and side porch share the same address. A single marker for the building leaves both options open. A marker beside the side-porch bench identifies one exact drop point.'
    ],
    exercise: 'In the plate editor, set a placement and choose Place delivery exercise. It adds a 240 × 180 house and a separate green drop pad. Start at the gap in the front wall, cross the room and leave through the side opening onto the porch. The center of the pad beside the bench is the exact target. Select the house and choose Decompile to move its walls individually.',
    related: ['editor-footprint', 'editor-shapes', 'field-delivery', 'field-qr'], status: 'lab'
  },
  {
    id: 'field-traversal', category: 'field', title: 'Vector Traversal',
    script: [
      'A plan describes a route. A recording preserves observations. In local World, open Vector Traversal → Import Android walk/run or Car + Foot. Use an Android walk you control for the itinerary and keep two saved drives available.',
      'Exercise 74.1 · For a combined Car + Foot history, choose Next Car → Foot and Next coverage gap. Read the trip time and session time separately. A missing sample leaves an interval of uncertainty. Export original keeps the file. This history plays on a timeline and stays out of the itinerary picker.',
      'For the separate walk, open Drive and walk itineraries and choose New itinerary. Append drive, Append phone segment, then Append drive again. Reopen the itinerary and read the source and clock of each leg. The order alone cannot fill a gap or prove a handoff.',
      'Open the saved walk. Choose Place replay in local scene and confirm its anchor. Watch the ghost during the walk. A car interval leaves a gap. Local traversal replay → Remove replay clears the scene and keeps the recording for another visit.',
      'Try the same drive on both sides of a walk. Select the phone leg. In Align clocks and Register coordinates, 1 and 3 identify the two occurrences. Move one earlier. The numbers follow the new order and each match stays with its own occurrence.',
      'Place a walking replay again. In Saved work → Courtyard movement recorder, choose Freeze current sphere, then Step branch. The ghost waits during the trial. Return to parked player to resume the original clock. An unexpected rewind stops the replay.'
    ],
    exercise: 'Follow the three legs in order. Which observations are stored? Which connection is unknown? Place the saved walk again after removing it. The itinerary keeps references to separate legs. A single continuous three-leg ghost is still unverified.',
    related: ['field-delivery', 'field-custody', 'field-passapp', 'field-footprint'], status: 'engine'
  },
  {
    id: 'field-custody', category: 'field', title: 'Dire Custody',
    script: [
      'Custody follows an identified payload. In a delivery, a pickup changes its holder from the sender to the carrier. Acknowledgement by the receiving party records the intact handoff. A carrier can reach the building while still holding the food.',
      'A digital asset can stay in custody indefinitely. The owner may hold it personally or entrust it to another holder. Title and custody can change at different times. For digital money, the receipt also identifies the amount and unit.',
      'A carrier chooses whether to record the trip. In the architect’s dispatch example, a carrier shares a private traversal with the dispatcher, who sends an approximate location to the receiver.'
    ],
    exercise: 'Trace a fruit bowl through kitchen, carrier and recipient. At the moment the carrier reaches the porch with the bowl still in hand, name the holder. After the intact handoff, name the holder again.',
    related: ['field-delivery', 'field-traversal', 'field-qr'], status: 'engine'
  },
  {
    id: 'field-qr', category: 'field', title: 'QR delivery anchors',
    script: [
      'The QR delivery app builds a map from points of interest. A basic camera can read a printed QR. In the same design, a photo of a recognizable feature can be matched to its place. The carrier can add a misleading entrance as a false lead so the next delivery can avoid it.',
      'An observer can record that an expected marker is missing or damaged. That observation can update the map. An intact-food acknowledgement answers a different question about the payload.'
    ],
    exercise: 'The side porch matches the drawing, but its printed marker is gone. Record the missing marker as an observation in the example. Which fact still needs the recipient to confirm? Receipt of the intact meal.',
    related: ['field-footprint', 'field-custody', 'field-download-patrol'], status: 'lesson'
  },
  {
    id: 'field-passapp', category: 'field', title: 'PassApp & the mapped world',
    script: [
      'The PassApp building on the Dev Spiral is the designed entrance to the mapped physical world. Its non-Euclidean interior leads to the PassApp server. A route drawn or observed in the world can acquire landmarks through repeated visits.',
      'In the PassApp design, observations update a geared avatar. A point of interest can be a recognizable entrance. Marking a misleading entrance as a false lead helps the next visitor find the correct one.'
    ],
    exercise: 'Two visits end at different sides of the same building. Put the incorrect entrance and the confirmed drop point on the practice map as separate observations. Which one should guide the next delivery?',
    related: ['field-footprint', 'field-traversal', 'field-qr', 'field-wait'], status: 'lesson'
  },
  {
    id: 'field-wait', category: 'field', title: 'Wait-time verification',
    script: [
      'Decentralized Wait Time Verification is a PassApp feature. The timer begins at a particular waiting event. A nearby independent observer can corroborate where the participant joined the queue and whether the participant stayed.',
      'Joining, yielding, taking a place and leaving are distinct events. An endpoint marker identifies the queue being observed.'
    ],
    exercise: 'Two timers both read five minutes. One started in the queue, the other on the next street. Name the observation needed before treating them as evidence of the same wait.',
    related: ['field-passapp', 'field-qr', 'field-download-patrol'], status: 'lesson'
  },
  {
    id: 'field-download-patrol', category: 'field', title: 'Download Patrol',
    script: [
      'Download Patrol routes a request for work or an observation to someone able to perform it. A request can cover one specific spot. Several spot requests can make up a route. The qualifications depend on the work.',
      'A field observer checking the porch can report that its marker vanished. An independent second observation can strengthen that finding. The carrier and the observer have different obligations.'
    ],
    exercise: 'Assign one job to the person carrying the meal and another to the person checking the marker. Which report updates the map? Which handoff updates the delivery?',
    related: ['field-delivery', 'field-qr', 'field-dispatch'], status: 'lesson'
  },
  {
    id: 'field-dispatch', category: 'field', title: 'Dispatch & route sharing',
    script: [
      'A carrier can take a dispatch or self-dispatch under the Dire Custody design. The carrier can choose to share an observed route privately with the dispatcher. The dispatcher can give the receiver an approximate location.',
      'A recipient waiting at the porch can receive an arrival estimate while the carrier retains custody. An intact handoff changes the holder. The field-observation service in the archived design is named Download Patrol.'
    ],
    exercise: 'Draw three columns for carrier, dispatcher and recipient. For each, write which location information the participant receives and whether that participant holds the meal.',
    related: ['field-download-patrol', 'field-qr', 'field-passapp'], status: 'lesson'
  },
  {
    id: 'field-madness', category: 'field', title: 'Real-world Maximal Madness',
    script: [
      'In the Max Level Madness presentation, the game opens into the real world through its QR system and delivery app. Earlier Max Level Madness designs also describe physical objects that supply inputs for a playable character.',
      'In that design, a scan can record silhouette, curvature, material or color zones. Each game defines how those observations affect play. The same engine can represent a mapped place or a scanned object while keeping their meanings distinct.'
    ],
    exercise: 'Compare a scan of a painted sphere with a scan of the porch marker. Which observations describe the shape of a possible avatar? Which identify the requested drop point?',
    related: ['field-qr', 'field-footprint', 'field-passapp'], status: 'lesson'
  }
];
