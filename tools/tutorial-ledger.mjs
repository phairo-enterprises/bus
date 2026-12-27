// The map's existing catalog owns room order, names, scripts, destinations and
// editable fields. This report joins measured evidence to those same IDs.
// No second room registry and no persistent player or telemetric data.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {EngineLessons} from '../tutorial-catalog.js';
import {createTutorialMap} from '../plate/tutorial-rooms.js';
import {titleBuild} from '../map-stream-version.js';
import {visitAtlas,checkKeys,visitProperties,terrace} from '../tests/tutorial-visit.mjs';
import {history,minimap,traversal,ratRace,feeds} from '../tests/tutorial-paths.mjs';
import {measure,directions,combined,courtyard,compareHeading,plates,sight,turnWindow,prediction,tariff,walkDecks,landing} from '../tests/tutorial-experiments.mjs';

const base='4aa7058fe3d945d4324c1fab774505ad6a9728b3';
const root=new URL('../',import.meta.url);
const output=new URL('MAX-Engine-Tutorial.md',root);
const catalog=EngineLessons.lessons,lookup=id=>EngineLessons.byId.get(id);
const pad=n=>String(n).padStart(2,'0');
const code=value=>'`'+value+'`';
const dot=(l,i)=>l.number+'.'+pad(i);
const range=(f,i,j=i)=>'['+f+' L'+i+(i===j?'':'–'+j)+'](./'+f+'#L'+i+'-L'+j+')';
const oldLink=(f,i,j)=>'[Original script](https://github.com/phairo-enterprises/bus/blob/'+base+'/'+f+'#L'+i+'-L'+j+')';
const sources=new Map();
function source(file){
  if(!sources.has(file)){
    const content=readFileSync(new URL(file,root));
    const digest=createHash('sha256').update(content).digest('hex');
    const lines=content.toString().split(/\r?\n/);
    if(!lines.at(-1))lines.pop();
    sources.set(file,{lines,digest});
  }
  return sources.get(file);
}
function ref(file,i,j=i){
  const {lines}=source(file);
  assert(1<=i&&i<=j&&j<=lines.length,file+' L'+i+'–'+j+' exceeds '+lines.length);
  return range(file,i,j);
}
function pins(paths){
  return paths.split(' ').map(s=>{
    let [f,n]=s.split('@');
    if(f.startsWith('/'))f=f.slice(1);else f='plate/'+f;
    if(!/\.\w+$/.test(f))f+='.js';
    const [start,end]=n.split('-').map(Number);
    return ref(f,start,end);
  }).join(' · ');
}
function scriptLocation(lesson){
  const file=lesson.category==='field'?'tutorial-lessons-field.js':
    ['movement','editor','render'].includes(lesson.category)?'tutorial-lessons-systems.js':'tutorial-catalog.js';
  const {lines}=source(file);
  const first=lines.findIndex(l=>l.includes("'"+lesson.id+"'")&&(
    l.includes("id: '"+lesson.id+"'")||l.includes("room('"+lesson.category+"','"+lesson.id+"'")||
    l.includes(lesson.category+"('"+lesson.id+"'")));
  assert(first>=0,lesson.id+' source');
  const last=lines.findIndex((l,i)=>i>first&&(lesson.category==='field'?/^  }/.test(l):/^\s*\],/.test(l)));
  assert(last>first,lesson.id+' end');
  const original=originals[Number(lesson.number)-1];
  const local=ref(file,first+1,last+1);
  const refs=lesson.script.map((text,i)=>{
    const n=lines.findIndex((s,k)=>k>first&&k<last&&s.includes(text));
    if(n<0&&lesson.keyboardSteps?.[i]){
      const from=lines.findIndex(s=>s.includes(text));assert(from>=0,text);return ref(file,from+1);
    }
    assert(n>=0,text);return ref(file,n+1);
  });
  return {local,refs,original:original?oldLink(file,...original):"New lesson"};
}
export async function runSequence(){
  const visit=await visitAtlas(),walk=await walkDecks();
  const state={visit,walk,terrace:terrace(),keys:checkKeys(),bench:measure(),actions:directions(),combined:combined(),landing:landing(),
    court:courtyard(),heading:compareHeading(),plates:plates(),sight:sight(),window:turnWindow(),
    peer:prediction(),tariff:tariff(),pins:minimap(),history:history(),traversal:await traversal(),rat:await ratRace(),feeds:await feeds()};
  const summary=visit.rows.reduce((v,r)=>{v.lines+=r.lines;v.links+=r.links;v.stations+=Number(!!r.station);return v;},
    {lines:0,links:0,stations:0});
  assert.equal(walk.rooms,catalog.length);
  assert.equal(summary.links,visit.traveled);
  assert.equal(summary.stations,13);
  const a=state.bench;
  assert.equal(a.length,26);
  assert.deepEqual(a.filter(p=>p.min===p.max).map(p=>p.id),['gear-1-at']);
  assert.deepEqual(a.filter(p=>!p.changes).map(p=>p.id),['gear-1-at','gear-1-limit','gear-2-limit','retain-ticks']);
  return {...state,summary,panels:visitProperties(a,control)};
}

// Immutable original #322 script spans in the same order as the pinned ID digest.
const originals=[
  [15,18],[19,21],[22,24],[25,27],[28,31],[32,34],[35,38],[39,41],[42,44],[45,48],
  [49,52],[53,56],[57,60],[61,64],[65,68],[69,72],[73,76],[77,79],[80,83],[84,87],
  [88,91],[92,95],[96,99],[100,103],[104,107],[108,111],[112,115],[116,119],[120,123],[124,127],
  [128,131],[133,136],[137,140],[141,144],[145,148],[149,152],[153,156],[157,160],[161,164],[165,168],
  [169,172],[173,176],[178,181],[182,185],[186,189],[190,193],[194,197],[198,201],[21,24],[25,28],
  [29,32],[33,36],[37,40],[41,44],[45,48],[49,52],[53,56],[57,60],[61,64],[68,71],
  [72,75],[76,79],[80,83],[84,87],[88,91],[92,95],[96,99],[100,103],[104,108],[109,112],
  [113,116],[6,13],[15,22],[24,31],[33,41],[43,50],[52,59],[61,68],[70,77],[79,86],
  [88,95],[120,125],[126,130],[131,134],[135,138],[139,142],[143,146],[147,151],[152,155],[156,159],
  [160,163]
];

