# Courtyard visibility evidence

The two captures exercise different parts of the renderer. The five-position quarry replay shows a broad black region changing as the eye and camera move together. The GPU comparison tests the thin slits visible in unobstructed surfaces. These are controlled local routes. The original screenshots did not contain camera coordinates.

| Open in GitHub | What to look for |
| --- | --- |
| [Quarry approach and retreat (GIF)](quarry-replay.gif) | Compare the black wedge with the cyan area at each position. Every frame prints both the eye and display-camera poses. |
| [Quarry frames (PNG)](quarry-frames.png) | Three distinct positions at full still-image quality, with a separate control that removes the floor shadow from the sky pass. |
| [GPU visibility comparison (PNG)](cubemap-gpu.png) | The public shader hides parts of an open floor and a ramp. The candidate retains those samples and the gap between two opaque walls. |

The public game displayed build `d5beff70b5fd` from source `ba3541e7daa65298915275823afb89a8c8066d63`, tree `f2732831d23146c9941142606178aea9c9cf5d31`. The candidate displayed build `0db8643865e8` from source `5583774e7d7db2311fe9138b93a5b3de6e527d39`, tree `c5fcb528ae583a3a9a04d64568162917e76068d0`. The evidence records results from both sources.

## Quarry replay

The offscreen Canvas renderer draws the authored `quarry-descent` at three positions going uphill and two returning, for 13.4 horizontal metres each way. The images use follow camera, zoom 1. The normal draw keeps the game colors. The diagnostic draw marks the exterior cyan and the final rear mask pink. A third draw bypasses the floor shadow only for the sky.

At the turnaround, 247,429 of 247,431 identified black exterior pixels became the navy sky color on the public build. On the candidate, 247,527 of 247,529 did. The final rear mask accounted for another 33,441 pure-black pixels in each build. The broad wedge persists in this renderer on this route. The fixture records a mechanism that can produce the reported appearance.

The pose log records each eye and camera's world-space XYZ, quaternion (XYZW), forward vector and up vector directly inside the draw that produced the image. Each renderer unit is 1/29 metre. The same pose is asserted across normal, diagnostic and sky-control frames. Returning to an earlier pose gave identical PNG bytes in all three modes on both builds. The animation slows the five positions for inspection.

[Public pose and pixel log](quarry-public.json) · [Candidate pose and pixel log](quarry-candidate.json)

## Cubemap lookup

The offscreen harness compiles the actual `avatar-depth.js` lookup from each source. It rasterizes flat and sloped quads into six 512 × 512 GPU depth faces with the vendored Three.js distance packing and the linear fragment depth used by the game. Hardware depth testing resolves intersections with opaque walls. The samples run on the NVIDIA GeForce RTX 5060 Laptop GPU through ANGLE D3D11. The harness opens no browser window.

The six face interiors and twelve signed pairs at cube edges are separate cases. Each direction uses three distances and three slopes. Every edge window straddles two major axes, with 2,112 rays on either side and one exact tie. Each window has 4,225 positions. They are deliberately placed near texture boundaries.

| Measurement | Public | Candidate |
| --- | ---: | ---: |
| Incorrectly hidden open samples, face interiors | 1,007 / 228,150 | 0 / 228,150 |
| Incorrectly hidden open samples, true cube edges | 1,410 / 456,300 | 0 / 456,300 |
| Correctly hidden behind the wall | 76,050 / 76,050 | 76,050 / 76,050 |
| Correctly visible through the opening | 75,768 / 76,050 | 76,050 / 76,050 |
| Correctly visible in front of the wall | 75,729 / 76,050 | 76,050 / 76,050 |
| Correctly visible beside the wall | 75,925 / 76,050 | 76,050 / 76,050 |

The illustration enlarges the middle 13 rows from three GPU readbacks. The examples for the open floor and ramp were selected for the largest visible defect on the positive-Z face and across the twelve edges, respectively. The full JSON breaks the independent totals down by direction and lists the exact pictured cases. [GPU results](gpu-results.json)

## Reproduce

Use separate checkouts of the listed game sources. The GPU test needs 64-bit Windows Python and a matching pair of ANGLE libraries (`libEGL.dll`, `libGLESv2.dll`). It defaults to the installed Firefox directory. Supply `--angle PATH` for a different ANGLE installation. The replay and figure scripts require Node.js and `@napi-rs/canvas@1.2.1`. Set `CANVAS_MODULE` to an existing module directory if it is outside Node's search path.

Run these commands from the evidence directory. The scratch directories hold per-mode frames and native GPU readbacks. The presentation files go in `figures`.

```powershell
python test-cubemap.py C:\path\to\public C:\path\to\candidate scratch\results
node replay-quarry.cjs C:\path\to\public scratch\quarry-public
node replay-quarry.cjs C:\path\to\candidate scratch\quarry-candidate
node make-figures.cjs scratch figures
```

[GPU test](test-cubemap.py) · [Quarry capture](replay-quarry.cjs) · [Image and animation generation](make-figures.cjs)
