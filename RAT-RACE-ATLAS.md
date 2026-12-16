# Walk the Rat Race map

## At the cabinet

For a scored practice run, choose **Map → Trials** before taking the controls. The [mission desk](RAT-RACE-MISSIONS.md) and [trial register](RAT-RACE-TRIALS.md) explain the local rules and the differences from this walk.

In local World play open **Cabinets → Practice Safe Side Jungle** or choose **Rat Race map** in Nested QWERTY. Press **V** for Map, then **Levels**, the number range and a level. To try a long trip, select **1**, open Map again and choose **Circuit**. To try the through road, select **87**. Its Map page lets you reverse direction before departure.

1. The glass shows the ground around the route. The pink marker locates you. Tap a neighboring number to inspect it.
2. Press **E** or zoom in to focus on the solid route. Gold shows the itinerary, blue the through road and white bars the boundaries. Green marks optional paths.
3. Focus again to drive the avatar on the cabinet. Use the movement controls, including jump and dash. One more step enters first person. The small map rotates with the view.
4. Press **V** and **Backspace** to step out one layer. During a walk, choosing another level draws directions from the current landing. To start at a different entrance, use **End walk** first. **Practice** returns to Jungle settings.

The [route register](RAT-RACE-WALKS.md) lists all 100 entrances, terminals, bearings and four neighboring rings. **Notes** on each map separates source descriptions from open design decisions. A working map does not certify every event, time limit, ball ability or mission.

## Player contract

Use the normal World cabinet or the Rat Race map on Nested QWERTY. Local practice still opens on Safe Side Jungle. Its 100 seats select starting places. A separate **Levels** page selects the 100 routes in the walking map. The numbers follow the Super Jump Ball manuscript, from Jungle Cliffside to Chaos Spiral. Level 1 keeps its later area name, Safe Side Jungle. A number describes an itinerary in one connected space.

The glass shows the selected district, other reachable districts, the through road, a mark for the player and visible boundaries. Scroll toward the glass to bring the selected ground into focus. Focus again to drive its map avatar. One more step looks out from that same body. Map and Backspace step out one layer. Returning to the glass keeps a live avatar where the player left it. Starting another walk is an explicit action. The ordinary World actor, booked events, wallet and saved Demo stay outside the cabinet.

Practice uses the existing Jungle rules. A walk can visit any of the 100 itineraries, follow side routes and cross district boundaries without a level load. It earns no ticket, title, mission completion or other race's coins. The selected itinerary, physical support and competition the player entered must stay separate. End of Worlds, 87, shares contacts with the other 99. It has no freestanding room.

## Reading the ground before building

The recorded Super S9 survey supplies the opening structures. The repaired audience, gate bearings and race rules are described in [the Jungle notes](RAT-RACE-JUNGLE.md). The 100 names and objectives come from Super Jump Ball. The geometry outside the survey is a playable interpretation. Numbers alone never establish adjacency, an entrance, a fall destination or a winning rule. Designed junctions and uncertain features must remain identifiable in the route register. A walk through a missing mission cannot award its reward.

The following elapsed times distinguish observation from interpretation. The camera can fly, reverse or cut. A gold opening alone cannot establish a numbered gate receipt.

| Recording and interval | Observed route in order | Use in the map |
|---|---|---|
| July 2, 2022 at 17:53:53, 22:56–23:35 | Dark T, paired green fins, low open deck, uprights by a rock, oblique planks below a crossing | Staggered departure, hook, then a choice between speed and climbing for coins |
| 23:35–24:20 | Slanted chicane, thin beam, gold opening at 23:58.7, wrap, return-facing opening by rock at 24:15.7 | Keep a reverse approach possible. The identity of the second view remains uncertain |
| 24:22–24:52 | Miss between stone uprights at 24:28–30, broad green landing by 24:31.7, low kickers and woven return | A lower way back on foot |
| 24:54–28:06 | Climb over a crossing, stone turn, elevated slit, return toward departure landmark | A high route over earlier ground. This is the strongest continuous Level 1 reference |
| July 5 at 16:07:55, 04:35–22:44.3 and 22:46.5–27:20 | Larger traverse across contrasting districts | Inspect both sides of the interruption separately. The footage does not label every region |
| July 5, 27:54.3, 28:40–45 and 40:03 | Lateral approach, paired squares, later aligned approach | Compare alternative approaches separately |
| July 7 at 17:58:34, 07:46–09:45.4 | Opening reference | Check stage registration separately from the longer July 2 traversal |

## Navigation review

Walk from the Jungle upper return to Mystic Cave, then the lower apron, Crunchtop Clamor and the next bend at 37. Trace the reverse. A second entrance to the apron lies below the audience plank. Record the 25 to 99 closure once. Check the tree and the skyway on the west shelf from both directions. Keep the void distinct from a fall with a reachable floor.

For every area record the entrance, exit, main line, optional routes, shared contacts and four rings of first visits. Count a loop's closing link without revisiting the same region. Compare plan, height and bearing with neighbors. A short survey line is never sufficient evidence of a successful run. Test native movement and the actual support at each handoff.

## Reproducing the checks

Run the checks from the repository root. Use the first two commands for a focused change. The last command exercises every stored input sequence and takes longer.

```sh
node --test tests/rat-atlas.test.mjs tests/jungle-practice-cabinet.test.mjs tests/jungle-practice-view.test.mjs
node tools/rat-atlas-walk.mjs rat-020/around rat-025/chambers
node tools/rat-atlas-circuit.mjs circuit out back
node tools/rat-atlas-rings.mjs
node tools/rat-atlas-walk.mjs --all
```

| Walk witnessed through the mounted controls | Landings | Ticks at 120 Hz | What the final step verifies |
| --- | ---: | ---: | --- |
| Jungle circuit | 232 | 165,458 | Stage → Jungle finish → 25 → 99 → 3 → 37 → reverse street → stage |
| 87 forward | 282 | 317,053 | All 99 local exchanges, ending at the shared fourth hill |
| 87 in reverse | 282 | 317,924 | The opposite side of every approach and the same ending contact |

Each row uses one body. At the elbow above 47 the retaining wall and road have the same top. The check requires both polygons under the avatar at that exact height. The native resolver reports the wall first. In 25 the floor remains the Jungle basin and its district label changes within the cave footprints.

The input library covers 525 local sequences, 198 approaches and two directions through 87. The 5,258 legs use 4,312,612 ticks. A sequence begins on its own named support. These figures count the legs of separate tests. The long trips above establish continuity independently. Four historical Jungle trails and one older undercroft route remain reference paths and are excluded from the local total.

The map audit counts 9,915 added terrain plates in the expanded view and 3,724 route contacts. The 458 local practice faces have the same coordinates, slope, thickness and paint. Three crossing spans take their through-road names. The stage, 100 assigned seats, original survey and gravity chambers stay registered. The expanded renderer shares the eight vertices of each plate over its twelve triangles. The coordinate and label checks cover both glass and solid plans. Physical screen readability and device performance require the usual controller pass.

## Release checks

Exercise the mounted controls through both cabinets and the regular keyboard. Review the map in both renderers at narrow and wide aspect ratios. Check a changed shore or floor from the glass, avatar and first person. Rerun affected Jungle inputs if any surface changes beneath them. Check the normal website manifest, title, restoration and Demo continuity against the release base. Physical validation uses the existing screen handoff and records the title and mounted build before play.