// These are evidence annotations, not new lessons or runtime controls. The
// catalog supplies every authored line, exercise, station and combination.
function notes(r){
  const a=r.actions,c=r.court,k=r.keys;
  const records=new Map();
  function add(id,paths,parameter,expect,observed,limit,kind='Measured'){
    assert(lookup(id)&&!records.has(id),id);
    records.set(id,{paths,parameter,expect,observed,limit,kind});
  }
  const pose=a=>a.join(', ');
  const lab='tutorial-movement-model@34-80 tutorial-movement-model@130-201';
  const roll='plate-movement@413-519';
  const gaze='avatar-vision@8-19';
  const game='plate-runtime@1484-1502';
  function bench(id,paths,expect,edge){
    add(id,paths+' '+lab,'Use the station selector and Proposed value.',expect,
      'The table below compares the same input, checks range rejection, applies the trial and reads back all lanes.',edge,'Bench');
  }
  bench('move-properties','tutorial-movement@76-104 plate-runtime@1108-1129',
    'An unapplied proposal leaves the actor alone. Apply restarts three runs with the former value on the left.',
    'World return retained Jump power '+r.visit.returnedLeap+'. Apply replaces the live component in this session. A stale proposal lost to a changed component and was rejected.');
  bench('move-speed',roll,'A higher top ceiling lets the last gear travel farther.',
    'Raising the first two ceilings alone produced matching paths because the next entry thresholds stayed put.');
  bench('move-acceleration',roll,'Gain and interval can change the first separation independently.',
    'Keep speed, entry and other gains fixed. A zero gain is allowed only in the terminal gear.');
  bench('move-stride',roll,'A larger start moves farther on the first admitted step.',
    'The first separation is smaller than a visible pixel. Compare Room 034.');
  bench('move-coast',roll,'More traction shortens the distance after release.',
    'Compare equal entry speeds. Opposite input starts a different trial in Room 006.');
  bench('move-brake',roll,'A stronger brake spends forward speed earlier when Right changes to Left.',
    'Coasting and reversing from the same speed are different inputs.');
  bench('move-gears','plate-movement@137-156 plate-movement@344-412 '+roll,
    'A lowered second entry can change the gear before it changes the position.',
    'Lower Gear 2 entry to 29, Apply, lower Gear 1 ceiling to 29 and Apply. Previous fell back to the compatible table and showed '+r.combined.values.join(' / ')+'. Stock World Right for 160 ticks reached '+c.world.gears.map(([t,g])=>g+' at '+t).join(', ')+' including release. Its coast was '+c.world.coast+' pixels. The applied trial used a portable script.');
  bench('move-retention',roll,'A longer window can preserve reserve through a pause.',
    'At 24 and 25 ticks only the reserve differed. At 24 and 48 ticks the paths split at sample '+r.combined.first.t+' with X '+r.combined.first.x.join(' and ')+'.');
  bench('move-turn',roll,'Longer turning changes the path through a right-angle corner.',
    'Rotate the gameplay basis separately in Room 018 so the input stays comparable here.');
  add('move-ticks','movement-queue@7-57 plate-runtime@197-207 plate-runtime@1273-1281 '+game+' plate-movement@289-341',
    'Move forward, hold time and release time.',
    'A short tap must survive until an accepted blend. Cleared actions must leave no residual step.',
    'Forward Z '+k.world.join(' → ')+' in World, '+k.before.join(' → ')+' in the tutorial and '+k.after.join(' → ')+' after Apply. A 60-tick stall held Z steady. On admission the tap moved '+Math.abs(a.blocked[1][3])+' pixels. Three fresh taps moved '+Math.abs(a.repeat[0][3])+'. A 26-tick hold stopped after '+Math.abs(a.held[2][3])+'.',
    'Clear input, pause, exit and an external driver each left no queued motion. The unchanged #322 tutorial lost the quick tap.');
  add('move-registers','plate-movement@634-662 plate-movement@1162-1173 tutorial-rooms@31-38',
    'Initial Z relative to the wall and Right with Dash.',
    'The resolved step ends at solid contact. On the clear lane the same input reaches farther.',
    'At the Room 022 arrival offset X advanced '+a['dash-right'][0][1]+' pixels. The center line advanced '+a.opening[0][1]+' in the same 12 ticks.',
    'These are resolved positions. The original register diagram has no independent register editor.');
  add('move-layers','tectonic-plates@146-161','Sample height at the first bench.',
    'At one X/Z, support depends on which surface is below the body.',
    'Queries at offsets −70, 0 and +5 returned '+r.plates.supports.map(x=>x??'no support').join(', ')+'.',
    'Surface lookup is verified. The broader Layer flag language remains a design exercise.','Partial');
  add('move-fluids','plate-movement@33-69 plate-movement@999-1055 plate-runtime@1825-1834 /tests/plate-movement.test.mjs@567-606',
    'Local courtyard gravity fluid, Present or Removed.',
    'Without gravity a turn in free drift preserves the incoming velocity.',
    'Velocity stayed '+pose(c.drift.velocity)+' over ten ticks of perpendicular input. Restoring the fluid returned the body to Y '+c.drift.floor+'.',
    'The companion stride test compares zero, quarter and full traction independently. A second character, buoyancy and swimming remain untested here. No water or course placement changed.','Partial');
  add('move-timers','tutorial-contact@65-115 '+roll,'Wall timer in Room 024 or retention in Room 008.',
    'Expiry removes the reserve. Early release preserves part of it.',
    'The diagram read 60/100 on early release and disabled Release jump at expiry. The separate retention trial changed its reserve at tick 14.',
    'The wall timer controls the diagram only.','Study');
  add('move-pressure','plate-runtime@40-42 play-turn-clock@17-95','One-second manual turn with a pending receipt.',
    'Planning and waiting must cost no movement ticks.',
    'The two phases consumed '+r.window.planned+' and '+r.window.waiting+' ticks. Playback consumed '+r.window.ticks+'.',
    'The tutorial map itself does not enable pressure turns. Intersection load and remote delay were not reproduced.','Component');
  add('move-limit-break','play-turn-clock@23-95','Manual submission and receipt timing.',
    'One submission is accepted. A second submission cannot replace it.',
    'The clock retained the first choice and played '+r.window.ticks+' ticks after receipt.',
    'This tests the turn clock. A playable local Limit Break and a second observer remain unverified.','Component');
  add('move-input-window','movement-queue@7-57 plate-movement@318-341','Hold a key or issue fresh taps.',
    'Fresh edges and a held action take different paths through admission.',
    'One tap, three taps and a held action produced three distinct distances. An opposed tap plus Right produced X/Z '+pose([a.chord[0][1],a.chord[0][3]])+'.',
    'The historical change-penalty window is a design comparison. No penalty threshold was inferred.','Partial');
  add('move-strafe','plate-camera@374-397 plate-movement@254-289 plate-runtime@1589-1596',
    'Turn the camera basis a quarter-turn before the same 16-tick Forward input.',
    'The motion vector should rotate by the same angle.',
    'X/Z changed from '+pose(r.heading.forward)+' to '+pose(r.heading.turned)+'.',
    'A rendered third-person doorway, strafe and facing still require the screen operator.','Component');
  bench('move-jump','plate-movement@933-998 plate-movement@1264-1288','For the same gravity a higher launch should give more lift.',
    'The live sphere moved Y by '+a.jump[0][2]+' after two ticks and landed by tick 127. No story skill is granted.');
  bench('move-gravity','plate-movement@33-90 plate-runtime@1825-1834 plate-ui@3624-3630',
    'Stronger gravity lowers the jump. Removed courtyard gravity lets a jump become drift.',
    'In a separate local World run Warp stopped drift at '+pose(c.drift.stop)+' with all velocities zero for 20 ticks. Restoring the field landed at '+c.drift.floor+'.');
  add('move-lip','plate-movement@731-864 plate-movement@887-932 tutorial-rooms@39-46 /tests/plate-movement.test.mjs@45-71',
    'Forward/back on the west gallery and the six connecting slabs.',
    'The player must reach each deck without a forced jump.',
    'The six midpoint floors were '+pose(r.plates.midpoints)+'. The player crossed all six each way.',
    'The separate World test reached Gear 4 on north-climb and launched beyond north-launch with negative vertical velocity. It does not measure the tutorial ramp at speed.','Partial');
  bench('move-dash','plate-movement@1055-1121 tutorial-macro@38-66',
    'Neutral Dash adds no travel. Directed Dash outpaces Right. Carry changes a falling dash.',
    'After 12 ticks the actor moved '+a.dash[0][1]+' / '+a.right[0][1]+' / '+a['dash-right'][0][1]+' pixels for neutral / Right / directed Dash. At the central opening the actor and clear macro both moved '+a.opening[0][1]+'. The bench starts both settings on descent.');
  for(const [id,lines,control,expect] of [
    ['move-tilt','41-64','Body tilt slider.','The mark moves while the normal stays vertical.'],
    ['move-wall','65-115','Incoming speed, elapsed time, contact, release or expiry.','Early release keeps reserve. Expiry disables release.']
  ])add(id,'tutorial-contact@'+lines,control,expect,'The in-panel controls responded.','No player movement binding or in-world wall run is demonstrated.','Study');
  add('move-cast','plate-movement@943-944 plate-movement@1077-1088 plate-movement@1278-1288 tutorial-movement-model@226-256 /tutorial-panel@136-149',
    'Separate the direct grant from the optional earned grant. Vary only the earlier successful air jump.',
    'The uncharged earned run stays still on the dash tick. The charged run and both directly granted runs advance together.',
    'At the matched airborne pose the four results were 0 / 0, 8 / 11, 8 / 11 and 8 / 11 for X displacement and ticks remaining.',
    'The readout appears only on the final built-in lesson line. The test does not alter the player, equipment or story.');
  add('move-macros','tutorial-macro@23-66 tutorial-macro@105-172','Choose actions and whole durations of 1–360 ticks per step.',
    'Only a valid sequence can replay from the practice origin.',
    'Neutral Dash on clear ground moved zero. A directed burst moved '+a['dash-right'][1][1]+' pixels after 12 ticks.',
    'Live room walls can shorten travel. This isolated practice tape is separate from a saved production recording.');
  bench('move-teleport','plate-movement@45-90 plate-movement@218-224',
    'A clear blink changes the endpoint immediately. In gravity-free drift Warp stops in place.',
    'Collision can shorten a regular blink. A void recall and a cabinet gate use different conditions.');
  add('move-conditions','plate-runtime@1508-1530 plate-runtime@1604-1611 native-exact-replay@108-144 native-movement-trials@83-122 strawman-turn@3-50 /tests/tutorial-experiments.mjs@354-394 /tests/native-movement-trials.test.mjs@64-111',
    'In World, jump once. Compare the falling tick and the landing event for the same input under Gravy, Spring and the Room 001 Jump power proposal. For the separate turn rule choose Right, Reverse on landing and Stop on contact.',
    'The original and untouched Gravy should land together. Direction reverses on the landing flag. Contact Stop overrides a simultaneous landing.',
    'On a '+r.landing.ticks+'-tick recording, descent began at tick '+r.landing.falling+'. Original, Gravy, Spring and the unapplied Jump power 120 trial landed at ticks '+r.landing.landings.join(', ')+'. The native input decisions were '+r.landing.reactions.map(d=>d[0]).join(' → ')+'. The recording and live body were unchanged.',
    'The input choices were checked separately from the jump. A condition first recorded after tick '+r.landing.hit+' misses that landing without a rewind. No retroactive execution was established. The related Studio threshold exercise is deferred.','Component');
  function companion(id,paths,test,parameter,expect,observed,limit){
    add(id,paths+' /tests/'+test,parameter,expect,observed,limit,'Companion check');
  }
  companion('render-bands','object-lod@3-17 far-panorama@110-135','far-shell-motion.test.mjs@10',
    'Observer distance, detail limit and sampling density.',
    'A detailed object, middle band and retained far image have different update costs.',
    'The far-shell case checks that the sampling requirement is met before a complete band consumes the target.',
    'Visible transitions and apparent sharpness at one cabinet still need a camera pass.');
  add('render-minimap','plate-ui@3172 minimap-pin-controls@99-162 minimap-pins@63-118',
    'Choose a local directional pin, its enabled state and its view type.',
    'The same pin should toggle, become panoramic and then be removed without moving the player.',
    r.pins.map(([l,t,on])=>l+' → '+(t?t+' '+(on?'on':'off'):'empty')).join('. ')+'.',
    'The fixture verified stored pin state. The Chromium pass checked the actual menu and the restored pane. Independent survey magnification is still unresolved. Frame edges during tilt and pitch changes still need inspection.','Partial');
  add('render-pixels','plate-camera@4-19 pixel-surface@104-117',
    'Choose a subpixel body position and the view that receives the residual camera offset.',
    'The visible body snaps down per axis and the following lens receives the remainder.',
    'Position 1.25, 12.5, −0.25 mapped to '+pose(r.sight.body)+'. Lens delta '+pose(r.sight.camera)+'. The source pose was unchanged.',
    'The negative Z check catches truncation toward zero. Pixel sharpness remains a physical observation.','Component');
  add('render-culling',gaze+' vision-volume@304-327','Observer range and half angle.',
    'An in-range front target passes while a target behind a directional observer fails.',
    'At a range of five metres, the front sample returned five and the rear sample was outside. A four-metre limit rejected even the turned observer.',
    'Distance and bearing are verified here. A whole scene can include other observers and occlusion.','Component');
  add('render-view-sense',gaze,'Test a rear point with directional and panoramic observers.',
    'The rear point can become observable without moving it.',
    'A half angle of π admitted the rear point at '+r.sight.distance+' metres. A directional observer excluded it.',
    'This covers the observer rule only. It cannot establish the entire two-pass design.','Partial');
  companion('render-camera','plate-camera@193-240 plate-camera@374-397 observation-camera@148-176','camera-orbit.test.mjs@22',
    'Follow orientation, free observer and pitch.',
    'The lens can cross each pole without reversing a ground strafe.',
    'The orbit case crosses both poles with a continuous heading. Room 018 measured the change of movement basis.',
    'The actual ground landmark and perceived motion require a physical view.');
  companion('render-far','far-panorama@14-28 far-panorama@573-599','far-shell-motion.test.mjs@10',
    'Capture depth, resolution and refresh timing.',
    'Insufficient sampling cannot be treated as a complete new band.',
    'The moving-shell checks include bands with insufficient coverage.',
    'The age of the displayed moving silhouette has no live readout in this room.');
  add('render-palette','arcade-palette@3-10 arcade-palette@48-69',
    'Inspect the original cave, neutral and wire constants.',
    'Color identity stays separate from the illumination applied to a face.',
    'The shared palette returned '+r.plates.colors.join(', ')+'.',
    'The code values do not measure the appearance of a displayed pixel.','Component');
  companion('render-light','bounce-lighting@108-156 bounce-lighting@317-342','bounce-lighting.test.mjs@210',
    'Camera, optical ray and the named tutorial plate.',
    'A tutorial sector sample retains the actual plate identity.',
    'The tutorial optical-ray case carries the namespaced sector through the lighting exchange fixture.',
    'Moving an off-camera occluder in a displayed scene remains an operator exercise.');
  companion('render-screens','cabinet-preview@127-152 cabinet-exhibit@68-98','cabinet-screen.test.mjs@12',
    'Viewpoint, selected glass and scene budget.',
    'A selected cabinet owns its preview without forcing every display to full detail.',
    'The 4K switch checks the selected body and the frame.',
    'The Rat Race screen and the Subgame Zero route are separate checks. A correct return image alone cannot establish body identity.');
  companion('editor-footprint','workshop-contacts@52-81 workshop-geometry@173-194','editor-mesh.test.mjs@52',
    'Footprint and triangles supporting the landing.',
    'Open corners remain clear even when the broad bounding box contains a point.',
    'The physical triangle case checks a floor, head contact and a lateral sweep.',
    'The specific door sketch and polygon allocation remain design work.');
  companion('editor-vertices','workshop-vertex-draft@36-80 workshop-vertex-commands@15-47','workshop-vertex-draft.test.mjs@21',
    'Draft coordinate fields and the selected face.',
    'Unfinished coordinates must survive a switch without becoming committed geometry.',
    'The draft case preserves partially entered fields and winding through reload.',
    'A visible plane drag was not measured.');
  companion('editor-ribbons','workshop-vertex-draft@41-80','workshop-vertex-draft.test.mjs@21',
    'Vertex order and strip restart.',
    'Winding survives a round trip. A new strip must not bridge disconnected paths.',
    'The strip case checks winding and resumption.',
    'The exact two-path drawing remains a manual comparison.');
  companion('editor-shapes','workshop-assembly@8-50 workshop-commands@441-472','workshop-assembly.test.mjs@30',
    'Selection pivot, offset, copies and turn.',
    'A transformed copy can be edited without changing its source.',
    'The duplicate case rotates around the selected pivot and round-trips a single history operation.',
    'The particular doorway described by the instructor was not authored here.');
  add('editor-history','workshop-commands@88-101 workshop-commands@537-555 workshop-history@90-103',
    'Rename only the disposable local plate, then use Undo, Redo and Undo.',
    'The last Undo should restore the starting name on reopen.',
    r.history.titles.join(' → ')+'. Reopened document matched the original. One Redo remained available.',
    'The storage fixture is isolated. Neither publishing nor a second device is involved.');
  companion('editor-streaming','tectonic-plates@163-204 world-terrain@286-297','courtyard-stream.test.mjs@25',
    'Tile edge, slab owner and signed slope.',
    'Each cell touched by a slab must resolve to its original signed footprint.',
    'The coverage case checks the original slab at each closed footprint.',
    'The rendered edge at the stream transition needs a visual pass.');
  add('world-plates','tectonic-plates@53-84 tectonic-plates@146-160 plate-movement@20-31',
    'Sample below and above the Room 001 middle bench at the same X/Z.',
    'The nearest upper surface below the query should win. Below both surfaces no support should remain.',
    'At heights 360, 430 and 435 the queries returned '+r.plates.supports.map(x=>x??'no support').join(', ')+'.',
    'This is a support query. The 91-room walking run separately checks grounded travel.');
  add('world-gravity','plate-movement@33-74 plate-runtime@1825-1834',
    'Use the local World gravity-fluid switch and compare the six gallery midpoints.',
    'The gravity state and the local supporting surface must be read separately.',
    'Warp stopped the drifting body at Y '+c.drift.stop[1]+'. Present restored the ground at Y '+c.drift.floor+'. Gallery midpoint heights were '+pose(r.plates.midpoints)+'.',
    'No radial field is inferred. A measured ballistic re-entry at every boundary is still open.','Partial');
  companion('world-mobile','plate-runtime@610-642 plate-occupants@5-22','furniture-movement.test.mjs@36',
    'Rider displacement and attachment to a moving support.',
    'Moving support carries its contents while the receiving point stays fixed.',
    'The transport case uses depth-axis steps to carry and unload the plate.',
    'The complete parked-body comparison remains a separate screen exercise.');
  companion('world-stack','workshop-geometry@103-122 workshop-contacts@52-81','editor-mesh.test.mjs@34',
    'Base geometry, detail vertices and stacked support.',
    'A budget warning must leave authored collision and paint aligned.',
    'The over-target object case preserves the placement across save.',
    'The chair silhouette remains a proposed allocation.');
  add('world-seam','plate-movement@645-699 tectonic-plates@153-162',
    'Compare adjoining gallery slabs across the six joins.',
    'Support must continue on rising and descending crossings.',
    'Each gallery join was traversed both ways and every deck was reached.',
    'The local path does not exercise a disputed witness or network schism.','Partial');
  companion('world-dev','digital-portals@1-26 spiral-portals@33-54','digital-portals.test.mjs@54',
    'Portal identity, owner, position and crossing direction.',
    'A Point trial tracks its location when the viewport changes.',
    'The gate layer case checks resize and ordering over the map.',
    'This is distinct from the cabinet interior. The entire owner and return-mouth route still needs live verification.');
  companion('world-furniture','furniture-movement@29-77','furniture-movement.test.mjs@36',
    'Carrier movement, support and unload axes.',
    'Only accepted physical travel advances the carried item.',
    'The carry/unload case also rejects unsupported and forged shortcuts in neighboring checks.',
    'No transaction or transfer of real ownership was requested.');
  add('world-bots','sandbox-population@84-116 /tutorial-panel@173-193',
    'Change instructor from B0002 to B0003.',
    'The guide changes while the lesson text and player position stay fixed.',
    'The built-in lesson retained its text after both instructor changes.',
    'The bot name is a teaching identity. It is not evidence of a separately connected network client.');
  add('world-svr','native-exact-replay@91-129 traversal-itinerary@24-41',
    'Compare a local input, an observed leg and an independent receipt.',
    'A replay can reproduce movement. A leg can retain a measured observation. Neither supplies another witness.',
    'The local history and the three-leg itinerary have distinct data. The latter retained zero alignment matches.',
    'There was no live independent witness.','Study');
  companion('net-arrival','world-online@460-509 world-session-panel@27-55','world-room-admission.test.mjs@146',
    'Local movement versus admission, then the current receipt.',
    'Local motion alone cannot prove that another player sees this session.',
    'The room case guards against stale Leave actions. Forward moved in an isolated local session.',
    'No host sign-in, live rejoin or second physical player was tested.');
  add('net-straw','strawman-prediction@96-115 strawman-prediction@121-156',
    'Two pose observations followed by a late correction on one axis.',
    'The corrected prediction changes only the affected axis.',
    'Tick 30 X/Z went from '+pose([r.peer.before.x,r.peer.before.z])+' to '+pose([r.peer.after.x,r.peer.after.z])+'. Reading an estimate added no observations.',
    'These are synthetic inputs to the native predictor. A live peer rendezvous remains unverified.','Component');
  add('net-packs','online-pack@1-33 online-pack@81-85','Published slot, velocity and expiry.',
    'Before expiry the predicted body advances. Expired movement stays capped.',
    'At ticks 0, 4, 12 and 28 the displayed proxy X values were '+pose(r.peer.poses)+' mm.',
    'The sample is one published proxy. It does not measure simultaneous live users.','Component');
  add('net-contact','pack-contact@1-10','Approach a remote body, hold overlap, separate, then change height.',
    'Closing inside the boundary can claim contact. Tangency, separation and vertical clearance do not.',
    'At 300 mm, 299 mm, stationary overlap, separation and 600 mm height difference the results were '+pose(r.peer.claims)+'.',
    'Local authority and browser exercises use one named client and a controlled peer. Independent remote computers and the cause of the original disconnect remain unverified.','Partial');
  add('net-rings','online-pack@1-13 strawman-prediction@96-115','Proxy age and expiry.',
    'A coarse estimate must stop extending travel once its motion expires.',
    'The final two X samples both read '+r.peer.poses[2]+' mm.',
    'The ring count, radio range and live handoff remain design parameters. No numerical radius was assigned.','Partial');
  companion('net-speech','world-play@281-305 wait-room-commands@54-81','wait-rooms.test.mjs@11',
    'Speaker position, room membership and recipient.',
    'Speech access follows the specific room and the co-located participants.',
    'The nested-room case covers speech eligibility.',
    'No audio, live message, or measured distance fade was sent or observed.');
  companion('net-wait','wait-rooms@61-111 wait-room-commands@23-54','wait-rooms.test.mjs@11',
    'Capacity, approval, parent and child location.',
    'Waiting in a child room must be distinguished from admission to its parent.',
    'The room case checks approval, conditional entry and an independent nested waitlist.',
    'A networked room with real people was not opened.');
  companion('net-replay','native-exact-replay@91-121 native-exact-replay@281-305 world-drive-history@15-87','native-exact-replay.test.mjs@331',
    'Recorded actor seed, basis, environment, contact and movement script.',
    'Only a supported environment with valid step evidence may replay as exact.',
    'The handoff retained all 180 #322 steps and added five current steps. A mismatched source remains ineligible.',
    'This is local replay evidence. Nothing was submitted for league credit.');
  add('net-tariff','network-tariff@1-27','In the local arithmetic example, use 7 request bytes, a fixed 2, and a rate of 1 per request byte.',
    'A missing measurement should prevent a total only when it carries a nonzero rate.',
    'Unknown energy at rate 1 returned no total. Explicit zero energy rate gave '+r.tariff.zero+' example subunits.',
    'The rates are test inputs with no currency or service transaction.','Component');
  companion('net-spectate','race-spectator-panel@21-60 race-spectator-panel@105-127','registered-race-spectator.test.mjs@33',
    'Published positions, active feed and signed landmarks.',
    'Keep registered landmarks at both empty and populated samples.',
    'The local race case checks zero and 100 published positions.',
    'A sample count does not certify concurrent users, authorization or an official broadcast.');
  add('field-traversal','plate-ui@4342-4358 plate-ui@4379-4385 plate-ui@4449-4476 traversal-commands@39-65 traversal-itinerary@24-126 phone-traversal-commands@197-213 traversal-scene@26-143',
    'Use your own two retained drives and one consented Android walk. The test uses only synthetic points.',
    'The itinerary must reopen with three ordered source references. A local ghost follows a saved walking segment, leaves gaps in unsupported intervals and never moves the real body.',
    'Reopened '+r.traversal.modes.map(([kind,i,clock])=>kind+' '+i+' ('+clock+')').join(' → ')+'. Alignment matches '+r.traversal.matches+'. Walking ghost X '+r.traversal.ghostX.join(' → ')+'. At the car interval the result was “'+r.traversal.gap+'”. Remove replay retained the source and parked actor. A second placement at the same anchor reproduced the first sample exactly.',
    'The anchor is local to the visit. The saved recording must be placed again. No invented bridge, continuous three-leg avatar, physical Android capture or remote witness is established.','Partial');
  add('play-teach','/tutorial-panel@173-215 sandbox-population@84-116',
    'Choose Write a teaching script, a title, two lines, one exercise and two different instructors.',
    'Saving changes the local script for the same room ID. Restoring the engine lesson keeps that ID.',
    'B0002 and B0003 presented the same local text. Teach engine lesson restored the built-in line.',
    'Guest browser storage was replaced by test memory. Read aloud, persistence across real profiles and the Studio subtask were not exercised.');
  add('play-input','/tutorial-catalog.js@124-141 /tutorial-panel.js@145-172',
    'Use the existing command board and its seven built-in lesson actions.',
    'Each action closes the modal, routes to the existing control and lets Use return to the correct line.',
    'The earlier mounted visit routed and reopened steps 01 through 07 without moving the avatar. Chromium showed the changed text on 01518d837c6c and reopened 083.03.',
    'The component check stops at pointer event dispatch. See 083.12 onward for browser observations. Device touch, gamepad and Windows WebView2 remain open.','Partial');
  companion('play-title','/cave-controls.js@16-30 /main.js@130-150 plate-ui@4273-4279 plate-ui@4512-4515 plate-ui@1541-1554 game-entry@16-41 game-entry@100-103 feature-keyboard@85-107 game-entry@42-99 plate-ui@1574-1586 /command-board@513-528 plate-touch@150-152 online-profile@10-30 plate-ui@4472 plate-ui@2237-2244 development-commands@182-198 max-studio-commands@140-158 max-studio@5-6 max-studio@30-62 /tests/tutorial-visit.mjs@473-492 /tests/game-entry.test.mjs@119-138','immersion-key.test.mjs@122-160',
    'Compare a new name and a saved name. At Player name, try Enter and Back on the same Nested QWERTY.',
    'When Free spawn is available, Initiate Immersion asks for a name first. Enter requests Free spawn. Back shows the registered choices. A missing destination leaves the existing picker or retry action available. A shared host must confirm the matching guest before control transfers.',
    'On 929e5a9f49e8 the mounted route entered the running World as Mira on the original board. The Gravy preset and pose (506, −318.970703125, −6531) were unchanged on admission. In local Chromium, Back showed Free spawn and Rat Race. JoY2 stayed editable. Enter accepted JoY. Reload prefilled JoY and the visible Enter key returned to local play. On the same build, Saved work → MAX Studio → Movement scripts → Validate compiled all four Reed Step instructions. Back returned through Studio to Saved work.',
    'The earlier artifact viewer has separate controls. The original first-person view through the Void Console, physical hardware and live shared admission remain open for this revision.');
  companion('play-cabinets','plate-ui@2788-2830 plate-ui@2983-2986 cabinet-exhibit@33-85 cabinet-exhibit@248-268','cabinet-crossing.test.mjs@12',
    'Load the upright subgame-2 cabinet. Keep the Atlas walk separate.',
    'Destination terrain should already exist beyond the approach when the entrant reaches the gate.',
    'The Rat Race exhibit case builds destination meshes and walks to the enter gate using player inputs.',
    'Exterior visibility, wrong-side Void recovery and intentional Jail are outside this evidence.');
  add('play-screens','plate-screen-feeds@35-51 plate-screen-feeds@90-129 plate-screen-feeds@155-169 /tests/tutorial-paths.mjs@199-238','Compare a shared route, a local override and game feed.',
    'Each display selects its own route and sampling resolution.',
    'Two cabinets inherited '+r.feeds.shared[0][1]+' lines. One received its own source and switched back to game. The other kept the original source at '+r.feeds.game[1][1]+' lines. Reset restored both routes. The shared source ended once.',
    'Only routing and resolution were checked with inert test tracks. No video, device input, pixels or OBS view was opened.','Component');
  add('play-rat','plate-ui@2875-2903 plate-ui@3581-3594 rat-course/cabinet@212-264 rat-course/atlas/session@21-45 rat-course/atlas/session@81-86 rat-course/atlas/session@103-154 /tests/rat-level-one.test.mjs@166 /tests/jungle-practice-cabinet.test.mjs@242-277 /tests/tutorial-paths.mjs@107-154',
    'Choose 87 in the cabinet, enter first person, move one body, then select 1.',
    'Reselecting a destination changes the route without teleporting or replacing the active body. End restores the outside pose.',
    'Cabinets → '+r.rat.entry+' → '+r.rat.label+' opened '+r.rat.layers.join(' → ')+'. The eye was '+r.rat.eye+' person. Body XYZ '+pose(r.rat.start)+' → '+pose(r.rat.moved)+' in native fixed-point units. Choosing '+r.rat.reselected+' kept the body on physical course '+r.rat.physical+' and the original walk at '+r.rat.level+'. End and Leave restored the original actor.',
    'The cabinet commands ran with the native player on a local session. The separate gate test rejects a finish without three earlier receipts. No live race or physical view was recorded.');
  return records;
}

