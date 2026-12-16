# Rat Race · Safe Side Jungle

## Play the practice route

Start MAX normally in local World play. Open **Cabinets** and choose **Practice Safe Side Jungle**, or use **Rat Race map** in Nested QWERTY. The cabinet can also be inspected at the upright in first person or from its driving seat. Use at the original exhibit still starts its usual sequence. If you have a pending or booked race, finish or resolve it first.

1. Use or zoom in to bring Jungle Cliffside forward from the transparent map.
2. Open **Map** to choose a starting place, practice balance and field size. The default field has five racers. Solo removes rivals. The full field has one player and 99 recorded runners. Recorded motion competes for the same pickups in real time.
   Choose **Levels** on the same page for the [connected walking map](RAT-RACE-ATLAS.md). Choose **Trials** for the [local missions](RAT-RACE-MISSIONS.md) and [course register](RAT-RACE-TRIALS.md).
3. Use or zoom again to control the map avatar. One more step puts you in first person. Movement starts the clock. Gold marks the normal gates. Blue marks the high cut.
4. Open **Map** for the finish order or a fresh start. On the map controls page, Backspace steps out one layer. From the transparent overview it returns you to the World.

The default keys are **E** for Use, **V** for Map, **=** and **−** for zoom, and **WASD** for movement. The active control layout takes priority. The practice balance, elapsed time and places last for this visit. Practice has no entry charge, prize, unlock or record credit.

## Course notes

Level 1 is Jungle Cliffside in *Super Jump Ball*. Safe Side Jungle is the starting area. The green ramp faces the audience, the line turns beneath the stage, and the last pairs stand over a gap. Your assigned block matters. Broad uncoined floors let you get back into position after missing a raised path. Missing the last plank can cost several minutes of climbing.

The registered coin thresholds are 25, 50 and 75. Balances are cumulative. A gate counts on a crossing with enough coins and all earlier gates. The cut after Gate 1 approaches the end early. You can turn back for Gate 2 and cross it from the reverse side. Return through Gate 3 and cross the separate finish forward. Repeating a gate pays nothing. Reaching the finish with a missing gate does not place you.

The original survey and the booked race are unchanged. This route adapts the lower bank, cliff housing, approaches and returns to the World using the existing terrain primitives. The July 2 continuous run, July 5 traverse and July 7 approach inform the visual language and route structure. The new joins, gate elevations, pickups and lower returns are gameplay placements. Other numbered courses and the mission campaign are outside this practice route.

## Reproduce the course checks

From the repository root with Node 24, run the following commands.

```sh
node --test tests/jungle-practice.test.mjs tests/jungle-practice-cabinet.test.mjs tests/jungle-practice-view.test.mjs
node tools/build-jungle-practice.mjs --check
node tools/rat-practice-field.mjs
node tools/build-map-stream.mjs --check
```

The motion check recomputes all 100 controllers with the original fixed-point movement solver. The optional `--native` flag on `tools/rat-practice-field.mjs` runs all rivals through the solver as well. Compare positions, gate results and places independently of wall-clock durations. Rebuild the motion table if the walkable geometry, controls or movement rules change. Regenerate the site manifest with the standard website release process.
