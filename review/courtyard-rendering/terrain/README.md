# Courtyard terrain and distance-field checks

The public baseline was `ba3541e7daa65298915275823afb89a8c8066d63`, title build `d5beff70b5fd`. The candidate was title build `0db8643865e8`. The probes use the game’s existing Node modules, bundled Three.js, and authored tile files. They run without a network connection and print one JSON report per invocation.

## Reproduce

Run with a recent Node release from this directory. Replace the example paths with local checkouts of the two builds. The recorded run used Node 26.13.1.

```sh
node terrain-handoff.mjs ../candidate tesseract ../baseline
node terrain-handoff.mjs ../candidate vanilla ../baseline
node field-resolution.mjs ../baseline ../candidate
```

`terrain-handoff.mjs` also runs with a candidate alone. The baseline enables the comparison of shared edges. `field-resolution.mjs` expects the 12-subdivision baseline and 11-subdivision candidate.

## Ramp handoffs

The probe drove the live stream implementation across a one-unit residency boundary and back for each of the 146 independently represented ramps, covering 47 tile owners. It verified each tile’s release checksum, exercised the pending-load state, and measured the indexed Three.js surfaces of the proxy and resident slab. In both looks, the outgoing proxy remained while incoming data was pending. All 584 top-corner comparisons and 438 interior samples per look agreed within 0.000021 authored units. There are 29 authored units per metre.

Of 251 shared, positive-length edges that meet in the authored terrain, all 251 had a smaller distant gap in the candidate. The 13 ramp-to-ramp edges aligned exactly. Of 238 adjoining flat shelves, 233 retained a small offset from their existing height rounding. The largest shared-edge gap fell from 1,760 to 16 authored units, approximately 60.69 to 0.55 metres. These counts cover individually represented plates with at least one ramp at a shared edge. Aggregated course silhouettes and point contacts are outside that measurement.

Both looks retained opacity, depth-writing behavior and front-face orientation across each handoff. A visible transition in surface appearance is still possible. The 102 opaque ramps switch from an unlit far material to a lit resident material. The 44 transparent ramps keep their material type. On 113 ramps, residency adds authored marking meshes. The probes measure geometry and material properties. Frame pacing and the user’s screenshot require separate rendered evidence.

## Distance fields

The 4, 22 and 40 metre fixtures entered the center, middle ring and outer field. Moving the observer 18 metres reclassified the same three fixtures identically in both builds. At a 1920 × 1080 viewport and unit device pixel ratio, the default center was 384 × 216. The middle ring retained the full display buffer with the same sampling gain. The outer face retained its 1024-texel default ceiling. All nine combinations of occupancy and nonzero face resolution produced matching size allocations.

Each occupied panorama face used 242 triangles in the candidate and 288 in the baseline, a 15.97% reduction. With all six faces present, the sphere used 1,452 triangles instead of 1,728. All 64 combinations of occupied faces passed. Each edge segment on one cube face had an exact counterpart on its neighbor. The reduction applies to the panorama carrier mesh. Texture resolution, distant live-geometry fallback, and measured game FPS are separate properties.

The report in `rebuild-follow-up.txt` records a 276 m route and the related full-stage rebuild path.