function auditProof(r){
  const evidence=notes(r);
  const pending=[],totals={};
  for(const lesson of catalog){
    scriptLocation(lesson);
    const item=evidence.get(lesson.id);
    if(item)pins(item.paths);else pending.push(lesson.id);
    const name=item?.kind??'Deferred';
    totals[name]=(totals[name]??0)+1;
  }
  return {evidence,pending,totals};
}
export async function verifyLocations(){
  const {pending,totals}=auditProof(await runSequence());return {pending,totals};
}

const practicePins=[
  '/command-board@626-666 /command-board@1024-1035 /command-board.css@568-597',
  '/command-board@499-514 /command-board@682-726 plate-touch@137-207',
  '/qwerty-presentation@62-70 /command-board@458-481 /command-board@1056-1085',
  'desktop-bumper@87-99 desktop-bumper@280-325 /command-board@1037-1055',
  '/command-layout@165-269 /command-board@1281-1305',
  '/command-board@765-808 /command-board@829-858',
  'plate-pointer@129-166 plate-pointer@179-241'
];
const control={
  'move-properties':['leap'],
  'move-speed':['gear-1-limit','gear-2-limit','gear-3-limit'],
  'move-acceleration':['gear-1-add','gear-1-every','gear-2-add','gear-2-every','gear-3-add','gear-3-every'],
  'move-stride':['stride'],
  'move-coast':['gear-1-coast','gear-2-coast','gear-3-coast'],
  'move-brake':['gear-1-brake','gear-2-brake','gear-3-brake'],
  'move-gears':['gear-1-at','gear-2-at','gear-3-at'],
  'move-retention':['retain-ticks','retain-speed'],
  'move-turn':['turn'],'move-jump':['leap'],'move-gravity':['gravity'],'move-dash':['descent'],'move-teleport':['blink']
};
function stations(lesson,bench){
  if(!lesson.property)return [];
  const rows=control[lesson.id];assert(rows.includes(lesson.property));
  const lines=['','**Same input on three independent bodies**','','The marked control opens with this station. Each additional row is selected from that same property list. Each trial begins fresh. Times are simulation samples from zero. Grid positions below use world pixels. A frozen final pose is counted once.','',
    '| Step | Field and valid range | Shared input | Previous / Current / Proposed | First measured difference | After Apply |',
    '| --- | --- | --- | --- | --- | --- |'];
  for(const [i,key] of rows.entries()){
    const p=bench.find(f=>f.id===key);
    assert(p,key);
    const first=p.first?'t'+p.first.t+' · '+p.first.changes.map(([k,a,b])=>k+' '+a+' → '+b).join(', '):
      p.min===p.max?'Fixed. Apply unavailable.':'Identical path and gear across '+p.frames+' samples.';
    lines.push('| '+dot(lesson,20+i)+' | '+(key===lesson.property?'**'+p.label+'**':p.label)+' · '+p.min+'–'+p.max+' | '+
      p.action+' | '+[p.value,p.value,p.trial].join(' / ')+' | '+first+' | '+p.applied.join(' / ')+' |');
  }
  return lines;
}
// These are instructions for comparing conditions within existing lessons,
// never new controllers or evidence. Keep the catalog as the only room list.
const comparisons={
  'move-ticks':['Tap Forward and release before the first admitted blend.','Repeat with one blocked blend.','Clear inputs before admission and check for residual travel.'],
  'move-registers':['Start at the instructor arrival offset in 022.','Dash Right into the side wall.','Repeat along the center opening with identical timing.'],
  'move-layers':['Query the middle bench from above.','Repeat at the same X/Z on the main floor.','Query below both supports.'],
  'move-fluids':['Jump in the local courtyard gravity fluid.','Remove that fluid and repeat the jump.','Turn perpendicular to the drift before restoring the field.'],
  'move-timers':['Make contact in the 024 diagram.','Release while the timer has reserve.','Repeat and let the timer reach zero.'],
  'move-pressure':['Read the play clock before planning.','Submit one choice with the receipt pending.','Admit the receipt and count the ticks that advance.'],
  'move-limit-break':['Identify a participant in an ordered turn.','Submit that participant’s first decision.','Try a second submission before the first receipt.'],
  'move-input-window':['Tap Forward once.','Repeat three distinct presses.','Replace the burst with one uninterrupted hold.'],
  'move-strafe':['Record the initial heading in a clear area.','Move Forward on that heading.','Rotate the gameplay basis a quarter-turn and repeat.'],
  'move-lip':['Travel upward on a continuous ramp.','Cross the same join downhill.','Compare a detached uphill edge in the separate courtyard case.'],
  'move-tilt':['Keep the diagram body neutral.','Adjust Body tilt to −15°.','Restore neutral and compare the surface normal.'],
  'move-wall':['Make contact at the initial speed.','Choose Release jump before expiry.','Use Let timer expire on a fresh contact.'],
  'move-cast':['Read direct access without the earlier air jump.','Compare uncharged earned access.','Allow one successful air jump before landing and repeat the comparison.'],
  'move-macros':['Run the original timed practice tape.','Change the pause to 14 ticks.','Try a 361-tick pause and inspect Replay availability.'],
  'move-conditions':['Record the first falling tick.','Read the landing tick from the same recording.','Evaluate a stop-on-contact rule together with a landing reversal.'],
  'render-bands':['Inspect the closest complete capture.','Reduce sampling until the candidate band is insufficient.','Restore sufficient coverage and compare the accepted band.'],
  'render-minimap':['Place a directional pin.','Disable the pin and inspect its retained position.','Enable it and change to 360° view before deleting it.'],
  'render-pixels':['Record the unsnapped negative Z coordinate.','Read the pixel pose.','Add the camera residual and compare the original coordinate.'],
  'render-culling':['Inspect a point five metres ahead.','Keep its distance and place it behind the observer.','Reduce the limit to four metres and face it again.'],
  'render-view-sense':['Keep the rear target and the body stationary.','Test a directional observer.','Open the half angle to π and compare the result.'],
  'render-camera':['Choose a visible ground landmark.','Orbit vertically through the upper pole.','Continue through the other pole and compare the ground direction.'],
  'render-far':['Retain a completed far capture.','Offer a late partial replacement.','Compare a complete replacement at the same distance.'],
  'render-palette':['Read the cave swatch.','Read the neutral swatch at the same material stage.','Read the wire swatch before any face lighting.'],
  'render-light':['Identify the tutorial plate under the ray.','Read the sector identifier at contact.','Compare the sector after passing it through the lighting exchange.'],
  'render-screens':['Choose the Rat Race glass at normal detail.','Select the higher-resolution feed.','Check the other cabinet and its unchanged frame budget.'],
  'editor-footprint':['Probe the middle of a test face.','Move the probe into a clear corner of its bounds.','Sweep horizontally across the true edge.'],
  'editor-vertices':['Keep the last valid face on a disposable plate.','Leave one unfinished vertex value.','Switch local plates and reopen that value.'],
  'editor-ribbons':['Read the original strip winding.','Interrupt the strip before the next path.','Check the resumed strip for an unintended joining triangle.'],
  'editor-shapes':['Remember the source pivot.','Rotate the duplicate about that pivot.','Change the copy and compare the untouched source.'],
  'editor-history':['Read the current name of a disposable plate.','Rename it Practice plate.','Undo, redo and undo before reopening.'],
  'editor-streaming':['Find a signed slab in its first cell.','Look it up from a crossed cell.','Repeat at its closed edge and compare the owner.'],
  'world-plates':['Record the X/Z of the first middle bench.','Query its support from above.','Lower the same query through the bench to the deck.'],
  'world-gravity':['Record a grounded World pose.','Stop a local drift with Warp.','Restore the fluid and compare the grounded height.'],
  'world-mobile':['Read the carried object before travel.','Advance the carrier along the depth axis.','Unload at the receiver and compare both final positions.'],
  'world-stack':['Read the placed object’s current budget.','Inspect the over-target placement in the saved fixture.','Reopen it and compare paint with support.'],
  'world-seam':['Check support immediately before a gallery join.','Walk the grade toward the next deck.','Cross the same seam from the opposite side.'],
  'world-dev':['Find the Point marker before resize.','Resize the fixture without changing the target.','Compare the resized marker with the map layer.'],
  'world-furniture':['Read the load location before movement.','Accept one supported carrier step.','Repeat that sample and check that it cannot earn another step.'],
  'world-bots':['Read the built-in line.','Use instructor B0002.','Change to B0003 without changing the script.'],
  'world-svr':['Identify an input recording.','Locate an observed itinerary segment.','Check for an independent receipt before treating either as corroborated.'],
  'net-arrival':['Move a local actor.','Inspect the host admission state separately.','Compare a stale Leave action with the current seat in the local test.'],
  'net-straw':['Keep two observed poses.','Read the estimate at tick 30.','Correct one X observation and compare the unchanged Z estimate.'],
  'net-packs':['Read the newly published proxy.','Sample it again at tick 12.','Compare tick 28 against the motion limit.'],
  'net-contact':['Approach at 300 mm.','Reduce separation to 299 mm.','Repeat without closing velocity and inspect the claim.'],
  'net-rings':['Read a newly published pose.','Read the final permitted extrapolation.','Request a later estimate without adding observations.'],
  'net-speech':['Identify a speaker’s current room.','Compare eligibility for another member of that room.','Move the listener into a different nested room in the fixture.'],
  'net-wait':['Join the local child queue.','Read the parent approval state.','Compare the child position after conditional admission.'],
  'net-replay':['Read the original environment identity.','Replay the retained step evidence.','Check that an unmeasured revision cannot claim an exact match.'],
  'net-tariff':['Keep the request at seven bytes.','Quote with missing energy and a nonzero rate.','Keep the missing reading and explicitly set the energy rate to zero.'],
  'net-spectate':['Inspect the empty registered feed.','Supply 100 locally published positions.','Compare the retained course landmarks with the empty feed.'],
  'field-traversal':['Retain two drive segments and a walking recording.','Reopen the ordered three references.','Place the walking record again after removing the replay.'],
  'play-teach':['Read the built-in line.','Teach a two-line test script to two instructors.','Choose Teach engine lesson and compare the original text.'],
  'play-input':['Read the action and the current instructor step.','Try that action on the existing board.','Use the instructor again and compare the step number.'],
  'play-title':['In 019b7bde7bd5, pick Free spawn before typing a name.','Choose Initiate Immersion and enter a name. Use Back at the name field for other destinations, then Back again for the title.','On a fresh return, compare the saved name and the visible Enter key. Check Menu → Search → Saved work → MAX Studio without editing the World.'],
  'play-cabinets':['Look through the upright glass before loading.','Check destination terrain at the green gate.','Compare the first view beyond the entry.'],
  'play-screens':['Route both displays to the shared source.','Assign an override to one and lower resolution on the other.','Return the first to game and check the other source.'],
  'play-rat':['Choose 87 and enter the first-person walk.','Move and note the first route target.','Choose 1 and compare the end target without moving the body.']
};
function comparisonSteps(l){
  if(l.property)return [];
  const trio=comparisons[l.id];assert.equal(trio?.length,3,l.id);
  return ['','| Step | Comparison | Instruction |','| --- | --- | --- |',
    ...trio.map((action,index)=>'| '+dot(l,30+index)+' | '+['Previous','Current','Proposed'][index]+' | '+action+' |')];
}

