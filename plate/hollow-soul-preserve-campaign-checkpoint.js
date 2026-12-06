// Projected from the accepted Quiet Station start.json journal at r3812. The next
// two original requests inspect the circuit and equipment. Replaying through
// r3814 reproduced the historical party digest under the launcher's binding.
export const checkpoint={
  revision:3812,
  sourceSha256:'9bdad06367ed826207db2247c0788a4755db85c370ea2f471e3655656e36dd99',
  sourceFinalState:'sha256:024902158ea39deb893795a287701903e96e9d20654ab67e65a0e7a048633d89',
  actors:{
    avatar:{id:'recovery-avatar',objectId:'campaign:regulator',u:326,v:240,heading:1.5707963705062866},
    bike:{id:'recovery-own-bike',objectId:'old-service:J0',u:60,v:100,heading:0,units:3440,capacity:6400}
  },
  tokens:["ARCHIVE_RETURN_SECURED","RESERVOIR_APPROACH_OPEN","RESERVOIR_READY","TEST_FLOOR_ISOLATED","PUBLIC_FEED_ISOLATED","SHELTER_FEED_ISOLATED"],
  mechanisms:{"archive-return":"clear","reservoir-test":"bounded-test-complete","public-feed":"isolated","test-floor-feed":"isolated","shelter-feed":"isolated","preserve-circuit":"unverified"},
  release:{"type":"RELEASE_SERVICE_ROAD","payload":{"siteId":"return-works-service-road-control"},"actionID":"kiln-2000","sequence":2000,"actorID":"recovery-avatar","objectId":"works:O0","positionBits":{"u":1131544576,"v":1126563840},"cycleEndActionIDs":["kiln-1836","kiln-1947"],"inspectionActionIDs":["kiln-1837","kiln-1948"],"holdActionID":"kiln-1552"},
  ownership:[
    {"milestoneID":"UNSELECTED-first-release","actorID":"recovery-avatar","eventID":"story-release-occurrence:mill-512","sequence":512,"soulRole":"hollow"},
    {"milestoneID":"CREDIT_02","actorID":"recovery-avatar","eventID":"final-release-occurrence:kiln-2000","sequence":2000,"soulRole":"hollow"},
    {"milestoneID":"UNSELECTED-archive-discharge","actorID":"recovery-avatar","eventID":"campaign-occurrence:kiln-2517","sequence":2517,"soulRole":"hollow"}
  ],
  records:[
    {"interactionId":"READ_ARCHIVE_CANCELLATION","actorID":"recovery-avatar","actionID":"kiln-2430","sequence":2430,"objectId":"campaign:records","positionBits":{"u":1124073472,"v":1128792064}},
    {"interactionId":"SECURE_ARCHIVE_RETURN","actorID":"recovery-avatar","actionID":"kiln-2475","sequence":2475,"objectId":"campaign:valve","positionBits":{"u":1121452032,"v":1128792064}},
    {"interactionId":"RELEASE_ARCHIVE_DISCHARGE","actorID":"recovery-avatar","actionID":"kiln-2517","sequence":2517,"objectId":"campaign:witness","positionBits":{"u":1118830592,"v":1128792064}},
    {"interactionId":"SPEAK_NELL","actorID":"recovery-avatar","actionID":"kiln-2844","sequence":2844,"objectId":"campaign:highfold","positionBits":{"u":1126170624,"v":1131413504}},
    {"interactionId":"INSPECT_PUBLIC_INLET","actorID":"recovery-avatar","actionID":"kiln-3066","sequence":3066,"objectId":"campaign:reservoir","positionBits":{"u":1129840640,"v":1133248512}},
    {"interactionId":"TEST_SAFE_SAMPLE","actorID":"recovery-avatar","actionID":"kiln-3146","sequence":3146,"objectId":"campaign:reservoir","positionBits":{"u":1130364928,"v":1133248512}},
    {"interactionId":"ISOLATE_TEST_FLOOR","actorID":"recovery-avatar","actionID":"kiln-3388","sequence":3388,"objectId":"campaign:test-gallery","positionBits":{"u":1133576192,"v":1131413504}},
    {"interactionId":"ISOLATE_PUBLIC_FEED","actorID":"recovery-avatar","actionID":"kiln-3514","sequence":3514,"objectId":"campaign:public-gallery","positionBits":{"u":1132920832,"v":1132593152}},
    {"interactionId":"SECURE_SHELTER_RETURN","actorID":"recovery-avatar","actionID":"kiln-3653","sequence":3653,"objectId":"campaign:shelter-gallery","positionBits":{"u":1132920832,"v":1130102784}}
  ]
};
