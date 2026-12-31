# MAX Engine tutorial

**91 rooms · seven wings · one ordered walkthrough**

Choose Initiate Immersion. Type a player name or check the saved one, then press Enter for World’s Fastest · Free spawn. For another destination, press Back at Player name. Open Menu → Search, enter “engine”, select Engine tutorial and press Use. To walk, move from the arrival offset toward the center of the room, then follow the clear opening east. Use at an instructor. Back to room gives movement back. The west gallery connects the decks. For a short return, choose 001 and Back to room. Center yourself in the aisle and go west in short steps toward the Movement sign. Stop within the gallery and press Use to return. The exit prompt may only be in the objective text. Continuing past the west edge leads to the Void. On the current registered World you resume where you left it. Only the older courtyard has a supported entrance terrace at (1160, 430, −128).

The 538 numbered entries include 217 in-game instructor lines and 321 manual actions and comparisons. Each room states its own evidence boundary.

Choose either numbered arrow to continue across wing boundaries. Connected rooms follow the authored links. Use All lesson rooms → Lesson room → Enter room to return to a specific step. The old room IDs remain the keys for personal scripts. The keyboard lesson is [083](#room-083), formerly Play 2/10. A number such as 083.02 identifies an instructor line. Steps .10–.19 usually record individual actions. The field table starts at .20 and out-of-lab comparisons at .30.

**Before applying a change**  Replay is a comparison. Apply to player replaces the live component for the session, including on return to World. To keep stock movement, leave the trial unapplied. Test applied changes in a disposable session. The stock World profile and the portable table have different gear behavior.

This website revision `cb1df1aa806c` keeps the same 91 rooms. [Room 083](#room-083) covers changing keyboard layouts at the [Room 084](#room-084) entrance. The full walk and earlier measurements retain their original scope. For a focused check, start with the original [rider](#room-001), [Clutch](#room-006) and [slope](#room-021). Read the [earned dash comparison](#room-025), then try the [cabinet](#room-041), [contact](#room-063), [replay](#room-067), [combined history](#room-074), [keyboard](#room-083) and [Rat Race practice](#room-089). Tests and synthetic examples belong to the separate source handoff.

| Wing | First | Last | Rooms | Cumulative simulation ticks on outward walk |
| --- | --- | --- | --- | --- |
| Movement | [001](#room-001) | [031](#room-031) | 31 | 15015 |
| Camera & rendering | [032](#room-032) | [042](#room-042) | 11 | 24109 |
| Map editor | [043](#room-043) | [048](#room-048) | 6 | 28867 |
| World & plates | [049](#room-049) | [059](#room-059) | 11 | 35672 |
| Multiplayer & proof | [060](#room-060) | [071](#room-071) | 12 | 43306 |
| Field delivery | [072](#room-072) | [081](#room-081) | 10 | 50172 |
| Games & controls | [082](#room-082) | [091](#room-091) | 10 | 56725 |

Jump to [Origins](#origins), [Checks and unresolved decisions](#checks-and-unresolved-decisions), [Physical checks](#physical-checks), [Movement trials](#movement-trials), [Keyboard](#room-083), [Vector Traversal](#room-074) or [Rat Race](#room-089).

## Origins

Two independent tutorial implementations were identified. One is the older twelve-step artifact viewer at [tutorial-progress.js L1–42](./tutorial-progress.js#L1-L42) · [cave-controls.js L355](./cave-controls.js#L355-L355). The other is this World’s Fastest atlas, built in [#59](https://github.com/phairo-enterprises/bus/commit/694ba22c50a466b44245d4880a84d8b6b5e0bc2e) after parent d038a5c4f1433c73295a66913448ac82f08ab9c1. Only this second path owns the physical rooms.

The continuing revisions are [#282](https://github.com/phairo-enterprises/bus/commit/334a208540968e22492f41bebba5236e9777db30), [#286](https://github.com/phairo-enterprises/bus/commit/3d44c8ee388093deb174bda2479ec8bf95bda717) and #322. Fourteen of their fifteen tutorial files match. The catalog changed at each revision. The room builder moved the old #59 gate. This walkthrough retains the current gate and all registered room IDs.

The workspace inventory found 94 pre-existing catalog copies in 20 prior work folders with 27 content fingerprints, 80 room builders with two variants, and 74 byte-identical panel copies. These are checks of accessible artifacts. Copies, reports and canceled dispatches are not counted as extra starts. The Dec 16 Dash, view bands, Workshop, gear, pin, guest and Rat walking patches contribute to one sequence. T105/T113 preserve related question material for 28 rooms. TUT-01 and TUT-01A were superseded before dispatch. BP-001 by itself established no room result.

The Dec 2 brief and report were recovered through the retained directives and [original source](https://github.com/phairo-enterprises/bus/pull/59). The full original thread was unavailable for independent reading. The retained directions specify component lessons, physical instructors and restarting comparable dummies after an edit. The existing 91-row workflow index uses the same original order. Private source references stay with the review receipt.

## Checks and unresolved decisions

- **Earlier full walk.** The Node harness opened Enter Game with a fresh World, selected Free spawn and submitted a synthetic name through the mounted keyboard. The same player and board continued to Apps → Engine tutorial → Use in Room 001. Engine tutorial appeared on Apps page 2 in the 390-pixel fixture. Layout and available actions can change this page. The initial title activation was checked separately in [084](#room-084). Pointer lock, audio and physical devices remain outstanding.
- **Movement route.** The preserved `fd3908d14734` walk and the combined `813d72888466` check used movement handlers for the entire map. Each stop was grounded, opened the expected instructor through Use and resumed without repositioning. All six connecting slabs were crossed in both directions. Use returned the actor from (37.8125, 430, 108.0625) after 61146 simulation ticks. No actor placement or room picker was used on this walking pass.
- **Return to World.** The old exit overwrote the parked actor with the terrace door at (1160, 430, −96), unsupported on the registered foundation. The next tick entered the Void. The revised exit keeps the engine’s existing parked pose. The full walk returned to (506, -318.970703125, -6531). A second test moved to (518, -318.01318359375, -6531) before entering and applying a change. Both returns stayed grounded for 600 ticks. On the older courtyard the actor still landed at (1160, 430, -96), waited 120 ticks and re-entered via Use.
- **Reading route.** The original simulated walk checked every wing, 189 lines and 254 connected-room actions. The next two checkpoints added 12 lines and two links. The preserved ce8eec435e02 visit read 001, 006, 021, 022, 019, 025, 041, 089, 063, 067, 074 and 083 in order. It included the new lines and seven connected-room actions. The two revised lines in 089 explain the new Use action and compare ordinary and locked starts. The combined catalog contains 217 lines and 256 links.
- **Bugs found.** Six arrows ended at wing boundaries. A quick Forward press disappeared before admission in tutorial Gravy. Keyboard practice always reopened at line one. The revised panel and input queue cover those cases. The keyboard owner’s e3407183317f source delta uses the existing board. The dock fixture now observes assigned bounds and tests both centered and edge-fitted anchors.
- **Retained visit.** The ce8eec435e02 Node check reopened all seven keyboard exercises and walked the same actor back from 083 across all six west-gallery links in 3776 ticks. The return at (37.5, 430, 107.9375) restored (506, −318.970703125, −6531) with 600 supported idle ticks. In the preserved 91-room run, the same physical route took 61146 ticks. The separate reading pass visited every room and followed all 256 connections.
- **Earlier browser check.** Chromium 156 used the private root on an 800 × 600 desktop and a touch-emulated 390 × 844 viewport. Both started at Initiate Immersion, selected Free spawn, entered a name and found Engine tutorial with the two-word query. Both title stamps in that earlier visit read `228d1b1ff834`. Both layouts displayed the six lines in [089](#room-089), including the revised starting-block exercise. The single board and earlier 083 Search checks are documented in [083](#room-083). Earlier browser work on 006 and 021 is preserved separately. The observed renderer was Canvas 2D. A separate 945 × 1864 portrait comparison is recorded in [032](#room-032).
- **Movement compatibility.** The registered v14 drive matches #322. The signed exercise first differed at tick 101 and retains a separate replay path keyed by its measured scene writers. See [067](#room-067).
- **Route comparison.** The signed experiment changed the registered approaches. This website retains the original course geometry, timings and controller. [089](#room-089) compares the two. The integrated trial and its changed input timings remain historical results.
- **Outstanding as a batch.** The physical operator still needs to verify the mounted build IDs, camera, visible labels, both real keyboard and touch gestures, Android and Windows WebView2. Peer admission and independent witnesses require a separately authorized live session. No provider, credentials or network publication are involved. Studio and other out-of-scope apps retain their scripts. The author can decide whether Apply should persist on exit. The current behavior is preserved. The itinerary saves references and the walking recording. It does not demonstrate a connected three-leg ghost.

**Evidence categories**  Bench 13 · Measured 9 · Partial 12 · Study 4 · Component 11 · Deferred 21 · Companion check 21.

Measured means a room-specific action ran in the module harness. Bench means three native trials. A component check calls part of the underlying engine. A companion check identifies an existing source test from the consolidated run. A study tests a diagram or a distinction. A partial entry distinguishes the measured part from the missing proof. Deferred rooms were walked and read. Their external activities were not run. These counts do not sum to physical acceptance.

**Implementation**  [plate/game-entry.js L16–41](./plate/game-entry.js#L16-L41) · [plate/game-entry.js L100–103](./plate/game-entry.js#L100-L103) · [plate/plate-ui.js L4512–4515](./plate/plate-ui.js#L4512-L4515) · [plate/plate-ui.js L1541–1589](./plate/plate-ui.js#L1541-L1589) · [plate/plate-ui.js L2396–2436](./plate/plate-ui.js#L2396-L2436) · [plate/plate-ui.js L2495–2532](./plate/plate-ui.js#L2495-L2532) · [plate/plate-ui.js L4409–4438](./plate/plate-ui.js#L4409-L4438) · [plate/plate-runtime.js L864–875](./plate/plate-runtime.js#L864-L875) · [plate/plate-runtime.js L909–928](./plate/plate-runtime.js#L909-L928) · [plate/shared-jungle-world.js L159–175](./plate/shared-jungle-world.js#L159-L175) · [plate/starting-district.js L10–14](./plate/starting-district.js#L10-L14) · [plate/tutorial-rooms.js L13–85](./plate/tutorial-rooms.js#L13-L85) · [plate/tutorial-scene.js L106–208](./plate/tutorial-scene.js#L106-L208) · [tutorial-panel.js L58–80](./tutorial-panel.js#L58-L80) · [tutorial-panel.js L220–263](./tutorial-panel.js#L220-L263).

**Reproduction**  [tests/tutorial-visit.mjs L32–113](./tests/tutorial-visit.mjs#L32-L113) · [tests/tutorial-visit.mjs L207–324](./tests/tutorial-visit.mjs#L207-L324) · [tests/tutorial-visit.mjs L419–444](./tests/tutorial-visit.mjs#L419-L444) · [tests/tutorial-visit.mjs L452–496](./tests/tutorial-visit.mjs#L452-L496) · [tests/tutorial-visit.mjs L500–520](./tests/tutorial-visit.mjs#L500-L520) · [tests/tutorial-visit.mjs L522–643](./tests/tutorial-visit.mjs#L522-L643) · [tests/tutorial-experiments.mjs L276–339](./tests/tutorial-experiments.mjs#L276-L339) · [tests/tutorial-paths.mjs L35–105](./tests/tutorial-paths.mjs#L35-L105) · [tests/tutorial-paths.mjs L107–154](./tests/tutorial-paths.mjs#L107-L154) · [tests/tutorial-paths.mjs L156–196](./tests/tutorial-paths.mjs#L156-L196).

## Physical checks

These are the remaining operator checks. Use an isolated browser profile on the normal site. On the older 390 × 844 capture, Back to room overlapped the headings of 006 and 021. The earlier touch-emulated route showed 10.95 CSS pixels between the bottom of Back and the top of both title text ranges. Both passed at 320 px width too. Room 021 also cleared the button in landscape and returned to the room by touch. Check the live header and return button together at [tutorial-panel.js L71–77](./tutorial-panel.js#L71-L77) · [tutorial-panel.css L26–39](./tutorial-panel.css#L26-L39). Only an operator on the specified device can record a physical pass. Check both `document.body.dataset.titleBuild` and the mounted `#plate` title attribute against the release under test. A different version gives no acceptance for this patch.

| Order | Action | Pass condition |
| --- | --- | --- |
| 1 | Choose Initiate Immersion. Confirm a guest name with Enter. Open Apps → Engine tutorial → Use. | A single board leads to 001.01. The title and mounted build agree. |
| 2 | In 001 press Forward briefly, then hold. On a disposable visit compare Jump power 108 and 120, Replay and Apply. | A short tap advances the body once. The three visible runs restart and read 108 / 120 / 120. |
| 3 | Cross 031 → 032. Look toward a landmark, turn past it and pitch below the body. Repeat in 033 with a directional pin. | The correct room opens. Record the world and minimap landmarks before and after the turn. |
| 4 | Follow 083.01–07 with keys, touch and the pointer. Repeat 083.11. | Record each reopened line and the first control that fails. Confirm lettering, hit areas and text-field focus separately on Android and Windows WebView2. Compare steps 083.12–16. |
| 5 | Use the west return sign after moving in World before entry. Stop issuing inputs. | The same World pose remains supported. No falling or forced move to the old terrace. |
| 6 | Try 089.10–17 in Free spawn, then 074.10–26 with consented local observations. | The walk retargets one body. The saved walk can be placed and removed. Unsupported spans remain gaps. |

If a control fails, record the first failed action, camera position and build. Release pointer lock and leave the test window. Keep witness and real-device claims separate.

## Movement trials

The 13 movement stations share one selector. The mounted-panel check opened 27 field placements, counting Jump power in both 001 and 019. The selector, three readouts and three scene values agreed. After Apply or a locked field, each panel closed and reopened with the expected values. The 26 distinct fields include 25 adjustable fields and one fixed entry. Each independent test tries a fractional value and both out-of-range edges. It then moves one legal unit, compares every sample on a common clock, replays, applies once and checks the reloaded values at tick zero. A repeat Apply must do nothing. Gear 1 entry stays fixed. The intermediate ceilings and the one-tick reserve change can leave position and gear identical.

Previous isolates the former value where possible. If another edit made it invalid, its former table is restored for that one comparison. Proposed never moves the live player. Compare the raw positions on the clear test floor with actual room contact before attributing a difference to an input. In the other in-scope rooms, steps .30, .31 and .32 are comparison instructions. Previous identifies a baseline setup. Current is the action under examination. Proposed is the follow-up condition. The Observed paragraph alone reports what ran. These rooms do not gain extra dummy controls.

**Bench and live probes**  [plate/tutorial-movement-model.js L82–151](./plate/tutorial-movement-model.js#L82-L151) · [tests/tutorial-experiments.mjs L34–172](./tests/tutorial-experiments.mjs#L34-L172) · [tests/tutorial-experiments.mjs L174–274](./tests/tutorial-experiments.mjs#L174-L274) · [tests/tutorial-visit.mjs L326–351](./tests/tutorial-visit.mjs#L326-L351) · [tests/tutorial-visit.mjs L355–415](./tests/tutorial-visit.mjs#L355-L415).

## Movement

<a id="room-001"></a>

### 001 · Three runs, one input

**Bench**  `move-properties` · Floor (180, 430, 110) · [tutorial-lessons-systems.js L15–19](./tutorial-lessons-systems.js#L15-L19) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L15-L18)

**001.01**  Watch the three spheres start together. Previous uses this property’s value before its most recent change. Current uses the accepted value. Proposed uses the value being edited. On the first visit, matching settings should produce matching runs.  [tutorial-lessons-systems.js L16](./tutorial-lessons-systems.js#L16-L16)

**001.02**  Each lane uses the same recorded inputs on clear ground. An identical path can be the correct result. Apply to player changes the live component and restarts the three trials. The edited script also follows the player back to World. Use Replay to compare without applying.  [tutorial-lessons-systems.js L17](./tutorial-lessons-systems.js#L17-L17)

**001.03**  Exercise 1.1 · These three runs are comparisons. Your World rider is separate. In local World choose Cabinets → Rat Race and use the cabinet. Move inside and choose Return to cabinet. Enter again, reach the green gate and jump at the start. Compare your return point with the race start.  [tutorial-lessons-systems.js L18](./tutorial-lessons-systems.js#L18-L18)

**Try**  Read all three values. Try Jump power 120 from the stock 108. Replay to compare the apex. In a practice session only, Apply to player and look for 108, 120, 120. Choose Back to room and tap Move forward once. Use reopens the instructor.

**Observed in the room**  Use opened Room 001 / 91. 3 teaching lines and 3 connected-room actions matched. Jump power 108 → 120. Apply reloaded 108 / 120 / 120. Invalid value disabled Apply.

**Implementation**  [plate/tutorial-movement.js L76–104](./plate/tutorial-movement.js#L76-L104) · [plate/plate-runtime.js L1108–1129](./plate/plate-runtime.js#L1108-L1129) · [plate/tutorial-movement-model.js L34–80](./plate/tutorial-movement-model.js#L34-L80) · [plate/tutorial-movement-model.js L130–201](./plate/tutorial-movement-model.js#L130-L201)

**Change or compare**  Use the station selector and Proposed value.

**Expected**  An unapplied proposal leaves the actor alone. Apply restarts three runs with the former value on the left.

**Observed**  The table below compares the same input, checks range rejection, applies the trial and reads back all lanes.

**Boundary or next check**  World return retained Jump power 120. Apply replaces the live component in this session. A stale proposal lost to a changed component and was rejected.

**Same input on three independent bodies**

The marked control opens with this station. Each additional row is selected from that same property list. Each trial begins fresh. Times are simulation samples from zero. Grid positions below use world pixels. A frozen final pose is counted once.

| Step | Field and valid range | Shared input | Previous / Current / Proposed | First measured difference | After Apply |
| --- | --- | --- | --- | --- | --- |
| 001.20 | **Jump power** · 1–450 | From rest, jump once and land. | 108 / 108 / 109 | t6 · y -6.5625 → -6.625 | 108 / 109 / 109 |

**001.21 · Compare a practice body and the World rider**

In a local World choose Cabinets → Rat Race, use the cabinet and walk inside. Cancel with Return to cabinet. Enter again, continue to the far gate and jump at the registered start. The lesson lanes above are temporary bodies. The player should keep the same body on this trip.

| Step | Check | Observed |
| --- | --- | --- |
| 001.22 | Record the actual rider and the approach before Use. Take 12 Backward steps from the default view. | World (−736, 430, −2402). In the earlier build the live Z reached −2401.39599609375 and the original body stayed at −2402. The repaired body reached the live pose with Z velocity 0.083251953125. |
| 001.23 | Cancel. Compare the point and actual object after one World step. | Both matched the start. A different destination using the same device did not borrow this body. |
| 001.24 | Enter again. Walk to the gate, cross and jump. | The gate was reached after 629 held steps. The start was (506, −318.970703125, −6531) with zero drift. The first jump reached Y −325.533203125 with vertical velocity −6.5625. Leaving the race phase in midair kept the same velocity. |

Compare 781 observations of the same input in three revisions. Camera-facing direction, position, velocity, support and game phase were identical. In the two preceding revisions the original reference matched the displayed position and velocity at only eight observations. Here it matched at all 781. On World steps the harness also compared the reference itself. A separate campaign has its own test in [041](#room-041). This does not test reverse transit, the Void or a multiplayer lease.

**Inspect**  [plate/plate-ui.js L2796–2830](./plate/plate-ui.js#L2796-L2830) · [plate/cabinet-exhibit.js L33–61](./plate/cabinet-exhibit.js#L33-L61) · [plate/plate-runtime.js L851–875](./plate/plate-runtime.js#L851-L875) · [plate/plate-runtime.js L899–928](./plate/plate-runtime.js#L899-L928) · [plate/plate-runtime.js L975–983](./plate/plate-runtime.js#L975-L983) · [plate/plate-movement.js L615–633](./plate/plate-movement.js#L615-L633) · [tests/tutorial-01-race-body.test.mjs L9–89](./tests/tutorial-01-race-body.test.mjs#L9-L89).

**Combine with**  [019 · Takeoff and jump power](#room-019) · [002 · Acceleration and maximum speed](#room-002) · [005 · Sliding, traction and braking](#room-005)

<a id="room-002"></a>

### 002 · Acceleration and maximum speed

**Bench**  `move-speed` · Floor (384, 430, 110) · [tutorial-lessons-systems.js L20–22](./tutorial-lessons-systems.js#L20-L22) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L19-L21)

**002.01**  Acceleration controls how quickly successive inputs build speed. The top speed sets a ceiling. Two spheres can finish a long straight at the same speed even when one reached it sooner.  [tutorial-lessons-systems.js L21](./tutorial-lessons-systems.js#L21-L21)

**Try**  Change the Gear 3 maximum from 108 to 109 on the stock table. Replay the held run and compare the end positions. Try raising the Gear 1 ceiling by one with the next entry unchanged. Both runs may shift before that higher ceiling takes effect.

**Observed in the room**  Use opened Room 002 / 91. 1 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/plate-movement.js L413–519](./plate/plate-movement.js#L413-L519) · [plate/tutorial-movement-model.js L34–80](./plate/tutorial-movement-model.js#L34-L80) · [plate/tutorial-movement-model.js L130–201](./plate/tutorial-movement-model.js#L130-L201)

**Change or compare**  Use the station selector and Proposed value.

**Expected**  A higher top ceiling lets the last gear travel farther.

**Observed**  The table below compares the same input, checks range rejection, applies the trial and reads back all lanes.

**Boundary or next check**  Raising the first two ceilings alone produced matching paths because the next entry thresholds stayed put.

**Same input on three independent bodies**

The marked control opens with this station. Each additional row is selected from that same property list. Each trial begins fresh. Times are simulation samples from zero. Grid positions below use world pixels. A frozen final pose is counted once.

| Step | Field and valid range | Shared input | Previous / Current / Proposed | First measured difference | After Apply |
| --- | --- | --- | --- | --- | --- |
| 002.20 | Gear 1 · Speed ceiling · 30–62 | Enter near the selected ceiling and hold right. | 30 / 30 / 31 | Identical path and gear across 105 samples. | 30 / 31 / 31 |
| 002.21 | Gear 2 · Speed ceiling · 62–108 | Enter near the selected ceiling and hold right. | 62 / 62 / 63 | Identical path and gear across 105 samples. | 62 / 63 / 63 |
| 002.22 | **Gear 3 · Maximum speed** · 62–300 | Enter near the selected ceiling and hold right. | 108 / 108 / 109 | t5 · x 11.208251953125 → 11.22900390625 | 108 / 109 / 109 |

**Combine with**  [001 · Three runs, one input](#room-001) · [007 · Gears and their thresholds](#room-007) · [003 · Gain per input blend](#room-003)

<a id="room-003"></a>

### 003 · Gain per input blend

**Bench**  `move-acceleration` · Floor (588, 430, 110) · [tutorial-lessons-systems.js L23–25](./tutorial-lessons-systems.js#L23-L25) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L22-L24)

**003.01**  A gear adds a defined amount of speed after its gain interval elapses. Larger gains and shorter intervals can both shorten the start. They can still produce different movement at the first few ticks.  [tutorial-lessons-systems.js L24](./tutorial-lessons-systems.js#L24-L24)

**Try**  Try Gear 1 acceleration 2 instead of 1. Keep the gain interval fixed. Return to 1, then change only the interval from 2 to 3. Which run starts to fall behind?

**Observed in the room**  Use opened Room 003 / 91. 1 teaching lines and 2 connected-room actions matched.

**Implementation**  [plate/plate-movement.js L413–519](./plate/plate-movement.js#L413-L519) · [plate/tutorial-movement-model.js L34–80](./plate/tutorial-movement-model.js#L34-L80) · [plate/tutorial-movement-model.js L130–201](./plate/tutorial-movement-model.js#L130-L201)

**Change or compare**  Use the station selector and Proposed value.

**Expected**  Gain and interval can change the first separation independently.

**Observed**  The table below compares the same input, checks range rejection, applies the trial and reads back all lanes.

**Boundary or next check**  Keep speed, entry and other gains fixed. A zero gain is allowed only in the terminal gear.

**Same input on three independent bodies**

The marked control opens with this station. Each additional row is selected from that same property list. Each trial begins fresh. Times are simulation samples from zero. Grid positions below use world pixels. A frozen final pose is counted once.

| Step | Field and valid range | Shared input | Previous / Current / Proposed | First measured difference | After Apply |
| --- | --- | --- | --- | --- | --- |
| 003.20 | **Gear 1 · Acceleration** · 1–300 | Enter near the selected gear and hold right. | 1 / 1 / 2 | t11 · x 0.520751953125 → 0.54150390625 | 1 / 2 / 2 |
| 003.21 | Gear 1 · Gain interval · 1–120 | Enter near the selected gear and hold right. | 2 / 2 / 3 | t11 · x 0.520751953125 → 0.5 | 2 / 3 / 3 |
| 003.22 | Gear 2 · Acceleration · 1–300 | Enter near the selected gear and hold right. | 1 / 1 / 2 | t5 · x 3.145751953125 → 3.16650390625 | 1 / 2 / 2 |
| 003.23 | Gear 2 · Gain interval · 1–120 | Enter near the selected gear and hold right. | 2 / 2 / 3 | t5 · x 3.145751953125 → 3.125 | 2 / 3 / 3 |
| 003.24 | Gear 3 · Acceleration · 0–300 | Enter near the selected gear and hold right. | 2 / 2 / 3 | t2 · x 2.625 → 2.645751953125 | 2 / 3 / 3 |
| 003.25 | Gear 3 · Gain interval · 1–120 | Enter near the selected gear and hold right. | 1 / 1 / 2 | t2 · x 2.625 → 2.583251953125 | 1 / 2 / 2 |

**Combine with**  [002 · Acceleration and maximum speed](#room-002) · [010 · Ticks, subpixels and input blends](#room-010)

<a id="room-004"></a>

### 004 · Stride and acceleration

**Bench**  `move-stride` · Floor (792, 430, 110) · [tutorial-lessons-systems.js L26–28](./tutorial-lessons-systems.js#L26-L28) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L25-L27)

**004.01**  Stride is a separate parameter of the movement program. The value taken at the start and the way a gear builds on that start can be compared on the same straight.  [tutorial-lessons-systems.js L27](./tutorial-lessons-systems.js#L27-L27)

**Try**  On the stock table, change Starting speed from 3 to 4. Look for the first difference before the spheres have moved one pixel. Keep the gear table fixed and replay.

**Observed in the room**  Use opened Room 004 / 91. 1 teaching lines and 2 connected-room actions matched.

**Implementation**  [plate/plate-movement.js L413–519](./plate/plate-movement.js#L413-L519) · [plate/tutorial-movement-model.js L34–80](./plate/tutorial-movement-model.js#L34-L80) · [plate/tutorial-movement-model.js L130–201](./plate/tutorial-movement-model.js#L130-L201)

**Change or compare**  Use the station selector and Proposed value.

**Expected**  A larger start moves farther on the first admitted step.

**Observed**  The table below compares the same input, checks range rejection, applies the trial and reads back all lanes.

**Boundary or next check**  The first separation is smaller than a visible pixel. Compare Room 034.

**Same input on three independent bodies**

The marked control opens with this station. Each additional row is selected from that same property list. Each trial begins fresh. Times are simulation samples from zero. Grid positions below use world pixels. A frozen final pose is counted once.

| Step | Field and valid range | Shared input | Previous / Current / Proposed | First measured difference | After Apply |
| --- | --- | --- | --- | --- | --- |
| 004.20 | **Starting speed** · 1–300 | From rest, hold right briefly and release. | 3 / 3 / 4 | t4 · x 0.0625 → 0.083251953125 | 3 / 4 / 4 |

**Combine with**  [002 · Acceleration and maximum speed](#room-002) · [007 · Gears and their thresholds](#room-007)

<a id="room-005"></a>

### 005 · Sliding, traction and braking

**Bench**  `move-coast` · Floor (996, 430, 110) · [tutorial-lessons-systems.js L29–32](./tutorial-lessons-systems.js#L29-L32) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L28-L31)

**005.01**  A held direction, a release and a reversal select different responses in a gear. Releasing the control shows the coast rule. Pressing back while still moving forward shows the brake rule. These responses give the surface its feel.  [tutorial-lessons-systems.js L30](./tutorial-lessons-systems.js#L30-L30)

**005.02**  A stopping-distance comparison needs an equal entry speed. Otherwise a stronger accelerator can make an unchanged coast rule look slippery.  [tutorial-lessons-systems.js L31](./tutorial-lessons-systems.js#L31-L31)

**Try**  Start the same release run in all lanes. Read the distance traveled after release. Visit the braking room to see what changes when input reverses.

**Observed in the room**  Use opened Room 005 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/plate-movement.js L413–519](./plate/plate-movement.js#L413-L519) · [plate/tutorial-movement-model.js L34–80](./plate/tutorial-movement-model.js#L34-L80) · [plate/tutorial-movement-model.js L130–201](./plate/tutorial-movement-model.js#L130-L201)

**Change or compare**  Use the station selector and Proposed value.

**Expected**  More traction shortens the distance after release.

**Observed**  The table below compares the same input, checks range rejection, applies the trial and reads back all lanes.

**Boundary or next check**  Compare equal entry speeds. Opposite input starts a different trial in Room 006.

**Same input on three independent bodies**

The marked control opens with this station. Each additional row is selected from that same property list. Each trial begins fresh. Times are simulation samples from zero. Grid positions below use world pixels. A frozen final pose is counted once.

| Step | Field and valid range | Shared input | Previous / Current / Proposed | First measured difference | After Apply |
| --- | --- | --- | --- | --- | --- |
| 005.20 | **Gear 1 · Sliding traction** · 1–900 | Enter at speed, release right, and coast to rest. | 5 / 5 / 6 | t17 · x 9.833251953125 → 9.8125 | 5 / 6 / 6 |
| 005.21 | Gear 2 · Sliding traction · 1–900 | Enter at speed, release right, and coast to rest. | 9 / 9 / 10 | t17 · x 21.145751953125 → 21.125 | 9 / 10 / 10 |
| 005.22 | Gear 3 · Sliding traction · 1–900 | Enter at speed, release right, and coast to rest. | 15 / 15 / 16 | t14 · x 31.1875 → 31.16650390625 | 15 / 16 / 16 |

**Combine with**  [002 · Acceleration and maximum speed](#room-002) · [006 · Brake under opposite input](#room-006) · [024 · Sticking to a wall and releasing](#room-024)

<a id="room-006"></a>

### 006 · Brake under opposite input

**Bench**  `move-brake` · Floor (1200, 430, 110) · [tutorial-lessons-systems.js L33–37](./tutorial-lessons-systems.js#L33-L37) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L32-L34)

**006.01**  A reversal first has to overcome motion in the old direction. The gear’s brake response controls that part of the turn. After the old motion is spent, acceleration builds speed in the new direction.  [tutorial-lessons-systems.js L34](./tutorial-lessons-systems.js#L34-L34)

**006.02**  Exercise 21.1 · Turn without speeding up. Compare ordinary braking with Clutch. Hold G, gamepad LT or the Clutch key to roll. The script starts the ball rolling right at 4096 on flat ground. Predict what four ticks of Forward will do.  [tutorial-lessons-systems.js L35](./tutorial-lessons-systems.js#L35-L35)

**006.03**  The script compares three modes. All carry straight for three ticks. On tick four, 1 turns and gains speed, 2 turns at the same integer speed and 3 rolls straight. Opposite input alone does not brake a roll. Choose 021 below to test the slope.  [tutorial-lessons-systems.js L36](./tutorial-lessons-systems.js#L36-L36)

**Try**  Change the third gear’s brake response. Compare where the paths stop moving forward and when travel in reverse begins. For Exercise 21.1 leave the stock component in place. Only the demonstration script selects a Clutch mode.

**Observed in the room**  Use opened Room 006 / 91. 3 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/plate-movement.js L413–519](./plate/plate-movement.js#L413-L519) · [plate/tutorial-movement-model.js L34–80](./plate/tutorial-movement-model.js#L34-L80) · [plate/tutorial-movement-model.js L130–201](./plate/tutorial-movement-model.js#L130-L201)

**Change or compare**  Use the station selector and Proposed value.

**Expected**  A stronger brake spends forward speed earlier when Right changes to Left.

**Observed**  The table below compares the same input, checks range rejection, applies the trial and reads back all lanes.

**Boundary or next check**  Coasting and reversing from the same speed are different inputs.

**Same input on three independent bodies**

The marked control opens with this station. Each additional row is selected from that same property list. Each trial begins fresh. Times are simulation samples from zero. Grid positions below use world pixels. A frozen final pose is counted once.

| Step | Field and valid range | Shared input | Previous / Current / Proposed | First measured difference | After Apply |
| --- | --- | --- | --- | --- | --- |
| 006.20 | Gear 1 · Reversal braking · 1–900 | Enter at speed, then reverse from right to left. | 8 / 8 / 9 | t17 · x 9.4375 → 9.41650390625 | 8 / 9 / 9 |
| 006.21 | Gear 2 · Reversal braking · 1–900 | Enter at speed, then reverse from right to left. | 13 / 13 / 14 | t17 · x 20.8125 → 20.79150390625 | 13 / 14 / 14 |
| 006.22 | **Gear 3 · Reversal braking** · 1–900 | Enter at speed, then reverse from right to left. | 18 / 18 / 19 | t14 · x 31.125 → 31.10400390625 | 18 / 19 / 19 |

**Exercise 21.1 · Turn without speeding up**

**006.23**  Keep the stock component. Hold Clutch on level ground at X speed 4096. Predict four Forward ticks. Previous is the straight carry on ticks one to three. At tick four, mode 1 turns and adds speed. Mode 2 turns at the same integer speed. Mode 3 carries straight. All three matched. Change the mode in the test script only. The normal Clutch inputs stay the same.

**006.24**  Reverse the input while rolling. The per-tick speed stayed at or above 4096 for four ticks in all modes. Now start from rest in mode 2 or 3 and release. The next five neutral ticks remained still. Compare this with the ordinary powered brake trials above. Follow the [021 link](#room-021) to vary the supporting face.

**Run and inspect**  [plate/plate-runtime.js L62–68](./plate/plate-runtime.js#L62-L68) · [plate/plate-runtime.js L916–929](./plate/plate-runtime.js#L916-L929) · [plate/plate-movement.js L164–189](./plate/plate-movement.js#L164-L189) · [plate/plate-movement.js L604–633](./plate/plate-movement.js#L604-L633) · [plate/plate-movement.js L942–959](./plate/plate-movement.js#L942-L959) · [plate/plate-movement.js L1021–1054](./plate/plate-movement.js#L1021-L1054) · [tests/survey-slope-response.test.mjs L195–229](./tests/survey-slope-response.test.mjs#L195-L229).

**Combine with**  [005 · Sliding, traction and braking](#room-005) · [003 · Gain per input blend](#room-003) · [021 · Slopes, ledges and launches](#room-021)

<a id="room-007"></a>

### 007 · Gears and their thresholds

**Bench**  `move-gears` · Floor (1404, 430, 110) · [tutorial-lessons-systems.js L38–41](./tutorial-lessons-systems.js#L38-L41) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L35-L38)

**007.01**  A gear selects rules for the next attempted position change. Held input builds magnitude until a threshold changes the applicable rule. Each gear can have its own gain, cadence, ceiling, release and reverse response.  [tutorial-lessons-systems.js L39](./tutorial-lessons-systems.js#L39-L39)

**007.02**  Gear 1 starts at zero. Later entries depend on their neighbors. If an older value cannot fit the new limits, Previous replays its earlier table. The lab uses three editable gears. Stock Gravy in World has a separate fourth gear.  [tutorial-lessons-systems.js L40](./tutorial-lessons-systems.js#L40-L40)

**Try**  On the original table, lower the Gear 2 entry speed from 30 to 29. Compare gear numbers before the positions separate. In World with stock Gravy on clear, level ground, compare one tap with a long hold. Let go without reversing and watch the coast. An applied lab script changes that comparison.

**Observed in the room**  Use opened Room 007 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/plate-movement.js L137–156](./plate/plate-movement.js#L137-L156) · [plate/plate-movement.js L344–412](./plate/plate-movement.js#L344-L412) · [plate/plate-movement.js L413–519](./plate/plate-movement.js#L413-L519) · [plate/tutorial-movement-model.js L34–80](./plate/tutorial-movement-model.js#L34-L80) · [plate/tutorial-movement-model.js L130–201](./plate/tutorial-movement-model.js#L130-L201)

**Change or compare**  Use the station selector and Proposed value.

**Expected**  A lowered second entry can change the gear before it changes the position.

**Observed**  The table below compares the same input, checks range rejection, applies the trial and reads back all lanes.

**Boundary or next check**  Lower Gear 2 entry to 29, Apply, lower Gear 1 ceiling to 29 and Apply. Previous fell back to the compatible table and showed 30 / 29 / 29. Stock World Right for 160 ticks reached 1 at 1, 2 at 8, 3 at 29, 4 at 62, 1 at 170 including release. Its coast was 13.5 pixels. The applied trial used a portable script.

**Same input on three independent bodies**

The marked control opens with this station. Each additional row is selected from that same property list. Each trial begins fresh. Times are simulation samples from zero. Grid positions below use world pixels. A frozen final pose is counted once.

| Step | Field and valid range | Shared input | Previous / Current / Proposed | First measured difference | After Apply |
| --- | --- | --- | --- | --- | --- |
| 007.20 | Gear 1 · Entry speed · 0–0 | Enter near the selected gear and hold right. | 0 / 0 / 0 | Fixed. Apply unavailable. | 0 / 0 / 0 |
| 007.21 | **Gear 2 · Entry speed** · 1–30 | Enter near the selected gear and hold right. | 30 / 30 / 29 | t17 · gear 1 → 2 | 30 / 29 / 29 |
| 007.22 | Gear 3 · Entry speed · 31–62 | Enter near the selected gear and hold right. | 62 / 62 / 61 | t17 · gear 2 → 3 | 62 / 61 / 61 |

**Combine with**  [005 · Sliding, traction and braking](#room-005) · [010 · Ticks, subpixels and input blends](#room-010) · [008 · Retain a gear through a pause](#room-008)

<a id="room-008"></a>

### 008 · Retain a gear through a pause

**Bench**  `move-retention` · Floor (1608, 430, 110) · [tutorial-lessons-systems.js L42–44](./tutorial-lessons-systems.js#L42-L44) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L39-L41)

**008.01**  Compare two steps before the pause. Holding one direction can build speed. After releasing a high gear, a reserve can survive briefly. The retention window controls how long it lasts. A separate ceiling limits the speed you can recover. A different reserve count can still produce the same path.  [tutorial-lessons-systems.js L43](./tutorial-lessons-systems.js#L43-L43)

**Try**  On the stock table, compare 24 with 25 and read the reserve in ticks. Now compare 24 with 48. Watch the first step after the shared pause. Leave the speed ceiling fixed until the end.

**Observed in the room**  Use opened Room 008 / 91. 1 teaching lines and 2 connected-room actions matched.

**Implementation**  [plate/plate-movement.js L413–519](./plate/plate-movement.js#L413-L519) · [plate/tutorial-movement-model.js L34–80](./plate/tutorial-movement-model.js#L34-L80) · [plate/tutorial-movement-model.js L130–201](./plate/tutorial-movement-model.js#L130-L201)

**Change or compare**  Use the station selector and Proposed value.

**Expected**  A longer window can preserve reserve through a pause.

**Observed**  The table below compares the same input, checks range rejection, applies the trial and reads back all lanes.

**Boundary or next check**  At 24 and 25 ticks only the reserve differed. At 24 and 48 ticks the paths split at sample 50 with X 54.6875 and 55.91650390625.

**Same input on three independent bodies**

The marked control opens with this station. Each additional row is selected from that same property list. Each trial begins fresh. Times are simulation samples from zero. Grid positions below use world pixels. A frozen final pose is counted once.

| Step | Field and valid range | Shared input | Previous / Current / Proposed | First measured difference | After Apply |
| --- | --- | --- | --- | --- | --- |
| 008.20 | **Retention window** · 0–3600 | Enter at speed, release right for 25 ticks, then resume. | 24 / 24 / 25 | t14 · retention 24 → 25 | 24 / 25 / 25 |
| 008.21 | Retained speed ceiling · 0–108 | Enter at speed, release right, then resume right. | 62 / 62 / 63 | t30 · x 51.22900390625 → 51.25 | 62 / 63 / 63 |

**008.22 · Check the second stride before testing release.** Enter Room 008 from All lesson rooms and read 008.01. The three-gear lab above measures a reserve. For the separate shared free-roam audit, run `node --test tests/tutorial-008-motion.test.mjs`. The source exercise equips the existing two-row script at its explicit base 42. Hold +X from tick 0. Retry the same sequence. No release has occurred.

| World tick | Admitted stride | Owner X | Earlier audit X · 4e5898dd1775 | Current audit |
| --- | --- | --- | --- | --- |
| 4 | 42 | 42 | 42 | Matched |
| 8 | 42 + 2 = 44 | 86 | 84 | Matched |
| 12 | 44 + 2 = 46 | 132 | 126 | Matched |

**008.23 · Compare the drive as well as the position.** Change only the comparison X at tick 8 to 84. The old audit accepted it. The current audit reports a mismatch at 8. Keep X correct and lower only the reported drive speed at 4. The current audit reports a mismatch at 4. With no checkpoint until 12, the old audit reported 12 even though its first wrong stride occurred at 8.

**008.24 · Start between slots.** Begin at 9 with drive saved at 8. A release and renewed +X accepted at 11 take effect once at 12. X goes from 86 to 130, then 176 at 16. A retry keeps the original deadline. A missing accepted profile or incomplete stored drive clears this audit. It needs another comparable sample before reporting a match. Ordinary controls without an equipped gear table keep their earlier replay.

**Keep the clocks separate.** The input hold lasts 42 World ticks. It is independent of the 24-tick reserve in this example. The portable lab expires at equality and the shared gear interpreter retains at equality. Which rule should apply across both remains open. This check reuses the existing shared interpreter and changes neither movement law. The courtyard reports positions and a shared plate reports inputs separately.

**Inspect**  [tutorial-lessons-systems.js L42–44](./tutorial-lessons-systems.js#L42-L44) · [plate/session-motion-replay.js L22–35](./plate/session-motion-replay.js#L22-L35) · [plate/session-motion-replay.js L48–70](./plate/session-motion-replay.js#L48-L70) · [plate/session-motion-replay.js L74–127](./plate/session-motion-replay.js#L74-L127) · [plate/gear-program.mjs L7–14](./plate/gear-program.mjs#L7-L14) · [plate/gear-program.mjs L79–122](./plate/gear-program.mjs#L79-L122) · [plate/world-movement.mjs L39–75](./plate/world-movement.mjs#L39-L75) · [spacetimedb/src/world/authority.mjs L301–320](./spacetimedb/src/world/authority.mjs#L301-L320) · [spacetimedb/src/world/authority.mjs L496–505](./spacetimedb/src/world/authority.mjs#L496-L505) · [spacetimedb/src/world/authority.mjs L526–532](./spacetimedb/src/world/authority.mjs#L526-L532) · [spacetimedb/src/world/authority.mjs L547–565](./spacetimedb/src/world/authority.mjs#L547-L565) · [plate/world-online.js L189–207](./plate/world-online.js#L189-L207) · [plate/world-online.js L605–609](./plate/world-online.js#L605-L609) · [plate/world-session-panel.js L18–24](./plate/world-session-panel.js#L18-L24) · [plate/world-session-panel.js L86–89](./plate/world-session-panel.js#L86-L89) · [tests/tutorial-008-motion.test.mjs L9–48](./tests/tutorial-008-motion.test.mjs#L9-L48) · [tests/tutorial-008-motion.test.mjs L50–86](./tests/tutorial-008-motion.test.mjs#L50-L86).

**Combine with**  [007 · Gears and their thresholds](#room-007) · [009 · Carry speed through a corner](#room-009)

<a id="room-009"></a>

### 009 · Carry speed through a corner

**Bench**  `move-turn` · Floor (1812, 430, 110) · [tutorial-lessons-systems.js L45–47](./tutorial-lessons-systems.js#L45-L47) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L42-L44)

**009.01**  At a right-angle turn the old direction can carry through several ticks as the new input takes effect. The time spent steering changes the traced arc, even when the speed limit stays the same.  [tutorial-lessons-systems.js L46](./tutorial-lessons-systems.js#L46-L46)

**Try**  Change steering time. Compare the outside edge of the three arcs and their headings after the corner.

**Observed in the room**  Use opened Room 009 / 91. 1 teaching lines and 2 connected-room actions matched.

**Implementation**  [plate/plate-movement.js L413–519](./plate/plate-movement.js#L413-L519) · [plate/tutorial-movement-model.js L34–80](./plate/tutorial-movement-model.js#L34-L80) · [plate/tutorial-movement-model.js L130–201](./plate/tutorial-movement-model.js#L130-L201)

**Change or compare**  Use the station selector and Proposed value.

**Expected**  Longer turning changes the path through a right-angle corner.

**Observed**  The table below compares the same input, checks range rejection, applies the trial and reads back all lanes.

**Boundary or next check**  Rotate the gameplay basis separately in Room 018 so the input stays comparable here.

**Same input on three independent bodies**

The marked control opens with this station. Each additional row is selected from that same property list. Each trial begins fresh. Times are simulation samples from zero. Grid positions below use world pixels. A frozen final pose is counted once.

| Step | Field and valid range | Shared input | Previous / Current / Proposed | First measured difference | After Apply |
| --- | --- | --- | --- | --- | --- |
| 009.20 | **Turn time** · 1–120 | Enter at speed, then steer through a right-angle turn. | 12 / 12 / 13 | t14 · x 30.43310546875 → 30.44189453125, z 0.1083984375 → 0.099609375 | 12 / 13 / 13 |

**Combine with**  [008 · Retain a gear through a pause](#room-008) · [005 · Sliding, traction and braking](#room-005)

<a id="room-010"></a>

### 010 · Ticks, subpixels and input blends

**Measured**  `move-ticks` · Floor (2016, 430, 110) · [tutorial-lessons-systems.js L48–51](./tutorial-lessons-systems.js#L48-L51) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L45-L48)

**010.01**  The plate simulation advances 120 ticks per second on an integer coordinate grid. A visible pixel contains 4,096 simulation positions along each axis. Small moves can accumulate before the visible pixel changes.  [tutorial-lessons-systems.js L49](./tutorial-lessons-systems.js#L49-L49)

**010.02**  The original MAX input profile maps analog input to digital direction combinations. It commonly groups three ticks, can use two or four, and has a distinct four-tick startup after a full idle blend. Movement is still distributed over individual logic ticks.  [tutorial-lessons-systems.js L50](./tutorial-lessons-systems.js#L50-L50)

**Try**  Choose Back to room. At rest, tap Move forward and release immediately. Then hold it and release. Compare the short step with continued travel and coasting. Use near the instructor to return. A first step can be smaller than a pixel.

**Observed in the room**  Use opened Room 010 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/movement-queue.js L7–57](./plate/movement-queue.js#L7-L57) · [plate/plate-runtime.js L197–207](./plate/plate-runtime.js#L197-L207) · [plate/plate-runtime.js L1273–1281](./plate/plate-runtime.js#L1273-L1281) · [plate/plate-runtime.js L1484–1502](./plate/plate-runtime.js#L1484-L1502) · [plate/plate-movement.js L289–341](./plate/plate-movement.js#L289-L341)

**Change or compare**  Move forward, hold time and release time.

**Expected**  A short tap must survive until an accepted blend. Cleared actions must leave no residual step.

**Observed**  Forward Z 116 → 115.5 in World, 136 → 135.75 in the tutorial and 135.75 → 135.5 after Apply. A 60-tick stall held Z steady. On admission the tap moved 0.25 pixels. Three fresh taps moved 0.6875. A 26-tick hold stopped after 2.375.

**Boundary or next check**  Clear input, pause, exit and an external driver each left no queued motion. The unchanged #322 tutorial lost the quick tap.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 010.30 | Previous | Tap Forward and release before the first admitted blend. |
| 010.31 | Current | Repeat with one blocked blend. |
| 010.32 | Proposed | Clear inputs before admission and check for residual travel. |

**Combine with**  [007 · Gears and their thresholds](#room-007) · [034 · An object keeps its pixel grid](#room-034) · [029 · Compose an emote from inputs](#room-029)

<a id="room-011"></a>

### 011 · Registers and attempted steps

**Measured**  `move-registers` · Floor (2220, 430, 110) · [tutorial-lessons-systems.js L52–55](./tutorial-lessons-systems.js#L52-L55) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L49-L52)

**011.01**  A register holds a value produced by input. One register can feed a position update. Another can hold a condition that a later rule reads. This lets two identical-looking poses lead to different next steps.  [tutorial-lessons-systems.js L53](./tutorial-lessons-systems.js#L53-L53)

**011.02**  In the original MAX profile the movement update proposes a direction and a magnitude. The gear changes how the next input contributes. A contact can constrain the resulting position even when the proposed step was large.  [tutorial-lessons-systems.js L54](./tutorial-lessons-systems.js#L54-L54)

**Try**  Draw two spheres against the same wall. One has just started moving and the other arrived in a high gear. Write the attempted step for each, then mark where contact leaves their centers.

**Observed in the room**  Use opened Room 011 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/plate-movement.js L634–662](./plate/plate-movement.js#L634-L662) · [plate/plate-movement.js L1162–1173](./plate/plate-movement.js#L1162-L1173) · [plate/tutorial-rooms.js L31–38](./plate/tutorial-rooms.js#L31-L38)

**Change or compare**  Initial Z relative to the wall and Right with Dash.

**Expected**  The resolved step ends at solid contact. On the clear lane the same input reaches farther.

**Observed**  At the Room 022 arrival offset X advanced 82 pixels. The center line advanced 96.265869140625 in the same 12 ticks.

**Boundary or next check**  These are resolved positions. The original register diagram has no independent register editor.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 011.30 | Previous | Start at the instructor arrival offset in 022. |
| 011.31 | Current | Dash Right into the side wall. |
| 011.32 | Proposed | Repeat along the center opening with identical timing. |

**Combine with**  [007 · Gears and their thresholds](#room-007) · [012 · Layers, flags and contact](#room-012) · [010 · Ticks, subpixels and input blends](#room-010)

<a id="room-012"></a>

### 012 · Layers, flags and contact

**Partial**  `move-layers` · Floor (2424, 430, 110) · [tutorial-lessons-systems.js L56–59](./tutorial-lessons-systems.js#L56-L59) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L53-L56)

**012.01**  A Layer tests a relation in a region. Its result can set a flag that another rule reads. In the ledge example, leaving the near-ledge Layer triggers a second test for contact with a supporting object.  [tutorial-lessons-systems.js L57](./tutorial-lessons-systems.js#L57-L57)

**012.02**  Layers can also select speech or object interactions. For impacts, the original design pairs Layer results with collision gears such as brush, touch and hard touch. Each gear supplies its own response.  [tutorial-lessons-systems.js L58](./tutorial-lessons-systems.js#L58-L58)

**Try**  Compare crossing a ledge marker while still supported by an overlapping slab with crossing it over open air. Write the two flags and the resulting action for each case.

**Observed in the room**  Use opened Room 012 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/tectonic-plates.js L146–161](./plate/tectonic-plates.js#L146-L161)

**Change or compare**  Sample height at the first bench.

**Expected**  At one X/Z, support depends on which surface is below the body.

**Observed**  Queries at offsets −70, 0 and +5 returned tutorial-bench-move-properties-0, tutorial-movement, no support.

**Boundary or next check**  Surface lookup is verified. The broader Layer flag language remains a design exercise.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 012.30 | Previous | Query the middle bench from above. |
| 012.31 | Current | Repeat at the same X/Z on the main floor. |
| 012.32 | Proposed | Query below both supports. |

**Combine with**  [011 · Registers and attempted steps](#room-011) · [021 · Slopes, ledges and launches](#room-021) · [065 · Spatial speech & whisper](#room-065)

<a id="room-013"></a>

### 013 · Fluids as shared influences

**Partial**  `move-fluids` · Floor (2628, 430, 110) · [tutorial-lessons-systems.js L60–63](./tutorial-lessons-systems.js#L60-L63) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L57-L60)

**013.01**  A Fluid gives a region a rule that acts on its occupants. Gravity is the first example. Drag and buoyancy can use the same mechanism with different rules. A character can read, modify or replace its response to a shared Fluid.  [tutorial-lessons-systems.js L61](./tutorial-lessons-systems.js#L61-L61)

**013.02**  Gravity can still be present when the floor prevents visible downward travel. A movement script may read that influence to choose friction or slope behavior.  [tutorial-lessons-systems.js L62](./tutorial-lessons-systems.js#L62-L62)

**Try**  Put a floating character and a heavy character in the same volume. Keep its boundaries fixed. Identify the shared rule and the character-specific modifier needed for their paths to diverge.

**Observed in the room**  Use opened Room 013 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/plate-movement.js L33–69](./plate/plate-movement.js#L33-L69) · [plate/plate-movement.js L999–1055](./plate/plate-movement.js#L999-L1055) · [plate/plate-runtime.js L1825–1834](./plate/plate-runtime.js#L1825-L1834) · [tests/plate-movement.test.mjs L567–606](./tests/plate-movement.test.mjs#L567-L606)

**Change or compare**  Local courtyard gravity fluid, Present or Removed.

**Expected**  Without gravity a turn in free drift preserves the incoming velocity.

**Observed**  Velocity stayed 0.541748046875, -6.75, 0 over ten ticks of perpendicular input. Restoring the fluid returned the body to Y 430.

**Boundary or next check**  The companion stride test compares zero, quarter and full traction independently. A second character, buoyancy and swimming remain untested here. No water or course placement changed.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 013.30 | Previous | Jump in the local courtyard gravity fluid. |
| 013.31 | Current | Remove that fluid and repeat the jump. |
| 013.32 | Proposed | Turn perpendicular to the drift before restoring the field. |

**Combine with**  [020 · Gravity fields and void recall](#room-020) · [005 · Sliding, traction and braking](#room-005) · [024 · Sticking to a wall and releasing](#room-024)

<a id="room-014"></a>

### 014 · Timers and state transitions

**Study**  `move-timers` · Floor (2832, 430, 110) · [tutorial-lessons-systems.js L64–67](./tutorial-lessons-systems.js#L64-L67) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L61-L64)

**014.01**  A timer carries a finite amount of state across ticks. A script defines what starts it, what consumes it and what happens on expiry. Different scripts can use the same timer shape for different jobs.  [tutorial-lessons-systems.js L65](./tutorial-lessons-systems.js#L65-L65)

**014.02**  In the wall-run example, entry speed becomes time on the wall. A jump can spend the remaining time on release. In gear retention the timer instead limits how long a previous speed can be recovered.  [tutorial-lessons-systems.js L66](./tutorial-lessons-systems.js#L66-L66)

**Try**  In the wall study in Room 024, release just after contact. Repeat from the same speed and let time run out. Compare the jump reserve with the separate speed reserve in Room 008.

**Observed in the room**  Use opened Room 014 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/tutorial-contact.js L65–115](./plate/tutorial-contact.js#L65-L115) · [plate/plate-movement.js L413–519](./plate/plate-movement.js#L413-L519)

**Change or compare**  Wall timer in Room 024 or retention in Room 008.

**Expected**  Expiry removes the reserve. Early release preserves part of it.

**Observed**  The diagram read 60/100 on early release and disabled Release jump at expiry. The separate retention trial changed its reserve at tick 14.

**Boundary or next check**  The wall timer controls the diagram only.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 014.30 | Previous | Make contact in the 024 diagram. |
| 014.31 | Current | Release while the timer has reserve. |
| 014.32 | Proposed | Repeat and let the timer reach zero. |

**Combine with**  [008 · Retain a gear through a pause](#room-008) · [024 · Sticking to a wall and releasing](#room-024) · [031 · Conditional actions and reverse rollback](#room-031)

<a id="room-015"></a>

### 015 · Pressure and the local speed limit

**Component**  `move-pressure` · Floor (3036, 430, 110) · [tutorial-lessons-systems.js L68–71](./tutorial-lessons-systems.js#L68-L71) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L65-L68)

**015.01**  Pressure describes the computational and network load around an interaction. More simultaneous contacts can make each new step harder to reconcile. The design lets the affected area slow down to keep events ordered.  [tutorial-lessons-systems.js L69](./tutorial-lessons-systems.js#L69-L69)

**015.02**  A place can therefore have a different effective speed limit as its population and work change. A distant spectator may still see a coarse update while nearby participants need an accurate contact.  [tutorial-lessons-systems.js L70](./tutorial-lessons-systems.js#L70-L70)

**Try**  Compare one sphere crossing an empty intersection with several spheres converging there. Keep their input scripts fixed and identify the new interactions the engine must order.

**Observed in the room**  Use opened Room 015 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/plate-runtime.js L40–42](./plate/plate-runtime.js#L40-L42) · [plate/play-turn-clock.js L17–95](./plate/play-turn-clock.js#L17-L95)

**Change or compare**  One-second manual turn with a pending receipt.

**Expected**  Planning and waiting must cost no movement ticks.

**Observed**  The two phases consumed 0 and 0 ticks. Playback consumed 120.

**Boundary or next check**  The tutorial map itself does not enable pressure turns. Intersection load and remote delay were not reproduced.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 015.30 | Previous | Read the play clock before planning. |
| 015.31 | Current | Submit one choice with the receipt pending. |
| 015.32 | Proposed | Admit the receipt and count the ticks that advance. |

**Combine with**  [016 · Limit Breaks and decision time](#room-016) · [064 · Proximity & handoff](#room-064) · [063 · Contact & rollback](#room-063)

<a id="room-016"></a>

### 016 · Limit Breaks and decision time

**Component**  `move-limit-break` · Floor (3240, 430, 110) · [tutorial-lessons-systems.js L72–75](./tutorial-lessons-systems.js#L72-L75) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L69-L72)

**016.01**  At speeds beyond human reaction, a Limit Break can slow an interaction enough for participants to act. A separate design example allows an overloaded interaction to become turn-based while the wider network continues its 120-tick operation.  [tutorial-lessons-systems.js L73](./tutorial-lessons-systems.js#L73-L73)

**016.02**  The scope of the slowdown matters. An observer outside the event can advance normally while the participants wait for an ordered choice.  [tutorial-lessons-systems.js L74](./tutorial-lessons-systems.js#L74-L74)

**Try**  Place two racers inside a Limit Break and an observer elsewhere. Mark which next actions need an ordered decision, and which ticks outside that encounter can continue.

**Observed in the room**  Use opened Room 016 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/play-turn-clock.js L23–95](./plate/play-turn-clock.js#L23-L95)

**Change or compare**  Manual submission and receipt timing.

**Expected**  One submission is accepted. A second submission cannot replace it.

**Observed**  The clock retained the first choice and played 120 ticks after receipt.

**Boundary or next check**  This tests the turn clock. A playable local Limit Break and a second observer remain unverified.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 016.30 | Previous | Identify a participant in an ordered turn. |
| 016.31 | Current | Submit that participant’s first decision. |
| 016.32 | Proposed | Try a second submission before the first receipt. |

**Combine with**  [015 · Pressure and the local speed limit](#room-015) · [010 · Ticks, subpixels and input blends](#room-010) · [063 · Contact & rollback](#room-063)

<a id="room-017"></a>

### 017 · Input bursts and the penalty window

**Partial**  `move-input-window` · Floor (3444, 430, 110) · [tutorial-lessons-systems.js L76–79](./tutorial-lessons-systems.js#L76-L79) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L73-L76)

**017.01**  The historical input profile counts changes of discrete input during a penalty window. A macro can produce a short burst that is difficult for a human. Exceeding the profile’s budget delays further admitted input for the window.  [tutorial-lessons-systems.js L77](./tutorial-lessons-systems.js#L77-L77)

**017.02**  A held key and a rapidly changing sequence may reach the same direction at the end of a window. Their change histories explain why their subsequent inputs can be treated differently.  [tutorial-lessons-systems.js L78](./tutorial-lessons-systems.js#L78-L78)

**Try**  Write one held input and one sequence of alternating directions ending on the same key. Count the changes and identify which sequence would exhaust a limited window first.

**Observed in the room**  Use opened Room 017 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/movement-queue.js L7–57](./plate/movement-queue.js#L7-L57) · [plate/plate-movement.js L318–341](./plate/plate-movement.js#L318-L341)

**Change or compare**  Hold a key or issue fresh taps.

**Expected**  Fresh edges and a held action take different paths through admission.

**Observed**  One tap, three taps and a held action produced three distinct distances. An opposed tap plus Right produced X/Z 0.1767578125, 0.1767578125.

**Boundary or next check**  The historical change-penalty window is a design comparison. No penalty threshold was inferred.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 017.30 | Previous | Tap Forward once. |
| 017.31 | Current | Repeat three distinct presses. |
| 017.32 | Proposed | Replace the burst with one uninterrupted hold. |

**Combine with**  [010 · Ticks, subpixels and input blends](#room-010) · [029 · Compose an emote from inputs](#room-029) · [067 · Replays, Rationalizer & leagues](#room-067)

<a id="room-018"></a>

### 018 · Facing, strafing and camera direction

**Component**  `move-strafe` · Floor (3648, 430, 110) · [tutorial-lessons-systems.js L80–82](./tutorial-lessons-systems.js#L80-L82) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L77-L79)

**018.01**  In third person, Gravy can face the camera heading while traveling sideways or backward. Facing describes orientation. The movement vector describes where the center goes. A free camera has its own orientation, so a movement lesson must say which reference frame it uses.  [tutorial-lessons-systems.js L81](./tutorial-lessons-systems.js#L81-L81)

**Try**  Face a doorway in third person. Strafe left, then step backward while keeping the doorway ahead. Rotate the camera a quarter-turn and repeat.

**Observed in the room**  Use opened Room 018 / 91. 1 teaching lines and 2 connected-room actions matched.

**Implementation**  [plate/plate-camera.js L374–397](./plate/plate-camera.js#L374-L397) · [plate/plate-movement.js L254–289](./plate/plate-movement.js#L254-L289) · [plate/plate-runtime.js L1589–1596](./plate/plate-runtime.js#L1589-L1596)

**Change or compare**  Turn the camera basis a quarter-turn before the same 16-tick Forward input.

**Expected**  The motion vector should rotate by the same angle.

**Observed**  X/Z changed from 0, -0.9375 to 0.9375, 0.

**Boundary or next check**  A rendered third-person doorway, strafe and facing still require the screen operator.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 018.30 | Previous | Record the initial heading in a clear area. |
| 018.31 | Current | Move Forward on that heading. |
| 018.32 | Proposed | Rotate the gameplay basis a quarter-turn and repeat. |

**Combine with**  [023 · Tilt and the contact normal](#room-023) · [037 · Follow, orbit and free camera](#room-037)

<a id="room-019"></a>

### 019 · Takeoff and jump power

**Bench**  `move-jump` · Floor (3852, 430, 110) · [tutorial-lessons-systems.js L83–86](./tutorial-lessons-systems.js#L83-L86) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L80-L83)

**019.01**  Jump power changes the initial upward step. Gravity changes the steps that follow. With the same gravity, a stronger takeoff rises farther. With different gravity, matching apex heights can hide different flight times.  [tutorial-lessons-systems.js L84](./tutorial-lessons-systems.js#L84-L84)

**019.02**  Gravy’s story abilities come from exploration. The comparison lane lets a learner study a jump without awarding a story pickup.  [tutorial-lessons-systems.js L85](./tutorial-lessons-systems.js#L85-L85)

**Try**  Leave gravity fixed and change jump power. Compare height and time to apex. Restore jump power before changing gravity.

**Observed in the room**  Use opened Room 019 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/plate-movement.js L933–998](./plate/plate-movement.js#L933-L998) · [plate/plate-movement.js L1264–1288](./plate/plate-movement.js#L1264-L1288) · [plate/tutorial-movement-model.js L34–80](./plate/tutorial-movement-model.js#L34-L80) · [plate/tutorial-movement-model.js L130–201](./plate/tutorial-movement-model.js#L130-L201)

**Change or compare**  Use the station selector and Proposed value.

**Expected**  For the same gravity a higher launch should give more lift.

**Observed**  The table below compares the same input, checks range rejection, applies the trial and reads back all lanes.

**Boundary or next check**  The live sphere moved Y by -12.9375 after two ticks and landed by tick 127. No story skill is granted.

**Same input on three independent bodies**

The marked control opens with this station. Each additional row is selected from that same property list. Each trial begins fresh. Times are simulation samples from zero. Grid positions below use world pixels. A frozen final pose is counted once.

| Step | Field and valid range | Shared input | Previous / Current / Proposed | First measured difference | After Apply |
| --- | --- | --- | --- | --- | --- |
| 019.20 | **Jump power** · 1–450 | From rest, jump once and land. | 108 / 108 / 109 | t6 · y -6.5625 → -6.625 | 108 / 109 / 109 |

**Combine with**  [001 · Three runs, one input](#room-001) · [020 · Gravity fields and void recall](#room-020) · [021 · Slopes, ledges and launches](#room-021)

<a id="room-020"></a>

### 020 · Gravity fields and void recall

**Bench**  `move-gravity` · Floor (4056, 430, 110) · [tutorial-lessons-systems.js L87–90](./tutorial-lessons-systems.js#L87-L90) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L84-L87)

**020.01**  In the starting world the gravity field includes air above and between slabs. Below the field boundary an airborne body carries the motion it already has. A rising body that re-enters the field can slow, reverse, and fall out again.  [tutorial-lessons-systems.js L88](./tutorial-lessons-systems.js#L88-L88)

**020.02**  A movement component requests a heading and speed. A surface or fluid supplies traction. In a vacuum the sphere keeps its horizontal velocity when the controls turn or release. Jump sends it up, and Dive sends it down.  [tutorial-lessons-systems.js L89](./tutorial-lessons-systems.js#L89-L89)

**Try**  In the local courtyard, open Settings, then Movement component. Set Local courtyard gravity fluid to Removed. Run, jump, try a turn, then use Warp to stop in place. Select Present to restore the field.

**Observed in the room**  Use opened Room 020 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/plate-movement.js L33–90](./plate/plate-movement.js#L33-L90) · [plate/plate-runtime.js L1825–1834](./plate/plate-runtime.js#L1825-L1834) · [plate/plate-ui.js L3624–3630](./plate/plate-ui.js#L3624-L3630) · [plate/tutorial-movement-model.js L34–80](./plate/tutorial-movement-model.js#L34-L80) · [plate/tutorial-movement-model.js L130–201](./plate/tutorial-movement-model.js#L130-L201)

**Change or compare**  Use the station selector and Proposed value.

**Expected**  Stronger gravity lowers the jump. Removed courtyard gravity lets a jump become drift.

**Observed**  The table below compares the same input, checks range rejection, applies the trial and reads back all lanes.

**Boundary or next check**  In a separate local World run Warp stopped drift at 405.95947265625, 328.75, 116 with all velocities zero for 20 ticks. Restoring the field landed at 430.

**Same input on three independent bodies**

The marked control opens with this station. Each additional row is selected from that same property list. Each trial begins fresh. Times are simulation samples from zero. Grid positions below use world pixels. A frozen final pose is counted once.

| Step | Field and valid range | Shared input | Previous / Current / Proposed | First measured difference | After Apply |
| --- | --- | --- | --- | --- | --- |
| 020.20 | **Gravity** · 1–100 | From rest, jump once and land. | 3 / 3 / 4 | t6 · y -6.5625 → -6.5 | 3 / 4 / 4 |

**Combine with**  [019 · Takeoff and jump power](#room-019) · [030 · Teleport, Warp and authored seams](#room-030) · [046 · Build and reuse a named piece](#room-046)

<a id="room-021"></a>

### 021 · Slopes, ledges and launches

**Partial**  `move-lip` · Floor (4260, 430, 110) · [tutorial-lessons-systems.js L91–97](./tutorial-lessons-systems.js#L91-L97) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L88-L91)

**021.01**  A slope can change the attempted step or restore ground contact as a sphere meets a rising lip. The design uses separate observations for being near a ledge and still touching support. A lip launch can occur before a fresh story character earns a jump.  [tutorial-lessons-systems.js L92](./tutorial-lessons-systems.js#L92-L92)

**021.02**  The original file-select jump also reads a second press during ascent. The earliest rising frame gives the largest follow-up and the last rising frame gives the smallest.  [tutorial-lessons-systems.js L93](./tutorial-lessons-systems.js#L93-L93)

**021.03**  Exercise 21.1 · After 006, coast on a surveyed board without steering. In the companion script choose MODE 1, 2 or 3, BOARD 003 or 002 and VZ 4096 uphill, −4096 downhill or 0 at rest. Predict the signed Z velocity after one supported tick.  [tutorial-lessons-systems.js L94](./tutorial-lessons-systems.js#L94-L94)

**021.04**  Y increases downward. Round (dx × gradeX + dz × gradeZ) / 4096 and add that signed step to speed once, stopping at zero. An uphill jump uses the negative step for lift. At rest, only the original Clutch roll starts.  [tutorial-lessons-systems.js L95](./tutorial-lessons-systems.js#L95-L95)

**021.05**  At an entry speed of 4096, board 003 gave 3508 uphill and −4684 downhill. Board 002 gave 3219 and −4973. From rest their X, Z steps were (12, −77) and (67, −110). A shared diagonal keeps support. A real uphill rim can renew one jump.  [tutorial-lessons-systems.js L96](./tutorial-lessons-systems.js#L96-L96)

**Try**  Walk off an edge, then repeat at a ramp lip with the same approach. Track the last grounded tick and the first airborne step. For the two surveyed boards use Exercise 21.1 in the engine manual. The ramps here connect the decks.

**Observed in the room**  Use opened Room 021 / 91. 5 teaching lines and 4 connected-room actions matched.

**Implementation**  [plate/plate-movement.js L731–864](./plate/plate-movement.js#L731-L864) · [plate/plate-movement.js L887–932](./plate/plate-movement.js#L887-L932) · [plate/tutorial-rooms.js L39–46](./plate/tutorial-rooms.js#L39-L46) · [tests/plate-movement.test.mjs L45–71](./tests/plate-movement.test.mjs#L45-L71)

**Change or compare**  Forward/back on the west gallery and the six connecting slabs.

**Expected**  The player must reach each deck without a forced jump.

**Observed**  The six midpoint floors were 430, 406, 382, 358, 334, 310. The player crossed all six each way.

**Boundary or next check**  The separate World test reached Gear 4 on north-climb and launched beyond north-launch with negative vertical velocity. It does not measure the tutorial ramp at speed.

**Exercise 21.1 · One signed step on support**

**021.10**  The signed response is preserved for this exercise and its original recordings. Ordinary registered routes use the v14 handling. Start in [006](#room-006) and choose the connected room 021. Read 021.03–05 before running the probe. These two coordinates belong to the original surveyed caps. The tutorial ramps still connect the decks. The native companion test starts each measurement on its own specified support.

**021.11**  Choose `MODE` 1, 2 or 3. Choose `BOARD` 003 at X 166, Z −4544 or 002 at X 121, Z −4040. Use `VZ` 4096 for uphill, −4096 for downhill or 0 for rest. Predict the next signed Z velocity. The default is 2, 003, 4096. Only the script copies the existing plan to set a mode. There is no new in-game selector.

From the patched source root, use a temporary shell. On macOS or Linux run

~~~sh
MODE=2 BOARD=003 VZ=4096 node --test --test-name-pattern="adjust MODE" tests/survey-slope-response.test.mjs
~~~

In Windows Command Prompt run

~~~bat
set "MODE=2"
set "BOARD=003"
set "VZ=4096"
node --test --test-name-pattern="adjust MODE" tests/survey-slope-response.test.mjs
~~~

**021.12**  Compare the previous 4096-unit carry with the current supported step. Then change one parameter and predict the proposed result. Y grows down. Round `(dx × gradeX + dz × gradeZ) / 4096` on the actual face. Apply it once to speed after supported travel with a floor of zero. Uphill subtracts 588 or 877. Downhill adds that amount to speed while travel stays negative Z. The uphill launch uses the same negative vertical term. A stationary roll begins with the existing gravity term alone.

| Board | Uphill signed Z, predicted / observed | Downhill signed Z, predicted / observed | From rest X and Z, predicted / observed |
| --- | --- | --- | --- |
| 003 | 3508 / 3508 | −4684 / −4684 | (12, −77) / (12, −77) |
| 002 | 3219 / 3219 | −4973 / −4973 | (67, −110) / (67, −110) |

All 18 signed Z cases matched. The three mode tests also check neutral X, contact and second tick. The one-tick command prints signed Z only.

**021.13**  Run `node --test tests/survey-slope-response.test.mjs` from a fresh shell. The open uphill rim granted one renewed jump. Reversal and a jump two ticks early earned none. At the shared triangle diagonal speed dropped from 8192 to 6144 with support intact and no renewed jump. At a wall, X remained 40 and X speed became zero. In the air Z remained −4096. All matched.

**021.14**  Compare an input held on a grade with release. A powered blend must retain its commanded gear target. Repeatedly subtracting the prior grade from that request delayed all four World door approaches beyond 180 ticks. Separating the command from measured speed restored the approaches in 113, 93, 89 and 105 ticks for atlas, hall, park and main. Coasting still uses actual speed. A saved pending lip must match the existing face before it can resume.

**Implementation**  [plate/plate-movement.js L413–429](./plate/plate-movement.js#L413-L429) · [plate/plate-movement.js L576–616](./plate/plate-movement.js#L576-L616) · [plate/plate-movement.js L749–808](./plate/plate-movement.js#L749-L808) · [plate/plate-movement.js L1214–1234](./plate/plate-movement.js#L1214-L1234) · [plate/plate-movement.js L1264–1288](./plate/plate-movement.js#L1264-L1288) · [plate/plate-movement.js L1390–1406](./plate/plate-movement.js#L1390-L1406) · [tests/game-entry.test.mjs L413–449](./tests/game-entry.test.mjs#L413-L449) · [plate/attract-bot-state.js L41–83](./plate/attract-bot-state.js#L41-L83) · [plate/attract-bot-state.js L102–114](./plate/attract-bot-state.js#L102-L114).

**Reproduce**  [tests/survey-slope-response.test.mjs L9–32](./tests/survey-slope-response.test.mjs#L9-L32) · [tests/survey-slope-response.test.mjs L35–88](./tests/survey-slope-response.test.mjs#L35-L88) · [tests/survey-slope-response.test.mjs L109–185](./tests/survey-slope-response.test.mjs#L109-L185) · [tests/survey-slope-response.test.mjs L195–249](./tests/survey-slope-response.test.mjs#L195-L249) · [tests/survey-slope-response.test.mjs L276–285](./tests/survey-slope-response.test.mjs#L276-L285) · [tests/native-exact-replay.test.mjs L398–456](./tests/native-exact-replay.test.mjs#L398-L456) · [tests/tutorial-visit.mjs L522–643](./tests/tutorial-visit.mjs#L522-L643). The older test helper at [tests/survey-slope-response.test.mjs L251–274](./tests/survey-slope-response.test.mjs#L251-L274) positions actors directly. The normal entry check and browser walk use the existing room controls and actor.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 021.30 | Previous | Travel upward on a continuous ramp. |
| 021.31 | Current | Cross the same join downhill. |
| 021.32 | Proposed | Compare a detached uphill edge in the separate courtyard case. |

**Combine with**  [019 · Takeoff and jump power](#room-019) · [022 · Dash on the rise and fall](#room-022) · [044 · Place a vertex on an axis or plane](#room-044) · [006 · Brake under opposite input](#room-006)

<a id="room-022"></a>

### 022 · Dash on the rise and fall

**Bench**  `move-dash` · Floor (4464, 430, 110) · [tutorial-lessons-systems.js L98–101](./tutorial-lessons-systems.js#L98-L101) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L92-L95)

**022.01**  The original Gravy demonstration uses the direction of travel at entry. A rising air dash gains forward reach and ends in an upward curl. A descending air dash carries downward motion during its forward phase. Starting near rest makes the delayed upward motion easier to see.  [tutorial-lessons-systems.js L99](./tutorial-lessons-systems.js#L99-L99)

**022.02**  Tangy Tie can glide, dive and bank upward. A shared opening jump can therefore lead into a different trajectory after a character change.  [tutorial-lessons-systems.js L100](./tutorial-lessons-systems.js#L100-L100)

**Try**  From rest in the central opening, tap Dash with no direction. Return to the same point, hold Right and tap Dash. Try the same run nearer the wall and watch where contact cuts it short. On the bench both dashes start on descent. Change Carry descent from 1 to 0 and compare the curl.

**Observed in the room**  Use opened Room 022 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/plate-movement.js L1055–1121](./plate/plate-movement.js#L1055-L1121) · [plate/tutorial-macro.js L38–66](./plate/tutorial-macro.js#L38-L66) · [plate/tutorial-movement-model.js L34–80](./plate/tutorial-movement-model.js#L34-L80) · [plate/tutorial-movement-model.js L130–201](./plate/tutorial-movement-model.js#L130-L201)

**Change or compare**  Use the station selector and Proposed value.

**Expected**  Neutral Dash adds no travel. Directed Dash outpaces Right. Carry changes a falling dash.

**Observed**  The table below compares the same input, checks range rejection, applies the trial and reads back all lanes.

**Boundary or next check**  After 12 ticks the actor moved 0 / 0.60400390625 / 82 pixels for neutral / Right / directed Dash. At the central opening the actor and clear macro both moved 96.265869140625. The bench starts both settings on descent.

**Same input on three independent bodies**

The marked control opens with this station. Each additional row is selected from that same property list. Each trial begins fresh. Times are simulation samples from zero. Grid positions below use world pixels. A frozen final pose is counted once.

| Step | Field and valid range | Shared input | Previous / Current / Proposed | First measured difference | After Apply |
| --- | --- | --- | --- | --- | --- |
| 022.20 | **Carry descent through air dash** · 0–1 | Jump, then dash right on the descent. | 1 / 1 / 0 | t49 · y -111.375 → -112.875 | 1 / 0 / 0 |

**Combine with**  [019 · Takeoff and jump power](#room-019) · [025 · A shared component and earned moves](#room-025) · [029 · Compose an emote from inputs](#room-029)

<a id="room-023"></a>

### 023 · Tilt and the contact normal

**Study**  `move-tilt` · Floor (4668, 430, 110) · [tutorial-lessons-systems.js L102–105](./tutorial-lessons-systems.js#L102-L105) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L96-L99)

**023.01**  A tilted sphere needs a visible orientation cue. Follow a stripe or axis on its surface and compare it with the floor normal. Camera pitch, body tilt and travel direction are three separate quantities.  [tutorial-lessons-systems.js L103](./tutorial-lessons-systems.js#L103-L103)

**023.02**  The architect specifies a basic body tilt control that scripts can extend. An earlier planar collision example uses 15 degrees of tilt. It keeps collision on the current horizontal layer until height crosses a boundary. Camera pitch is independent. The playable Gravy tuning station has no exposed tilt control.  [tutorial-lessons-systems.js L104](./tutorial-lessons-systems.js#L104-L104)

**Try**  Move the Body tilt slider through zero. Track the mark on the sphere while the horizon and the floor normal stay fixed. Then visit the wall room to try attachment.

**Observed in the room**  Use opened Room 023 / 91. 2 teaching lines and 3 connected-room actions matched. Body tilt -15°. Camera level. Contact normal vertical. Diagram only.

**Implementation**  [plate/tutorial-contact.js L41–64](./plate/tutorial-contact.js#L41-L64)

**Change or compare**  Body tilt slider.

**Expected**  The mark moves while the normal stays vertical.

**Observed**  The in-panel controls responded.

**Boundary or next check**  No player movement binding or in-world wall run is demonstrated.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 023.30 | Previous | Keep the diagram body neutral. |
| 023.31 | Current | Adjust Body tilt to −15°. |
| 023.32 | Proposed | Restore neutral and compare the surface normal. |

**Combine with**  [024 · Sticking to a wall and releasing](#room-024) · [018 · Facing, strafing and camera direction](#room-018) · [037 · Follow, orbit and free camera](#room-037)

<a id="room-024"></a>

### 024 · Sticking to a wall and releasing

**Study**  `move-wall` · Floor (4872, 430, 110) · [tutorial-lessons-systems.js L106–109](./tutorial-lessons-systems.js#L106-L109) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L100-L103)

**024.01**  In the architect’s wall-run example, speed on contact becomes a timer. While the timer runs, a Fluid acts toward the wall and against gravity. Friction sets the amount of travel along the surface.  [tutorial-lessons-systems.js L107](./tutorial-lessons-systems.js#L107-L107)

**024.02**  A script can convert the remaining timer to jump power or let it expire. Wall contact alone establishes neither the duration of attachment nor the strength of a release.  [tutorial-lessons-systems.js L108](./tutorial-lessons-systems.js#L108-L108)

**Try**  Choose an incoming speed, make contact, and advance the timer. Release early and read the remaining jump reserve. Repeat at the same speed and let the timer expire.

**Observed in the room**  Use opened Room 024 / 91. 2 teaching lines and 3 connected-room actions matched. Released at 60/100. At zero reserve the diagram disabled Release jump.

**Implementation**  [plate/tutorial-contact.js L65–115](./plate/tutorial-contact.js#L65-L115)

**Change or compare**  Incoming speed, elapsed time, contact, release or expiry.

**Expected**  Early release keeps reserve. Expiry disables release.

**Observed**  The in-panel controls responded.

**Boundary or next check**  No player movement binding or in-world wall run is demonstrated.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 024.30 | Previous | Make contact at the initial speed. |
| 024.31 | Current | Choose Release jump before expiry. |
| 024.32 | Proposed | Use Let timer expire on a fresh contact. |

**Combine with**  [023 · Tilt and the contact normal](#room-023) · [020 · Gravity fields and void recall](#room-020) · [005 · Sliding, traction and braking](#room-005)

<a id="room-025"></a>

### 025 · A shared component and earned moves

**Measured**  `move-cast` · Floor (5076, 430, 110) · [tutorial-lessons-systems.js L110–116](./tutorial-lessons-systems.js#L110-L116) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L104-L107)

**025.01**  World’s Fastest supplies Gravy Guy as a common movement component. Subgame Zero story files track a recruited cast and earned abilities. An imported profile or a tutorial preview can reproduce a move while the original file still has to earn it.  [tutorial-lessons-systems.js L111](./tutorial-lessons-systems.js#L111-L111)

**025.02**  Gravy Guy and Tangy Tie are visual clones with distinct aerial moves. Gravy finishes a rising air dash with a curl. Tangy wears a tie and converts descent to banked lift. Spicy Spy, Dicey Dive and Janky Jai each handle the same route differently.  [tutorial-lessons-systems.js L112](./tutorial-lessons-systems.js#L112-L112)

**025.03**  Exercise 25.1 · Compare the jump in 019 with the dash in 022. On your first flight, try an extra Jump while rising. Land, take off again and try Dash alone, then Right with Dash. What did the first flight change?  [tutorial-lessons-systems.js L113](./tutorial-lessons-systems.js#L113-L113)

**025.04**  In the earned-move test, a successful extra jump stores one puff through landing. A second puff cannot stack. Dash without a direction keeps it. A directed air dash spends it.  [tutorial-lessons-systems.js L114](./tutorial-lessons-systems.js#L114-L114)

**025.05**  Four practice bodies use the stock Gravy plan on this floor. All land and take off together for the second flight. The numbers below come from one directed step. Your own moves and story file stay as they were.  [tutorial-lessons-systems.js L115](./tutorial-lessons-systems.js#L115-L115)

**Try**  Predict how far each body travels on the first step. Go to the last line to check.

**Observed in the room**  Use opened Room 025 / 91. 5 teaching lines and 4 connected-room actions matched.

**Implementation**  [plate/plate-movement.js L943–944](./plate/plate-movement.js#L943-L944) · [plate/plate-movement.js L1077–1088](./plate/plate-movement.js#L1077-L1088) · [plate/plate-movement.js L1278–1288](./plate/plate-movement.js#L1278-L1288) · [plate/tutorial-movement-model.js L226–256](./plate/tutorial-movement-model.js#L226-L256) · [tutorial-panel.js L136–149](./tutorial-panel.js#L136-L149)

**Change or compare**  Separate the direct grant from the optional earned grant. Vary only the earlier successful air jump.

**Expected**  The uncharged earned run stays still on the dash tick. The charged run and both directly granted runs advance together.

**Observed**  At the matched airborne pose the four results were 0 / 0, 8 / 11, 8 / 11 and 8 / 11 for X displacement and ticks remaining.

**Boundary or next check**  The readout appears only on the final built-in lesson line. The test does not alter the player, equipment or story.

**Exercise 25.1 · One earned air dash**

**025.10**  In 025, read through the last line. The Try text now includes the measured displacement and remaining ticks from four native bodies at the same station. Previous line hides the result. Next line returns to it. The player stays put.

| Step | Change one condition | Expected and observed X travel / remaining ticks |
| --- | --- | --- |
| 025.11 | Earned access, no earlier air jump | 0 / 0 |
| 025.12 | Successful air jump, land, jump again and direct the dash | 8 / 11 |
| 025.13 | Direct grant, no earlier air jump | 8 / 11 |
| 025.14 | Direct grant after a prior air jump | 8 / 11 |

**025.15**  In the script keep `airDash:true` and turn on `earnedAirDash:true` only for the earned trial. Repeat a charge, try a neutral press and temporarily disable the ability. None consumed or stacked the single charge. A directed dash spent it once. A fresh flight gave no free second use. Without a successful air jump the earned trial stayed uncharged. Archived World revision 14 and the direct grant retained their ordinary behavior. The readout measures a charge and movement. No new player binding or visual puff is asserted.

**025.16**  In the focused visit, the last line reported 0 / 0, 8 / 11, 8 / 11 and 8 / 11 in that order. These are measured results from the four classroom bodies. The general room walkthrough reads the five lines and follows four links without running the four-body comparison.

**Run**  `node --test tests/move-cast-earned.test.mjs` · [plate/plate-movement.js L943–948](./plate/plate-movement.js#L943-L948) · [plate/plate-movement.js L1077–1095](./plate/plate-movement.js#L1077-L1095) · [plate/plate-movement.js L1280–1298](./plate/plate-movement.js#L1280-L1298) · [plate/tutorial-movement-model.js L226–256](./plate/tutorial-movement-model.js#L226-L256) · [tutorial-panel.js L125–149](./tutorial-panel.js#L125-L149) · [tests/move-cast-earned.test.mjs L12–80](./tests/move-cast-earned.test.mjs#L12-L80) · [tests/tutorial-visit.mjs L566–578](./tests/tutorial-visit.mjs#L566-L578).

| Step | Comparison | Instruction |
| --- | --- | --- |
| 025.30 | Previous | Read direct access without the earlier air jump. |
| 025.31 | Current | Compare uncharged earned access. |
| 025.32 | Proposed | Allow one successful air jump before landing and repeat the comparison. |

**Combine with**  [022 · Dash on the rise and fall](#room-022) · [026 · Spicy Spy and level-specific disguises](#room-026) · [027 · Dicey Dive and the last puff](#room-027) · [028 · Janky Jai gains speed](#room-028)

<a id="room-026"></a>

### 026 · Spicy Spy and level-specific disguises

**Deferred**  `move-spicy` · Floor (5280, 430, 110) · [tutorial-lessons-systems.js L117–120](./tutorial-lessons-systems.js#L117-L120) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L108-L111)

**026.01**  In the original walkthrough the architect compares Spicy Spy’s movement to Spider-Man’s. His named ability is disguise. He can transform into another character after unlocking that disguise for the level. A new level requires its own unlock.  [tutorial-lessons-systems.js L118](./tutorial-lessons-systems.js#L118-L118)

**026.02**  Spicy shares Gravy’s jump and earned ground dash. In the air, hold Dash to cast toward reachable geometry. A successful swing restores a rising jump. Release Dash to carry the tangent velocity. Dive fires a zip. Hold through contact to cling, including on a wall or ceiling, or release before contact to rebound. Jump pushes off a cling. Disguises remain an authored design.  [tutorial-lessons-systems.js L119](./tutorial-lessons-systems.js#L119-L119)

**Try**  Trace a two-level route with the same target character. Mark where acquiring the disguise changes the available route in each level.

**Observed in the room**  Use opened Room 026 / 91. 2 teaching lines and 2 connected-room actions matched.

**Scope**  This room remains part of the route. The activity belongs to a deferred app or service. The verified action here is reading the existing script and returning through its links. No component edit, outside-app result or comparison run was recorded. The shared instructor and navigation are implemented at [tutorial-panel.js L126–172](./tutorial-panel.js#L126-L172) · [tutorial-panel.js L220–264](./tutorial-panel.js#L220-L264).

**Combine with**  [025 · A shared component and earned moves](#room-025) · [029 · Compose an emote from inputs](#room-029)

<a id="room-027"></a>

### 027 · Dicey Dive and the last puff

**Deferred**  `move-dicey` · Floor (5484, 430, 110) · [tutorial-lessons-systems.js L121–124](./tutorial-lessons-systems.js#L121-L124) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L112-L115)

**027.01**  Dicey carries forward momentum through repeated air jumps with a little drag. Count the puffs. The final one commits Dicey to a dive until landing. Distinct movement pickups increase the available puffs in the story implementation.  [tutorial-lessons-systems.js L122](./tutorial-lessons-systems.js#L122-L122)

**027.02**  The original walkthrough also describes splash damage at impact. The charge counts in the walkthrough are examples. The current story uses a provisional charge schedule.  [tutorial-lessons-systems.js L123](./tutorial-lessons-systems.js#L123-L123)

**Try**  Use one fewer puff than the available count on the first run. Spend the last one on the second and compare control before landing.

**Observed in the room**  Use opened Room 027 / 91. 2 teaching lines and 3 connected-room actions matched.

**Scope**  This room remains part of the route. The activity belongs to a deferred app or service. The verified action here is reading the existing script and returning through its links. No component edit, outside-app result or comparison run was recorded. The shared instructor and navigation are implemented at [tutorial-panel.js L126–172](./tutorial-panel.js#L126-L172) · [tutorial-panel.js L220–264](./tutorial-panel.js#L220-L264).

**Combine with**  [025 · A shared component and earned moves](#room-025) · [019 · Takeoff and jump power](#room-019) · [022 · Dash on the rise and fall](#room-022)

<a id="room-028"></a>

### 028 · Janky Jai gains speed

**Deferred**  `move-janky` · Floor (5688, 430, 110) · [tutorial-lessons-systems.js L125–128](./tutorial-lessons-systems.js#L125-L128) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L116-L119)

**028.01**  Janky’s active movement centers on jumping and holding a fast line. In the follow-up to the original walkthrough, the architect clarified that Janky gets progressively faster. The later design ties this increase to ability pickups.  [tutorial-lessons-systems.js L126](./tutorial-lessons-systems.js#L126-L126)

**028.02**  The story implementation increases pace with distinct movement pickups. A short runway, a precisely timed lip and a wall contact change which jumps can be connected at that pace.  [tutorial-lessons-systems.js L127](./tutorial-lessons-systems.js#L127-L127)

**Try**  Run the same approach before and after a movement pickup. Compare the distance covered before the jump and the landing point at the same jump tick.

**Observed in the room**  Use opened Room 028 / 91. 2 teaching lines and 3 connected-room actions matched.

**Scope**  This room remains part of the route. The activity belongs to a deferred app or service. The verified action here is reading the existing script and returning through its links. No component edit, outside-app result or comparison run was recorded. The shared instructor and navigation are implemented at [tutorial-panel.js L126–172](./tutorial-panel.js#L126-L172) · [tutorial-panel.js L220–264](./tutorial-panel.js#L220-L264).

**Combine with**  [025 · A shared component and earned moves](#room-025) · [021 · Slopes, ledges and launches](#room-021) · [002 · Acceleration and maximum speed](#room-002)

<a id="room-029"></a>

### 029 · Compose an emote from inputs

**Measured**  `move-macros` · Floor (5892, 430, 110) · [tutorial-lessons-systems.js L129–132](./tutorial-lessons-systems.js#L129-L132) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L120-L123)

**029.01**  A macro replays a timed sequence against Gravy Guy’s ordinary controls. A short step left, a pause, and a step back can express an emote. Keeping the starting pose, input timings and movement profile together makes it repeatable.  [tutorial-lessons-systems.js L130](./tutorial-lessons-systems.js#L130-L130)

**029.02**  In an earlier example a wall crossing picks a sequence suited to the approach angle, checks whether the crossing succeeded, and rolls back on failure. A custom teleport script can instead change position directly. Bot lesson text can be reused independently of the sequence that illustrates it.  [tutorial-lessons-systems.js L131](./tutorial-lessons-systems.js#L131-L131)

**Try**  Run the practice double’s step, pause, step and hop. Change the length of the pause and replay from the same start. Replace the hop with a directed teleport and compare the path.

**Observed in the room**  Use opened Room 029 / 91. 2 teaching lines and 3 connected-room actions matched. The practice double rejected 361 ticks. A 14-tick pause produced a 158-tick tape.

**Implementation**  [plate/tutorial-macro.js L23–66](./plate/tutorial-macro.js#L23-L66) · [plate/tutorial-macro.js L105–172](./plate/tutorial-macro.js#L105-L172)

**Change or compare**  Choose actions and whole durations of 1–360 ticks per step.

**Expected**  Only a valid sequence can replay from the practice origin.

**Observed**  Neutral Dash on clear ground moved zero. A directed burst moved 96.265869140625 pixels after 12 ticks.

**Boundary or next check**  Live room walls can shorten travel. This isolated practice tape is separate from a saved production recording.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 029.30 | Previous | Run the original timed practice tape. |
| 029.31 | Current | Change the pause to 14 ticks. |
| 029.32 | Proposed | Try a 361-tick pause and inspect Replay availability. |

**Combine with**  [030 · Teleport, Warp and authored seams](#room-030) · [010 · Ticks, subpixels and input blends](#room-010) · [082 · Teach a script](#room-082)

<a id="room-030"></a>

### 030 · Teleport, Warp and authored seams

**Bench**  `move-teleport` · Floor (6096, 430, 110) · [tutorial-lessons-systems.js L133–136](./tutorial-lessons-systems.js#L133-L136) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L124-L127)

**030.01**  Teleport changes position in a single operation. A portal names a destination. An authored seam uses a crossing condition to join spaces that may be far apart. A void recall uses a recent local pose and clears drift.  [tutorial-lessons-systems.js L134](./tutorial-lessons-systems.js#L134-L134)

**030.02**  A jump or dash has intermediate motion that can meet obstacles. A teleport script needs an explicit landing pose and a rule for motion after arrival.  [tutorial-lessons-systems.js L135](./tutorial-lessons-systems.js#L135-L135)

**Try**  Change Teleport distance from 96 to 97. The clear bench compares a single directed step. In the local courtyard with the gravity fluid removed, jump and try Warp while drifting. Check that you stop in place. Restore the fluid using Room 020.

**Observed in the room**  Use opened Room 030 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/plate-movement.js L45–90](./plate/plate-movement.js#L45-L90) · [plate/plate-movement.js L218–224](./plate/plate-movement.js#L218-L224) · [plate/tutorial-movement-model.js L34–80](./plate/tutorial-movement-model.js#L34-L80) · [plate/tutorial-movement-model.js L130–201](./plate/tutorial-movement-model.js#L130-L201)

**Change or compare**  Use the station selector and Proposed value.

**Expected**  A clear blink changes the endpoint immediately. In gravity-free drift Warp stops in place.

**Observed**  The table below compares the same input, checks range rejection, applies the trial and reads back all lanes.

**Boundary or next check**  Collision can shorten a regular blink. A void recall and a cabinet gate use different conditions.

**Same input on three independent bodies**

The marked control opens with this station. Each additional row is selected from that same property list. Each trial begins fresh. Times are simulation samples from zero. Grid positions below use world pixels. A frozen final pose is counted once.

| Step | Field and valid range | Shared input | Previous / Current / Proposed | First measured difference | After Apply |
| --- | --- | --- | --- | --- | --- |
| 030.20 | **Teleport distance** · 16–160 | Teleport right once. | 96 / 96 / 97 | t9 · x 96 → 97 | 96 / 97 / 97 |

**Combine with**  [020 · Gravity fields and void recall](#room-020) · [029 · Compose an emote from inputs](#room-029) · [048 · Chunks, seams and complete geometry](#room-048)

<a id="room-031"></a>

### 031 · Conditional actions and reverse rollback

**Component**  `move-conditions` · Floor (6300, 430, 110) · [tutorial-lessons-systems.js L137–140](./tutorial-lessons-systems.js#L137-L140) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L128-L131)

**031.01**  The historical reverse-rollback example registers a landing action while the sphere is falling. When a qualifying landing occurs, the previously registered action can execute even if the player sees that contact later.  [tutorial-lessons-systems.js L138](./tutorial-lessons-systems.js#L138-L138)

**031.02**  A replay needs the tick when the condition was registered and the tick when it became true. These establish the order even on a display that skipped the contact frame.  [tutorial-lessons-systems.js L139](./tutorial-lessons-systems.js#L139-L139)

**Try**  Write a falling tick, a registration tick and a landing tick in order. What changes if registration happens after landing? In local World play, open Saved work → MAX Studio → Flight. Record a 12-tick Rise and choose Finish recording and Save flight. Save two more flights, one moving left and one moving right. Reopen the rise flight and choose Inspect map → Use sphere rise → Procedure. Enter 61. Choose the left flight for Then play and the right flight for Otherwise play. Choose Run procedure. Repeat with 60 from the same origin. Rise measures 60, so the first run turns left and equality sends the second run right. Back leaves the practice flight and restores the parked body.

**Observed in the room**  Use opened Room 031 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/plate-runtime.js L1508–1530](./plate/plate-runtime.js#L1508-L1530) · [plate/plate-runtime.js L1604–1611](./plate/plate-runtime.js#L1604-L1611) · [plate/native-exact-replay.js L108–144](./plate/native-exact-replay.js#L108-L144) · [plate/native-movement-trials.js L83–122](./plate/native-movement-trials.js#L83-L122) · [plate/strawman-turn.js L3–50](./plate/strawman-turn.js#L3-L50) · [tests/tutorial-experiments.mjs L354–394](./tests/tutorial-experiments.mjs#L354-L394) · [tests/native-movement-trials.test.mjs L64–111](./tests/native-movement-trials.test.mjs#L64-L111)

**Change or compare**  In World, jump once. Compare the falling tick and the landing event for the same input under Gravy, Spring and the Room 001 Jump power proposal. For the separate turn rule choose Right, Reverse on landing and Stop on contact.

**Expected**  The original and untouched Gravy should land together. Direction reverses on the landing flag. Contact Stop overrides a simultaneous landing.

**Observed**  On a 107-tick recording, descent began at tick 37. Original, Gravy, Spring and the unapplied Jump power 120 trial landed at ticks 71, 71, 78, 79. The native input decisions were continue → reverse → stop. The recording and live body were unchanged.

**Boundary or next check**  The input choices were checked separately from the jump. A condition first recorded after tick 71 misses that landing without a rewind. No retroactive execution was established. The related Studio threshold exercise is deferred.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 031.30 | Previous | Record the first falling tick. |
| 031.31 | Current | Read the landing tick from the same recording. |
| 031.32 | Proposed | Evaluate a stop-on-contact rule together with a landing reversal. |

**Combine with**  [010 · Ticks, subpixels and input blends](#room-010) · [021 · Slopes, ledges and launches](#room-021) · [067 · Replays, Rationalizer & leagues](#room-067)

## Camera & rendering

<a id="room-032"></a>

### 032 · Three distance bands

**Companion check**  `render-bands` · Floor (180, 430, 342) · [tutorial-lessons-systems.js L142–146](./tutorial-lessons-systems.js#L142-L146) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L133-L136)

**032.01**  Use one landmark and walk away from it. In the near band its pixels read large. Across the middle band the renderer increases sampling with distance to maintain screen detail as the landmark shrinks. This is the highest-fidelity part of the view.  [tutorial-lessons-systems.js L143](./tutorial-lessons-systems.js#L143-L143)

**032.02**  The middle band is the donut. Beyond it, the outer sphere can show a panorama from an earlier capture. A sharper snapshot can still be older: resolution is how much detail it holds, and refresh is how long it waits for a new capture.  [tutorial-lessons-systems.js L144](./tutorial-lessons-systems.js#L144-L144)

**032.03**  Watch a resident leave the near band and come back. The engine can keep the same resident in the distant selection without holding a nearby interaction slot. Check identity on the way back as well as on the way out.  [tutorial-lessons-systems.js L145](./tutorial-lessons-systems.js#L145-L145)

**Try**  Pick one cabinet edge. Keep Gravy still and switch between first and third person: notice what changes on screen while the minimap locator stays put. Now keep that view and walk away from the edge. Compare the near pixels with the live donut, then use a moving landmark to spot an outer snapshot that updates in steps. Return to the same edge and compare the silhouette.

**Observed in the room**  Use opened Room 032 / 91. 3 teaching lines and 4 connected-room actions matched.

**Implementation**  [plate/object-lod.js L3–17](./plate/object-lod.js#L3-L17) · [plate/far-panorama.js L110–135](./plate/far-panorama.js#L110-L135) · [tests/far-shell-motion.test.mjs L10](./tests/far-shell-motion.test.mjs#L10-L10)

**Change or compare**  Observer distance, detail limit and sampling density.

**Expected**  A detailed object, middle band and retained far image have different update costs.

**Observed**  The far-shell case checks that the sampling requirement is met before a complete band consumes the target.

**Boundary or next check**  Visible transitions and apparent sharpness at one cabinet still need a camera pass.

**One resident across the bands**

**032.10**  In local World, hold the observer still and follow one resident. For a reproducible comparison use `node --test tests/tutorial-32-38-resident.test.mjs`. The witness uses seed 318 and B0912. The level part of the route starts at (32593, 234, 2177). Check the scheduled position independently of any screen dot.

**032.11**  Read the rows top to bottom. The expected count is one per sample, in both the selected roster and the presented pose. The older counts come from the renderer owner. The preserved checkpoint also failed locally at tick 87529. The integrated source test measured the revised rows here.

| Tick | X, Y, Z | Range and band | Previous → current count | Projected width |
| --- | --- | --- | --- | --- |
| 64712 | 24360, 234, 1888 | 8.409 m close | 1 → 1 | 88.259 px |
| 65076 | 23995, 234, 1876 | 18.849 m donut | 1 → 1 | 34.366 px |
| 87529 | 1500, 234, 1086 | 793.793 m outer | 0 → 1 | 0.889 px, assigned 2 px |
| 111599 | 23995, 234, 1876 | 18.849 m donut | 0 → 1 | 34.366 px |
| 111963 | 24360, 234, 1888 | 8.409 m close | 0 → 1 | 88.259 px |

**032.12**  Compare the outbound and return coordinates. The actor and cockpit stayed fixed. The same identifier stayed in the selected poses. A reserved direction helps the returning resident get the next free local place. For the full-roster limit see [056](#room-056). For display limits see [038](#room-038).

**032.13 · Straight edges in Follow**  Enter a fresh local World through Free spawn. Leave the camera in its ordinary third-person position at 100%. Stand at (506, −318.970703125, −6531). Look for the green edge over the cabinets. Under Holographic view → View, choose Minimap dock and then World only. Watch the same edge without steering, zooming or moving the actor.

**032.14**  In the source test, use the existing vertices 277 and 278 of the Super S9 tee. At 945 × 1864 the WebGL camera stayed at 58°. Before correction the outer shell replaced the tee. Six cube submissions produced a 12.664 px bend. Ordinary Follow now selects the original tee with zero cube submissions and less than 0.00000001 px deviation before GPU submission. Both camera matrices matched exactly. The separate native Canvas check at 52° gave a 6.5 px midpoint error before and zero after.

**032.15**  Select the dock. The native pin check still painted 140 items on 78 × 39 pixels and the RGBA digest was identical. In touch-emulated Chromium the actual pane was 95 × 186. The entire dock screenshot on `813d72888466` and `ba2fde74a368` matched byte for byte. Return to World only. The player stayed on the same point.

**032.16 · Browser limit**  At X 300, 386, 472, 558 and 644 the ordinary browser view changed from green rows 678, 688, 697, 708, 719 to 684, 693, 702, 711, 720. The midpoint moved from 1.5 px above the straight line to that line. At four outer comparison columns (50, 261, 683 and 894) the expected edge was obscured by dark blue in the revised browser view. The wider source result does not establish full browser visibility. Inspect the actual before and after images in the handoff. The reported phone pose, physical screen and GPU remain unverified.

**032.17**  Repeat the ordinary Follow check with an attached eye, first person, a scope, comparison or a selected map. These retain the previous selection. Pullback below 100% keeps its earlier Follow, Wide and Close rule. Vehicle lenses have one exception in 032.18. The earlier eleven checks covered ordinary Follow. Original geometry can increase drawing work. No frame-rate claim follows.

**032.18 · Before choosing View Car**  With a fresh stationary car input in World, leave the shortcut visible. Check that the display still reads `backup-strats` and the driving camera is unset. Choose View Car · LA VT once. Stay on foot in upper Follow. The display should now read `la-cabinet` over the same World. The resident is at (260, 430, −60), the car at (308, 430, −60). Both builds made this one transition. A phone image with the shortcut still showing cannot establish the later view.

**032.19 · Check the shelf beside the cabinet**  Keep the lens fixed. The cache looks from the resident while the camera follows the car. A clipped face can put the shelf edge in front of the cabinet. Keep shelf face 2 and basin face 1 on their surveyed planes. In stationary Canvas at 52°, the old tan-to-green edge appeared at five columns (261, 277, 301, 328, 373) on `01518d837c6c`. All five pairs disappeared on `4e5898dd1775`. The cache remained active with 29,843 far triangles, down from 29,907. Both matrices and all 9,200 sampled car-color pixels matched. The private offline exercise paced browser frames. Both captures showed movement paused under rendering pressure. Physical phone behavior and motion remain open.

**032.20 · Restore the upper view**  Run `node --test --test-name-pattern="032 · View Car" tests/tutorial-032-donut-follow.mjs`. In the 58° check before GPU submission, inspect the two original triangles in upper Follow, with the dock selected, then back in upper Follow. Expect both → neither → both in the local stone batches. Observed 34,868 → 34,932 → 34,868 far triangles and three cache generations with the same camera matrices. Clearing the driving camera restored the World display. This checks selection and return. Dock pixels and device GPU output need separate observation.

**Follow references**  [plate/sky-tiles.js L350–364](./plate/sky-tiles.js#L350-L364) · [plate/sky-tiles.js L380–387](./plate/sky-tiles.js#L380-L387) · [plate/sky-tiles.js L463–474](./plate/sky-tiles.js#L463-L474) · [plate/sky-tiles.js L497–504](./plate/sky-tiles.js#L497-L504) · [plate/sky-tiles.js L511–534](./plate/sky-tiles.js#L511-L534) · [plate/sky-tiles.js L599–604](./plate/sky-tiles.js#L599-L604) · [plate/plate-render.js L1717–1721](./plate/plate-render.js#L1717-L1721) · [plate/render-fallback.js L1426–1430](./plate/render-fallback.js#L1426-L1430) · [plate/recovered-terrain.js L65–94](./plate/recovered-terrain.js#L65-L94) · [plate/plate-ui.js L4846–4853](./plate/plate-ui.js#L4846-L4853) · [plate/plate-ui.js L5023–5027](./plate/plate-ui.js#L5023-L5027) · [tests/tutorial-032-donut-follow.mjs L45–101](./tests/tutorial-032-donut-follow.mjs#L45-L101) · [tests/tutorial-032-donut-follow.mjs L103–112](./tests/tutorial-032-donut-follow.mjs#L103-L112).

**View Car references**  [plate/live-car.js L236–272](./plate/live-car.js#L236-L272) · [plate/plate-ui.js L5159–5162](./plate/plate-ui.js#L5159-L5162) · [plate/plate-ui.js L994–998](./plate/plate-ui.js#L994-L998) · [plate/plate-ui.js L928–955](./plate/plate-ui.js#L928-L955) · [plate/la-cabinet.js L11–53](./plate/la-cabinet.js#L11-L53) · [tests/tutorial-032-donut-follow.mjs L114–137](./tests/tutorial-032-donut-follow.mjs#L114-L137) · [tests/tutorial-032-donut-follow.mjs L138–169](./tests/tutorial-032-donut-follow.mjs#L138-L169) · [tests/tutorial-032-donut-follow.mjs L170–183](./tests/tutorial-032-donut-follow.mjs#L170-L183).

**Inspect**  [plate/bot-dining.js L123–252](./plate/bot-dining.js#L123-L252) · [plate/sandbox-population.js L14–18](./plate/sandbox-population.js#L14-L18) · [plate/sandbox-population.js L441–517](./plate/sandbox-population.js#L441-L517) · [plate/sandbox-population.js L518–557](./plate/sandbox-population.js#L518-L557) · [plate/world-play.js L1481–1491](./plate/world-play.js#L1481-L1491) · [tests/tutorial-32-38-resident.test.mjs L21–33](./tests/tutorial-32-38-resident.test.mjs#L21-L33) · [tests/tutorial-32-38-resident.test.mjs L91–168](./tests/tutorial-32-38-resident.test.mjs#L91-L168).

| Step | Comparison | Instruction |
| --- | --- | --- |
| 032.30 | Previous | Inspect the closest complete capture. |
| 032.31 | Current | Reduce sampling until the candidate band is insufficient. |
| 032.32 | Proposed | Restore sufficient coverage and compare the accepted band. |

**Combine with**  [034 · An object keeps its pixel grid](#room-034) · [038 · Far snapshots and refresh](#room-038) · [035 · What is culled, and from where?](#room-035) · [037 · Follow, orbit and free camera](#room-037)

<a id="room-033"></a>

### 033 · Read the sphere inside the minimap

**Partial**  `render-minimap` · Floor (384, 430, 342) · [tutorial-lessons-systems.js L147–151](./tutorial-lessons-systems.js#L147-L151) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L137-L140)

**033.01**  The minimap projects the nearby scene around the avatar. The detailed sphere belongs inside the map frame. In the main view a low-detail, transparent body indicator preserves the apparent size of the player.  [tutorial-lessons-systems.js L148](./tutorial-lessons-systems.js#L148-L148)

**033.02**  Look along the lower border while tilting the camera. The frame, backing and terrain should read as one instrument all the way to the edge. The view into open space below is a useful place to spot a gap.  [tutorial-lessons-systems.js L149](./tutorial-lessons-systems.js#L149-L149)

**033.03**  In local World, open Holographic view if available. Choose Minimap dock. Hologram size changes the space taken by the pane. Keep the camera still and compare the same landmark relative to the sphere.  [tutorial-lessons-systems.js L150](./tutorial-lessons-systems.js#L150-L150)

**Try**  Change pitch and compare the sphere with the frame. Change Hologram size by one step, then restore it. With Holographic view available in local World, choose Minimap pins → Place directional pin. Disable pin, then Enable pin. Try Use 360° view from the same spot. Delete only your practice pin.

**Observed in the room**  Use opened Room 033 / 91. 3 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/plate-ui.js L3172](./plate/plate-ui.js#L3172-L3172) · [plate/minimap-pin-controls.js L99–162](./plate/minimap-pin-controls.js#L99-L162) · [plate/minimap-pins.js L63–118](./plate/minimap-pins.js#L63-L118)

**Change or compare**  Choose a local directional pin, its enabled state and its view type.

**Expected**  The same pin should toggle, become panoramic and then be removed without moving the player.

**Observed**  Place directional pin → directional on. Disable pin → directional off. Enable pin → directional on. Use 360° view → point on. Delete pin → empty.

**Boundary or next check**  The fixture verified stored pin state. The Chromium pass checked the actual menu and the restored pane. Independent survey magnification is still unresolved. Frame edges during tilt and pitch changes still need inspection.

**Size and projection**

**033.10**  Start with one pane in Holographic view → Minimap dock. Remember Hologram size. Change it once and restore it through the same menu. At 800 × 600, Small → Medium → Small gave 80 × 60, 120 × 90 and 80 × 60 on screen. All 4,800 restored pixels matched the first pane. The character stayed at (506, −318.970703125, −6531). Keep V for cycling views and leave world zoom alone.

**033.11**  The compact-view test held the lens, sphere and local triangle fixed while supplying legacy scales 1, 0.55 and 1.75. All three had the same center, radius and normalized terrain edge. The recovered [single survey control](https://github.com/phairo-enterprises/bus/blob/f65889665ddbfe71a728bb617144e735c9ec445e/plate/map-zoom-controls.js#L54-L158) had a separate lock, magnifier and pan rail. Here slot 0 owns the original canvas. Its perspective dock has no equivalent to the [projected physical socket](https://github.com/phairo-enterprises/bus/blob/f65889665ddbfe71a728bb617144e735c9ec445e/plate/blind-spot-projector.js#L16-L39). The [old surface](https://github.com/phairo-enterprises/bus/blob/f65889665ddbfe71a728bb617144e735c9ec445e/plate/observation-map.js#L195-L196) would hide. The remaining decision is where the unlock spot and portrait rail attach to today’s single primary pane. No control was invented. Independent 1× → 2× → 1× remains open.

**033.12**  Hold the World lens and V binding fixed. Check the first pane in both display paths at [plate/observation-map.js L44–56](./plate/observation-map.js#L44-L56) · [plate/observation-map.js L68–89](./plate/observation-map.js#L68-L89) · [plate/plate-ui.js L3151–3172](./plate/plate-ui.js#L3151-L3172) · [plate/plate-ui.js L4918–4954](./plate/plate-ui.js#L4918-L4954) · [plate/plate-fields.js L320–325](./plate/plate-fields.js#L320-L325) · [plate/render-fallback.js L1945–1949](./plate/render-fallback.js#L1945-L1949) · [tests/holographic-view.test.mjs L443–472](./tests/holographic-view.test.mjs#L443-L472).

**Practice pin**  In an isolated profile, choose Holographic view → Minimap pins → Place directional pin. Disable, enable and choose Use 360° view. In Chromium the action changed to Use directional view. Delete only the pin you created. After deletion the 80 × 60 pane again matched its original image. View → World only hid the pane.

**Inspect**  [plate/minimap-pin-controls.js L104–158](./plate/minimap-pin-controls.js#L104-L158) · [plate/plate-ui.js L3151–3172](./plate/plate-ui.js#L3151-L3172) · [plate/plate-ui.js L4135–4138](./plate/plate-ui.js#L4135-L4138) · [plate/plate-ui.js L4530–4571](./plate/plate-ui.js#L4530-L4571) · [plate/plate-ui.js L4939–4958](./plate/plate-ui.js#L4939-L4958) · [plate/observation-map.js L68–85](./plate/observation-map.js#L68-L85) · [plate/pin-map-frame.js L37–60](./plate/pin-map-frame.js#L37-L60) · [plate/pin-map-frame.js L134–144](./plate/pin-map-frame.js#L134-L144) · [tests/holographic-view.test.mjs L443–472](./tests/holographic-view.test.mjs#L443-L472).

| Step | Comparison | Instruction |
| --- | --- | --- |
| 033.30 | Previous | Place a directional pin. |
| 033.31 | Current | Disable the pin and inspect its retained position. |
| 033.32 | Proposed | Enable it and change to 360° view before deleting it. |

**Combine with**  [037 · Follow, orbit and free camera](#room-037) · [036 · View, Sense and projection](#room-036) · [039 · The Tesseract palette](#room-039)

<a id="room-034"></a>

### 034 · An object keeps its pixel grid

**Component**  `render-pixels` · Floor (588, 430, 342) · [tutorial-lessons-systems.js L152–155](./tutorial-lessons-systems.js#L152-L155) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L141-L144)

**034.01**  Inside the Center, moving objects and the default camera advance in whole world pixels. Simulation positions retain the fraction until the next crossing.  [tutorial-lessons-systems.js L153](./tutorial-lessons-systems.js#L153-L153)

**034.02**  Watch a single painted edge while orbiting. A stable edge follows the object’s grid. A screen-wide mosaic would slide over the paint as the camera moves.  [tutorial-lessons-systems.js L154](./tutorial-lessons-systems.js#L154-L154)

**Try**  Approach a painted edge slowly. Compare the last few steps with Camera smoothing off and on.

**Observed in the room**  Use opened Room 034 / 91. 2 teaching lines and 2 connected-room actions matched.

**Implementation**  [plate/plate-camera.js L4–19](./plate/plate-camera.js#L4-L19) · [plate/pixel-surface.js L104–117](./plate/pixel-surface.js#L104-L117)

**Change or compare**  Choose a subpixel body position and the view that receives the residual camera offset.

**Expected**  The visible body snaps down per axis and the following lens receives the remainder.

**Observed**  Position 1.25, 12.5, −0.25 mapped to 1, 12, -1. Lens delta 0.25, -0.5, 0.75. The source pose was unchanged.

**Boundary or next check**  The negative Z check catches truncation toward zero. Pixel sharpness remains a physical observation.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 034.30 | Previous | Record the unsnapped negative Z coordinate. |
| 034.31 | Current | Read the pixel pose. |
| 034.32 | Proposed | Add the camera residual and compare the original coordinate. |

**Combine with**  [032 · Three distance bands](#room-032) · [010 · Ticks, subpixels and input blends](#room-010)

<a id="room-035"></a>

### 035 · What is culled, and from where?

**Component**  `render-culling` · Floor (792, 430, 342) · [tutorial-lessons-systems.js L156–159](./tutorial-lessons-systems.js#L156-L159) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L145-L148)

**035.01**  A change of follow distance moves the camera. A draw-distance control changes where a rendering band ends. Directional culling can hide a surface from the main view while the nearby overview still depicts its location.  [tutorial-lessons-systems.js L157](./tutorial-lessons-systems.js#L157-L157)

**035.02**  Use an object on the border so a step across it changes a single condition. A large object can cross the border before its center does.  [tutorial-lessons-systems.js L158](./tutorial-lessons-systems.js#L158-L158)

**Try**  Leave the avatar beside a cabinet. Turn the view, adjust camera distance, then walk across the field border. Identify which operation changed the camera, the observation direction and the distance band.

**Observed in the room**  Use opened Room 035 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/avatar-vision.js L8–19](./plate/avatar-vision.js#L8-L19) · [plate/vision-volume.js L304–327](./plate/vision-volume.js#L304-L327)

**Change or compare**  Observer range and half angle.

**Expected**  An in-range front target passes while a target behind a directional observer fails.

**Observed**  At a range of five metres, the front sample returned five and the rear sample was outside. A four-metre limit rejected even the turned observer.

**Boundary or next check**  Distance and bearing are verified here. A whole scene can include other observers and occlusion.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 035.30 | Previous | Inspect a point five metres ahead. |
| 035.31 | Current | Keep its distance and place it behind the observer. |
| 035.32 | Proposed | Reduce the limit to four metres and face it again. |

**Combine with**  [036 · View, Sense and projection](#room-036) · [037 · Follow, orbit and free camera](#room-037) · [032 · Three distance bands](#room-032)

<a id="room-036"></a>

### 036 · View, Sense and projection

**Partial**  `render-view-sense` · Floor (996, 430, 342) · [tutorial-lessons-systems.js L160–163](./tutorial-lessons-systems.js#L160-L163) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L149-L152)

**036.01**  The original two-pass renderer discovers information from the avatar, then projects it from the selected camera. View is the forward observation. Sense samples the surrounding area more slowly. The full terrain map serves a separate navigation purpose.  [tutorial-lessons-systems.js L161](./tutorial-lessons-systems.js#L161-L161)

**036.02**  Changing perspective can expose a gap in what has been observed. The design allows a separate observation feed to contribute missing information.  [tutorial-lessons-systems.js L162](./tutorial-lessons-systems.js#L162-L162)

**Try**  Place an unseen object behind an avatar in a sketch. Move only the camera, then turn the avatar. Mark the first step that can observe the object.

**Observed in the room**  Use opened Room 036 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/avatar-vision.js L8–19](./plate/avatar-vision.js#L8-L19)

**Change or compare**  Test a rear point with directional and panoramic observers.

**Expected**  The rear point can become observable without moving it.

**Observed**  A half angle of π admitted the rear point at 5 metres. A directional observer excluded it.

**Boundary or next check**  This covers the observer rule only. It cannot establish the entire two-pass design.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 036.30 | Previous | Keep the rear target and the body stationary. |
| 036.31 | Current | Test a directional observer. |
| 036.32 | Proposed | Open the half angle to π and compare the result. |

**Combine with**  [037 · Follow, orbit and free camera](#room-037) · [033 · Read the sphere inside the minimap](#room-033) · [040 · Retained light and visible surfaces](#room-040)

<a id="room-037"></a>

### 037 · Follow, orbit and free camera

**Companion check**  `render-camera` · Floor (1200, 430, 342) · [tutorial-lessons-systems.js L164–168](./tutorial-lessons-systems.js#L164-L168) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L153-L156)

**037.01**  A camera has a position, heading and pitch. A third-person camera can orbit around an avatar. A free camera can move its own center. Neither operation by itself moves the avatar or changes its collision body.  [tutorial-lessons-systems.js L165](./tutorial-lessons-systems.js#L165-L165)

**037.02**  A camera-facing strafe still points the body forward. Independent pointer, look and targeting controls let a player select a cabinet without converting a menu action into a movement input.  [tutorial-lessons-systems.js L166](./tutorial-lessons-systems.js#L166-L166)

**037.03**  In third person, tap Jump once with the view fixed. Watch a floor edge move down the screen on ascent and return on landing. In Free camera, rise above the same edge. This time the sphere should stay on the ground.  [tutorial-lessons-systems.js L167](./tutorial-lessons-systems.js#L167-L167)

**Try**  Keep Gravy stationary. Pull back, orbit and change pitch. Watch a floor landmark and the minimap locator to distinguish the camera movement from a change in world position.

**Observed in the room**  Use opened Room 037 / 91. 3 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/plate-camera.js L193–240](./plate/plate-camera.js#L193-L240) · [plate/plate-camera.js L374–397](./plate/plate-camera.js#L374-L397) · [plate/observation-camera.js L148–176](./plate/observation-camera.js#L148-L176) · [tests/camera-orbit.test.mjs L22](./tests/camera-orbit.test.mjs#L22-L22)

**Change or compare**  Follow orientation, free observer and pitch.

**Expected**  The lens can cross each pole without reversing a ground strafe.

**Observed**  The orbit case crosses both poles with a continuous heading. Room 018 measured the change of movement basis.

**Boundary or next check**  The actual ground landmark and perceived motion require a physical view.

**Jump or move the eye**

**037.10**  In [019](#room-019) leave jump power at stock. In this room use Third person, 100%, Elevated follow, Standard height and whole pixels. Close the lesson and tap Space once. The expected downward-positive feet coordinate at tick n is `430 + 3n(n − 71) / 32` until landing. The two native camera paths matched the prediction.

| Tick | Feet Y, expected and observed | Whole-pixel WebGL lens Y | Whole-pixel Canvas lens Y |
| --- | --- | --- | --- |
| 0 | 430 | −355.728097 | −344.254240 |
| 18 | 340.5625 | −265.728097 | −254.254240 |
| 36 | 311.875 | −236.728097 | −225.254240 |
| 54 | 343.9375 | −268.728097 | −257.254240 |
| 71 | 430 | −355.728097 | −344.254240 |

**037.11**  Change only smoothing. At 1280 × 720 the whole-pixel target stayed at (640, 518.4). A lens using exact feet Y while the body uses floor Y separates their projections by up to 2.55 WebGL or 2.13 Canvas pixels at tick 54. Both used the same tick. This measurement cannot diagnose timing in another wrapper.

**037.12**  After landing switch to Free camera at 200%. Orbit and rise for 100 ms. Return to Third person. The test recorded no actor turns and the original view and projection matrices returned exactly. It used the project math with display stand-ins. Actual jump pixels and physical wrapper timing remain open.

**037.13**  Separate WF-12 owner report only. A 60 px Shift-drag in Chromium moved a projection X from 480 to 539.841 and back to 480, with the same actor and a matching restored minimap. WebGL confirmation is open.

**Inspect**  [plate/plate-runtime.js L1268–1274](./plate/plate-runtime.js#L1268-L1274) · [plate/plate-movement.js L102–108](./plate/plate-movement.js#L102-L108) · [plate/plate-movement.js L1146–1170](./plate/plate-movement.js#L1146-L1170) · [plate/plate-movement.js L1260–1273](./plate/plate-movement.js#L1260-L1273) · [plate/plate-camera.js L4–37](./plate/plate-camera.js#L4-L37) · [plate/plate-render.js L1520–1593](./plate/plate-render.js#L1520-L1593) · [plate/render-fallback.js L1141–1218](./plate/render-fallback.js#L1141-L1218) · [tests/tutorial-37-jump-camera.test.mjs L42–133](./tests/tutorial-37-jump-camera.test.mjs#L42-L133) · [tests/tutorial-37-jump-camera.test.mjs L135–189](./tests/tutorial-37-jump-camera.test.mjs#L135-L189).

| Step | Comparison | Instruction |
| --- | --- | --- |
| 037.30 | Previous | Choose a visible ground landmark. |
| 037.31 | Current | Orbit vertically through the upper pole. |
| 037.32 | Proposed | Continue through the other pole and compare the ground direction. |

**Combine with**  [018 · Facing, strafing and camera direction](#room-018) · [033 · Read the sphere inside the minimap](#room-033) · [035 · What is culled, and from where?](#room-035)

<a id="room-038"></a>

### 038 · Far snapshots and refresh

**Companion check**  `render-far` · Floor (1404, 430, 342) · [tutorial-lessons-systems.js L169–173](./tutorial-lessons-systems.js#L169-L173) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L157-L160)

**038.01**  The far view can reuse a settled panoramic capture. Capture resolution determines spatial detail. The interval between captures determines how quickly a change becomes visible. Static scenery and a moving subject reveal different limits.  [tutorial-lessons-systems.js L170](./tutorial-lessons-systems.js#L170-L170)

**038.02**  When an object approaches, the transition to the live middle view must preserve its place in the scene.  [tutorial-lessons-systems.js L171](./tutorial-lessons-systems.js#L171-L171)

**038.03**  Keep the observer still. A distant resident can move between background captures. Track the resident and a fixed edge separately. Seeing one move tells you little about when the other was sampled.  [tutorial-lessons-systems.js L172](./tutorial-lessons-systems.js#L172-L172)

**Try**  Compare a stationary silhouette and a moving subject at the same distance. Change the far snapshot quality, then compare sharpness separately from how often the scene changes.

**Observed in the room**  Use opened Room 038 / 91. 3 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/far-panorama.js L14–28](./plate/far-panorama.js#L14-L28) · [plate/far-panorama.js L573–599](./plate/far-panorama.js#L573-L599) · [tests/far-shell-motion.test.mjs L10](./tests/far-shell-motion.test.mjs#L10-L10)

**Change or compare**  Capture depth, resolution and refresh timing.

**Expected**  Insufficient sampling cannot be treated as a complete new band.

**Observed**  The moving-shell checks include bands with insufficient coverage.

**Boundary or next check**  The age of the displayed moving silhouette has no live readout in this room.

**Roster, projected body and panorama**

**038.10**  At tick 87529 in [032](#room-032), the distant actor passed the frustum and vision-volume tests. The batch held one depth-tested point at the scheduled position with diameter 2 px. Near and donut poses had a portrait. The opaque hull and transparent glass kept their material settings. Final visibility through occlusion still requires real pixels.

**038.11**  Separate WF-13 owner report only. A fixed camera and actor with 179 far items saw a 1024 → 2048 → 1024 cap change and zero panorama swaps in 167 frames. There is no refresh or sharpness measurement in that result. In a future check compare one moving subject against a still silhouette and time the actual replacements.

**Inspect**  [plate/plate-occupants.js L68–111](./plate/plate-occupants.js#L68-L111) · [plate/plate-fields.js L201–248](./plate/plate-fields.js#L201-L248) · [plate/plate-render.js L844–878](./plate/plate-render.js#L844-L878) · [tests/tutorial-32-38-resident.test.mjs L110–168](./tests/tutorial-32-38-resident.test.mjs#L110-L168).

| Step | Comparison | Instruction |
| --- | --- | --- |
| 038.30 | Previous | Retain a completed far capture. |
| 038.31 | Current | Offer a late partial replacement. |
| 038.32 | Proposed | Compare a complete replacement at the same distance. |

**Combine with**  [032 · Three distance bands](#room-032) · [035 · What is culled, and from where?](#room-035) · [048 · Chunks, seams and complete geometry](#room-048)

<a id="room-039"></a>

### 039 · The Tesseract palette

**Component**  `render-palette` · Floor (1608, 430, 342) · [tutorial-lessons-systems.js L174–177](./tutorial-lessons-systems.js#L174-L177) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L161-L164)

**039.01**  The original entrance supplies an indigo cave, gray keys, white wire and colored glass. The courtyard keeps its gray, blue and warm stone colors. Rainbow accents mark bevels, lamps and controls. A selected color family tints broad faces while each region retains its own color.  [tutorial-lessons-systems.js L175](./tutorial-lessons-systems.js#L175-L175)

**039.02**  The display palette can tint a region while the authored plate dimensions, placement and collision stay the same.  [tutorial-lessons-systems.js L176](./tutorial-lessons-systems.js#L176-L176)

**Try**  Find one face, one bevel and one lamp on the same cabinet. Follow their boundaries against the terrain and inside the minimap at two viewing distances.

**Observed in the room**  Use opened Room 039 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/arcade-palette.js L3–10](./plate/arcade-palette.js#L3-L10) · [plate/arcade-palette.js L48–69](./plate/arcade-palette.js#L48-L69)

**Change or compare**  Inspect the original cave, neutral and wire constants.

**Expected**  Color identity stays separate from the illumination applied to a face.

**Observed**  The shared palette returned #223366, #555555, #ffffff.

**Boundary or next check**  The code values do not measure the appearance of a displayed pixel.

**039.10**  In the separate WF-14 owner report, the existing orange cabinet changed from 1362 to 114 and back to 1362 mesh indices. Its width went 68 → 56 → 68 px. The bevel, enamel and seven-lamp detail returned with the original minimap. Individual lamps could not be distinguished at 96 × 60. This is a prior mesh observation only. The current check opens the lesson.

**Inspect**  [plate/cabinet-shell.js L129–172](./plate/cabinet-shell.js#L129-L172) · [plate/cabinet-shell.js L206–235](./plate/cabinet-shell.js#L206-L235) · [plate/render-fallback.js L1411–1419](./plate/render-fallback.js#L1411-L1419).

| Step | Comparison | Instruction |
| --- | --- | --- |
| 039.30 | Previous | Read the cave swatch. |
| 039.31 | Current | Read the neutral swatch at the same material stage. |
| 039.32 | Proposed | Read the wire swatch before any face lighting. |

**Combine with**  [033 · Read the sphere inside the minimap](#room-033) · [032 · Three distance bands](#room-032) · [046 · Build and reuse a named piece](#room-046)

<a id="room-040"></a>

### 040 · Retained light and visible surfaces

**Companion check**  `render-light` · Floor (1812, 430, 342) · [tutorial-lessons-systems.js L178–181](./tutorial-lessons-systems.js#L178-L181) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L165-L168)

**040.01**  The lighting design can load an off-camera occluder because it casts a shadow into the observed area. Ray-hit information is stored in surface space and can be reused when a camera changes perspective.  [tutorial-lessons-systems.js L179](./tutorial-lessons-systems.js#L179-L179)

**040.02**  Where neighboring ray results disagree, additional samples can refine a boundary. The design uses these boundaries as inputs to stylized surface drawings.  [tutorial-lessons-systems.js L180](./tutorial-lessons-systems.js#L180-L180)

**Try**  Sketch a light, a post outside the view, and a visible floor. Move the camera, then move the post. Decide which change invalidates the stored shadow.

**Observed in the room**  Use opened Room 040 / 91. 2 teaching lines and 2 connected-room actions matched.

**Implementation**  [plate/bounce-lighting.js L108–156](./plate/bounce-lighting.js#L108-L156) · [plate/bounce-lighting.js L317–342](./plate/bounce-lighting.js#L317-L342) · [tests/bounce-lighting.test.mjs L210](./tests/bounce-lighting.test.mjs#L210-L210)

**Change or compare**  Camera, optical ray and the named tutorial plate.

**Expected**  A tutorial sector sample retains the actual plate identity.

**Observed**  The tutorial optical-ray case carries the namespaced sector through the lighting exchange fixture.

**Boundary or next check**  Moving an off-camera occluder in a displayed scene remains an operator exercise.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 040.30 | Previous | Identify the tutorial plate under the ray. |
| 040.31 | Current | Read the sector identifier at contact. |
| 040.32 | Proposed | Compare the sector after passing it through the lighting exchange. |

**Combine with**  [036 · View, Sense and projection](#room-036) · [034 · An object keeps its pixel grid](#room-034)

<a id="room-041"></a>

### 041 · A screen inside a cabinet

**Companion check**  `render-screens` · Floor (2016, 430, 342) · [tutorial-lessons-systems.js L182–188](./tutorial-lessons-systems.js#L182-L188) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L169-L172)

**041.01**  From a distance, a cabinet can show a small cached picture. Up close, a destination preview can show the scene behind the glass and shift with the observer. An attached screen feed can replace the preview.  [tutorial-lessons-systems.js L183](./tutorial-lessons-systems.js#L183-L183)

**041.02**  Loading through a cabinet preserves a departure point and allows a return. The outer body, the image on the glass and the destination are separate parts of the experience.  [tutorial-lessons-systems.js L184](./tutorial-lessons-systems.js#L184-L184)

**041.03**  Exercise 41.1 · In World, choose Cabinets → Space Mystery Dungeon Spectacular. Use the cabinet, choose Press Jump to Begin and Play selected file in a fresh profile. Move inside, then choose Return to cabinet.  [tutorial-lessons-systems.js L185](./tutorial-lessons-systems.js#L185-L185)

**041.04**  Enter again. From the starting view, step right of the raised shelf. Move backward to the far end, then left toward the green gate. In Safeside Jungle, choose Menu → Return to plate. Repeat once.  [tutorial-lessons-systems.js L186](./tutorial-lessons-systems.js#L186-L186)

**041.05**  Watch the landmark when you get back. The World keeps a copy of your approach while the same rider moves through the cabinet and course. The return position alone cannot identify the original rider.  [tutorial-lessons-systems.js L187](./tutorial-lessons-systems.js#L187-L187)

**Try**  Compare the image on the glass, the walk inside and the restored World position.

**Observed in the room**  Use opened Room 041 / 91. 5 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/cabinet-preview.js L127–152](./plate/cabinet-preview.js#L127-L152) · [plate/cabinet-exhibit.js L68–98](./plate/cabinet-exhibit.js#L68-L98) · [tests/cabinet-screen.test.mjs L12](./tests/cabinet-screen.test.mjs#L12-L12)

**Change or compare**  Viewpoint, selected glass and scene budget.

**Expected**  A selected cabinet owns its preview without forcing every display to full detail.

**Observed**  The 4K switch checks the selected body and the frame.

**Boundary or next check**  The Rat Race screen and the Subgame Zero route are separate checks. A correct return image alone cannot establish body identity.

**041.10 · Return from Subgame Zero**  Use a fresh local practice profile. Choose Cabinets → Space Mystery Dungeon Spectacular, Use, Press Jump to Begin and Play selected file. Back away from the screen. Choose Return to cabinet and compare the approach.

**041.11**  Enter again. From the default view, take the clear route to the right of the raised shelf, continue backward and then left into the green gate. Choose Return to plate at Safeside Jungle. Repeat once. The native run kept the original rider through cancellation and both arrivals, including seven steps in the destination. Its return point was (−2516, 430, −2847). The parked copy cleared after each return.

**041.12**  Before the correction, the original Z stayed at −2847 when the rider had already reached −2846.39599609375. Compare references as well as position. The Subgame Zero device and campaign must match. The World launch in [001](#room-001) uses a separate check. Other cabinets keep their earlier rules.

**Inspect**  [plate/plate-runtime.js L867–874](./plate/plate-runtime.js#L867-L874) · [plate/plate-runtime.js L910–928](./plate/plate-runtime.js#L910-L928) · [plate/plate-ui.js L2973–2986](./plate/plate-ui.js#L2973-L2986) · [plate/cabinet-exhibit.js L264–271](./plate/cabinet-exhibit.js#L264-L271) · [tests/zero-cabinet-body.test.mjs L9–68](./tests/zero-cabinet-body.test.mjs#L9-L68).

| Step | Comparison | Instruction |
| --- | --- | --- |
| 041.30 | Previous | Choose the Rat Race glass at normal detail. |
| 041.31 | Current | Select the higher-resolution feed. |
| 041.32 | Proposed | Check the other cabinet and its unchanged frame budget. |

**Combine with**  [038 · Far snapshots and refresh](#room-038) · [030 · Teleport, Warp and authored seams](#room-030) · [086 · Screen feeds & OBS](#room-086)

<a id="room-042"></a>

### 042 · Exodus and a spatial audience

**Deferred**  `render-exodus` · Floor (2220, 430, 342) · [tutorial-lessons-systems.js L189–192](./tutorial-lessons-systems.js#L189-L192) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L173-L176)

**042.01**  The architect’s Exodus proposal arranges a virtual audience at tables or threads. A 2D or 3D view presents the conversation spatially. In the delivery example a streamer can carry out a delivery while that audience watches.  [tutorial-lessons-systems.js L190](./tutorial-lessons-systems.js#L190-L190)

**042.02**  OBS contributes a program view. The field delivery has its own holder, route and handoff. Watching the feed and accepting the payload are different events.  [tutorial-lessons-systems.js L191](./tutorial-lessons-systems.js#L191-L191)

**Try**  Follow one audience member, one carrier and one recipient. Mark where each can observe the delivery and which participant can acknowledge receipt.

**Observed in the room**  Use opened Room 042 / 91. 2 teaching lines and 3 connected-room actions matched.

**Scope**  This room remains part of the route. The activity belongs to a deferred app or service. The verified action here is reading the existing script and returning through its links. No component edit, outside-app result or comparison run was recorded. The shared instructor and navigation are implemented at [tutorial-panel.js L126–172](./tutorial-panel.js#L126-L172) · [tutorial-panel.js L220–264](./tutorial-panel.js#L220-L264).

**Combine with**  [086 · Screen feeds & OBS](#room-086) · [072 · Food delivery](#room-072) · [065 · Spatial speech & whisper](#room-065)

## Map editor

<a id="room-043"></a>

### 043 · Spend polygons on the footprint

**Companion check**  `editor-footprint` · Floor (180, 382, 574) · [tutorial-lessons-systems.js L194–197](./tutorial-lessons-systems.js#L194-L197) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L178-L181)

**043.01**  Start with dimensions and walkable space. A doorway needs its actual width, a step needs its height, and an approach needs a clear turn. A flat wall can stay a single face even when its surface has visual detail.  [tutorial-lessons-systems.js L195](./tutorial-lessons-systems.js#L195-L195)

**043.02**  Every non-avatar object, including a parked or occupied vehicle, counts toward its plate’s map budget. The workshop shows targets for placed geometry. Use the minimap and the view from a busy doorway to see how much detail each needs.  [tutorial-lessons-systems.js L196](./tutorial-lessons-systems.js#L196-L196)

**Try**  Sketch an entrance, a turn and a landing. Remove one decorative face, then one face that defines a doorway. Which edit changes the route?

**Observed in the room**  Use opened Room 043 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/workshop-contacts.js L52–81](./plate/workshop-contacts.js#L52-L81) · [plate/workshop-geometry.js L173–194](./plate/workshop-geometry.js#L173-L194) · [tests/editor-mesh.test.mjs L52](./tests/editor-mesh.test.mjs#L52-L52)

**Change or compare**  Footprint and triangles supporting the landing.

**Expected**  Open corners remain clear even when the broad bounding box contains a point.

**Observed**  The physical triangle case checks a floor, head contact and a lateral sweep.

**Boundary or next check**  The specific door sketch and polygon allocation remain design work.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 043.30 | Previous | Probe the middle of a test face. |
| 043.31 | Current | Move the probe into a clear corner of its bounds. |
| 043.32 | Proposed | Sweep horizontally across the true edge. |

**Combine with**  [044 · Place a vertex on an axis or plane](#room-044) · [073 · House layout & drop point](#room-073) · [046 · Build and reuse a named piece](#room-046)

<a id="room-044"></a>

### 044 · Place a vertex on an axis or plane

**Companion check**  `editor-vertices` · Floor (384, 382, 574) · [tutorial-lessons-systems.js L198–201](./tutorial-lessons-systems.js#L198-L201) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L182-L185)

**044.01**  In the original editor design a vertex can move along one axis or within a plane. With two doorway corners on the same floor, changing width should move the chosen horizontal coordinate and preserve elevation.  [tutorial-lessons-systems.js L199](./tutorial-lessons-systems.js#L199-L199)

**044.02**  Open Vertex construction in the plate editor. Pick a drawing plane and click grid points, or enter local X, height and Z one vertex at a time. Load a saved base to move a corner, then update the selected base.  [tutorial-lessons-systems.js L200](./tutorial-lessons-systems.js#L200-L200)

**Try**  Pick a corner of a ramp. First increase its width, then increase its rise. Mark which coordinates must stay fixed in each edit.

**Observed in the room**  Use opened Room 044 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/workshop-vertex-draft.js L36–80](./plate/workshop-vertex-draft.js#L36-L80) · [plate/workshop-vertex-commands.js L15–47](./plate/workshop-vertex-commands.js#L15-L47) · [tests/workshop-vertex-draft.test.mjs L21](./tests/workshop-vertex-draft.test.mjs#L21-L21)

**Change or compare**  Draft coordinate fields and the selected face.

**Expected**  Unfinished coordinates must survive a switch without becoming committed geometry.

**Observed**  The draft case preserves partially entered fields and winding through reload.

**Boundary or next check**  A visible plane drag was not measured.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 044.30 | Previous | Keep the last valid face on a disposable plate. |
| 044.31 | Current | Leave one unfinished vertex value. |
| 044.32 | Proposed | Switch local plates and reopen that value. |

**Combine with**  [043 · Spend polygons on the footprint](#room-043) · [045 · Build a strip and start another](#room-045) · [021 · Slopes, ledges and launches](#room-021)

<a id="room-045"></a>

### 045 · Build a strip and start another

**Companion check**  `editor-ribbons` · Floor (588, 382, 574) · [tutorial-lessons-systems.js L202–205](./tutorial-lessons-systems.js#L202-L205) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L186-L189)

**045.01**  A ribbon reuses adjacent vertices along a path. Consecutive pairs can model a walkway or a curb. A primitive restart ends the first strip before a disconnected strip begins.  [tutorial-lessons-systems.js L203](./tutorial-lessons-systems.js#L203-L203)

**045.02**  Choose Start another strip after the last complete face. Matching coordinates reuse a vertex. Place physical mesh to add the strips to the plate with their own collision faces.  [tutorial-lessons-systems.js L204](./tutorial-lessons-systems.js#L204-L204)

**Try**  Trace both edges of two disconnected paths. Identify the exact pair of vertices after which the strip must restart.

**Observed in the room**  Use opened Room 045 / 91. 2 teaching lines and 2 connected-room actions matched.

**Implementation**  [plate/workshop-vertex-draft.js L41–80](./plate/workshop-vertex-draft.js#L41-L80) · [tests/workshop-vertex-draft.test.mjs L21](./tests/workshop-vertex-draft.test.mjs#L21-L21)

**Change or compare**  Vertex order and strip restart.

**Expected**  Winding survives a round trip. A new strip must not bridge disconnected paths.

**Observed**  The strip case checks winding and resumption.

**Boundary or next check**  The exact two-path drawing remains a manual comparison.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 045.30 | Previous | Read the original strip winding. |
| 045.31 | Current | Interrupt the strip before the next path. |
| 045.32 | Proposed | Check the resumed strip for an unintended joining triangle. |

**Combine with**  [044 · Place a vertex on an axis or plane](#room-044) · [043 · Spend polygons on the footprint](#room-043)

<a id="room-046"></a>

### 046 · Build and reuse a named piece

**Companion check**  `editor-shapes` · Floor (792, 382, 574) · [tutorial-lessons-systems.js L206–209](./tutorial-lessons-systems.js#L206-L209) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L190-L193)

**046.01**  The workshop places boxes, ramps, spheres, columns and library pieces. A placement supplies a transform. Compile a selection under a name to reuse its parts as a single item. Decompile restores the constituent placements.  [tutorial-lessons-systems.js L207](./tutorial-lessons-systems.js#L207-L207)

**046.02**  Each copy of a shared doorway counts toward the plate’s vertex and polygon targets. You can keep building above either target. Optimize selected geometry joins boxes that share a full face and welds matching vertices across selected meshes. Attach ReShade detail supplies an aligned middle-field mesh while collision keeps using the base.  [tutorial-lessons-systems.js L208](./tutorial-lessons-systems.js#L208-L208)

**Try**  Make a doorway from separate pieces, compile the selection, then place a rotated copy. Inspect width, height and clear approach at both placements.

**Observed in the room**  Use opened Room 046 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/workshop-assembly.js L8–50](./plate/workshop-assembly.js#L8-L50) · [plate/workshop-commands.js L441–472](./plate/workshop-commands.js#L441-L472) · [tests/workshop-assembly.test.mjs L30](./tests/workshop-assembly.test.mjs#L30-L30)

**Change or compare**  Selection pivot, offset, copies and turn.

**Expected**  A transformed copy can be edited without changing its source.

**Observed**  The duplicate case rotates around the selected pivot and round-trips a single history operation.

**Boundary or next check**  The particular doorway described by the instructor was not authored here.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 046.30 | Previous | Remember the source pivot. |
| 046.31 | Current | Rotate the duplicate about that pivot. |
| 046.32 | Proposed | Change the copy and compare the untouched source. |

**Combine with**  [043 · Spend polygons on the footprint](#room-043) · [047 · Edits, transforms and versions](#room-047) · [039 · The Tesseract palette](#room-039)

<a id="room-047"></a>

### 047 · Edits, transforms and versions

**Measured**  `editor-history` · Floor (996, 382, 574) · [tutorial-lessons-systems.js L210–213](./tutorial-lessons-systems.js#L210-L213) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L194-L197)

**047.01**  A local edit can move, tint, remove or undo a placement. Publishing a plate sends a particular revision to the shared library. Changes made afterward can still exist on the editing device.  [tutorial-lessons-systems.js L211](./tutorial-lessons-systems.js#L211-L211)

**047.02**  The broader map design uses base nodes, offsets, additions and seeded patterns. A modified appearance and an erased construction history have different consequences when a map must be rebuilt.  [tutorial-lessons-systems.js L212](./tutorial-lessons-systems.js#L212-L212)

**Try**  In the Tectonic plate editor, choose a practice plate. Use Rename plate and give it a temporary name. Read the local title, then use Undo to discard that edit and check the original title. Try Redo to see the draft again, then Undo before leaving. These are local edits: the revision another device reads only changes when you publish. Leave Plate tools and sharing untouched for this exercise.

**Observed in the room**  Use opened Room 047 / 91. 2 teaching lines and 2 connected-room actions matched.

**Implementation**  [plate/workshop-commands.js L88–101](./plate/workshop-commands.js#L88-L101) · [plate/workshop-commands.js L537–555](./plate/workshop-commands.js#L537-L555) · [plate/workshop-history.js L90–103](./plate/workshop-history.js#L90-L103)

**Change or compare**  Rename only the disposable local plate, then use Undo, Redo and Undo.

**Expected**  The last Undo should restore the starting name on reopen.

**Observed**  Tectonic plate → Practice plate → Tectonic plate → Practice plate → Tectonic plate. Reopened document matched the original. One Redo remained available.

**Boundary or next check**  The storage fixture is isolated. Neither publishing nor a second device is involved.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 047.30 | Previous | Read the current name of a disposable plate. |
| 047.31 | Current | Rename it Practice plate. |
| 047.32 | Proposed | Undo, redo and undo before reopening. |

**Combine with**  [046 · Build and reuse a named piece](#room-046) · [048 · Chunks, seams and complete geometry](#room-048)

<a id="room-048"></a>

### 048 · Chunks, seams and complete geometry

**Companion check**  `editor-streaming` · Floor (1200, 382, 574) · [tutorial-lessons-systems.js L214–217](./tutorial-lessons-systems.js#L214-L217) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-systems.js#L198-L201)

**048.01**  The courtyard loads detailed terrain from spatial tiles and keeps an overview of more distant plates. A boundary-crossing slab still has one identity even when it is relevant to more than one nearby cell.  [tutorial-lessons-systems.js L215](./tutorial-lessons-systems.js#L215-L215)

**048.02**  The route across a seam should preserve both the floor under the player and the elevation of its continuation. A distant image can look continuous while its collision data is still absent.  [tutorial-lessons-systems.js L216](./tutorial-lessons-systems.js#L216-L216)

**Try**  Follow a graded ledge across a tile boundary. Check the floor and contact on both sides, then turn back and check the same seam after returning.

**Observed in the room**  Use opened Room 048 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/tectonic-plates.js L163–204](./plate/tectonic-plates.js#L163-L204) · [plate/world-terrain.js L286–297](./plate/world-terrain.js#L286-L297) · [tests/courtyard-stream.test.mjs L25](./tests/courtyard-stream.test.mjs#L25-L25)

**Change or compare**  Tile edge, slab owner and signed slope.

**Expected**  Each cell touched by a slab must resolve to its original signed footprint.

**Observed**  The coverage case checks the original slab at each closed footprint.

**Boundary or next check**  The rendered edge at the stream transition needs a visual pass.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 048.30 | Previous | Find a signed slab in its first cell. |
| 048.31 | Current | Look it up from a crossed cell. |
| 048.32 | Proposed | Repeat at its closed edge and compare the owner. |

**Combine with**  [038 · Far snapshots and refresh](#room-038) · [053 · Seams, witnesses & schisms](#room-053) · [043 · Spend polygons on the footprint](#room-043)

## World & plates

<a id="room-049"></a>

### 049 · Standing on a plate

**Measured**  `world-plates` · Floor (180, 382, 806) · [tutorial-catalog.js L21–24](./tutorial-catalog.js#L21-L24) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L21-L24)

**049.01**  A plate supplies a footprint and a supporting surface. Its height can vary along either axis. The simulation checks the surface beneath the feet at the current position.  [tutorial-catalog.js L22](./tutorial-catalog.js#L22-L22)

**049.02**  Two plates can overlap in plan view. A bridge above a cave gives the same horizontal coordinates two different routes. Height and approach determine which floor supports the sphere.  [tutorial-catalog.js L23](./tutorial-catalog.js#L23-L23)

**Try**  Take the lower route beneath a raised slab. Compare its floor height with the upper route at the same horizontal position.

**Observed in the room**  Use opened Room 049 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/tectonic-plates.js L53–84](./plate/tectonic-plates.js#L53-L84) · [plate/tectonic-plates.js L146–160](./plate/tectonic-plates.js#L146-L160) · [plate/plate-movement.js L20–31](./plate/plate-movement.js#L20-L31)

**Change or compare**  Sample below and above the Room 001 middle bench at the same X/Z.

**Expected**  The nearest upper surface below the query should win. Below both surfaces no support should remain.

**Observed**  At heights 360, 430 and 435 the queries returned tutorial-bench-move-properties-0, tutorial-movement, no support.

**Boundary or next check**  This is a support query. The 91-room walking run separately checks grounded travel.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 049.30 | Previous | Record the X/Z of the first middle bench. |
| 049.31 | Current | Query its support from above. |
| 049.32 | Proposed | Lower the same query through the bench to the deck. |

**Combine with**  [043 · Spend polygons on the footprint](#room-043) · [033 · Read the sphere inside the minimap](#room-033) · [050 · The gravity boundary](#room-050)

<a id="room-050"></a>

### 050 · The gravity boundary

**Partial**  `world-gravity` · Floor (384, 382, 806) · [tutorial-catalog.js L25–28](./tutorial-catalog.js#L25-L28) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L25-L28)

**050.01**  Gravity occupies the space above the courtyard’s starting elevation, including gaps. Below the boundary, a falling body carries its velocity through the void.  [tutorial-catalog.js L26](./tutorial-catalog.js#L26-L26)

**050.02**  A jump from the void can carry the sphere back into gravity. Follow the ascent, its reversal and the return below the field. A recall breaks the trajectory and clears the drift.  [tutorial-catalog.js L27](./tutorial-catalog.js#L27-L27)

**Try**  Predict where an upward-moving sphere starts to slow. Compare that height with the tops of neighboring slabs.

**Observed in the room**  Use opened Room 050 / 91. 2 teaching lines and 2 connected-room actions matched.

**Implementation**  [plate/plate-movement.js L33–74](./plate/plate-movement.js#L33-L74) · [plate/plate-runtime.js L1825–1834](./plate/plate-runtime.js#L1825-L1834)

**Change or compare**  Use the local World gravity-fluid switch and compare the six gallery midpoints.

**Expected**  The gravity state and the local supporting surface must be read separately.

**Observed**  Warp stopped the drifting body at Y 328.75. Present restored the ground at Y 430. Gallery midpoint heights were 430, 406, 382, 358, 334, 310.

**Boundary or next check**  No radial field is inferred. A measured ballistic re-entry at every boundary is still open.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 050.30 | Previous | Record a grounded World pose. |
| 050.31 | Current | Stop a local drift with Warp. |
| 050.32 | Proposed | Restore the fluid and compare the grounded height. |

**Combine with**  [049 · Standing on a plate](#room-049) · [030 · Teleport, Warp and authored seams](#room-030)

<a id="room-051"></a>

### 051 · Moving ground & parked bodies

**Companion check**  `world-mobile` · Floor (588, 382, 806) · [tutorial-catalog.js L29–32](./tutorial-catalog.js#L29-L32) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L29-L32)

**051.01**  A position on moving ground has a local offset and a world position. A rider standing still relative to a slab can travel as the slab moves.  [tutorial-catalog.js L30](./tutorial-catalog.js#L30-L30)

**051.02**  Parking a body leaves it at its own station. Taking another seat or returning to a cabinet has to preserve the association between body, place and session.  [tutorial-catalog.js L31](./tutorial-catalog.js#L31-L31)

**Try**  Track a spot on a moving plate and a spot on the courtyard floor. Which coordinate stays constant for a rider on the plate?

**Observed in the room**  Use opened Room 051 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/plate-runtime.js L610–642](./plate/plate-runtime.js#L610-L642) · [plate/plate-occupants.js L5–22](./plate/plate-occupants.js#L5-L22) · [tests/furniture-movement.test.mjs L36](./tests/furniture-movement.test.mjs#L36-L36)

**Change or compare**  Rider displacement and attachment to a moving support.

**Expected**  Moving support carries its contents while the receiving point stays fixed.

**Observed**  The transport case uses depth-axis steps to carry and unload the plate.

**Boundary or next check**  The complete parked-body comparison remains a separate screen exercise.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 051.30 | Previous | Read the carried object before travel. |
| 051.31 | Current | Advance the carrier along the depth axis. |
| 051.32 | Proposed | Unload at the receiver and compare both final positions. |

**Combine with**  [049 · Standing on a plate](#room-049) · [060 · Local play & online admission](#room-060) · [085 · Cabinet portals & loading zones](#room-085)

<a id="room-052"></a>

### 052 · Stacking and plate budgets

**Companion check**  `world-stack` · Floor (792, 382, 806) · [tutorial-catalog.js L33–36](./tutorial-catalog.js#L33-L36) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L33-L36)

**052.01**  The plate design budgets geometry, collision work, strength and motion. Stacking plates lets builders put more resources in one location. A linked construction can behave differently from a single mobile plate.  [tutorial-catalog.js L34](./tutorial-catalog.js#L34-L34)

**052.02**  A detailed chair and a chair that is expensive to push use different parts of that budget. More polygons alone do not specify mass or collision strength.  [tutorial-catalog.js L35](./tutorial-catalog.js#L35-L35)

**Try**  Allocate a limited geometry budget between a chair silhouette and its contact surfaces. Identify which change affects hauling.

**Observed in the room**  Use opened Room 052 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/workshop-geometry.js L103–122](./plate/workshop-geometry.js#L103-L122) · [plate/workshop-contacts.js L52–81](./plate/workshop-contacts.js#L52-L81) · [tests/editor-mesh.test.mjs L34](./tests/editor-mesh.test.mjs#L34-L34)

**Change or compare**  Base geometry, detail vertices and stacked support.

**Expected**  A budget warning must leave authored collision and paint aligned.

**Observed**  The over-target object case preserves the placement across save.

**Boundary or next check**  The chair silhouette remains a proposed allocation.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 052.30 | Previous | Read the placed object’s current budget. |
| 052.31 | Current | Inspect the over-target placement in the saved fixture. |
| 052.32 | Proposed | Reopen it and compare paint with support. |

**Combine with**  [055 · License, haul & handoff](#room-055) · [053 · Seams, witnesses & schisms](#room-053) · [046 · Build and reuse a named piece](#room-046)

<a id="room-053"></a>

### 053 · Seams, witnesses & schisms

**Partial**  `world-seam` · Floor (996, 382, 806) · [tutorial-catalog.js L37–40](./tutorial-catalog.js#L37-L40) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L37-L40)

**053.01**  A seam is a boundary between coordinate spaces. Two sides can describe the same crossing from their local frames. The traversal and its witnesses give a basis for reconciling those descriptions.  [tutorial-catalog.js L38](./tutorial-catalog.js#L38-L38)

**053.02**  The schism design freezes disputed time. Ordinary streaming of a verified terrain chunk is a different event and can finish without a dispute.  [tutorial-catalog.js L39](./tutorial-catalog.js#L39-L39)

**Try**  Follow a rider across a seam. If the two sides disagree, preserve the last agreed tick, both claimed poses and the supporting observations.

**Observed in the room**  Use opened Room 053 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/plate-movement.js L645–699](./plate/plate-movement.js#L645-L699) · [plate/tectonic-plates.js L153–162](./plate/tectonic-plates.js#L153-L162)

**Change or compare**  Compare adjoining gallery slabs across the six joins.

**Expected**  Support must continue on rising and descending crossings.

**Observed**  Each gallery join was traversed both ways and every deck was reached.

**Boundary or next check**  The local path does not exercise a disputed witness or network schism.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 053.30 | Previous | Check support immediately before a gallery join. |
| 053.31 | Current | Walk the grade toward the next deck. |
| 053.32 | Proposed | Cross the same seam from the opposite side. |

**Combine with**  [048 · Chunks, seams and complete geometry](#room-048) · [067 · Replays, Rationalizer & leagues](#room-067) · [074 · Vector Traversal](#room-074)

<a id="room-054"></a>

### 054 · Point, link & digital world portals

**Companion check**  `world-dev` · Floor (1200, 382, 806) · [tutorial-catalog.js L41–44](./tutorial-catalog.js#L41-L44) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L41-L44)

**054.01**  A new player starts with no owned portals. Earn a point portal and place it where others can use it. Two point portals can form a race link. The network tracks point and link uses separately.  [tutorial-catalog.js L42](./tutorial-catalog.js#L42-L42)

**054.02**  Earn the digital world tier to place a walk-through opening. Each opening has its own landing near the center of its owner’s world. The unnamed architect’s openings lead to the central area of World’s Fastest. Owners control access and can share permissions.  [tutorial-catalog.js L43](./tutorial-catalog.js#L43-L43)

**Try**  Follow a route between two points. At a digital world portal, identify its owner, cross the opening and locate its return mouth.

**Observed in the room**  Use opened Room 054 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/digital-portals.js L1–26](./plate/digital-portals.js#L1-L26) · [plate/spiral-portals.js L33–54](./plate/spiral-portals.js#L33-L54) · [tests/digital-portals.test.mjs L54](./tests/digital-portals.test.mjs#L54-L54)

**Change or compare**  Portal identity, owner, position and crossing direction.

**Expected**  A Point trial tracks its location when the viewport changes.

**Observed**  The gate layer case checks resize and ordering over the map.

**Boundary or next check**  This is distinct from the cabinet interior. The entire owner and return-mouth route still needs live verification.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 054.30 | Previous | Find the Point marker before resize. |
| 054.31 | Current | Resize the fixture without changing the target. |
| 054.32 | Proposed | Compare the resized marker with the map layer. |

**Combine with**  [077 · PassApp & the mapped world](#room-077) · [085 · Cabinet portals & loading zones](#room-085) · [030 · Teleport, Warp and authored seams](#room-030)

<a id="room-055"></a>

### 055 · License, haul & handoff

**Companion check**  `world-furniture` · Floor (1404, 382, 806) · [tutorial-catalog.js L45–48](./tutorial-catalog.js#L45-L48) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L45-L48)

**055.01**  In the local housing scenario the issuer sets a furniture license and participants set sale terms. The furnishing has its own support plate. A sale creates a destination.  [tutorial-catalog.js L46](./tutorial-catalog.js#L46-L46)

**055.02**  Move the supporting plate to its dock, then move the contents to the requested spot. The carrier, current holder and eventual owner can be different people.  [tutorial-catalog.js L47](./tutorial-catalog.js#L47-L47)

**Try**  Inspect a furnishing before and after its plate docks. Which position must still change before the recipient can accept it?

**Observed in the room**  Use opened Room 055 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/furniture-movement.js L29–77](./plate/furniture-movement.js#L29-L77) · [tests/furniture-movement.test.mjs L36](./tests/furniture-movement.test.mjs#L36-L36)

**Change or compare**  Carrier movement, support and unload axes.

**Expected**  Only accepted physical travel advances the carried item.

**Observed**  The carry/unload case also rejects unsupported and forged shortcuts in neighboring checks.

**Boundary or next check**  No transaction or transfer of real ownership was requested.

**055.10 · Delivery boundary**  The separate owner trace reported B0001 carrying a chair toward B0002. After 1194 moves the carrier stopped on `s9-coils-05-214` at X −10714, 795 pixels short of the dock. No delivery was credited by tick 8940. That is a failed delivery, separate from the supported carrier step above. The housing route is deferred. No terrain or collision rule was changed for this trace.

**Inspect**  [plate/housing-demo.js L187–206](./plate/housing-demo.js#L187-L206) · [plate/housing-demo.js L292–305](./plate/housing-demo.js#L292-L305) · [plate/plate-movement.js L1017–1033](./plate/plate-movement.js#L1017-L1033).

| Step | Comparison | Instruction |
| --- | --- | --- |
| 055.30 | Previous | Read the load location before movement. |
| 055.31 | Current | Accept one supported carrier step. |
| 055.32 | Proposed | Repeat that sample and check that it cannot earn another step. |

**Combine with**  [075 · Dire Custody](#room-075) · [051 · Moving ground & parked bodies](#room-051) · [052 · Stacking and plate budgets](#room-052)

<a id="room-056"></a>

### 056 · Resident population

**Measured**  `world-bots` · Floor (1608, 382, 806) · [tutorial-catalog.js L49–53](./tutorial-catalog.js#L49-L53) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L49-L52)

**056.01**  The sandbox has a register of humans and bots. Only a small selection of nearby residents needs a visible body at once. A resident can have a route, a preferred meal or a period of rest.  [tutorial-catalog.js L50](./tutorial-catalog.js#L50-L50)

**056.02**  A teaching script can be assigned to a registered bot. Changing the instructor in this room reuses the same script and demonstration.  [tutorial-catalog.js L51](./tutorial-catalog.js#L51-L51)

**056.03**  When every nearby place is occupied, a returning resident must wait. Watch for the same resident after a place opens. A distant image cannot claim a player seat.  [tutorial-catalog.js L52](./tutorial-catalog.js#L52-L52)

**Try**  Change the instructor, then repeat the lesson. Compare the bot identifier and the words it teaches.

**Observed in the room**  Use opened Room 056 / 91. 3 teaching lines and 3 connected-room actions matched. B0002 and B0003 retained the same built-in script.

**Implementation**  [plate/sandbox-population.js L84–116](./plate/sandbox-population.js#L84-L116) · [tutorial-panel.js L173–193](./tutorial-panel.js#L173-L193)

**Change or compare**  Change instructor from B0002 to B0003.

**Expected**  The guide changes while the lesson text and player position stay fixed.

**Observed**  The built-in lesson retained its text after both instructor changes.

**Boundary or next check**  The bot name is a teaching identity. It is not evidence of a separately connected network client.

**Protect the occupied places**

**056.10**  Change the instructor from B0002 to B0003. Both taught the same first line. The instructor exercise tests a script. The next checks use simulated seat records and native population selection. Run `node --test tests/tutorial-56-resident-selection.test.mjs`.

**056.11**  Keep one player and three locals. At 239 ticks nobody replaced them. B0005 entered at 240. With no free place, B0912 was distant at 464 units and absent at 463. After a vacancy the same B0912 returned at tick 481.

**056.12**  Occupy four places with player records. None was displaced. When one left, B0912 joined the remaining three at tick 241. Keep four direction reservations and try a fifth. B0005 won the unreserved cell. A freed direction became reusable.

**056.13**  Move two residents into the same cell between 120-tick samples. B0912 and B0002 shared cell 14 at tick 300. The next sample selected B0912 alone at 360. Their IDs were distinct. Removing a resident or relocating the observer cleared the old preference. No live multi-seat session was used.

**056.14**  A separate instructor-label check by the source owner reported B0001 → B0002, B0002 after reopening in the same session, then B0001 after restoration. This checks teaching text and selection. It adds no resident slot.

**Inspect**  [plate/sandbox-population.js L14–18](./plate/sandbox-population.js#L14-L18) · [plate/sandbox-population.js L98–107](./plate/sandbox-population.js#L98-L107) · [plate/sandbox-population.js L442–551](./plate/sandbox-population.js#L442-L551) · [plate/world-play.js L1481–1491](./plate/world-play.js#L1481-L1491) · [tests/tutorial-56-resident-selection.test.mjs L86–138](./tests/tutorial-56-resident-selection.test.mjs#L86-L138) · [tests/tutorial-56-resident-selection.test.mjs L140–183](./tests/tutorial-56-resident-selection.test.mjs#L140-L183).

| Step | Comparison | Instruction |
| --- | --- | --- |
| 056.30 | Previous | Read the built-in line. |
| 056.31 | Current | Use instructor B0002. |
| 056.32 | Proposed | Change to B0003 without changing the script. |

**Combine with**  [082 · Teach a script](#room-082) · [057 · Restaurant stops & routing](#room-057) · [061 · Strawmen & peer rendezvous](#room-061)

<a id="room-057"></a>

### 057 · Restaurant stops & routing

**Deferred**  `world-dining` · Floor (1812, 382, 806) · [tutorial-catalog.js L54–57](./tutorial-catalog.js#L54-L57) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L53-L56)

**057.01**  A resident can go from a home position to a restaurant, pause for a meal and return. The resident register records hunger, the chosen food and the activity.  [tutorial-catalog.js L55](./tutorial-catalog.js#L55-L55)

**057.02**  The player can also carry a parcel between counters. The food remains assigned to its delivery until the right counter receives it.  [tutorial-catalog.js L56](./tutorial-catalog.js#L56-L56)

**Try**  In Restaurants & routing, inspect a resident’s hunger and recent foods. Compare this with the carried parcel shown at a counter.

**Observed in the room**  Use opened Room 057 / 91. 2 teaching lines and 2 connected-room actions matched.

**Scope**  This room remains part of the route. The activity belongs to a deferred app or service. The verified action here is reading the existing script and returning through its links. No component edit, outside-app result or comparison run was recorded. The shared instructor and navigation are implemented at [tutorial-panel.js L126–172](./tutorial-panel.js#L126-L172) · [tutorial-panel.js L220–264](./tutorial-panel.js#L220-L264).

**Combine with**  [072 · Food delivery](#room-072) · [056 · Resident population](#room-056)

<a id="room-058"></a>

### 058 · Whole-plate subscriptions

**Deferred**  `world-support` · Floor (2016, 382, 806) · [tutorial-catalog.js L58–61](./tutorial-catalog.js#L58-L61) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L57-L60)

**058.01**  The editor can direct a whole plate’s support toward another plate or a named cause. Separately, a shared library subscription imports a published plate or one published item.  [tutorial-catalog.js L59](./tutorial-catalog.js#L59-L59)

**058.02**  Players choose which published map excerpts meet in the world. Several plates can represent the same game. Gravy Globs pay for handles and renames. Community support decides which excerpts appear.  [tutorial-catalog.js L60](./tutorial-catalog.js#L60-L60)

**Try**  Inspect the support destination on a local plate. Then find the subscription control for a single item in a published plate.

**Observed in the room**  Use opened Room 058 / 91. 2 teaching lines and 2 connected-room actions matched.

**Scope**  This room remains part of the route. The activity belongs to a deferred app or service. The verified action here is reading the existing script and returning through its links. No component edit, outside-app result or comparison run was recorded. The shared instructor and navigation are implemented at [tutorial-panel.js L126–172](./tutorial-panel.js#L126-L172) · [tutorial-panel.js L220–264](./tutorial-panel.js#L220-L264).

**Combine with**  [046 · Build and reuse a named piece](#room-046) · [068 · Encyclopedia of Proofs](#room-068)

<a id="room-059"></a>

### 059 · Scaling Veridical Realities

**Study**  `world-svr` · Floor (2220, 382, 806) · [tutorial-catalog.js L62–65](./tutorial-catalog.js#L62-L65) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L61-L64)

**059.01**  SVR relates a claim to the observations that support it. A local simulation, a recorded traversal and an independently witnessed event carry different evidence.  [tutorial-catalog.js L63](./tutorial-catalog.js#L63-L63)

**059.02**  For a delivery, separate the location claim, the travel claim and the claim that a particular parcel changed hands. Each can be checked on its own.  [tutorial-catalog.js L64](./tutorial-catalog.js#L64-L64)

**Try**  Give one piece of evidence for each of those three claims at the same porch. Identify which evidence another observer could reproduce.

**Observed in the room**  Use opened Room 059 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/native-exact-replay.js L91–129](./plate/native-exact-replay.js#L91-L129) · [plate/traversal-itinerary.js L24–41](./plate/traversal-itinerary.js#L24-L41)

**Change or compare**  Compare a local input, an observed leg and an independent receipt.

**Expected**  A replay can reproduce movement. A leg can retain a measured observation. Neither supplies another witness.

**Observed**  The local history and the three-leg itinerary have distinct data. The latter retained zero alignment matches.

**Boundary or next check**  There was no live independent witness.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 059.30 | Previous | Identify an input recording. |
| 059.31 | Current | Locate an observed itinerary segment. |
| 059.32 | Proposed | Check for an independent receipt before treating either as corroborated. |

**Combine with**  [075 · Dire Custody](#room-075) · [074 · Vector Traversal](#room-074) · [068 · Encyclopedia of Proofs](#room-068)

## Multiplayer & proof

<a id="room-060"></a>

### 060 · Local play & online admission

**Companion check**  `net-arrival` · Floor (180, 334, 1038) · [tutorial-catalog.js L69–72](./tutorial-catalog.js#L69-L72) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L68-L71)

**060.01**  The title, local courtyard and shared world use the same game shell. A player can enter and move locally before requesting a network seat.  [tutorial-catalog.js L70](./tutorial-catalog.js#L70-L70)

**060.02**  Admission requires a reachable host. A failed join should leave local play and the active local body available. A successful join establishes a shared seat.  [tutorial-catalog.js L71](./tutorial-catalog.js#L71-L71)

**Try**  Move a few steps in local play. At Backup Strats, choose Play online, type a player name, and choose Play. Online session shows nearby players when live. With a second player on the same host, take turns moving and have each person confirm the other sphere moved; your own motion alone can also happen locally. Watch Rat Race uses a feed without taking a racer seat. If Shared connection interrupted appears, choose Rejoin shared world, Resume saved World position when offered, or Continue locally.

**Observed in the room**  Use opened Room 060 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/world-online.js L460–509](./plate/world-online.js#L460-L509) · [plate/world-session-panel.js L27–55](./plate/world-session-panel.js#L27-L55) · [tests/world-room-admission.test.mjs L146](./tests/world-room-admission.test.mjs#L146-L146)

**Change or compare**  Local movement versus admission, then the current receipt.

**Expected**  Local motion alone cannot prove that another player sees this session.

**Observed**  The room case guards against stale Leave actions. Forward moved in an isolated local session.

**Boundary or next check**  No host sign-in, live rejoin or second physical player was tested.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 060.30 | Previous | Move a local actor. |
| 060.31 | Current | Inspect the host admission state separately. |
| 060.32 | Proposed | Compare a stale Leave action with the current seat in the local test. |

**Combine with**  [051 · Moving ground & parked bodies](#room-051) · [061 · Strawmen & peer rendezvous](#room-061) · [085 · Cabinet portals & loading zones](#room-085)

<a id="room-061"></a>

### 061 · Strawmen & peer rendezvous

**Component**  `net-straw` · Floor (384, 334, 1038) · [tutorial-catalog.js L73–76](./tutorial-catalog.js#L73-L76) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L72-L75)

**061.01**  A strawman gives a participant a cheaper representation between observations. The rendezvous introduces peers. A direct channel can then carry eligible nearby interactions.  [tutorial-catalog.js L74](./tutorial-catalog.js#L74-L74)

**061.02**  A predicted pose can be drawn while the next sample is in flight. Record the last observed tick so the prediction can be revised.  [tutorial-catalog.js L75](./tutorial-catalog.js#L75-L75)

**Try**  Mark one observed position and two predicted positions on a short route. When a new observation arrives, identify which marks can be replaced.

**Observed in the room**  Use opened Room 061 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/strawman-prediction.js L96–115](./plate/strawman-prediction.js#L96-L115) · [plate/strawman-prediction.js L121–156](./plate/strawman-prediction.js#L121-L156)

**Change or compare**  Two pose observations followed by a late correction on one axis.

**Expected**  The corrected prediction changes only the affected axis.

**Observed**  Tick 30 X/Z went from 33, 61 to 23, 61. Reading an estimate added no observations.

**Boundary or next check**  These are synthetic inputs to the native predictor. A live peer rendezvous remains unverified.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 061.30 | Previous | Keep two observed poses. |
| 061.31 | Current | Read the estimate at tick 30. |
| 061.32 | Proposed | Correct one X observation and compare the unchanged Z estimate. |

**Combine with**  [062 · Front, middle & back packs](#room-062) · [067 · Replays, Rationalizer & leagues](#room-067) · [032 · Three distance bands](#room-032)

<a id="room-062"></a>

### 062 · Front, middle & back packs

**Component**  `net-packs` · Floor (588, 334, 1038) · [tutorial-catalog.js L77–80](./tutorial-catalog.js#L77-L80) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L76-L79)

**062.01**  Rat Race groups a field of up to 100 racers into front, middle and back packs. Racers in another pack can appear through lower-frequency strawman updates.  [tutorial-catalog.js L78](./tutorial-catalog.js#L78-L78)

**062.02**  Physical rank and projected rank have separate meanings. A projected pass can appear between updates before an actual gate result establishes the order.  [tutorial-catalog.js L79](./tutorial-catalog.js#L79-L79)

**Try**  Follow two racers on opposite sides of a pack boundary. Which new observation would confirm a projected overtake?

**Observed in the room**  Use opened Room 062 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/online-pack.js L1–33](./plate/online-pack.js#L1-L33) · [plate/online-pack.js L81–85](./plate/online-pack.js#L81-L85)

**Change or compare**  Published slot, velocity and expiry.

**Expected**  Before expiry the predicted body advances. Expired movement stays capped.

**Observed**  At ticks 0, 4, 12 and 28 the displayed proxy X values were 0, 10, 30, 30 mm.

**Boundary or next check**  The sample is one published proxy. It does not measure simultaneous live users.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 062.30 | Previous | Read the newly published proxy. |
| 062.31 | Current | Sample it again at tick 12. |
| 062.32 | Proposed | Compare tick 28 against the motion limit. |

**Combine with**  [063 · Contact & rollback](#room-063) · [061 · Strawmen & peer rendezvous](#room-061) · [089 · Rat Race & course gates](#room-089)

<a id="room-063"></a>

### 063 · Contact & rollback

**Partial**  `net-contact` · Floor (792, 334, 1038) · [tutorial-catalog.js L81–86](./tutorial-catalog.js#L81-L86) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L80-L83)

**063.01**  One racer can see an overlap that the other racer never claims. Under the pack rule, unilateral contact phases through. Reciprocal claims can trigger reconciliation and rollback.  [tutorial-catalog.js L82](./tutorial-catalog.js#L82-L82)

**063.02**  A corrected result needs the participating bodies, input history and disputed tick. A screenshot of overlap gives only one view.  [tutorial-catalog.js L83](./tutorial-catalog.js#L83-L83)

**063.03**  063.33 · Alder moves right toward Beech. Delay the reply 640 ms, lose one reply and send two duplicate copies. Four deliveries reach the local exercise. Predict how many times Alder should move from that command.  [tutorial-catalog.js L84](./tutorial-catalog.js#L84-L84)

**063.04**  The command applied once. At tick 428 only Alder claimed a bump and reached 150 mm. At 436 both claimed contact. Alder held at 180 mm and Beech at 420 mm. Follow the connection to 067 to check the replay.  [tutorial-catalog.js L85](./tutorial-catalog.js#L85-L85)

**Try**  Compare two runs at the same corner. In one, a single peer reports contact. In the other, both peers report it. Predict which run needs reconciliation.

**Observed in the room**  Use opened Room 063 / 91. 4 teaching lines and 2 connected-room actions matched.

**Implementation**  [plate/pack-contact.js L1–10](./plate/pack-contact.js#L1-L10)

**Change or compare**  Approach a remote body, hold overlap, separate, then change height.

**Expected**  Closing inside the boundary can claim contact. Tangency, separation and vertical clearance do not.

**Observed**  At 300 mm, 299 mm, stationary overlap, separation and 600 mm height difference the results were false, true, false, false, false.

**Boundary or next check**  Local authority and browser exercises use one named client and a controlled peer. Independent remote computers and the cause of the original disconnect remain unverified.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 063.30 | Previous | Approach at 300 mm. |
| 063.31 | Current | Reduce separation to 299 mm. |
| 063.32 | Proposed | Repeat without closing velocity and inspect the claim. |

**063.33 · A missing reply**

Run `node tools/tutorial-063-067.mjs --delay-ms 640 --loss 1 --duplicates 2` from the source root. Predict how many times the command takes effect. The first reply is withheld. Check for four deliveries, one application and neutral sequence 5. Read the contact rows below before altering the delay.

| Tick | Alder X (mm) | Beech X (mm) | Alder rollbacks | Accepted contacts, A / B |
| --- | --- | --- | --- | --- |
| 424 | 120 | 420 | 0 | 0 / 0 |
| 428 | 150 | 420 | 1 | 0 / 0 |
| 432 | 180 | 420 | 2 | 0 / 0 |
| 436 | 180 | 420 | 2 | 1 / 1 |
| 452 | 180 | 420 | 2 | 4 / 4 |

**063.34**  Change the three arguments to 800, 2 and 3. Two retries raised the delivery count to six. Both runs applied the command once, kept the same contact rows and passed all 12 checks each. Reusing a sequence with a different direction returned a conflict. An acknowledgement for 1 instead of 2 interrupted the seat. A retired seat failed to deliver the new seat’s pending 2. The observer saw two racers and left storage unchanged.

**063.35**  The desktop check entered as Alder and pressed and released Right. Its paired seat ran on a scripted local transport. The first response was held for 641 ms and the retry arrived at 640 ms. Sequence 4 carried the same arguments both times. Four deliveries applied once. The hold ended at 450 and sequence 5 went neutral. Both full actor digests and the five rows above matched the source exercise. This does not measure internet transport.

**Inspect**  [plate/pack-contact.js L1–10](./plate/pack-contact.js#L1-L10) · [spacetimedb/src/world/pack-race.mjs L295–340](./spacetimedb/src/world/pack-race.mjs#L295-L340) · [plate/world-online.js L334–392](./plate/world-online.js#L334-L392) · [plate/world-online.js L429–457](./plate/world-online.js#L429-L457) · [plate/world-play.js L848–861](./plate/world-play.js#L848-L861) · [plate/world-play.js L889–911](./plate/world-play.js#L889-L911) · [tools/tutorial-063-067.mjs L26–42](./tools/tutorial-063-067.mjs#L26-L42) · [tools/tutorial-063-067.mjs L167–268](./tools/tutorial-063-067.mjs#L167-L268) · [tools/tutorial-063-067.mjs L269–340](./tools/tutorial-063-067.mjs#L269-L340).

**Combine with**  [062 · Front, middle & back packs](#room-062) · [067 · Replays, Rationalizer & leagues](#room-067)

<a id="room-064"></a>

### 064 · Proximity & handoff

**Partial**  `net-rings` · Floor (996, 334, 1038) · [tutorial-catalog.js L87–90](./tutorial-catalog.js#L87-L90) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L84-L87)

**064.01**  The design uses tunable rings to change a remote player’s update and interaction level as distance closes. Two nearby players can exchange the detail needed for a shared event.  [tutorial-catalog.js L88](./tutorial-catalog.js#L88-L88)

**064.02**  Whisper has its own contact condition. Seeing a strawman or entering the visible range does not establish permission to whisper or to act as a witness.  [tutorial-catalog.js L89](./tutorial-catalog.js#L89-L89)

**Try**  Place a distant observer, a nearby racer and a body in whisper contact. For each, name the observation or action the distance permits.

**Observed in the room**  Use opened Room 064 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/online-pack.js L1–13](./plate/online-pack.js#L1-L13) · [plate/strawman-prediction.js L96–115](./plate/strawman-prediction.js#L96-L115)

**Change or compare**  Proxy age and expiry.

**Expected**  A coarse estimate must stop extending travel once its motion expires.

**Observed**  The final two X samples both read 30 mm.

**Boundary or next check**  The ring count, radio range and live handoff remain design parameters. No numerical radius was assigned.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 064.30 | Previous | Read a newly published pose. |
| 064.31 | Current | Read the final permitted extrapolation. |
| 064.32 | Proposed | Request a later estimate without adding observations. |

**Combine with**  [065 · Spatial speech & whisper](#room-065) · [061 · Strawmen & peer rendezvous](#room-061) · [053 · Seams, witnesses & schisms](#room-053)

<a id="room-065"></a>

### 065 · Spatial speech & whisper

**Companion check**  `net-speech` · Floor (1200, 334, 1038) · [tutorial-catalog.js L91–94](./tutorial-catalog.js#L91-L94) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L88-L91)

**065.01**  World speech has a position and a draw distance. Text attached to a distant body can disappear when it is out of view. Local speech and direct peer delivery have different recipients.  [tutorial-catalog.js L92](./tutorial-catalog.js#L92-L92)

**065.02**  Whisper checks the eligible pair’s positions. Regular chat, a private whisper and an audio entry each carry information about the speaker and its intended audience.  [tutorial-catalog.js L93](./tutorial-catalog.js#L93-L93)

**Try**  Compare a speech marker beside its speaker with the same marker beyond the draw distance. Before sending a whisper, check body contact and the connection.

**Observed in the room**  Use opened Room 065 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/world-play.js L281–305](./plate/world-play.js#L281-L305) · [plate/wait-room-commands.js L54–81](./plate/wait-room-commands.js#L54-L81) · [tests/wait-rooms.test.mjs L11](./tests/wait-rooms.test.mjs#L11-L11)

**Change or compare**  Speaker position, room membership and recipient.

**Expected**  Speech access follows the specific room and the co-located participants.

**Observed**  The nested-room case covers speech eligibility.

**Boundary or next check**  No audio, live message, or measured distance fade was sent or observed.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 065.30 | Previous | Identify a speaker’s current room. |
| 065.31 | Current | Compare eligibility for another member of that room. |
| 065.32 | Proposed | Move the listener into a different nested room in the fixture. |

**Combine with**  [064 · Proximity & handoff](#room-064) · [033 · Read the sphere inside the minimap](#room-033) · [066 · Wait 4 Me & admission](#room-066)

<a id="room-066"></a>

### 066 · Wait 4 Me & admission

**Companion check**  `net-wait` · Floor (1404, 334, 1038) · [tutorial-catalog.js L95–98](./tutorial-catalog.js#L95-L98) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L92-L95)

**066.01**  Rooms can be nested. Capacity, approval, visibility and speech permissions apply to the selected room. Waiting for a seat and occupying a seat are distinct states.  [tutorial-catalog.js L96](./tutorial-catalog.js#L96-L96)

**066.02**  When an occupant leaves, an eligible queued visitor can advance. A child room can still count toward the enclosing room’s occupancy.  [tutorial-catalog.js L97](./tutorial-catalog.js#L97-L97)

**Try**  Give an outer room one seat. Place one visitor inside a child room and another in the queue. Predict what changes when the first visitor leaves.

**Observed in the room**  Use opened Room 066 / 91. 2 teaching lines and 2 connected-room actions matched.

**Implementation**  [plate/wait-rooms.js L61–111](./plate/wait-rooms.js#L61-L111) · [plate/wait-room-commands.js L23–54](./plate/wait-room-commands.js#L23-L54) · [tests/wait-rooms.test.mjs L11](./tests/wait-rooms.test.mjs#L11-L11)

**Change or compare**  Capacity, approval, parent and child location.

**Expected**  Waiting in a child room must be distinguished from admission to its parent.

**Observed**  The room case checks approval, conditional entry and an independent nested waitlist.

**Boundary or next check**  A networked room with real people was not opened.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 066.30 | Previous | Join the local child queue. |
| 066.31 | Current | Read the parent approval state. |
| 066.32 | Proposed | Compare the child position after conditional admission. |

**Combine with**  [078 · Wait-time verification](#room-078) · [065 · Spatial speech & whisper](#room-065)

<a id="room-067"></a>

### 067 · Replays, Rationalizer & leagues

**Companion check**  `net-replay` · Floor (1608, 334, 1038) · [tutorial-catalog.js L99–104](./tutorial-catalog.js#L99-L104) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L96-L99)

**067.01**  A Gravy Glob replay records admitted inputs and timing under an identified physics and terrain revision. Replaying that sequence can establish whether the same contacts occur.  [tutorial-catalog.js L100](./tutorial-catalog.js#L100-L100)

**067.02**  The wider Rationalizer design compares a claimed history with what the inputs and observations permit. A league can admit a particular ruleset and distinguish a stock run from a custom one.  [tutorial-catalog.js L101](./tutorial-catalog.js#L101-L101)

**067.03**  067.33 · From 063, keep the accepted right turn. In the companion test, press Left and Dash during tick 4, then let go. What should happen when the next movement tick accepts input?  [tutorial-catalog.js L102](./tutorial-catalog.js#L102-L102)

**067.04**  Dash occurred once on tick 5. The next command was neutral. The reopened recording matched all 60 bodies. A late reply for the old seat could not release the new seat’s input. The spectator watched two racers without changing their scores.  [tutorial-catalog.js L103](./tutorial-catalog.js#L103-L103)

**Try**  Hold the input tape fixed and change the movement table. Explain why a different result needs its own ruleset identity.

**Observed in the room**  Use opened Room 067 / 91. 4 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/native-exact-replay.js L91–121](./plate/native-exact-replay.js#L91-L121) · [plate/native-exact-replay.js L281–305](./plate/native-exact-replay.js#L281-L305) · [plate/world-drive-history.js L15–87](./plate/world-drive-history.js#L15-L87) · [tests/native-exact-replay.test.mjs L331](./tests/native-exact-replay.test.mjs#L331-L331)

**Change or compare**  Recorded actor seed, basis, environment, contact and movement script.

**Expected**  Only a supported environment with valid step evidence may replay as exact.

**Observed**  The handoff retained all 180 #322 steps and added five current steps. A mismatched source remains ineligible.

**Boundary or next check**  This is local replay evidence. Nothing was submitted for league credit.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 067.30 | Previous | Read the original environment identity. |
| 067.31 | Current | Replay the retained step evidence. |
| 067.32 | Proposed | Check that an unmeasured revision cannot claim an exact match. |

**067.33 · Direction at the press**

Keep a right move accepted, press left and Dash at tick 4 and release before tick 5. In the earlier version the dash disappeared and the next direction was left. In this exercise one dash was admitted on tick 5 with direction −1024. The next coarse command was neutral. Reopening matched all 60 full bodies. This is an input and replay check, separate from the browser contact exchange in [063](#room-063).

**067.34**  Use an older World recording. The original 322 archive kept its previous handling. The signed Clutch, timed press, parked Studio and combined cabinet writers produced the same 180-body sweep and the same 1280 separate ground and air samples. The two signed slopes returned 3508 / −4684 and 3219 / −4973. The older program kept 4096 / −4096.

**067.35**  The unrecognized combined reader initially stopped every predecessor at step 1. After measuring it, all 15 supported reader and writer pairs reopened 24 steps each. A mixed recording of five writers kept the original source and each appended step. A changed source and an unknown environment were rejected. Each complete 180-step source replay also resumed to 185. These exceptions apply to measured World files only.

**067.36**  Jump from the surveyed slope on Stage 005. Two original histories used to stop at ticks 56 and 97. At takeoff the body still needs one face of `s9-tee-01-005` for its next sweep. Both recordings now play through. Trim the window at tick 57 and reopen. The same face binds to the recorded collision window, including after the earlier seed expires. Changing the owner, the face or the body proof stops replay. Rails, moving faces and Void transfers stay outside this check.

**067.37**  Open the retained 18-step R11 scene and the 32-step Gravy → Runner → Gravy recording from #322. In the signed experiment, re-recording first changed velocity at tick 31. The website restores the registered input response. The original 180-step capture and a new one produced identical bodies and native steps. The two signed writers and both registered writers each reopened all 180 steps. See [tests/native-registered-runner.test.mjs L33–82](./tests/native-registered-runner.test.mjs#L33-L82).

**Jump references**  [plate/native-exact-replay.js L31–49](./plate/native-exact-replay.js#L31-L49) · [plate/native-exact-replay.js L118–148](./plate/native-exact-replay.js#L118-L148) · [plate/native-exact-replay.js L228–248](./plate/native-exact-replay.js#L228-L248) · [tests/native-exact-replay.test.mjs L464–524](./tests/native-exact-replay.test.mjs#L464-L524) · [tests/jungle-recording.test.mjs L22–42](./tests/jungle-recording.test.mjs#L22-L42) · [tests/jungle-recording.test.mjs L64–105](./tests/jungle-recording.test.mjs#L64-L105).

**Inspect**  [plate/plate-runtime.js L1274–1308](./plate/plate-runtime.js#L1274-L1308) · [plate/plate-runtime.js L1490–1534](./plate/plate-runtime.js#L1490-L1534) · [plate/strawman-turn.js L16–50](./plate/strawman-turn.js#L16-L50) · [plate/native-exact-replay.js L281–305](./plate/native-exact-replay.js#L281-L305) · [plate/world-drive-history.js L15–87](./plate/world-drive-history.js#L15-L87) · [tools/tutorial-063-067.mjs L138–166](./tools/tutorial-063-067.mjs#L138-L166) · [tools/tutorial-063-067.mjs L340–408](./tools/tutorial-063-067.mjs#L340-L408) · [tests/native-exact-replay.test.mjs L331–396](./tests/native-exact-replay.test.mjs#L331-L396).

**Combine with**  [001 · Three runs, one input](#room-001) · [068 · Encyclopedia of Proofs](#room-068) · [088 · Gravy Globs & equipment](#room-088)

<a id="room-068"></a>

### 068 · Encyclopedia of Proofs

**Deferred**  `net-proof` · Floor (1812, 334, 1038) · [tutorial-catalog.js L105–108](./tutorial-catalog.js#L105-L108) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L100-L103)

**068.01**  A source receipt binds a source identity, a version fingerprint and an excerpt to a claim. The excerpt gives another reader a precise place to inspect.  [tutorial-catalog.js L106](./tutorial-catalog.js#L106-L106)

**068.02**  Two copies of one receipt trace back to one observation. Independent witnesses can add evidence from a different origin.  [tutorial-catalog.js L107](./tutorial-catalog.js#L107-L107)

**Try**  Trace an invoice and its receipt to the cited source. Count how many separate observations actually support the stated delivery.

**Observed in the room**  Use opened Room 068 / 91. 2 teaching lines and 3 connected-room actions matched.

**Scope**  This room remains part of the route. The activity belongs to a deferred app or service. The verified action here is reading the existing script and returning through its links. No component edit, outside-app result or comparison run was recorded. The shared instructor and navigation are implemented at [tutorial-panel.js L126–172](./tutorial-panel.js#L126-L172) · [tutorial-panel.js L220–264](./tutorial-panel.js#L220-L264).

**Combine with**  [069 · TextMe & Axiom Gauge](#room-069) · [059 · Scaling Veridical Realities](#room-059) · [075 · Dire Custody](#room-075)

<a id="room-069"></a>

### 069 · TextMe & Axiom Gauge

**Deferred**  `net-textme` · Floor (2016, 334, 1038) · [tutorial-catalog.js L109–113](./tutorial-catalog.js#L109-L113) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L104-L108)

**069.01**  TextMe represents invoices and receipts. A receipt can refer to an invoice by identifier and fingerprint. A document can also cite an Encyclopedia of Proofs excerpt.  [tutorial-catalog.js L110](./tutorial-catalog.js#L110-L110)

**069.02**  Software and protocols can compete as candidate standards. A ballot and an Axiom Gauge assessment identify a version, criteria and evidence. A popular candidate and a successful usability trial answer different questions.  [tutorial-catalog.js L111](./tutorial-catalog.js#L111-L111)

**069.03**  In the courtyard Gauge, open a category to see its definition and measured viewing cost. Subscribe to cover that cost. A super subscription adds a donation while preserving one vote per subscriber.  [tutorial-catalog.js L112](./tutorial-catalog.js#L112-L112)

**Try**  Compare two versions of one invoicing standard. Attach a trial result to the version that was actually tried.

**Observed in the room**  Use opened Room 069 / 91. 3 teaching lines and 2 connected-room actions matched.

**Scope**  This room remains part of the route. The activity belongs to a deferred app or service. The verified action here is reading the existing script and returning through its links. No component edit, outside-app result or comparison run was recorded. The shared instructor and navigation are implemented at [tutorial-panel.js L126–172](./tutorial-panel.js#L126-L172) · [tutorial-panel.js L220–264](./tutorial-panel.js#L220-L264).

**Combine with**  [068 · Encyclopedia of Proofs](#room-068) · [075 · Dire Custody](#room-075)

<a id="room-070"></a>

### 070 · Metering a network action

**Component**  `net-tariff` · Floor (2220, 334, 1038) · [tutorial-catalog.js L114–117](./tutorial-catalog.js#L114-L117) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L109-L112)

**070.01**  A network receipt can report observed bytes, time or other measurements. A publisher can specify rates per transport and a fixed fee in integer subunits.  [tutorial-catalog.js L115](./tutorial-catalog.js#L115-L115)

**070.02**  A missing measurement leaves a cost unresolved if its rate is nonzero. A known zero rate gives that term a cost of zero.  [tutorial-catalog.js L116](./tutorial-catalog.js#L116-L116)

**Try**  A request has a known byte count and an unknown energy reading. Predict what can be quoted with a zero energy rate, then with a positive rate.

**Observed in the room**  Use opened Room 070 / 91. 2 teaching lines and 2 connected-room actions matched.

**Implementation**  [plate/network-tariff.js L1–27](./plate/network-tariff.js#L1-L27)

**Change or compare**  In the local arithmetic example, use 7 request bytes, a fixed 2, and a rate of 1 per request byte.

**Expected**  A missing measurement should prevent a total only when it carries a nonzero rate.

**Observed**  Unknown energy at rate 1 returned no total. Explicit zero energy rate gave 9 example subunits.

**Boundary or next check**  The rates are test inputs with no currency or service transaction.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 070.30 | Previous | Keep the request at seven bytes. |
| 070.31 | Current | Quote with missing energy and a nonzero rate. |
| 070.32 | Proposed | Keep the missing reading and explicitly set the energy rate to zero. |

**Combine with**  [069 · TextMe & Axiom Gauge](#room-069) · [060 · Local play & online admission](#room-060)

<a id="room-071"></a>

### 071 · Spectator & official screens

**Companion check**  `net-spectate` · Floor (2424, 334, 1038) · [tutorial-catalog.js L118–121](./tutorial-catalog.js#L118-L121) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L113-L116)

**071.01**  A race viewer samples a feed without taking a player seat. A local program view or cabinet feed can display the result from its own camera.  [tutorial-catalog.js L119](./tutorial-catalog.js#L119-L119)

**071.02**  The official Rat Race screen design adds a limited count, viewer-based size and authentication. An attached video source alone supplies none of those guarantees.  [tutorial-catalog.js L120](./tutorial-catalog.js#L120-L120)

**Try**  Compare the identity of a racer, the source of a screen and the audience of a broadcast. Identify which record would authorize an official screen.

**Observed in the room**  Use opened Room 071 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/race-spectator-panel.js L21–60](./plate/race-spectator-panel.js#L21-L60) · [plate/race-spectator-panel.js L105–127](./plate/race-spectator-panel.js#L105-L127) · [tests/registered-race-spectator.test.mjs L33](./tests/registered-race-spectator.test.mjs#L33-L33)

**Change or compare**  Published positions, active feed and signed landmarks.

**Expected**  Keep registered landmarks at both empty and populated samples.

**Observed**  The local race case checks zero and 100 published positions.

**Boundary or next check**  A sample count does not certify concurrent users, authorization or an official broadcast.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 071.30 | Previous | Inspect the empty registered feed. |
| 071.31 | Current | Supply 100 locally published positions. |
| 071.32 | Proposed | Compare the retained course landmarks with the empty feed. |

**Combine with**  [086 · Screen feeds & OBS](#room-086) · [089 · Rat Race & course gates](#room-089) · [068 · Encyclopedia of Proofs](#room-068)

## Field delivery

<a id="room-072"></a>

### 072 · Food delivery

**Deferred**  `field-delivery` · Floor (180, 334, 1270) · [tutorial-lessons-field.js L6–13](./tutorial-lessons-field.js#L6-L13) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-field.js#L6-L13)

**072.01**  Follow a vegetarian meal from the kitchen to the requested drop point. The map shows where to leave it. Vector Traversal describes the trip. Dire Custody records who holds the meal and who receives it.  [tutorial-lessons-field.js L8](./tutorial-lessons-field.js#L8-L8)

**072.02**  The courtyard has a playable counter-to-counter delivery. Its Restaurants & routing panel also has a separate device-local log for participant-reported physical pickups and receipts.  [tutorial-lessons-field.js L9](./tutorial-lessons-field.js#L9-L9)

**Try**  At the Backup Strats counter, choose Fruit bowl, select another restaurant and pick it up. Read the in-transit label before carrying it to the receiving counter. Hand over intact food there and read the receipt.

**Observed in the room**  Use opened Room 072 / 91. 2 teaching lines and 4 connected-room actions matched.

**Scope**  This room remains part of the route. The activity belongs to a deferred app or service. The verified action here is reading the existing script and returning through its links. No component edit, outside-app result or comparison run was recorded. The shared instructor and navigation are implemented at [tutorial-panel.js L126–172](./tutorial-panel.js#L126-L172) · [tutorial-panel.js L220–264](./tutorial-panel.js#L220-L264).

**Combine with**  [073 · House layout & drop point](#room-073) · [074 · Vector Traversal](#room-074) · [075 · Dire Custody](#room-075) · [076 · QR delivery anchors](#room-076)

<a id="room-073"></a>

### 073 · House layout & drop point

**Deferred**  `field-footprint` · Floor (384, 334, 1270) · [tutorial-lessons-field.js L15–22](./tutorial-lessons-field.js#L15-L22) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-field.js#L15-L22)

**073.01**  A resident can contribute a small, accurate part of the map by drawing a home to scale. Spend the polygon budget on the turns, floor changes and entrances that determine where a carrier can go.  [tutorial-lessons-field.js L17](./tutorial-lessons-field.js#L17-L17)

**073.02**  In this exercise, a front door and side porch share the same address. A single marker for the building leaves both options open. A marker beside the side-porch bench identifies one exact drop point.  [tutorial-lessons-field.js L18](./tutorial-lessons-field.js#L18-L18)

**Try**  In the plate editor, set a placement and choose Place delivery exercise. It adds a 240 × 180 house and a separate green drop pad. Start at the gap in the front wall, cross the room and leave through the side opening onto the porch. The center of the pad beside the bench is the exact target. Select the house and choose Decompile to move its walls individually.

**Observed in the room**  Use opened Room 073 / 91. 2 teaching lines and 4 connected-room actions matched.

**Scope**  This room remains part of the route. The activity belongs to a deferred app or service. The verified action here is reading the existing script and returning through its links. No component edit, outside-app result or comparison run was recorded. The shared instructor and navigation are implemented at [tutorial-panel.js L126–172](./tutorial-panel.js#L126-L172) · [tutorial-panel.js L220–264](./tutorial-panel.js#L220-L264).

**Combine with**  [043 · Spend polygons on the footprint](#room-043) · [046 · Build and reuse a named piece](#room-046) · [072 · Food delivery](#room-072) · [076 · QR delivery anchors](#room-076)

<a id="room-074"></a>

### 074 · Vector Traversal

**Partial**  `field-traversal` · Floor (588, 334, 1270) · [tutorial-lessons-field.js L24–35](./tutorial-lessons-field.js#L24-L35) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-field.js#L24-L31)

**074.01**  A plan describes a route. A recording preserves observations. In local World, open Vector Traversal → Import Android walk/run or Car + Foot. Use an Android walk you control for the itinerary and keep two saved drives available.  [tutorial-lessons-field.js L26](./tutorial-lessons-field.js#L26-L26)

**074.02**  Exercise 74.1 · For a combined Car + Foot history, choose Next Car → Foot and Next coverage gap. Read the trip time and session time separately. A missing sample leaves an interval of uncertainty. Export original keeps the file. This history plays on a timeline and stays out of the itinerary picker.  [tutorial-lessons-field.js L27](./tutorial-lessons-field.js#L27-L27)

**074.03**  For the separate walk, open Drive and walk itineraries and choose New itinerary. Append drive, Append phone segment, then Append drive again. Reopen the itinerary and read the source and clock of each leg. The order alone cannot fill a gap or prove a handoff.  [tutorial-lessons-field.js L28](./tutorial-lessons-field.js#L28-L28)

**074.04**  Open the saved walk. Choose Place replay in local scene and confirm its anchor. Watch the ghost during the walk. A car interval leaves a gap. Local traversal replay → Remove replay clears the scene and keeps the recording for another visit.  [tutorial-lessons-field.js L29](./tutorial-lessons-field.js#L29-L29)

**074.05**  Try the same drive on both sides of a walk. Select the phone leg. In Align clocks and Register coordinates, 1 and 3 identify the two occurrences. Move one earlier. The numbers follow the new order and each match stays with its own occurrence.  [tutorial-lessons-field.js L30](./tutorial-lessons-field.js#L30-L30)

**074.06**  Place a walking replay again. In Saved work → Courtyard movement recorder, choose Freeze current sphere, then Step branch. The ghost waits during the trial. Return to parked player to resume the original clock. An unexpected rewind stops the replay.  [tutorial-lessons-field.js L31](./tutorial-lessons-field.js#L31-L31)

**Try**  Follow the three legs in order. Which observations are stored? Which connection is unknown? Place the saved walk again after removing it. The itinerary keeps references to separate legs. A single continuous three-leg ghost is still unverified.

**Observed in the room**  Use opened Room 074 / 91. 6 teaching lines and 4 connected-room actions matched.

**Implementation**  [plate/plate-ui.js L4342–4358](./plate/plate-ui.js#L4342-L4358) · [plate/plate-ui.js L4379–4385](./plate/plate-ui.js#L4379-L4385) · [plate/plate-ui.js L4449–4476](./plate/plate-ui.js#L4449-L4476) · [plate/traversal-commands.js L39–65](./plate/traversal-commands.js#L39-L65) · [plate/traversal-itinerary.js L24–126](./plate/traversal-itinerary.js#L24-L126) · [plate/phone-traversal-commands.js L197–213](./plate/phone-traversal-commands.js#L197-L213) · [plate/traversal-scene.js L26–143](./plate/traversal-scene.js#L26-L143)

**Change or compare**  Use your own two retained drives and one consented Android walk. The test uses only synthetic points.

**Expected**  The itinerary must reopen with three ordered source references. A local ghost follows a saved walking segment, leaves gaps in unsupported intervals and never moves the real body.

**Observed**  Reopened observed 1 (vehicle segment) → phone 0 (phone segment) → observed 2 (vehicle segment). Alignment matches 0. Walking ghost X 570 → 599.00390625. At the car interval the result was “Gap · Car component”. Remove replay retained the source and parked actor. A second placement at the same anchor reproduced the first sample exactly.

**Boundary or next check**  The anchor is local to the visit. The saved recording must be placed again. No invented bridge, continuous three-leg avatar, physical Android capture or remote witness is established.

**Ordered replay exercise**

| Step | One operation | Expected and observed |
| --- | --- | --- |
| 074.10 | Open Vector Traversal from Apps. | The registered record app opened. |
| 074.11 | Import Android walk/run. | The phone record retained all three synthetic samples. |
| 074.12 | Choose Drive and walk itineraries → New itinerary. | A local empty itinerary opened. |
| 074.13 | Append drive. | Drive segment 1 was first. |
| 074.14 | Append phone segment. | Phone segment 0 was second. |
| 074.15 | Append drive. | Drive segment 2 was third. |
| 074.16 | Reopen from a fresh visit. | The three references and separate clocks survived. No alignment was manufactured. |
| 074.17 | Open the saved phone record and choose Place replay in local scene. | The confirmation carried anchor `570 749 -6531 0`. |
| 074.18 | Confirm and advance the native scene clock. | The ghost moved across the two walking samples. The car interval produced a gap. |
| 074.19 | Choose Local traversal replay → Remove replay. | The ghost disappeared. The stored observations and actor were preserved. |
| 074.20 | Open the same record and place it again at the saved input coordinates. | The initial ghost sample matched exactly. Remove replay cleared it again. |
| 074.21 | Append the same drive on either side of a phone leg. Choose the phone leg → Align clocks. | With identical drive metadata the options began 1. and 3., in itinerary order. |
| 074.22 | Return to the phone leg → Register coordinates. | The same two positions distinguished the choices here too. |
| 074.23 | Match the first occurrence by clock and the last by frame. Move the last drive up twice and reopen. | Labels now showed 1. and 2. The coordinate match followed the new first occurrence. The clock match followed the new second. No saved observation changed. |
| 074.24 | Place a walk beginning at 215 ms at scene tick 0. Advance 24 ticks. | At 120 Hz the expected and observed time was 415 ms. Ghost X was 459.80078125 in the local runtime fixture. |
| 074.25 | In Saved work → Courtyard movement recorder choose Freeze current sphere. Select right and 12 ticks, then Step branch. | At detached tick 36 no local ghost was sampled. Both beginning and confirming another placement were refused. |
| 074.26 | Run the detached body another ten ticks. Choose Pause branch, then Return to parked player. | Detached tick 46 stayed blank. Original tick 24 returned with the same 415 ms sample. Tick 25 read 423 ms. The original body and recording matched and peer count stayed zero. The flight branch also passed. |
| 074.27 | In the test install at 223, sample 226 then 232 twice, then feed 226 again. | Equal ticks were legal. The backward jump stopped the replay, including later 232. A fresh placement worked. |
| 074.28 | In the test install at 50, sample 170 and repeat the skipped car interval at 230. | Forward 350 resumed walking. A separate 230 → 170 rollback stopped playback. Skipped time counts. |
| 074.29 | Test the visit boundary with changed tokens, clocks, terrain and arrivals. | A stale branch at the same tick, wrong return, missing freeze proof, changed history or new visit stopped the projection. Ordinary tile streaming kept it alive. A changed base or layout ended it. Removal cleared the association and a late return left a replacement alone. |

074.21–29 use synthetic samples. Exact ticks are controlled in the source tests. A person can use Step branch and Return to parked player without timing a keypress. The projection is local display data. Nothing here establishes continuous personal tracking or autonomous switching between phone and vehicle.

**Check the rendered route**  The private handoff includes a separate 601-sample synthetic walk. Import 074-walk.json through Vector Traversal → Import Android walk/run. Choose Place replay in local scene and confirm the offered anchor. In Chromium a sphere appeared to the right of the player. Freeze current sphere parked the original at tick 16380. The recorder can keep a previously drawn image under its menu. Resizing from 800 to 804 pixels wide and back caused a fresh paint at the same tick. The detached image no longer contained the ghost. Step right 12 ticks moved only the detached actor. Return to parked player restored the original position and the visible projection. Remove replay cleared it.

**Keep the trials separate**  One earlier visit kept displaying 21457 ms even after return. A fresh pass with a rightward step and the same 120-tick backward and 12-tick right branch restored the parked actor. The replay display advanced from 10540 ms before branching to 23407 ms afterward and 30665 ms after moving left. The menu readings include ordinary play outside the branch. The initial stall remains unexplained. The synthetic browser itinerary showed positions 1 and 3, then 1 and 2 after moving the walk. The tests in 074.21–23 verify saved matches separately.

**Inspect**  [plate/plate-ui.js L4803–4816](./plate/plate-ui.js#L4803-L4816) · [plate/plate-ui.js L5044–5045](./plate/plate-ui.js#L5044-L5045) · [plate/traversal-itinerary.js L84–112](./plate/traversal-itinerary.js#L84-L112) · [plate/traversal-scene.js L15–65](./plate/traversal-scene.js#L15-L65) · [plate/traversal-scene.js L68–120](./plate/traversal-scene.js#L68-L120) · [plate/world-play.js L711–751](./plate/world-play.js#L711-L751) · [plate/plate-runtime.js L1787–1817](./plate/plate-runtime.js#L1787-L1817) · [plate/plate-ui.js L4342–4353](./plate/plate-ui.js#L4342-L4353) · [plate/plate-ui.js L5009–5013](./plate/plate-ui.js#L5009-L5013) · [plate/development-commands.js L131–140](./plate/development-commands.js#L131-L140) · [plate/native-recorder-commands.js L119–161](./plate/native-recorder-commands.js#L119-L161) · [tests/tutorial-74-traversal.test.mjs L25–75](./tests/tutorial-74-traversal.test.mjs#L25-L75) · [tests/tutorial-74-traversal.test.mjs L77–124](./tests/tutorial-74-traversal.test.mjs#L77-L124) · [tests/tutorial-74-traversal.test.mjs L126–197](./tests/tutorial-74-traversal.test.mjs#L126-L197) · [tests/traversal-scene-residency.test.mjs L32–87](./tests/traversal-scene-residency.test.mjs#L32-L87).

| Step | Comparison | Instruction |
| --- | --- | --- |
| 074.30 | Previous | Retain two drive segments and a walking recording. |
| 074.31 | Current | Reopen the ordered three references. |
| 074.32 | Proposed | Place the walking record again after removing the replay. |

**074.33 · Two exits in a recorded timeline**

From local World, choose Menu → Search → Vector Traversal → Import Android walk/run or Car + Foot. In the handoff use the synthetic `vector-two-exits.json` fixture. Confirm Private · Unverified · Unranked. No account or phone is needed. This file is a combined history. Use the separate walk for the ghost and the itinerary above.

| Step | Action | Expected and observed session time |
| --- | --- | --- |
| 074.34 | Choose Next Car → Foot. | Walk at 8100 ms. The synthetic phone clock read 10000008223123457 ns. The last car sample was at 93787 trip ms. |
| 074.35 | Choose it again. | Run at 20100 ms. The synthetic phone clock read 10000020223987653 ns. The last car sample was at 13003 trip ms. |
| 074.36 | Cycle Next coverage gap. | Uncertain [4000, 8000), missing 107–108 between 13500 and 14250, uncertain [16000, 20000) and [24000, 24250). Gaps stay empty. |
| 074.37 | Export original, reimport and reopen the saved history. | 19003 bytes, 59 observations in original order and all 24 nanosecond values. One retained entry. The late car rows did not rewrite the original file. |

**074.38**  A wrong clock, inconsistent gap, invalid version or rounded timestamp was refused. A stale picker did not retain a file. Legacy phone steps still open. The two exits are inferred from observations. Their exact crossing times are unknown. Neither a combined phone recorder nor a continuous three-leg ghost has been established.

**074.39**  Seek to 13800 ms inside the missing car samples. The browser displayed Car sample gap. Playing forward reached 14361 ms and Pause held 14744 ms on this run. Four exports across reimport and a page refresh were byte-identical to the input. The combined-history viewer offered no itinerary or local ghost placement. These checks used synthetic data on the pre-replay-fix build `48c2c8f57e65`.

**074.40**  On desktop build `813d72888466`, repeat the walk and choose Freeze. The measured tick was 2842. Backward for 120 ticks reached 2962. Right for 12 reached 2974. Run and Pause stopped this branch at 3195. Return restored (512.458251953125, −318.455322265625, −6531). The clock read 7857 ms before the branch and 20240 ms after return. Moving left, jumping and moving forward gave 25107, 31132 and 37648 ms. Remove replay cleared the projection. Menu timings vary. This run did not reproduce or explain the previous 21457 ms stall.

**Inspect**  [plate/traversal-commands.js L53–66](./plate/traversal-commands.js#L53-L66) · [plate/traversal-commands.js L178–192](./plate/traversal-commands.js#L178-L192) · [plate/phone-traversal-commands.js L16–38](./plate/phone-traversal-commands.js#L16-L38) · [plate/phone-traversal-commands.js L191–223](./plate/phone-traversal-commands.js#L191-L223) · [plate/vector-history.js L60–151](./plate/vector-history.js#L60-L151) · [plate/vector-history.js L165–215](./plate/vector-history.js#L165-L215) · [plate/traversal-catalog.js L81–95](./plate/traversal-catalog.js#L81-L95) · [plate/custody-routes.js L66–76](./plate/custody-routes.js#L66-L76) · [tests/phone-traversal-commands.test.mjs L414–550](./tests/phone-traversal-commands.test.mjs#L414-L550).

**Combine with**  [072 · Food delivery](#room-072) · [075 · Dire Custody](#room-075) · [077 · PassApp & the mapped world](#room-077) · [073 · House layout & drop point](#room-073)

<a id="room-075"></a>

### 075 · Dire Custody

**Deferred**  `field-custody` · Floor (792, 334, 1270) · [tutorial-lessons-field.js L37–45](./tutorial-lessons-field.js#L37-L45) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-field.js#L33-L41)

**075.01**  Custody follows an identified payload. In a delivery, a pickup changes its holder from the sender to the carrier. Acknowledgement by the receiving party records the intact handoff. A carrier can reach the building while still holding the food.  [tutorial-lessons-field.js L39](./tutorial-lessons-field.js#L39-L39)

**075.02**  A digital asset can stay in custody indefinitely. The owner may hold it personally or entrust it to another holder. Title and custody can change at different times. For digital money, the receipt also identifies the amount and unit.  [tutorial-lessons-field.js L40](./tutorial-lessons-field.js#L40-L40)

**075.03**  A carrier chooses whether to record the trip. In the architect’s dispatch example, a carrier shares a private traversal with the dispatcher, who sends an approximate location to the receiver.  [tutorial-lessons-field.js L41](./tutorial-lessons-field.js#L41-L41)

**Try**  Trace a fruit bowl through kitchen, carrier and recipient. At the moment the carrier reaches the porch with the bowl still in hand, name the holder. After the intact handoff, name the holder again.

**Observed in the room**  Use opened Room 075 / 91. 3 teaching lines and 3 connected-room actions matched.

**Scope**  This room remains part of the route. The activity belongs to a deferred app or service. The verified action here is reading the existing script and returning through its links. No component edit, outside-app result or comparison run was recorded. The shared instructor and navigation are implemented at [tutorial-panel.js L126–172](./tutorial-panel.js#L126-L172) · [tutorial-panel.js L220–264](./tutorial-panel.js#L220-L264).

**Combine with**  [072 · Food delivery](#room-072) · [074 · Vector Traversal](#room-074) · [076 · QR delivery anchors](#room-076)

<a id="room-076"></a>

### 076 · QR delivery anchors

**Deferred**  `field-qr` · Floor (996, 334, 1270) · [tutorial-lessons-field.js L47–54](./tutorial-lessons-field.js#L47-L54) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-field.js#L43-L50)

**076.01**  The QR delivery app builds a map from points of interest. A basic camera can read a printed QR. In the same design, a photo of a recognizable feature can be matched to its place. The carrier can add a misleading entrance as a false lead so the next delivery can avoid it.  [tutorial-lessons-field.js L49](./tutorial-lessons-field.js#L49-L49)

**076.02**  An observer can record that an expected marker is missing or damaged. That observation can update the map. An intact-food acknowledgement answers a different question about the payload.  [tutorial-lessons-field.js L50](./tutorial-lessons-field.js#L50-L50)

**Try**  The side porch matches the drawing, but its printed marker is gone. Record the missing marker as an observation in the example. Which fact still needs the recipient to confirm? Receipt of the intact meal.

**Observed in the room**  Use opened Room 076 / 91. 2 teaching lines and 3 connected-room actions matched.

**Scope**  This room remains part of the route. The activity belongs to a deferred app or service. The verified action here is reading the existing script and returning through its links. No component edit, outside-app result or comparison run was recorded. The shared instructor and navigation are implemented at [tutorial-panel.js L126–172](./tutorial-panel.js#L126-L172) · [tutorial-panel.js L220–264](./tutorial-panel.js#L220-L264).

**Combine with**  [073 · House layout & drop point](#room-073) · [075 · Dire Custody](#room-075) · [079 · Download Patrol](#room-079)

<a id="room-077"></a>

### 077 · PassApp & the mapped world

**Deferred**  `field-passapp` · Floor (1200, 334, 1270) · [tutorial-lessons-field.js L56–63](./tutorial-lessons-field.js#L56-L63) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-field.js#L52-L59)

**077.01**  The PassApp building on the Dev Spiral is the designed entrance to the mapped physical world. Its non-Euclidean interior leads to the PassApp server. A route drawn or observed in the world can acquire landmarks through repeated visits.  [tutorial-lessons-field.js L58](./tutorial-lessons-field.js#L58-L58)

**077.02**  In the PassApp design, observations update a geared avatar. A point of interest can be a recognizable entrance. Marking a misleading entrance as a false lead helps the next visitor find the correct one.  [tutorial-lessons-field.js L59](./tutorial-lessons-field.js#L59-L59)

**Try**  Two visits end at different sides of the same building. Put the incorrect entrance and the confirmed drop point on the practice map as separate observations. Which one should guide the next delivery?

**Observed in the room**  Use opened Room 077 / 91. 2 teaching lines and 4 connected-room actions matched.

**Scope**  This room remains part of the route. The activity belongs to a deferred app or service. The verified action here is reading the existing script and returning through its links. No component edit, outside-app result or comparison run was recorded. The shared instructor and navigation are implemented at [tutorial-panel.js L126–172](./tutorial-panel.js#L126-L172) · [tutorial-panel.js L220–264](./tutorial-panel.js#L220-L264).

**Combine with**  [073 · House layout & drop point](#room-073) · [074 · Vector Traversal](#room-074) · [076 · QR delivery anchors](#room-076) · [078 · Wait-time verification](#room-078)

<a id="room-078"></a>

### 078 · Wait-time verification

**Deferred**  `field-wait` · Floor (1404, 334, 1270) · [tutorial-lessons-field.js L65–72](./tutorial-lessons-field.js#L65-L72) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-field.js#L61-L68)

**078.01**  Decentralized Wait Time Verification is a PassApp feature. The timer begins at a particular waiting event. A nearby independent observer can corroborate where the participant joined the queue and whether the participant stayed.  [tutorial-lessons-field.js L67](./tutorial-lessons-field.js#L67-L67)

**078.02**  Joining, yielding, taking a place and leaving are distinct events. An endpoint marker identifies the queue being observed.  [tutorial-lessons-field.js L68](./tutorial-lessons-field.js#L68-L68)

**Try**  Two timers both read five minutes. One started in the queue, the other on the next street. Name the observation needed before treating them as evidence of the same wait.

**Observed in the room**  Use opened Room 078 / 91. 2 teaching lines and 3 connected-room actions matched.

**Scope**  This room remains part of the route. The activity belongs to a deferred app or service. The verified action here is reading the existing script and returning through its links. No component edit, outside-app result or comparison run was recorded. The shared instructor and navigation are implemented at [tutorial-panel.js L126–172](./tutorial-panel.js#L126-L172) · [tutorial-panel.js L220–264](./tutorial-panel.js#L220-L264).

**Combine with**  [077 · PassApp & the mapped world](#room-077) · [076 · QR delivery anchors](#room-076) · [079 · Download Patrol](#room-079)

<a id="room-079"></a>

### 079 · Download Patrol

**Deferred**  `field-download-patrol` · Floor (1608, 334, 1270) · [tutorial-lessons-field.js L74–81](./tutorial-lessons-field.js#L74-L81) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-field.js#L70-L77)

**079.01**  Download Patrol routes a request for work or an observation to someone able to perform it. A request can cover one specific spot. Several spot requests can make up a route. The qualifications depend on the work.  [tutorial-lessons-field.js L76](./tutorial-lessons-field.js#L76-L76)

**079.02**  A field observer checking the porch can report that its marker vanished. An independent second observation can strengthen that finding. The carrier and the observer have different obligations.  [tutorial-lessons-field.js L77](./tutorial-lessons-field.js#L77-L77)

**Try**  Assign one job to the person carrying the meal and another to the person checking the marker. Which report updates the map? Which handoff updates the delivery?

**Observed in the room**  Use opened Room 079 / 91. 2 teaching lines and 3 connected-room actions matched.

**Scope**  This room remains part of the route. The activity belongs to a deferred app or service. The verified action here is reading the existing script and returning through its links. No component edit, outside-app result or comparison run was recorded. The shared instructor and navigation are implemented at [tutorial-panel.js L126–172](./tutorial-panel.js#L126-L172) · [tutorial-panel.js L220–264](./tutorial-panel.js#L220-L264).

**Combine with**  [072 · Food delivery](#room-072) · [076 · QR delivery anchors](#room-076) · [080 · Dispatch & route sharing](#room-080)

<a id="room-080"></a>

### 080 · Dispatch & route sharing

**Deferred**  `field-dispatch` · Floor (1812, 334, 1270) · [tutorial-lessons-field.js L83–90](./tutorial-lessons-field.js#L83-L90) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-field.js#L79-L86)

**080.01**  A carrier can take a dispatch or self-dispatch under the Dire Custody design. The carrier can choose to share an observed route privately with the dispatcher. The dispatcher can give the receiver an approximate location.  [tutorial-lessons-field.js L85](./tutorial-lessons-field.js#L85-L85)

**080.02**  A recipient waiting at the porch can receive an arrival estimate while the carrier retains custody. An intact handoff changes the holder. The field-observation service in the archived design is named Download Patrol.  [tutorial-lessons-field.js L86](./tutorial-lessons-field.js#L86-L86)

**Try**  Draw three columns for carrier, dispatcher and recipient. For each, write which location information the participant receives and whether that participant holds the meal.

**Observed in the room**  Use opened Room 080 / 91. 2 teaching lines and 3 connected-room actions matched.

**Scope**  This room remains part of the route. The activity belongs to a deferred app or service. The verified action here is reading the existing script and returning through its links. No component edit, outside-app result or comparison run was recorded. The shared instructor and navigation are implemented at [tutorial-panel.js L126–172](./tutorial-panel.js#L126-L172) · [tutorial-panel.js L220–264](./tutorial-panel.js#L220-L264).

**Combine with**  [079 · Download Patrol](#room-079) · [076 · QR delivery anchors](#room-076) · [077 · PassApp & the mapped world](#room-077)

<a id="room-081"></a>

### 081 · Real-world Maximal Madness

**Deferred**  `field-madness` · Floor (2016, 334, 1270) · [tutorial-lessons-field.js L92–99](./tutorial-lessons-field.js#L92-L99) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-lessons-field.js#L88-L95)

**081.01**  In the Max Level Madness presentation, the game opens into the real world through its QR system and delivery app. Earlier Max Level Madness designs also describe physical objects that supply inputs for a playable character.  [tutorial-lessons-field.js L94](./tutorial-lessons-field.js#L94-L94)

**081.02**  In that design, a scan can record silhouette, curvature, material or color zones. Each game defines how those observations affect play. The same engine can represent a mapped place or a scanned object while keeping their meanings distinct.  [tutorial-lessons-field.js L95](./tutorial-lessons-field.js#L95-L95)

**Try**  Compare a scan of a painted sphere with a scan of the porch marker. Which observations describe the shape of a possible avatar? Which identify the requested drop point?

**Observed in the room**  Use opened Room 081 / 91. 2 teaching lines and 3 connected-room actions matched.

**Scope**  This room remains part of the route. The activity belongs to a deferred app or service. The verified action here is reading the existing script and returning through its links. No component edit, outside-app result or comparison run was recorded. The shared instructor and navigation are implemented at [tutorial-panel.js L126–172](./tutorial-panel.js#L126-L172) · [tutorial-panel.js L220–264](./tutorial-panel.js#L220-L264).

**Combine with**  [076 · QR delivery anchors](#room-076) · [073 · House layout & drop point](#room-073) · [077 · PassApp & the mapped world](#room-077)

## Games & controls

<a id="room-082"></a>

### 082 · Teach a script

**Measured**  `play-teach` · Floor (180, 286, 1502) · [tutorial-catalog.js L143–148](./tutorial-catalog.js#L143-L148) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L120-L125)

**082.01**  A lesson is a title, a sequence of teaching lines and a practical exercise. The bot supplies the voice and identity. The same lesson can be taught by any selected instructor.  [tutorial-catalog.js L144](./tutorial-catalog.js#L144-L144)

**082.02**  Open Write a teaching script, give the lesson a title and enter one line per step. Save it in this room, then switch instructors and read the same script again.  [tutorial-catalog.js L145](./tutorial-catalog.js#L145-L145)

**082.03**  Return to local play. Open Saved work, MAX Studio, Game brief and New brief. Describe loading a van in 60 seconds, choose trunk space and supplies, then select Draft locally.  [tutorial-catalog.js L146](./tutorial-catalog.js#L146-L146)

**082.04**  In Review edits, check the six placements. Choose Swap east and west, then check the new positions. Approve the private fork, press Play, carry an item to the van and Stow. Discard to return to your parked World.  [tutorial-catalog.js L147](./tutorial-catalog.js#L147-L147)

**Try**  Write two lines that distinguish arriving at a porch from handing over a meal. Ask two different bots to teach them.

**Observed in the room**  Use opened Room 082 / 91. 4 teaching lines and 2 connected-room actions matched. B0002 and B0003 retained the same two-line local script. Original lesson restored.

**Implementation**  [tutorial-panel.js L173–215](./tutorial-panel.js#L173-L215) · [plate/sandbox-population.js L84–116](./plate/sandbox-population.js#L84-L116)

**Change or compare**  Choose Write a teaching script, a title, two lines, one exercise and two different instructors.

**Expected**  Saving changes the local script for the same room ID. Restoring the engine lesson keeps that ID.

**Observed**  B0002 and B0003 presented the same local text. Teach engine lesson restored the built-in line.

**Boundary or next check**  Guest browser storage was replaced by test memory. Read aloud, persistence across real profiles and the Studio subtask were not exercised.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 082.30 | Previous | Read the built-in line. |
| 082.31 | Current | Teach a two-line test script to two instructors. |
| 082.32 | Proposed | Choose Teach engine lesson and compare the original text. |

**Combine with**  [056 · Resident population](#room-056) · [072 · Food delivery](#room-072)

<a id="room-083"></a>

### 083 · QWERTY, touch & gamepad

**Partial**  `play-input` · Floor (384, 286, 1502) · [tutorial-catalog.js L149–154](./tutorial-catalog.js#L149-L154) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L126-L130)

**083.01**  1. Press S for System, then E for Settings. Or tap the actions. Compare five fixed rows with the shorter System layout. Action labels grow. Letter hints shrink from 16 to 7–9 CSS pixels.  [tutorial-catalog.js L127](./tutorial-catalog.js#L127-L127)

**083.02**  2. Clear any earlier query. Type R I X and press Backspace. The query should read “ri” and remain open. Clear it, type Settings and press Enter. Exact matches come first. Enter shows results on the keys. Choose a result to run it. Bumper Back goes up one level.  [tutorial-catalog.js L129](./tutorial-catalog.js#L129-L129)

**083.03**  3. Tap Keyboard on the bumper to switch between Full and the scene. Full keeps five rows. A cropped face grows its actions. The small arrow moves the board above or below. In Player name or Search, select letters and switch layouts. Type to replace just those letters. Press Enter to play or see results.  [tutorial-catalog.js L131](./tutorial-catalog.js#L131-L131)

**083.04**  4. Drag the middle of the unlocked bumper or a gap between keys. Slide the keyboard past an edge and bring it back. Tap a clear spot to recover a fully parked board. Pinning the bumper stops dragging. The chosen side must stay put.  [tutorial-catalog.js L133](./tutorial-catalog.js#L133-L133)

**083.05**  5. In System choose Grid. Drag the frame to move it. Drag its lower corner to zoom in 2% steps. Cancel leaves the original size. Done saves this orientation and layout. Reset restores the default frame. Check a small group and Full after resizing.  [tutorial-catalog.js L135](./tutorial-catalog.js#L135-L135)

**083.06**  6. To keep a frequent command, choose an empty key, search and select the action. Open Menu and press the assigned key. Choosing two occupied keys swaps them. Try this in a saved layout copy to keep the original.  [tutorial-catalog.js L137](./tutorial-catalog.js#L137-L137)

**083.07**  7. Slide to aim, then tap the trackpad to click. Open the keyboard and press Bumper Back. Hide the trackpad with its close control. A click and a drag must have different results.  [tutorial-catalog.js L139](./tutorial-catalog.js#L139-L139)

**083.08**  The command board presents the actions available in the current context. A physical key, a gamepad or a touch control can invoke the same game action.  [tutorial-catalog.js L151](./tutorial-catalog.js#L151-L151)

**083.09**  The input bumper has keyboard and pointer functions. A camera change, a text field and an active lesson change where input should go.  [tutorial-catalog.js L152](./tutorial-catalog.js#L152-L152)

**083.10**  In local play, open Saved work, MAX Studio and Flight. Choose Record, name the flight, then press Rise and Finish recording. Replay from the same view and compare the trace. Back restores your player.  [tutorial-catalog.js L153](./tutorial-catalog.js#L153-L153)

**Try**  Return to the room and use the instructor to continue.

**Observed in the room**  Chromium showed 083.03 and restored it after Open Full. The earlier visit covered the other nine lines and both connected rooms.

**Implementation**  [tutorial-catalog.js L124–141](./tutorial-catalog.js#L124-L141) · [tutorial-panel.js L145–172](./tutorial-panel.js#L145-L172)

**Change or compare**  Use the existing command board and its seven built-in lesson actions.

**Expected**  Each action closes the modal, routes to the existing control and lets Use return to the correct line.

**Observed**  The earlier mounted visit routed and reopened steps 01 through 07 without moving the avatar. Chromium showed the changed text on 01518d837c6c and reopened 083.03.

**Boundary or next check**  The component check stops at pointer event dispatch. See 083.12 onward for browser observations. Device touch, gamepad and Windows WebView2 remain open.

**Seven practice actions on the existing board**

| Step | Button | Reached | Instructor resumed | Candidate implementation |
| --- | --- | --- | --- | --- |
| [↳ 083.01](#room-083) | Open the menu | apps | 083.01 | [command-board.js L626–666](./command-board.js#L626-L666) · [command-board.js L1024–1035](./command-board.js#L1024-L1035) · [command-board.css L568–597](./command-board.css#L568-L597) |
| [↳ 083.02](#room-083) | Try Search | search | 083.02 | [command-board.js L499–514](./command-board.js#L499-L514) · [command-board.js L682–726](./command-board.js#L682-L726) · [plate/plate-touch.js L137–207](./plate/plate-touch.js#L137-L207) |
| [↳ 083.03](#room-083) | Open Full | play | 083.03 | [qwerty-presentation.js L62–70](./qwerty-presentation.js#L62-L70) · [command-board.js L458–481](./command-board.js#L458-L481) · [command-board.js L1056–1085](./command-board.js#L1056-L1085) |
| [↳ 083.04](#room-083) | Try the bumper | apps | 083.04 | [plate/desktop-bumper.js L87–99](./plate/desktop-bumper.js#L87-L99) · [plate/desktop-bumper.js L280–325](./plate/desktop-bumper.js#L280-L325) · [command-board.js L1037–1055](./command-board.js#L1037-L1055) |
| [↳ 083.05](#room-083) | Try Grid | apps | 083.05 | [command-layout.js L165–269](./command-layout.js#L165-L269) · [command-board.js L1281–1305](./command-board.js#L1281-L1305) |
| [↳ 083.06](#room-083) | Remap menu keys | remap | 083.06 | [command-board.js L765–808](./command-board.js#L765-L808) · [command-board.js L829–858](./command-board.js#L829-L858) |
| [↳ 083.07](#room-083) | Try the trackpad | max:toggle-pointer event | 083.07 | [plate/plate-pointer.js L129–166](./plate/plate-pointer.js#L129-L166) · [plate/plate-pointer.js L179–241](./plate/plate-pointer.js#L179-L241) |

**083.11 · Focus check from the original exercise.** In the teaching text field, type a movement key. Close the field, return to the room and press that key again. Check for text first and motion only after focus returns. The shared grid fixture typed a single “a”, then issued Left only after restoring game focus. See [tests/command-board-movement.test.mjs L1473–1492](./tests/command-board-movement.test.mjs#L1473-L1492). Repeating it in a physical teaching field remains open.

**083.12 · Back and Backspace.** Open Menu and press S. With System visible press physical Backspace. The 17 actions and current page were unchanged. Starting at scene focus in this run, Shift+Tab reached the Back shortcut in four steps. Check which button has focus, then press Enter. Menu returned with 26 actions. The touch bumper did the same. In Search only, Backspace changed “rix” to “ri” and left the field open. This is the expected RR-05 behavior. See [command-board.js L561–588](./command-board.js#L561-L588) · [command-board.js L859–888](./command-board.js#L859-L888) · [command-board.js L1516–1534](./command-board.js#L1516-L1534) · [command-board.js L1614–1643](./command-board.js#L1614-L1643) · [plate/desktop-bumper.js L128–199](./plate/desktop-bumper.js#L128-L199) · [tests/command-board-movement.test.mjs L312–347](./tests/command-board-movement.test.mjs#L312-L347).

**083.13 · Read the same label.** Compare the Menu action on Full, Menu and System. In a fixed five-row Full layout, the visible label grew as the next layouts used fewer keys. At 800 × 600, use Open Full in 083.03 to begin. The cropped Play layout we saw after rotating the viewport already used three rows and a 21.2592 px label. It is a different starting point. The small letter hint stayed within 7–9 CSS pixels. The accessibility history was clipped to 1 × 1. The document kept the same title and path. There was no second visible breadcrumb or prompt. See [command-board.js L1023–1035](./command-board.js#L1023-L1035) · [command-board.css L516–531](./command-board.css#L516-L531) · [command-board.css L568–607](./command-board.css#L568-L607).

| Chromium viewport | Frame | Menu label on Full → Menu → System, CSS px | Rows on Full → Menu → System | Menu key width on Full → Menu → System, CSS px |
| --- | --- | --- | --- | --- |
| 390 × 844 | 351 × 250 | 8 → 11.2181 → 15.035 | 5 → 5 → 4 | 22.391 → 53.828 → 65.391 |
| 800 × 600 | 720 × 250 | 11.0029 → 14.9091 → 21.2592 | 5 → 4 → 3 | 44.984 → 97.922 → 114.969 |

**083.14 · Zoom in Grid.** From System open Grid. At 800 × 600 drag the lower corner from (704, 451) to (672, 427), then (656, 415). The live readout changed from 720 × 250 to 688 × 228 to 672 × 216. The last step is 16 × 12 or 2% of each axis. Cancel restored 720 × 250. Resize again and choose Done. Reopening Grid still showed 672 × 216. Reset and Done restored 720 × 250. Only during placement did the existing Reset, Cancel and Done tool strip appear. See [command-layout.js L165–269](./command-layout.js#L165-L269) · [command-board.js L1281–1305](./command-board.js#L1281-L1305).

**083.15 · Bumper and trackpad.** Drag the unlocked middle handle from (105, 489) to (263, 320) and back. It returned to the original anchor. With the trackpad, slide to the keyboard symbol and tap. The drag moved the pointer. The tap opened Full. The corner arrow moved the top of Full from Y 217 to Y 511 and back. Below this low anchor the keyboard continued past the bottom edge. A trackpad tap on bumper Back closed Full. Hide closed the pad and Use brought back 083.07. Remap was opened without saving assignments. See [plate/plate-pointer.js L108–166](./plate/plate-pointer.js#L108-L166) · [plate/plate-pointer.js L168–241](./plate/plate-pointer.js#L168-L241) · [plate/desktop-bumper.js L136–155](./plate/desktop-bumper.js#L136-L155) · [plate/desktop-bumper.js L278–325](./plate/desktop-bumper.js#L278-L325).

**083.16 · Search for two words.** In Search, type “engine”. Choose the center of Space once. Enter “tutorial” and select Enter. The result is Engine tutorial on Q. Repeat with Try Search at 083.02. The earlier compact field covered most of Space. It accepted 14 of 175 integer midline pixels on touch and 28 of 358 on desktop. With the field and Space in separate parts of the same row, the touch test accepted all 103 sampled pixels. The desktop test accepted all 210. Both center actions inserted exactly one space. This measures the letters view before Results replaces that row.

**Inspect**  [command-board.css L544–567](./command-board.css#L544-L567) · [command-board.js L667–726](./command-board.js#L667-L726) · [command-board.js L1453–1479](./command-board.js#L1453-L1479) · [command-board.js L1514–1541](./command-board.js#L1514-L1541).

**083.17 · Keep the selection when switching layouts.** At Player name, save Marin with Enter. Open MAX again. In the prefilled name, select “ari” from right to left. Tap Keyboard twice on the bumper. Type “i” and press Enter. Reopen, select the “i” in Min from left to right, switch once, type “a” and use the visible Enter. Expect Min, then Man. Use a practice profile to keep your own name.

| Check | Previous · 929e5a9f49e8 | Observed · 01518d837c6c |
| --- | --- | --- |
| Same field through 29 → 55 → 29 typing keys | The bumper held focus. The field retained the range, but typing had no effect. | The original field kept focus, “ari” stayed selected and “i” replaced it. |
| Physical Enter | Showed 55 keys again. The visible Enter then admitted Marin. | Entered Free spawn as Min. |
| Visible Enter | Its original key already submitted the name. | After one switch, it submitted Man. |

**Search on the same board**  In Menu → Search type “engixe”. Select “x”, tap Keyboard, type “n” and press Enter. The first change (3233ed67f029) kept the name editable but left Search on the bumper. The text stayed “engixe” and Enter switched layouts. With one switch for both fields (01518d837c6c), the query became “engine” and Enter showed Engine tutorial. Choose the result to open it.

The Chromium checks used 800 × 600 and touch emulation at 390 × 844. Each showed one board. On desktop, choose Engine tutorial → Use → All lesson rooms → 083 → line 3. Open Full, tap Keyboard, then Use. The same line reopened.

**Edge case**  A layout switch may close the editor or change its field during repaint. Restore focus only if the original input is still connected and is still the editor target. The mounted checks covered both the bumper and the inline fallback. The normal root exposed only the bumper.

**Inspect**  [tutorial-catalog.js L130–131](./tutorial-catalog.js#L130-L131) · [plate/desktop-bumper.js L113–127](./plate/desktop-bumper.js#L113-L127) · [plate/desktop-bumper.js L205–211](./plate/desktop-bumper.js#L205-L211) · [command-board.js L77–80](./command-board.js#L77-L80) · [command-board.js L464–481](./command-board.js#L464-L481) · [command-board.js L888–897](./command-board.js#L888-L897) · [command-board.js L957](./command-board.js#L957-L957) · [command-board.js L1662–1667](./command-board.js#L1662-L1667) · [command-board.js L1688–1690](./command-board.js#L1688-L1690) · [qwerty-presentation.js L145–171](./qwerty-presentation.js#L145-L171) · [plate/plate-touch.js L271–285](./plate/plate-touch.js#L271-L285) · [plate/feature-keyboard.js L85–107](./plate/feature-keyboard.js#L85-L107) · [plate/plate-touch.js L149–153](./plate/plate-touch.js#L149-L153) · [tutorial-panel.js L145–172](./tutorial-panel.js#L145-L172).

| Step | Comparison | Instruction |
| --- | --- | --- |
| 083.30 | Previous | Read the action and the current instructor step. |
| 083.31 | Current | Try that action on the existing board. |
| 083.32 | Proposed | Use the instructor again and compare the step number. |

**Combine with**  [001 · Three runs, one input](#room-001) · [084 · Title inside the world](#room-084)

<a id="room-084"></a>

### 084 · Title inside the world

**Companion check**  `play-title` · Floor (588, 286, 1502) · [tutorial-catalog.js L155–158](./tutorial-catalog.js#L155-L158) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L131-L134)

**084.01**  Choose Initiate Immersion. On Nested QWERTY, type your name or check the saved one. Press Enter for World’s Fastest · Free spawn or Back to see the available destinations.  [tutorial-catalog.js L156](./tutorial-catalog.js#L156-L156)

**084.02**  The outer title also has an artifact-control tutorial for rotation, color and free camera. The physical rooms here teach the engine behind the world.  [tutorial-catalog.js L157](./tutorial-catalog.js#L157-L157)

**Try**  Locate a cabinet’s title while standing in the courtyard. Identify the outer world that still holds the avatar.

**Observed in the room**  On 929e5a9f49e8 the instructor link from Room 083 opened Room 084 / 91. Both teaching lines matched the catalog. The registered room still has 2 connected-room actions.

**Implementation**  [cave-controls.js L16–30](./cave-controls.js#L16-L30) · [main.js L130–150](./main.js#L130-L150) · [plate/plate-ui.js L4273–4279](./plate/plate-ui.js#L4273-L4279) · [plate/plate-ui.js L4512–4515](./plate/plate-ui.js#L4512-L4515) · [plate/plate-ui.js L1541–1554](./plate/plate-ui.js#L1541-L1554) · [plate/game-entry.js L16–41](./plate/game-entry.js#L16-L41) · [plate/game-entry.js L100–103](./plate/game-entry.js#L100-L103) · [plate/feature-keyboard.js L85–107](./plate/feature-keyboard.js#L85-L107) · [plate/game-entry.js L42–99](./plate/game-entry.js#L42-L99) · [plate/plate-ui.js L1574–1586](./plate/plate-ui.js#L1574-L1586) · [command-board.js L513–528](./command-board.js#L513-L528) · [plate/plate-touch.js L150–152](./plate/plate-touch.js#L150-L152) · [plate/online-profile.js L10–30](./plate/online-profile.js#L10-L30) · [plate/plate-ui.js L4472](./plate/plate-ui.js#L4472-L4472) · [plate/plate-ui.js L2237–2244](./plate/plate-ui.js#L2237-L2244) · [plate/development-commands.js L182–198](./plate/development-commands.js#L182-L198) · [plate/max-studio-commands.js L140–158](./plate/max-studio-commands.js#L140-L158) · [plate/max-studio.js L5–6](./plate/max-studio.js#L5-L6) · [plate/max-studio.js L30–62](./plate/max-studio.js#L30-L62) · [tests/tutorial-visit.mjs L473–492](./tests/tutorial-visit.mjs#L473-L492) · [tests/game-entry.test.mjs L119–138](./tests/game-entry.test.mjs#L119-L138) · [tests/immersion-key.test.mjs L122–160](./tests/immersion-key.test.mjs#L122-L160)

**Change or compare**  Compare a new name and a saved name. At Player name, try Enter and Back on the same Nested QWERTY.

**Expected**  When Free spawn is available, Initiate Immersion asks for a name first. Enter requests Free spawn. Back shows the registered choices. A missing destination leaves the existing picker or retry action available. A shared host must confirm the matching guest before control transfers.

**Observed**  On 929e5a9f49e8 the mounted route entered the running World as Mira on the original board. The Gravy preset and pose (506, −318.970703125, −6531) were unchanged on admission. In local Chromium, Back showed Free spawn and Rat Race. JoY2 stayed editable. Enter accepted JoY. Reload prefilled JoY and the visible Enter key returned to local play. On the same build, Saved work → MAX Studio → Movement scripts → Validate compiled all four Reed Step instructions. Back returned through Studio to Saved work.

**Boundary or next check**  The earlier artifact viewer has separate controls. The original first-person view through the Void Console, physical hardware and live shared admission remain open for this revision.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 084.30 | Previous | In 019b7bde7bd5, pick Free spawn before typing a name. |
| 084.31 | Current | Choose Initiate Immersion and enter a name. Use Back at the name field for other destinations, then Back again for the title. |
| 084.32 | Proposed | On a fresh return, compare the saved name and the visible Enter key. Check Menu → Search → Saved work → MAX Studio without editing the World. |

**Combine with**  [085 · Cabinet portals & loading zones](#room-085) · [060 · Local play & online admission](#room-060)

<a id="room-085"></a>

### 085 · Cabinet portals & loading zones

**Companion check**  `play-cabinets` · Floor (792, 286, 1502) · [tutorial-catalog.js L159–162](./tutorial-catalog.js#L159-L162) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L135-L138)

**085.01**  A distant cabinet can display a small image. Up close, supported cabinets show the destination through the glass. Moving the viewpoint changes the preview.  [tutorial-catalog.js L160](./tutorial-catalog.js#L160-L160)

**085.02**  Load opens a two-ended pill. The departure end preserves the view from World’s Fastest. The far end shows the selected game’s start. Crossing its green gate removes the pill and begins play. The amber gate leads back.  [tutorial-catalog.js L161](./tutorial-catalog.js#L161-L161)

**Try**  At the upright Rat Race cabinet, load the course and inspect the departure and destination ends before crossing. Look for the same starting terrain at entry. The map walk in Room 089 follows a separate path through the glass.

**Observed in the room**  Use opened Room 085 / 91. 2 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/plate-ui.js L2788–2830](./plate/plate-ui.js#L2788-L2830) · [plate/plate-ui.js L2983–2986](./plate/plate-ui.js#L2983-L2986) · [plate/cabinet-exhibit.js L33–85](./plate/cabinet-exhibit.js#L33-L85) · [plate/cabinet-exhibit.js L248–268](./plate/cabinet-exhibit.js#L248-L268) · [tests/cabinet-crossing.test.mjs L12](./tests/cabinet-crossing.test.mjs#L12-L12)

**Change or compare**  Load the upright subgame-2 cabinet. Keep the Atlas walk separate.

**Expected**  Destination terrain should already exist beyond the approach when the entrant reaches the gate.

**Observed**  The Rat Race exhibit case builds destination meshes and walks to the enter gate using player inputs.

**Boundary or next check**  Exterior visibility, wrong-side Void recovery and intentional Jail are outside this evidence.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 085.30 | Previous | Look through the upright glass before loading. |
| 085.31 | Current | Check destination terrain at the green gate. |
| 085.32 | Proposed | Compare the first view beyond the entry. |

**Combine with**  [054 · Point, link & digital world portals](#room-054) · [032 · Three distance bands](#room-032) · [086 · Screen feeds & OBS](#room-086)

<a id="room-086"></a>

### 086 · Screen feeds & OBS

**Component**  `play-screens` · Floor (996, 286, 1502) · [tutorial-catalog.js L163–166](./tutorial-catalog.js#L163-L166) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L139-L142)

**086.01**  A cabinet can display its game feed, inherit a shared source or use a source assigned to that cabinet. Capture resolution belongs to the display separately from the source.  [tutorial-catalog.js L164](./tutorial-catalog.js#L164-L164)

**086.02**  The OBS program view is another observer. What the observer sees, which feed a cabinet uses and who may operate the seat are separate choices.  [tutorial-catalog.js L165](./tutorial-catalog.js#L165-L165)

**Try**  Trace a shared source to two screens. Change one screen’s source and identify which screen still inherits the shared feed.

**Observed in the room**  Use opened Room 086 / 91. 2 teaching lines and 2 connected-room actions matched.

**Implementation**  [plate/plate-screen-feeds.js L35–51](./plate/plate-screen-feeds.js#L35-L51) · [plate/plate-screen-feeds.js L90–129](./plate/plate-screen-feeds.js#L90-L129) · [plate/plate-screen-feeds.js L155–169](./plate/plate-screen-feeds.js#L155-L169) · [tests/tutorial-paths.mjs L199–238](./tests/tutorial-paths.mjs#L199-L238)

**Change or compare**  Compare a shared route, a local override and game feed.

**Expected**  Each display selects its own route and sampling resolution.

**Observed**  Two cabinets inherited 720 lines. One received its own source and switched back to game. The other kept the original source at 480 lines. Reset restored both routes. The shared source ended once.

**Boundary or next check**  Only routing and resolution were checked with inert test tracks. No video, device input, pixels or OBS view was opened.

| Step | Comparison | Instruction |
| --- | --- | --- |
| 086.30 | Previous | Route both displays to the shared source. |
| 086.31 | Current | Assign an override to one and lower resolution on the other. |
| 086.32 | Proposed | Return the first to game and check the other source. |

**Combine with**  [071 · Spectator & official screens](#room-071) · [085 · Cabinet portals & loading zones](#room-085)

<a id="room-087"></a>

### 087 · Subgame Zero & Tag Pads

**Deferred**  `play-zero` · Floor (1200, 286, 1502) · [tutorial-catalog.js L167–170](./tutorial-catalog.js#L167-L170) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L143-L146)

**087.01**  The campaign follows Gravy Guy and the recruitable Tangy Tie, Spicy Spy, Dicey Dive and Janky Jai. Unlocks and equipment belong to the active file and character.  [tutorial-catalog.js L168](./tutorial-catalog.js#L168-L168)

**087.02**  A Tag Pad gives access to available members. Matching numbered pads can connect destinations. Carrying or placing a pad changes where the player can switch.  [tutorial-catalog.js L169](./tutorial-catalog.js#L169-L169)

**Try**  At a Tag Pad, compare the recruited characters and their inventory. Switch character, then inspect the equipment again.

**Observed in the room**  Use opened Room 087 / 91. 2 teaching lines and 3 connected-room actions matched.

**Scope**  This room remains part of the route. The activity belongs to a deferred app or service. The verified action here is reading the existing script and returning through its links. No component edit, outside-app result or comparison run was recorded. The shared instructor and navigation are implemented at [tutorial-panel.js L126–172](./tutorial-panel.js#L126-L172) · [tutorial-panel.js L220–264](./tutorial-panel.js#L220-L264).

**Combine with**  [007 · Gears and their thresholds](#room-007) · [088 · Gravy Globs & equipment](#room-088) · [030 · Teleport, Warp and authored seams](#room-030)

<a id="room-088"></a>

### 088 · Gravy Globs & equipment

**Deferred**  `play-globs` · Floor (1404, 286, 1502) · [tutorial-catalog.js L171–175](./tutorial-catalog.js#L171-L175) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L147-L151)

**088.01**  A Glob is collected by contact in three dimensions. The Magnet Shield can move nearby Globs toward the player. Replaying a collection needs the applicable terrain, equipment and input history.  [tutorial-catalog.js L172](./tutorial-catalog.js#L172-L172)

**088.02**  Gun Power Units and nozzle modes belong to the save file. World’s Fastest uses proof of Subgame Zero objectives to mine the unnamed architect’s currency, Gravy Globs. Printing makes a reserve. An earned award releases units from that reserve into circulation.  [tutorial-catalog.js L173](./tutorial-catalog.js#L173-L173)

**088.03**  A creator can name a currency and offer it for an objective such as walking, running or driving. Server donations are accounted for separately.  [tutorial-catalog.js L174](./tutorial-catalog.js#L174-L174)

**Try**  Collect a Glob in Subgame Zero. Trace the replay to its World’s Fastest award and compare the reserve and the player balance.

**Observed in the room**  Use opened Room 088 / 91. 3 teaching lines and 2 connected-room actions matched.

**Scope**  This room remains part of the route. The activity belongs to a deferred app or service. The verified action here is reading the existing script and returning through its links. No component edit, outside-app result or comparison run was recorded. The shared instructor and navigation are implemented at [tutorial-panel.js L126–172](./tutorial-panel.js#L126-L172) · [tutorial-panel.js L220–264](./tutorial-panel.js#L220-L264).

**Combine with**  [067 · Replays, Rationalizer & leagues](#room-067) · [087 · Subgame Zero & Tag Pads](#room-087)

<a id="room-089"></a>

### 089 · Rat Race & course gates

**Measured**  `play-rat` · Floor (1608, 286, 1502) · [tutorial-catalog.js L176–183](./tutorial-catalog.js#L176-L183) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L152-L155)

**089.01**  The local Jungle trial requires its gates in order. A race feed identifies each racer, gate progress and rank. A spectator can watch those records without becoming a competitor.  [tutorial-catalog.js L177](./tutorial-catalog.js#L177-L177)

**089.02**  The larger Rat Race design adds the 100-player field and pack interactions. A solo gate trial exercises course ordering with a single body.  [tutorial-catalog.js L178](./tutorial-catalog.js#L178-L178)

**089.03**  Exercise 89.1 · From Enter Game choose Rat Race and enter a practice name. Watch seat 7 and four other riders. Choose Map (V), then Steal control. Wait, then move forward. Use Map again to Hand back to bot. Watch the same rider continue. Map → Return to World’s Fastest leaves the race.  [tutorial-catalog.js L179](./tutorial-catalog.js#L179-L179)

**089.04**  In the controller exercise, compare the ordinary and paid lines at seat 7. Count the gates and both dash fees. Then hold the plank release eight ticks longer at seat 100. Which rider reaches the finish first? Who has to run back from 99?  [tutorial-catalog.js L180](./tutorial-catalog.js#L180-L180)

**089.05**  Book Level One from Race tickets. Stand on your assigned block. When the countdown offers Use to lock, press Use once. Stay inside until Go. What happens if you step out and return?  [tutorial-catalog.js L181](./tutorial-catalog.js#L181-L181)

**089.06**  Leaving the block or jumping breaks a lock for that start. Returning before Go still forfeits the ticket. Try again without pressing Use. An ordinary ticket checks your feet only at Go.  [tutorial-catalog.js L182](./tutorial-catalog.js#L182-L182)

**Try**  In local World without an active ticket, choose Cabinets → Practice Safe Side Jungle, then Rat Race map. Open Levels → 81–90 → 87. Use advances from glass to solid, to the map avatar, then to first person. Move forward. From Rat Race map choose level 1 during the same walk. Look for a changed route and an unchanged position. Choose End this walk, End the walk and Leave the cabinet. The walk awards no race credit. Compare gate order in a separate trial.

**Observed in the room**  Use opened Room 089 / 91. 6 teaching lines and 3 connected-room actions matched.

**Implementation**  [plate/plate-ui.js L2875–2903](./plate/plate-ui.js#L2875-L2903) · [plate/plate-ui.js L3581–3594](./plate/plate-ui.js#L3581-L3594) · [plate/rat-course/cabinet.js L212–264](./plate/rat-course/cabinet.js#L212-L264) · [plate/rat-course/atlas/session.js L21–45](./plate/rat-course/atlas/session.js#L21-L45) · [plate/rat-course/atlas/session.js L81–86](./plate/rat-course/atlas/session.js#L81-L86) · [plate/rat-course/atlas/session.js L103–154](./plate/rat-course/atlas/session.js#L103-L154) · [tests/rat-level-one.test.mjs L166](./tests/rat-level-one.test.mjs#L166-L166) · [tests/jungle-practice-cabinet.test.mjs L242–277](./tests/jungle-practice-cabinet.test.mjs#L242-L277) · [tests/tutorial-paths.mjs L107–154](./tests/tutorial-paths.mjs#L107-L154)

**Change or compare**  Choose 87 in the cabinet, enter first person, move one body, then select 1.

**Expected**  Reselecting a destination changes the route without teleporting or replacing the active body. End restores the outside pose.

**Observed**  Cabinets → Practice Safe Side Jungle → Rat Race map opened glass → solid → avatar → inside. The eye was first person. Body XYZ -442368000, -10158080, 487014400 → -442368000, -10158080, 486988544 in native fixed-point units. Choosing 1 kept the body on physical course 38 and the original walk at 87. End and Leave restored the original actor.

**Boundary or next check**  The cabinet commands ran with the native player on a local session. The separate gate test rejects a finish without three earlier receipts. No live race or physical view was recorded.

**One continuous map walk**

| Step | One operation | Expected and observed |
| --- | --- | --- |
| 089.10 | Choose Levels, 81–90, 87. | The selected destination became 87. |
| 089.11 | Use on the glass. | The lens became solid. |
| 089.12 | Use again. | The map avatar acquired the existing player controller. |
| 089.13 | Use from avatar. | The first-person eye became active. |
| 089.14 | Hold Forward 16 simulation ticks, then release for 36. | The native walker moved. |
| 089.15 | Select level 1. | The route changed from 283 to 113 points and now ends at `rat-001/finish-line`. Its first target remained `rat-087/face`. Body and position were unchanged. |
| 089.16 | End this walk → End the walk. | The original exterior pose returned. |
| 089.17 | Leave the cabinet. | The lens closed and five further ticks left no held input. |
| 089.18 | In a separate live cabinet visit, request the next game at low priority. | Level 1 finished at tick 21854 and carried the player to 23. Both 21 → 57 and 57 → 21 road transfers completed. |
| 089.19 | Compare the earlier starting-block walk with a slower approach. | The 191-tick control came within 40 units of seat 5 at tick 162. With Crawl below 40 units to seat 7 and release at 13, the actor stayed clear of all 100 mounted posts. The first stop at tick 378 was temporary. Stable rest began at tick 394, then held for a further 600 idle ticks after the 475-tick check. |

**089.20 · Named practice.** At Player name press Back, choose Rat Race cabinet · Practice and enter a fresh local name. The mounted check used Ria in 7 with four riders in 26, 51, 75 and 100. All finished three gates by 33597. The named rider finished first at 21854. This uses local bots.

**089.21 · Pilot the existing rider.** Use Map (V) → Steal control. Wait, then hold Forward. Choose Map → Hand back to bot and Return to World’s Fastest. In the controlled input test 24 neutral ticks left the rider still while seat 26 moved. Forward for 12 ticks moved the same rider. After 80 more ticks that body was still assigned to the bot. The parked World actor returned.

**089.22 · Approach the block.** Use `node --test tests/tutorial-89-controller.test.mjs`. The helper uses the current stick and Crawl commands. The test counted 100 posts. Seat 7 cleared the nearest other seat by 73.76 units and stayed on its assigned support from tick 475 through 1075. The actual practice field already enrolls riders on their blocks.

| Step | Compare | Observed |
| --- | --- | --- |
| 089.23 | Ordinary route and paid cut from 7 | Both finished, at 22616 and 19111 ticks respectively. Two fees reduced 375 to 369. Gate 2 in reverse counted once. Its forward repeat did not count again. |
| 089.24 | Seat 75 on the green crest | Left the crest at 3313, landed on the bank at 3379 and finished at 24737. |
| 089.25 | Release at the catch and eight ticks later | Catch at 178, order 50 → 100 → 1. The later release gave 50 → 1 → 100. Seat 100 fell at 1096, returned from 99 at 27879 and finished at 56438. The rider collected the Level 1 Flint after returning. Five nearby contacts on 99, minimum separation 5.965. |

**089.26 · Before GO.** Run `node --test tests/tutorial-89-reservation.test.mjs`. Release the second chord at tick 821. The approach helper took 398 stick steps to reach the assigned block before the signal. Jump at 3530, save one step before landing and reopen. Both visits entered racing at tick 3600 with elapsed time 0 and no remaining Globs. The run stayed unranked. A changed save was rejected.

**089.27 · Compare both movement versions.** The signed slope trial changed the ordinary time to 25068, the crest to 4000–4052 and the catch to 335. Four of eight original Level One checks and 17 of 31 fixed Jungle schedules failed on that trial. The website keeps registered v14 routes and the original reference times. The signed experiment remains in [021](#room-021).

**089.28 · Book a local start.** Use a clean test profile. Choose Initiate Immersion, enter a name and press Enter for World’s Fastest · Free spawn. Open Menu and search for Race tickets. Choose Race tickets on the destinations page and Race · Level One · 1 Glob. Your assigned mark is Block 1 in this fresh profile. The ordinary ticket checks your feet at Go. Walk onto the assigned block. Look for Use to lock in the countdown. Arriving, booking or resuming leaves the choice to you.

**089.29 · Hold the mark.** Press Play → Use once when the countdown offers it. Use follows your current keyboard assignment. Watch for Locked · Stay inside. Remain on the support until Go. To compare the earlier controller check, run `node --test tests/jungle-start-lock.test.mjs`. That fixture used the three registered chords and waited 18 settling steps. There is no lock delay. At tick 961 the named rider held the lock with 2639 steps left. Off-mark, stale-ID and duplicate requests failed. Pausing spent no steps. Holding through 3599 admitted the rider at 3600, with one ticket, zero Globs left and no claim.

**After 089.29 · Read two rivals on the starting grid.** Keep the ticket from 089.28. First predict whether an input immediately moves a grounded sphere. Compare the two drivers on each of the first four field steps after Go. A developer with the mounted World can read `world.jungle.rivalInput(world.jungle.racingId, 'jungle-2')` and repeat with `jungle-3`. There is one latest result per driver. The existing spectator shows gate standings and two cameras. It has no driver input selector. The developer read works inside the local engine.

| Field step | Movement frame | Driver | Actual stick X, Z, strength | Active code after motion | Active stick |
|---|---|---|---|---:|---|
| 1 | 0 | jungle-2 | −68, 1022, 1024 | 0 | none |
| 1 | 0 | jungle-3 | −473, 908, 1024 | 0 | none |
| 4 | 3 | jungle-2 | −68, 1022, 1024 | 10 | −68, 1022, 1024 |
| 4 | 3 | jungle-3 | −473, 908, 1024 | 10 | −473, 908, 1024 |

**What changed on the fourth step?** Both rivals had traction 1024 and stayed grounded. Each used rightX 1024, rightZ 0 and normal pitch. The startup scan gathered four samples. The first sample was due three movement frames later. On frame 3 the active stick was the exact last sample for each driver. The motion call received worldTick 4. Its local scene tick was 4577. These clocks differ from a spectator poll. Read the fixed-point position, velocity, look and ground contact before and after that one move. Compare the requested jump separately from upward velocity. A ledge can also launch a body.

**Check the boundary.** Chromium entered Free spawn, booked Block 1 and pressed Use. A test harness steered the approach and advanced native steps. All eight observations matched the commands and bodies at the live movement call. After a normal reload, the saved race had elapsed 136 steps. Both drivers returned no live sample at the restore boundary. Their first new reads arrived at field step 137, movement frame 136 and local tick 920. A wrong ticket, missing driver or previous step yields no current result. The read never calls the pilot again.

**Change the driver.** Run `node --test tests/tutorial-89-rival-input.test.mjs`. Compare the fresh grid with the separate absent-owner fixture. A local ticket on Block 2 leaves seat 1 to driver `stand-in-1` for owner `jungle-7`. The fixture reconstructed 48 steps without exposing an input. Use the driver to find the input and the owner to check credit. In a comparison against `228d1b1ff834` all 4752 rival moves, the local rider, timing, wallets, locked start, race checkpoint and full World recording matched. The saved race carries no rival input archive.

**Live input sources**  [plate/jungle-session.js L239–244](./plate/jungle-session.js#L239-L244) · [plate/jungle-session.js L321–346](./plate/jungle-session.js#L321-L346) · [plate/jungle-lineup.js L38–57](./plate/jungle-lineup.js#L38-L57) · [plate/jungle-rivals.js L14–27](./plate/jungle-rivals.js#L14-L27) · [plate/jungle-rivals.js L45–55](./plate/jungle-rivals.js#L45-L55) · [plate/jungle-rivals.js L63–88](./plate/jungle-rivals.js#L63-L88) · [plate/jungle-rivals.js L89–130](./plate/jungle-rivals.js#L89-L130) · [plate/jungle-rivals.js L145–160](./plate/jungle-rivals.js#L145-L160) · [plate/jungle-pilot.js L52–66](./plate/jungle-pilot.js#L52-L66) · [plate/rat-race-steering.js L7–14](./plate/rat-race-steering.js#L7-L14) · [plate/rat-race-steering.js L36–45](./plate/rat-race-steering.js#L36-L45) · [plate/plate-movement.js L269](./plate/plate-movement.js#L269-L269) · [plate/plate-movement.js L285](./plate/plate-movement.js#L285-L285) · [plate/plate-movement.js L318–337](./plate/plate-movement.js#L318-L337) · [plate/plate-movement.js L413–441](./plate/plate-movement.js#L413-L441) · [plate/plate-movement.js L976](./plate/plate-movement.js#L976-L976) · [plate/plate-movement.js L1000–1015](./plate/plate-movement.js#L1000-L1015) · [plate/plate-movement.js L1372–1383](./plate/plate-movement.js#L1372-L1383) · [tests/tutorial-89-rival-input.test.mjs L39–96](./tests/tutorial-89-rival-input.test.mjs#L39-L96) · [tests/tutorial-89-rival-input.test.mjs L98–135](./tests/tutorial-89-rival-input.test.mjs#L98-L135).

**Inspection limits**  [plate/world-play.js L694–710](./plate/world-play.js#L694-L710) · [plate/world-play.js L1262–1266](./plate/world-play.js#L1262-L1266) · [plate/world-play.js L1301–1308](./plate/world-play.js#L1301-L1308) · [plate/native-movement-history.js L70–85](./plate/native-movement-history.js#L70-L85) · [plate/world-play.js L1528–1547](./plate/world-play.js#L1528-L1547) · [plate/race-viewer.js L61–63](./plate/race-viewer.js#L61-L63) · [plate/race-spectator-panel.js L116–144](./plate/race-spectator-panel.js#L116-L144) · [plate/rat-course/challenges/programs.js L303–308](./plate/rat-course/challenges/programs.js#L303-L308) · [plate/rat-course/challenges/race.js L154–166](./plate/rat-course/challenges/race.js#L154-L166) · [plate/plate-ui.js L2832–2840](./plate/plate-ui.js#L2832-L2840).

**Inspect**  [tests/game-entry.test.mjs L579–632](./tests/game-entry.test.mjs#L579-L632) · [plate/rat-course/live-field.js L116–256](./plate/rat-course/live-field.js#L116-L256) · [plate/rat-course/challenges/trial-bots.js L68–121](./plate/rat-course/challenges/trial-bots.js#L68-L121) · [plate/rat-race-steering.js L131–143](./plate/rat-race-steering.js#L131-L143) · [plate/rat-course/challenges/traffic.js L43–86](./plate/rat-course/challenges/traffic.js#L43-L86) · [tools/rat-level-one-drive.mjs L103–212](./tools/rat-level-one-drive.mjs#L103-L212) · [tests/tutorial-89-controller.test.mjs L16–105](./tests/tutorial-89-controller.test.mjs#L16-L105) · [tests/tutorial-89-reservation.test.mjs L27–75](./tests/tutorial-89-reservation.test.mjs#L27-L75) · [tests/rat-level-one.test.mjs L55–107](./tests/rat-level-one.test.mjs#L55-L107) · [tests/rat-level-one.test.mjs L121–144](./tests/rat-level-one.test.mjs#L121-L144) · [tests/rat-level-one.test.mjs L176–202](./tests/rat-level-one.test.mjs#L176-L202) · [tests/jungle-world-phase.test.mjs L43–88](./tests/jungle-world-phase.test.mjs#L43-L88).

| Step | Comparison | Instruction |
| --- | --- | --- |
| 089.30 | Previous | Choose 87 and enter the first-person walk. |
| 089.31 | Current | Move and note the first route target. |
| 089.32 | Proposed | Choose 1 and compare the end target without moving the body. |

**Start commitment checks**

**089.33 · Change one input.** Repeat with Left until the grounded foot leaves the mark. Turn Right until the foot returns. Expect the first departure to break the lock for this reservation. In the original v14 visit the rider left at 1001 and returned at 1022. The controller refused a second lock. At 3599 the rider was inside and supported. At 3600 the result was forfeit. Neither the countdown nor the charge reset.

**089.34 · Save and jump.** Reopen the held World snapshot, then press Jump for one step. Airborne contact broke the lock. Land and reopen the second snapshot. The broken state survived and the start was forfeited. An invalid lock flag failed validation. In the unlocked control run the unnamed rider could not lock, jumped, landed inside and started normally. Change the departure input, never the saved pose or the signal tick.

**089.35 · Rebind the current rider.** Restore the reservation before locking. A new courtyard surrounds the same course. Before the first committed step the lock request failed. It succeeded after that step. Restore the held reservation again and refresh the World layout. The same rider stayed supported and started unranked with zero elapsed ticks. The original comparison to the old courtyard had refused this lock and incorrectly forfeited the older 089.26 return.

**089.36 · Resume a booked start.** Reload in the same test profile, repeat the name and open Race tickets. Use Resume Level One · Block 1. Keep a hold in one profile and step out and back in the other. Compare the stored scene tick, position, ticket, remaining time and result. The new browser clock has its own origin. In the earlier ce8eec435e02 controller-only Chromium check, Alder resumed at scene tick 2713 with 2044 steps left and started unranked. Birch left on reservation step 1460, returned on 1482 and resumed at scene tick 2715 with 1974 steps left. The broken lock survived and Birch forfeited. Both were grounded inside at Go. Both saves matched the restored position exactly. Each contained one issued ticket, zero Globs and zero claims.

**089.37 · Check queued movement.** In the earlier ce8eec435e02 pressure trace the rider stopped on Block 1, requested the lock and then moved off it during a submitted turn. Reopening showed a broken lock with 2258 steps left. Releasing the stick cannot cancel a movement step that has already been submitted. Compare this trace with the two runs above, which approached from an idle input boundary. The browser test used the mounted controller and ran native steps between paints. It measured admission and persistence only. See [plate/plate-runtime.js L1672–1700](./plate/plate-runtime.js#L1672-L1700) · [plate/plate-ui.js L3832–3845](./plate/plate-ui.js#L3832-L3845).

**089.38 · Resolve an offer.** Run `node --test tests/tutorial-89-use.test.mjs`. The rider followed the first two input chords, then reached the assigned support with 398 stick steps. Use was absent at the old endpoint, then present while the ordinary reservation was still uncommitted. Test a different block, a 1/4096 height offset from support and airborne feet. Each removed the offer. The dispatch checks gave priority to the arrival service, chat room, portal, Rat Race lens, device and existing place. A stale offer could not commit a replacement ticket. The refusal test recorded a single request. The countdown and ticket stayed intact.

**089.39 · Compare inputs.** In a fresh named profile, reach your assigned mark. When the countdown offers Use, open Remap keys on the existing Play board. Move Use to an empty key. Try the old key, then press the new one. Only the current binding should lock the block. In another profile leave the default assignment and press Use. Step off, re-enter, save and resume. Repeat that route on an ordinary ticket without pressing Use. Predict each result before Go.

**089.40 · Check the result after resuming.** In three earlier Chromium profiles using the signed trial, the rider reached the same Block 1 after 307 corrective steps. Alder remapped Use to H. The old key did nothing. H committed at reservation step 1749. The remap and hold survived reload with 1623 steps left, then Alder started. Birch pressed the default E at step 1436, left at 1592 and returned at 1614. The broken state survived reload with 1782 steps left. Birch forfeited while on the mark. Cedar took the same 22-step excursion without pressing Use, resumed with 1765 steps left and started. In all three, the stored position and scene tick matched at restore. Each used one local ticket and earned no credit. The browser supplied the actual key presses. A test witness drove native approach inputs and advanced rider steps between paints. Compare the saved and resumed observations in the accompanying decision traces.

**089.41 · Tap the same command.** On the 390 × 844 emulated touch screen, the rider opened the Play board on Block 1. The center of Use hit the existing key. One touch changed the countdown from Use to lock to Locked · Stay inside. Both notices fit. The device recorded the hold with 1888 steps left and the board withdrew the offer. This separate check ended at the saved lock. The three desktop runs above continued to Go. Physical Android and Windows WebView2 remain untested here.

**Player input sources**  [plate/plate-ui.js L1940–1974](./plate/plate-ui.js#L1940-L1974) · [plate/plate-ui.js L2495–2545](./plate/plate-ui.js#L2495-L2545) · [plate/plate-ui.js L3860–3878](./plate/plate-ui.js#L3860-L3878) · [plate/plate-ui.js L3916–3926](./plate/plate-ui.js#L3916-L3926) · [plate/plate-ui.js L3950–3966](./plate/plate-ui.js#L3950-L3966) · [plate/plate-ui.js L4409](./plate/plate-ui.js#L4409-L4409) · [plate/plate-ui.js L4484–4506](./plate/plate-ui.js#L4484-L4506) · [command-board.js L20–24](./command-board.js#L20-L24) · [command-board.js L228–251](./command-board.js#L228-L251) · [command-board.js L765–782](./command-board.js#L765-L782) · [command-board.js L839–857](./command-board.js#L839-L857) · [command-board.js L1555–1566](./command-board.js#L1555-L1566) · [command-board.js L1583–1598](./command-board.js#L1583-L1598) · [command-board.js L1687–1699](./command-board.js#L1687-L1699) · [tests/tutorial-89-use.test.mjs L17–150](./tests/tutorial-89-use.test.mjs#L17-L150).

**Scope of this start.** A local display name identifies this practice rider only. A lock checks the original grounded block, including its supporting plate, after committed moves. The controller does not move the camera, add protection from contact, allocate a shared seat or prove the first crossing. The original catch surface remains unidentified.

**Restore sources**  [plate/plate-runtime.js L725–741](./plate/plate-runtime.js#L725-L741) · [plate/plate-runtime.js L369–408](./plate/plate-runtime.js#L369-L408) · [plate/world-play.js L1201](./plate/world-play.js#L1201-L1201) · [plate/world-play.js L1225–1235](./plate/world-play.js#L1225-L1235) · [plate/world-play.js L1267–1281](./plate/world-play.js#L1267-L1281) · [plate/jungle-device.js L1–6](./plate/jungle-device.js#L1-L6) · [tests/jungle-start-lock.test.mjs L133–172](./tests/jungle-start-lock.test.mjs#L133-L172).

**Start sources**  [plate/plate-ui.js L1931–2082](./plate/plate-ui.js#L1931-L2082) · [plate/plate-ui.js L4670–4677](./plate/plate-ui.js#L4670-L4677) · [plate/world-play.js L675–678](./plate/world-play.js#L675-L678) · [plate/world-play.js L1262–1266](./plate/world-play.js#L1262-L1266) · [plate/jungle-lineup.js L17–34](./plate/jungle-lineup.js#L17-L34) · [plate/jungle-schedule.js L32–44](./plate/jungle-schedule.js#L32-L44) · [plate/jungle-schedule.js L114–143](./plate/jungle-schedule.js#L114-L143) · [plate/jungle-session.js L19–46](./plate/jungle-session.js#L19-L46) · [plate/jungle-session.js L74–93](./plate/jungle-session.js#L74-L93) · [plate/jungle-session.js L116–153](./plate/jungle-session.js#L116-L153) · [plate/jungle-session.js L179–202](./plate/jungle-session.js#L179-L202) · [plate/jungle-session.js L239–273](./plate/jungle-session.js#L239-L273) · [plate/jungle-session.js L321–340](./plate/jungle-session.js#L321-L340) · [plate/plate-runtime.js L1467–1482](./plate/plate-runtime.js#L1467-L1482) · [tests/jungle-start-lock.test.mjs L26–48](./tests/jungle-start-lock.test.mjs#L26-L48) · [tests/jungle-start-lock.test.mjs L50–99](./tests/jungle-start-lock.test.mjs#L50-L99) · [tests/jungle-start-lock.test.mjs L100–131](./tests/jungle-start-lock.test.mjs#L100-L131).

**Combine with**  [062 · Front, middle & back packs](#room-062) · [071 · Spectator & official screens](#room-071) · [063 · Contact & rollback](#room-063)

<a id="room-090"></a>

### 090 · MAX! Level Revive

**Deferred**  `play-revive` · Floor (1812, 286, 1502) · [tutorial-catalog.js L184–187](./tutorial-catalog.js#L184-L187) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L156-L159)

**090.01**  Subgame Zero, Rat Race and MAX! Level Revive share the creator district’s starting ground.  [tutorial-catalog.js L185](./tutorial-catalog.js#L185-L185)

**090.02**  The Revive cabinets are exhibits. A visit leaves the player in World’s Fastest.  [tutorial-catalog.js L186](./tutorial-catalog.js#L186-L186)

**Try**  Find the shared starting ground and the two landing pads in the creator district.

**Observed in the room**  Use opened Room 090 / 91. 2 teaching lines and 2 connected-room actions matched.

**Scope**  This room remains part of the route. The activity belongs to a deferred app or service. The verified action here is reading the existing script and returning through its links. No component edit, outside-app result or comparison run was recorded. The shared instructor and navigation are implemented at [tutorial-panel.js L126–172](./tutorial-panel.js#L126-L172) · [tutorial-panel.js L220–264](./tutorial-panel.js#L220-L264).

**Combine with**  [085 · Cabinet portals & loading zones](#room-085) · [067 · Replays, Rationalizer & leagues](#room-067)

<a id="room-091"></a>

### 091 · The Hollow Soul district

**Deferred**  `play-hollow` · Floor (2016, 286, 1502) · [tutorial-catalog.js L188–191](./tutorial-catalog.js#L188-L191) · [Original script](https://github.com/phairo-enterprises/bus/blob/4aa7058fe3d945d4324c1fab774505ad6a9728b3/tutorial-catalog.js#L160-L163)

**091.01**  Hollow Soul has its own starting ground on the Dark Souls side of the unnamed architect’s creator area. Its district connects the campaign environments in World’s Fastest.  [tutorial-catalog.js L189](./tutorial-catalog.js#L189-L189)

**091.02**  Across the creator area, Grand Theft Auto AI faces the AI district, near Jet War and the GTA V and VI areas.  [tutorial-catalog.js L190](./tutorial-catalog.js#L190-L190)

**Try**  Find Hollow Soul on the creator-area edge. Compare its starting ground with the shared Subgame Zero, Rat Race and Revive start.

**Observed in the room**  Use opened Room 091 / 91. 2 teaching lines and 2 connected-room actions matched.

**Scope**  This room remains part of the route. The activity belongs to a deferred app or service. The verified action here is reading the existing script and returning through its links. No component edit, outside-app result or comparison run was recorded. The shared instructor and navigation are implemented at [tutorial-panel.js L126–172](./tutorial-panel.js#L126-L172) · [tutorial-panel.js L220–264](./tutorial-panel.js#L220-L264).

**Combine with**  [085 · Cabinet portals & loading zones](#room-085) · [054 · Point, link & digital world portals](#room-054)

## File fingerprints

Relative links refer to these files in the combined tree. Each fingerprint is the full SHA-256 of the file’s bytes. Preserve the committed line endings. The test environment used Node 24 and the existing fake-indexeddb test dependency. Regenerate the manual after changing a referenced source. Use the existing manifest generator only when runtime sources change.

~~~sh
node tools/build-map-stream.mjs --check
node tools/tutorial-ledger.mjs --write
node --test tests/tutorial-sequence.test.mjs tests/tutorial-rooms.test.mjs
~~~

The first command checks the current manifest. If it is stale, use the project’s normal regeneration procedure before rewriting this manual. The default ledger command verifies the saved copy without writing.

| File | SHA-256 |
| --- | --- |
| `cave-controls.js` | `53177cdab371cdc6c9c4845046e72bd5a3011e08a5a4b17bbcaa89baa2b32654` |
| `command-board.css` | `ec44686e4b5b8a82c38b6191e9557db1e97b824591517d7c2d42f824da651d16` |
| `command-board.js` | `dec4783d6326767ccb64fb3890d947ecbbf042fbe9df1d1a42de6e1a7ca594ee` |
| `command-layout.js` | `572b35f1459b5896fd20d24aa9e2d31a62ed6b313f99ff3f94a9db6452973e94` |
| `index.html` | `8c3480af5de92d008d2ad7d45e6908edc1a5e41cd68b551f33f6bd51597f04ec` |
| `main.js` | `817e4327cee39a37c5f27698514a05f80666f55ed4b709f5ffb996ea9466037b` |
| `map-stream-manifest.json` | `e0725aa8be7ca84fd2aad748b00cf1197d0b7e9232ff7f010b8ffb90ecefa8f2` |
| `map-stream-version.js` | `a7bff7278026e4b85f9703f822d395f47ceb4b1699610b2386cb838dae124abf` |
| `map-stream-worker.js` | `2b77318b66956834a9403a9788f4816f04f5514471d7265d14c9f23f1755cb9f` |
| `plate/arcade-palette.js` | `d5170df8e00cea3f16004fa9e85e7798bae34ab5334687319b0da23cc0bede79` |
| `plate/attract-bot-state.js` | `25e1131da46d32c236efdc5bbf0101342d63856aad95d2f38c51fb63f5f0c2ae` |
| `plate/avatar-vision.js` | `08e8887b5b7c6a73fe82e711f8802c0a61610e0f182e672a1d44ff98d8b77959` |
| `plate/bot-dining.js` | `484477cc5eced60374f81d5cac73335c2fe25a66c1f8982aaff3a49e73341a1f` |
| `plate/bounce-lighting.js` | `e6575b53ac13baed53be96efa192a03b3fb83c8c34c72a05ce1ccc32bb5f47ff` |
| `plate/cabinet-exhibit.js` | `b8c798c24257ff623a6a1a116ef4808fb9618b1921c149710ed99b95ce20027a` |
| `plate/cabinet-preview.js` | `9dabca805aa81ba2e7d7448f02e8c128da7cc951827f510d28aa33b71b3ea177` |
| `plate/cabinet-shell.js` | `4bc7896c6aea21c0289ae8d1af611146e1b019fad0d7d4924101d1b947dae5ef` |
| `plate/custody-routes.js` | `78e241198a3a6dd6d1be6ecdc76250df2d9b11ee10644ff301606de43bd5f0fe` |
| `plate/demo-network.js` | `4479e83d2beb8a4b09e52594f6d2509440bd110148932075fc331f2f613c94e5` |
| `plate/desktop-bumper.js` | `8c35921907a3526e6b9ed3a52a1a674f0ce50dae616c5106d277220e14519c44` |
| `plate/development-commands.js` | `a36df9abb0cde9056cf021727eadcb3b0298ac021daf84e9806a7a2cda71a86d` |
| `plate/digital-portals.js` | `1ae9d223c703bf0a4347669e2f45a2d15be342dabcc6197da431189bf71a633c` |
| `plate/far-panorama.js` | `687f9e29360c23dd2ad27b4e12941ca798daec6e21ee15232ec122fc1a9bfb32` |
| `plate/feature-keyboard.js` | `ae8f3a9acbffcbd40d99d071040e7d87ee9030b5172df9017a69ac1f4a2bcdb0` |
| `plate/furniture-movement.js` | `0d477df60599defe9d31d443d6895744ba6a986cd3f33a93c407a2f6643d1963` |
| `plate/game-entry.js` | `395e3c496e4344b94286336ff0191839bc4ca470377ef3f73a50238a1e0c27f7` |
| `plate/gear-program.mjs` | `292af72247fa2ba449bb698a1151d96e9d9a6d3c77b8c44f5f0c3cbf14329ad9` |
| `plate/housing-demo.js` | `ad16fba1b373c22884993371e93e15adac60bc5cb99286b0fa366f67f9e6b9f0` |
| `plate/index.html` | `ba438169dba6411919007d21ebcd9919d5745eb03db5b699df1189f991f351c0` |
| `plate/jungle-device.js` | `8ca861cb6ce5e16a583e27a62c797ec85acffe6bc0351d091477d9d4da056269` |
| `plate/jungle-lineup.js` | `d95a33939bdccc435ef8a629c87eed6124e4a276ede7b9ef8d1c8a0040fc6b1b` |
| `plate/jungle-pilot.js` | `0c8a7a55496b4e6449904a69c045b61519fa2fee97c5faaeba7f8222c229c2e3` |
| `plate/jungle-rivals.js` | `508847dfee91f84955f11585c9796d7e1d6228ae4940349ac55fbff42e2f53d0` |
| `plate/jungle-schedule.js` | `65c880e93ac330991c944cc07a0cada8c7ff285541509400cd8c893d21821fd4` |
| `plate/jungle-session.js` | `4eb6d900c7635879159ebbca209cdef7dbb8b4535286e509b87840478c60b8f7` |
| `plate/la-cabinet.js` | `7da0f2e8135c35ca25a3df8210e6b2aa1b581b46759684dfe61e895fb390a22a` |
| `plate/live-car.js` | `e9100557a8e80a40d2eb34d385e5cfacbc2eec925bfb7645a3eb8a78d64e8c95` |
| `plate/max-studio-commands.js` | `59c2b84ba18afa5c130f055058aa2f5acb3eea2253917d0582fc55f0ff4de764` |
| `plate/max-studio.js` | `36aba20f996abeb9373545e538dda55bc01cfd001c8b57c9dff8093fe0b3fc96` |
| `plate/minimap-pin-controls.js` | `a925fc92b79926baf6ed6be49c99731d1be68fd39ed5424b77fd4f63fb4158d6` |
| `plate/minimap-pins.js` | `9382d64eab20af1e4e7b6ebc9a95c92da44fccbbe56836a79661728f6d949801` |
| `plate/movement-queue.js` | `e4e9389b7cc43e101137ddd5e86161683452b0be335e121208ae57f4f0257639` |
| `plate/native-exact-replay.js` | `5be59fe794031b1f10f56ee610c4dd7a7b130dc43481447c7a5a83a25d03e0a3` |
| `plate/native-movement-history.js` | `adc77861351410d09b363dd31690bb2d75c9180984c64b92c0ea6a4eb2d68904` |
| `plate/native-movement-trials.js` | `99c1c0cbd54b9d5e052ea1cc8502057e543061240393a0a7a3a7b581f7e5ea8e` |
| `plate/native-recorder-commands.js` | `1edfc287ae27187c9594196c17e9ec809dc197d923af118b19504f55f09a1d3d` |
| `plate/network-tariff.js` | `921d2b5174bce92e59cf7629e8ee9cce61988c34f7b2cca2e96b5f09c0b499c1` |
| `plate/object-lod.js` | `bce81880a198c640790afe70f7bb1b72d3d8ae90fed85eaa40e92189af3de3d4` |
| `plate/observation-camera.js` | `bc44d00f45532277262e99c6b4eff1f559ce124def3db640a319c301187b0b07` |
| `plate/observation-map.js` | `413a8c9abb9c3991fda9281829e61fc3d9cb230bbe6f664b606099d85740d524` |
| `plate/online-pack.js` | `e2ebffd989804a34c34d6850508a2a6d83af223368e805f79b2f8d657f242c62` |
| `plate/online-profile.js` | `4b95b4aaca391a18d7374ff7552189c6aee7ff3c903f1f014dc0e85145580672` |
| `plate/pack-contact.js` | `ac796ece9f59be45e264e8bedafe2c4c078f6b2078c01c943192dc5ca92a2c54` |
| `plate/phone-traversal-commands.js` | `ac4f093f5e59798666ebf8aed1c2f4b42018899b219837c3f30c3457434c030e` |
| `plate/pin-map-frame.js` | `685ab8011fb25dc6963cfbc5a0c1c175b85a40e792c83bfa5e07d96bbbd05b1d` |
| `plate/pixel-surface.js` | `4e0cbb2dba8a605973728e5acb4d46e9e1d8cbec1f3c76cf17b889f46746ae64` |
| `plate/plate-camera.js` | `9811a6258e8540c33070a8c0037415699b0f08dd1e5165914523417524785ccd` |
| `plate/plate-fields.js` | `4966f264eccf9bf0bb63ee4498c68e4e5a0b42de781b0924dd89508879c3c29a` |
| `plate/plate-movement.js` | `149fa670c3c4a258f36f9576bc11f6fa98c97bf8faa61ece58c736de1d23c28c` |
| `plate/plate-occupants.js` | `b17a0e3982cad02b7310390309ad6f2e5de9b7171b5fb4130a9501c5f8eeb62b` |
| `plate/plate-pointer.js` | `754da94556bdcf2143d6b0589e4b8d22fd1a0e9d396b320bd31da1ef1f11c6dd` |
| `plate/plate-render.js` | `fafbbee6e763fb891ae035dd02cd0541cb92967df47204c48abf4386ce0b26f7` |
| `plate/plate-runtime.js` | `1dc254c342df3e9319b5c753b6245364f2f07e4a1e52d879186591c6bca1faf3` |
| `plate/plate-screen-feeds.js` | `b5e22e9a32643d5cd25acf3c4ad6d51d7354da43005781796575454856e4f7b3` |
| `plate/plate-touch.js` | `69e862ceceba1cc9ae5b58250649d921e2e1669d7acf51b9085aef365087a520` |
| `plate/plate-ui.js` | `79505dd86cd71316c5706aff7c92ad243e37f0a05c1e539b80eced3647f60fae` |
| `plate/play-turn-clock.js` | `b59219d4e09e9157cbb76699a727b32b23f475f2ddf5706501fa2873438ee31e` |
| `plate/race-spectator-panel.js` | `c0533f45b7726dc13d815cf1574bcab9352053e8b1c5ba8901d84beba7427543` |
| `plate/race-viewer.js` | `66e562643edbe653b59bb8285f13712d15c8b114616b6d407cda95785ba719d9` |
| `plate/rat-course/atlas/session.js` | `0e4ad0ae975d8126b726b7359cc250e3d631be98c0aa7b364b96b289caf6b272` |
| `plate/rat-course/cabinet.js` | `7c3b0fa2a8325048cbea33a6bc5cd8422c0c6fa77c53c7727df6006ab2d609a2` |
| `plate/rat-course/challenges/programs.js` | `980cb1de7de46ef9b0d1596fdd03605e77d1b5ab6a372181f3e4ea017464f972` |
| `plate/rat-course/challenges/race.js` | `4a05b7a88fe6a7e13e102bdf5701aa0cedd66061acb181f067e12b132e703c45` |
| `plate/rat-course/challenges/traffic.js` | `e7fad03ac831ae38f2de6eca4086c982f0c452ba2c89d9b500ffc8b622191e1c` |
| `plate/rat-course/challenges/trial-bots.js` | `ef716900367773c02674a00697c4b4560285ee6d53b61a30c6688b38802d2ec3` |
| `plate/rat-course/live-field.js` | `676c848c1cc1ae7a4485c346380d238a116d5109ea5916c430908c586ea8ba19` |
| `plate/rat-race-steering.js` | `e1093770b57bb7a6d2b6bc42a2f9780b6adffaca4e417b5055c12b73637e84e9` |
| `plate/recovered-terrain.js` | `7643a02e4df77416e3124f9b2767746a321d9ae0883f8b54c37df28a97eff48d` |
| `plate/render-fallback.js` | `67ca022bfec6d2df0de719674455409c03daf797ce7369bee9e7ba17c2c90676` |
| `plate/sandbox-population.js` | `c3336b1b72ed29ce68ba749fe2ac982693f19be1d1c17171bc453298decc971d` |
| `plate/scene-environment.js` | `fe19f41985f460c9565342cdb579550f1843ff538882256fa8935bdffd4a4247` |
| `plate/session-motion-replay.js` | `19c681d25afbf61047afff2e5f5655f4b8e0185db645d49242b491102d5a6b2b` |
| `plate/shared-jungle-world.js` | `6740c62c2bfad3b2fde6bf401d36749965a6e22631d46e0d032f9562ffefca96` |
| `plate/sky-tiles.js` | `ecdc8c936f0941dd8b2206a01a90bb718d50b2c6f3e921cd2df63afec852e61a` |
| `plate/spiral-portals.js` | `bdf898c742e456a601ae67e6231278df99510c67a12e0be76858cef6fd1dbbb5` |
| `plate/starting-district.js` | `c7af5c8e75263df42a746c9c8dc4e91f99d9a03d50b8ce056f0b2ee3ca08ce64` |
| `plate/strawman-prediction.js` | `d50065f1d3a57a0b92047af7173e6fa9eafc3722c1363c78f05b7d75e2b0656d` |
| `plate/strawman-turn.js` | `a7e7bb88ac6ac57b947a3d7fbb1b3757e393fe3b46a3442f8e41bd2f4f688e56` |
| `plate/tectonic-plates.js` | `96049bf0358e57272b12379d3ad890fa1c63fe500f3132470656a303d89ba214` |
| `plate/traversal-catalog.js` | `d31ac23ae6c8a8edd87252343aa2b60ed7f10e9f34f0719e468e429d2f57e8ff` |
| `plate/traversal-commands.js` | `f7cab4d67813ce3e6e8006155b0b594fc7cae2b3fa7e46517e2ebe9c06cae989` |
| `plate/traversal-itinerary.js` | `8c6581d26468f15cc622a2a421ea7446cad59bab7e2e84554df4e554a7a0b4b2` |
| `plate/traversal-scene.js` | `d182874db6b8d42eb0f9d1dac7fb38b7fdd466effed968c3c7d73be5e22777b5` |
| `plate/tutorial-contact.js` | `0993af30ddcef89ec12db68b8ed0f45947d1c8b7135a7d5ef1e0c9ad5fb36e82` |
| `plate/tutorial-macro.js` | `522019fcefdb45f89c47884349c45e03b2ffdf3a122324e7865a3fb2737021d7` |
| `plate/tutorial-movement-model.js` | `807ccffd7cf93d7f03b6a44c77d60420ae9f62b6fd4660b7b3754fa19207a4d8` |
| `plate/tutorial-movement.js` | `5e61fcfdd84576dc22398d01176246b968e649385e24561dff3e3b4311f04f10` |
| `plate/tutorial-rooms.js` | `e4df16cc21b40429956cb3958c7241e94f397092c3aa383ffb17d0dd043e078c` |
| `plate/tutorial-scene.js` | `e0db1a3364f669e7efab0814f7ad8cca6d013efb1f50bdec819158fffcc079bd` |
| `plate/vector-history.js` | `5245adf8b25fa5c1f3c66ac5db2cf7be8b7de71e222351744fc378e6ec534bdc` |
| `plate/vision-volume.js` | `a5f61932ee4cd2a02c88a160976c9e76afcb204fc17b6b9eba4eadcde82c2155` |
| `plate/wait-room-commands.js` | `67267d8da32673369b8c2c42a7158afc68b0553d2fe87f4e7729e21038d9ddb1` |
| `plate/wait-rooms.js` | `17d1ce0dec6b33bcace7c4ca244f94e5290e537df35dcfba6abea8ce72479643` |
| `plate/workshop-assembly.js` | `d618b44fd16ead440b9d6ffebe10d0e90b1d877f3e3856fbbe773f0900fc984a` |
| `plate/workshop-commands.js` | `44b566ed3c7748403487479ce54bfe21c06607f3f533f08fad40fbf4fe07ca7b` |
| `plate/workshop-contacts.js` | `8eb01286b696d708ac70971fefad0a75d026def15478d2692cb9b0f73582b329` |
| `plate/workshop-geometry.js` | `dbc9c3559bb9ff1be13caf7618e95234f698d09e4457c810ecd2bfd31796ccda` |
| `plate/workshop-history.js` | `6f41d5e1adfa748de0fcb458206a7c188f3c107df2700851b7c89baadbe9694c` |
| `plate/workshop-vertex-commands.js` | `f244bcec6a0286f068f28ee18fe6a6c2338f67faaf26b76e5f90f9b0999b5949` |
| `plate/workshop-vertex-draft.js` | `887335d28f96c7b414106c09496b7e3ceb5b8dba33b5a26b6cf839495385059c` |
| `plate/world-drive-history.js` | `6bf6cf0be0d4a2dccbae10e87ef050196c00d5a528f528819fcaa01cdf636198` |
| `plate/world-movement.mjs` | `e34282db8bbd879c610fe5b78a3d7203cae035a9d6761b6baeb1838cdc71ef6f` |
| `plate/world-online.js` | `45f2d675761cec9d538c287d0226d8ce67b223f9f26ce4fa834783d7af7fc635` |
| `plate/world-play.js` | `e55636aa1bb6d15db7a2af797c6129e1c6ebd7e9cbc73bb884a28bce341bebfd` |
| `plate/world-session-panel.js` | `73ad1899fe39bbe4c729603440fd5b80a06f5262ec5ece7913f899a071592786` |
| `plate/world-terrain.js` | `4c44ae8b2e2ef5967cc181ebfffe5d52af1decc2259c046e8f3cb7170a3475e2` |
| `qwerty-presentation.js` | `04b945f5ae153e4b6630e932d82d955127b5bae2ea1cd84059f84ccff422b7ba` |
| `spacetimedb/src/world/authority.mjs` | `cbd3e83b3991cc0fc10431b147957ec211aab959a810754ce0600117360cbda4` |
| `spacetimedb/src/world/pack-race.mjs` | `ac1199e3a0632dbfe1c27224ce74e0369ac8b4ffbeb44f5ce2827b395fd1d495` |
| `tests/bounce-lighting.test.mjs` | `3512b50bc5bd6d072953f590ee0d5d744b3076510081cf42088b7d528c6889d4` |
| `tests/cabinet-crossing.test.mjs` | `a1a345f2164a60de29e430532988d29c93e0eb21391d7c8343502e300e577f4f` |
| `tests/cabinet-screen.test.mjs` | `9fe657f11d7d903759c1fdb69e233aeb97d3877d62d4de476231d5d54dc95b24` |
| `tests/camera-orbit.test.mjs` | `4f090ea012b30c9c35c320646b0de1dbf274d82bb7f3e5ec43898968d3ca34c9` |
| `tests/command-board-movement.test.mjs` | `328c6977e4fa52114140df3f23bab7c1c013716c81264f86bf3c6f4bcfbb28ba` |
| `tests/courtyard-stream.test.mjs` | `dc79cba98c5bf6dfd7dd49094384019621532801d3f0de91a353baa279213998` |
| `tests/demo-resume.test.mjs` | `08f51a0e6947ca45833c69cdf4dafa19ade59eed4c4e89ec6cd93b5dfd93ddc3` |
| `tests/digital-portals.test.mjs` | `929deb9cf0ee43789f42cdfae3e1fca9ab45d7e03b7f8b5ff0cc036c48c7e4e3` |
| `tests/editor-mesh.test.mjs` | `f6c65c162ebf5da73326a152f72c5d2d350621f77cf0467b6330cfbb0f1fc70a` |
| `tests/far-shell-motion.test.mjs` | `051d30b9a011cb10de0ee7d2e0bdc463f063a0f79917bff4fc03dea43f90ac4b` |
| `tests/furniture-movement.test.mjs` | `7c784e4753cdacb424d14a8fdf1b5e50ccc7d2a127fea9c8e134c16ff8c22c16` |
| `tests/game-entry.test.mjs` | `efdab31dd0cb554f7939572bffa3d234de4d1735553d2fb70a1963a954446dcc` |
| `tests/holographic-view.test.mjs` | `5e94fe84cd3be27873adf4ac5582a2a86f0cf6c336ca671d5142a95bca3b3b54` |
| `tests/immersion-key.test.mjs` | `7836ee59c09239811603fd165301f916000cd85d5cdab9b6ab8a9dd1b1c5f85f` |
| `tests/jungle-practice-cabinet.test.mjs` | `a431fa561d38e2dab03e1d67eb8482d566da44c3002782383afd6418daab2eb4` |
| `tests/jungle-recording.test.mjs` | `295052a0381762d160aeabe2b27b619765a3b7bbf8fb5d33021a2e97a3b4612a` |
| `tests/jungle-start-lock.test.mjs` | `81d83b73b5de8a16cfaf1c79a7b43d49bce9fe2e4bf1b52d4e72d704929ed307` |
| `tests/jungle-world-phase.test.mjs` | `4e06d0b183a5996e51f54a5962d082786b1949ea064a1c81965fd3b007eae3f1` |
| `tests/move-cast-earned.test.mjs` | `31784b6af4eb6fb23edff56fd82f10da7ab8f2b9b90ce8f242380151b38a07ab` |
| `tests/native-exact-replay.test.mjs` | `24d689871e9438cd12610ab4b7eddc0c06622187b89d102c12a05bf508f5ee0d` |
| `tests/native-movement-trials.test.mjs` | `7d9765a2e0e3f60f1114d71feae8c5f30bc4b44ef78590d9203bcf7cc167ddfb` |
| `tests/native-registered-runner.test.mjs` | `a00191ca26a6118e301f211371ece277849982b0ef07087059f90a3fb35a02de` |
| `tests/phone-traversal-commands.test.mjs` | `af70fd54b1f540276f6e11f594f13952785485bcb2c8fe13fc0fa96afb8942b9` |
| `tests/plate-movement.test.mjs` | `e3e0bda72a6b210b7b7f4c9834f9389dc0084b32f2813f7644208a3f2eb97117` |
| `tests/rat-level-one.test.mjs` | `61cdd00c11e0fa3f8db7cb3dbcdafd5835adbcbdaf063a3f86745cfbfbc97f1d` |
| `tests/registered-race-spectator.test.mjs` | `e0dfecbc285b92ea13cd94144d063c1d07a182295e72a087bfba49c6f69a4015` |
| `tests/survey-slope-response.test.mjs` | `b88ad77404deac4a372d67902305f0f719eec0d2b08033073cf2d841a7893f69` |
| `tests/traversal-scene-residency.test.mjs` | `4040b4b1c87d8341b1b39442b2d47b8c5b239226b3300cd2c7a2d80ae686ed4c` |
| `tests/tutorial-008-motion.test.mjs` | `8b0ac9425ba2d3f5a35ed7bef01baae87c89f45a7c228acfb3a6e197590622b3` |
| `tests/tutorial-01-race-body.test.mjs` | `d7f343a5971691ad793b2c711de5ddf24cc13266d5ce386f24eb679c1409fd33` |
| `tests/tutorial-032-donut-follow.mjs` | `e1e7b6c2206ea9d9ab79ebda2fc01c90d07e4bf1392df497dbdbf7df1ba5da3e` |
| `tests/tutorial-32-38-resident.test.mjs` | `be203f4be6fe82bcb95200bad002a008f173cd3857bff7dd5d1b5c1abde5620e` |
| `tests/tutorial-37-jump-camera.test.mjs` | `cd3bca92d74a52c49f486387f17bc5e5b6ddc009ae0e731f69a8337cc264f1ae` |
| `tests/tutorial-56-resident-selection.test.mjs` | `9287921bd494337a8190fea6b6912b9ac42c2f6e6e610c74d7b85a51b6f5a965` |
| `tests/tutorial-74-traversal.test.mjs` | `3d8afb2c89513e662eba1f0519bfe51a18165830c4c4fb6656e292c4c802b2e2` |
| `tests/tutorial-89-controller.test.mjs` | `2e212b0a411ab451180eaf995368a0812a00d98e6d8765721bd7f918846e9638` |
| `tests/tutorial-89-reservation.test.mjs` | `437d67d4d737f2e487994a50df692b901bcaeae9c0ffbe72277abd521a028fd9` |
| `tests/tutorial-89-rival-input.test.mjs` | `52ffd3d1dc51c60a85ee823073e14adea920f3d29f05310795aaaf92ac524f6b` |
| `tests/tutorial-89-use.test.mjs` | `6e180d7d81e328fa867e3fc042bc03a50cf1beaf90cff63dff22cd4866b92c00` |
| `tests/tutorial-experiments.mjs` | `9eb67faa04f6ef9ffd7a0e6ce8912d4394ed678f749bd03c1fd6a3483c419127` |
| `tests/tutorial-paths.mjs` | `b3071cc765f59b127058a36e83b85e8f23f480d348c48b0c6d46b49f900797cd` |
| `tests/tutorial-sequence.test.mjs` | `1e6260320843d990bb2f1ab342e27db47736e74018a1c39eb450b0233011bc4b` |
| `tests/tutorial-visit.mjs` | `7e58aeb4cdd190a1ef2e0283c0720af708b081ec81d2dd32f9cd3762c8f90e63` |
| `tests/wait-rooms.test.mjs` | `3727e8d5d929ca82216906e755b247f4ee1539ebcbf859e7fff544c9f1e96037` |
| `tests/workshop-assembly.test.mjs` | `c0049b27046a9d6cb6d53e76d64bac1ae98ff1e2de0e1154e80d960a82e580cf` |
| `tests/workshop-vertex-draft.test.mjs` | `06ce602b2ef5371d85c3dd179d1df00317faa45e929b5426052ab99ebedc31ee` |
| `tests/world-room-admission.test.mjs` | `baacdadb15f1f4a2bfd25cd5e4907f43923318c9d7203c175a840d09712d7370` |
| `tests/zero-cabinet-body.test.mjs` | `5d6c937d69983f7226f7a0432a2697ee7dad7a01aaf4469d4b653e0a86f77a5e` |
| `tools/rat-level-one-drive.mjs` | `1256a09849a964d6f2ea82c7c812bd823332dbdd5f2bb7892bce38c487b2ce5c` |
| `tools/tutorial-063-067.mjs` | `18514dcc9ca06303747f6aaf4c15993feb8743b7be81cf278565e0fbb72a8556` |
| `tools/tutorial-ledger.mjs` | `39b0cd26be9ea296a3c2d2965efc52395eb3c00d20fc00aa4f6a85208df85760` |
| `tutorial-catalog.js` | `b57f78bf1c1c97a690a39e89d426264ffd12493038dece20219133de2269633b` |
| `tutorial-lessons-field.js` | `74c55c6b6e97fb3919bff27e23e6142a2515c97f2c9f0982221c678664557eaa` |
| `tutorial-lessons-systems.js` | `5834cddb7926ac1b56ccb41c37bb265af5063ab1e032bfafebf3936819b5f45b` |
| `tutorial-panel.css` | `4eb898b243ee9b7be1b82bf2aaa568ed4590dab1075175fdd6fde374c25bef46` |
| `tutorial-panel.js` | `5e743e26e564a1e478845128ba330216d03a3a12530a0b3a9c9a610f7843fdd0` |
| `tutorial-progress.js` | `1f1e335cef70165232c88022f58bbdcee8cefcbfa9b66b2eb55fa7e89f16bbf5` |