function piece(r,l){
  const k=r.visit.keyboard;
  if(l.id==='move-properties')return ['','**001.21 · Compare a practice body and the World rider**','',
    'In a local World choose Cabinets → Rat Race, use the cabinet and walk inside. Cancel with Return to cabinet. Enter again, continue to the far gate and jump at the registered start. The lesson lanes above are temporary bodies. The player should keep the same body on this trip.','',
    '| Step | Check | Observed |','| --- | --- | --- |',
    '| 001.22 | Record the actual rider and the approach before Use. Take 12 Backward steps from the default view. | World (−736, 430, −2402). In the earlier build the live Z reached −2401.39599609375 and the original body stayed at −2402. The repaired body reached the live pose with Z velocity 0.083251953125. |',
    '| 001.23 | Cancel. Compare the point and actual object after one World step. | Both matched the start. A different destination using the same device did not borrow this body. |',
    '| 001.24 | Enter again. Walk to the gate, cross and jump. | The gate was reached after 629 held steps. The start was (506, −318.970703125, −6531) with zero drift. The first jump reached Y −325.533203125 with vertical velocity −6.5625. Leaving the race phase in midair kept the same velocity. |','',
    'Compare 781 observations of the same input in three revisions. Camera-facing direction, position, velocity, support and game phase were identical. In the two preceding revisions the original reference matched the displayed position and velocity at only eight observations. Here it matched at all 781. On World steps the harness also compared the reference itself. A separate campaign has its own test in [041](#room-041). This does not test reverse transit, the Void or a multiplayer lease.','',
    '**Inspect**  '+pins('plate-ui@2796-2830 cabinet-exhibit@33-61 plate-runtime@851-875 plate-runtime@899-928 plate-runtime@975-983 plate-movement@615-633 /tests/tutorial-01-race-body.test.mjs@9-89')+'.'];
  if(l.id==='move-retention')return ['',
    '**008.22 · Check the second stride before testing release.** Enter Room 008 from All lesson rooms and read 008.01. The three-gear lab above measures a reserve. For the separate shared free-roam audit, run '+code('node --test tests/tutorial-008-motion.test.mjs')+'. The source exercise equips the existing two-row script at its explicit base 42. Hold +X from tick 0. Retry the same sequence. No release has occurred.','',
    '| World tick | Admitted stride | Owner X | Earlier audit X · 4e5898dd1775 | Current audit |',
    '| --- | --- | --- | --- | --- |',
    '| 4 | 42 | 42 | 42 | Matched |',
    '| 8 | 42 + 2 = 44 | 86 | 84 | Matched |',
    '| 12 | 44 + 2 = 46 | 132 | 126 | Matched |','',
    '**008.23 · Compare the drive as well as the position.** Change only the comparison X at tick 8 to 84. The old audit accepted it. The current audit reports a mismatch at 8. Keep X correct and lower only the reported drive speed at 4. The current audit reports a mismatch at 4. With no checkpoint until 12, the old audit reported 12 even though its first wrong stride occurred at 8.','',
    '**008.24 · Start between slots.** Begin at 9 with drive saved at 8. A release and renewed +X accepted at 11 take effect once at 12. X goes from 86 to 130, then 176 at 16. A retry keeps the original deadline. A missing accepted profile or incomplete stored drive clears this audit. It needs another comparable sample before reporting a match. Ordinary controls without an equipped gear table keep their earlier replay.','',
    '**Keep the clocks separate.** The input hold lasts 42 World ticks. It is independent of the 24-tick reserve in this example. The portable lab expires at equality and the shared gear interpreter retains at equality. Which rule should apply across both remains open. This check reuses the existing shared interpreter and changes neither movement law. The courtyard reports positions and a shared plate reports inputs separately.','',
    '**Inspect**  '+pins('/tutorial-lessons-systems@42-44 session-motion-replay@22-35 session-motion-replay@48-70 session-motion-replay@74-127 gear-program.mjs@7-14 gear-program.mjs@79-122 world-movement.mjs@39-75 /spacetimedb/src/world/authority.mjs@301-320 /spacetimedb/src/world/authority.mjs@496-505 /spacetimedb/src/world/authority.mjs@526-532 /spacetimedb/src/world/authority.mjs@547-565 world-online@189-207 world-online@605-609 world-session-panel@18-24 world-session-panel@86-89 /tests/tutorial-008-motion.test.mjs@9-48 /tests/tutorial-008-motion.test.mjs@50-86')+'.'];
  if(l.id==='move-cast')return ['','**Exercise 25.1 · One earned air dash**','',
    '**025.10**  In 025, read through the last line. The Try text now includes the measured displacement and remaining ticks from four native bodies at the same station. Previous line hides the result. Next line returns to it. The player stays put.','',
    '| Step | Change one condition | Expected and observed X travel / remaining ticks |','| --- | --- | --- |',
    '| 025.11 | Earned access, no earlier air jump | 0 / 0 |',
    '| 025.12 | Successful air jump, land, jump again and direct the dash | 8 / 11 |',
    '| 025.13 | Direct grant, no earlier air jump | 8 / 11 |',
    '| 025.14 | Direct grant after a prior air jump | 8 / 11 |','',
    '**025.15**  In the script keep '+code('airDash:true')+' and turn on '+code('earnedAirDash:true')+' only for the earned trial. Repeat a charge, try a neutral press and temporarily disable the ability. None consumed or stacked the single charge. A directed dash spent it once. A fresh flight gave no free second use. Without a successful air jump the earned trial stayed uncharged. Archived World revision 14 and the direct grant retained their ordinary behavior. The readout measures a charge and movement. No new player binding or visual puff is asserted.','',
    '**025.16**  In the focused visit, the last line reported 0 / 0, 8 / 11, 8 / 11 and 8 / 11 in that order. These are measured results from the four classroom bodies. The general room walkthrough reads the five lines and follows four links without running the four-body comparison.','',
    '**Run**  '+code('node --test tests/move-cast-earned.test.mjs')+' · '+pins('plate-movement@943-948 plate-movement@1077-1095 plate-movement@1280-1298 tutorial-movement-model@226-256 /tutorial-panel@125-149 /tests/move-cast-earned.test.mjs@12-80 /tests/tutorial-visit.mjs@566-578')+'.'];
  if(l.id==='render-screens')return ['','**041.10 · Return from Subgame Zero**  Use a fresh local practice profile. Choose Cabinets → Space Mystery Dungeon Spectacular, Use, Press Jump to Begin and Play selected file. Back away from the screen. Choose Return to cabinet and compare the approach.','',
    '**041.11**  Enter again. From the default view, take the clear route to the right of the raised shelf, continue backward and then left into the green gate. Choose Return to plate at Safeside Jungle. Repeat once. The native run kept the original rider through cancellation and both arrivals, including seven steps in the destination. Its return point was (−2516, 430, −2847). The parked copy cleared after each return.','',
    '**041.12**  Before the correction, the original Z stayed at −2847 when the rider had already reached −2846.39599609375. Compare references as well as position. The Subgame Zero device and campaign must match. The World launch in [001](#room-001) uses a separate check. Other cabinets keep their earlier rules.','',
    '**Inspect**  '+pins('plate-runtime@867-874 plate-runtime@910-928 plate-ui@2973-2986 cabinet-exhibit@264-271 /tests/zero-cabinet-body.test.mjs@9-68')+'.'];
  if(l.id==='world-furniture')return ['','**055.10 · Delivery boundary**  The separate owner trace reported B0001 carrying a chair toward B0002. After 1194 moves the carrier stopped on '+code('s9-coils-05-214')+' at X −10714, 795 pixels short of the dock. No delivery was credited by tick 8940. That is a failed delivery, separate from the supported carrier step above. The housing route is deferred. No terrain or collision rule was changed for this trace.','',
    '**Inspect**  '+pins('housing-demo@187-206 housing-demo@292-305 plate-movement@1017-1033')+'.'];
  if(l.id==='move-brake')return ['', '**Exercise 21.1 · Turn without speeding up**','',
    '**006.23**  Keep the stock component. Hold Clutch on level ground at X speed 4096. Predict four Forward ticks. Previous is the straight carry on ticks one to three. At tick four, mode 1 turns and adds speed. Mode 2 turns at the same integer speed. Mode 3 carries straight. All three matched. Change the mode in the test script only. The normal Clutch inputs stay the same.','',
    '**006.24**  Reverse the input while rolling. The per-tick speed stayed at or above 4096 for four ticks in all modes. Now start from rest in mode 2 or 3 and release. The next five neutral ticks remained still. Compare this with the ordinary powered brake trials above. Follow the [021 link](#room-021) to vary the supporting face.','',
    '**Run and inspect**  '+pins('plate-runtime@62-68 plate-runtime@916-929 plate-movement@164-189 plate-movement@604-633 plate-movement@942-959 plate-movement@1021-1054 /tests/survey-slope-response.test.mjs@195-229')+'.'];
  if(l.id==='move-lip')return ['', '**Exercise 21.1 · One signed step on support**','',
    '**021.10**  The signed response is preserved for this exercise and its original recordings. Ordinary registered routes use the v14 handling. Start in [006](#room-006) and choose the connected room 021. Read 021.03–05 before running the probe. These two coordinates belong to the original surveyed caps. The tutorial ramps still connect the decks. The native companion test starts each measurement on its own specified support.','',
    '**021.11**  Choose '+code('MODE')+' 1, 2 or 3. Choose '+code('BOARD')+' 003 at X 166, Z −4544 or 002 at X 121, Z −4040. Use '+code('VZ')+' 4096 for uphill, −4096 for downhill or 0 for rest. Predict the next signed Z velocity. The default is 2, 003, 4096. Only the script copies the existing plan to set a mode. There is no new in-game selector.','',
    'From the patched source root, use a temporary shell. On macOS or Linux run','',
    '~~~sh','MODE=2 BOARD=003 VZ=4096 node --test --test-name-pattern="adjust MODE" tests/survey-slope-response.test.mjs','~~~','',
    'In Windows Command Prompt run','',
    '~~~bat','set "MODE=2"','set "BOARD=003"','set "VZ=4096"','node --test --test-name-pattern="adjust MODE" tests/survey-slope-response.test.mjs','~~~','',
    '**021.12**  Compare the previous 4096-unit carry with the current supported step. Then change one parameter and predict the proposed result. Y grows down. Round '+code('(dx × gradeX + dz × gradeZ) / 4096')+' on the actual face. Apply it once to speed after supported travel with a floor of zero. Uphill subtracts 588 or 877. Downhill adds that amount to speed while travel stays negative Z. The uphill launch uses the same negative vertical term. A stationary roll begins with the existing gravity term alone.','',
    '| Board | Uphill signed Z, predicted / observed | Downhill signed Z, predicted / observed | From rest X and Z, predicted / observed |',
    '| --- | --- | --- | --- |',
    '| 003 | 3508 / 3508 | −4684 / −4684 | (12, −77) / (12, −77) |',
    '| 002 | 3219 / 3219 | −4973 / −4973 | (67, −110) / (67, −110) |','',
    'All 18 signed Z cases matched. The three mode tests also check neutral X, contact and second tick. The one-tick command prints signed Z only.','',
    '**021.13**  Run '+code('node --test tests/survey-slope-response.test.mjs')+' from a fresh shell. The open uphill rim granted one renewed jump. Reversal and a jump two ticks early earned none. At the shared triangle diagonal speed dropped from 8192 to 6144 with support intact and no renewed jump. At a wall, X remained 40 and X speed became zero. In the air Z remained −4096. All matched.','',
    '**021.14**  Compare an input held on a grade with release. A powered blend must retain its commanded gear target. Repeatedly subtracting the prior grade from that request delayed all four World door approaches beyond 180 ticks. Separating the command from measured speed restored the approaches in 113, 93, 89 and 105 ticks for atlas, hall, park and main. Coasting still uses actual speed. A saved pending lip must match the existing face before it can resume.','',
    '**Implementation**  '+pins('plate-movement@413-429 plate-movement@576-616 plate-movement@749-808 plate-movement@1214-1234 plate-movement@1264-1288 plate-movement@1390-1406 /tests/game-entry.test.mjs@413-449 attract-bot-state@41-83 attract-bot-state@102-114')+'.','',
    '**Reproduce**  '+pins('/tests/survey-slope-response.test.mjs@9-32 /tests/survey-slope-response.test.mjs@35-88 /tests/survey-slope-response.test.mjs@109-185 /tests/survey-slope-response.test.mjs@195-249 /tests/survey-slope-response.test.mjs@276-285 /tests/native-exact-replay.test.mjs@398-456 /tests/tutorial-visit.mjs@522-643')+'. The older test helper at '+pins('/tests/survey-slope-response.test.mjs@251-274')+' positions actors directly. The normal entry check and browser walk use the existing room controls and actor.'];
  if(l.id==='play-input')return ['','**Seven practice actions on the existing board**','',
    '| Step | Button | Reached | Instructor resumed | Candidate implementation |',
    '| --- | --- | --- | --- | --- |',...k.map((row,i)=>
      '| [↳ '+dot(l,i+1)+'](#room-'+l.number+') | '+row.caption+' | '+row.view+' | '+dot(l,row.returned)+' | '+pins(practicePins[i])+' |'),
    '', '**083.11 · Focus check from the original exercise.** In the teaching text field, type a movement key. Close the field, return to the room and press that key again. Check for text first and motion only after focus returns. The shared grid fixture typed a single “a”, then issued Left only after restoring game focus. See '+pins('/tests/command-board-movement.test.mjs@1473-1492')+'. Repeating it in a physical teaching field remains open.', '',
    '**083.12 · Back and Backspace.** Open Menu and press S. With System visible press physical Backspace. The 17 actions and current page were unchanged. Starting at scene focus in this run, Shift+Tab reached the Back shortcut in four steps. Check which button has focus, then press Enter. Menu returned with 26 actions. The touch bumper did the same. In Search only, Backspace changed “rix” to “ri” and left the field open. This is the expected RR-05 behavior. See '+pins('/command-board@561-588 /command-board@859-888 /command-board@1516-1534 /command-board@1614-1643 desktop-bumper@128-199 /tests/command-board-movement.test.mjs@312-347')+'.','',
    '**083.13 · Read the same label.** Compare the Menu action on Full, Menu and System. In a fixed five-row Full layout, the visible label grew as the next layouts used fewer keys. At 800 × 600, use Open Full in 083.03 to begin. The cropped Play layout we saw after rotating the viewport already used three rows and a 21.2592 px label. It is a different starting point. The small letter hint stayed within 7–9 CSS pixels. The accessibility history was clipped to 1 × 1. The document kept the same title and path. There was no second visible breadcrumb or prompt. See '+pins('/command-board@1023-1035 /command-board.css@516-531 /command-board.css@568-607')+'.','',
    '| Chromium viewport | Frame | Menu label on Full → Menu → System, CSS px | Rows on Full → Menu → System | Menu key width on Full → Menu → System, CSS px |',
    '| --- | --- | --- | --- | --- |',
    '| 390 × 844 | 351 × 250 | 8 → 11.2181 → 15.035 | 5 → 5 → 4 | 22.391 → 53.828 → 65.391 |',
    '| 800 × 600 | 720 × 250 | 11.0029 → 14.9091 → 21.2592 | 5 → 4 → 3 | 44.984 → 97.922 → 114.969 |','',
    '**083.14 · Zoom in Grid.** From System open Grid. At 800 × 600 drag the lower corner from (704, 451) to (672, 427), then (656, 415). The live readout changed from 720 × 250 to 688 × 228 to 672 × 216. The last step is 16 × 12 or 2% of each axis. Cancel restored 720 × 250. Resize again and choose Done. Reopening Grid still showed 672 × 216. Reset and Done restored 720 × 250. Only during placement did the existing Reset, Cancel and Done tool strip appear. See '+pins('/command-layout@165-269 /command-board@1281-1305')+'.','',
    '**083.15 · Bumper and trackpad.** Drag the unlocked middle handle from (105, 489) to (263, 320) and back. It returned to the original anchor. With the trackpad, slide to the keyboard symbol and tap. The drag moved the pointer. The tap opened Full. The corner arrow moved the top of Full from Y 217 to Y 511 and back. Below this low anchor the keyboard continued past the bottom edge. A trackpad tap on bumper Back closed Full. Hide closed the pad and Use brought back 083.07. Remap was opened without saving assignments. See '+pins('plate-pointer@108-166 plate-pointer@168-241 desktop-bumper@136-155 desktop-bumper@278-325')+'.','',
    '**083.16 · Search for two words.** In Search, type “engine”. Choose the center of Space once. Enter “tutorial” and select Enter. The result is Engine tutorial on Q. Repeat with Try Search at 083.02. The earlier compact field covered most of Space. It accepted 14 of 175 integer midline pixels on touch and 28 of 358 on desktop. With the field and Space in separate parts of the same row, the touch test accepted all 103 sampled pixels. The desktop test accepted all 210. Both center actions inserted exactly one space. This measures the letters view before Results replaces that row.','',
    '**Inspect**  '+pins('/command-board.css@544-567 /command-board@667-726 /command-board@1453-1479 /command-board@1514-1541')+'.','',
    '**083.17 · Keep the selection when switching layouts.** At Player name, save Marin with Enter. Open MAX again. In the prefilled name, select “ari” from right to left. Tap Keyboard twice on the bumper. Type “i” and press Enter. Reopen, select the “i” in Min from left to right, switch once, type “a” and use the visible Enter. Expect Min, then Man. Use a practice profile to keep your own name.','',
    '| Check | Previous · 929e5a9f49e8 | Observed · 01518d837c6c |',
    '| --- | --- | --- |',
    '| Same field through 29 → 55 → 29 typing keys | The bumper held focus. The field retained the range, but typing had no effect. | The original field kept focus, “ari” stayed selected and “i” replaced it. |',
    '| Physical Enter | Showed 55 keys again. The visible Enter then admitted Marin. | Entered Free spawn as Min. |',
    '| Visible Enter | Its original key already submitted the name. | After one switch, it submitted Man. |','',
    '**Search on the same board**  In Menu → Search type “engixe”. Select “x”, tap Keyboard, type “n” and press Enter. The first change (3233ed67f029) kept the name editable but left Search on the bumper. The text stayed “engixe” and Enter switched layouts. With one switch for both fields (01518d837c6c), the query became “engine” and Enter showed Engine tutorial. Choose the result to open it.','',
    'The Chromium checks used 800 × 600 and touch emulation at 390 × 844. Each showed one board. On desktop, choose Engine tutorial → Use → All lesson rooms → 083 → line 3. Open Full, tap Keyboard, then Use. The same line reopened.','',
    '**Edge case**  A layout switch may close the editor or change its field during repaint. Restore focus only if the original input is still connected and is still the editor target. The mounted checks covered both the bumper and the inline fallback. The normal root exposed only the bumper.','',
    '**Inspect**  '+pins('/tutorial-catalog@130-131 desktop-bumper@113-127 desktop-bumper@205-211 /command-board@77-80 /command-board@464-481 /command-board@888-897 /command-board@957 /command-board@1662-1667 /command-board@1688-1690 /qwerty-presentation@145-171 plate-touch@271-285 feature-keyboard@85-107 plate-touch@149-153 /tutorial-panel@145-172')+'.'];
  if(l.id==='render-bands')return ['','**One resident across the bands**','',
    '**032.10**  In local World, hold the observer still and follow one resident. For a reproducible comparison use '+code('node --test tests/tutorial-32-38-resident.test.mjs')+'. The witness uses seed 318 and B0912. The level part of the route starts at (32593, 234, 2177). Check the scheduled position independently of any screen dot.','',
    '**032.11**  Read the rows top to bottom. The expected count is one per sample, in both the selected roster and the presented pose. The older counts come from the renderer owner. The preserved checkpoint also failed locally at tick 87529. The integrated source test measured the revised rows here.','',
    '| Tick | X, Y, Z | Range and band | Previous → current count | Projected width |',
    '| --- | --- | --- | --- | --- |',
    '| 64712 | 24360, 234, 1888 | 8.409 m close | 1 → 1 | 88.259 px |',
    '| 65076 | 23995, 234, 1876 | 18.849 m donut | 1 → 1 | 34.366 px |',
    '| 87529 | 1500, 234, 1086 | 793.793 m outer | 0 → 1 | 0.889 px, assigned 2 px |',
    '| 111599 | 23995, 234, 1876 | 18.849 m donut | 0 → 1 | 34.366 px |',
    '| 111963 | 24360, 234, 1888 | 8.409 m close | 0 → 1 | 88.259 px |','',
    '**032.12**  Compare the outbound and return coordinates. The actor and cockpit stayed fixed. The same identifier stayed in the selected poses. A reserved direction helps the returning resident get the next free local place. For the full-roster limit see [056](#room-056). For display limits see [038](#room-038).','',
    '**032.13 · Straight edges in Follow**  Enter a fresh local World through Free spawn. Leave the camera in its ordinary third-person position at 100%. Stand at (506, −318.970703125, −6531). Look for the green edge over the cabinets. Under Holographic view → View, choose Minimap dock and then World only. Watch the same edge without steering, zooming or moving the actor.','',
    '**032.14**  In the source test, use the existing vertices 277 and 278 of the Super S9 tee. At 945 × 1864 the WebGL camera stayed at 58°. Before correction the outer shell replaced the tee. Six cube submissions produced a 12.664 px bend. Ordinary Follow now selects the original tee with zero cube submissions and less than 0.00000001 px deviation before GPU submission. Both camera matrices matched exactly. The separate native Canvas check at 52° gave a 6.5 px midpoint error before and zero after.','',
    '**032.15**  Select the dock. The native pin check still painted 140 items on 78 × 39 pixels and the RGBA digest was identical. In touch-emulated Chromium the actual pane was 95 × 186. The entire dock screenshot on '+code('813d72888466')+' and '+code('ba2fde74a368')+' matched byte for byte. Return to World only. The player stayed on the same point.','',
    '**032.16 · Browser limit**  At X 300, 386, 472, 558 and 644 the ordinary browser view changed from green rows 678, 688, 697, 708, 719 to 684, 693, 702, 711, 720. The midpoint moved from 1.5 px above the straight line to that line. At four outer comparison columns (50, 261, 683 and 894) the expected edge was obscured by dark blue in the revised browser view. The wider source result does not establish full browser visibility. Inspect the actual before and after images in the handoff. The reported phone pose, physical screen and GPU remain unverified.','',
    '**032.17**  Repeat the ordinary Follow check with an attached eye, first person, a scope, comparison or a selected map. These retain the previous selection. Pullback below 100% keeps its earlier Follow, Wide and Close rule. Vehicle lenses have one exception in 032.18. The earlier eleven checks covered ordinary Follow. Original geometry can increase drawing work. No frame-rate claim follows.','',
    '**032.18 · Before choosing View Car**  With a fresh stationary car input in World, leave the shortcut visible. Check that the display still reads '+code('backup-strats')+' and the driving camera is unset. Choose View Car · LA VT once. Stay on foot in upper Follow. The display should now read '+code('la-cabinet')+' over the same World. The resident is at (260, 430, −60), the car at (308, 430, −60). Both builds made this one transition. A phone image with the shortcut still showing cannot establish the later view.','',
    '**032.19 · Check the shelf beside the cabinet**  Keep the lens fixed. The cache looks from the resident while the camera follows the car. A clipped face can put the shelf edge in front of the cabinet. Keep shelf face 2 and basin face 1 on their surveyed planes. In stationary Canvas at 52°, the old tan-to-green edge appeared at five columns (261, 277, 301, 328, 373) on '+code('01518d837c6c')+'. All five pairs disappeared on '+code('4e5898dd1775')+'. The cache remained active with 29,843 far triangles, down from 29,907. Both matrices and all 9,200 sampled car-color pixels matched. The private offline exercise paced browser frames. Both captures showed movement paused under rendering pressure. Physical phone behavior and motion remain open.','',
    '**032.20 · Restore the upper view**  Run '+code('node --test --test-name-pattern="032 · View Car" tests/tutorial-032-donut-follow.mjs')+'. In the 58° check before GPU submission, inspect the two original triangles in upper Follow, with the dock selected, then back in upper Follow. Expect both → neither → both in the local stone batches. Observed 34,868 → 34,932 → 34,868 far triangles and three cache generations with the same camera matrices. Clearing the driving camera restored the World display. This checks selection and return. Dock pixels and device GPU output need separate observation.','',
    '**Follow references**  '+pins('sky-tiles@350-364 sky-tiles@380-387 sky-tiles@463-474 sky-tiles@497-504 sky-tiles@511-534 sky-tiles@599-604 plate-render@1717-1721 render-fallback@1426-1430 recovered-terrain@65-94 plate-ui@4846-4853 plate-ui@5023-5027 /tests/tutorial-032-donut-follow.mjs@45-101 /tests/tutorial-032-donut-follow.mjs@103-112')+'.','',
    '**View Car references**  '+pins('live-car@236-272 plate-ui@5159-5162 plate-ui@994-998 plate-ui@928-955 la-cabinet@11-53 /tests/tutorial-032-donut-follow.mjs@114-137 /tests/tutorial-032-donut-follow.mjs@138-169 /tests/tutorial-032-donut-follow.mjs@170-183')+'.','',
    '**Inspect**  '+pins('bot-dining@123-252 sandbox-population@14-18 sandbox-population@441-517 sandbox-population@518-557 world-play@1481-1491 /tests/tutorial-32-38-resident.test.mjs@21-33 /tests/tutorial-32-38-resident.test.mjs@91-168')+'.'];
  if(l.id==='render-minimap')return ['','**Size and projection**','',
    '**033.10**  Start with one pane in Holographic view → Minimap dock. Remember Hologram size. Change it once and restore it through the same menu. At 800 × 600, Small → Medium → Small gave 80 × 60, 120 × 90 and 80 × 60 on screen. All 4,800 restored pixels matched the first pane. The character stayed at (506, −318.970703125, −6531). Keep V for cycling views and leave world zoom alone.','',
    '**033.11**  The compact-view test held the lens, sphere and local triangle fixed while supplying legacy scales 1, 0.55 and 1.75. All three had the same center, radius and normalized terrain edge. The recovered [single survey control](https://github.com/phairo-enterprises/bus/blob/f65889665ddbfe71a728bb617144e735c9ec445e/plate/map-zoom-controls.js#L54-L158) had a separate lock, magnifier and pan rail. Here slot 0 owns the original canvas. Its perspective dock has no equivalent to the [projected physical socket](https://github.com/phairo-enterprises/bus/blob/f65889665ddbfe71a728bb617144e735c9ec445e/plate/blind-spot-projector.js#L16-L39). The [old surface](https://github.com/phairo-enterprises/bus/blob/f65889665ddbfe71a728bb617144e735c9ec445e/plate/observation-map.js#L195-L196) would hide. The remaining decision is where the unlock spot and portrait rail attach to today’s single primary pane. No control was invented. Independent 1× → 2× → 1× remains open.','',
    '**033.12**  Hold the World lens and V binding fixed. Check the first pane in both display paths at '+pins('observation-map@44-56 observation-map@68-89 plate-ui@3151-3172 plate-ui@4918-4954 plate-fields@320-325 render-fallback@1945-1949 /tests/holographic-view.test.mjs@443-472')+'.','',
    '**Practice pin**  In an isolated profile, choose Holographic view → Minimap pins → Place directional pin. Disable, enable and choose Use 360° view. In Chromium the action changed to Use directional view. Delete only the pin you created. After deletion the 80 × 60 pane again matched its original image. View → World only hid the pane.','',
    '**Inspect**  '+pins('minimap-pin-controls@104-158 plate-ui@3151-3172 plate-ui@4135-4138 plate-ui@4530-4571 plate-ui@4939-4958 observation-map@68-85 pin-map-frame@37-60 pin-map-frame@134-144 /tests/holographic-view.test.mjs@443-472')+'.'];
  if(l.id==='render-camera')return ['','**Jump or move the eye**','',
    '**037.10**  In [019](#room-019) leave jump power at stock. In this room use Third person, 100%, Elevated follow, Standard height and whole pixels. Close the lesson and tap Space once. The expected downward-positive feet coordinate at tick n is '+code('430 + 3n(n − 71) / 32')+' until landing. The two native camera paths matched the prediction.','',
    '| Tick | Feet Y, expected and observed | Whole-pixel WebGL lens Y | Whole-pixel Canvas lens Y |',
    '| --- | --- | --- | --- |',
    '| 0 | 430 | −355.728097 | −344.254240 |',
    '| 18 | 340.5625 | −265.728097 | −254.254240 |',
    '| 36 | 311.875 | −236.728097 | −225.254240 |',
    '| 54 | 343.9375 | −268.728097 | −257.254240 |',
    '| 71 | 430 | −355.728097 | −344.254240 |','',
    '**037.11**  Change only smoothing. At 1280 × 720 the whole-pixel target stayed at (640, 518.4). A lens using exact feet Y while the body uses floor Y separates their projections by up to 2.55 WebGL or 2.13 Canvas pixels at tick 54. Both used the same tick. This measurement cannot diagnose timing in another wrapper.','',
    '**037.12**  After landing switch to Free camera at 200%. Orbit and rise for 100 ms. Return to Third person. The test recorded no actor turns and the original view and projection matrices returned exactly. It used the project math with display stand-ins. Actual jump pixels and physical wrapper timing remain open.','',
    '**037.13**  Separate WF-12 owner report only. A 60 px Shift-drag in Chromium moved a projection X from 480 to 539.841 and back to 480, with the same actor and a matching restored minimap. WebGL confirmation is open.','',
    '**Inspect**  '+pins('plate-runtime@1268-1274 plate-movement@102-108 plate-movement@1146-1170 plate-movement@1260-1273 plate-camera@4-37 plate-render@1520-1593 render-fallback@1141-1218 /tests/tutorial-37-jump-camera.test.mjs@42-133 /tests/tutorial-37-jump-camera.test.mjs@135-189')+'.'];
  if(l.id==='render-far')return ['','**Roster, projected body and panorama**','',
    '**038.10**  At tick 87529 in [032](#room-032), the distant actor passed the frustum and vision-volume tests. The batch held one depth-tested point at the scheduled position with diameter 2 px. Near and donut poses had a portrait. The opaque hull and transparent glass kept their material settings. Final visibility through occlusion still requires real pixels.','',
    '**038.11**  Separate WF-13 owner report only. A fixed camera and actor with 179 far items saw a 1024 → 2048 → 1024 cap change and zero panorama swaps in 167 frames. There is no refresh or sharpness measurement in that result. In a future check compare one moving subject against a still silhouette and time the actual replacements.','',
    '**Inspect**  '+pins('plate-occupants@68-111 plate-fields@201-248 plate-render@844-878 /tests/tutorial-32-38-resident.test.mjs@110-168')+'.'];
  if(l.id==='render-palette')return ['','**039.10**  In the separate WF-14 owner report, the existing orange cabinet changed from 1362 to 114 and back to 1362 mesh indices. Its width went 68 → 56 → 68 px. The bevel, enamel and seven-lamp detail returned with the original minimap. Individual lamps could not be distinguished at 96 × 60. This is a prior mesh observation only. The current check opens the lesson.','',
    '**Inspect**  '+pins('cabinet-shell@129-172 cabinet-shell@206-235 render-fallback@1411-1419')+'.'];
  if(l.id==='world-bots')return ['','**Protect the occupied places**','',
    '**056.10**  Change the instructor from B0002 to B0003. Both taught the same first line. The instructor exercise tests a script. The next checks use simulated seat records and native population selection. Run '+code('node --test tests/tutorial-56-resident-selection.test.mjs')+'.','',
    '**056.11**  Keep one player and three locals. At 239 ticks nobody replaced them. B0005 entered at 240. With no free place, B0912 was distant at 464 units and absent at 463. After a vacancy the same B0912 returned at tick 481.','',
    '**056.12**  Occupy four places with player records. None was displaced. When one left, B0912 joined the remaining three at tick 241. Keep four direction reservations and try a fifth. B0005 won the unreserved cell. A freed direction became reusable.','',
    '**056.13**  Move two residents into the same cell between 120-tick samples. B0912 and B0002 shared cell 14 at tick 300. The next sample selected B0912 alone at 360. Their IDs were distinct. Removing a resident or relocating the observer cleared the old preference. No live multi-seat session was used.','',
    '**056.14**  A separate instructor-label check by the source owner reported B0001 → B0002, B0002 after reopening in the same session, then B0001 after restoration. This checks teaching text and selection. It adds no resident slot.','',
    '**Inspect**  '+pins('sandbox-population@14-18 sandbox-population@98-107 sandbox-population@442-551 world-play@1481-1491 /tests/tutorial-56-resident-selection.test.mjs@86-138 /tests/tutorial-56-resident-selection.test.mjs@140-183')+'.'];
  if(l.id==='field-traversal')return ['','**Ordered replay exercise**','',
    '| Step | One operation | Expected and observed |',
    '| --- | --- | --- |',
    '| 074.10 | Open Vector Traversal from Apps. | The registered record app opened. |',
    '| 074.11 | Import Android walk/run. | The phone record retained all three synthetic samples. |',
    '| 074.12 | Choose Drive and walk itineraries → New itinerary. | A local empty itinerary opened. |',
    '| 074.13 | Append drive. | Drive segment 1 was first. |',
    '| 074.14 | Append phone segment. | Phone segment 0 was second. |',
    '| 074.15 | Append drive. | Drive segment 2 was third. |',
    '| 074.16 | Reopen from a fresh visit. | The three references and separate clocks survived. No alignment was manufactured. |',
    '| 074.17 | Open the saved phone record and choose Place replay in local scene. | The confirmation carried anchor '+code(r.traversal.anchor)+'. |',
    '| 074.18 | Confirm and advance the native scene clock. | The ghost moved across the two walking samples. The car interval produced a gap. |',
    '| 074.19 | Choose Local traversal replay → Remove replay. | The ghost disappeared. The stored observations and actor were preserved. |',
    '| 074.20 | Open the same record and place it again at the saved input coordinates. | The initial ghost sample matched exactly. Remove replay cleared it again. |',
    '| 074.21 | Append the same drive on either side of a phone leg. Choose the phone leg → Align clocks. | With identical drive metadata the options began 1. and 3., in itinerary order. |',
    '| 074.22 | Return to the phone leg → Register coordinates. | The same two positions distinguished the choices here too. |',
    '| 074.23 | Match the first occurrence by clock and the last by frame. Move the last drive up twice and reopen. | Labels now showed 1. and 2. The coordinate match followed the new first occurrence. The clock match followed the new second. No saved observation changed. |',
    '| 074.24 | Place a walk beginning at 215 ms at scene tick 0. Advance 24 ticks. | At 120 Hz the expected and observed time was 415 ms. Ghost X was 459.80078125 in the local runtime fixture. |',
    '| 074.25 | In Saved work → Courtyard movement recorder choose Freeze current sphere. Select right and 12 ticks, then Step branch. | At detached tick 36 no local ghost was sampled. Both beginning and confirming another placement were refused. |',
    '| 074.26 | Run the detached body another ten ticks. Choose Pause branch, then Return to parked player. | Detached tick 46 stayed blank. Original tick 24 returned with the same 415 ms sample. Tick 25 read 423 ms. The original body and recording matched and peer count stayed zero. The flight branch also passed. |',
    '| 074.27 | In the test install at 223, sample 226 then 232 twice, then feed 226 again. | Equal ticks were legal. The backward jump stopped the replay, including later 232. A fresh placement worked. |',
    '| 074.28 | In the test install at 50, sample 170 and repeat the skipped car interval at 230. | Forward 350 resumed walking. A separate 230 → 170 rollback stopped playback. Skipped time counts. |',
    '| 074.29 | Test the visit boundary with changed tokens, clocks, terrain and arrivals. | A stale branch at the same tick, wrong return, missing freeze proof, changed history or new visit stopped the projection. Ordinary tile streaming kept it alive. A changed base or layout ended it. Removal cleared the association and a late return left a replacement alone. |','',
    '074.21–29 use synthetic samples. Exact ticks are controlled in the source tests. A person can use Step branch and Return to parked player without timing a keypress. The projection is local display data. Nothing here establishes continuous personal tracking or autonomous switching between phone and vehicle.','',
    '**Check the rendered route**  The private handoff includes a separate 601-sample synthetic walk. Import 074-walk.json through Vector Traversal → Import Android walk/run. Choose Place replay in local scene and confirm the offered anchor. In Chromium a sphere appeared to the right of the player. Freeze current sphere parked the original at tick 16380. The recorder can keep a previously drawn image under its menu. Resizing from 800 to 804 pixels wide and back caused a fresh paint at the same tick. The detached image no longer contained the ghost. Step right 12 ticks moved only the detached actor. Return to parked player restored the original position and the visible projection. Remove replay cleared it.','',
    '**Keep the trials separate**  One earlier visit kept displaying 21457 ms even after return. A fresh pass with a rightward step and the same 120-tick backward and 12-tick right branch restored the parked actor. The replay display advanced from 10540 ms before branching to 23407 ms afterward and 30665 ms after moving left. The menu readings include ordinary play outside the branch. The initial stall remains unexplained. The synthetic browser itinerary showed positions 1 and 3, then 1 and 2 after moving the walk. The tests in 074.21–23 verify saved matches separately.','',
    '**Inspect**  '+pins('plate-ui@4803-4816 plate-ui@5044-5045 traversal-itinerary@84-112 traversal-scene@15-65 traversal-scene@68-120 world-play@711-751 plate-runtime@1787-1817 plate-ui@4342-4353 plate-ui@5009-5013 development-commands@131-140 native-recorder-commands@119-161 /tests/tutorial-74-traversal.test.mjs@25-75 /tests/tutorial-74-traversal.test.mjs@77-124 /tests/tutorial-74-traversal.test.mjs@126-197 /tests/traversal-scene-residency.test.mjs@32-87')+'.'];
  if(l.id==='play-rat')return ['','**One continuous map walk**','',
    '| Step | One operation | Expected and observed |',
    '| --- | --- | --- |',
    '| 089.10 | Choose Levels, 81–90, 87. | The selected destination became 87. |',
    '| 089.11 | Use on the glass. | The lens became solid. |',
    '| 089.12 | Use again. | The map avatar acquired the existing player controller. |',
    '| 089.13 | Use from avatar. | The first-person eye became active. |',
    '| 089.14 | Hold Forward 16 simulation ticks, then release for 36. | The native walker moved. |',
    '| 089.15 | Select level 1. | The route changed from '+r.rat.plans[0].steps+' to '+r.rat.plans[1].steps+' points and now ends at '+code(r.rat.plans[1].last)+'. Its first target remained '+code(r.rat.target)+'. Body and position were unchanged. |',
    '| 089.16 | End this walk → End the walk. | The original exterior pose returned. |',
    '| 089.17 | Leave the cabinet. | The lens closed and five further ticks left no held input. |',
    '| 089.18 | In a separate live cabinet visit, request the next game at low priority. | Level 1 finished at tick 21854 and carried the player to 23. Both 21 → 57 and 57 → 21 road transfers completed. |',
    '| 089.19 | Compare the earlier starting-block walk with a slower approach. | The 191-tick control came within 40 units of seat 5 at tick 162. With Crawl below 40 units to seat 7 and release at 13, the actor stayed clear of all 100 mounted posts. The first stop at tick 378 was temporary. Stable rest began at tick 394, then held for a further 600 idle ticks after the 475-tick check. |','',
    '**089.20 · Named practice.** At Player name press Back, choose Rat Race cabinet · Practice and enter a fresh local name. The mounted check used Ria in 7 with four riders in 26, 51, 75 and 100. All finished three gates by 33597. The named rider finished first at 21854. This uses local bots.','',
    '**089.21 · Pilot the existing rider.** Use Map (V) → Steal control. Wait, then hold Forward. Choose Map → Hand back to bot and Return to World’s Fastest. In the controlled input test 24 neutral ticks left the rider still while seat 26 moved. Forward for 12 ticks moved the same rider. After 80 more ticks that body was still assigned to the bot. The parked World actor returned.','',
    '**089.22 · Approach the block.** Use '+code('node --test tests/tutorial-89-controller.test.mjs')+'. The helper uses the current stick and Crawl commands. The test counted 100 posts. Seat 7 cleared the nearest other seat by 73.76 units and stayed on its assigned support from tick 475 through 1075. The actual practice field already enrolls riders on their blocks.','',
    '| Step | Compare | Observed |','| --- | --- | --- |',
    '| 089.23 | Ordinary route and paid cut from 7 | Both finished, at 22616 and 19111 ticks respectively. Two fees reduced 375 to 369. Gate 2 in reverse counted once. Its forward repeat did not count again. |',
    '| 089.24 | Seat 75 on the green crest | Left the crest at 3313, landed on the bank at 3379 and finished at 24737. |',
    '| 089.25 | Release at the catch and eight ticks later | Catch at 178, order 50 → 100 → 1. The later release gave 50 → 1 → 100. Seat 100 fell at 1096, returned from 99 at 27879 and finished at 56438. The rider collected the Level 1 Flint after returning. Five nearby contacts on 99, minimum separation 5.965. |','',
    '**089.26 · Before GO.** Run '+code('node --test tests/tutorial-89-reservation.test.mjs')+'. Release the second chord at tick 821. The approach helper took 398 stick steps to reach the assigned block before the signal. Jump at 3530, save one step before landing and reopen. Both visits entered racing at tick 3600 with elapsed time 0 and no remaining Globs. The run stayed unranked. A changed save was rejected.','',
    '**089.27 · Compare both movement versions.** The signed slope trial changed the ordinary time to 25068, the crest to 4000–4052 and the catch to 335. Four of eight original Level One checks and 17 of 31 fixed Jungle schedules failed on that trial. The website keeps registered v14 routes and the original reference times. The signed experiment remains in [021](#room-021).','',
    '**089.28 · Book a local start.** Use a clean test profile. Choose Initiate Immersion, enter a name and press Enter for World’s Fastest · Free spawn. Open Menu and search for Race tickets. Choose Race tickets on the destinations page and Race · Level One · 1 Glob. Your assigned mark is Block 1 in this fresh profile. The ordinary ticket checks your feet at Go. Walk onto the assigned block. Look for Use to lock in the countdown. Arriving, booking or resuming leaves the choice to you.','',
    '**089.29 · Hold the mark.** Press Play → Use once when the countdown offers it. Use follows your current keyboard assignment. Watch for Locked · Stay inside. Remain on the support until Go. To compare the earlier controller check, run '+code('node --test tests/jungle-start-lock.test.mjs')+'. That fixture used the three registered chords and waited 18 settling steps. There is no lock delay. At tick 961 the named rider held the lock with 2639 steps left. Off-mark, stale-ID and duplicate requests failed. Pausing spent no steps. Holding through 3599 admitted the rider at 3600, with one ticket, zero Globs left and no claim.','',
    '**After 089.29 · Read two rivals on the starting grid.** Keep the ticket from 089.28. First predict whether an input immediately moves a grounded sphere. Compare the two drivers on each of the first four field steps after Go. A developer with the mounted World can read '+code("world.jungle.rivalInput(world.jungle.racingId, 'jungle-2')")+' and repeat with '+code('jungle-3')+'. There is one latest result per driver. The existing spectator shows gate standings and two cameras. It has no driver input selector. The developer read works inside the local engine.','',
    '| Field step | Movement frame | Driver | Actual stick X, Z, strength | Active code after motion | Active stick |',
    '|---|---|---|---|---:|---|',
    '| 1 | 0 | jungle-2 | −68, 1022, 1024 | 0 | none |',
    '| 1 | 0 | jungle-3 | −473, 908, 1024 | 0 | none |',
    '| 4 | 3 | jungle-2 | −68, 1022, 1024 | 10 | −68, 1022, 1024 |',
    '| 4 | 3 | jungle-3 | −473, 908, 1024 | 10 | −473, 908, 1024 |','',
    '**What changed on the fourth step?** Both rivals had traction 1024 and stayed grounded. Each used rightX 1024, rightZ 0 and normal pitch. The startup scan gathered four samples. The first sample was due three movement frames later. On frame 3 the active stick was the exact last sample for each driver. The motion call received worldTick 4. Its local scene tick was 4577. These clocks differ from a spectator poll. Read the fixed-point position, velocity, look and ground contact before and after that one move. Compare the requested jump separately from upward velocity. A ledge can also launch a body.','',
    '**Check the boundary.** Chromium entered Free spawn, booked Block 1 and pressed Use. A test harness steered the approach and advanced native steps. All eight observations matched the commands and bodies at the live movement call. After a normal reload, the saved race had elapsed 136 steps. Both drivers returned no live sample at the restore boundary. Their first new reads arrived at field step 137, movement frame 136 and local tick 920. A wrong ticket, missing driver or previous step yields no current result. The read never calls the pilot again.','',
    '**Change the driver.** Run '+code('node --test tests/tutorial-89-rival-input.test.mjs')+'. Compare the fresh grid with the separate absent-owner fixture. A local ticket on Block 2 leaves seat 1 to driver '+code('stand-in-1')+' for owner '+code('jungle-7')+'. The fixture reconstructed 48 steps without exposing an input. Use the driver to find the input and the owner to check credit. In a comparison against '+code('228d1b1ff834')+' all 4752 rival moves, the local rider, timing, wallets, locked start, race checkpoint and full World recording matched. The saved race carries no rival input archive.','',
    '**Live input sources**  '+pins('jungle-session@239-244 jungle-session@321-346 jungle-lineup@38-57 jungle-rivals@14-27 jungle-rivals@45-55 jungle-rivals@63-88 jungle-rivals@89-130 jungle-rivals@145-160 jungle-pilot@52-66 rat-race-steering@7-14 rat-race-steering@36-45 plate-movement@269 plate-movement@285 plate-movement@318-337 plate-movement@413-441 plate-movement@976 plate-movement@1000-1015 plate-movement@1372-1383 /tests/tutorial-89-rival-input.test.mjs@39-96 /tests/tutorial-89-rival-input.test.mjs@98-135')+'.','',
    '**Inspection limits**  '+pins('world-play@694-710 world-play@1262-1266 world-play@1301-1308 native-movement-history@70-85 world-play@1528-1547 race-viewer@61-63 race-spectator-panel@116-144 rat-course/challenges/programs@303-308 rat-course/challenges/race@154-166 plate-ui@2832-2840')+'.','',
    '**Inspect**  '+pins('/tests/game-entry.test.mjs@579-632 rat-course/live-field@116-256 rat-course/challenges/trial-bots@68-121 rat-race-steering@131-143 rat-course/challenges/traffic@43-86 /tools/rat-level-one-drive.mjs@103-212 /tests/tutorial-89-controller.test.mjs@16-105 /tests/tutorial-89-reservation.test.mjs@27-75 /tests/rat-level-one.test.mjs@55-107 /tests/rat-level-one.test.mjs@121-144 /tests/rat-level-one.test.mjs@176-202 /tests/jungle-world-phase.test.mjs@43-88')+'.'];
  return [];
}
function followUp(l){
  if(l.id==='play-rat')return ['','**Start commitment checks**','',
    '**089.33 · Change one input.** Repeat with Left until the grounded foot leaves the mark. Turn Right until the foot returns. Expect the first departure to break the lock for this reservation. In the original v14 visit the rider left at 1001 and returned at 1022. The controller refused a second lock. At 3599 the rider was inside and supported. At 3600 the result was forfeit. Neither the countdown nor the charge reset.','',
    '**089.34 · Save and jump.** Reopen the held World snapshot, then press Jump for one step. Airborne contact broke the lock. Land and reopen the second snapshot. The broken state survived and the start was forfeited. An invalid lock flag failed validation. In the unlocked control run the unnamed rider could not lock, jumped, landed inside and started normally. Change the departure input, never the saved pose or the signal tick.','',
    '**089.35 · Rebind the current rider.** Restore the reservation before locking. A new courtyard surrounds the same course. Before the first committed step the lock request failed. It succeeded after that step. Restore the held reservation again and refresh the World layout. The same rider stayed supported and started unranked with zero elapsed ticks. The original comparison to the old courtyard had refused this lock and incorrectly forfeited the older 089.26 return.','',
    '**089.36 · Resume a booked start.** Reload in the same test profile, repeat the name and open Race tickets. Use Resume Level One · Block 1. Keep a hold in one profile and step out and back in the other. Compare the stored scene tick, position, ticket, remaining time and result. The new browser clock has its own origin. In the earlier ce8eec435e02 controller-only Chromium check, Alder resumed at scene tick 2713 with 2044 steps left and started unranked. Birch left on reservation step 1460, returned on 1482 and resumed at scene tick 2715 with 1974 steps left. The broken lock survived and Birch forfeited. Both were grounded inside at Go. Both saves matched the restored position exactly. Each contained one issued ticket, zero Globs and zero claims.','',
    '**089.37 · Check queued movement.** In the earlier ce8eec435e02 pressure trace the rider stopped on Block 1, requested the lock and then moved off it during a submitted turn. Reopening showed a broken lock with 2258 steps left. Releasing the stick cannot cancel a movement step that has already been submitted. Compare this trace with the two runs above, which approached from an idle input boundary. The browser test used the mounted controller and ran native steps between paints. It measured admission and persistence only. See '+pins('plate-runtime@1672-1700 plate-ui@3832-3845')+'.','',
    '**089.38 · Resolve an offer.** Run '+code('node --test tests/tutorial-89-use.test.mjs')+'. The rider followed the first two input chords, then reached the assigned support with 398 stick steps. Use was absent at the old endpoint, then present while the ordinary reservation was still uncommitted. Test a different block, a 1/4096 height offset from support and airborne feet. Each removed the offer. The dispatch checks gave priority to the arrival service, chat room, portal, Rat Race lens, device and existing place. A stale offer could not commit a replacement ticket. The refusal test recorded a single request. The countdown and ticket stayed intact.','',
    '**089.39 · Compare inputs.** In a fresh named profile, reach your assigned mark. When the countdown offers Use, open Remap keys on the existing Play board. Move Use to an empty key. Try the old key, then press the new one. Only the current binding should lock the block. In another profile leave the default assignment and press Use. Step off, re-enter, save and resume. Repeat that route on an ordinary ticket without pressing Use. Predict each result before Go.','',
    '**089.40 · Check the result after resuming.** In three earlier Chromium profiles using the signed trial, the rider reached the same Block 1 after 307 corrective steps. Alder remapped Use to H. The old key did nothing. H committed at reservation step 1749. The remap and hold survived reload with 1623 steps left, then Alder started. Birch pressed the default E at step 1436, left at 1592 and returned at 1614. The broken state survived reload with 1782 steps left. Birch forfeited while on the mark. Cedar took the same 22-step excursion without pressing Use, resumed with 1765 steps left and started. In all three, the stored position and scene tick matched at restore. Each used one local ticket and earned no credit. The browser supplied the actual key presses. A test witness drove native approach inputs and advanced rider steps between paints. Compare the saved and resumed observations in the accompanying decision traces.','',
    '**089.41 · Tap the same command.** On the 390 × 844 emulated touch screen, the rider opened the Play board on Block 1. The center of Use hit the existing key. One touch changed the countdown from Use to lock to Locked · Stay inside. Both notices fit. The device recorded the hold with 1888 steps left and the board withdrew the offer. This separate check ended at the saved lock. The three desktop runs above continued to Go. Physical Android and Windows WebView2 remain untested here.','',
    '**Player input sources**  '+pins('plate-ui@1940-1974 plate-ui@2495-2545 plate-ui@3860-3878 plate-ui@3916-3926 plate-ui@3950-3966 plate-ui@4409 plate-ui@4484-4506 /command-board@20-24 /command-board@228-251 /command-board@765-782 /command-board@839-857 /command-board@1555-1566 /command-board@1583-1598 /command-board@1687-1699 /tests/tutorial-89-use.test.mjs@17-150')+'.','',
    '**Scope of this start.** A local display name identifies this practice rider only. A lock checks the original grounded block, including its supporting plate, after committed moves. The controller does not move the camera, add protection from contact, allocate a shared seat or prove the first crossing. The original catch surface remains unidentified.','',
    '**Restore sources**  '+pins('plate-runtime@725-741 plate-runtime@369-408 world-play@1201 world-play@1225-1235 world-play@1267-1281 jungle-device@1-6 /tests/jungle-start-lock.test.mjs@133-172')+'.','',
    '**Start sources**  '+pins('plate-ui@1931-2082 plate-ui@4670-4677 world-play@675-678 world-play@1262-1266 jungle-lineup@17-34 jungle-schedule@32-44 jungle-schedule@114-143 jungle-session@19-46 jungle-session@74-93 jungle-session@116-153 jungle-session@179-202 jungle-session@239-273 jungle-session@321-340 plate-runtime@1467-1482 /tests/jungle-start-lock.test.mjs@26-48 /tests/jungle-start-lock.test.mjs@50-99 /tests/jungle-start-lock.test.mjs@100-131')+'.','',
  ];
  if(l.id==='net-contact')return ['','**063.33 · A missing reply**','',
    'Run '+code('node tools/tutorial-063-067.mjs --delay-ms 640 --loss 1 --duplicates 2')+' from the source root. Predict how many times the command takes effect. The first reply is withheld. Check for four deliveries, one application and neutral sequence 5. Read the contact rows below before altering the delay.','',
    '| Tick | Alder X (mm) | Beech X (mm) | Alder rollbacks | Accepted contacts, A / B |','| --- | --- | --- | --- | --- |',
    '| 424 | 120 | 420 | 0 | 0 / 0 |','| 428 | 150 | 420 | 1 | 0 / 0 |','| 432 | 180 | 420 | 2 | 0 / 0 |','| 436 | 180 | 420 | 2 | 1 / 1 |','| 452 | 180 | 420 | 2 | 4 / 4 |','',
    '**063.34**  Change the three arguments to 800, 2 and 3. Two retries raised the delivery count to six. Both runs applied the command once, kept the same contact rows and passed all 12 checks each. Reusing a sequence with a different direction returned a conflict. An acknowledgement for 1 instead of 2 interrupted the seat. A retired seat failed to deliver the new seat’s pending 2. The observer saw two racers and left storage unchanged.','',
    '**063.35**  The desktop check entered as Alder and pressed and released Right. Its paired seat ran on a scripted local transport. The first response was held for 641 ms and the retry arrived at 640 ms. Sequence 4 carried the same arguments both times. Four deliveries applied once. The hold ended at 450 and sequence 5 went neutral. Both full actor digests and the five rows above matched the source exercise. This does not measure internet transport.','',
    '**Inspect**  '+pins('pack-contact@1-10 /spacetimedb/src/world/pack-race.mjs@295-340 world-online@334-392 world-online@429-457 world-play@848-861 world-play@889-911 /tools/tutorial-063-067.mjs@26-42 /tools/tutorial-063-067.mjs@167-268 /tools/tutorial-063-067.mjs@269-340')+'.'];
  if(l.id==='net-replay')return ['','**067.33 · Direction at the press**','',
    'Keep a right move accepted, press left and Dash at tick 4 and release before tick 5. In the earlier version the dash disappeared and the next direction was left. In this exercise one dash was admitted on tick 5 with direction −1024. The next coarse command was neutral. Reopening matched all 60 full bodies. This is an input and replay check, separate from the browser contact exchange in [063](#room-063).','',
    '**067.34**  Use an older World recording. The original 322 archive kept its previous handling. The signed Clutch, timed press, parked Studio and combined cabinet writers produced the same 180-body sweep and the same 1280 separate ground and air samples. The two signed slopes returned 3508 / −4684 and 3219 / −4973. The older program kept 4096 / −4096.','',
    '**067.35**  The unrecognized combined reader initially stopped every predecessor at step 1. After measuring it, all 15 supported reader and writer pairs reopened 24 steps each. A mixed recording of five writers kept the original source and each appended step. A changed source and an unknown environment were rejected. Each complete 180-step source replay also resumed to 185. These exceptions apply to measured World files only.','',
    '**067.36**  Jump from the surveyed slope on Stage 005. Two original histories used to stop at ticks 56 and 97. At takeoff the body still needs one face of '+code('s9-tee-01-005')+' for its next sweep. Both recordings now play through. Trim the window at tick 57 and reopen. The same face binds to the recorded collision window, including after the earlier seed expires. Changing the owner, the face or the body proof stops replay. Rails, moving faces and Void transfers stay outside this check.','',
    '**067.37**  Open the retained 18-step R11 scene and the 32-step Gravy → Runner → Gravy recording from #322. In the signed experiment, re-recording first changed velocity at tick 31. The website restores the registered input response. The original 180-step capture and a new one produced identical bodies and native steps. The two signed writers and both registered writers each reopened all 180 steps. See '+pins('/tests/native-registered-runner.test.mjs@33-82')+'.','',
    '**Jump references**  '+pins('native-exact-replay@31-49 native-exact-replay@118-148 native-exact-replay@228-248 /tests/native-exact-replay.test.mjs@464-524 /tests/jungle-recording.test.mjs@22-42 /tests/jungle-recording.test.mjs@64-105')+'.','',
    '**Inspect**  '+pins('plate-runtime@1274-1308 plate-runtime@1490-1534 strawman-turn@16-50 native-exact-replay@281-305 world-drive-history@15-87 /tools/tutorial-063-067.mjs@138-166 /tools/tutorial-063-067.mjs@340-408 /tests/native-exact-replay.test.mjs@331-396')+'.'];
  if(l.id==='field-traversal')return ['','**074.33 · Two exits in a recorded timeline**','',
    'From local World, choose Menu → Search → Vector Traversal → Import Android walk/run or Car + Foot. In the handoff use the synthetic '+code('vector-two-exits.json')+' fixture. Confirm Private · Unverified · Unranked. No account or phone is needed. This file is a combined history. Use the separate walk for the ghost and the itinerary above.','',
    '| Step | Action | Expected and observed session time |','| --- | --- | --- |',
    '| 074.34 | Choose Next Car → Foot. | Walk at 8100 ms. The synthetic phone clock read 10000008223123457 ns. The last car sample was at 93787 trip ms. |',
    '| 074.35 | Choose it again. | Run at 20100 ms. The synthetic phone clock read 10000020223987653 ns. The last car sample was at 13003 trip ms. |',
    '| 074.36 | Cycle Next coverage gap. | Uncertain [4000, 8000), missing 107–108 between 13500 and 14250, uncertain [16000, 20000) and [24000, 24250). Gaps stay empty. |',
    '| 074.37 | Export original, reimport and reopen the saved history. | 19003 bytes, 59 observations in original order and all 24 nanosecond values. One retained entry. The late car rows did not rewrite the original file. |','',
    '**074.38**  A wrong clock, inconsistent gap, invalid version or rounded timestamp was refused. A stale picker did not retain a file. Legacy phone steps still open. The two exits are inferred from observations. Their exact crossing times are unknown. Neither a combined phone recorder nor a continuous three-leg ghost has been established.','',
    '**074.39**  Seek to 13800 ms inside the missing car samples. The browser displayed Car sample gap. Playing forward reached 14361 ms and Pause held 14744 ms on this run. Four exports across reimport and a page refresh were byte-identical to the input. The combined-history viewer offered no itinerary or local ghost placement. These checks used synthetic data on the pre-replay-fix build '+code('48c2c8f57e65')+'.','',
    '**074.40**  On desktop build '+code('813d72888466')+', repeat the walk and choose Freeze. The measured tick was 2842. Backward for 120 ticks reached 2962. Right for 12 reached 2974. Run and Pause stopped this branch at 3195. Return restored (512.458251953125, −318.455322265625, −6531). The clock read 7857 ms before the branch and 20240 ms after return. Moving left, jumping and moving forward gave 25107, 31132 and 37648 ms. Remove replay cleared the projection. Menu timings vary. This run did not reproduce or explain the previous 21457 ms stall.','',
    '**Inspect**  '+pins('traversal-commands@53-66 traversal-commands@178-192 phone-traversal-commands@16-38 phone-traversal-commands@191-223 vector-history@60-151 vector-history@165-215 traversal-catalog@81-95 custody-routes@66-76 /tests/phone-traversal-commands.test.mjs@414-550')+'.'];
  return [];
}
function links(l){
  return l.related.map(id=>{const x=lookup(id);return '['+x.number+' · '+x.title+'](#room-'+x.number+')';}).join(' · ');
}

