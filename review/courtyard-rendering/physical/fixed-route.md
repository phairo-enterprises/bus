# Eight fixed-coordinate laps at Measure Gate

The architect's RTX 5060 Laptop GPU ran the released game and draft #119 over the same 56-unit stretch on the lower deck at Measure Gate. Each run covered the corridor eight times in each direction. All four runs kept the same avatar height, camera bearing, field of view and five resident terrain tiles.

| Browser and build | Display intervals | Median | p95 | p99 |
| --- | ---: | ---: | ---: | ---: |
| Chrome Incognito public | 166 | 60.6 ms | 73.1 ms | 79.0 ms |
| Chrome Incognito #119 | 189 | 54.5 ms | 72.8 ms | 78.8 ms |
| Firefox Private public | 128 | 78.8 ms | 97.0 ms | 103.0 ms |
| Firefox Private #119 | 134 | 78.8 ms | 97.0 ms | 103.0 ms |

Chrome's median improved by about 6.1 ms. Firefox's median and both browsers' upper percentiles were effectively flat on this route. The physical run used the same build labels seen at the title and Start in the separate [turning and tile-crossing replay](review.md).

The operator held forward and backward to move between fixed waypoints. Only the interior corridor counted. Every included pose passed the floor-height, position, direction and resident-set checks. An earlier run that stepped off a ledge was excluded. Windows PresentMon measured complete positive display intervals on one browser GPU swapchain per run, excluding turnarounds and accounting for clock-alignment uncertainty at the boundaries. Percentiles use nearest rank. Each browser ran public first and candidate second.
