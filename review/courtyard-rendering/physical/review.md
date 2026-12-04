# Physical Measure Gate replay

The architect's RTX 5060 Laptop GPU ran the public site and a local copy of draft #119 on December 4, 2026. The visible title and Start screen both read `d5beff70b5fd` on public and `0db8643865e8` on the candidate in both browsers. Chrome Incognito used a 1920 × 1144 game surface. Firefox Private used 1920 × 1200. Each browser's viewport and device pixel ratio stayed fixed between builds.

## Movement and turn

From the Measure Gate checking hall, the player walked forward, jumped, dragged the camera 86 pixels right and 14 down while moving, then walked backward. The display camera turned 39.657 degrees on all four runs. Using the same timed controls produced different end positions. Each row below is one run. The 425 pairs of game frames in which the actor moved more than half an authored unit all showed camera movement.

| Browser and build | Display intervals | Median | p95 | p99 |
| --- | ---: | ---: | ---: | ---: |
| Chrome public | 141 | 54.6 ms | 72.8 ms | 80.8 ms |
| Chrome candidate | 156 | 48.5 ms | 61.1 ms | 68.1 ms |
| Firefox public | 91 | 78.8 ms | 103.0 ms | 127.3 ms |
| Firefox candidate | 92 | 72.8 ms | 97.0 ms | 109.1 ms |

On the straight segment from the same starting position to the same finish plane, Chrome's median/p95/p99 went from 54.6/66.7/72.8 to 48.5/66.7/68.0 ms. Firefox went from 84.8/109.1/109.1 to 78.8/97.0/97.0 ms. This short segment had only 18–32 intervals per run.

## Resident boundary

The second route started on the Hollow Soul connecting road. The player walked forward into the next terrain set. At the same position in all four runs the set expanded from five tiles to eight. The worst displayed interval overlapping that change was 1,103.8 ms public and 1,024.2 ms candidate in Chrome, and 1,236.3 ms public and 1,388.1 ms candidate in Firefox. This is a pause covering the transition. The game also clears and rebuilds the stage when the resident set changes. [Full-stage rebuild follow-up](https://github.com/phairo-enterprises/bus/issues/120)

Intel PresentMon 2.6.0 captured the dedicated browser GPU process through Windows ETW. Each route had one observed swapchain. The Gate statistics use nearest-rank percentiles of complete, positive displayed frame intervals. The crossing measurement covers the last draw with the old terrain through the first displayed submission after the new terrain draw. The largest clock-alignment half round-trip was 31.5 ms. Each browser's public and candidate origins had independent caches. The complete game-frame and camera records, importable saves and screenshots accompany the local review package.

Both browser sessions closed and restored the prior foreground window. [Chrome screen release](https://github.com/phairo-enterprises/bus/issues/93#issuecomment-7412680717) · [Firefox screen release](https://github.com/phairo-enterprises/bus/issues/93#issuecomment-7412729987)