function introduction(r,totals){
  const list=Object.entries(totals).map(([k,n])=>k+' '+n).join(' · ');
  const space=createTutorialMap(EngineLessons).tutorial;
  return ['# MAX Engine tutorial','',
    '**'+catalog.length+' rooms · seven wings · one ordered walkthrough**','',
    'Choose Initiate Immersion. Type a player name or check the saved one, then press Enter for World’s Fastest · Free spawn. For another destination, press Back at Player name. Open Menu → Search, enter “engine”, select Engine tutorial and press Use. To walk, move from the arrival offset toward the center of the room, then follow the clear opening east. Use at an instructor. Back to room gives movement back. The west gallery connects the decks. For a short return, choose 001 and Back to room. Center yourself in the aisle and go west in short steps toward the Movement sign. Stop within the gallery and press Use to return. The exit prompt may only be in the objective text. Continuing past the west edge leads to the Void. On the current registered World you resume where you left it. Only the older courtyard has a supported entrance terrace at (1160, 430, −128).','',
    'Choose either numbered arrow to continue across wing boundaries. Connected rooms follow the authored links. Use All lesson rooms → Lesson room → Enter room to return to a specific step. The old room IDs remain the keys for personal scripts. The keyboard lesson is [083](#room-083), formerly Play 2/10. A number such as 083.02 identifies an instructor line. Steps .10–.19 usually record individual actions. The field table starts at .20 and out-of-lab comparisons at .30.','',
    '**Before applying a change**  Replay is a comparison. Apply to player replaces the live component for the session, including on return to World. To keep stock movement, leave the trial unapplied. Test applied changes in a disposable session. The stock World profile and the portable table have different gear behavior.','',
    'This website revision '+code(titleBuild)+' keeps the same 91 rooms. [Room 083](#room-083) covers changing keyboard layouts at the [Room 084](#room-084) entrance. The full walk and earlier measurements retain their original scope. For a focused check, start with the original [rider](#room-001), [Clutch](#room-006) and [slope](#room-021). Read the [earned dash comparison](#room-025), then try the [cabinet](#room-041), [contact](#room-063), [replay](#room-067), [combined history](#room-074), [keyboard](#room-083) and [Rat Race practice](#room-089). Tests and synthetic examples belong to the separate source handoff.','',
    '| Wing | First | Last | Rooms | Cumulative simulation ticks on outward walk |',
    '| --- | --- | --- | --- | --- |',
    ...space.rows.map((row,i)=>{
      const first=catalog[row.start].number,last=catalog[row.start+row.count-1].number;
      return '| '+row.title+' | ['+first+'](#room-'+first+') | ['+last+'](#room-'+last+') | '+row.count+' | '+r.walk.route[i][2]+' |';
    }),
    '', 'Jump to [Origins](#origins), [Checks and unresolved decisions](#checks-and-unresolved-decisions), [Physical checks](#physical-checks), [Movement trials](#movement-trials), [Keyboard](#room-083), [Vector Traversal](#room-074) or [Rat Race](#room-089).','',
    '## Origins','',
    'Two independent tutorial implementations were identified. One is the older twelve-step artifact viewer at '+pins('/tutorial-progress@1-42 /cave-controls@355')+'. The other is this World’s Fastest atlas, built in [#59](https://github.com/phairo-enterprises/bus/commit/694ba22c50a466b44245d4880a84d8b6b5e0bc2e) after parent d038a5c4f1433c73295a66913448ac82f08ab9c1. Only this second path owns the physical rooms.','',
    'The continuing revisions are [#282](https://github.com/phairo-enterprises/bus/commit/334a208540968e22492f41bebba5236e9777db30), [#286](https://github.com/phairo-enterprises/bus/commit/3d44c8ee388093deb174bda2479ec8bf95bda717) and #322. Fourteen of their fifteen tutorial files match. The catalog changed at each revision. The room builder moved the old #59 gate. This walkthrough retains the current gate and all registered room IDs.','',
    'The workspace inventory found 94 pre-existing catalog copies in 20 prior work folders with 27 content fingerprints, 80 room builders with two variants, and 74 byte-identical panel copies. These are checks of accessible artifacts. Copies, reports and canceled dispatches are not counted as extra starts. The Dec 16 Dash, view bands, Workshop, gear, pin, guest and Rat walking patches contribute to one sequence. T105/T113 preserve related question material for 28 rooms. TUT-01 and TUT-01A were superseded before dispatch. BP-001 by itself established no room result.','',
    'The Dec 2 brief and report were recovered through the retained directives and [original source](https://github.com/phairo-enterprises/bus/pull/59). The full original thread was unavailable for independent reading. The retained directions specify component lessons, physical instructors and restarting comparable dummies after an edit. The existing 91-row workflow index uses the same original order. Private source references stay with the review receipt.','',
    '## Checks and unresolved decisions','',
    '- **Earlier full walk.** The Node harness opened Enter Game with a fresh World, selected Free spawn and submitted a synthetic name through the mounted keyboard. The same player and board continued to Apps → Engine tutorial → Use in Room 001. Engine tutorial appeared on Apps page '+r.visit.pages+' in the 390-pixel fixture. Layout and available actions can change this page. The initial title activation was checked separately in [084](#room-084). Pointer lock, audio and physical devices remain outstanding.','- **Movement route.** The preserved '+code('fd3908d14734')+' walk and the combined '+code('813d72888466')+' check used movement handlers for the entire map. Each stop was grounded, opened the expected instructor through Use and resumed without repositioning. All six connecting slabs were crossed in both directions. Use returned the actor from ('+r.walk.exit.join(', ')+') after '+r.walk.steps+' simulation ticks. No actor placement or room picker was used on this walking pass.',
    '- **Return to World.** The old exit overwrote the parked actor with the terrace door at (1160, 430, −96), unsupported on the registered foundation. The next tick entered the Void. The revised exit keeps the engine’s existing parked pose. The full walk returned to ('+r.walk.start.join(', ')+'). A second test moved to ('+r.visit.parked.join(', ')+') before entering and applying a change. Both returns stayed grounded for '+r.walk.idleTicks+' ticks. On the older courtyard the actor still landed at ('+r.terrace.pose.join(', ')+'), waited '+r.terrace.idleTicks+' ticks and re-entered via Use.',
    '- **Reading route.** The original simulated walk checked every wing, 189 lines and 254 connected-room actions. The next two checkpoints added 12 lines and two links. The preserved ce8eec435e02 visit read 001, 006, 021, 022, 019, 025, 041, 089, 063, 067, 074 and 083 in order. It included the new lines and seven connected-room actions. The two revised lines in 089 explain the new Use action and compare ordinary and locked starts. The combined catalog contains '+r.summary.lines+' lines and '+r.summary.links+' links.',
    '- **Bugs found.** Six arrows ended at wing boundaries. A quick Forward press disappeared before admission in tutorial Gravy. Keyboard practice always reopened at line one. The revised panel and input queue cover those cases. The keyboard owner’s e3407183317f source delta uses the existing board. The dock fixture now observes assigned bounds and tests both centered and edge-fitted anchors.',
    '- **Retained visit.** The ce8eec435e02 Node check reopened all seven keyboard exercises and walked the same actor back from 083 across all six west-gallery links in 3776 ticks. The return at (37.5, 430, 107.9375) restored (506, −318.970703125, −6531) with 600 supported idle ticks. In the preserved 91-room run, the same physical route took 61146 ticks. The separate reading pass visited every room and followed all 256 connections.',
    '- **Earlier browser check.** Chromium 156 used the private root on an 800 × 600 desktop and a touch-emulated 390 × 844 viewport. Both started at Initiate Immersion, selected Free spawn, entered a name and found Engine tutorial with the two-word query. Both title stamps in that earlier visit read '+code('228d1b1ff834')+'. Both layouts displayed the six lines in [089](#room-089), including the revised starting-block exercise. The single board and earlier 083 Search checks are documented in [083](#room-083). Earlier browser work on 006 and 021 is preserved separately. The observed renderer was Canvas 2D. A separate 945 × 1864 portrait comparison is recorded in [032](#room-032).',
    '- **Movement compatibility.** The registered v14 drive matches #322. The signed exercise first differed at tick 101 and retains a separate replay path keyed by its measured scene writers. See [067](#room-067).',
    '- **Route comparison.** The signed experiment changed the registered approaches. This website retains the original course geometry, timings and controller. [089](#room-089) compares the two. The integrated trial and its changed input timings remain historical results.',
    '- **Outstanding as a batch.** The physical operator still needs to verify the mounted build IDs, camera, visible labels, both real keyboard and touch gestures, Android and Windows WebView2. Peer admission and independent witnesses require a separately authorized live session. No provider, credentials or network publication are involved. Studio and other out-of-scope apps retain their scripts. The author can decide whether Apply should persist on exit. The current behavior is preserved. The itinerary saves references and the walking recording. It does not demonstrate a connected three-leg ghost.',
    '', '**Evidence categories**  '+list+'.','',
    'Measured means a room-specific action ran in the module harness. Bench means three native trials. A component check calls part of the underlying engine. A companion check identifies an existing source test from the consolidated run. A study tests a diagram or a distinction. A partial entry distinguishes the measured part from the missing proof. Deferred rooms were walked and read. Their external activities were not run. These counts do not sum to physical acceptance.','',
    '**Implementation**  '+pins('game-entry@16-41 game-entry@100-103 plate-ui@4512-4515 plate-ui@1541-1589 plate-ui@2396-2436 plate-ui@2495-2532 plate-ui@4409-4438 plate-runtime@864-875 plate-runtime@909-928 shared-jungle-world@159-175 starting-district@10-14 tutorial-rooms@13-85 tutorial-scene@106-208 /tutorial-panel@58-80 /tutorial-panel@220-263')+'.','',
    '**Reproduction**  '+pins('/tests/tutorial-visit.mjs@32-113 /tests/tutorial-visit.mjs@207-324 /tests/tutorial-visit.mjs@419-444 /tests/tutorial-visit.mjs@452-496 /tests/tutorial-visit.mjs@500-520 /tests/tutorial-visit.mjs@522-643 /tests/tutorial-experiments.mjs@276-339 /tests/tutorial-paths.mjs@35-105 /tests/tutorial-paths.mjs@107-154 /tests/tutorial-paths.mjs@156-196')+'.','',
    '## Physical checks','',
    'These are the remaining operator checks. Use an isolated browser profile on the normal site. On the older 390 × 844 capture, Back to room overlapped the headings of 006 and 021. The earlier touch-emulated route showed 10.95 CSS pixels between the bottom of Back and the top of both title text ranges. Both passed at 320 px width too. Room 021 also cleared the button in landscape and returned to the room by touch. Check the live header and return button together at '+pins('/tutorial-panel@71-77 /tutorial-panel.css@26-39')+'. Only an operator on the specified device can record a physical pass. Check both '+code('document.body.dataset.titleBuild')+' and the mounted '+code('#plate')+' title attribute against the release under test. A different version gives no acceptance for this patch.','',
    '| Order | Action | Pass condition |',
    '| --- | --- | --- |',
    '| 1 | Choose Initiate Immersion. Confirm a guest name with Enter. Open Apps → Engine tutorial → Use. | A single board leads to 001.01. The title and mounted build agree. |',
    '| 2 | In 001 press Forward briefly, then hold. On a disposable visit compare Jump power 108 and 120, Replay and Apply. | A short tap advances the body once. The three visible runs restart and read 108 / 120 / 120. |',
    '| 3 | Cross 031 → 032. Look toward a landmark, turn past it and pitch below the body. Repeat in 033 with a directional pin. | The correct room opens. Record the world and minimap landmarks before and after the turn. |',
    '| 4 | Follow 083.01–07 with keys, touch and the pointer. Repeat 083.11. | Record each reopened line and the first control that fails. Confirm lettering, hit areas and text-field focus separately on Android and Windows WebView2. Compare steps 083.12–16. |',
    '| 5 | Use the west return sign after moving in World before entry. Stop issuing inputs. | The same World pose remains supported. No falling or forced move to the old terrace. |',
    '| 6 | Try 089.10–17 in Free spawn, then 074.10–26 with consented local observations. | The walk retargets one body. The saved walk can be placed and removed. Unsupported spans remain gaps. |',
    '', 'If a control fails, record the first failed action, camera position and build. Release pointer lock and leave the test window. Keep witness and real-device claims separate.','',
    '## Movement trials','',
    'The '+r.summary.stations+' movement stations share one selector. The mounted-panel check opened '+r.panels.length+' field placements, counting Jump power in both 001 and 019. The selector, three readouts and three scene values agreed. After Apply or a locked field, each panel closed and reopened with the expected values. The '+r.bench.length+' distinct fields include 25 adjustable fields and one fixed entry. Each independent test tries a fractional value and both out-of-range edges. It then moves one legal unit, compares every sample on a common clock, replays, applies once and checks the reloaded values at tick zero. A repeat Apply must do nothing. Gear 1 entry stays fixed. The intermediate ceilings and the one-tick reserve change can leave position and gear identical.','',
    'Previous isolates the former value where possible. If another edit made it invalid, its former table is restored for that one comparison. Proposed never moves the live player. Compare the raw positions on the clear test floor with actual room contact before attributing a difference to an input. In the other in-scope rooms, steps .30, .31 and .32 are comparison instructions. Previous identifies a baseline setup. Current is the action under examination. Proposed is the follow-up condition. The Observed paragraph alone reports what ran. These rooms do not gain extra dummy controls.','',
    '**Bench and live probes**  '+pins('tutorial-movement-model@82-151 /tests/tutorial-experiments.mjs@34-172 /tests/tutorial-experiments.mjs@174-274 /tests/tutorial-visit.mjs@326-351 /tests/tutorial-visit.mjs@355-415')+'.'
  ];
}

