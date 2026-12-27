// Teaching scripts are data. A resident reads the same script regardless of its operator.
// "lesson" includes design material. "engine" points to behavior in the existing game.
// Origins: Lightspeed Engine v2, user turns 4–16; engine, pow, physics etc., turns 57–69;
// Rendering System Requirements, turns 4–30; June 18 Gravy walkthrough; Dec 2 playtests.
// Also drawn from Rendering Engine Accumulation, Rendering Optimization Discussion, and the October gear corrections.
const makeLesson = category => (id, title, status, script, exercise, related, station, property) => ({
  id, category, title, status, script, exercise, related,
  ...(station ? {station} : {}), ...(property ? {property} : {})
});
const movement = makeLesson('movement');
const render = makeLesson('render');
const editor = makeLesson('editor');

export const engineSystemLessons = [
    movement('move-properties', 'Three runs, one input', 'lab', [
      'Watch the three spheres start together. Previous uses this property’s value before its most recent change. Current uses the accepted value. Proposed uses the value being edited. On the first visit, matching settings should produce matching runs.',
      'Each lane uses the same recorded inputs on clear ground. An identical path can be the correct result. Apply to player changes the live component and restarts the three trials. The edited script also follows the player back to World. Use Replay to compare without applying.',
      'Exercise 1.1 · These three runs are comparisons. Your World rider is separate. In local World choose Cabinets → Rat Race and use the cabinet. Move inside and choose Return to cabinet. Enter again, reach the green gate and jump at the start. Compare your return point with the race start.'
    ], 'Read all three values. Try Jump power 120 from the stock 108. Replay to compare the apex. In a practice session only, Apply to player and look for 108, 120, 120. Choose Back to room and tap Move forward once. Use reopens the instructor.', ['move-jump', 'move-speed', 'move-coast'], 'movement', 'leap'),
    movement('move-speed', 'Acceleration and maximum speed', 'lab', [
      'Acceleration controls how quickly successive inputs build speed. The top speed sets a ceiling. Two spheres can finish a long straight at the same speed even when one reached it sooner.'
    ], 'Change the Gear 3 maximum from 108 to 109 on the stock table. Replay the held run and compare the end positions. Try raising the Gear 1 ceiling by one with the next entry unchanged. Both runs may shift before that higher ceiling takes effect.', ['move-properties', 'move-gears', 'move-acceleration'], 'movement', 'gear-3-limit'),
    movement('move-acceleration', 'Gain per input blend', 'lab', [
      'A gear adds a defined amount of speed after its gain interval elapses. Larger gains and shorter intervals can both shorten the start. They can still produce different movement at the first few ticks.'
    ], 'Try Gear 1 acceleration 2 instead of 1. Keep the gain interval fixed. Return to 1, then change only the interval from 2 to 3. Which run starts to fall behind?', ['move-speed', 'move-ticks'], 'movement', 'gear-1-add'),
    movement('move-stride', 'Stride and acceleration', 'lab', [
      'Stride is a separate parameter of the movement program. The value taken at the start and the way a gear builds on that start can be compared on the same straight.'
    ], 'On the stock table, change Starting speed from 3 to 4. Look for the first difference before the spheres have moved one pixel. Keep the gear table fixed and replay.', ['move-speed', 'move-gears'], 'movement', 'stride'),
    movement('move-coast', 'Sliding, traction and braking', 'lab', [
      'A held direction, a release and a reversal select different responses in a gear. Releasing the control shows the coast rule. Pressing back while still moving forward shows the brake rule. These responses give the surface its feel.',
      'A stopping-distance comparison needs an equal entry speed. Otherwise a stronger accelerator can make an unchanged coast rule look slippery.'
    ], 'Start the same release run in all lanes. Read the distance traveled after release. Visit the braking room to see what changes when input reverses.', ['move-speed', 'move-brake', 'move-wall'], 'movement', 'gear-1-coast'),
    movement('move-brake', 'Brake under opposite input', 'lab', [
      'A reversal first has to overcome motion in the old direction. The gear’s brake response controls that part of the turn. After the old motion is spent, acceleration builds speed in the new direction.',
      'Exercise 21.1 · Turn without speeding up. Compare ordinary braking with Clutch. Hold G, gamepad LT or the Clutch key to roll. The script starts the ball rolling right at 4096 on flat ground. Predict what four ticks of Forward will do.',
      'The script compares three modes. All carry straight for three ticks. On tick four, 1 turns and gains speed, 2 turns at the same integer speed and 3 rolls straight. Opposite input alone does not brake a roll. Choose 021 below to test the slope.'
    ], 'Change the third gear’s brake response. Compare where the paths stop moving forward and when travel in reverse begins. For Exercise 21.1 leave the stock component in place. Only the demonstration script selects a Clutch mode.', ['move-coast', 'move-acceleration', 'move-lip'], 'movement', 'gear-3-brake'),
    movement('move-gears', 'Gears and their thresholds', 'engine', [
      'A gear selects rules for the next attempted position change. Held input builds magnitude until a threshold changes the applicable rule. Each gear can have its own gain, cadence, ceiling, release and reverse response.',
      'Gear 1 starts at zero. Later entries depend on their neighbors. If an older value cannot fit the new limits, Previous replays its earlier table. The lab uses three editable gears. Stock Gravy in World has a separate fourth gear.'
    ], 'On the original table, lower the Gear 2 entry speed from 30 to 29. Compare gear numbers before the positions separate. In World with stock Gravy on clear, level ground, compare one tap with a long hold. Let go without reversing and watch the coast. An applied lab script changes that comparison.', ['move-coast', 'move-ticks', 'move-retention'], 'movement', 'gear-2-at'),
    movement('move-retention', 'Retain a gear through a pause', 'lab', [
      'Compare two steps before the pause. Holding one direction can build speed. After releasing a high gear, a reserve can survive briefly. The retention window controls how long it lasts. A separate ceiling limits the speed you can recover. A different reserve count can still produce the same path.'
    ], 'On the stock table, compare 24 with 25 and read the reserve in ticks. Now compare 24 with 48. Watch the first step after the shared pause. Leave the speed ceiling fixed until the end.', ['move-gears', 'move-turn'], 'movement', 'retain-ticks'),
    movement('move-turn', 'Carry speed through a corner', 'lab', [
      'At a right-angle turn the old direction can carry through several ticks as the new input takes effect. The time spent steering changes the traced arc, even when the speed limit stays the same.'
    ], 'Change steering time. Compare the outside edge of the three arcs and their headings after the corner.', ['move-retention', 'move-coast'], 'movement', 'turn'),
    movement('move-ticks', 'Ticks, subpixels and input blends', 'engine', [
      'The plate simulation advances 120 ticks per second on an integer coordinate grid. A visible pixel contains 4,096 simulation positions along each axis. Small moves can accumulate before the visible pixel changes.',
      'The original MAX input profile maps analog input to digital direction combinations. It commonly groups three ticks, can use two or four, and has a distinct four-tick startup after a full idle blend. Movement is still distributed over individual logic ticks.'
    ], 'Choose Back to room. At rest, tap Move forward and release immediately. Then hold it and release. Compare the short step with continued travel and coasting. Use near the instructor to return. A first step can be smaller than a pixel.', ['move-gears', 'render-pixels', 'move-macros']),
    movement('move-registers', 'Registers and attempted steps', 'lesson', [
      'A register holds a value produced by input. One register can feed a position update. Another can hold a condition that a later rule reads. This lets two identical-looking poses lead to different next steps.',
      'In the original MAX profile the movement update proposes a direction and a magnitude. The gear changes how the next input contributes. A contact can constrain the resulting position even when the proposed step was large.'
    ], 'Draw two spheres against the same wall. One has just started moving and the other arrived in a high gear. Write the attempted step for each, then mark where contact leaves their centers.', ['move-gears', 'move-layers', 'move-ticks']),
    movement('move-layers', 'Layers, flags and contact', 'lesson', [
      'A Layer tests a relation in a region. Its result can set a flag that another rule reads. In the ledge example, leaving the near-ledge Layer triggers a second test for contact with a supporting object.',
      'Layers can also select speech or object interactions. For impacts, the original design pairs Layer results with collision gears such as brush, touch and hard touch. Each gear supplies its own response.'
    ], 'Compare crossing a ledge marker while still supported by an overlapping slab with crossing it over open air. Write the two flags and the resulting action for each case.', ['move-registers', 'move-lip', 'net-speech']),
    movement('move-fluids', 'Fluids as shared influences', 'lesson', [
      'A Fluid gives a region a rule that acts on its occupants. Gravity is the first example. Drag and buoyancy can use the same mechanism with different rules. A character can read, modify or replace its response to a shared Fluid.',
      'Gravity can still be present when the floor prevents visible downward travel. A movement script may read that influence to choose friction or slope behavior.'
    ], 'Put a floating character and a heavy character in the same volume. Keep its boundaries fixed. Identify the shared rule and the character-specific modifier needed for their paths to diverge.', ['move-gravity', 'move-coast', 'move-wall']),
    movement('move-timers', 'Timers and state transitions', 'lesson', [
      'A timer carries a finite amount of state across ticks. A script defines what starts it, what consumes it and what happens on expiry. Different scripts can use the same timer shape for different jobs.',
      'In the wall-run example, entry speed becomes time on the wall. A jump can spend the remaining time on release. In gear retention the timer instead limits how long a previous speed can be recovered.'
    ], 'In the wall study in Room 024, release just after contact. Repeat from the same speed and let time run out. Compare the jump reserve with the separate speed reserve in Room 008.', ['move-retention', 'move-wall', 'move-conditions']),
    movement('move-pressure', 'Pressure and the local speed limit', 'lesson', [
      'Pressure describes the computational and network load around an interaction. More simultaneous contacts can make each new step harder to reconcile. The design lets the affected area slow down to keep events ordered.',
      'A place can therefore have a different effective speed limit as its population and work change. A distant spectator may still see a coarse update while nearby participants need an accurate contact.'
    ], 'Compare one sphere crossing an empty intersection with several spheres converging there. Keep their input scripts fixed and identify the new interactions the engine must order.', ['move-limit-break', 'net-rings', 'net-contact']),
    movement('move-limit-break', 'Limit Breaks and decision time', 'lesson', [
      'At speeds beyond human reaction, a Limit Break can slow an interaction enough for participants to act. A separate design example allows an overloaded interaction to become turn-based while the wider network continues its 120-tick operation.',
      'The scope of the slowdown matters. An observer outside the event can advance normally while the participants wait for an ordered choice.'
    ], 'Place two racers inside a Limit Break and an observer elsewhere. Mark which next actions need an ordered decision, and which ticks outside that encounter can continue.', ['move-pressure', 'move-ticks', 'net-contact']),
    movement('move-input-window', 'Input bursts and the penalty window', 'lesson', [
      'The historical input profile counts changes of discrete input during a penalty window. A macro can produce a short burst that is difficult for a human. Exceeding the profile’s budget delays further admitted input for the window.',
      'A held key and a rapidly changing sequence may reach the same direction at the end of a window. Their change histories explain why their subsequent inputs can be treated differently.'
    ], 'Write one held input and one sequence of alternating directions ending on the same key. Count the changes and identify which sequence would exhaust a limited window first.', ['move-ticks', 'move-macros', 'net-replay']),
    movement('move-strafe', 'Facing, strafing and camera direction', 'engine', [
      'In third person, Gravy can face the camera heading while traveling sideways or backward. Facing describes orientation. The movement vector describes where the center goes. A free camera has its own orientation, so a movement lesson must say which reference frame it uses.'
    ], 'Face a doorway in third person. Strafe left, then step backward while keeping the doorway ahead. Rotate the camera a quarter-turn and repeat.', ['move-tilt', 'render-camera']),
    movement('move-jump', 'Takeoff and jump power', 'lab', [
      'Jump power changes the initial upward step. Gravity changes the steps that follow. With the same gravity, a stronger takeoff rises farther. With different gravity, matching apex heights can hide different flight times.',
      'Gravy’s story abilities come from exploration. The comparison lane lets a learner study a jump without awarding a story pickup.'
    ], 'Leave gravity fixed and change jump power. Compare height and time to apex. Restore jump power before changing gravity.', ['move-properties', 'move-gravity', 'move-lip'], 'movement', 'leap'),
    movement('move-gravity', 'Gravity fields and void recall', 'engine', [
      'In the starting world the gravity field includes air above and between slabs. Below the field boundary an airborne body carries the motion it already has. A rising body that re-enters the field can slow, reverse, and fall out again.',
      'A movement component requests a heading and speed. A surface or fluid supplies traction. In a vacuum the sphere keeps its horizontal velocity when the controls turn or release. Jump sends it up, and Dive sends it down.'
    ], 'In the local courtyard, open Settings, then Movement component. Set Local courtyard gravity fluid to Removed. Run, jump, try a turn, then use Warp to stop in place. Select Present to restore the field.', ['move-jump', 'move-teleport', 'editor-shapes'], 'movement', 'gravity'),
    movement('move-lip', 'Slopes, ledges and launches', 'engine', [
      'A slope can change the attempted step or restore ground contact as a sphere meets a rising lip. The design uses separate observations for being near a ledge and still touching support. A lip launch can occur before a fresh story character earns a jump.',
      'The original file-select jump also reads a second press during ascent. The earliest rising frame gives the largest follow-up and the last rising frame gives the smallest.',
      'Exercise 21.1 · After 006, coast on a surveyed board without steering. In the companion script choose MODE 1, 2 or 3, BOARD 003 or 002 and VZ 4096 uphill, −4096 downhill or 0 at rest. Predict the signed Z velocity after one supported tick.',
      'Y increases downward. Round (dx × gradeX + dz × gradeZ) / 4096 and add that signed step to speed once, stopping at zero. An uphill jump uses the negative step for lift. At rest, only the original Clutch roll starts.',
      'At an entry speed of 4096, board 003 gave 3508 uphill and −4684 downhill. Board 002 gave 3219 and −4973. From rest their X, Z steps were (12, −77) and (67, −110). A shared diagonal keeps support. A real uphill rim can renew one jump.'
    ], 'Walk off an edge, then repeat at a ramp lip with the same approach. Track the last grounded tick and the first airborne step. For the two surveyed boards use Exercise 21.1 in the engine manual. The ramps here connect the decks.', ['move-jump', 'move-dash', 'editor-vertices', 'move-brake']),
    movement('move-dash', 'Dash on the rise and fall', 'engine', [
      'The original Gravy demonstration uses the direction of travel at entry. A rising air dash gains forward reach and ends in an upward curl. A descending air dash carries downward motion during its forward phase. Starting near rest makes the delayed upward motion easier to see.',
      'Tangy Tie can glide, dive and bank upward. A shared opening jump can therefore lead into a different trajectory after a character change.'
    ], 'From rest in the central opening, tap Dash with no direction. Return to the same point, hold Right and tap Dash. Try the same run nearer the wall and watch where contact cuts it short. On the bench both dashes start on descent. Change Carry descent from 1 to 0 and compare the curl.', ['move-jump', 'move-cast', 'move-macros'], 'movement', 'descent'),
    movement('move-tilt', 'Tilt and the contact normal', 'lesson', [
      'A tilted sphere needs a visible orientation cue. Follow a stripe or axis on its surface and compare it with the floor normal. Camera pitch, body tilt and travel direction are three separate quantities.',
      'The architect specifies a basic body tilt control that scripts can extend. An earlier planar collision example uses 15 degrees of tilt. It keeps collision on the current horizontal layer until height crosses a boundary. Camera pitch is independent. The playable Gravy tuning station has no exposed tilt control.'
    ], 'Move the Body tilt slider through zero. Track the mark on the sphere while the horizon and the floor normal stay fixed. Then visit the wall room to try attachment.', ['move-wall', 'move-strafe', 'render-camera']),
    movement('move-wall', 'Sticking to a wall and releasing', 'lesson', [
      'In the architect’s wall-run example, speed on contact becomes a timer. While the timer runs, a Fluid acts toward the wall and against gravity. Friction sets the amount of travel along the surface.',
      'A script can convert the remaining timer to jump power or let it expire. Wall contact alone establishes neither the duration of attachment nor the strength of a release.'
    ], 'Choose an incoming speed, make contact, and advance the timer. Release early and read the remaining jump reserve. Repeat at the same speed and let the timer expire.', ['move-tilt', 'move-gravity', 'move-coast']),
    movement('move-cast', 'A shared component and earned moves', 'engine', [
      'World’s Fastest supplies Gravy Guy as a common movement component. Subgame Zero story files track a recruited cast and earned abilities. An imported profile or a tutorial preview can reproduce a move while the original file still has to earn it.',
      'Gravy Guy and Tangy Tie are visual clones with distinct aerial moves. Gravy finishes a rising air dash with a curl. Tangy wears a tie and converts descent to banked lift. Spicy Spy, Dicey Dive and Janky Jai each handle the same route differently.',
      'Exercise 25.1 · Compare the jump in 019 with the dash in 022. On your first flight, try an extra Jump while rising. Land, take off again and try Dash alone, then Right with Dash. What did the first flight change?',
      'In the earned-move test, a successful extra jump stores one puff through landing. A second puff cannot stack. Dash without a direction keeps it. A directed air dash spends it.',
      'Four practice bodies use the stock Gravy plan on this floor. All land and take off together for the second flight. The numbers below come from one directed step. Your own moves and story file stay as they were.'
    ], 'Predict how far each body travels on the first step. Go to the last line to check.', ['move-dash', 'move-spicy', 'move-dicey', 'move-janky']),
    movement('move-spicy', 'Spicy Spy and level-specific disguises', 'lesson', [
      'In the original walkthrough the architect compares Spicy Spy’s movement to Spider-Man’s. His named ability is disguise. He can transform into another character after unlocking that disguise for the level. A new level requires its own unlock.',
      'Spicy shares Gravy’s jump and earned ground dash. In the air, hold Dash to cast toward reachable geometry. A successful swing restores a rising jump. Release Dash to carry the tangent velocity. Dive fires a zip. Hold through contact to cling, including on a wall or ceiling, or release before contact to rebound. Jump pushes off a cling. Disguises remain an authored design.'
    ], 'Trace a two-level route with the same target character. Mark where acquiring the disguise changes the available route in each level.', ['move-cast', 'move-macros']),
    movement('move-dicey', 'Dicey Dive and the last puff', 'engine', [
      'Dicey carries forward momentum through repeated air jumps with a little drag. Count the puffs. The final one commits Dicey to a dive until landing. Distinct movement pickups increase the available puffs in the story implementation.',
      'The original walkthrough also describes splash damage at impact. The charge counts in the walkthrough are examples. The current story uses a provisional charge schedule.'
    ], 'Use one fewer puff than the available count on the first run. Spend the last one on the second and compare control before landing.', ['move-cast', 'move-jump', 'move-dash']),
    movement('move-janky', 'Janky Jai gains speed', 'engine', [
      'Janky’s active movement centers on jumping and holding a fast line. In the follow-up to the original walkthrough, the architect clarified that Janky gets progressively faster. The later design ties this increase to ability pickups.',
      'The story implementation increases pace with distinct movement pickups. A short runway, a precisely timed lip and a wall contact change which jumps can be connected at that pace.'
    ], 'Run the same approach before and after a movement pickup. Compare the distance covered before the jump and the landing point at the same jump tick.', ['move-cast', 'move-lip', 'move-speed']),
    movement('move-macros', 'Compose an emote from inputs', 'lab', [
      'A macro replays a timed sequence against Gravy Guy’s ordinary controls. A short step left, a pause, and a step back can express an emote. Keeping the starting pose, input timings and movement profile together makes it repeatable.',
      'In an earlier example a wall crossing picks a sequence suited to the approach angle, checks whether the crossing succeeded, and rolls back on failure. A custom teleport script can instead change position directly. Bot lesson text can be reused independently of the sequence that illustrates it.'
    ], 'Run the practice double’s step, pause, step and hop. Change the length of the pause and replay from the same start. Replace the hop with a directed teleport and compare the path.', ['move-teleport', 'move-ticks', 'play-teach']),
    movement('move-teleport', 'Teleport, Warp and authored seams', 'engine', [
      'Teleport changes position in a single operation. A portal names a destination. An authored seam uses a crossing condition to join spaces that may be far apart. A void recall uses a recent local pose and clears drift.',
      'A jump or dash has intermediate motion that can meet obstacles. A teleport script needs an explicit landing pose and a rule for motion after arrival.'
    ], 'Change Teleport distance from 96 to 97. The clear bench compares a single directed step. In the local courtyard with the gravity fluid removed, jump and try Warp while drifting. Check that you stop in place. Restore the fluid using Room 020.', ['move-gravity', 'move-macros', 'editor-streaming'], 'movement', 'blink'),
    movement('move-conditions', 'Conditional actions and reverse rollback', 'lesson', [
      'The historical reverse-rollback example registers a landing action while the sphere is falling. When a qualifying landing occurs, the previously registered action can execute even if the player sees that contact later.',
      'A replay needs the tick when the condition was registered and the tick when it became true. These establish the order even on a display that skipped the contact frame.'
    ], 'Write a falling tick, a registration tick and a landing tick in order. What changes if registration happens after landing? In local World play, open Saved work → MAX Studio → Flight. Record a 12-tick Rise and choose Finish recording and Save flight. Save two more flights, one moving left and one moving right. Reopen the rise flight and choose Inspect map → Use sphere rise → Procedure. Enter 61. Choose the left flight for Then play and the right flight for Otherwise play. Choose Run procedure. Repeat with 60 from the same origin. Rise measures 60, so the first run turns left and equality sends the second run right. Back leaves the practice flight and restores the parked body.', ['move-ticks', 'move-lip', 'net-replay']),

    render('render-bands', 'Three distance bands', 'engine', [
      'Use one landmark and walk away from it. In the near band its pixels read large. Across the middle band the renderer increases sampling with distance to maintain screen detail as the landmark shrinks. This is the highest-fidelity part of the view.',
      'The middle band is the donut. Beyond it, the outer sphere can show a panorama from an earlier capture. A sharper snapshot can still be older: resolution is how much detail it holds, and refresh is how long it waits for a new capture.',
      'Watch a resident leave the near band and come back. The engine can keep the same resident in the distant selection without holding a nearby interaction slot. Check identity on the way back as well as on the way out.'
    ], 'Pick one cabinet edge. Keep Gravy still and switch between first and third person: notice what changes on screen while the minimap locator stays put. Now keep that view and walk away from the edge. Compare the near pixels with the live donut, then use a moving landmark to spot an outer snapshot that updates in steps. Return to the same edge and compare the silhouette.', ['render-pixels', 'render-far', 'render-culling', 'render-camera']),
    render('render-minimap', 'Read the sphere inside the minimap', 'engine', [
      'The minimap projects the nearby scene around the avatar. The detailed sphere belongs inside the map frame. In the main view a low-detail, transparent body indicator preserves the apparent size of the player.',
      'Look along the lower border while tilting the camera. The frame, backing and terrain should read as one instrument all the way to the edge. The view into open space below is a useful place to spot a gap.',
      'In local World, open Holographic view if available. Choose Minimap dock. Hologram size changes the space taken by the pane. Keep the camera still and compare the same landmark relative to the sphere.'
    ], 'Change pitch and compare the sphere with the frame. Change Hologram size by one step, then restore it. With Holographic view available in local World, choose Minimap pins → Place directional pin. Disable pin, then Enable pin. Try Use 360° view from the same spot. Delete only your practice pin.', ['render-camera', 'render-view-sense', 'render-palette']),
    render('render-pixels', 'An object keeps its pixel grid', 'lesson', [
      'Inside the Center, moving objects and the default camera advance in whole world pixels. Simulation positions retain the fraction until the next crossing.',
      'Watch a single painted edge while orbiting. A stable edge follows the object’s grid. A screen-wide mosaic would slide over the paint as the camera moves.'
    ], 'Approach a painted edge slowly. Compare the last few steps with Camera smoothing off and on.', ['render-bands', 'move-ticks']),
    render('render-culling', 'What is culled, and from where?', 'engine', [
      'A change of follow distance moves the camera. A draw-distance control changes where a rendering band ends. Directional culling can hide a surface from the main view while the nearby overview still depicts its location.',
      'Use an object on the border so a step across it changes a single condition. A large object can cross the border before its center does.'
    ], 'Leave the avatar beside a cabinet. Turn the view, adjust camera distance, then walk across the field border. Identify which operation changed the camera, the observation direction and the distance band.', ['render-view-sense', 'render-camera', 'render-bands']),
    render('render-view-sense', 'View, Sense and projection', 'lesson', [
      'The original two-pass renderer discovers information from the avatar, then projects it from the selected camera. View is the forward observation. Sense samples the surrounding area more slowly. The full terrain map serves a separate navigation purpose.',
      'Changing perspective can expose a gap in what has been observed. The design allows a separate observation feed to contribute missing information.'
    ], 'Place an unseen object behind an avatar in a sketch. Move only the camera, then turn the avatar. Mark the first step that can observe the object.', ['render-camera', 'render-minimap', 'render-light']),
    render('render-camera', 'Follow, orbit and free camera', 'engine', [
      'A camera has a position, heading and pitch. A third-person camera can orbit around an avatar. A free camera can move its own center. Neither operation by itself moves the avatar or changes its collision body.',
      'A camera-facing strafe still points the body forward. Independent pointer, look and targeting controls let a player select a cabinet without converting a menu action into a movement input.',
      'In third person, tap Jump once with the view fixed. Watch a floor edge move down the screen on ascent and return on landing. In Free camera, rise above the same edge. This time the sphere should stay on the ground.'
    ], 'Keep Gravy stationary. Pull back, orbit and change pitch. Watch a floor landmark and the minimap locator to distinguish the camera movement from a change in world position.', ['move-strafe', 'render-minimap', 'render-culling']),
    render('render-far', 'Far snapshots and refresh', 'engine', [
      'The far view can reuse a settled panoramic capture. Capture resolution determines spatial detail. The interval between captures determines how quickly a change becomes visible. Static scenery and a moving subject reveal different limits.',
      'When an object approaches, the transition to the live middle view must preserve its place in the scene.',
      'Keep the observer still. A distant resident can move between background captures. Track the resident and a fixed edge separately. Seeing one move tells you little about when the other was sampled.'
    ], 'Compare a stationary silhouette and a moving subject at the same distance. Change the far snapshot quality, then compare sharpness separately from how often the scene changes.', ['render-bands', 'render-culling', 'editor-streaming']),
    render('render-palette', 'The Tesseract palette', 'engine', [
      'The original entrance supplies an indigo cave, gray keys, white wire and colored glass. The courtyard keeps its gray, blue and warm stone colors. Rainbow accents mark bevels, lamps and controls. A selected color family tints broad faces while each region retains its own color.',
      'The display palette can tint a region while the authored plate dimensions, placement and collision stay the same.'
    ], 'Find one face, one bevel and one lamp on the same cabinet. Follow their boundaries against the terrain and inside the minimap at two viewing distances.', ['render-minimap', 'render-bands', 'editor-shapes']),
    render('render-light', 'Retained light and visible surfaces', 'lesson', [
      'The lighting design can load an off-camera occluder because it casts a shadow into the observed area. Ray-hit information is stored in surface space and can be reused when a camera changes perspective.',
      'Where neighboring ray results disagree, additional samples can refine a boundary. The design uses these boundaries as inputs to stylized surface drawings.'
    ], 'Sketch a light, a post outside the view, and a visible floor. Move the camera, then move the post. Decide which change invalidates the stored shadow.', ['render-view-sense', 'render-pixels']),
    render('render-screens', 'A screen inside a cabinet', 'engine', [
      'From a distance, a cabinet can show a small cached picture. Up close, a destination preview can show the scene behind the glass and shift with the observer. An attached screen feed can replace the preview.',
      'Loading through a cabinet preserves a departure point and allows a return. The outer body, the image on the glass and the destination are separate parts of the experience.',
      'Exercise 41.1 · In World, choose Cabinets → Space Mystery Dungeon Spectacular. Use the cabinet, choose Press Jump to Begin and Play selected file in a fresh profile. Move inside, then choose Return to cabinet.',
      'Enter again. From the starting view, step right of the raised shelf. Move backward to the far end, then left toward the green gate. In Safeside Jungle, choose Menu → Return to plate. Repeat once.',
      'Watch the landmark when you get back. The World keeps a copy of your approach while the same rider moves through the cabinet and course. The return position alone cannot identify the original rider.'
    ], 'Compare the image on the glass, the walk inside and the restored World position.', ['render-far', 'move-teleport', 'play-screens']),
    render('render-exodus', 'Exodus and a spatial audience', 'lesson', [
      'The architect’s Exodus proposal arranges a virtual audience at tables or threads. A 2D or 3D view presents the conversation spatially. In the delivery example a streamer can carry out a delivery while that audience watches.',
      'OBS contributes a program view. The field delivery has its own holder, route and handoff. Watching the feed and accepting the payload are different events.'
    ], 'Follow one audience member, one carrier and one recipient. Mark where each can observe the delivery and which participant can acknowledge receipt.', ['play-screens', 'field-delivery', 'net-speech']),

    editor('editor-footprint', 'Spend polygons on the footprint', 'lesson', [
      'Start with dimensions and walkable space. A doorway needs its actual width, a step needs its height, and an approach needs a clear turn. A flat wall can stay a single face even when its surface has visual detail.',
      'Every non-avatar object, including a parked or occupied vehicle, counts toward its plate’s map budget. The workshop shows targets for placed geometry. Use the minimap and the view from a busy doorway to see how much detail each needs.'
    ], 'Sketch an entrance, a turn and a landing. Remove one decorative face, then one face that defines a doorway. Which edit changes the route?', ['editor-vertices', 'field-footprint', 'editor-shapes']),
    editor('editor-vertices', 'Place a vertex on an axis or plane', 'lesson', [
      'In the original editor design a vertex can move along one axis or within a plane. With two doorway corners on the same floor, changing width should move the chosen horizontal coordinate and preserve elevation.',
      'Open Vertex construction in the plate editor. Pick a drawing plane and click grid points, or enter local X, height and Z one vertex at a time. Load a saved base to move a corner, then update the selected base.'
    ], 'Pick a corner of a ramp. First increase its width, then increase its rise. Mark which coordinates must stay fixed in each edit.', ['editor-footprint', 'editor-ribbons', 'move-lip']),
    editor('editor-ribbons', 'Build a strip and start another', 'lesson', [
      'A ribbon reuses adjacent vertices along a path. Consecutive pairs can model a walkway or a curb. A primitive restart ends the first strip before a disconnected strip begins.',
      'Choose Start another strip after the last complete face. Matching coordinates reuse a vertex. Place physical mesh to add the strips to the plate with their own collision faces.'
    ], 'Trace both edges of two disconnected paths. Identify the exact pair of vertices after which the strip must restart.', ['editor-vertices', 'editor-footprint']),
    editor('editor-shapes', 'Build and reuse a named piece', 'engine', [
      'The workshop places boxes, ramps, spheres, columns and library pieces. A placement supplies a transform. Compile a selection under a name to reuse its parts as a single item. Decompile restores the constituent placements.',
      'Each copy of a shared doorway counts toward the plate’s vertex and polygon targets. You can keep building above either target. Optimize selected geometry joins boxes that share a full face and welds matching vertices across selected meshes. Attach ReShade detail supplies an aligned middle-field mesh while collision keeps using the base.'
    ], 'Make a doorway from separate pieces, compile the selection, then place a rotated copy. Inspect width, height and clear approach at both placements.', ['editor-footprint', 'editor-history', 'render-palette']),
    editor('editor-history', 'Edits, transforms and versions', 'engine', [
      'A local edit can move, tint, remove or undo a placement. Publishing a plate sends a particular revision to the shared library. Changes made afterward can still exist on the editing device.',
      'The broader map design uses base nodes, offsets, additions and seeded patterns. A modified appearance and an erased construction history have different consequences when a map must be rebuilt.'
    ], 'In the Tectonic plate editor, choose a practice plate. Use Rename plate and give it a temporary name. Read the local title, then use Undo to discard that edit and check the original title. Try Redo to see the draft again, then Undo before leaving. These are local edits: the revision another device reads only changes when you publish. Leave Plate tools and sharing untouched for this exercise.', ['editor-shapes', 'editor-streaming']),
    editor('editor-streaming', 'Chunks, seams and complete geometry', 'engine', [
      'The courtyard loads detailed terrain from spatial tiles and keeps an overview of more distant plates. A boundary-crossing slab still has one identity even when it is relevant to more than one nearby cell.',
      'The route across a seam should preserve both the floor under the player and the elevation of its continuation. A distant image can look continuous while its collision data is still absent.'
    ], 'Follow a graded ledge across a tile boundary. Check the floor and contact on both sides, then turn back and check the same seam after returning.', ['render-far', 'world-seam', 'editor-footprint'])
];
