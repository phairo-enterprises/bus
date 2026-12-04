# Courtyard rendering review

The candidate is [draft PR #119](https://github.com/phairo-enterprises/bus/pull/119), head `5583774e7d7db2311fe9138b93a5b3de6e527d39`, title build `0db8643865e8`. Its baseline is release commit `ba3541e7daa65298915275823afb89a8c8066d63`, title build `d5beff70b5fd`.

**Hold #119 for the resident simulation correction.** At seed 318 and tick 1,500, the exact ramp midpoint in #119 also changed the dining histories of 146 of 1,000 residents. The Director's [stacked draft #121](https://github.com/phairo-enterprises/bus/pull/121) restores the released flight-clearance input while drawing each ramp from its authored slope. Both new tests and the generator check passed in an independent run on #121. All 1,074 rendered preview meshes matched #119 in both looks. The physical recordings below are for #119 and the public release.

## Open a replay

- [Animated quarry approach and retreat](visual/quarry-replay.gif). Each step shows the game image, the floor-shadow control, and the poses of the avatar eye and display camera.
- [Eight matched laps at Measure Gate](physical/fixed-route.md) and [physical turning and tile-crossing results](physical/review.md). The architect's PC ran both builds in Chrome Incognito and Firefox Private. The complete physical traces, synchronized game captures and importable saves are included in the local review package.

## What the checks establish

| Check | Result |
| --- | --- |
| [Moving actor and camera](transforms/README.md) | The two builds agreed on pass membership and projected position over 432 render calls. Isolated compositor CPU median fell from 4.825 to 1.068 ms with transform reuse. |
| [Cached panorama and streamed ramps](terrain/README.md) | Each occupied panorama face uses 242 triangles, down from 288, with the same face resolution. All 146 tested previews matched the resident ramp geometry in both looks. Lighting and markings can still change at the handoff. |
| [Grazing ramp, wall and open gap](visual/README.md) | The candidate eliminated 2,417 false occlusions across the six face interiors and twelve cube edges. All 76,050 wall samples stayed blocked and all 76,050 gap samples were visible. |
| [Broad wedge at the quarry](visual/quarry-frames.png) | On the candidate, bypassing the sky's floor-shadow mask restored sky color to 247,527 of 247,529 black exterior pixels at the turnaround. Attribution to the architect's screenshots remains open. |
| [Resident terrain change](https://github.com/phairo-enterprises/bus/issues/120) | Where five resident tiles became eight, the worst displayed interval was 1,104 ms public and 1,024 ms candidate in Chrome, and 1,236 ms public and 1,388 ms candidate in Firefox. Each pair crossed the same coordinate. |

The map-stream assets were regenerated and passed the generator's consistency check. The Windows test suite reported 497 passes, one skip and zero failures. [Windows CI](https://github.com/phairo-enterprises/bus/actions/runs/47341113056)