function roomText(l,i,r,notes,room){
  const at=scriptLocation(l),row=r.visit.rows[i],record=notes.get(l.id);
  assert.equal(row.id,l.id);
  const sample=['', '<a id="room-'+l.number+'"></a>', '', '### '+l.number+' · '+l.title,'',
    '**'+(record?.kind??'Deferred')+'**  '+code(l.id)+' · Floor ('+[room.x,room.y,room.z].join(', ')+') · '+at.local+' · '+at.original,''];
  for(const [index,line] of l.script.entries()){
    sample.push('**'+dot(l,index+1)+'**  '+line+'  '+at.refs[index],'');
  }
  sample.push('**Try**  '+l.exercise,'',
    l.id==='play-input'?'**Observed in the room**  Chromium showed 083.03 and restored it after Open Full. The earlier visit covered the other nine lines and both connected rooms.':
    l.id==='play-title'?'**Observed in the room**  On 929e5a9f49e8 the instructor link from Room 083 opened '+row.number+'. Both teaching lines matched the catalog. The registered room still has '+row.links+' connected-room actions.':'**Observed in the room**  Use opened '+row.number+'. '+row.lines+' teaching lines and '+row.links+' connected-room actions matched. '+(row.activity??''), '');
  if(record){
    sample.push('**Implementation**  '+pins(record.paths),'',
      '**Change or compare**  '+record.parameter,'',
      '**Expected**  '+record.expect,'',
      '**Observed**  '+record.observed,'',
      '**Boundary or next check**  '+record.limit,'',...stations(l,r.bench),...piece(r,l),...comparisonSteps(l),...followUp(l));
  }else{
    sample.push('**Scope**  This room remains part of the route. The activity belongs to a deferred app or service. The verified action here is reading the existing script and returning through its links. No component edit, outside-app result or comparison run was recorded. The shared instructor and navigation are implemented at '+pins('/tutorial-panel@126-172 /tutorial-panel@220-264')+'.');
  }
  sample.push('','**Combine with**  '+links(l));
  return sample;
}
export function buildLedger(r){
  const {evidence,totals}=auditProof(r);
  const out=introduction(r,totals);
  const {rooms}=createTutorialMap(EngineLessons).tutorial;
  let wing='';
  for(const [i,l] of catalog.entries()){
    if(l.category!==wing){
      wing=l.category;
      out.push('','## '+EngineLessons.categories.find(c=>c.id===wing).title);
    }
    out.push(...roomText(l,i,r,evidence,rooms[i]));
  }
  assert.deepEqual(Object.keys(comparisons).sort(),catalog.filter(l=>evidence.has(l.id)&&!l.property).map(l=>l.id).sort());
  const fields=new Set(Object.values(control).flat());
  assert.deepEqual([...fields].sort(),r.bench.map(p=>p.id).sort());
  out.push('','## File fingerprints','','Relative links refer to these files in the combined tree. Each fingerprint is the full SHA-256 of the file’s bytes. Preserve the committed line endings. The test environment used Node 24 and the existing fake-indexeddb test dependency. Regenerate the manual after changing a referenced source. Use the existing manifest generator only when runtime sources change.','',
    '~~~sh','node tools/build-map-stream.mjs --check','node tools/tutorial-ledger.mjs --write','node --test tests/tutorial-sequence.test.mjs tests/tutorial-rooms.test.mjs','~~~','',
    'The first command checks the current manifest. If it is stale, use the project’s normal regeneration procedure before rewriting this manual. The default ledger command verifies the saved copy without writing.','',
    '| File | SHA-256 |','| --- | --- |');
  for(const file of ['tools/tutorial-ledger.mjs','tests/tutorial-sequence.test.mjs','tests/command-board-movement.test.mjs',
    'tests/demo-resume.test.mjs','plate/scene-environment.js','plate/demo-network.js','map-stream-version.js','map-stream-manifest.json',
    'map-stream-worker.js','index.html','plate/index.html'])source(file);
  for(const file of [...sources.keys()].sort())out.push('| '+code(file)+' | '+code(sources.get(file).digest)+' |');
  const body=out.map(line=>line.trimEnd()).filter((line,i,a)=>line||a[i-1]).join('\n')+'\n';
  const steps=Array.from(body.matchAll(/^(?:\*\*|\| )(\d{3}\.\d{2})/gm),m=>m[1]);
  assert.deepEqual(steps,[...new Set(steps)].sort(),'A numbered step was reused or moved out of order');
  const guide='The '+steps.length+' numbered entries include '+r.summary.lines+' in-game instructor lines and '+(steps.length-r.summary.lines)+' manual actions and comparisons. Each room states its own evidence boundary.';
  return body.replace('Choose either numbered arrow',guide+'\n\nChoose either numbered arrow');
}
export function verifyLedger(value){
  const stored=readFileSync(output,'utf8');
  if(stored!==value){
    const lines=value.split('\n');
    const n=stored.split('\n').findIndex((s,i)=>s!==lines[i]);
    throw Error('Tutorial ledger stale at line '+(n<0?stored.split('\n').length+1:n+1)+'. Inspect the change, then run node tools/tutorial-ledger.mjs --write.');
  }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const mode=process.argv[2]??'--check';assert(['--check','--write'].includes(mode));
  const result=await runSequence(),content=buildLedger(result);
  if(mode==='--write')writeFileSync(output,content);else verifyLedger(content);
  console.log(JSON.stringify({titleBuild,rooms:result.visit.rooms,ticks:result.walk.steps,...result.summary,
    controls:result.bench.length,results:auditProof(result).totals}));
}
