// Director’s Kilnreach_Forecourt_Source.json, received December 1, 2026.
export const kilnreachForecourtSource = {
  "title": "Kilnreach forecourt geometry and landmark correspondence",
  "historical": {
    "room": "Kilnreach city forecourt",
    "floor": {
      "id": "floor-starter:K0",
      "objectId": "starter:K0",
      "profile": "A",
      "avatarY": 0,
      "transform": {
        "a": 1,
        "bb": 0,
        "c": 0,
        "d": 1,
        "z": {
          "u": -232,
          "v": -126
        },
        "det": 1,
        "offset": [
          -200,
          -30
        ]
      },
      "localPolygon": [
        {
          "u": -10,
          "v": -10
        },
        {
          "u": 10,
          "v": -10
        },
        {
          "u": 10,
          "v": 10
        },
        {
          "u": -10,
          "v": 10
        }
      ],
      "vertices": [
        [
          22,
          0,
          86
        ],
        [
          42,
          0,
          86
        ],
        [
          42,
          0,
          106
        ],
        [
          22,
          0,
          106
        ],
        [
          22,
          -0.25,
          86
        ],
        [
          42,
          -0.25,
          86
        ],
        [
          42,
          -0.25,
          106
        ],
        [
          22,
          -0.25,
          106
        ]
      ],
      "triangles": [
        0,
        2,
        1,
        0,
        3,
        2,
        4,
        5,
        6,
        4,
        6,
        7,
        0,
        1,
        5,
        0,
        5,
        4,
        1,
        2,
        6,
        1,
        6,
        5,
        2,
        3,
        7,
        2,
        7,
        6,
        3,
        0,
        4,
        3,
        4,
        7
      ],
      "min": [
        22,
        -0.25,
        86
      ],
      "max": [
        42,
        0,
        106
      ]
    },
    "equivalentFloorProfiles": [
      "A",
      "B"
    ],
    "actions": [
      {
        "id": "ASK_BRIN",
        "room": "starter:K0",
        "scene": "FL10",
        "kind": "dialogue",
        "sourceAnchor": {
          "u": 232,
          "v": 126
        },
        "range": 1,
        "label": "Ask Brin about the return line"
      },
      {
        "id": "READ_KILNREACH_BOARD",
        "room": "starter:K0",
        "scene": "FL10",
        "kind": "plate",
        "sourceAnchor": {
          "u": 234,
          "v": 128
        },
        "range": 1,
        "label": "Read the local work notice"
      }
    ]
  },
  "publicObservation": {
    "date": "2026-12-01",
    "surface": "Public Hollow Soul guest viewed in Chrome",
    "landmarks": [
      {
        "name": "avatar",
        "coordinates": [
          222.5,
          126
        ]
      },
      {
        "name": "Brin",
        "coordinates": [
          232,
          126
        ],
        "coincidentHistoricalAction": "ASK_BRIN"
      },
      {
        "name": "work notice",
        "coordinates": [
          234,
          128
        ],
        "coincidentHistoricalAction": "READ_KILNREACH_BOARD"
      },
      {
        "name": "Approach",
        "coordinates": [
          227,
          126
        ]
      }
    ]
  },
  "coordinates": {
    "floorVertices": "Ordered display-space triples; the top surface has Y = 0. Each consecutive triple in triangles is a zero-based vertex-index triplet.",
    "historicalAnchors": "u and v are source-plane coordinates. range uses that source’s local units. Use the original per-room transform and offset when interpreting the mesh.",
    "publicLandmarks": "Ordered coordinate pairs as shown in Chrome. The two recorded matches identify numeric placement only.",
    "sharedEnginePlateConversion": null
  },
  "authority": {
    "currentSessionWireSchema": null,
    "currentInputWireSchema": null,
    "currentJournalSchema": null,
    "use": "Historical action IDs describe authored interactions. The Windows authority must supply the accepted action and journal data for the shared-engine player."
  },
  "provenance": {
    "historical.floor": {
      "file": "art/original-starter-floor-meshes.json",
      "selector": "floorSets.A objectId=starter:K0; B matches apart from profile",
      "fileSHA256": "9c140b545d4602a2def6dd8b7a6d65983e57ba3b20ec8cc100b7e56e77d837bc",
      "original": {
        "relativePath": "app/public/holosoul-static-data.mjs",
        "sha256": "4446a04160bb9673e114b71c17bb62de3cc8033ade54ae6dae0d318715de6387"
      }
    },
    "historical.room": {
      "file": "art/geometry-and-markers.json",
      "selector": "starterRooms.records id=starter:K0",
      "original": {
        "relativePath": "app/holosoul/trusted-tinwater-repair/authority/source/experiments/object-local-motion/starter-route-data.mjs",
        "sha256": "08c6471b4202e6d9bcad972fcddc27d56fd09589b82bc4aa9beb9f116c2fda6c"
      }
    },
    "historical.actions.exceptLabel": {
      "file": "art/geometry-and-markers.json",
      "selector": "regionalActionAnchors.records room=starter:K0",
      "fileSHA256": "c63b9409f15409bc7622286230e9839aba386c8b71355375b976fd865dc314ff",
      "original": {
        "relativePath": "app/holosoul/trusted-tinwater-repair/authority/source/experiments/object-local-motion/regional-story-content.mjs",
        "sha256": "d32cc202a3b4d9856c5340f9e2b23921be24b4d5f1e4154965da18c3fee9d432"
      }
    },
    "historical.actions.label": {
      "archive": "Hollow-Soul-Crosswell-Opening.zip",
      "member": "Hollow-Soul-Crosswell/experiments/object-local-motion/regional-story-content.mjs",
      "memberSHA256": "2b0c1b69e4bd5bef427ccca5b7c8c447f883e53cfef0c7349b23f5d1d5cc6e0a",
      "selector": "REGIONAL_STORY_INTERACTIONS, scene records ASK_BRIN and READ_KILNREACH_BOARD"
    },
    "coordinates": {
      "file": "art/01-built-assets.md",
      "sourceNotes": [
        "Ordered triangles index the corresponding vertex list, zero based. floor IDs are display objects; geometry indicates neither access nor story progress.",
        "Each local polygon belongs to its source room. Projection and authored offsets can differ from raw owner positions. Preserve transforms on import."
      ]
    },
    "publicObservation": "Direct public Chrome observation reported by the Director. No input payload or accepted journal was captured with these coordinates."
  }
};
