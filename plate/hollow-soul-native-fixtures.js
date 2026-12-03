// Fixed landmarks at authored campaign avatar coordinates (x = u, y = v).
// Coordinates come from the native Mill-Gate and public campaign staging sources.
// Styles are MAX scenery treatments. Live NPCs, machinery state and interactions are owned by the campaign.
export const hollowSoulFixtures = {
  "campaign:crane": [
    {"id":"crane-parking","label":"Crane Shelf bike staging","x":220,"y":240,"style":"rack"}
  ],
  "campaign:dry-exit": [
    {"id":"spill-receiver","label":"Full-size receiver","x":330,"y":220,"style":"cistern"},
    {"id":"transfer-drain","label":"Interior carrying strip","x":330,"y":234,"style":"channel"},
    {"id":"transfer-service-drawer","label":"Screen wash and service drawer","x":332,"y":220,"style":"bench"}
  ],
  "campaign:public-gallery": [
    {"id":"quiet-public-feed","label":"Powered branch control","x":270,"y":260,"style":"pipe"}
  ],
  "campaign:records": [
    {"id":"READ_ARCHIVE_CANCELLATION","label":"Assignment cabinet","x":128,"y":200,"style":"archive"}
  ],
  "campaign:regulator": [
    {"id":"spill-regulator","label":"Existing circuit and equipment rack","x":326,"y":240,"style":"rack"},
    {"id":"spill-preserve-control","label":"Regulator release control","x":334,"y":240,"style":"gauge"}
  ],
  "campaign:reservoir": [
    {"id":"reservoir-junction","label":"Gravity inlet junction","x":216,"y":280,"style":"pipe"},
    {"id":"reservoir-control","label":"Sample control and cistern outlet","x":224,"y":280,"style":"cistern"},
    {"id":"sample-rack","label":"Sample cartridge rack","x":226,"y":274,"style":"rack"}
  ],
  "campaign:shelter-gallery": [
    {"id":"quiet-brace-rack","label":"Shelter brace rack","x":276,"y":217,"style":"rack"},
    {"id":"quiet-brace-pin","label":"Relief pin","x":273,"y":217,"style":"gauge"},
    {"id":"quiet-shelter-return","label":"Shelter return control","x":270,"y":220,"style":"pipe"}
  ],
  "campaign:test-gallery": [
    {"id":"quiet-sled","label":"Test-floor stop and sled control","x":290,"y":240,"style":"bench"}
  ],
  "campaign:valve": [
    {"id":"SECURE_ARCHIVE_RETURN","label":"Archive return","x":108,"y":200,"style":"channel"}
  ],
  "campaign:witness": [
    {"id":"RELEASE_ARCHIVE_DISCHARGE","label":"Downstream discharge","x":88,"y":200,"style":"pipe"}
  ],
  "imperial:D1": [
    {"id":"frame-F17-receipt","label":"Records counter","x":264,"y":190,"style":"counter"}
  ],
  "imperial:H0": [
    {"id":"request","label":"Public counter","x":230,"y":186,"style":"counter"}
  ],
  "imperial:P0": [
    {"id":"parking","label":"Bike parking","x":200,"y":190,"style":"rack"}
  ],
  "imperial:R1": [
    {"id":"fitting-K17-label","label":"Test report","x":232,"y":222,"style":"archive"}
  ],
  "node:J0": [
    {"id":"FL06-waterline","label":"Shelter rail","x":200,"y":30,"style":"rail"},
    {"id":"READ_PUMP_PLATE","label":"Pump maintenance plate","x":202,"y":32,"style":"archive"}
  ],
  "node:J1": [
    {"id":"FL10-parking","label":"Bike parking","x":200,"y":126,"style":"rack"}
  ],
  "old-service:A0": [
    {"id":"archive-notice","label":"Relief notice N1","x":128,"y":180,"style":"archive"}
  ],
  "old-service:J0": [
    {"id":"cairn","label":"Shelter and bike parking","x":160,"y":180,"style":"shelter"}
  ],
  "service:C0": [
    {"id":"service-guide","label":"Return-side guide","x":258,"y":154,"style":"rail"}
  ],
  "starter:A0": [
    {"id":"FL01-courtyard","label":"Workshop counter","x":200,"y":-98,"style":"counter"}
  ],
  "starter:A1": [
    {"id":"READ_SLUICE_NOTICE","label":"Dry-stair notice","x":200,"y":-66,"style":"archive"}
  ],
  "starter:A2": [
    {"id":"FL05A-bike","label":"Bike cradle","x":200,"y":-34,"style":"rack"}
  ],
  "starter:A3": [
    {"id":"FL02-dry","label":"Dry landing","x":172,"y":-66,"style":"stair"},
    {"id":"FL02-counterweight","label":"Counterweight","x":168,"y":-60,"style":"pulley"},
    {"id":"FL02-outlet","label":"Outlet ledge","x":164,"y":-70,"style":"channel"}
  ],
  "starter:B0": [
    {"id":"FL03-recovery","label":"Parts bench","x":328,"y":30,"style":"bench"}
  ],
  "starter:B1": [
    {"id":"FL03-weighing","label":"Weighing floor","x":296,"y":30,"style":"gauge"}
  ],
  "starter:B2": [
    {"id":"FL05B-bike","label":"Bike stand","x":264,"y":30,"style":"rack"}
  ],
  "starter:B3": [
    {"id":"FL04-strainer","label":"Strainer","x":296,"y":54,"style":"grate"},
    {"id":"FL04-channel","label":"Channel","x":292,"y":62,"style":"channel"},
    {"id":"FL04-dais","label":"Test dais","x":300,"y":68,"style":"dais"}
  ],
  "starter:K0": [
    {"id":"READ_KILNREACH_BOARD","label":"Work notice","x":234,"y":128,"style":"archive"},
    {"id":"kiln-latch","label":"Packing-yard cupboard","x":229,"y":130,"style":"archive"},
    {"id":"kiln-ticket","label":"Brin’s loading cart","x":236,"y":123,"style":"crates"}
  ],
  "works:O0": [
    {"id":"return-control","label":"Cycle and road controls","x":242,"y":166,"style":"gauge"},
    {"id":"tray","label":"Receiving tray","x":244,"y":160,"style":"bench","besideWalk":true},
    {"id":"t1Rack","label":"T1 rack","x":240,"y":160,"style":"rack","besideWalk":true},
    {"id":"t2Rack","label":"T2 rack","x":248,"y":160,"style":"rack","besideWalk":true}
  ],
  "works:P0": [
    {"id":"davi","label":"Operator desk","x":234,"y":166,"style":"counter"}
  ]
};
