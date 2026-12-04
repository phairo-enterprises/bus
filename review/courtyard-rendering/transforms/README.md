# Moving actor and turning camera

Run this command with Node and checkouts of the public release and candidate.

```sh
node moving-camera.cjs ../release ../candidate
```

The probe invokes each checkout’s near-field compositor. Across 72 frames, it moves the actor and its parent, moves the display camera, and turns that camera through a landmark. For every scene pass it compares the actor’s projected position against an independently updated reference hierarchy and camera. It also compares which actors, glass, and landmarks each pass can draw across the two builds. This CPU check uses the game’s Three.js and a recording renderer.

The actor fell inside the displayed field in 62 frames and outside it in 10. The two versions made the same 432 render calls, with zero differences in the expected actor projection or pass membership. Whole-scene transform updates fell from 378 to 72. Each candidate frame restored the caller’s scene-update setting.

The [original isolated Measure Gate benchmark](initial-benchmark.json) recorded a 4.825 ms median CPU interval for the baseline compositor and 1.068 ms for the candidate over 135 warmed iterations per version. Its p90 values were 7.943 ms and 1.953 ms. The only source change in that comparison was matrix reuse. The separate field-classification timings in the raw file concern a different experiment, outside this PR. Whole-frame measurements from the physical browser belong to the main review.
