# Rat Race arrival cabinets

Enter World’s Fastest by name. Three projected cabinets face the arrival on the existing tee. They use native cabinet geometry, display and controls. No new object belongs to the saved World or the race collision layer.

| Door | What to inspect |
| --- | --- |
| Atlas | The connected map in MAX units. Solid numbers mark sourced relationships. Dotted options mark tentative addresses. The right panel gives the current reason. The park boundary remains a proposal. |
| Old Hall | A proposed set of 100 miniature courses on the original records floor. |
| Main | The integrated map with its current title identifier and recent changes. The original shelves on Level 11 are at the same position and heading as the proposal. |

Walk up to a door and use it. The glass opens first. Use or zoom to focus, control a map avatar and enter first person. Map and Backspace leave one layer at a time. On the glass, Back returns to the same resident. Map also reaches all levels, including addresses hidden under another footprint. The player, tickets, prizes, private objects and saved drives stay outside the inspection.

## Verification

`plate/rat-course/atlas/progress.json` contains the reviewed footprint export. Join by level, since slot 87 and Level 87 have different identities. Each extent is minimum X, top, minimum Z, maximum X, bottom, maximum Z with positive Y down. The map, data and inspection modules use the existing release manifest and the same refresh boundary. A reviewed revision is required to change them. Opening or revisiting a door makes no independent update request.

Run `node --test tests/game-entry.test.mjs tests/rat-progress-geometry.test.mjs tests/publication-refresh.test.mjs` with Node 24. The geometry tests check the bounds and contacts of every address, the shared street, the distinct miniature set and disposal. Inspect the normal site separately on the approved computer. Compare both build identifiers and check one landmark through a turn and a return at each door.
