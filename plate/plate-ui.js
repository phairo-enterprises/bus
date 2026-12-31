import {installerId,installerService,offersInstallers,maxDownloads,requestMaxDownload} from './max-installer-cabinet.js';
import {renderingResources} from './rendering-resources.js';
import {createTraversalScene} from './traversal-scene.js';
import {EngineLessons} from '../tutorial-catalog.js';
import {createPinMapFrame} from './pin-map-frame.js';
import {createDockViews,rearDeckHeight} from './dock-views.js';
import {phonePanelTitle,showPhonePanel,createPhoneDock} from './phone-strawmen.js';
import {eyeHeading,eyeManeuvers} from './avatar-eye.js';
import {hasAvatarHudProjection} from './avatar-hud.js';
import {createPlayTurnClock} from './play-turn-clock.js';
import {openRatLens,ratDevice} from './rat-course/cabinet.js';
import {atAvatarEye,avatarRadius,cameraZoomPercents,followHeightOptions,hasFollowHeight} from './plate-camera.js';
import {minimapPins} from './minimap-pins.js';
import {minimapRotationCommands,openMinimapPinControls} from './minimap-pin-controls.js';
import {createFeatureKeyboard} from './feature-keyboard.js';
import {openCopyEvidenceCommands} from './copy-evidence-commands.js';
import {openGeometryInspection} from './geometry-inspection.js';
import {openCameraBookmarks} from './camera-bookmarks.js';
import {openCarStoreCommands} from './car-store-commands.js';
import {openWaitRoomCommands} from './wait-room-commands.js';
import {openSimpleTextMe} from './textme-simple-commands.js';
import {createVoidConsoleSurface} from './void-console-surface.js';
import {workRecordApps} from './work-record-commands.js';
import {openDevelopmentCommands} from './development-commands.js';
import {openPassAppCommands} from './pass-app-commands.js';
import {openAndroidRecorder} from './android-recorder.js';
import {showAndroidWorld} from './android-world.js';
import {plateFloorAt} from './tectonic-plates.js';
import {createTutorialCaptions} from './tutorial-scene.js';
import {EngineLessonPanel} from '../tutorial-panel.js';
import {TUTORIAL_ID,TUTORIAL_GATE,createTutorialMap,tutorialRoomAt,tutorialJunctionAt,atTutorialExit} from './tutorial-rooms.js';
import {arcadeLookOptions,getArcadeLook,setArcadeLook} from './arcade-look.js';
import {arcadeColors} from './arcade-palette.js';
import {cabinetDetails,cabinetDetail,setCabinetDetail} from './cabinet-shell.js';
import {OBJECT_LOD_KEY,lodDistance,reloadLodDistances,setLodDistance} from './object-lod.js';
import {syncCityGeometry} from './community-drift.js';
import {loadTerrainTemplates,hasTerrainTemplate} from './courtyard-stream.js';
import {createPlateGame, PLATE_DEVICES, MOVEMENT_COMPONENTS} from './plate-runtime.js?v=void-20261202-1';
import {captureComparison} from './frame-comparison.js';
import {openFrameComparison} from './frame-comparison-commands.js';
import {sceneEnvironment} from './scene-environment.js';
import {createTurnRendering} from './turn-rendering.js';
import {createPlateRenderer} from './plate-render.js?v=void-20261202-1';
import {graphicsTiers,currentGraphicsTier,applyGraphicsTier,gpuChoices,gpuPreference,saveGpuPreference,playingRelease} from './graphics-settings.js';
import {graphicsEdition,setGraphicsEdition} from './graphics-edition.js';
import {lightingMode,lightingModes,setLightingMode,bouncePaletteSize,setBouncePaletteSize,maxBounceColors} from './bounce-lighting.js';
import {createFallbackRenderer} from './render-fallback.js?v=void-20261202-1';
import {createCardTable} from './card-table.js';
import {courtyardTourView} from './card-tour-view.js';
import {createReviveOptics,createScopeControls} from './revive-optics.js';
import {courtyardCadence} from './courtyard-cadence.js';
import {court} from './arcade-court.js';
import {createWorkshop,createPieceLibrary,composeWorkshop,workshopKey} from './plate-workshop.js';
import {createWorkshopBuilds} from './workshop-build.js';
import {openWorkshopCommands} from './workshop-commands.js';
import {createWorkshopPanel} from './workshop-panel.js';
import {withWorkshopLock} from './workshop-revisions.js';
import {budgetFields,budgetLimits,setBudgetLimits,chargeFrame,budgetPressure,playBudget} from './play-budget.js';
import {beginPlateBodyBudget,plateBodyTotals} from './plate-body-budget.js';
import {museumRelocationPanel} from './museum-relocation-panel.js';
import {editorNetwork} from './editor-network.js';
import {createFocusedGamepadReader,sampleStandardGamepad} from './gamepad-input.js';
import {cabinetExhibit,exhibitGate,freezeCabinetScreens,setExhibitDestination} from './cabinet-exhibit.js';
import {MAP_CATALOG as PLATE_MAPS,loadCourse,canPrefetchCourse} from './map-stream.js';
import {sharedJungleWorld} from './shared-jungle-world.js';
import {occupiesStartingBlock} from './jungle-lineup.js';
import {WORLD_PLACES} from './world-landmarks.js?v=void-20261202-1';
import {creatorCourses,creatorLocation,hollowDoorways} from './creator-atlas.js';
import {openBonusMap} from './bonus-map-panel.js';
import {bonusRoute} from './bonus-route.js';
import {atBonusEntrance} from './bonus-gallery.js';
import {BONUS_MAPS} from './bonus-maps.js';
import {courseInventory,runtimeCoursePlacements} from './course-inventory.js';
import {WORLD_ACTIVITY_MAPS,RAT_RACE_GATES} from './activities-world.js?v=local-world-20261202-2';
import {getLightExchange,holdLightingTraffic} from './light-exchange.js';
import {unitsPerMetre as surveyUnit} from './community-geometry.js';
import {createChatPanel,createSpeechOverlay} from './world-chat-panel.js';
import {createWaitRoomOverlay} from './wait-room-panel.js';
import {createTextNavigation} from './text-navigation.js';
import {createWorldSessionPanel} from './world-session-panel.js?v=courtyard-20261202-1';
import {strawmanPanel} from './strawman-panel.js';
import {createCompanionPanel} from './vtuber-stage.js';
import {raceSpectatorPanel,localRaceSnapshot} from './race-spectator-panel.js';
import {entryDestinations,entryName,entryNameHint,openGameEntry,sameGuest} from './game-entry.js';
import {openBotMenu} from './bot-play-commands.js';
import {guestDisplayName,readGuestName as readWorldGuestName,writeGuestName} from './online-profile.js?v=courtyard-20261202-1';
import {createWorldPlay} from './world-play.js?v=void-20261202-1';
import {restaurantSections} from './restaurant-sections.js';
import {nearestRestaurant} from './restaurant-scene.js';
import {createRestaurantOrders} from './restaurant-orders.js';
import {createFoodCustodyPanel} from './food-custody-panel.js';
import {createDrivingSession, liveMotionReading} from './comma-trail-session.js';
import {attachCommaInput,isCommaLocalOrigin,COMMA_DIRECT_ORIGIN} from './comma-input.js';
import {watchLiveCar,carShortcut,carSignalText,directCarGuidance,phoneGhost} from './live-car.js';
import {createCarVisit} from './driving-avatars.js';
import {discoverPairedCar} from './pass-app-connection.js';
import {createRouteImportPanel} from './route-import-panel.js';
import {createWorldSandbox,sandboxPanel} from './world-sandbox.js';
import {createLocalDemoSave,localPlayerKey} from './local-demo-save.js';
import {housingPanel} from './housing-view.js';
import {localPlayChoices,localPlayPanel} from './local-play-panel.js';
import {createRaceRecords} from './race-records.js';
import {componentTraversals,createMovementLibrary,loadMovementFile} from './component-traversal.js';
import {createRunnerBoard,trialCategory} from './runner-board.js';
import {createRunnerDesk,sharedRunnerPanel} from './runner-panel.js';
import {createSpiralPortals} from './spiral-portals.js';
import {spiralPanel,spiralMarker} from './spiral-panel.js';
import {openSpiralChallenges} from './spiral-challenges.js';
import {ARCHITECT_GATES} from './digital-portals.js';
import {createPortalOverlay,createLocalPortalWalk,portalPanel} from './portal-panel.js';
import {createSnapshotPanel,selectedScene} from '../world/scene-snapshots.js?v=local-world-20261202-2';
import {FAR_RESOLUTIONS,WORLD_RASTER_MODES,worldRasterMode,CENTER_RESOLUTIONS,centerRasterMode,OUTLINE_MODES,outlineMode} from './plate-display.js';
import {changeRendering,refreshRendering,renderingSaveControls} from './rendering-preferences.js';
import {renderingProfileControls,effectiveRenderingLabel} from './rendering-profiles.js';
import {createHollowSoulScene,hollowExplorationPeers,hollowResidentScreen,isNativeCampaign} from './hollow-soul-scene.js?v=void-20261202-1';
import {appendHollowSoulState,appendHollowSoulJournalArt} from './hollow-soul-evidence.js';
import {createEditionConnection,isLocalEdition,localCampaignEditions} from './hollow-soul-local.js';
import {createCabinetPreview} from './cabinet-preview.js';
import {createScreenFeeds} from './plate-screen-feeds.js?v=void-20261202-1';
import {createProgramFeed} from './program-feed.js';
import {saveWorldHost,currentWorldHost,worldInvitationUrl,invitedWorldHost,clearWorldInvitation} from './spacetime-world.js?v=void-20261202-1';
import {transactionPanel} from './transaction-panel.js';
import {creatorCurrencyPanel} from './creator-currency-panel.js';
import {openGameMuseum} from './game-museum.js';
import {cataloguedCityWorks,openOutsideWorks} from './outside-works-panel.js';
import {museumAssessmentPanel,outsideAssessmentTerm} from './museum-assessments.js';
import {atNewsroomTable,createNewsroomControls,newsroomId,newsroomInspection} from './newsroom-controls.js';
import {bindPanelBackdrop} from './panel-backdrop.js';
import {museumComparisonsPanel} from './museum-comparisons.js';
import {createAxiomCommands} from './axiom-commands.js';
import {createAxiomPanel} from './axiom-panel.js';
import {createLocalAxiom} from './axiom-local.js';
import {readCityExamples} from './gauge-city-roster.js';
import {outsideNewsEdition} from '../axiom-gauge/works-news.js';
import {reviewableWorkshopGames} from './workshop-city-games.js';
import {createCityAttention} from './city-attention.js';
import {createCityArchivePanel} from './city-example-archive.js';
import {activateAxiomWorld,setAxiomWorldPage,axiomWorldArrival} from './axiom-world.js';
import {arrivalBank,atArrival,withArrivalBank,loadInspection} from './arrival-cabinets.js';
import {districtServiceAt} from './district-service.js';
import {ZERO_CAST} from './zero-cast.js';
import {createLookLock} from './look-lock.js';
import {bindDialogBack,createDialogCommandSearch} from './dialog-command-search.js';
import {globPersonalBest,keepGlobSet,latestGlobSets} from './gravy-history.js';

const $ = id => document.getElementById(id);
const root = $('plate'), canvas = $('scene'), panel = $('panel'), panelBody = $('panel-body');
let touchDeck=null;
const hubId = 'backup-strats';
const integrated = document.body.classList.contains('single-shell');
const shellActive = () => !integrated || (!root.hidden && document.body.classList.contains('playing') &&
  !document.body.classList.contains('paused'));
const params = new URLSearchParams(location.search);
const program = params.get('view') === 'program';
const publicEntry=integrated && !program && root.publicEntry===true;
let choosingEntry=false;
const voidConsole=createVoidConsoleSurface(root,canvas);
// Recover only the stamped scripts from this entry. A partial load must
// never switch input layout or open a second set of keyboard preferences.
async function requireCommandBoard() {
  for(const [path,ready] of [
    ['/qwerty-presentation.js',()=>window.MAXKeyboardLayout?.rows],
    ['/command-layout.js',()=>window.MAXControlLayout],
    ['/command-board.js',()=>window.MAXCommandBoard?.create],
    ['/plate/plate-touch.js',()=>window.MAXTouchDeck?.keyboard]
  ]){
    if(ready())continue;
    const source=Array.from(document.scripts).find(script=>{
      if(!script.src)return false;
      const url=new URL(script.src);
      return url.origin===location.origin && url.pathname===path;
    });
    if(!source)throw new Error('Missing entry script '+path);
    await new Promise((resolve,reject)=>{
      const retry=document.createElement('script');
      retry.onload=resolve;
      retry.onerror=()=>reject(new Error('Unavailable entry script '+path));
      retry.src=source.src;
      document.head.append(retry);
    });
    if(!ready())throw new Error('Incomplete entry script '+path);
  }
}
if(!program)await requireCommandBoard();
const demoSave=program?null:createLocalDemoSave(window);
// Restore local progress before the resident register, economy or story slots read
// their initial state. A normal web visit can start entirely on the device.
await demoSave?.initialize();
const commandBoard = !program && window.MAXCommandBoard;
let extraViewVisible=true,statusVisible=true;
const tutorialMap=createTutorialMap(EngineLessons);
const maps = [...PLATE_MAPS,...WORLD_ACTIVITY_MAPS,tutorialMap,...BONUS_MAPS,...componentTraversals];
const knownMaps = new Map(maps.map(map => [map.id, map]));
const devices = new Map(PLATE_DEVICES.map(device => [device.id, device]));
const installerStation=PLATE_DEVICES.find(offersInstallers);
const cabinetDestinations=installerStation?[...PLATE_DEVICES,installerService]:PLATE_DEVICES;
const slotColors = {Blue:'#8cb7ff', Teal:'#71dbcf', Magenta:'#f893d6'};
const preferenceKey = 'max-level-madness.plate.v1';
function readPreferences(forSave=false){
  const raw=localStorage.getItem(preferenceKey);
  if(raw===null)return {files:{}};
  const saved=JSON.parse(raw);
  if(!saved || typeof saved!=='object' || Array.isArray(saved))
    throw Error('Unreadable story preferences.');
  if(!saved.files || typeof saved.files!=='object' || Array.isArray(saved.files)){
    if(forSave && 'files' in saved)throw Error('Unreadable story files.');
    saved.files={};
  }
  return saved;
}
let preferences,refreshFileOptions;
try { preferences=readPreferences(); } catch { preferences={files:{}}; }

// Other open windows share the key. Overlay only unsaved local changes,
// leaving unrelated files, preferences and unknown fields in storage intact.
const pendingFields=new Set(),pendingFiles=new Map();
function mergedPreferences(){
  const latest=readPreferences(true);
  for(const key of pendingFields)latest[key]=preferences[key];
  for(const [file,edit] of pendingFiles){
    // Local play can start while reads fail. Only advance the checkpoint
    // actually opened, or an unconfirmed write from the same play session.
    if(preferences.files[file]!==edit.slot)continue;
    const saved=latest.files[file],text=JSON.stringify(saved);
    if(saved!==undefined && (!saved || typeof saved!=='object' || Array.isArray(saved)))continue;
    if(text!==edit.before && text!==edit.written)continue;
    edit.before=text;
    latest.files[file]=edit.slot;
  }
  return latest;
}
function save(key,file,previous){
  if(key==='files'){
    let edit=pendingFiles.get(file);
    if(!edit || edit.slot!==previous){
      edit={before:JSON.stringify(previous),written:null};
      pendingFiles.set(file,edit);
    }
    edit.slot=preferences.files[file];
    // A second window can return to the exact same map, cast and equipment
    // after accepting a pending change. Distinguish that later checkpoint
    // per color, without rewriting old files on selection or device changes.
    const revision=previous?.checkpointRevision??0;
    if(Number.isSafeInteger(revision) && revision>=0 && revision<Number.MAX_SAFE_INTEGER)
      edit.slot.checkpointRevision=revision+1;
  }else pendingFields.add(key);
  let latest;
  try {
    latest=mergedPreferences();
    const raw=JSON.stringify(latest);
    localStorage.setItem(preferenceKey,raw);
    // Readback can fail even after a successful write.
    for(const [file,edit] of pendingFiles){
      if(latest.files[file]===edit.slot)edit.written=JSON.stringify(edit.slot);
    }
    if(localStorage.getItem(preferenceKey)===raw){
      pendingFields.clear();
      pendingFiles.clear();
    }
  } catch {} // Keep playing locally and retry unconfirmed changes on the next save.
  return latest;
}
function syncWorldPointer(){
  root.classList.toggle('hide-world-pointer',preferences.hideWorldPointer===true);
}
syncWorldPointer();
let raceStorage;
try {raceStorage=window.localStorage;} catch {}
const raceRecords=createRaceRecords(raceStorage);
const movementLibrary=createMovementLibrary(raceStorage);
let runnerDatabase;try{runnerDatabase=window.indexedDB;}catch{}
const runnerBoard=createRunnerBoard(runnerDatabase);
const runnerName=()=>guestDisplayName(preferences.runnerName) || readWorldGuestName() || 'Runner';
const spiralPortals=createSpiralPortals(raceStorage,raceRecords,({ticks,newPortal,sessionOnly})=>
  toast('Dev Spiral · '+raceTime(ticks)+(newPortal?' · Second point portal earned.':'')+(sessionOnly?' · Session only':' · Saved on device')));
const formatDevice = device => device.category ?? (device.slot === null ? 'Card game' : 'Subgame ' + device.slot);
const deviceName = device => device.slot === null && !device.category
  ? device.name + (device.kind === 'handheld' ? ' Pocket' : ' Cards') : device.name;
const tex = (tag, value, className='') => {
  const element = document.createElement(tag);
  element.textContent = value;
  if (className) element.className = className;
  return element;
};
const buttonActions=new WeakMap();
function button(label, action, className='panel-option') {
  const element = tex('button', label, className);
  element.type = 'button';
  element.addEventListener('click', action);
  buttonActions.set(element,action);
  return element;
}
function link(label, href) {
  const element = tex('a', label, 'panel-link');
  element.href = href;
  return element;
}
function list(...items) {
  const wrapper = document.createElement('div');
  wrapper.className = 'menu-list';
  wrapper.append(...items);
  return wrapper;
}
function makeSelect(label, items, value) {
  const wrapper = document.createElement('label');
  wrapper.className = 'field-label';
  wrapper.textContent = label;
  const select = document.createElement('select');
  select.setAttribute('aria-label',label);
  for (const [id, name] of items) select.add(new Option(name, id));
  if ([...select.options].some(option => option.value === value)) select.value = value;
  wrapper.append(select);
  return [wrapper, select];
}
let dialogSearch;
let toastTimer, currentDialog = '', screenTarget = '', refreshScreenOptions, refreshLinkOptions;
let panelJumpButton = null, activeFile = null, globPracticeFile = null, lastNotice = '', previousHud = '';
let museumPushPending=false;
async function pushNearbyMuseum(){
  if(museumPushPending)return;
  museumPushPending=true;
  try{await world.pushFacingMuseum();toast('Pushing the museum plate forward.');}
  catch(error){toast(error.message);}
  finally{museumPushPending=false;}
}
const pushMuseumButton=button('Push museum plate',pushNearbyMuseum,'action');
pushMuseumButton.hidden=true;
$('use').after(pushMuseumButton);
let broadcast, monitorState = null, receivedAt = 0;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let ratLens=null;
const rendererOptions = {
  hudRoot:root,
  lookStrip:$('map-look'),
  onFrameVertices:chargeFrame,
  zoomControl:{
    read:()=>ratLens?.zoom??scopeControls.read(),
    set(value){
      if(ratLens){
        ratLens.scroll(Math.sign(value-ratLens.zoom),value);
        touchDeck?.refresh();loadoutRepaint=true;
        return;
      }
      scopeControls.set(value);
    }
  },
  orbitCar:(dx,dy)=>game.driving.orbitCamera(dx,dy),
  controlsRacer:activeRatPlayer,
  cameraSmoothing:()=>preferences.cameraSmoothing===true,
  mouseTurn:()=>[2,3].includes(preferences.mouseTurn)?preferences.mouseTurn:1,
  eyeBasis:()=>game.eyeBasis(),
  turnAvatar:(dx,dy,bank)=>ratLens?.turn(dx,dy,bank) || !program && !raceSpectator && !isHollowSoul() && game.turnAvatar(dx,dy,bank),
  onCabinet:pickCabinet,
  onLandmark:pickLandmark,
  onScreen:openScreens,
  canControl:() => shellActive() && !panel.open && !controlsBlocked()
};
const gpuRenderer=createPlateRenderer(canvas,rendererOptions);
const renderer = gpuRenderer ?? createFallbackRenderer(canvas, rendererOptions);
const dockViews=createDockViews(surface=>createFallbackRenderer(surface,{canControl:()=>false,transientView:'first'}));
const reviveOptics=renderer && createReviveOptics(renderer.frameSource(),sensor=>createFallbackRenderer(sensor,{canControl:()=>false}));
const scopeControls=renderer && createScopeControls(renderer,reviveOptics,()=>{
  ObservationMap.moved();
  renderer.setCinematic(false);
  switchPlateView('first');
},refreshMapPresentation,scopeAvailable);
let residentScreen=null;
function cabinetDestination(id){
  if(id==='hollow-soul'){
    residentScreen=hollowResidentScreen(sandbox?.visiblePopulation.hollowVisits()??[],residentScreen);
    if(residentScreen)return residentScreen.map.id+'/residents';
    const view=hollowScene.cabinetView();
    return view.map.id+'/'+(view.tick??'entrance');
  }
  if(id==='subgame-2')return 'rat-001';
  if(id!=='subgame-0')return null;
  const saved=knownMaps.get(preferences.files[preferences.file??'Blue']?.map);
  return saved?.campaign==='Subgame Zero'?saved.id:'safeside-jungle';
}
const cabinetPreview=createCabinetPreview(document,cabinetDestination,async id=>{
  if(id.endsWith('/residents'))return {map:residentScreen.map,livePeers:()=>residentScreen?.peers??[]};
  if(id.startsWith('hollow-soul:'))return hollowScene.cabinetView();
  return {map:await game.prepareMap(id)};
});
const screenFeeds = createScreenFeeds(document, id => {
  if (currentDialog === 'screens') refreshScreenOptions?.();
  toast(id ? deviceName(devices.get(id)) + ' capture ended.' : 'The shared capture ended.');
},cabinetPreview);
const runnerDesk=createRunnerDesk({board:runnerBoard,feeds:screenFeeds,readName:runnerName,
  saveName:name=>{if(preferences.runnerName!==name){preferences.runnerName=name;save('runnerName');}},
  capture:navigator.mediaDevices?.getDisplayMedia?()=>navigator.mediaDevices.getDisplayMedia({video:true,audio:false}):null});
function openRunnerBoard(){openDialog('runner-board','Runner profile',runnerDesk.panel());}
if (!renderer) {
  if (!integrated) $('titlecard').replaceChildren(tex('p','3D rendering could not start on this device.'));
  throw new Error('3D rendering could not start on this device.');
}
let world;
const newsroom=createNewsroomControls({doc:document,readPlaces:()=>world.places,readSupport:id=>world.placeSupport(id),
  readReaders:()=>world.newsReaders(),
  refreshExamples:scheduleCityExamples,
  openOutside:id=>openOutsideCatalog(id,()=>pickLandmark(newsroomId),true),
  readFeed(){
    const {mode,holdScene}=world.status();
    if(mode==='interrupted'||holdScene)return 'held';
    if(mode==='joining'||(mode==='live'&&!world.plateScope))return 'waiting';
    return mode==='live'?'shared':'local';
  }});
let raceSpectator=null;
const sandbox=program?null:createWorldSandbox(window,{localActors:false});
let orderStorage;
try{orderStorage=window.sessionStorage;}catch{}
const restaurantOrders=createRestaurantOrders(orderStorage);
const sections=()=>restaurantSections(world.places);
function atRestaurant(){
  const state=game.getState();
  return state.mapId===hubId && state.mode==='play' && !world.watching
    ? nearestRestaurant(sections(),state.actor) : null;
}
const workshop=createWorkshop({storage:localStorage,library:createPieceLibrary(PLATE_DEVICES,globalThis.THREE)});
let editorPanel=null,editorRequest=0,editorParts=[],editorSerial=workshopKey('[]');
const editorBuilds=createWorkshopBuilds({
  T:globalThis.THREE,devices:PLATE_DEVICES,doc:document,
  views:()=>1+Number(dockViews.hasSensor)+Number(Boolean(reviveOptics?.hasSensor)),
  hasTerrain:hasTerrainTemplate,loadTerrain:loadTerrainTemplates,error:message=>toast(message),
  install(parts,serial){
    const previous=editorParts,previousSerial=editorSerial;
    editorParts=parts;editorSerial=serial;
    try{
      if(!world?.setCommunityParts(parts))game.refreshWorldLayout();
    }catch(error){
      editorParts=previous;editorSerial=previousSerial;
      if(!world?.setCommunityParts(previous))game.refreshWorldLayout();
      throw error;
    }
  },
  // A rename can change a candidate's display title without changing geometry.
  settled(){if(world)scheduleCityExamples();}
});
function refreshWorkshopWorld(){
  editorBuilds.replace(workshop.projected());
}
async function readWorkshopNetwork(){
  const serial=++editorRequest;
  const snapshot=editorNetwork.connected?await editorNetwork.read():null;
  function applySnapshot(){
    if(serial!==editorRequest)return;
    workshop.replaceRemote(snapshot);refreshWorkshopWorld();
    if(editorPanel?.isConnected && panel.open)editorPanel.refresh();
  }
  if(!snapshot)return applySnapshot();
  await withWorkshopLock(applySnapshot);
}
function backgroundWorkshopRead(){
  // Drop data from a departed host before awaiting the next catalog.
  if(!editorNetwork.connected){void readWorkshopNetwork();return;}
  void readWorkshopNetwork().catch(()=>{});
}
globalThis.addEventListener('max-editor-library-change',backgroundWorkshopRead);
function openWorkshop(){
  if(world.savedEnvironment && commandBoard){
    if(panel.open)closeDialog();
    const ctx=startFeature('Saved workshop');
    ctx.releaseInputs?.();
    ctx.show({id:'saved-workshop',title:'Saved workshop',back:ctx.back,
      description:'The courtyard displays the saved scene. Opening device drafts switches the courtyard to local workshop geometry. The saved file stays intact.',
      items:[{id:'device',label:'Open device drafts',run:()=>{world.useDeviceWorkshop();openWorkshop();}},
        {id:'back',label:'Keep saved geometry',run:ctx.back}]});
    return;
  }
  try{if(workshop.reload())refreshWorkshopWorld();}catch(error){toast(error.message);}
  if(!commandBoard)return openAdvancedWorkshop();
  if(panel.open)closeDialog();
  function changeWorkshopView(apply){
    const state=world.view(game.getState());
    if(!renderer || state.mapId!==hubId || state.mode!=='play' || world.watching ||
       !game.driving.manual || world.savedEnvironment || program || raceSpectator ||
       state.actor.eyeManeuver || courtyardTour?.active || newsroom.expanded || savedSceneHolds.size)
      throw Error('Return to the live courtyard camera first.');
    apply();
    releaseInputs();
    touchDeck?.refresh();
  }
  openWorkshopCommands({...startFeature('Tectonic plate editor'),releaseInputs},{workshop,actor:()=>game.getState().actor,
    frameSelection:({min,max})=>changeWorkshopView(()=>{
      // Authoring height is measured above the courtyard floor.
      const point=([x,height,z])=>[x,height-court.floor,z];
      renderer.frameSelection({min:point(min),max:point(max)});
    }),
    restoreSelectionView:()=>changeWorkshopView(()=>renderer.restoreSelectionView()),
    changed:refreshWorkshopWorld,advanced:openAdvancedWorkshop,lock:withWorkshopLock});
  backgroundWorkshopRead();
}
function openAdvancedWorkshop(){
  editorPanel=createWorkshopPanel(workshop,{actor:()=>game.getState().actor,changed:refreshWorkshopWorld,
    network:editorNetwork,refresh:readWorkshopNetwork});
  editorPanel.prepend(museumRelocationPanel(world));
  if(extraViewVisible)editorPanel.append(button('Minimap pins',()=>openPinControls(openWorkshop)));
  openDialog('plate-editor','Tectonic plate editor',editorPanel);
  backgroundWorkshopRead();
}
const game = createPlateGame(canvas, {
  // Fresh local free roam uses the continuous stock Gravy plan. Shared
  // authority, saved playback and private flight stay on their registered
  // component until those paths explicitly admit the new proof identity.
  continuousWorldDrive:()=>Boolean(world && !world.live() && !world.watching && !world.savedEnvironment && !world.recorder.privateFlight),
  phoneGait:()=>phoneVisit.entered && phoneVisit.phone?.active && !panel.open && !controlsBlocked() && shellActive() && !document.hidden &&
    !world.live() && !world.watching && !world.savedEnvironment && !world.recorder.frozen &&
    !world.recorder.privateFlight && !savedSceneHolds.size && !game.ratLens && !freeFlight() &&
    phoneVisit.phone?.mode(),
  onCopyEvidenceRequired(gameId, message, retryEntry) {
    if (touchDeck && shellActive()) openCopyEvidence(gameId, retryEntry);
    toast(message);
  },
  monkeyUnlocked:preferences.monkeyBall===true,
  onMonkeyUnlock(){preferences.monkeyBall=true;save('monkeyBall');toast('Monkey Ball unlocked');},
  readNetworkPressure:now=>{
    const pressure=world?.networkPressure(now);
    if(pressure)holdLightingTraffic(now);
    return pressure;
  },
  readBudgetPressure:budgetPressure,
  peerTurns:()=>world?.peerSession.turns,
  peerPredictions:draft=>world?.peerPredictions(draft),
  captureTurnWire:draft=>world?.captureTurnWire(draft),
  onTurnPlayback:turn=>world?.admitTurnWire(turn),
  raceRecords,spiralPortals,drivingPreferences:preferences.driving,
  onMovementPickup(id){
    const saved=movementLibrary.install(id);
    toast(MOVEMENT_COMPONENTS[id].name+(saved?' added to the movement library.':' available for this session only.'));
  },
  onChange(state){
    // Switch input ownership with the map, before its first rendered frame.
    if(renderer.selectCameraMap(state.map)){
      releaseInputs();
      touchDeck?.refresh();
    }
  },
  composeWorldLayout:base=>composeWorkshop(base,editorParts,workshop.library,PLATE_DEVICES,editorSerial),
  stepSandbox:sandbox?.step,
  isHaulingFurniture:map=>map.id===hubId && sandbox?.housing.canHaul(),
  onFurnitureStep:sample=>sandbox.housing.haulStep(sample),
  maps,loadMap:loadCourse,canPrefetchCourse,sharedJungleGround:sharedJungleWorld,
  externalDriver:map => world?.drives(map),
  onGlobBegin:(id,level)=>world?.beginGlobRun(id,level),
  onGlobTrial:result=>{void recordGlobSet(result);},
  cameraBasis: (mapId,arrival) => renderer.movementBasis(mapId,arrival),
  onDevice:openDevice,
  onBonusComplete({notice}){
    openDialog('bonus-ending',bonusRoute.title,tex('p',notice),button('Back to the Dev Spiral',closeDialog));
  },
  onTagPad(members,active){
    const choices=members.map(id=>button(ZERO_CAST[id].name,()=>{
      game.tagMember(id);closeDialog();
    },id===active?'start':''));
    const carry=button('Carry Tag Pad',()=>{game.moveTag();closeDialog();});
    openDialog('zero-tag','Tag Pad',tex('p',ZERO_CAST[active].name),list(...choices,carry));
  },
  onStoryCast(map,cast,abilities){if(activeFile)saveStory(map,abilities,cast);},
  onEquipment(equipment){
    if(!activeFile)return;
    const slot=preferences.files[activeFile];
    preferences.files[activeFile]={...slot,equipment};
    save('files',activeFile,slot);
  },
  onAbility(map, abilities) {
    if (activeFile) saveStory(map, abilities);
  },
  onExit(mapId, result) {
    if (!result?.ticks) return;
    if(result.component && result.ranked){
      void runnerBoard.submit({id:crypto.randomUUID(),name:runnerName(),category:trialCategory(mapId,result.component),
        microseconds:Math.round(result.ticks*1e6/120),source:'traversal'}).then(run=>{
        toast(MOVEMENT_COMPONENTS[result.component].name+' · '+raceTime(result.ticks)+(run.bonus?' · New device record ★ · +1 board credit':''));
      }).catch(error=>toast('Runner profile · '+error.message));
    }
    const best = result.bestTicks ? ' / Best ' + raceTime(result.bestTicks) : '';
    const place=result.place?' · Place '+result.place+(result.place===1?' · Level Three':''):'';
    toast((knownMaps.get(mapId)?.name || 'Course') + ' / ' + raceTime(result.ticks) + place + best);
  },
  onSecret() {
    preferences.unlocked = true;
    save('unlocked');
    toast('Secret found. World’s Fastest is open on the plate.');
  }
});
// This plate owns its optional input destination. Standalone plates keep
// their normal input and paint lifecycle. Never serialize a lens or its world.
Object.defineProperty(game,'ratLens',{get:()=>ratLens});
refreshWorkshopWorld();
world=createWorldPlay(game,renderer.movementBasis,toast,window,sandbox,()=>
  isHollowSoul() ? {hubPeers:false} :
    {lens:reviveOptics?.peerLens,range:renderer.fields.farStartMetres()},
    {packages:()=>workshop.projectedPackages(),pins:minimapPins});
world.setCommunityParts(editorParts);
const deviceGauge=createLocalAxiom(window);
const deviceGaugeScope=Symbol('device gauge');
const callGauge=async packet=>{
  if(!world.live())return deviceGauge(packet);
  const origin=world.plateScope,result=await world.axiomGauge(packet);
  if(origin===world.plateScope && !['summary','inspect','history','evidence'].includes(packet.type))scheduleCityExamples();
  return result;
};
const gaugeScope=()=>world.live()?world.plateScope:deviceGaugeScope;
const cityAttention=createCityAttention({browser:window,getScope:()=>world.live()?world.plateScope:null,
  callShared:packet=>world.axiomGauge(packet)});
function rememberExample(place,map){
  if(!place.exampleDestination)return;
  void world.cityArchive.remember(place,map).catch(()=>toast('This compilation could not be archived on this device.'));
}
function archivePanel(){
  return createCityArchivePanel(world.cityArchive,(record,visitId)=>world.restoreCityExample(record,visitId),()=>world.canRestoreCityExample());
}
const savedSceneHolds=new Set();
let cityRequest=0,cityTimer,cityRefreshPending=false;
function citySource(){
  const status=world.status();
  return program || world.savedEnvironment || status.holdScene || ['interrupted','joining'].includes(status.mode)?null:world.plateScope;
}
function workshopCandidates(){
  if(!citySource())return [];
  const source=world.live()?(editorNetwork.connected?'shared':null):'device';
  return reviewableWorkshopGames(game.getState().map,workshop.documents,source);
}
function scheduleCityExamples(){
  const request=++cityRequest;
  clearTimeout(cityTimer);
  cityRefreshPending=Boolean(citySource());
  if(!cityRefreshPending || savedSceneHolds.size)return;
  cityTimer=setTimeout(async()=>{
    try{
      const scope=citySource(),origin=gaugeScope();
      if(request!==cityRequest || !scope || game.getState().mapId!==hubId)return;
      const valid=()=>request===cityRequest && citySource()===scope && gaugeScope()===origin;
      const call=packet=>{
        if(!valid())throw Error('City catalogue changed.');
        return callGauge(packet);
      };
      const rows=await readCityExamples({call,getScope:gaugeScope,communityGames:workshopCandidates(),
        outsideEdition:outsideNewsEdition(),readAttention:ids=>cityAttention.read(ids)});
      if(!valid())return;
      if(world.setCityExamples(rows,scope) && panel.open){
        if(currentDialog==='world')renderWorldMenu();
        if(currentDialog==='inactive-compilations')openInactiveCompilations();
        if(currentDialog==='outside-works')panelBody.firstElementChild?.refreshPlacement?.();
      }
    }catch{ /* Keep the last complete selection in this world until the next catalogue change. */ }
    finally{if(request===cityRequest)cityRefreshPending=false;}
  },75);
}
globalThis.addEventListener('max-city-catalog-change',scheduleCityExamples);
cityAttention.onChange(scheduleCityExamples);
globalThis.addEventListener('max-city-example-play',event=>{
  const {id,destination,receiptId}=event.detail;
  void cityAttention.visit(id,destination,receiptId).catch(()=>toast('Compilation entered. Its usage receipt could not be saved.'));
});
const gauge=(commandBoard?createAxiomCommands:createAxiomPanel)({
  begin:()=>{
    if(panel.open)closeDialog();
    return startFeature('Axiom Gauge');
  },
  getHost:currentWorldHost,
  call:callGauge, getScope:gaugeScope, reviewableGames:workshopCandidates,
  setBoard:setAxiomWorldPage,
  open:content=>openDialog('axiom-gauge','Axiom Gauge',content),
  returnToWorld:()=>{
    closeDialog();
    if(!world.live() && localCourtyard(game.getState(),world.status())){
      takeControl();
      game.placeActor(axiomWorldArrival,{arrival:true});
    }else toast('Follow East Street to the newsroom. Axiom Gauge is in the hall beyond the table.');
  }
});
deviceGauge.onChange(()=>{if(!program && !world.live()){void gauge.refresh();scheduleCityExamples();}});
scheduleCityExamples();
const renderTutorialCaptions=createTutorialCaptions(root);
const renderSpiralMarker=spiralMarker(root,openSpiralBoards);
const renderPortalNetwork=createPortalOverlay(root,canvas),localPortalWalk=createLocalPortalWalk(game,toast);
const renderSpeech=createSpeechOverlay(root);
const renderWaitRooms=createWaitRoomOverlay(root,openChat,{keyboardOnly:Boolean(commandBoard)});
let nearbyRoom=null;
const lookLock=createLookLock(canvas,{
  canLook:()=>Boolean(renderer) && rendererOptions.canControl(),
  look:(dx,dy,body)=>renderer.orbit(dx*rendererOptions.mouseTurn(),dy,body),
  notice:toast
});
function scopeAvailable(){
  return Boolean(renderer) && game.getState().mode==='play' && !raceSpectator && !isHollowSoul();
}
function toggleScope(){
  if(!reviveOptics)return;
  scopeControls.enable(!reviveOptics.enabled);
  canvas.focus({preventScroll:true});
}
let textView=null;
function textViewActive(){
  return Boolean(root.dataset.textMeActive==='true' || touchDeck?.pageId?.startsWith('textme-simple') || touchDeck?.editingField?.getAttribute?.('aria-label')?.startsWith('TextMe '));
}
function leaveTextWorld(){
  if(!textView)return;
  textView.close();textView=null;
  panel.classList.remove('text-world-dialog');
}
function openTextWorld(){
  if(program || textViewActive())return;
  if(!commandBoard)return;
  if(panel.open)closeDialog();
  root.dataset.textMeActive='true';
  openSimpleTextMe(startFeature('TextMe'),{records:()=>launchRecordApp('textme','TextMe records')});
}
function openChat(roomId=null){
  if(program)return;
  if(isHollowSoul()){openTextWorld();return;}
  const room=typeof roomId==='string'?roomId:null;
  if(commandBoard){
    if(panel.open)closeDialog();
    openWaitRoomCommands(startFeature('Wait 4 Me'),room);
    return;
  }
  openDialog('spatial-chat','Wait 4 Me · Nearby chat',button('TextMe',openTextWorld),createChatPanel(world,room));
  if(!room)panelBody.querySelector('form:not([hidden]) textarea')?.focus({preventScroll:true});
}
backgroundWorkshopRead();
function saveStory(map, abilities,cast=game.storyCast()) {
  const slot = preferences.files[activeFile];
  preferences.files[activeFile] = {...slot, map, abilities, cast, hasDash:abilities.groundDash};
  save('files',activeFile,slot);
}
root.classList.toggle('program', program);

function toast(message) {
  if (program || !message || !statusVisible) return;
  $('toast').textContent = message;
  $('toast').classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('visible'), 3600);
}
const labelOf = control => control.tagName === 'SELECT'
  ? control.getAttribute('aria-label')||control.parentElement.firstChild.textContent.trim() : control.textContent.trim();
function dialogEntries(container){
  const slug=text=>text.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  const ids=new Set();
  return [...container.querySelectorAll('button,a[href],select')].map(control=>{
    const base=slug(control.dataset.bindingLabel||labelOf(control))||'control';
    let id=base;
    for(let n=2;ids.has(id);n++)id=base+'-'+n;
    ids.add(id);
    return {control,id};
  });
}
function focusDialogCommand(pageId,id){
  if(currentDialog!==pageId)return false;
  if(!panel.open)return touchDeck.locateCommand('plate-'+pageId,id);
  const target=dialogEntries(panelBody).find(entry=>entry.id===id)?.control;
  if(!target||target.disabled||target.closest('[hidden]'))return false;
  target.focus();return true;
}
// The same page builders supply detached descriptions and the live keyboard.
// Connect only real keyboard pages by opener identity, never translated labels.
// Keep no detached controls or their callbacks. Selection rebuilds the live page.
function discoverPlatformPages(apps=[]){
  const builders=[buildMenuPage,buildMapSettingsPage,buildInstrumentsPage,buildScreensPage,buildHelpPage,present=>openGlobs(null,present)];
  if(renderer)builders.push(buildCameraViewsPage,buildGraphicsSettingsPage);
  if(!isHollowSoul()){
    builders.push(buildWorldMenuPage,buildLocalConnectionPage,present=>openOnline(false,present),present=>openHost(false,present));
    if(canBookJungle(game.getState()))builders.push(buildJungleTickets);
    builders.push(buildBonusPage);
    const state=game.getState();
    if(localCourtyard(state,world.status()))builders.push(present=>openSpiralBoards(undefined,present));
    if(state.mapId===hubId||state.map.campaign==='Dev Spiral'||state.map.componentRoute)builders.push(buildMovementPage);
    for(const id of ['hollow-soul','subgame-0']){
      const cabinet=devices.get(id);
      if(cabinet){
        builders.push(present=>openDevice(cabinet,present));
        if(id==='subgame-0')builders.push(present=>zeroFiles(cabinet,preferences.file,present));
      }
    }
    if(!game.getState().map.worldActivity)builders.push(buildCreatorAreaPage,buildInactiveCompilationsPage);
  }
  const openers=new Map([
    [buildMenuPage,openMenu],[buildInstrumentsPage,openInstruments],[buildHelpPage,openHelp],
    [buildCameraViewsPage,openCameraViews],[buildGraphicsSettingsPage,openGraphicsSettings],
    [buildWorldMenuPage,openWorld],[buildLocalConnectionPage,openLocalConnection],
    [buildCreatorAreaPage,openCreatorArea],[buildInactiveCompilationsPage,openInactiveCompilations]
  ]);
  if(!program)openers.set(buildScreensPage,openScreens);
  if(!ratLens||activeRatPlayer())openers.set(buildMapSettingsPage,openMapSettings);
  const links=new Set(openers.values());
  const destinations=new Map(apps.filter(app=>!app.disabled&&app.run).map(app=>[app.run,'app.'+app.id]));
  const commands=discoverLocalPlayCommands();
  for(const build of builders){
    build((pageId,title,...children)=>{
      const page=document.createDocumentFragment();
      page.append(...children);
      const open=pageId!=='bonus-menu'&&openers.get(build);
      const menuPage=open&&{open,scope:'page.plate-'+pageId,items:[]};
      for(const {control,id} of dialogEntries(page)){
        const label=labelOf(control);
        const values=control.tagName==='SELECT'?[...control.options].map(option=>option.text):[];
        const disabled=control.disabled||Boolean(control.closest('[hidden]'));
        const commandId='page.'+pageId+'.'+id;
        if(menuPage&&!disabled){
          const action=buttonActions.get(control);
          menuPage.items.push({id,label,menuId:'app.'+commandId,destination:destinations.get(action),
            menuAction:links.has(action)?action:undefined});
        }
        commands.push({id:commandId,label:label+' · '+title,menuPage,
          keywords:[title,label,...values].join(' '),searchOnly:true,disabled,
          run:()=>{build(openDialog);focusDialogCommand(pageId,id);}
        });
      }
      // Numeric editors occupy slots too, even though they aren't Search results.
      if(menuPage)for(const [i,input] of page.querySelectorAll('input[type="number"]').entries()){
        if(!input.disabled&&!input.closest('[hidden]'))menuPage.items.push({id:'number-'+i});
      }
    });
  }
  return commands;
}
function showDialogKeys(id, title) {
  const pageId = 'plate-' + id;
  const entries=dialogEntries(panelBody);
  const controls=entries.map(entry=>entry.control);
  const notes = [...panelBody.querySelectorAll('p,.panel-kicker')];
  const numbers = [...panelBody.querySelectorAll('input[type="number"]')];
  function editNumber(input, keyId, label) {
    const draft=document.createElement('input');
    draft.type='text';draft.inputMode='none';draft.value=input.value;
    draft.setAttribute('aria-label',label);
    function insert(value){
      let start=draft.selectionStart, end=draft.selectionEnd;
      if(!value && start===end)start=Math.max(0,start-1);
      draft.setRangeText(value,start,end,'end');
      draft.setCustomValidity('');
      draft.focus({preventScroll:true});
    }
    function accept(){
      const check=input.cloneNode();
      check.value=draft.value;
      draft.setCustomValidity(check.validity.valid?'':check.validationMessage);
      if(!draft.reportValidity())return;
      input.value=check.value;
      input.dispatchEvent(new Event('input',{bubbles:true}));
      input.dispatchEvent(new Event('change',{bubbles:true}));
      render();
    }
    draft.addEventListener('input',()=>draft.setCustomValidity(''));
    draft.addEventListener('keydown',event=>{
      if(event.key==='Enter' && !event.isComposing){event.preventDefault();accept();}
    });
    const items=Array.from('1234567890',digit=>({id:'digit-'+digit,code:'Digit'+digit,label:digit,run:()=>insert(digit)}));
    items.push({id:'point',code:'Period',label:'.',run:()=>insert('.')},
      {id:'minus',code:'Minus',label:'−',run:()=>insert('-')},
      {id:'erase',code:'Delete',label:'Erase',run:()=>insert('')},
      {id:'accept',code:'Enter',label:'Set value',run:accept});
    touchDeck.openPage({id:pageId+'-'+keyId,title:label,field:draft,items,back:render});
    draft.focus({preventScroll:true});draft.select();
  }
  function render() {
    const items = entries.filter(({control}) => !control.closest('[hidden]') && !control.disabled).map(entry => {
      const {control, id: keyId} = entry, label = labelOf(control);
      if (control.tagName === 'SELECT') {
        return {id:keyId, label, choices:true, run:() => touchDeck.openPage({
          id:pageId + '-' + keyId, title:label, back:render,
          items:[...control.options].map(option => ({
            id:option.value, label:option.text, pressed:option.selected, run:() => {
              control.value = option.value;
              control.dispatchEvent(new Event('change', {bubbles:true}));
              render();
            }
          })), description:control.selectedOptions[0]?.text || ''
        })};
      }
      return {id:keyId,label,...(id==='jungle-tickets'?{code:control.dataset.ticketKey}:{}),run:() => {
        control.click();
        if (touchDeck.pageId === pageId && currentDialog === id && panelBody.contains(control)) render();
      }};
    });
    for(const [i,input] of numbers.entries()){
      if(input.disabled || input.closest('[hidden]'))continue;
      const label=input.getAttribute('aria-label')||input.labels?.[0]?.textContent.trim()||input.name;
      const keyId='number-'+i;
      items.push({id:keyId,label:label+' · '+input.value,run:()=>editNumber(input,keyId,label)});
    }
    const descriptions = notes.filter(n => !n.hidden).map(n => n.textContent.trim()).filter(Boolean);
    if (id === 'zero-file') {
      const selected = controls.find(control => control.getAttribute('aria-pressed') === 'true');
      if (selected) descriptions.unshift(selected.textContent + ' file selected.');
    }
    if (id === 'camera' || id==='minimap') {
      const active = controls.filter(control => control.tagName === 'SELECT' && !control.closest('[hidden]'));
      descriptions.unshift(active.map(control => control.selectedOptions[0]?.text).filter(Boolean).join(' / '));
    }
    const description = descriptions.join(' ');
    touchDeck.openPage({id:pageId, title, items, description,
      searchPrefix:id==='zero-file'?'app.page.zero-file.':undefined,
      refreshKey:id==='jungle-tickets'?world.jungle.ticket?.id:undefined,
        back:id==='graphics'?openCameraViews:['camera','minimap','screens','cabinet','instruments'].includes(id) ? openMenu : closeDialog});
  }
  render();
}
let drivingSession=null;
function openDrivingTrails({back}={}){
  if(program)return;
  if(commandBoard){
    if(panel.open)closeDialog();
    return openPassAppCommands(startFeature('PassApp','comma',{back}));
  }
  drivingSession??=createDrivingSession();
  openDialog('comma','Driving trails',drivingSession.element);
}
// The title, paired browser and mounted World share one observation clock.
// A confirmed connection offers travel. Only an explicit press requests it.
let carPage=null,shortcut=null,carFeed=null,pairedCar=null,requestedCar=false;
let laVisit=null,laRequest=null,laMap=null,laPath=null;
let laReturn;
function closeLA(avatar=false){
  laReturn=avatar?laMap?.recordings():undefined;
  laMap?.close();laMap=null;
  laVisit=laRequest=null;
  delete root.dataset.cabinetMap;
}
function laLibrary(map,back){
  if(panel.open)closeDialog();
  const resume=()=>map===laMap?showMapCommands(startFeature('LA map','car'),back):back();
  return openPassAppCommands(startFeature('PassApp','comma',{back:resume}),{savedDrives:true}).catch(error=>toast(error.message));
}
function laAvailable(s){
  return localCourtyard(s,world.status()) && !world.drives(s.map) && !world.watching &&
    !world.savedEnvironment && !world.recorder.frozen && !world.jungle?.reservedOrRacing &&
    !s.arcadeRide && !game.driving.mounted && !program && !raceSpectator && !sandbox?.housing.canHaul();
}
async function openLATrail(group,current){
  if(!current())return;
  if(laRequest || !laAvailable(game.getState()))throw Error('LA replay requires local MAX play on foot.');
  const request=laRequest={recorded:true};
  const valid=()=>laRequest===request && current() && !document.hidden && shellActive();
  try{
    const [{loadLAGhost},{enterLACabinet,mountLAStart}]=await Promise.all([
      import('./la-ghost.js'),import('./la-cabinet.js')]);
    if(!valid())return;
    const ghost=await loadLAGhost(group,valid);
    if(!valid() || !ghost)return;
    const s=game.getState();
    if(!laAvailable(s))return;
    closeDialog();
    if(laMap){laMap.add(ghost);shortcut?.taken();return;}
    releaseInputs();game.clearInput();
    laVisit=enterLACabinet(game,{recorded:true,connectScreen:bindLAScreen});
    if(!laVisit)throw Error('LA cabinet unavailable.');
    root.dataset.cabinetMap=laVisit.id;
    laMap=mountLAStart(root,null,updateDrivingControls,{notify:toast,ghost,resume:laReturn});
    laReturn=undefined;
    shortcut?.taken();
    updateDrivingControls();canvas.focus({preventScroll:true});
  }catch(error){
    if(error?.name!=='AbortError' && laRequest===request)toast(error.message);
  }finally{if(laRequest===request)laRequest=null;}
}
function bindLAScreen(texture){laMap?.connectScreen(texture);}
async function openLA(){
  if(laRequest || !carFeed.canView)return;
  const request=laRequest={};
  requestedCar=false;
  try{
    const {enterLACabinet,createLAPath,mountLAStart}=await import('./la-cabinet.js');
    if(laRequest!==request || !carFeed.canView || !game.driving.available || !shellActive())return;
    const s=game.getState();
    if(!laAvailable(s)){
      selectCarCamera('director');return;
    }
    releaseInputs();game.clearInput();
    const replay=laVisit && laMap?.recorded;
    if(replay){
      if(!laVisit.locateCar())return;
    }else laVisit=enterLACabinet(game,{connectScreen:bindLAScreen});
    if(laVisit){
      root.dataset.cabinetMap=laVisit.id;
      laPath??=createLAPath();
      laPath.observe(carFeed.current);
      if(replay)laMap.addCar(laPath);
      else laMap=mountLAStart(root,laPath,updateDrivingControls,{notify:toast,resume:laReturn});
      laReturn=undefined;
      selectCarCamera('follow');
      canvas.focus({preventScroll:true});
    }else selectCarCamera('director');
  }catch(error){toast(error.message);}
  finally{if(laRequest===request)laRequest=null;}
}
if(renderer)game.driving.bindCamera(renderer.cameraState);
const carVisit=createCarVisit(game,state=>localCourtyard(state,world.status()) && !world.drives(state.map) &&
  !world.watching && !world.savedEnvironment && !world.recorder.frozen && !world.jungle?.reservedOrRacing &&
  !program && !raceSpectator && !sandbox?.housing.canHaul());
const carInfo=tex('p','','car-reading'),carMessage=tex('span',''),drivingAge=tex('span','');
carInfo.append(carMessage);
drivingAge.setAttribute('aria-live','off');
let controlsKey='';
function authorizeCar(){
  carFeed.connecting();
  carFeed.authorize();
}
function selectCarCamera(mode){
  requestedCar=false;
  if(!mode)closeLA(true);
  if(game.driving.selectCamera(mode) && mode)shortcut?.taken();
  updateDrivingControls();
}
function applyCarReading(){
  const current=carFeed.current,d=game.driving;
  if(carFeed.state==='parked'){
    d.park(game.getState());
  }else if(!current){
    const seated=d.mounted;
    d.markStale();
    if(seated && !d.mounted)game.clearInput();
    if(pairedCar && carFeed.state==='disconnected')requestedCar=false;
  }
  else {
    if(!d.pose && game.mapId===hubId)d.accept(current,game.getState().actor);
    else game.acceptVehicleInput(current);
  }
  if(!carFeed.canView && !laRequest?.recorded)laRequest=null;
  if(laPath?.observe(current))laMap?.refresh();
  if(requestedCar && d.available && carFeed.canView)requestedCar=false;
  updateDrivingControls();
}
function viewCar(){
  if(!carFeed?.active || !game.driving.enabled)return;
  if(carFeed.state==='permission')return authorizeCar();
  if(game.mapId!==hubId || game.getState().map.waitRoom)return;
  if(carFeed.canView){applyCarReading();void openLA();return;}
  if(pairedCar){
    try{pairedCar();}catch(error){carFeed.disconnected();toast(error.message);return;}
  }
  requestedCar=true;
  if(!carFeed.canView && pairedCar)carFeed.connecting();
  applyCarReading();
}
function changeDriving(change) {
  if(change.car===false){requestedCar=false;closeLA();laPath=null;}
  if(change.car===false && game.driving.mounted)game.clearInput();
  game.driving.configure(change);
  preferences.driving=game.driving.preferences();save('driving');
  document.dispatchEvent(new CustomEvent('wf-comma-config',{detail:{enabled:game.driving.enabled,details:game.driving.details}}));
  updateDrivingControls();
}
function visitCar(action){
  if(action!=='dismount' && (!carFeed.canView || !carVisit.canVisit()))return;
  releaseInputs();world.clear();game.clearInput();
  if(!carVisit.visit(action)){
    toast(action==='teleport'?'No supported ground near the car.':'Move closer to the car.');
  }
  updateDrivingControls();
}
function updateSignalAge(){
  const age=carFeed.signalAgeMs;
  const stamp=' · Signal age '+(age===null?'unavailable':age+' ms');
  if(drivingAge.textContent!==stamp)drivingAge.textContent=stamp;
}
function updateDrivingControls(initial) {
  const d=game.driving;
  if(laVisit && (game.mapId!==hubId || game.getState().map.waitRoom || !d.camera && !laMap?.recorded))closeLA();
  if(laMap?.recorded && !d.pose)laMap.removeCar();
  shortcut?.draw();
  if(!carPage || (initial!==true && !carPage.isPage('car')))return;
  const ctx=carPage;
  const state=carFeed?.state??'idle',canView=Boolean(carFeed?.canView),permission=state==='permission';
  const visible=(d.enabled || laMap?.recorded) && shellActive() && game.mapId===hubId && !isHollowSoul();
  const focused=d.camera!==null;
  const local=focused && !d.mounted?game.getState():null;
  const visit=Boolean(local && canView && carVisit.canVisit(local));
  const showRide=d.mounted || visit && carVisit.canBoard(local);
  const point=visible && d.fresh && d.details ? carFeed?.current?.sample : null;
  const signal=carSignalText(state) || (requestedCar?'Waiting for live motion':pairedCar?'Paired · Waiting for a live connection':'');
  const destination=laVisit?laMap?.caption():canView && !focused?'Teleport to LA VT cabinet':'';
  const label=focused || laVisit?(d.mounted?'Seat view':'Avatar view'):'View Car';
  const nearby=!carFeed?.direct && !pairedCar && !isCommaLocalOrigin(location);
  const detailText=point?liveMotionReading({yawMrad:point.yawMrad,telemetry:d.reading}):'';
  const status=!d.enabled?'Car input off':directCarGuidance(window)||signal||'Waiting for a connected Comma';
  const reading=[destination,laMap?.selectedReplay?'Car · '+status:status,d.mounted?'Riding in MAX':'',detailText].filter(Boolean).join(' · ');
  if(carMessage.textContent!==reading)carMessage.textContent=reading;
  if(point){updateSignalAge();if(!drivingAge.parentNode)carInfo.append(drivingAge);}
  else drivingAge.remove();
  const key=[visible,permission,visit,showRide,label,d.camera,d.mounted,d.enabled,d.details,canView,nearby,Boolean(pairedCar),
    game.mapId,laMap?.mode,laMap?.canFinish,laMap?.selectedReplay,laMap?.choices().length].join('/');
  if(controlsKey===key)return;
  controlsKey=key;
  showCarPage(ctx,{visible,permission,visit,showRide,canView,label,nearby});
}
function showCarPage(ctx,{visible,permission,visit,showRide,canView,label,nearby}){
  const d=game.driving,items=[];
  const legends={view:'View Car',avatar:'Return',allow:'Wi-Fi',teleport:'Teleport',play:'Play',world:'Return',
    lens:d.camera==='director'?'Follow':'Cinema',saved:'Drives',details:d.details?'Hide':'Details',
    toggle:d.enabled?'Turn off':'Turn on',nearby:'Nearby'};
  const add=(id,label,run)=>items.push({id,label,run,short:legends[id]});
  const act=run=>()=>{closeDialog();return run();};
  if(visible && (d.camera || laVisit))add('avatar',label,act(()=>selectCarCamera(null)));
  if(visible && !d.camera){
    if(!laVisit && permission)add('allow','Allow Comma Wi-Fi',authorizeCar);
    else if(canView || (!laVisit && pairedCar))add('view','View Car',act(viewCar));
  }
  if(visible && d.camera)add('lens',d.camera==='director'?'Follow car':'Cinematic car',
    act(()=>selectCarCamera(d.camera==='director'?'follow':'director')));
  if(visit)add('teleport','Teleport near car',act(()=>visitCar('teleport')));
  if(showRide)add(d.mounted?'dismount':'ride',d.mounted?'Dismount':'Ride',
    act(()=>visitCar(d.mounted?'dismount':'ride')));
  if(game.mapId!==hubId)add('world','Enter World’s Fastest',act(()=>enter(hubId)));
  const returnToCar=()=>openCarMode({back:ctx.back});
  if(laMap)add('map','LA map',()=>showMapCommands(ctx,returnToCar));
  add('saved','Saved driving trails',()=>openDrivingTrails({back:returnToCar}));
  add('details',d.details?'Hide vehicle details':'Show vehicle details',()=>changeDriving({details:!d.details}));
  add('toggle',d.enabled?'Turn car mode off':'Turn car mode on',()=>changeDriving({car:!d.enabled}));
  if(nearby)add('nearby','Open nearby Comma',()=>{
    if(!carFeed?.direct && !pairedCar && !isCommaLocalOrigin(location))location.assign(COMMA_DIRECT_ORIGIN+'/');
  });
  ctx.show({id:'car',title:'Car mode',refreshKey:'car',content:carInfo,items});
}
function showMapCommands(ctx,back=closeDialog){
  const map=laMap;
  if(!map)return back();
  const place=mode=>()=>{if(map===laMap)map.setMode(mode);closeDialog();};
  const items=[{id:'start',label:'Set start',run:place('start')},
    {id:'finish',label:'Set finish',run:place('finish'),disabled:!map.canFinish},
    {id:'saved',label:'Saved drives',run:()=>laLibrary(map,back)}];
  if(map.selectedReplay)items.push({id:'play',label:'Play / pause',run:()=>{map.toggle();closeDialog();}});
  const choices=map.choices();
  if(choices.length>1)for(const [i,choice] of choices.entries())items.push({id:'trail-'+i,label:choice.label,
    pressed:choice.selected,run:()=>{choice.pick();showMapCommands(ctx,back);}});
  ctx.show({id:'car-map',title:'LA map',content:tex('p',map.caption(),'car-reading'),items,back});
}
function openCarMode({back=closeDialog}={}){
  if(!commandBoard || program)return;
  if(panel.open)closeDialog();
  carPage=startFeature('Car mode','car',{back});
  controlsKey='';
  updateDrivingControls(true);
}
function suspendDrivingView(){
  drivingSession?.suspend();
  root.classList.remove('driving-trail-view');
}
let cardTable=null,courtyardTour=null;
function tourAvailable(){
  const session=world.status();
  return !program && game.getState().mapId===hubId && ['idle','local','error'].includes(session.mode) &&
    !session.holdScene && !world.waitRooms.state().currentId && !isHollowSoul();
}
function leaveCourtyardTour(){
  if(!courtyardTour)return;
  const old=courtyardTour;courtyardTour=null;old.close();
}
function openCourtyardTour(){
  if(!tourAvailable()){toast('The two-bot tour opens in the local courtyard.');return;}
  if(courtyardTour)return;
  courtyardTour=courtyardTourView({devices,panel,park:()=>game.setPaused(true),unpark:syncShell,exit:closeDialog});
  openDialog('courtyard-tour','Two-bot courtyard tour',courtyardTour.root);
}
function leaveCardTable(){
  if(!cardTable)return;
  cardTable.close();cardTable=null;
  syncShell();
}
function openCardTable(device){
  if(cardTable)return;
  cardTable=createCardTable(closeDialog);
  openDialog('cards',deviceName(device),cardTable.root);
  game.setPaused(true);cardTable.openCabinet();
}
function openDialog(id, title, ...children) {
  if (program) return;
  dialogSearch?.dismiss();
  if(id!==newsroomId && newsroom.expanded)newsroom.close();
  panel.classList.toggle('newsroom-desk',id===newsroomId);
  if(id!=='comma' && currentDialog==='comma')suspendDrivingView();
  if(id!=='text-world')leaveTextWorld();
  if(id!=='courtyard-tour')leaveCourtyardTour();
  if(id!=='cards')leaveCardTable();
  if(currentDialog==='snapshots' && id!=='snapshots')world.recorder.return();
  if(id!=='race-spectator')stopSpectating();
  releaseInputs();
  currentDialog = id;
  panelJumpButton = null;
  $('panel-title').textContent = title;
  panelBody.replaceChildren(...children);
  if (commandBoard && id!==newsroomId && id!=='race-spectator' && !['strawman-room','vtuber-stage','runner-board','movement','car','comma','courtyard-tour','cards','online','snapshots','world-session','spatial-chat','text-world','link-plates','receipts','textme','axiom-gauge','museum-assessments','museum-comparison','outside-works','community-maps','bonus-story','bonus-ending','bonus-menu','world-host','gravy-globs','plate-editor','course-inventory','sandbox','housing','restaurant','routing','local-play','spiral-boards','portal-network','light-survey'].includes(id)) { showDialogKeys(id, title); return; }
  if (commandBoard) touchDeck.close();
  if (!panel.open) panel.showModal();
}
function closeDialog() {
  delete root.dataset.textMeActive;
  dialogSearch?.dismiss();
  if(newsroom.expanded)newsroom.close();
  if(currentDialog==='comma')suspendDrivingView();
  leaveTextWorld();
  leaveCourtyardTour();
  leaveCardTable();
  if(currentDialog==='snapshots')world.recorder.return();
  stopSpectating();
  if (commandBoard) {
    currentDialog = '';
    panelJumpButton = null;
    touchDeck?.close();
  }
  if (panel.open) panel.close();
}
$('close-panel').onclick = closeDialog;
bindDialogBack(panel,closeDialog,()=>dialogSearch?.active);
bindPanelBackdrop(panel,(x,y)=>{
  if(currentDialog===newsroomId && newsroom.expanded){
    const hit=renderer.newsroomAt(x,y);
    if(hit){newsroom.inspectAt(hit);return;}
  }
  closeDialog();
});
panel.addEventListener('close', () => {
  // A close event can arrive after its button has already opened the next page.
  if(panel.open || (currentDialog && touchDeck?.pageId==='plate-'+currentDialog))return;
  if(newsroom.expanded)newsroom.close();
  leaveTextWorld();
  leaveCourtyardTour();
  leaveCardTable();
  stopSpectating();
  suspendDrivingView();
  currentDialog = '';
  panelJumpButton = null;
  if (shellActive()) canvas.focus({preventScroll:true});
});

const railButtons = new Map();
for (const device of PLATE_DEVICES) {
  const entry = button('', () => selectDevice(device.id), 'slot');
  entry.dataset.device = device.id;
  const name = retiredCabinet(device)?cabinetMenuName(device):deviceName(device);
  const tag = device.slot ?? device.badge ?? (device.kind === 'handheld' ? 'HH' : 'BS');
  entry.setAttribute('aria-label', formatDevice(device) + ', ' + name + ', ' + device.kind);
  entry.append(tex('span', tag, 'slot-tag'), tex('span', name, 'slot-name'));
  $('rail').append(entry);
  railButtons.set(device.id, entry);
}
function selectDevice(id, travel=true) {
  if (!devices.has(id) || program || isHollowSoul()) return;
  if(!game.selectDevice(id,travel))return;
  preferences.device = id;
  save('device');
  updateHud(game.getState());
}
function pickCabinet(id,point) {
  if(ratLens){
    if(id===ratLens.id && ratLens.layer!=='inside'){
      if(point)ratLens.pick(point.u,point.v);
      else ratLens.focus();
      touchDeck?.refresh();loadoutRepaint=true;
    }
    return;
  }
  if(id===laVisit?.id && laMap && !program && game.mapId===hubId){
    if(point)laMap.place(point.u,point.v);
    else showMapCommands(startFeature('LA map','car'));
    return;
  }
  if(!game.driving.manual)return;
  const state=game.getState();
  if(!program && arrivalBank(state).some(d=>d.id===id)){
    if(atArrival(state)?.id===id)openArrivalInspection(id);
    else toast('Move up to that cabinet and press Use.');
    return;
  }
  if (program || isHollowSoul() || state.mapId!==hubId || !devices.has(id)) return;
  selectDevice(id,false);
  if (!game.interact(id)) toast(devices.get(id).name+' selected. Move closer, then click or press Use.');
}
function stepDevice(delta) {
  const index = PLATE_DEVICES.findIndex(d => d.id === game.getState().selectedDeviceId);
  selectDevice(PLATE_DEVICES[(index + delta + PLATE_DEVICES.length) % PLATE_DEVICES.length].id);
}
$('previous').onclick = () => stepDevice(-1);
$('next').onclick = () => stepDevice(1);

function takeControl() {
  if (program) return;
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  world.takeOver();
  canvas.focus({preventScroll:true});
  updateHud(game.getState());
}
function startSelectedGame() {
  takeControl();
}
function enter(id, storyFile, keepTextView=false, onEntered) {
  if (isHollowSoul()) return;
  const map = knownMaps.get(id);
  if (!map && id !== hubId) return;
  if (id===hubId && (game.getState().map.worldActivity || game.getState().ratRaceActive)) {
    closeDialog(); world.action('leaveRoom'); return;
  }
  if (map?.campaign === 'Dev Spiral' && !game.getState().unlocked) {
    message('World’s Fastest', 'Find the secret in Subgame Zero to enter the Dev Spiral.');
    return;
  }
  if (!keepTextView) closeDialog();
  if (keepTextView) world.takeOver(); else takeControl();
  if (game.enterMap(id, storyFile, onEntered)) {
    if(id===hubId)scheduleCityExamples();
    if(id==='rat-001' && game.getState().ratRaceActive && world.live() && world.frame?.app.room==='world')
      world.action('enterRace');
    if(transfer){transfer.still?.remove();transfer=null;chamberActions.hidden=true;}
    updateHud(game.getState());
    return true;
  }
  return false;
}
function openTextMe(){return openTextWorld();}
function openReceipts(){openDialog('receipts','Network receipts',transactionPanel());}
function stopSpectating(){
  if(!raceSpectator)return;
  raceSpectator.stop();raceSpectator=null;
  game.setPaused(!shellActive() || document.hidden || !!game.ratLens || isHollowSoul());
}
function watchRatRace(){
  if(!world.canSpectate){toast('Finish the current World action before spectating.');return;}
  const local=!!world.localRaceSample() || !currentWorldHost();
  raceSpectator=raceSpectatorPanel({local,read:local?()=>localRaceSnapshot(world.localRaceSample(true)):world.spectate,leave:closeDialog});
  openDialog('race-spectator','Rat Race spectator',raceSpectator.root);
  game.setPaused(true);
  raceSpectator.start();
}
// A collection can settle while the earlier replay reply is still in flight.
const pendingGlobUploads=new Map();
async function recordGlobSet({id,level,proof,count,ticks,timeClass}) {
  const record={id,level,proof,count,ticks,timeClass,at:Date.now(),status:'Collected on this device'};
  pendingGlobUploads.set(id,record);
  const receipt=Promise.resolve(proof && world?.completeGlobRun(id,proof)).then(
    value=>({value}),error=>({error:error.message || 'Verification unavailable'}));
  const [best]=await Promise.all([globPersonalBest(timeClass,ticks),keepGlobSet(record)]);
  toast((knownMaps.get(level)?.name??level)+' · All '+count+' Globs in '+raceTime(ticks)+
    (best?' · Local best '+raceTime(best):' · Practice'));
  const {value,error}=await receipt;
  if(pendingGlobUploads.delete(id) && (value || error))
    await keepGlobSet({...record,status:value?.status ?? 'Verification incomplete',receipt:value,error});
}
function retryGlobCourse(level) {
  if(game.getState().mapId===level){enter(level);return;}
  // Keep saving the current story until the practice stage actually opens.
  const file=activeFile,practice=globPracticeFile;
  enter(level,undefined,false,()=>{
    if(activeFile!==file || globPracticeFile!==practice)return;
    globPracticeFile=file??practice;
    activeFile=null;
  });
}
function globReceiptText(receipt) {
  const labels={
    awaiting_human_proof:'Replay verified · awaiting human verification',
    awaiting_funding:'Human play verified · awaiting reserve',
    awaiting_reserve:'Human play verified · awaiting reserve',
    mined:'Mined'
  };
  const parts=[labels[receipt.status]??receipt.status];
  const performance=receipt.performance;
  if(performance && typeof performance.elapsedTicks==='string' && /^\d{1,20}$/.test(performance.elapsedTicks) &&
      Number.isSafeInteger(performance.ticksPerSecond) && performance.ticksPerSecond>0){
    const {elapsedTicks,ticksPerSecond}=performance;
    const ms=BigInt(elapsedTicks)*1000n/BigInt(ticksPerSecond);
    const seconds=ms/1000n+'.'+String(ms%1000n).padStart(3,'0');
    parts.push('Host replay '+seconds+' s ('+elapsedTicks+' ticks at '+ticksPerSecond+' Hz)');
  }
  if(receipt.status==='mined'){
    const transfer=receipt.miningTransfer,units=transfer?.units??receipt.minedUnits;
    if(units!=null)parts.push(units+' World Gravy Globs credited'+(transfer?.fundingRef?' from reserve '+transfer.fundingRef:''));
  }
  return parts.join(' · ');
}
function openGlobs(settledReceipt,present=openDialog) {
  const scope=()=>world?.live()?world.plateScope:null;
  const origin=scope(),current=()=>scope()===origin;
  const changed='The World session changed. Reopen Gravy Globs to check the current wallet.';
  async function exchangeCall(packet){
    if(!current())throw Error(changed);
    try {
      const result=await world.creatorCurrency(packet);
      if(current())return result;
    }catch(error){if(current())throw error;}
    throw Error(changed);
  }
  const claims=tex('div','');
  const balance=tex('p',''),history=tex('ol','');
  const description=tex('p','Collect every story Glob in a Subgame Zero level to finish the World’s Fastest all-Globs challenge. The host replays the run. A World wallet payment requires separate verification of human play and available Gravy Globs in the unnamed architect’s printed reserve.');
  const trial=tex('div','','glob-trial'),completedLevels=new Set();
  let shown;
  function offerPractice(level){
    if(!shown.hasRun || level===shown.mapId)return;
    trial.append(button('Practice '+knownMaps.get(level).name,()=>retryGlobCourse(level)));
  }
  // A streamed arrival can change Retry and Resume while history is still loading.
  // Refresh only the trial controls, leaving receipts and pending reads alone.
  trial.refresh=state=>{
    const hasRun=Boolean(state.globRun);
    if(shown && shown.mapId===state.mapId && shown.hasRun===hasRun &&
        shown.mode===state.mode && shown.practice===globPracticeFile)return;
    if(shown)trial.replaceChildren();
    shown={mapId:state.mapId,mode:state.mode,hasRun,practice:globPracticeFile};
    if(state.globRun && state.mode==='play'){
      const status=tex('p',state.map.name+' · '+state.globRun.found+'/'+state.globRun.total+' story pickups');
      const timeClass=state.globRun.timeClass;
      if(present===openDialog)void globPersonalBest(timeClass).then(best=>{if(best)status.append(' · Local best '+raceTime(best));});
      trial.append(status,button('Retry '+state.map.name,()=>{
        if(game.getState().mapId===state.mapId)retryGlobCourse(state.mapId);
      }));
    }
    if(globPracticeFile && !activeFile){
      const file=globPracticeFile,slot=preferences.files[file];
      const canResume=()=>!activeFile && globPracticeFile===file && preferences.files[file]===slot;
      if(slot?.map)trial.append(button('Resume '+file+' file at '+(knownMaps.get(slot.map)?.name??slot.map),()=>{
        // A different file may have opened while the panel stayed on screen.
        // Entry restores the cast before the arrival callback can run.
        if(!canResume())return;
        enter(slot.map,slot,false,()=>{
          if(!canResume())return;
          activeFile=file;globPracticeFile=null;
        });
      }));
    }
    for(const level of completedLevels)offerPractice(level);
  };
  trial.refresh(game.getState());
  const exchange=button('Creator currencies and exchange',()=>openDialog('currency-exchange','Creator currencies and exchange',creatorCurrencyPanel(exchangeCall)));
  present('gravy-globs','Gravy Globs',trial,description,balance,exchange,claims,history);
  if(present!==openDialog)return;
  const savedStatuses=new Map(),hostReceipts=new Map();
  function showHostReceipt(receipt){
    if(!receipt?.runId)return;
    hostReceipts.set(receipt.runId,receipt);
    const saved=savedStatuses.get(receipt.runId);
    if(saved)saved.textContent=globReceiptText(receipt);
  }
  if(settledReceipt?.status==='mined'){
    showHostReceipt(settledReceipt);
    claims.append(tex('p','Collection receipt · '+(knownMaps.get(settledReceipt.levelId)?.name??settledReceipt.levelId)+' · '+globReceiptText(settledReceipt)));
  }
  void latestGlobSets().then(records=>{
    if(!records.length) {history.replaceWith(tex('p','No complete sets recorded on this device yet.'));return;}
    for(const record of records) {
      const level=knownMaps.get(record.level)?.name ?? record.level;
      if(!completedLevels.has(record.level) && knownMaps.get(record.level)?.campaign==='Subgame Zero'){
        completedLevels.add(record.level);
        offerPractice(record.level);
      }
      const entry=tex('li',level+' · '+record.count+' story pickups'+
        (Number.isSafeInteger(record.ticks)?' · Device time '+raceTime(record.ticks):'')+' · ');
      const receipt=hostReceipts.get(record.id)??record.receipt;
      const status=tex('span',receipt?globReceiptText(receipt):record.status);
      savedStatuses.set(record.id,status);
      entry.append(status,(record.error&&!receipt?' · '+record.error:'')+' · '+new Date(record.at).toLocaleString());
      history.append(entry);
    }
  });
  Promise.resolve(world?.globEconomy()).then(data=>{
    if(!current()){balance.textContent=changed;return;}
    showHostReceipt(data?.latest);
    if(data?.latest && data.latest.runId!==settledReceipt?.runId && !data.pending?.some(set=>set.runId===data.latest.runId)){
      claims.append(tex('p','Latest host receipt · '+(knownMaps.get(data.latest.levelId)?.name??data.latest.levelId)+' · '+globReceiptText(data.latest)));
    }
    for(const set of data?.pending??[]){
      showHostReceipt(set);
      const line=tex('div',''),note=tex('p',(knownMaps.get(set.levelId)?.name??set.levelId)+' · '+globReceiptText(set));
      const collect=button('Collect World Gravy Globs',async()=>{
        collect.disabled=true;
        try{
          if(!current()){note.textContent=changed;return;}
          const awarded=await world.collectGlobSet(set.completionId);
          if(awarded.status!=='mined'){
            note.textContent=current()?'The printed reserve cannot cover this set yet.':changed;
            collect.disabled=!current();return;
          }
          // Save the confirmed credit on its run, even after the wallet changed.
          const local=pendingGlobUploads.get(awarded.runId) ?? (await latestGlobSets()).find(r=>r.id===awarded.runId);
          pendingGlobUploads.delete(awarded.runId);
          if(local)await keepGlobSet({...local,status:awarded.status,receipt:awarded});
          if(claims.isConnected && current())openGlobs(awarded);
          else if(!current())note.textContent=changed;
        }catch(error){
          note.textContent=current()?(error.message||'Collection could not be confirmed.'):changed;
          collect.disabled=!current();
        }
      });
      line.append(note,collect);claims.append(line);
    }
    balance.textContent=data?'World wallet · '+data.balance+' spendable Gravy Globs · '+data.completedSets+' complete sets · '+data.minedSets+' mined sets'+
      (data.unminedPrintedUnits===undefined?'':' · '+data.unminedPrintedUnits+' in the shared reserve'):
      'Connect to a shared host to read the World wallet.';
  },()=>{balance.textContent=current()?'The shared host could not return the World wallet.':changed;});
}
function openHost(fromText=false,present=openDialog) {
  const inText=fromText===true;
  const invited=invitedWorldHost(),saved=invited??currentWorldHost(),form=document.createElement('form'),status=tex('p','');
  form.className='menu-list';status.setAttribute('role','status');
  const address=tex('label','SpacetimeDB server','field-label'),server=document.createElement('input');
  server.type='url';server.value=saved?.server??'';server.autocomplete='off';address.append(server);
  const id=tex('label','Database name or identity','field-label'),db=document.createElement('input');
  db.value=saved?.database??'';db.autocomplete='off';id.append(db);
  const save=tex('button','Save connection','start');save.type='submit';
  const output=document.createElement('input');output.readOnly=true;output.hidden=true;output.setAttribute('aria-label','Host invitation link');
  function invitation(){
    const address=worldInvitationUrl(server.value.trim(),db.value.trim());
    if(!address || !inText)return address;
    const url=new URL(address);url.searchParams.delete('play');url.searchParams.set('view','text');
    return url.href;
  }
  const share=button('Copy host invitation',async()=>{
    const url=invitation();
    if(!url)return;
    try {await navigator.clipboard.writeText(url);status.textContent='Host invitation copied.';}
    catch {output.hidden=false;output.value=url;output.focus();output.select();}
  });
  function changed(){
    share.hidden=!invitation();
    output.hidden=true;status.textContent='';
  }
  form.addEventListener('input',changed);
  form.append(address,id,button('Use host on this computer',()=>{server.value='http://127.0.0.1:3180';db.value='backup-strats-world';changed();}),save,share,output,status);
  changed();
  if(invited)form.append(button('Use current connection',()=>{clearWorldInvitation();openOnline(inText);}));
  if(inText)form.append(button('Back to TextMe',openTextWorld));
  form.onsubmit=event=>{
    event.preventDefault();
    try {saveWorldHost(window,server.value,db.value);world.disconnect();closeDialog();openOnline(inText);}
    catch(error){status.textContent=error.message;}
  };
  present('world-host',invited?'Host invitation':'Shared host',form);
}
function openSharedConnection(ctx,done=ctx.back){
  const {show,edit}=ctx;
  const host=invitedWorldHost()??currentWorldHost();
  let server=host?.server??'',database=host?.database??'';
  const status=world.status();
  const reconnect=async name=>{
    const player=publicEntry?entryName(name):guestDisplayName(name);
    if(!player)throw Error(publicEntry?entryNameHint:'Enter a player name of 1–20 letters, numbers, spaces, underscores, or hyphens.');
    if(world.playerName && !sameGuest(world.playerName,player))throw Error('Use the current player name, '+world.playerName+'.');
    const result=await world.join(player,{resume:status.canResume && status.name===player,manual:true});
    if(result.mode!=='live')throw Error(result.message||'The shared host did not admit the player.');
    done();
  };
  const open=()=>openSharedConnection(ctx,done);
  function configure(){
    show({id:'feature-shared-host',title:'Shared host',back:open,
      description:[server,database].filter(Boolean).join(' · ')||'Choose a shared host.',
      items:[
        {id:'server',label:'Server address',run:()=>edit('SpacetimeDB server',server,value=>{server=value;configure();},configure)},
        {id:'database',label:'Database',run:()=>edit('Database name or identity',database,value=>{database=value;configure();},configure)},
        {id:'local',label:'Use host on this computer',run:()=>{server='http://127.0.0.1:3180';database='backup-strats-world';configure();}},
        {id:'save',label:'Save connection',disabled:!server.trim()||!database.trim(),run:()=>{
          saveWorldHost(window,server,database);world.disconnect();open();
        }}
      ]});
  }
  const items=[{id:'host',label:'Choose shared host',run:configure}];
  if(world.live())items.push({id:'return',label:'Return to activity',run:done});
  else if(currentWorldHost() && !invitedWorldHost())items.unshift({id:'join',label:'Join shared world',
    run:()=>edit('Player name',world.playerName||status.name||readWorldGuestName()||'',reconnect,open)});
  show({id:'feature-connection',title:'Shared connection',back:world.live()?done:ctx.back,items,
    description:[status.message,host?.server,host?.database].filter(Boolean).join(' · ')||'Choose the host for the shared world.'});
}
function sessionPeerLabel(world) {
  const pack=world.frame?.packRace;
  const count=pack?pack.racers.length+pack.strawmen.length:world.peerCount;
  return count+' other '+(pack?'racer':'player')+(count===1?'':'s');
}
function chooseDestination(initialDestination){
  releaseInputs();
  const shared=!!currentWorldHost();
  const back=leaveEntry;
  const ctx=startFeature('Enter Game',undefined,{back});
  const destinations=()=>{
    const s=game.getState();
    return entryDestinations(s,{shared,practice:ratPracticeAvailable(s),
      race:!!s.map.sharedJungle && knownMaps.has('rat-001')});
  };
  entryVisit=openGameEntry(ctx,{world,shared,destinations,initialDestination,back,phoneControl:integrated&&choosingEntry?entryPhoneControl:undefined,report:toast,initialName:readWorldGuestName(),
    async prepare(id,name){
      if(!destinations().some(item=>item.id===id))throw Error('This destination is unavailable.');
      if(shared && world.frame?.app.room!=='world')throw Error('Return to World’s Fastest before entering a cabinet.');
      if(id==='rat'){
        if(shared){await game.prepareMap('rat-001');return;}
        const available=target=>!shared&&ratLens===lens&&!lens.closed&&
          ratPracticeAvailable(game.getState())&&target==='free'&&destinations().some(item=>item.id===target);
        const localBot={available,admitted:()=>!shared&&
          (ratLens===lens||(!ratLens&&choosingEntry))&&ratPracticeAvailable(game.getState()),
          go(target){
          if(!available(target))return false;
          leaveRatMap(target);
          return true;
        }};
        const lens=openRatLens(game.getState(),'drive-rat-race',{root,seatView:true,playerName:name,localBot});
        try{
          if(!lens||!await lens.startBot()||!lens.mounted(game.getState())||!ratPracticeAvailable(game.getState()))
            throw Error('The local Rat Race field is unavailable.');
          return {lens,discard:()=>lens.close()};
        }catch(error){lens?.close();throw error;}
      }
    },
    enter(id,name,ready){
      if(!world.setPlayerName(name))throw Error('The player name changed. Choose a destination again.');
      writeGuestName(name);
      entryVisit=null;
      choosingEntry=false;
      delete root.dataset.voidPending;
      if(ctx.phoneVisit)ctx.phoneVisit.entered=id==='free' && !shared;
      closeDialog();
      takeControl();
      if(id==='rat'){
        if(shared){if(!enter('rat-001'))toast('The Rat Race cabinet is unavailable.');}
        else{ratLens=ready.lens;resumeRatMap();}
      }
      syncShell();
    }});
}
function leaveEntry(){
  entryVisit=null;
  closeDialog();
  $('close-game').click();
}
function entryPhoneControl(){
  // Phone mode is already owned by the outer shell. Return to that same
  // board before opening it; it owns native consent and the park handshake.
  if(!integrated || !choosingEntry)return;
  leaveEntry();
  document.dispatchEvent(new Event('max-connect-phone'));
}
function entryPhoneApps(){
  return integrated&&choosingEntry?[{id:'phone-control',label:'Connect to Phone',run:entryPhoneControl}]:[];
}
function editDisplayCase(){
  if(!world.playerName)return toast('Enter Game to choose a player name.');
  closeDialog();
  const ctx=startFeature('Display casing',undefined,{back:closeDialog});
  ctx.edit('Display casing',world.playerName,raw=>{
    const name=entryName(raw);
    if(!sameGuest(world.playerName,name))return toast('Change only the capital letters in the current name.');
    if(!world.setPlayerName(name))return toast('The shared name changed.');
    writeGuestName(name);
    closeDialog();
    if(world.live())toast('Updated on this device. Shared casing changes on the next join.');
  },closeDialog);
}
function nameCommands(){
  return publicEntry?[button('Display casing',editDisplayCase)]:[];
}
function openOnline(fromText=false,present=openDialog) {
  const inText=fromText===true;
  const chooseHost=()=>openHost(inText);
  const done=inText?openTextWorld:closeDialog;
  const back=[button('Strawman peer room',()=>openDialog('strawman-room','Strawman peer room',strawmanPanel(world.strawmanRoom))),
    ...(inText?[button('Back to TextMe',openTextWorld)]:[])];
  if (isHollowSoul()) return;
  if (invitedWorldHost()) {openHost(inText,present);return;}
  const session=world.status();
  const continueLocally=()=>{world.continueLocally();done();};
  const rejoin=async()=>{
    done();
    const result=await world.join(sameGuest(world.playerName,session.name)?world.playerName:session.name,{resume:session.restoreSaved,manual:true});
    if(result.mode==='error')toast(result.message);
  };
  if(session.mode==='interrupted' || session.connection==='manual'){
    present('session',session.mode==='interrupted'?'Shared connection interrupted':'Local play',
      tex('p',session.message),button(session.canResume?'Resume saved position':'Rejoin shared world',rejoin),
      ...(session.localHost?[button('Choose shared host',chooseHost)]:[]),
      ...(session.mode==='interrupted'?[button('Continue locally',continueLocally)]:[button('Keep playing locally',done)]),...back);
    return;
  }
  if (session.mode==='joining') {
    present('session','Connecting',tex('p',session.message),
      button('Keep playing',done),button('Cancel connection',()=>{world.disconnect();done();}),...back);
    return;
  }
  if (session.mode==='live' || session.mode==='local') {
    present('session','Online session',tex('p',session.message),
      ...(session.localHost || session.mode==='live'?[button('Choose shared host',chooseHost)]:[]),
      ...(session.mode==='live'?[tex('p',sessionPeerLabel(world)),
        button('Session details',()=>openDialog('world-session','Session details',createWorldSessionPanel(world)))]:[]),
      button('World’s Fastest destinations',openWorld),...(world.canSpectate?[button('Watch Rat Race',watchRatRace)]:[]),...nameCommands(),
      ...(game.getState().unlocked ? [button('Play Dev Spiral',()=>enter('dev-spiral'))] : []),
      ...(session.mode==='live' || session.connection==='retrying' ? [
        button('Continue locally',continueLocally)] : []),
      button(session.mode==='local'?'Reconnect':'Leave online session',()=>{
        const retry=session.mode==='local';
        if (retry) world.disconnect(); else world.leave();
        closeDialog();
        if (retry) openOnline(inText); else {toast('Online session closed.');if(inText)openTextWorld();}
      }),...back);
    return;
  }
  const form=document.createElement('form');
  form.className='menu-list';
  const field=tex('label','Player name','field-label'), name=document.createElement('input');
  name.name='name';name.required=true;name.maxLength=40;name.autocomplete='off';
  name.value=world.playerName || session.name || (publicEntry?entryName(readWorldGuestName()):readWorldGuestName()) || '';
  field.append(name);
  const submit=tex('button','Play','start');submit.type='submit';
  const status=tex('p','');status.setAttribute('role','status');
  function connect(resume=false) {
    const player=publicEntry?entryName(name.value):guestDisplayName(name.value);
    if (!player) {status.textContent=publicEntry?entryNameHint:'Enter a name of 1–20 letters, numbers, spaces, underscores, or hyphens.';return;}
    if(world.playerName && !sameGuest(world.playerName,player)){status.textContent='Use the current player name, '+world.playerName+'.';return;}
    if (game.getState().mapId!==hubId) {status.textContent='Return to Backup Strats to connect the courtyard sphere.';return;}
    closeDialog();
    world.join(player,{resume});
    if(inText)openTextWorld();else canvas.focus({preventScroll:true});
  }
    form.append(field,submit,status,button('Watch Rat Race',watchRatRace),button('Choose shared host',chooseHost),...back);
  if (session.canResume) {
    status.textContent=session.message;
    const resume=button('Resume saved position',()=>connect(true));
    name.addEventListener('input',()=>{resume.hidden=guestDisplayName(name.value)!==session.name;});
    form.append(resume);
  }
  if (game.getState().unlocked) form.append(button('Play Dev Spiral',()=>enter('dev-spiral')));
  form.addEventListener('submit',event=>{event.preventDefault();connect();});
  present('online','Play online',form);
  if(present===openDialog)name.focus({preventScroll:true});
  return form;
}
function openPortalNetwork(){openDialog('portal-network','Portal network',portalPanel(world));}
function openSpiralBoards(levelNumber,present=openDialog){
  if(!localCourtyard(game.getState(),world.status())){toast('Dev Spiral boards open in the local courtyard.');return;}
  const actor=game.getState().actor;
  const options={portals:spiralPortals,actor,levelNumber,formatTime:raceTime,
    hasPlate:n=>workshop.documents.some(d=>d.id===spiralPortals.rewardId(n)),
    claim(n,current=()=>true){
      const id=spiralPortals.rewardId(n,()=>crypto.randomUUID());
      return Promise.resolve().then(()=>withWorkshopLock(()=>workshop.newPlate('Dev Spiral plate '+n,id)))
        .then(()=>{if(current())openWorkshop();}).catch(error=>{if(current())toast(error.message);});
    },
    startRun(route){
      closeDialog();takeControl();
      const dx=route.to.x-route.from.x,dz=route.to.z-route.from.z,length=Math.hypot(dx,dz)||1;
      if(game.placeActor({...route.from,lookX:Math.round(1024*dx/length),lookZ:Math.round(1024*dz/length)},{arrival:true})){
        spiralPortals.arm(route);toast('Reach the finish point · Level '+route.to.level);
      }
    }
  };
  if(commandBoard && present===openDialog){
    if(panel.open)closeDialog();
    return openSpiralChallenges(startFeature('Dev Spiral boards'),{...options,storage:raceStorage,
      available:()=>localCourtyard(game.getState(),world.status())});
  }
  present('spiral-boards','Dev Spiral boards',spiralPanel(options));
}
function openMuseumAssessments(term,game,back) {
  const returnHere=()=>openMuseumAssessments(term,game,back);
  openDialog('museum-assessments','Community assessments',museumAssessmentPanel({
    term,game,back,tex,button,list,call:callGauge,getScope:gaugeScope,
    compare(category) {
      openDialog('museum-comparison','Community rankings',museumComparisonsPanel({
        term,category,call:callGauge,getScope:gaugeScope,tex,button,list,back:returnHere
      }));
    },
    openEditor:draft=>gauge.editSubmission(draft,returnHere),
    openRecord:entry=>gauge.openSubmission(entry.id,returnHere)
  }));
}
function openOutsideCatalog(id,back,atDesk=false){
  function placeFor(workId){
    const candidates=world.exampleCandidates;
    const own=candidates.find(place=>place.exampleId===workId);
    if(own?.exampleActive)return own;
    return candidates.find(place=>place.exampleActive && cataloguedCityWorks(place).some(work=>work.id===workId))??own;
  }
  openOutsideWorks({openDialog,tex,button,link,list,back,placeFor,atDesk,attention:cityAttention,getScope:citySource,
    assessments:(axis,work,previous)=>openMuseumAssessments(outsideAssessmentTerm(axis),work,previous),
    async locate(place){
      const current=world.exampleCandidates.find(item=>item.exampleId===place.exampleId);
      if(!current?.exampleActive){toast('This work changed places. Reopen its entry for its current location.');return;}
      if(atDesk){
        pickLandmark(newsroomId);
        if(!newsroom.selectExample(current.exampleId))toast('This work is no longer on the forecast table.');
        return;
      }
      closeDialog();
      try{if(!await world.go({id:current.exampleRouteId}))toast('The outside works can be reached from the World’s Fastest courtyard.');}
      catch{toast('The trip to this work could not be completed.');}
    }},id);
}
function openMuseum() {
  if (isHollowSoul()) return;
  openGameMuseum({openDialog,tex,button,link,list,assessments:openMuseumAssessments,
    outside:openOutsideCatalog,back:openWorld,visit:visitMuseumExhibit});
}
function visitMuseumExhibit(id){
  closeDialog();
  if(id==='hollow-soul-cabinet'){
    if(game.getState().mapId!==hubId)enter(hubId);
    takeControl();selectDevice('hollow-soul');openDevice(devices.get('hollow-soul'));
  }else if(!world.go({id}))toast('This exhibit is reachable from the World’s Fastest courtyard.');
}
function openInactiveCompilations(){return buildInactiveCompilationsPage(openDialog);}
function buildInactiveCompilationsPage(present){
  const inactive=world.exampleCandidates.filter(place=>!place.exampleActive);
  present('inactive-compilations','Inactive compilations',...(inactive.length?[]:[tex('p','All qualifying compilations currently have an entrance.')]),
    list(...inactive.map(place=>button(place.name,()=>openCityCompilation(place,openInactiveCompilations))),
      button('Back to destinations',openWorld)));
}
function openCityCompilation(place,back=closeDialog,backLabel){
  const scope=citySource();
  if(!scope)return;
  const currentPlace=()=>scope===citySource() && world.exampleCandidates.find(p=>p.exampleId===place.exampleId);
  if(place.exampleActive!==false)rememberExample(place,game.getState().map);
  const visits=place.exampleVisits?.length?place.exampleVisits:[{id:place.exampleDestination,label:place.gameTitle}];
  const buttons=visits.filter(v=>v.id).map(v=>button(v.label||'Enter compilation',()=>{
    const current=currentPlace();
    if(!current || !(current.exampleDestination===v.id || current.exampleVisits?.some(x=>x.id===v.id))){
      closeDialog();toast('The city selection changed.');return;
    }
    closeDialog();
    if(v.id==='hollow-soul-cabinet'){
      takeControl();selectDevice('hollow-soul');
      loadCabinetScene(devices.get('hollow-soul'),async prepared=>{
        try{
          await openHollowSoul(prepared);
          if(currentPlace() && isHollowSoul())world.playCityExample(place.exampleId,v.id,()=>true);
        }catch{toast('Hollow Soul could not open.');}
      });
    }else{
      void Promise.resolve(world.playCityExample(place.exampleId,v.id)).then(entered=>{
        if(!entered)toast('This compilation is unavailable.');
      }).catch(()=>toast('This compilation is unavailable.'));
    }
  }));
  for(const work of cataloguedCityWorks(place))buttons.push(button('Inspect '+work.title,()=>
    openOutsideCatalog(work.id,()=>{
      const current=currentPlace();
      if(current)openCityCompilation(current,back);else back();
    })));
  let subscribed=null;
  const counts=tex('p',''),toggle=button('Subscribe',async()=>{
    if(!currentPlace() || subscribed===null)return;
    toggle.disabled=true;
    try{
      const result=await cityAttention.subscribe(place.exampleId,!subscribed);
      if(currentPlace())showMetrics({...result.rows.find(row=>row.id===place.exampleId),scope:result.scope});
    }catch{counts.textContent='The subscription could not be saved.';toggle.disabled=false;}
  });
  function showMetrics(row){
    subscribed=row?.subscribed??null;
    toggle.disabled=subscribed===null;
    toggle.textContent=subscribed?'Unsubscribe':'Subscribe';
    counts.textContent=row?.subscribers==null?'Compilation activity is unavailable.':
      (row.scope==='device'?'On this device':'In this world')+' · '+row.subscribers+' subscribers · '+row.usage+' plays';
  }
  toggle.disabled=true;
  const helm=[];
  if(world.reachableCity(place.exampleId)){
    const [field,course]=makeSelect('Plate course',[['auto','Automatic genre route'],['north','Clear north'],
      ['south','Clear south'],['west','Clear west'],['east','Clear east']],'auto');
    const status=tex('p','');status.setAttribute('role','status');
    const apply=button('Set plate course',async()=>{
      if(!currentPlace() || apply.disabled)return;
      apply.disabled=true;
      try{
        await world.steerCity(place.exampleId,course.value);
        status.textContent=course.value==='auto'?'Automatic genre route resumed.':'Plate is steering '+course.value+'.';
      }catch(error){status.textContent=error.message;}
      finally{apply.disabled=false;}
    });
    helm.push(field,apply,status);
  }
  openDialog('landmark',place.name,...(place.exampleBasis?[tex('p',place.exampleBasis)]:[]),counts,
    list(...buttons,toggle,...helm,button(backLabel??(back===closeDialog?'Back to play':'Back to inactive compilations'),back)),archivePanel());
  void cityAttention.read([place.exampleId]).then(metrics=>{if(currentPlace())showMetrics(metrics.get(place.exampleId));})
    .catch(()=>showMetrics(null));
}
function openCommunityMaps(){
  openBonusMap({openDialog,tex,button,list,back:openCreatorArea,workshop,mounted:workshopCandidates,
    editor(changed){if(changed===true)refreshWorkshopWorld();openWorkshop();},
    async visit(id){
      closeDialog();
      try{if(!await world.go({id}))toast('This map is unavailable in the current world.');}
      catch{toast('This map could not be reached.');}
    },
    spiral:()=>openSpiralBoards(),outside:()=>openOutsideCatalog(null,openCommunityMaps),
    compilations:()=>world.exampleCandidates,
    inspectCompilation:(place,back)=>openCityCompilation(place,back,'Back to city compilations'),
    notify:toast,play:startBonus,playChapter:startSingleBonus,playable:id=>BONUS_MAPS.some(map=>map.id==='bonus-'+id)});
}
function startSingleBonus(chapterId){
  if(!localCourtyard(game.getState(),world.status())){toast('Enter the local courtyard to play a bonus chapter.');return;}
  closeDialog();takeControl();
  if(!game.enterBonusChapter(chapterId)){toast('This chapter could not be opened.');return;}
  if(freeFlight())switchPlateView('follow');
}
function startBonus(){
  if(!localCourtyard(game.getState(),world.status())){
    toast('Enter the local courtyard to start AiAi’s journey.');
    return;
  }
  enter(BONUS_MAPS[0].id);
  if(freeFlight())switchPlateView('follow');
}
function openBonus(){return buildBonusPage(openDialog);}
function buildBonusPage(present){
  present('bonus-story',bonusRoute.title,
    tex('p',bonusRoute.premise),
    tex('p','Roll with the movement controls. Follow the gold marker. The return action is available throughout the journey.'),
    button('Play as AiAi',startBonus,'start'),
    ...BONUS_MAPS.map(map=>button('Play one chapter · '+bonusRoute.chapters[map.bonus.chapter].game,()=>startSingleBonus(map.bonus.chapterId))));
}
function openCreatorArea(){return buildCreatorAreaPage(openDialog);}
function buildCreatorAreaPage(present) {
  const districts=world.places.filter(place=>place.type==='district');
  const [area,areaSelect]=makeSelect('Creator area',districts.map(p=>[p.id,p.name]),'creator-start');
  const items=[button('Community maps and Subgame Zero Bonus',openCommunityMaps),area,button('Visit area',()=>{closeDialog();world.go({id:areaSelect.value});})];
  for(const cut of creatorCourses.values())
    items.push(button(cut.campaign+' supercut · '+cut.name,()=>{closeDialog();world.go(cut);}));
  present('creator-area','Creator area',...items,button('Back to destinations',openWorld));
}
function openLocalConnection(){return buildLocalConnectionPage(openDialog);}
function buildLocalConnectionPage(present){
  if(!world.canCapture())return;
  const model=world.localConnection;
  const [connection,link]=makeSelect('Local transport model',[
    ['local','Local authority'],['auto','Automatic proximity handoff'],['internet','Internet'],['wifi-peer','Wi-Fi peer']
  ],model.link);
  const [destination,load]=makeSelect('Rat Race destination load',[
    ['open','Open area'],['crowded','Crowded · 5 Hz'],['turn','Turn Cloud · 0.5 Hz'],['closed','At capacity · 0.5 Hz']
  ],model.load);
  const [requested,rate]=makeSelect('Requested shared rate',[
    ['auto','Automatic'],...[120,60,30,20,10,5,1,.5].map(hz=>[String(hz),hz+' Hz'])
  ],model.rate);
  const reading=tex('p','');
  const update=()=>{
    const current=world.localConnection;
    reading.textContent='Current local model · '+current.transport+' · '+current.hz+' Hz';
  };
  for(const select of [link,load,rate])select.onchange=()=>{
    if(!world.configureLocalConnection({link:link.value,load:load.value,rate:rate.value})){closeDialog();return;}
    update();
  };
  update();
  present('local-connection','Connection & crowd',connection,destination,requested,reading,button('Back to destinations',openWorld));
}
function openWorld() {
  if (isHollowSoul()) return;
  renderer.prelinkDemo?.();
  scheduleCityExamples();
  renderWorldMenu();
}
function renderWorldMenu(){return buildWorldMenuPage(openDialog);}
function buildWorldMenuPage(present) {
  const phase=game.getState(),activity=phase.map.worldActivity;
  const choices=activity ? [] : world.places.filter(place=>!place.url && (place.type!=='district' || place.exampleId)).map(place=>button(place.name,()=>{
    closeDialog();world.go(place.exampleRouteId?{id:place.exampleRouteId}:place);
  }));
  if(!activity)choices.unshift(button('Tectonic plate editor',openWorkshop));
  if (world.canSpectate && (!activity || activity==='rat'))choices.push(button('Watch Rat Race',watchRatRace));
  if (world.canEditPlaces()) choices.push(button('Community plates',()=>openLinkPlates()));
  if(!activity)choices.push(button('Local world & Bot-Bot Mafia',openLocalPopulation));
  for (const [label,cmd] of world.actions) choices.push(button(label,()=>{
    closeDialog();runWorldAction(cmd);
  }));
  choices.push(...nameCommands(),button('Scene snapshots',openSnapshots),
    button('Back to play',closeDialog));
  // The command board assigns unused physical keys in menu order. Append new destinations.
  if(!activity)choices.push(button('Restaurants & routing',openRouting),button('Housing & furniture',openHousing),button('Engine tutorial',openTutorial));
  if(localCourtyard(game.getState(),world.status()))choices.push(button('Dev Spiral boards',openSpiralBoards));
  if(!activity)choices.push(button('Creator area',openCreatorArea));
  if(!activity)choices.push(button('Portal network',openPortalNetwork));
  if(world.canCapture())choices.push(button('Connection & crowd',openLocalConnection));
  if(!activity)choices.push(button('Axiom Gauge · Game museum',openMuseum));
  if(!activity && world.exampleCandidates.some(place=>!place.exampleActive))choices.push(button('Inactive compilations',openInactiveCompilations));
  if(!activity)choices.push(button('Compilation archive',()=>openDialog('landmark','Compilation archive',archivePanel(),button('Back to destinations',openWorld))));
  if(tourAvailable())choices.push(button('Two-bot courtyard tour',openCourtyardTour));
  if(phase.ratRaceActive)choices.push(button(phase.raceExteriorVisible?'Hide exterior':'Show exterior',()=>{
    closeDialog();
    game.setRaceExteriorVisible(!phase.raceExteriorVisible);
  }));
  if(canBookJungle(phase))choices.push(button('Race tickets',()=>buildJungleTickets(openDialog)));
  present('world','World’s Fastest',...(world.summary?[tex('p',world.summary)]:[]),list(...choices));
}
function canBookJungle(state){
  if(state.mode!=='play'||!state.map.worldFoundation||state.mapId!==hubId)return false;
  const start=world.jungleStart;
  return world.jungle?.active() || !!(start && state.map.sharedJungle?.raceRecordId===start.course &&
    state.map.space.terrainRevision===start.terrain && !game.runningMovementBranch && !world.recorder.frozen);
}
// Play → Use has a start target only on the rider's actual assigned support.
// This is a read-only offer. The committed rider and tick belong to lockStart.
function startUseTarget(state){
  if(state.mode!=='play' || state.map!==game.courtyardMap || !state.map.worldFoundation ||
     !game.driving.manual || !world.playerName || game.runningMovementBranch || world.recorder.frozen)return null;
  const shared=world.jungleStart,session=world.jungle;
  let ticket=session?.ticket;
  if(shared){
    const id=shared.lockId,mark=shared.view?.booking?.mark;
    if(!id || !mark || !canBookJungle(state) || state.ratRaceActive ||
       JSON.stringify(mark)!==JSON.stringify(state.map.sharedJungle.lineup.seats[mark.number-1]))return null;
    ticket={id,number:mark.number,shared};
  }else if(!state.ratRaceActive || ticket?.kind!=='race' || ticket.phase!=='reserved' || ticket.startLock ||
     session.blocked || session.pendingResume || !session.active())return null;
  const seat=state.map.sharedJungle.lineup.seats[ticket.number-1];
  if(seat?.number!==ticket.number || !occupiesStartingBlock(state.map.space,seat,state.actor))return null;
  // An existing interaction owns its press even if the interaction fails.
  if(ratLens || program || raceSpectator || world.watching || freeFlight() || isHollowSoul() ||
     (world.portalState?.realm && world.portalState.realm!=='world') || state.map.waitRoom ||
     state.map.cabinetExhibit || state.map.worldActivity || state.map.engineTutorial ||
     state.nearDeviceId || state.arcadeRide || state.bonus || state.monkey?.canUse ||
     state.passage || state.storyPad || nearbyRoom || world.waitRooms.state().currentId ||
     districtServiceAt(state,true) || atBonusEntrance(state.actor) || atRestaurant() ||
     world.nearby(state.actor))return null;
  return ticket;
}
function ticketLine(ticket){
  if(!ticket)return '';
  if(ticket.phase==='reserved'){
    const place=ticket.kind==='race'?'Level One · Block '+ticket.number:
      ticket.kind==='advance'?'Level Two · Peaks · Race':'Level Two · Peaks · Spectator';
    const lock=ticket.startLock==='held'?' · Locked · Stay inside':
      ticket.startLock==='broken'?' · Lock broken':ticket.id===offeredStart?' · Use to lock':'';
    return place+lock+' · Go in '+world.jungle.countdown+' s';
  }
  if(ticket.phase==='forfeit')return 'False start · Entry void · Ticket forfeited';
  if(ticket.kind==='advance' && ticket.phase==='finished')
    return 'Peaks · Place '+ticket.place+(ticket.place===1?' · Level Three':'');
  if(ticket.phase==='finished')return 'Place '+ticket.place+' · '+(ticket.coins+ticket.extra)+' Globs'+
    (ticket.full && ticket.place===1?' · Level Two pass':'');
  return ticket.phase==='racing'?'Level One · Racing':'';
}
// Discovery builds detached keyboard pages. Only a mounted button may
// request a read or booking from the original admitted connection.
function sharedJungleTickets(start){
  const view=start.view,booking=view?.booking,choices=[];
  let readLabel=view?'Check '+view.count+'/'+view.capacity:'Check ticket';
  const notes=['Private Level One rehearsal','GO tick '+start.go];
  if(booking && start.lockStatus)notes.push(start.lockStatus);
  if(view)notes.push(view.count+' of '+view.capacity+' reserved');
  if(booking){
    const mark=game.courtyardMap.sharedJungle.lineup.seats[booking.mark.number-1];
    if(JSON.stringify(mark)!==JSON.stringify(booking.mark)){
      notes.push('The registered mark differs. Check the World version.');
      readLabel='Check version';
    }else{
      notes.push('Block '+mark.number+' · Owner '+booking.owner+' · Driver '+booking.driver);
      readLabel='Check block '+mark.number;
    }
  }
  if(view?.closed)notes.push('Booking ended.');
  let pending=false;
  function action(label,key,op){
    const control=button(label,async()=>{
      const mounted=()=>currentDialog==='jungle-tickets' && panelBody.contains(control) &&
        (panel.open || touchDeck?.pageId==='plate-jungle-tickets') &&
        world.jungleStart===start && canBookJungle(game.getState());
      if(pending||!mounted())return;
      pending=true;
      try{
        await start.request(op);
        if(mounted())buildJungleTickets(openDialog);
      }catch{
        if(mounted())toast('Booking not confirmed. Check your ticket.');
      }finally{pending=false;}
    });
    control.dataset.ticketKey=key;
    // Nested QWERTY renders the key label. Keep the remapped command stable.
    if(op==='read')control.dataset.bindingLabel='Check ticket';
    choices.push(control);
  }
  if(!booking&&!view?.closed&&(!view||view.count<view.capacity))action('Reserve block','KeyU','book');
  action(view?.closed&&!booking?'Booking ended':readLabel,'KeyI','read');
  return {choices,notes};
}
function buildJungleTickets(present){
  const jungle=world.jungle;
  if(!canBookJungle(game.getState()))return;
  if(world.jungleStart){
    const {choices,notes}=sharedJungleTickets(world.jungleStart);
    return presentJungleTickets(present,choices,notes,-1);
  }
  const {globs,banked,claims,ticket,holder,winner,peaks}=jungle.status;
  const notes=[globs+(globs===1?' Glob':' Globs')+' · Banked '+banked+' · Level Two passes '+claims];
  if(holder)notes.push('Jungle Skybox · '+holder+(winner?' · Winner '+winner:''));
  if(peaks)notes.push('Peaks · Winner '+peaks.winner);
  const current=ticketLine(ticket);
  const clock=ticket?.phase==='reserved' && !jungle.pendingResume?notes.length:-1;
  if(current && !jungle.pendingResume)notes.push(current);
  const choices=[];
  let pending=false;
  function reserve(kind,label,resuming=false){
    const control=button(label,async()=>{
      const mounted=()=>currentDialog==='jungle-tickets' && panelBody.contains(control) &&
        (panel.open || touchDeck?.pageId==='plate-jungle-tickets');
      if(pending || !mounted())return;
      pending=true;
      try{
        await jungle.prepare(kind);
        if(!mounted() || !canBookJungle(game.getState()))return;
        const booked=resuming?(jungle.resume(demoSave?.racePlayer) && jungle.ticket):jungle.request(kind);
        if(!booked){buildJungleTickets(openDialog);return;}
        closeDialog();
        if(booked.phase==='reserved' && (integrated || commandBoard))ticketStatus(game.getState());
        else toast(ticketLine(booked));
      }catch{
        if(mounted())toast(kind==='race'?'Race field unavailable.':'Peaks unavailable.');
      }finally{pending=false;}
    });
    // Use fully visible keys on both default boards. keyLayout gives a
    // saved binding precedence, even for a deliberately offscreen key.
    control.dataset.ticketKey=({race:'KeyU',advance:'KeyI',spectator:'KeyO'})[kind];
    control.dataset.bindingLabel=kind==='race' && !resuming?'Level One · 1 Glob':label;
    if(!resuming)control.textContent=({race:'Race',advance:'Pass',spectator:'Watch'})[kind]+' · '+label;
    choices.push(control);
  }
  if(jungle.blocked)notes.push('Saved race unavailable. The original file is unchanged.');
  else if(jungle.pendingResume){
    const place=ticket.kind==='race'?'Level One · Block '+ticket.number:
      ticket.kind==='advance'?'Level Two · Peaks':'Level Two · Spectator';
    reserve(ticket.kind,'Resume '+place,true);
  }else if(ticket?.phase!=='reserved' && ticket?.phase!=='racing'){
    reserve('race',globs?'Level One · 1 Glob':'Level One · Free ticket');
    if(claims)reserve('advance','Level Two · Use pass');
    reserve('spectator','Level Two · Spectator');
  }
  presentJungleTickets(present,choices,notes,clock);
}
function presentJungleTickets(present,choices,notes,clock){
  const back=button('Back to destinations',openWorld),play=button('Back to play',closeDialog);
  back.dataset.ticketKey='KeyP';play.dataset.ticketKey='KeyL';
  choices.push(back,play);
  present('jungle-tickets','Race tickets',...notes.map((note,i)=>tex('p',note,i===clock?'ticket-clock':'')),list(...choices));
}
function refreshTicketPage(state,line){
  const keys=touchDeck?.pageId==='plate-jungle-tickets';
  if(!keys && !panel.open)return;
  const note=panelBody.querySelector('.ticket-clock');
  if(!note)return;
  // A missed start enables a new entry. Rebuild the available commands
  // at the signal, without opening a new dialog or clearing held inputs.
  if(world.jungle.countdown==null && canBookJungle(state)){
    const focus=panel.open && panelBody.contains(document.activeElement) && document.activeElement.dataset.ticketKey;
    buildJungleTickets((id,title,...children)=>{
      panelBody.replaceChildren(...children);
      if(keys)showDialogKeys(id,title);
      if(focus)panelBody.querySelector('[data-ticket-key="'+focus+'"]')?.focus();
    });
    return;
  }
  if(note.textContent===line)return;
  note.textContent=line;
  if(keys)showDialogKeys('jungle-tickets',$('panel-title').textContent);
}
function openLinkPlates(selectedId) {
  if (!world.canEditPlaces()) {closeDialog();openWorld();return;}
  const scope=world.plateScope;
  let displayed=world.places;
  const cities=displayed.filter(p=>p.type==='city');
  const [field,select]=makeSelect('Community plate',cities.map(p=>[p.id,p.name]),selectedId ?? world.sharedPlateId ?? world.activePlateId ?? cities[0].id);
  const detail=tex('p','');
  detail.style.overflowWrap='anywhere';
  const selected=()=>world.places.find(p=>p.id===select.value);
  const currentScope=()=>scope===world.plateScope && world.canEditPlaces();
  let characterControls,refreshCharacter;
  function describe() {
    const p=selected();
    if(p) detail.textContent=(world.live()?'Shared support ':'Local support ')+world.placeSupport(p.id)+(p.url?' · '+p.url:'');
    refreshCharacter?.();
  }
  select.addEventListener('change',describe);
  describe();
  const form=document.createElement('form');
  form.className='menu-list';
  function entry(title,type,length) {
    const label=tex('label',title,'field-label'), input=document.createElement('input');
    input.type=type;input.required=true;input.maxLength=length;
    label.append(input);form.append(label);
    return input;
  }
  const name=entry('Place name','text',54),url=entry('Web address','url',2048);
  const submit=tex('button','Create link plate','start');submit.type='submit';
  const status=tex('p','');status.setAttribute('role','status');
  form.append(submit,status);
  const vote=button(world.live()?'Add shared support':'Add local support',()=>change('vote'));
  async function change(kind) {
    if (!currentScope() || submit.disabled) return;
    submit.disabled=vote.disabled=true;
    status.textContent=world.live()?'Saving to the shared world…':'';
    try {
      const id=kind==='vote' ? await world.supportPlace(select.value) : await world.addPlace(name.value,url.value);
      if (!form.isConnected || scope!==world.plateScope) return;
      if (kind==='add') {form.reset();refreshLinkOptions(id);}
      else {refreshLinkOptions();describe();}
      status.textContent=kind==='add'?'Plate created.':'Support added.';
    } catch(error){if(form.isConnected) status.textContent=error.message;}
    finally {submit.disabled=vote.disabled=false;}
  }
  form.addEventListener('submit',event=>{event.preventDefault();void change('add');});
  const visit=button('Visit plate',()=>{
    const p=selected();
    if(!p || !currentScope()){closeDialog();openWorld();return;}
    closeDialog();world.go(p);
  });
  if (world.live()) {
    const participate=button('Play on shared plate',()=>{
      if (currentScope() && world.playSharedPlate(select.value)) closeDialog();
    });
    const leave=button('Leave shared plate',()=>{
      if (currentScope() && world.leaveSharedPlate()) closeDialog();
    });
    const visibility=document.createElement('div');
    let previousRoster;
    refreshCharacter=()=>{
      participate.hidden=!world.canPlaySharedPlate || world.sharedPlateId===select.value;
      leave.hidden=world.sharedPlateId!==select.value;
      const roster=world.visibilityPeers, signature=JSON.stringify(roster);
      if (signature===previousRoster) return;
      previousRoster=signature;
      visibility.replaceChildren();
      for (const peer of roster) {
        const toggle=button(peer.forced?peer.name+' · Visible on this plate':(peer.hidden?'Show ':'Hide ')+peer.name,()=>{
          if (!currentScope()) return;
          world.setPeerHidden(peer.id,!peer.hidden);
          refreshCharacter();
        });
        toggle.disabled=peer.forced;
        visibility.append(toggle);
      }
    };
    characterControls=list(participate,leave,visibility);
    refreshCharacter();
  } else {
    let pendingDelete=null;
    const play=button('Play on plate',()=>{
      if (currentScope() && world.enterPlate(select.value)) closeDialog();
    });
    const park=button('Leave plate and park character',()=>{
      if (currentScope() && world.activePlateId===select.value && world.leavePlate()) closeDialog();
    });
    const remove=button('Delete plate character',()=>{
      const place=selected();
      if (!currentScope() || !place || !world.hasPlate(place.id)) return;
      pendingDelete=place.id;
      question.textContent='Delete the character at '+place.name+'?';
      confirmBox.hidden=false;
      remove.hidden=true;
      keep.focus();
    });
    const question=tex('p','');
    const keep=button('Keep character',()=>{refreshCharacter();remove.focus();});
    const confirm=button('Confirm deletion',()=>{
      const id=pendingDelete;
      if (!currentScope() || !id || id!==select.value || !world.hasPlate(id)) return;
      if (world.deletePlate(id)) {
        status.textContent='Character deleted at '+selected().name+'.';
        refreshCharacter();
        play.focus();
      }
    });
    const confirmBox=list(question,keep,confirm);
    characterControls=list(play,park,remove,confirmBox);
    refreshCharacter=()=>{
      const active=world.activePlateId===select.value, saved=world.hasPlate(select.value);
      play.textContent=saved?'Resume on plate':'Play on plate';
      play.hidden=active;
      park.hidden=!active;
      remove.hidden=!saved;
      pendingDelete=null;
      confirmBox.hidden=true;
    };
    refreshCharacter();
  }
  refreshLinkOptions=id=>{
    if (!currentScope()) {closeDialog();return;}
    if (displayed===world.places && !id) {
      if (world.live()) refreshCharacter?.();
      return;
    }
    displayed=world.places;
    const value=id ?? select.value;
    select.replaceChildren(...displayed.filter(p=>p.type==='city').map(p=>new Option(p.name,p.id)));
    if (displayed.some(p=>p.id===value)) select.value=value;
    describe();
  };
  openDialog('link-plates','Community plates',field,detail,visit,...(characterControls?[characterControls]:[]),vote,form);
}
function openSnapshots() {
  if(commandBoard){
    if(panel.open)closeDialog();
    openDevelopmentCommands({...startFeature('Saved work'),movementLibrary,workshop,
      inspectGeometry:selection=>renderer?.fields?.inspectGeometry?.(selection)});
    return;
  }
  const view=createSnapshotPanel(snapshot=>{
    const file=selectedScene();
    return resumeAfterField(snapshot,()=>panel.open && panelBody.contains(view) && selectedScene()===file,()=>{
      if (world.restore(snapshot)) { closeDialog(); takeControl(); }
    });
  },world.capture,world.canCapture(),world.recorder);
  openDialog('snapshots','Scene snapshots',view);
}
function resumeAfterField(snapshot,current,apply){
  // Restore the body and clock together. A finish on the first step needs
  // the same recorded opponents as an explicit Race tickets resume.
  const ticket=snapshot?.sharedPlate?.jungleSchedule?.ticket;
  const jungle=world.jungle;
  if(!jungle || jungle.fieldReady || ticket?.kind!=='race' ||
      !['reserved','racing'].includes(ticket.phase))return apply();
  return jungle.prepare().then(()=>{
    if(current())return apply();
  },()=>{
    if(current())toast('Race field unavailable.');
  });
}
function openLocalPopulation(){
  sandbox.enableLocalActors?.();
  openDialog('sandbox','Local world',sandboxPanel(sandbox),button('Back to destinations',openWorld));
}
function localCourtyard(state,session){
  return state.mapId===hubId && !state.map.waitRoom && !world.live() &&
    session.mode!=='joining' && session.connection!=='retrying' && !isHollowSoul();
}
function runWorldAction(cmd){
  // Race again can restart the timer without changing the current map.
  const restart=cmd==='enterCourse' && game.getState().map.worldActivity==='course';
  if(world.action(cmd) && restart && freeFlight())switchPlateView('follow');
}
const localCourseId='rat-028';
function localPlayMetadata(){
  return {courseName:knownMaps.get(localCourseId).name,stages:PLATE_MAPS.filter(map=>map.campaign==='Subgame Zero').length,
    lessons:EngineLessons.lessons.length,demoSave,bonus:true,resume:Boolean((demoSave?.canResume??demoSave?.canCheckpoint)&&savedLocalPlayer())};
}
function discoverLocalPlayCommands(){
  if(!localCourtyard(world.view(game.getState()),world.status()))return [];
  return localPlayChoices(localPlayMetadata()).filter(entry=>entry.available!==false).map(entry=>({
    id:'page.local-play.'+entry.id,label:entry.label+' · Local play',keywords:entry.description,searchOnly:true,
    run:()=>openLocalPlay(entry.id)
  }));
}
function openLocalPlay(commandId){
  const state=world.view(game.getState());
  if(!localCourtyard(state,world.status())){
    toast('Local play opens in the single-player courtyard.');
    return;
  }
  sandbox.enableLocalActors?.();
  void demoSave?.enterDemo();
  const metadata=localPlayMetadata();
  const runCourse=()=>loadCabinetScene(devices.get('subgame-2'),()=>enter(localCourseId),localCourseId);
  const snapshot=()=>{
    const population=sandbox.population.counts(), wallet=sandbox.population.economy();
    const housing=sandbox.housing.view();
    return {bots:population.localBots,residents:population.localPeople,
      homes:housing.homes.length,deliveries:housing.deliveries,credits:wallet.credits,
      surveys:wallet.tasks,rooms:world.waitRooms.state().rooms.length};
  };
  sandbox.housing.attach(game.getState().map);
  const view=localPlayPanel({
    ...metadata,bestTime:()=>{
      const ticks=raceRecords.get(localCourseId);
      return ticks?raceTime(ticks):null;
    },
    runCourse,snapshot,
    resume:metadata.resume || (demoSave?.pendingCheckpoint && savedLocalPlayer())?()=>{
      if(!(demoSave?.canResume??demoSave?.canCheckpoint))return;
      function restore(snapshot){
        const resumed=demoSave.canCheckpoint && world.jungle?.resumePlayer(demoSave.racePlayer);
        if(!resumed)snapshot??=savedLocalPlayer();
        if(resumed || (snapshot && world.restore(snapshot))){
          closeDialog();takeControl();rememberLocalPlayer=true;
        }
      }
      if(!demoSave.canCheckpoint || !world.jungle || world.jungle.fieldReady)return restore();
      const snapshot=savedLocalPlayer();
      if(!snapshot)return;
      const current=()=>panel.open && panelBody.contains(view) && demoSave.canCheckpoint &&
        localCourtyard(game.getState(),world.status()) && JSON.stringify(savedLocalPlayer())===JSON.stringify(snapshot);
      return resumeAfterField(snapshot,current,()=>restore(snapshot));
    }:null,
    campaign:()=>{closeDialog();openDevice(devices.get('subgame-0'));},
    bonus:openBonus,
    proof:()=>{closeDialog();runWorldAction('enterCourse');},
    housing:openHousing,population:openLocalPopulation,tutorial:openTutorial
  });
  openDialog('local-play','Local play',view);
  if(typeof commandId==='string')view.querySelector('[data-local-command="'+CSS.escape(commandId)+'"]:not([hidden])')?.focus();
}
function openHousing(){
  if(game.getState().mapId!==hubId){toast('Return to the courtyard to open Housing & furniture.');return;}
  if(!world.live()){sandbox.enableLocalActors?.();sandbox.housing.attach(game.getState().map);}
  openDialog('housing','Housing & furniture',housingPanel(sandbox.housing,{
    actor:()=>game.getState().actor,
    close:()=>{closeDialog();takeControl();}
  }),button('Back to destinations',openWorld));
}
function openRouting(){
  const stops=sections();
  const [field,select]=makeSelect('Restaurant',stops.map(s=>[s.id,s.name]),atRestaurant()?.id);
  const inspect=button('View restaurant',()=>{
    const stop=sections().find(s=>s.id===select.value);
    if(stop)openRestaurant(stop);
  });
  const order=restaurantOrders.current;
  openDialog('routing','Restaurants & routing',field,inspect,
    ...(order?[tex('p',describeFoodOrder(order))]:[]),button('Inspect resident routes and hunger',openLocalPopulation),
    createRouteImportPanel(),createFoodCustodyPanel(),button('Back to destinations',openWorld));
}
function describeFoodOrder(order){
  const receiver=sections().find(s=>s.id===order.recipient)?.name ?? order.recipient;
  return order.status==='delivered' ? 'Received intact · '+order.payloadId+' · '+receiver :
    'In transit · '+order.payloadId+' → '+receiver;
}
function openRestaurant(stop){
  const stops=sections(),present=atRestaurant()?.id===stop.id;
  const items=[tex('p','Menu · '+stop.menu.join(' / '))];
  const order=restaurantOrders.current;
  if(order)items.push(tex('p',describeFoodOrder(order)));
  function atCounter(act){
    const current=atRestaurant();
    if(current?.id!==stop.id){toast('Approach the restaurant counter.');return;}
    try{act(current);openRestaurant(current);}
    catch(error){toast(error.message);}
  }
  if(present && order?.status==='in-transit' && order.recipient===stop.id){
    items.push(button('Hand over intact food',()=>atCounter(current=>
      restaurantOrders.receive(current,sandbox.population.counts().clock))));
  }else if(present && order?.status!=='in-transit'){
    // In-game orders always have a receiving counter that survives catalog changes.
    const destinations=stops.filter(s=>s.id!==stop.id && !s.placeId.startsWith('link-'));
    const [menu,food]=makeSelect('Food to carry',stop.menu.map(dish=>[dish,dish]),stop.menu[0]);
    const [field,recipient]=makeSelect('Deliver to',destinations.map(s=>[s.id,s.name]),destinations[0].id);
    items.push(menu,field,button('Pick up food for delivery',()=>atCounter(current=>{
      const dest=sections().find(s=>s.id===recipient.value);
      if(!dest)throw new Error('This destination has moved.');
      sandbox.population.checkpoint();
      restaurantOrders.pickUp(current,dest,food.value,sandbox.population.counts().clock);
    })));
  }else if(!present){
    const place=world.places.find(p=>p.id===stop.placeId);
    items.push(tex('p',place?'Approach the marked counter inside '+place.name+'.':'The counter is on the south side of the Backup Strats arcade.'));
    if(place)items.push(button('Visit '+place.name,()=>{closeDialog();world.go(place);}));
  }
  items.push(button('Restaurants & routing',openRouting),button('Back to play',closeDialog));
  openDialog('restaurant',stop.name,...items);
}
let lessonOpen=false,lessonTeacher='B0001',lastLessonRoom=null;
function openTutorial(){
  if(program || isHollowSoul())return;
  if(game.getState().mapId!==TUTORIAL_ID)enter(TUTORIAL_ID);
  else closeDialog();
}
function teachLesson(id){
  const state=game.getState(),room=tutorialRoomAt(state.map,state.actor);
  if(!room || room.id!==id || program)return;
  closeDialog();
  releaseInputs();
  lessonOpen=true;
  EngineLessonPanel.open(id,{game,bot:lessonTeacher,population:sandbox?.population,
    openEditor:()=>{enter(hubId);if(game.getState().mapId===hubId)openWorkshop();},
    openGauge:()=>{
      enter(hubId);
      if(game.getState().mapId!==hubId)return;
      if(!world.live())game.placeActor(axiomWorldArrival,{arrival:true});
      gauge.show();
    },
    travel:travelLesson,onBotChange:name=>{lessonTeacher=name;},
    onClose:()=>{lessonOpen=false;if(shellActive())canvas.focus({preventScroll:true});}});
}
function travelLesson(id){
  const room=tutorialMap.tutorial.rooms.find(r=>r.id===id);
  if(!room)return false;
  if(lessonOpen)EngineLessonPanel.close();
  if(game.getState().mapId!==TUTORIAL_ID)openTutorial();
  if(game.getState().mapId!==TUTORIAL_ID)return false;
  game.placeActor({x:room.x,y:room.y,z:room.z+26,lookX:0,lookZ:-1024},{arrival:true});
  previousHud='';updateHud(game.getState());
  teachLesson(id);return true;
}
function tutorialView(state){
  if(!state.map.engineTutorial){lastLessonRoom=null;return null;}
  const room=tutorialRoomAt(state.map,state.actor),lab=room?.station?EngineLessonPanel.movementLab(game):null;
  if(room?.id!==lastLessonRoom){
    if(lab && room.property)lab.select(room.property);
    lastLessonRoom=room?.id;
  }
  return {room:room?.id??null,teacher:lessonTeacher,poses:lab?.sample()??[]};
}
function visitJunction(junction){
  const options=[junction.from,junction.to].map(id=>{
    const lesson=tutorialMap.tutorial.rooms.find(r=>r.id===id);
    return button(lesson.title,()=>{closeDialog();travelLesson(id);});
  });
  openDialog('tutorial-crossing','Related lessons',list(...options,button('Back to gallery',closeDialog)));
}
function pickLandmark(id) {
  if (program || !shellActive()) return;
  if(creatorCourses.has(id) && districtServiceAt(world.view(game.getState()),game.driving.manual)?.id===id){
    openDevice(devices.get(creatorCourses.get(id).cabinet));return;
  }
  if(id===newsroomId){
    if(!game.driving.manual || world.portalState?.realm && world.portalState.realm!=='world')return;
    const state=world.view(game.getState());
    if(state.mapId!==hubId || state.map.waitRoom)return;
    if(atNewsroomTable(state)){
      scheduleCityExamples();
      const controls=newsroom.open(world.view(game.getState()),performance.now());
      if(controls)openDialog(newsroomId,'Plate forecast',controls,button('Lighting survey desk',openLightingSurvey));
    }else{
      openDialog('landmark','Tectonic newsroom',button('Visit the forecast table',()=>{closeDialog();world.go({id});}));
    }
    return;
  }
  const gaugePick=activateAxiomWorld(id);
  if(gaugePick){
    if(gaugePick.type!=='page')gauge.show(gaugePick.type==='entry'?gaugePick.id:undefined);
    return;
  }
  if(id===TUTORIAL_GATE.id){openTutorial();return;}
  if(id.startsWith('lesson/')){teachLesson(id.slice(7));return;}
  const stop=sections().find(s=>s.id===id);
  if(stop){openRestaurant(stop);return;}
  const place=world.places.find(p=>p.id===id);
  if (!place) return;
  if(place.exampleId && world.nearby(game.getState().actor)?.id===id){openCityCompilation(place);return;}
  if(id==='creator-start' && world.nearby(game.getState().actor)?.id===id){
    openDialog('shared-start','Shared starting area',list(
      button('Subgame Zero',()=>openDevice(devices.get('subgame-0'))),
      button('Rat Race',()=>openDevice(devices.get('subgame-2'))),
      button('Back to play',closeDialog)));
    return;
  }
  if(id==='creator-hollow' && world.nearby(game.getState().actor)?.id===id){
    openDevice(devices.get('hollow-soul'));return;
  }
  if(id==='rat'){
    const nearby=world.nearby(game.getState().actor)?.id===id;
    openDialog('landmark',place.name,button(nearby?'Enter Rat Race':'Visit '+place.name,()=>{
      closeDialog();if(nearby){takeControl();world.interact(place);}else world.go(place);
    }),button('Watch Rat Race',watchRatRace));
    return;
  }
  if (world.nearby(game.getState().actor)?.id===id) {takeControl();world.interact(place);}
  else openDialog('landmark',place.name,button('Visit '+place.name,()=>{closeDialog();world.go(place);}));
}
function interact() {
  if(ratLens){
    if(!ratLens.focus())openRatMapCommands();
    else {touchDeck?.refresh();loadoutRepaint=true;}
    return true;
  }
  if(game.mapId===hubId && !game.driving.manual)return false;
  if(world.portalState?.realm && world.portalState.realm!=='world'){openPortalNetwork();return true;}
  if(game.getState().map.cabinetExhibit && transfer){
    const state=game.getState(),gate=exhibitGate(state.map,state.actor);
    if(!gate)return false;
    void finishCabinetTransfer(gate==='enter');return true;
  }
  if (isHollowSoul()) return cabinetInput('use');
  if(world.waitRooms.available() && world.waitRooms.state().currentId){
    openChat(nearbyRoom?.id);return true;
  }
  const state=world.view(game.getState());
  const service=districtServiceAt(state,game.driving.manual);
  if(localCourtyard(state,world.status()) && atBonusEntrance(state.actor)){openBonus();return true;}
  if(service?.id?.startsWith('arrival-')){openArrivalInspection(service.id);return true;}
  if(service?.id===newsroomId){pickLandmark(newsroomId);return true;}
  if(state.map.engineTutorial){
    const room=tutorialRoomAt(state.map,state.actor),junction=tutorialJunctionAt(state.map,state.actor);
    if(room){teachLesson(room.id);return true;}
    if(junction){visitJunction(junction);return true;}
    if(atTutorialExit(state.map,state.actor)){
      // The registered World restores its parked body on entry. Its ground
      // has no legacy tutorial terrace at the old door coordinates.
      if(enter(hubId) && !world.live() && !game.getState().map.worldFoundation)
        game.placeActor({...TUTORIAL_GATE,z:TUTORIAL_GATE.z+32,lookX:0,lookZ:-1024},{arrival:true});
      return true;
    }
  }
  if(service?.id===TUTORIAL_GATE.id){openTutorial();return true;}
  const stop=atRestaurant();
  if (stop){openRestaurant(stop);return true;}
  if(service){pickLandmark(service.id);return true;}
  if (game.interact()) return true;
  const local=game.getState();
  if (local.mapId===hubId) {
    const place=world.nearby(local.actor);
    if(place && (place.exampleId || ['rat','creator-start','creator-hollow',newsroomId].includes(place.id))){pickLandmark(place.id);return true;}
    if (place) return world.interact(place);
  }
  if (nearbyRoom && world.waitRooms.available()){openChat(nearbyRoom.id);return true;}
  if (local.map.worldActivity) {openWorld();return true;}
  const target=startUseTarget(local);
  if(!target || target.id!==offeredStart)return false;
  return (target.shared??world.jungle).lockStart(target.id);
}
function message(title, text) {
  openDialog('message', title, tex('p', text), button('Back to play', closeDialog));
}
const hollowHud=tex('section','','hollow-soul-hud');
hollowHud.setAttribute('aria-label','Hollow Soul');
hollowHud.hidden=true;
const hollowTitle=tex('h2','Hollow Soul');
const hollowReturn=button('Return to cabinet',closeHollowSoul);
const hollowStatus=tex('p','','hollow-soul-status');
hollowStatus.setAttribute('role','status');
const hollowActions=tex('div','','hollow-soul-actions');
const hollowStory=tex('div','','hollow-soul-story');
hollowHud.append(hollowTitle,hollowReturn,hollowStatus,hollowActions,hollowStory);
root.append(hollowHud);
let hollowView;
const privateEditions=createEditionConnection();
const hollowScene=createHollowSoulScene({connection:privateEditions,onChange:showHollowSoul});
const hollowMovement=['forward','backward','left','right'];
const isHollowSoul=()=>hollowScene.getState().visible;
const isMapWalk=()=>isHollowSoul() && ['design','rooms'].includes(hollowScene.getState().mode);
const isOpeningWalk=()=>{
  const hollow=hollowScene.getState();
  return isHollowSoul() && isNativeCampaign(hollow.mode,hollow.view);
};
let nextWalkStep=0;
const cabinetClock=createPlayTurnClock(120);
const cabinetDraft={choice:'continue',ability:'none',reaction:'continue',size:500,automatic:true};
const opposite={forward:'backward',backward:'forward',left:'right',right:'left',north:'south',south:'north',east:'west',west:'east'};
let cabinetDirection='wait',cabinetAction=null,cabinetMode=null,cabinetRevision=0,cabinetApplied=null;
const cabinetControls={
  get turnDraft(){return {...cabinetDraft};},
  configureTurn(change){
    if(cabinetClock.state?.phase!=='planning')return;
    Object.assign(cabinetDraft,change);cabinetClock.configure(cabinetDraft.size,cabinetDraft.automatic);
    cabinetRevision++;
  },
  submitTurn(){return cabinetClock.submit(cabinetScript());}
};
function cabinetPredictionRevision(){return cabinetRevision;}
function currentCabinetTurn(){return cabinetClock.state;}
function cabinetScript(choice=cabinetDraft.choice){
  const direction=hollowMovement.find(key=>heldSources.get(key)?.size)??cabinetDirection;
  return {direction:choice==='reverse'?opposite[direction]??'wait':choice==='stop'?'wait':direction,action:cabinetAction};
}
function* cabinetTurnPredictions(){
  if(!cabinetMode)return;
  const revision=cabinetRevision;
  for(const choice of new Set([cabinetDraft.choice,'continue','stop','reverse'])){
    const cadence=hollowScene.getState().view?.mode==='riding' ? 0.25 : 0.05;
    let index=0;
    for(const pose of hollowScene.predictTurn(cabinetScript(choice).direction,5000)){
      if(revision!==cabinetRevision)return;
      yield {...pose,choice,seconds:++index*cadence};
    }
  }
}
function cabinetInput(action){
  const turn=currentCabinetTurn();
  if(opposite[action]){
    if(cabinetDirection!==action){cabinetDirection=action;cabinetRevision++;}
  }else if(turn?.phase==='planning'){cabinetAction=action;cabinetRevision++;}
  if(turn)return false;
  const accepted=hollowScene.input(action);
  if(cabinetMode && accepted?.then)accepted.then(ok=>{if(ok)cabinetRevision++;});
  return accepted;
}
function advanceCabinetTurn(time){
  const view=hollowScene.getState();
  const mode=view.visible && isNativeCampaign(view.mode,view.view)?view.mode:null;
  if(cabinetMode!==mode){cabinetClock.reset();cabinetMode=mode;cabinetDirection='wait';cabinetAction=cabinetApplied=null;cabinetRevision++;}
  if(!mode)return;
  if(panel.open || controlsBlocked() || view.busy || view.canRetry || !view.plate){cabinetClock.suspend(time);return;}
  const link=world?.networkPressure(time)??budgetPressure(time);
  cabinetClock.advance(time,link,true,()=>cabinetScript());
  const turn=cabinetClock.state;
  if(turn?.phase==='playback' && cabinetApplied!==turn.script){
    cabinetApplied=turn.script;
    cabinetAction=null;
    const script=turn.script,modeAtSubmit=cabinetMode;
    Promise.resolve(hollowScene.submitTurn(script.direction,turn.turnSizeMs)).then(accepted=>{
      if(accepted && script.action && modeAtSubmit===cabinetMode)hollowScene.input(script.action);
    });
    cabinetRevision++;
  }
  if(!turn)cabinetApplied=null;
}

function showHollowSoul({visible,busy,status,canRetry,retryLabel,view,actions,mode}) {
  if(visible && view?.bodyStates)beginPlateBodyBudget(view.budgetSlot??mode,view.bodyStates,view.mapPlacements);
  else beginPlateBodyBudget(null,[]);
  hollowHud.hidden=!visible;
  root.classList.toggle('hollow-soul-playing',visible);
  hollowTitle.textContent=view?.roomLabel || 'Hollow Soul';
  hollowStatus.textContent=canRetry ? status : view?.designSource ? 'World design · Revision 6' :
    view?.nativeMapWalk ? 'Map exploration' : status;
  hollowStatus.hidden=!hollowStatus.textContent;
  const directionIds=['north','south','west','east'];
  const shown=canRetry ? [{action:'retry',label:retryLabel}] :
    actions.filter(action=>!action.shortcut && !directionIds.includes(action.action));
  const active=hollowHud.ownerDocument.activeElement?.dataset.hollowAction;
  if (hollowActions.childElementCount!==shown.length || shown.some((action,index)=>{
    const item=hollowActions.children[index];
    return item?.dataset.hollowAction!==action.action || item.textContent!==action.label;
  })) {
    hollowActions.replaceChildren(...shown.map(({action,label})=>{
      const control=button(label,()=>{
        if (action==='retry') hollowScene.retry();
        else cabinetInput(action);
      });
      control.dataset.hollowAction=action;
      return control;
    }));
  }
  for (const item of hollowActions.children) {
    item.setAttribute('aria-disabled',String(busy));
    if (!busy && item.dataset.hollowAction===active && document.activeElement===document.body) item.focus();
  }
  if (hollowView!==view) {
    const journalWasOpen=hollowStory.querySelector('details')?.open;
    hollowStory.replaceChildren();
    hollowView=view;
    const chapter=view?.chapter;
    if (chapter) {
      hollowStory.append(tex('strong','Mission '+chapter.number+' · '+chapter.title),
        tex('p',view.nextChapter || chapter.current));
      for (const prep of chapter.preparations || []) hollowStory.append(tex('p',prep.title+' · '+prep.objective));
    } else if (view?.returnWorks?.objective) hollowStory.append(tex('p',view.returnWorks.objective));
    appendHollowSoulState(hollowStory,view);
    for(const detail of view?.editionDetails??[])hollowStory.append(tex('p',detail));
    const instrument=view?.transferInstrument;
    if (instrument) {
      const gauge=document.createElement('meter');
      gauge.max=instrument.max; gauge.value=instrument.value;
      gauge.setAttribute('aria-label',instrument.label);
      hollowStory.append(gauge,tex('p',instrument.description));
    }
    if (view?.waterlineSurvey) hollowStory.append(tex('p',view.waterlineSurvey));
    function entry(record) {
      const section=tex('section');
      section.append(tex('strong',record.label || (record.id==='ASK_BRIN'?'Brin':'Kilnreach board')));
      for (const line of record.lines || []) {
        section.append(tex('p',line.speaker ? line.speaker+' '+line.text : line.text));
      }
      return section;
    }
    if (view?.conversation) {
      const conversation=entry(view.conversation);
      conversation.setAttribute('aria-live','polite');
      hollowStory.append(conversation);
    }
    const canExportGuest=view && mode==='guest' && location.hostname==='127.0.0.1';
    if (view?.records?.length || canExportGuest) {
      const journal=tex('details');
      journal.open=Boolean(journalWasOpen);
      journal.append(tex('summary','Journal'));
      if(canExportGuest){
        const copy=button('Download guest journal',async()=>{
          copy.disabled=true;
          try{
            const {fetchGuestJournal}=await import('./hollow-soul-session.js');
            const response=await fetchGuestJournal(),url=URL.createObjectURL(await response.blob());
            const link=document.createElement('a');
            link.download='kilnreach-journal.json';link.href=url;link.click();
            setTimeout(()=>URL.revokeObjectURL(url),60000);
          }catch(error){toast(error.cabinetMessage?error.message:'Could not download the guest journal.');}
          finally{copy.disabled=false;}
        });
        journal.append(copy);
      }
      for (const record of [...(view.records??[])].reverse()) {
        const section=entry(record);
        appendHollowSoulJournalArt(section,record);
        journal.append(section);
      }
      hollowStory.append(journal);
    }
  }
  touchDeck?.refresh();
}

function openHollowSoul(prepared) {
  if (isHollowSoul()) return;
  closeDialog();
  releaseInputs();
  const opening=hollowScene.open(prepared);
  syncShell();
  canvas.focus({preventScroll:true});
  return opening;
}

function closeHollowSoul() {
  if (!isHollowSoul()) return;
  hollowScene.close();
  releaseInputs();
  const pad=readPadKeys() || {};
  heldOnGuestExit=new Set(Object.keys(pad).filter(action=>pad[action]));
  previousHud='';
  syncShell();
  if (shellActive()) canvas.focus({preventScroll:true});
}

let transfer=null;
const chamberActions=tex('nav','','cabinet-transfer-actions');
chamberActions.hidden=true;
chamberActions.setAttribute('aria-label','Cabinet loading zone');
root.append(chamberActions);

function mountChamberActions(){
  // A queued click still belongs to the visit that mounted its button.
  const controls={};
  controls.retry=button('Retry destination',()=>{
    if(transfer?.controls===controls && !controls.retry.hidden)void prepareCabinetTransfer(transfer);
  });
  controls.back=button('Return to cabinet',()=>{
    if(transfer?.controls===controls)finishCabinetTransfer(false);
  });
  chamberActions.replaceChildren(controls.retry,controls.back);
  return controls;
}

async function prepareCabinetTransfer(current){
  if(!current || current.loading)return;
  current.loading=true;
  current.controls.retry.hidden=true;
  try{
    let ready;
    if(current.target==='hollow-soul')ready=await hollowScene.prepareEntrance(current.destination??'campaign',()=>{
      if(transfer!==current)throw Error('Left the cabinet');
    });
    else ready={plate:{map:await game.prepareMap(current.destination)}};
    if(transfer!==current)return;
    setExhibitDestination(current.zone,ready.plate);
    current.ready=ready;
  }catch(error){
    if(transfer!==current)return;
    current.controls.retry.hidden=false;
    if(error.cabinetMessage)toast(error.message);
    else if(isLocalEdition(current.destination) && [401,403].includes(error.status))
      toast('This seat could not open the local journal. Use the original browser profile and save folder.');
    else toast('Destination unavailable. Retry here or return to the cabinet.');
  }finally{current.loading=false;}
}
function loadCabinetScene(device,launch,destination=null) {
  if(!device || transfer || program)return;
  if(game.getState().mapId!==hubId){
    const target=device.targetId??device.id;
    launch(target==='hollow-soul'?destination??'campaign':undefined);
    return;
  }
  closeDialog();takeControl();releaseInputs();
  const state=world.view(game.getState());
  if(state.map.worldFoundation===true)device=state.devices.find(d=>d.id===device.id)??device;
  const zone=cabinetExhibit(state,device,renderer.viewState().zoom,knownMaps.get(destination));
  zone.cabinetExhibit.selected=state.selectedDeviceId;
  // Copy the outer frame while its camera still owns the renderer. Redrawing
  // the courtyard after entry would switch out of the loading room's camera.
  renderer.draw(state,{screenFeed:screenFeeds.drawable,screenFeedRevision:screenFeeds.revision,reducedMotion:reducedMotion.matches});
  const source=renderer.frameSource(),still=document.createElement('canvas');
  still.className='cabinet-departure-frame';still.setAttribute('aria-hidden','true');
  still.width=source.width;still.height=source.height;
  if(still.width && still.height)still.getContext('2d').drawImage(source,0,0);
  transfer={launch,destination,target:device.targetId??device.id,zone,
    origin:{...state.actor},angles:null,
    stills:freezeCabinetScreens(zone.cabinetExhibit.devices,screenFeeds.drawable,document)};
  if(!game.enterExhibit(zone)){transfer=null;return;}
  if(still.width && still.height){source.after(still);transfer.still=still;}
  transfer.angles=renderer.viewAngles();
  transfer.controls=mountChamberActions();
  void prepareCabinetTransfer(transfer);
  chamberActions.hidden=false;
  canvas.focus({preventScroll:true});
}
function finishCabinetTransfer(proceed){
  const current=transfer;
  if(!current)return;
  const state=game.getState();
  if(proceed && (!current.ready || exhibitGate(state.map,state.actor)!=='enter'))return;
  const next=current.launch;current.still?.remove();transfer=null;chamberActions.hidden=true;
  closeDialog();releaseInputs();
  // A guest scene borrows the parked outer seat on its usual entry path.
  if(!proceed || current.target==='hollow-soul')game.enterMap(hubId);
  if(proceed)next(current.ready);
  canvas.focus({preventScroll:true});
}
// Practice is a local use of the existing Rat Race cabinet. Keep the
// registered heat, saved movements and all network entry points separate.
function ratPracticeAvailable(s){
  return !!world && !!commandBoard && !!renderer && !!s?.map?.worldFoundation &&
    localCourtyard(s,world.status()) && !world.drives(s.map) && !world.watching &&
    !world.savedEnvironment && !world.recorder.frozen && !world.recorder.running && !world.recorder.privateFlight &&
    !world.jungle?.reservedOrRacing && !world.jungle?.pendingResume && !world.jungle?.blocked &&
    !world.jungle?.watching && !s.terrainLoading && !s.courseLoading && !game.archiveDependency &&
    (!s.arcadeRide || s.arcadeRide.id==='drive-rat-race') && game.driving.manual && !game.driving.camera &&
    !program && !raceSpectator && !transfer && !laVisit?.id && !laRequest && !courtyardTour?.active &&
    !sandbox?.housing.canHaul() && !s.map.worldActivity;
}
function resumeRatMap(){
  closeDialog();releaseInputs();
  if(ratLens?.drivesMain)syncShell();
  touchDeck?.refresh();canvas.focus({preventScroll:true});
  loadoutRepaint=true;
}
function leaveRatMap(next){
  ratLens?.close(next);ratLens=null;
  resumeRatMap();syncShell();lastPinSample=null;paintedMap=null;previousHud='';
}
async function openArrivalInspection(id){
  const start=game.getState(),door=atArrival(start);
  if(ratLens || !door || door.id!==id || !touchDeck || !ratPracticeAvailable(start))
    return toast('Use this cabinet in local play with no active ticket.');
  releaseInputs();
  const ctx=startFeature(door.name,'rat-race');
  ctx.show({id:'rat-inspect-loading',title:door.name,description:'Opening the connected map',
    items:[],back:resumeRatMap});
  const current=ctx.currentVisit();
  try{
    const {inspectMap,park}=await loadInspection(id);
    if(!current())return;
    const s=game.getState();
    if(ratLens||s.arrival!==start.arrival||atArrival(s)?.id!==id||!ratPracticeAvailable(s))return resumeRatMap();
    const next=inspectMap(s,id,root,park,game);
    if(!next)throw Error('Station unavailable');
    ratLens=next;
    game.setPaused(true);resumeRatMap();
  }catch{
    if(current()){resumeRatMap();toast('Map unavailable. Use the cabinet to retry.');}
  }
}
let dismissClosedRatPage=null;
function openRatMapCommands(){
  if(!ratLens){
    const start=game.getState();
    if(!touchDeck || !ratPracticeAvailable(start))return toast('Open Rat Race practice in local play with no active ticket.');
    const s=game.getState();
    if(s.mode!=='play' || !ratPracticeAvailable(s))return;
    const {view,zoom}=renderer.viewState();
    const upright=!s.arcadeRide && s.nearDeviceId==='subgame-2' && atAvatarEye(view,zoom);
    const id=upright?'subgame-2':'drive-rat-race';
    // The separate Jungle practice session retains the registered race.
    // Only a Free spawn walk transfers the main player to Atlas ground.
    let next;
    try{next=openRatLens(s,id,{root,player:s.ratRaceActive?null:game,seatView:!upright&&!s.arcadeRide,playerName:world.playerName||undefined});}
    catch(error){toast('Practice unavailable. '+error.message);return;}
    if(!next)return toast('Wait for the Jungle course to load.');
    ratLens=next;
    game.setPaused(true);resumeRatMap();
    return;
  }
  const lens=ratLens;
  releaseInputs();
  const controls={
    resume(){if(ratLens===lens)resumeRatMap();},
    leave(){if(ratLens===lens)leaveRatMap();}
  };
  const ctx=startFeature('Rat Race','rat-race');
  if(lens.trial?.bots)return openBotMenu(ctx,lens,controls,root.ownerDocument.defaultView);
  return lens.panel({...ctx,show(page){
    let current;
    const dismiss=()=>{
      if(lens.closed && !panel.open && !commandBoard?.editing && current())touchDeck.close();
    };
    const result=ctx.show({...page,onClose(){
      if(dismissClosedRatPage===dismiss)dismissClosedRatPage=null;
      page.onClose?.();
    }});
    if(ctx.isPage(page.id)){
      current=ctx.currentVisit();
      dismissClosedRatPage=dismiss;
    }
    return result;
  }},controls);
}
function openDevice(device,present=openDialog) {
  if (!device || program) return;
  if(offersInstallers(device)){
    present(installerId,installerService.name,
      tex('p',device.name+' · Exhibit only'),
      tex('p','Studio and Desktop are unsigned portable ZIPs. Extract them before launch.'),
      tex('p','Studio requires Node.js 24 and Chrome. Desktop requires Microsoft Edge WebView2.'),
      tex('p','Android 0.5 is the signed public preview.'),
      list(...maxDownloads.map(entry=>button(entry.label,()=>{
        if(!requestMaxDownload(document,entry))toast('Open this cabinet on backupstrats.com to download.');
      })),button('Back to play',closeDialog)));
    return;
  }
  switch (device.targetId??device.id) {
    case 'hollow-soul':{
      const choices=list(
        button('Play Tinwater',()=>loadCabinetScene(device,openHollowSoul),'start'),
        button('Play Crosswell',()=>loadCabinetScene(device,openHollowSoul,'crosswell-opening')),
        button('Quiet Station · Preserve checkpoint',()=>loadCabinetScene(device,openHollowSoul,'preserve-checkpoint')),
        button('Open guest journal',()=>loadCabinetScene(device,openHollowSoul,'guest')),
        button('Explore campaign environments',()=>loadCabinetScene(device,openHollowSoul,'rooms')),
        button('Explore world design',()=>loadCabinetScene(device,openHollowSoul,'design')));
      present('hollow-load',device.name,choices);
      if(location.hostname==='127.0.0.1')choices.append(button('Continue Kilnreach guest journal in MAX',
        ()=>loadCabinetScene(device,openHollowSoul,'kilnreach-journal')));
      if(present===openDialog && location.hostname==='127.0.0.1')void privateEditions.status().then(library=>{
        if(!library || !choices.isConnected || currentDialog!=='hollow-load')return;
        const [field,edition]=makeSelect('Local campaign edition',localCampaignEditions,'crosswell');
        choices.append(field,button(library.returning?'Open edition for this seat':'Open edition with a new local seat',
          ()=>loadCabinetScene(device,openHollowSoul,edition.value)));
        if(library.returning){
          const carry=button('Continue a copy of this journal in MAX',()=>loadCabinetScene(device,openHollowSoul,edition.value+'-journal'));
          const save=button('Download original two-body journal',async()=>{
            const selected=edition.value;
            save.disabled=true;
            try{
              const request=await privateEditions.bind(),packet=await request(selected==='quiet-station'?
                'quiet-station/preserve-journal':'party/'+selected+'/opening-journal');
              const url=URL.createObjectURL(new Blob([JSON.stringify(packet)],{type:'application/json'}));
              const link=document.createElement('a');
              link.download=selected+'-journal.json';link.href=url;link.click();
              setTimeout(()=>URL.revokeObjectURL(url),60000);
            }catch(error){toast(error.status===404?'This seat has no original journal for that edition.':'Could not download the original journal.');}
            finally{save.disabled=false;}
          });
          const update=()=>{
            carry.hidden=!['crosswell','waterline','tinwater','mill-verge','quiet-station'].includes(edition.value);
            save.hidden=!['tinwater','mill-verge','quiet-station'].includes(edition.value);
          };
          edition.addEventListener('change',update);update();choices.append(carry,save);
        }
        if(commandBoard && touchDeck.pageId==='plate-hollow-load')showDialogKeys('hollow-load',device.name);
      }).catch(()=>{});
      return;
    }
    case 'subgame-0': {
      const begin = button('Press Jump to Begin', () => zeroFiles(device), 'start');
      present('zero-begin', device.name, tex('div', 'Subgame Zero · Gravy Guy', 'panel-kicker'), tex('p','Heft: “One of the newbs just jiggled.”'),tex('p','Height: “The blue one?”'), begin,button('Subgame Zero Bonus',openBonus));
      if(present===openDialog){panelJumpButton=begin;begin.focus();}
      return;
    }
    case 'backup-strats-card':
    case 'backup-strats-pocket':
      return openCardTable(device);
    case 'subgame-1':
      return openOnline();
    case 'subgame-2':
      return loadCabinetScene(device,()=>enter('rat-001'),'rat-001');
    default:
      message(device.name, 'This cabinet is unavailable.');
  }
}
function zeroFiles(device,initial=preferences.file,present=openDialog) {
  let file = Object.hasOwn(slotColors, initial) ? initial : 'Blue';
  let displayed=preferences.files;
  // Command discovery builds hidden pages. Read storage only for the actual picker.
  if(present===openDialog)try { displayed=mergedPreferences().files; } catch {}
  const files = document.createElement('div');
  files.className = 'slot-files';
  const location = tex('p', '');
  const challenge=tex('p','');
  const update = () => {
    for (const element of files.children) element.setAttribute('aria-pressed', String(element.textContent === file));
    const savedMap = knownMaps.get(displayed[file]?.map);
    location.textContent = savedMap?.campaign === 'Subgame Zero' ? 'Resume at ' + savedMap.name + '.' : 'Begin at Safeside Jungle.';
    challenge.textContent=file==='Teal'?'Teal challenge · Finish without passing Test #1.':file==='Magenta'?'Magenta challenge · Finish without passing any tests.':'Height: “There! It was the blue one!”';
  };
  for (const [name,color] of Object.entries(slotColors)) {
    const element = button(name, () => { file = name; update(); });
    element.style.setProperty('--slot-color', color);
    files.append(element);
  }
  const loadFile = (resume) => {
    // Search can reopen the selector while a different file is at the gate.
    // Remember the preference now. Only an actual arrival can retarget saves.
    const selected=file;
    preferences.file=selected;
    const latest=save('file')?.files ?? displayed;
    const slot=latest[selected] || {};
    const savedMap = knownMaps.get(slot.map);
    previousHud = '';
    const destination=resume && savedMap?.campaign==='Subgame Zero' ? savedMap.id : 'safeside-jungle';
    loadCabinetScene(device,()=>enter(destination,slot,false,()=>{
      activeFile=selected;
      globPracticeFile=null;
      if(latest[selected])preferences.files[selected]=slot;
      else delete preferences.files[selected];
    }),destination);
  };
  const confirm = button('Play selected file', () => loadFile(true), 'start');
  const visitEntrance = button('Return to Safeside Jungle', () => loadFile(false));
  const refreshFile = () => { visitEntrance.hidden = !displayed[file]?.map || displayed[file].map === 'safeside-jungle'; };
  if(present===openDialog)refreshFileOptions=()=>{
    if(currentDialog!=='zero-file' || !panelBody.contains(files))return;
    // Keep the open picker in step with Play without retargeting the live story.
    const before=displayed[file]?.map;
    try { displayed=mergedPreferences().files; } catch { return; }
    if(displayed[file]?.map===before)return;
    update();
    refreshFile();
    if(touchDeck?.pageId==='plate-zero-file')showDialogKeys('zero-file','Select a file');
  };
  files.addEventListener('click', refreshFile);
  refreshFile();
  update();
  present('zero-file', 'Select a file', location, files, challenge,list(confirm,visitEntrance));
  if(present===openDialog)panelJumpButton=confirm;
}

function openHelp(){return buildHelpPage(openDialog);}
function buildHelpPage(present) {
  const table = document.createElement('table');
  table.className = 'help-table';
  for (const [binding, action] of [
    ['Drag the world view / right stick', 'Orbit the camera'], ['Wheel / pinch', 'Zoom'],
    ['Lock look', 'Move the mouse to look. Click the view or press Escape to release.'],
    ['Click a cabinet', 'Select it from afar or use it up close'],
    ['Enter', 'Enter Game'], ['← → / A D', 'Move in play'],
    ['W S / ↑ ↓', 'Move forward or back on the plate'], ['Space', 'Jump in the courtyard or use an earned story jump'], ['T', 'Warp forward on the plate'], ['Shift', 'Use an earned dash'],
    ['Space / F', 'Rise or dive in the void (gamepad A / Y)'], ['T / gamepad B', 'Recall a recent void position and stop drifting'],
    ['G / gamepad LT','Hold the clutch to roll downhill. Tap it inside a summit nook to ride to the basin. Steer at forks or jump to leave the track.'],
    ...(game.getState().hasCrawl ? [['Z / gamepad L3','Hold Crawl to stay in first gear.']] : []),
    ['J / gamepad RT','Fire a Glob charge'],['K / gamepad LB','Cycle collected weapon modes'],
    ['Drag', 'Turn the avatar eye. In cinematic view, left-drag the camera and right-drag the eye.'],
    ['Shift + drag in a circle', 'Roll the eye around its sightline. In cinematic view use the right mouse button.'],
    ['Alt + ↑ / ↓ / ← / →', 'Front flip, back flip, left roll or right roll with a cinematic camera.'],
    ['E / Enter', 'Use a nearby device'], ['M', 'Open the menu or close a panel']
  ]) {
    const row = table.insertRow();
    row.append(tex('th', binding), tex('td', action));
  }
  const pixelArtCredit = link('Pixel-art filtering · t3ssel8r', 'https://www.youtube.com/watch?v=d6tp43wZqps');
  pixelArtCredit.target = '_blank';
  pixelArtCredit.rel = 'noopener noreferrer';
  present('help','Controls', table, tex('p', 'Gamepad: D-pad or left stick to move, A to jump, B to warp, X to interact, Start to take control.'),
    tex('p', 'Reach a finish portal to advance. Return to plate restores the outer actor.'), pixelArtCredit);
}
function freeFlight(){
  return renderer?.viewState().view==='free' && game.getState().mode==='play' && !isHollowSoul();
}
function performEyeManeuver(id){
  if(program || raceSpectator || isHollowSoul() || !game.eyeManeuver(id))return false;
  if(panel.open)closeDialog();
  canvas.focus({preventScroll:true});
  return true;
}
function switchPlateView(mode,slot){
  if(game.driving.camera)selectCarCamera(null);
  if(mode!=='first')scopeControls.enable(false);
  if((renderer.viewState().view==='free')!==(mode==='free'))releaseInputs();
  renderer.setView(mode,slot);
  touchDeck?.refresh();
}
function nextPlateCamera() {
  if(game.ratLens)return;
  if (!renderer || panel.open || program || !shellActive()) return;
  const {view,modes}=renderer.viewState();
  const i=modes.findIndex(([id])=>id===view);
  const [next,label]=modes[(i+1)%modes.length];
  switchPlateView(next); toast(label);
}
window.addEventListener('max-camera-next',nextPlateCamera);
window.addEventListener('max-camera-orbit',e=>{
  if (shellActive() && !program && !panel.open) renderer?.orbit((Number(e.detail?.x)||0)*22,(Number(e.detail?.y)||0)*16);
});
function stepZoom(ratio) {
  if(!renderer || program || !shellActive())return;
  rendererOptions.zoomControl.set(rendererOptions.zoomControl.read()*ratio);
}
function zoomAction(label,ratio){
  const timers=new Map();
  const up=source=>{clearTimeout(timers.get(source));timers.delete(source);};
  return {label,down(source){
    up(source);stepZoom(ratio);
    function repeat(){
      if(!shellActive() || panel.open || controlsBlocked()){up(source);return;}
      const before=rendererOptions.zoomControl.read();
      stepZoom(ratio);
      if(before===rendererOptions.zoomControl.read()){up(source);return;}
      timers.set(source,setTimeout(repeat,85));
    }
    timers.set(source,setTimeout(repeat,320));
  },up};
}
// The arrival exhibits share the lens layers but keep their own cabinet menu.
function activeRatPlayer(){return ratLens?.active && ratDevice(ratLens.id);}
function openMapSettings(){
  if(ratLens&&!activeRatPlayer())return openRatMapCommands();
  return buildMapSettingsPage(openDialog);
}
function minimapState(){
  const outer=world.view(game.getState());
  return activeRatPlayer()?ratLens.display(outer):outer;
}
function openPinControls(back=openMapSettings,present){
  if(!extraViewVisible)return;
  if(panel.open)closeDialog();
  const pose=()=>{
    const {actor,map,mapId}=minimapState();
    return {map,mapId,position:{x:actor.x,y:avatarRadius-actor.y,z:actor.z??0},
      yaw:eyeHeading(actor),pitch:actor.lookPitch??0,roll:actor.lookRoll??0};
  };
  const show=page=>{
    if(present){present(page);return;}
    if(commandBoard){touchDeck.openPage(page);return;}
    const buttons=page.items.map(item=>{
      const control=button(item.label,item.run);
      control.disabled=Boolean(item.disabled);
      return control;
    });
    openDialog(page.id,page.title,...buttons,button('Back',page.back));
  };
  openMinimapPinControls({store:minimapPins,pose,show,back,onError:toast});
}
function buildMapSettingsPage(present){
  if(!extraViewVisible)return;
  const [modeField,mode]=makeSelect('View',[['cinematic','World only'],['second','Minimap dock'],['projection','Shadow projection']],ObservationMap.mode);
  mode.onchange=()=>{ObservationMap.select(mode.value);refreshMapPresentation();};
  const [layersField,layers]=makeSelect('Visible layers',ObservationMap.layers.map((layer,i)=>[String(i),layer.label]),String(ObservationMap.visibility));
  layers.onchange=()=>{ObservationMap.setVisibility(Number(layers.value));refreshMapPresentation();};
  const panes=ObservationMap.paneSizes;
  const controls=panes.flatMap((value,index)=>{
    const name='View slot '+(index+1);
    const label=panes.length===1?'Hologram size':'Minimap '+(index+1)+' size';
    const [field,size]=makeSelect(label,ObservationMap.sizes.map(choice=>[choice,choice]),value);
    // Keep Hologram size on the original pane. A saved View slot chose a feed.
    if(!index)size.dataset.bindingLabel='Hologram size';
    size.onchange=()=>{if(ObservationMap.setPaneSize(index,size.value))refreshMapPresentation();};
    return panes.length===1?[field]:[field,button('Remove '+name.toLowerCase(),()=>{
      ObservationMap.removePane(index);refreshMapPresentation();openMapSettings();
    })];
  });
  const add=button('Add minimap',()=>{ObservationMap.addPane();refreshMapPresentation();openMapSettings();});
  add.disabled=panes.length>=ObservationMap.maxPanes;
  present('minimap','Holographic view',button('Minimap pins',()=>openPinControls()),modeField,layersField,...controls,add);
}
function openLightingSurvey(){
  const exchange=getLightExchange(),reading=tex('p',''),state=()=>world.view(game.getState()).actor;
  function describe(task){
    if(!task)return 'All available lighting sectors are up to date or assigned.';
    const actor=state(),dx=(task.position.x-actor.x)/surveyUnit,dz=(task.position.z-actor.z)/surveyUnit;
    return 'Survey '+task.plateId+' in '+task.region+'. Travel '+Math.abs(dx).toFixed(1)+' m '+(dx<0?'west':'east')+
      ' and '+Math.abs(dz).toFixed(1)+' m '+(dz<0?'north':'south')+'. Look at the surface to submit a new lighting sample.';
  }
  reading.textContent=exchange.assignment?describe(exchange.assignment):exchange.completed?
    'Verified lighting at '+exchange.completed+'.':'The surveyor assigns unmeasured sectors and requests checks after changes.';
  function surveySource(){
    if(!extraViewVisible)return null;
    const task=exchange.assignment,state=world.view(game.getState());
    const plate=task && state.mapId===hubId && state.map.space?.plates?.find(p=>p.id===task.plateId);
    if(!plate)return null;
    const {x,z}=task.position;
    return {type:'point',name:'Survey '+task.plateId,position:{x,y:avatarRadius-plateFloorAt(plate,x,z),z}};
  }
  const pinSurvey=button('Place survey pin',()=>{
    const source=surveySource();if(!source)return;
    try{minimapPins.create(hubId,source);openPinControls(openLightingSurvey);}catch(error){reading.textContent=error.message;}
  });
  pinSurvey.disabled=!surveySource();
  const take=button('Take a lighting survey',async()=>{
    take.disabled=true;
    try{reading.textContent=describe(await exchange.quest(state()));}
    catch(error){reading.textContent=error.message;}
    finally{take.disabled=false;pinSurvey.disabled=!surveySource();}
  });
  openDialog('light-survey','Lighting survey desk',reading,take,pinSurvey,button('Graphics settings',openGraphicsSettings),
    button('Back to forecast',()=>pickLandmark(newsroomId)));
}
function switchGraphicsEdition(){
  const edition=graphicsEdition()==='4.0'?'5.0':'4.0';
  setGraphicsEdition(edition);
  root.dataset.graphicsEdition=edition;
  paintedMap=null;
  settingsFrame=null;
  turnRendering?.reset();
  if(currentDialog==='graphics')openGraphicsSettings();
  toast('Graphics '+edition);
}
function openGraphicsSettings(){return buildGraphicsSettingsPage(openDialog);}
function buildGraphicsSettingsPage(present) {
  const retention=renderingSaveControls(renderer,tex,button);
  const current=currentGraphicsTier(renderer.fields);
  const choices=graphicsTiers.map(({id,label})=>[id,label]);
  if(current==='custom')choices.unshift(['custom','Custom camera settings']);
  const [tierField,tier]=makeSelect('Graphics tier',choices,current);
  const [cabinetField,cabinet]=makeSelect('Cabinet detail',cabinetDetails,cabinetDetail());
  cabinet.onchange=()=>setCabinetDetail(cabinet.value);
  const [outlineField,outline]=makeSelect('Outline width',OUTLINE_MODES,outlineMode());
  outline.onchange=()=>changeRendering(renderer,{outline:outline.value},retention.report);
  const [gpuField,gpu]=makeSelect('GPU preference on next load',gpuChoices,gpuPreference());
  const [bounceField,bounce]=makeSelect('Surface bounce lighting',lightingModes,lightingMode());
  const [paletteField,palette]=makeSelect('Reflected colors',Array.from({length:maxBounceColors},(_,i)=>
    [String(i+1),String(i+1)]),String(bouncePaletteSize()));
  palette.onchange=()=>setBouncePaletteSize(Number(palette.value));
  bounce.onchange=()=>setLightingMode(bounce.value);
  const quality=tex('p','');
  function describeTier(){
    const center=CENTER_RESOLUTIONS.find(([id])=>id===centerRasterMode())[1];
    const world=WORLD_RASTER_MODES.find(([id])=>id===worldRasterMode())[1];
    const far=renderer.fields.inspect().configured.resolution;
    quality.textContent='Center '+center+' · Donut '+world+' · Far '+(far?far+' px per face':'low');
  }
  describeTier();
  const profiles=renderingProfileControls(renderer,{tex,button,makeSelect,
    edit:commandBoard?submit=>{
      const back=()=>showDialogKeys('graphics','Graphics');
      featureKeyboard.begin('Graphics').edit('Rendering profile name','',name=>{submit(name);back();},back);
    }:null,
    applied(saved){
      const id=currentGraphicsTier(renderer.fields);
      const custom=tier.querySelector('option[value="custom"]');
      if(id==='custom' && !custom)tier.add(new Option('Custom camera settings','custom'),0);
      else if(id!=='custom')custom?.remove();
      tier.value=id;describeTier();retention.report(saved);
    }
  });
  tier.onchange=()=>{
    if(applyGraphicsTier(tier.value,renderer.fields,retention.report)){
      tier.querySelector('option[value="custom"]')?.remove();
      describeTier();
    }
  };
  gpu.onchange=()=>{
    if(saveGpuPreference(gpu.value))toast('GPU preference saved for the next game load.');
    else {gpu.value=gpuPreference();toast('This browser could not save the GPU preference.');}
  };
  const device=renderer.graphicsDevice?.() ?? 'Canvas 2D';
  const screen=root.dataset.screenId;
  const mountedBuild=root.dataset.titleBuild;
  const buildInfo=[mountedBuild&&'Build '+mountedBuild,screen&&'Game screen '+screen].filter(Boolean).join(' · ');
  const build=tex('p',buildInfo);
  const raster=tex('p','');
  raster.id='graphics-raster-size';
  const budgetControls=document.createElement('details');
  budgetControls.append(tex('summary','Play budgets'));
  const limits=budgetLimits(),usage=playBudget();
  const budgetInputs=budgetFields.map(({key,label})=>{
    const field=tex('label',label,'field-label'),input=document.createElement('input');
    input.type='number';input.required=true;input.min='1';input.max='2147483647';input.step='1';input.value=String(limits[key]);
    field.append(input);budgetControls.append(field);return [key,input];
  });
  budgetControls.append(tex('p',usage.vertices.toLocaleString()+' vertex references · '+usage.opaque.toLocaleString()+' opaque, '+
    usage.transparent.toLocaleString()+' transparent and '+usage.textured.toLocaleString()+' textured triangles in the last frame · '+
    usage.bytes.toLocaleString()+' recent payload bytes'),
    button('Apply play budgets',()=>{
      if(budgetInputs.every(([,input])=>input.reportValidity()) &&
          setBudgetLimits(Object.fromEntries(budgetInputs.map(([key,input])=>[key,input.valueAsNumber]))))toast('Play budgets applied.');
    }));
  for(const plate of plateBodyTotals()){
    budgetControls.append(tex('p',plate.plateId+' · '+plate.mapObjects+' tracked map objects · '+
      plate.mapVertices+' measured map vertices · '+plate.mapFaces+' measured map faces'+
      (plate.unmeasuredMapObjects?' · '+plate.unmeasuredMapObjects+' map objects awaiting geometry':'')+
      ' · '+plate.avatars+' resident avatars · '+plate.wireBytes+' recorded state bytes. '+
      'Combined measured geometry · '+plate.vertices+' vertices · '+plate.opaqueFaces+' opaque, '+
      plate.transparentFaces+' transparent and '+plate.texturedFaces+' textured faces'+
      (plate.unmeasured?' · '+plate.unmeasured+' placements awaiting geometry':'')+'.'));
  }
  const lodControls=document.createDocumentFragment();
  const rows=renderer.fields.objectLods?.()??[];
  if(rows.length){
    const objects=new Map(rows.map(row=>[row.key,row]));
    const [field,object]=makeSelect('Object LOD',rows.map(row=>[row.key,row.label]),rows[0].key);
    const distanceField=tex('label','Swap distance (metres)','field-label'),distance=document.createElement('input');
    distance.type='number';distance.min='0';distance.step='any';distance.required=true;
    const load=()=>{const row=objects.get(object.value);distance.value=String(lodDistance(row.key,row.defaultMetres));};
    object.onchange=load;load();
    distanceField.append(distance);
    lodControls.append(field,distanceField,button('Apply object distance',()=>{
      if(distance.reportValidity() && setLodDistance(object.value,distance.valueAsNumber))toast('Object swap distance applied.');
    }),button('Restore authored distance',()=>{setLodDistance(object.value,null);load();}));
  }
  const editionButton=button('Graphics '+graphicsEdition()+' · switch to '+(graphicsEdition()==='4.0'?'5.0':'4.0'),switchGraphicsEdition);
  present('graphics','Graphics',editionButton,tex('p','Active renderer · '+device),build,tierField,quality,
    retention.status,retention.retry,raster,budgetControls,cabinetField,outlineField,lodControls,bounceField,paletteField,gpuField,...profiles);
  if(present!==openDialog)return;
  void playingRelease().then(release=>{
    if(!release || !build.isConnected)return;
    build.textContent=buildInfo?buildInfo+' · Release '+release:'Release '+release;
    if(commandBoard && currentDialog==='graphics' && touchDeck.pageId==='plate-graphics')
      showDialogKeys('graphics','Graphics');
  });
}
function openCameraViews(){return buildCameraViewsPage(openDialog);}
function openSceneBookmarks(){
  closeDialog();
  openCameraBookmarks(startFeature('Camera bookmarks'),{renderer,back:openCameraViews,switchView:switchPlateView,
    blocked:()=>program || isHollowSoul() || raceSpectator || courtyardTour?.active ||
      newsroom.expanded || savedSceneHolds.size || renderer.framingSelection});
}
function buildCameraViewsPage(present) {
  if (!renderer) return;
  const {view,modes,slots,slot,sightline,nearEndpoint}=renderer.viewState();
  const [viewChoice,mode]=makeSelect('Camera view',modes,view);
  const modeField=document.createDocumentFragment();
  modeField.append(viewChoice);
  const [turnField,turn]=makeSelect('Mouse turn speed',[['1','Normal'],['2','Fast'],['3','Very fast']],
    String(rendererOptions.mouseTurn()));
  turn.onchange=()=>{preferences.mouseTurn=Number(turn.value);save('mouseTurn');};
  const [pointerField,pointer]=makeSelect('Mouse pointer over world',[['show','Show pointer'],['hide','Hide pointer']],
    preferences.hideWorldPointer===true?'hide':'show');
  pointer.onchange=()=>{
    preferences.hideWorldPointer=pointer.value==='hide';
    syncWorldPointer();
    save('hideWorldPointer');
  };
  const [motionField,motion]=makeSelect('Camera smoothing',[['off','Off · whole pixels'],['on','On · subpixel']],
    preferences.cameraSmoothing===true?'on':'off');
  motion.onchange=()=>{preferences.cameraSmoothing=motion.value==='on';save('cameraSmoothing');};
  modeField.append(motionField,turnField,pointerField);
  if(game.getState().mapId===hubId && ['idle','error','local'].includes(world.status().mode)){
    const flight=game.getState().worldFlight;
    const toggle=button(flight?'End world flight':'Fly through world',()=>{
      if(!['idle','error','local'].includes(world.status().mode) || !game.setWorldFlight(!flight)){
        toast('World flight requires an available local courtyard sphere.');return;
      }
      if(!flight && renderer.viewState().view==='free')switchPlateView('follow');
      closeDialog();canvas.focus({preventScroll:true});
      toast(flight?'Character movement restored':'World flight · Hold Jump to rise or Dive to descend');
    });
    toggle.setAttribute('aria-pressed',String(flight));
    modeField.append(toggle,tex('p','World flight moves the sphere and its render fields together. Free camera inspects those fields.'));
  }
  const asPercent=value=>Number((value*100).toPrecision(3));
  const [zoomField,zoomSelect]=makeSelect('Zoom',[]);
  const [heightField,heightSelect]=makeSelect('Third-person height at this zoom',[]);
  const [nearField,nearSelect]=makeSelect('First-person endpoint',[['head','Head'],['barrel','Weapon barrel']],nearEndpoint);
  const [railField,railSelect]=makeSelect('Third-person sightline',[['elevated','Elevated follow'],
    ['level','Level at the crown'],['shoulder','Over-the-shoulder aim']],sightline);
  const shoulderHelp=tex('p','Zoom out from first person for an over-the-shoulder view. Drag or use the right stick to aim.');
  function refreshHeight(){
    const {view,zoom,cameraHeight,sightline}=renderer.viewState();
    railField.hidden=view!=='first' && !hasFollowHeight(view);
    nearField.hidden=railField.hidden;
    shoulderHelp.hidden=railField.hidden || sightline!=='shoulder';
    heightField.hidden=!hasFollowHeight(view) || zoom>=5 || sightline!=='elevated';
    if(heightField.hidden)return;
    const choices=followHeightOptions.map(([n,label])=>new Option(label,String(n)));
    if(!followHeightOptions.some(([n])=>n===cameraHeight)){
      choices.unshift(new Option('Between saved heights',String(cameraHeight)));
    }
    heightSelect.replaceChildren(...choices);
    heightSelect.value=String(cameraHeight);
  }
  heightSelect.onchange=()=>{renderer.setCameraHeight(Number(heightSelect.value));refreshHeight();};
  nearSelect.onchange=()=>renderer.setNearEndpoint(nearSelect.value);
  railSelect.onchange=()=>{renderer.setSightline(railSelect.value);refreshHeight();};
  function fillZoomStops() {
    const {zoom,minZoom=.1}=renderer.viewState(),percent=asPercent(zoom),minimum=asPercent(minZoom);
    const stops=[...new Set([minimum,...cameraZoomPercents,percent])]
      .filter(n=>n>=minimum).sort((a,b)=>a-b);
    zoomSelect.replaceChildren(...stops.map(n=>new Option(n+'%',String(n))));
    zoomSelect.value=String(percent);
    refreshHeight();
  }
  fillZoomStops();
  zoomSelect.onchange=()=>{
    scopeControls.enable(false);
    renderer.setZoom(Number(zoomSelect.value)/100);
    mode.value=renderer.viewState().view;
    refreshHeight();
  };
  const [slotField,station]=makeSelect('Cinematic slot',[['auto','Automatic'],...slots.map(s=>[s.id,s.name])],slot);
  slotField.hidden=view!=='director';
  mode.onchange=()=>{
    switchPlateView(mode.value);slotField.hidden=mode.value!=='director';
    fillZoomStops();
  };
  station.onchange=()=>switchPlateView(mode.value,station.value);
  const radiusFields=document.createElement('div');
  radiusFields.dataset.numberFields='';
  function radiusInput(label,value){
    const field=tex('label',label,'field-label'),input=document.createElement('input');
    input.type='number';input.min='0';input.step='any';input.required=true;input.inputMode='decimal';
    input.value=String(value);field.append(input);radiusFields.append(field);return input;
  }
  const fieldState=renderer.fields.inspect();
  const {center:centerDistance,outer:middleDistance,resolution}=fieldState.configured;
  const comparison=button('Inward Outer Sphere · Alt+O',()=>{
    toggleOuterComparison();
    closeDialog();
  });
  comparison.setAttribute('aria-pressed',String(fieldState.outerComparison));
  comparison.setAttribute('aria-keyshortcuts','Alt+O');
  const comparisonStatus=[];
  if(fieldState.outerComparison){
    const projection=renderer.sphereComparison?.();
    const sizes=projection?.facePixels?.map(([w,h])=>w+' × '+h).join(' · ');
    const detail=projection?.ready?(sizes?sizes+' px per visible face':
      projection.faces.length+' visible faces · '+projection.faceSize+' px face grid'):'Waiting for a sphere capture';
    comparisonStatus.push(tex('p',detail));
  }
  const centerRadius=radiusInput('Center radius (metres)',centerDistance);
  const outerRadius=radiusInput('Donut outer radius (metres)',middleDistance);
  const retention=renderingSaveControls(renderer,tex,button);
  const apply=button('Apply radii',()=>{
    const center=centerRadius.valueAsNumber,outer=outerRadius.valueAsNumber;
    centerRadius.setCustomValidity(center<=0?'Enter a Center radius greater than zero.':'');
    outerRadius.setCustomValidity(outer<=center?'The Donut outer radius must exceed the Center radius.':'');
    if(!centerRadius.reportValidity() || !outerRadius.reportValidity() ||
       !changeRendering(renderer,{center,outer},retention.report).applied)return;
    toast('Center extends to '+center+' m. Donut extends to '+outer+' m.');
  });
  const [farField,far]=makeSelect('Outer sphere image resolution',FAR_RESOLUTIONS.map(n=>[
    String(n),n?'Up to '+n+' px per face':'Low'
  ]),String(resolution));
  far.onchange=()=>{
    const size=Number(far.value);
    changeRendering(renderer,{resolution:size},retention.report);
  };
  const optic=button('Maximal Revive scope · Alt+S',()=>{closeDialog();toggleScope();});
  optic.setAttribute('aria-pressed',String(reviveOptics.enabled));
  const [focusField,focus]=makeSelect('Scope sample distance',[['0','From current lens'],
    ...[1.25,2,4,8,16].map(n=>[String(n),Number((n*middleDistance).toFixed(1))+' m'])],String(reviveOptics.focus));
  focus.onchange=()=>reviveOptics.setFocus(Number(focus.value));
  const observer=button(renderer.fields.inspect().observer ? 'Release observer' : 'Add observer',()=>{
    const active=renderer.toggleObserver(game.getState());
    observer.textContent=active ? 'Release observer' : 'Add observer';
    observer.setAttribute('aria-pressed',String(active));
  });
  observer.setAttribute('aria-pressed',String(Boolean(renderer.fields.inspect().observer)));
  const panHelp=tex('p','Drag to orbit. Shift-drag pans. Movement, Jump and Dive move the free camera.');
  panHelp.hidden=view!=='free';
  mode.addEventListener('change',()=>{panHelp.hidden=mode.value!=='free';});
  const reset=button('Reset camera',()=>{scopeControls.enable(false);renderer.resetView();closeDialog();});
  const [centerField,center]=makeSelect('Center resolution',CENTER_RESOLUTIONS,centerRasterMode());
  center.onchange=()=>changeRendering(renderer,{centerRaster:center.value},retention.report);
  const [rasterField,raster]=makeSelect('Donut resolution',WORLD_RASTER_MODES,worldRasterMode());
  raster.onchange=()=>changeRendering(renderer,{worldRaster:raster.value},retention.report);
  const maneuvers=eyeManeuvers.map(([id,label])=>button(label,()=>performEyeManeuver(id)));
  present('camera','Camera',modeField,zoomField,nearField,railField,shoulderHelp,heightField,comparison,button('Compare this frame',requestFrameComparison),...comparisonStatus,optic,focusField,button('Graphics',openGraphicsSettings),reset,slotField,
    tex('p','Drag to look. For continuous look, select Lock look. Click the view or press Escape to release. In cinematic view, left-drag the camera and right-drag the avatar eye. Hold Shift and circle the eye to roll.'),
    ...maneuvers,panHelp,centerField,rasterField,radiusFields,apply,farField,retention.status,retention.retry,observer,
    ...(commandBoard?[button('Camera bookmarks',openSceneBookmarks)]:[]));
}
let pendingFrameComparison=false;
function requestFrameComparison(){
  if(!commandBoard)return toast('The comparison requires the MAX keyboard.');
  releaseInputs();
  openFrameComparison(startFeature('Frame comparison'),{
    request:visit=>{pendingFrameComparison=visit;},back:openCameraViews
  });
}
function drawFrameComparison(visit,state,options){
  try{
    const pair=captureComparison(renderer,state,options,{
      titleBuild:document.body.dataset.titleBuild,plateBuild:root.dataset.titleBuild,screenId:root.dataset.screenId,
      environmentRevision:sceneEnvironment(state.mapId??state.map?.id).revision,
      renderer:'Canvas 2D · MAX fallback',viewportWidth:canvas.clientWidth,viewportHeight:canvas.clientHeight,
      devicePixelRatio,graphicsEdition:graphicsEdition(),worldRaster:worldRasterMode(),centerRaster:centerRasterMode(),
      lighting:lightingMode(),cabinetDetail:cabinetDetail()
    });
    visit.complete(pair);
  }catch(error){visit.fail(error);}
}
function toggleOuterComparison(){
  const active=renderer.fields.setOuterComparison(!renderer.fields.inspect().outerComparison);
  toast(active?(renderer.graphicsDevice?'Inward Outer Sphere':'Inward Outer Sphere · Canvas fallback'):'Normal fields');
}
window.addEventListener('storage',event=>{
  if(event.key===OBJECT_LOD_KEY || event.key===null)reloadLodDistances();
  if(event.storageArea===raceStorage && (event.key===preferenceKey || event.key===null))refreshFileOptions?.();
  if(event.storageArea===raceStorage && event.newValue!==null){
    raceRecords.receive(event.key);
    if(event.key===preferenceKey){
      // A tab on the previous release can still finish a ranked course.
      try {for(const [course,ticks] of Object.entries(JSON.parse(event.newValue)?.records??{})){
        if(knownMaps.has(course))raceRecords.set(course,ticks);
      }} catch {}
    }
  }
  refreshRendering(renderer,event);
});
function openCourseInventory(map) {
  const {terrain,pickups,fixtures,obstacles}=courseInventory(map);
  const active=runtimeCoursePlacements(map,game.getState());
  const groups=[['Terrain',terrain],['Pickups',pickups],['Fixtures',fixtures],['Obstacles',obstacles],['Active course objects',active]];
  const sections=groups.filter(([,rows])=>rows.length).map(([label,rows])=>{
    const section=tex('details',''),placements=tex('ul','');
    for(const row of rows)placements.append(tex('li',row.label+' · ('+[row.x,row.y,row.z].join(', ')+')'+
      (row.ownerPlateId?' · '+row.ownerPlateId:'')));
    section.append(tex('summary',label+' ('+rows.length+')'),placements);
    return section;
  });
  openDialog('course-inventory',map.name+' · Course inventory',
    tex('p',terrain.length+' terrain pieces · '+(pickups.length+fixtures.length+obstacles.length)+' authored objects · '+active.length+' active course effects'),
    tex('p','Course coordinates (X, Y, Z). Active effects show current positions.'),
    ...sections,button('Back to settings',openMenu));
}
function goToInstallerCabinet(){
  if(!installerStation || game.mapId!==hubId)return;
  closeDialog();
  selectDevice(installerStation.id,true);
}
function openMenu(){return buildMenuPage(openDialog);}
function buildMenuPage(present) {
  const [lookField,look]=makeSelect('Color scheme (applies on reload)',arcadeLookOptions,getArcadeLook());
  look.onchange=()=>{
    if(setArcadeLook(look.value))return;
    look.value=getArcadeLook();
    toast('Color scheme could not be saved on this device.');
  };
  const state = game.getState();
  if(state.bonus){
    present('bonus-menu',bonusRoute.title,tex('p',state.bonus.notice),tex('p',state.bonus.objective),
      button('Keep playing',closeDialog),button('Leave to Dev Spiral',()=>{closeDialog();game.leaveBonus();}),
      button('Course inventory',()=>openCourseInventory(state.map)),button('Controls',openHelp),button('Camera',openCameraViews));
    return;
  }
  const canChooseMovement=state.mapId===hubId || state.map.campaign==='Dev Spiral' || state.map.componentRoute;
  const inventory=PLATE_MAPS.some(map=>map.id===state.mapId)?
    [button('Course inventory',()=>openCourseInventory(state.map))]:[];
  if (commandBoard) {
    present('settings','Settings',list(
      button('Camera',openCameraViews),...(extraViewVisible?[button('Holographic view',openMapSettings)]:[]),...inventory,
      ...(state.mapId!==hubId?[button('Return to plate',()=>enter(hubId))]:[]),button('Screens & OBS',openScreens),button('Runner profile',openRunnerBoard),
      ...(canChooseMovement?[button('Movement component',openMovement)]:[]),
      button('Car mode',()=>openCarMode({back:openMenu})),button('Driving trails',()=>openDrivingTrails({back:openMenu})),button('Network receipts',openReceipts),button('Gravy Globs',openGlobs),
      button('Key bindings',openInstruments),
      button('Cabinets',openCabinets),...(installerStation&&state.mapId===hubId?[button('Teleport to MAX Installers',goToInstallerCabinet)]:[]),button('TextMe',openTextWorld),button('World’s Fastest destinations',openWorld),button('Play online',openOnline),
      ...nameCommands(),lookField,button('Axiom Gauge',()=>gauge.show()),button('TextMe',openTextMe),button('Engine tutorial',openTutorial),
      ...($('max-mouse')?[button('Mouse',()=>{
        closeDialog();lookLock.release();window.dispatchEvent(new Event('max:toggle-pointer'));
      })]:[])
    ));
    return;
  }
  present('menu','Game menu',list(
    button('Controls', openHelp), button('Touch controls',e=>touchDeck?.openMenu(e.currentTarget)), button('Camera', openCameraViews),...(extraViewVisible?[button('Holographic view',openMapSettings)]:[]),
    ...(canChooseMovement?[button('Movement component',openMovement)]:[]),button('Map blockouts', openMaps),...inventory,
    button('Screens & OBS', openScreens),button('Runner profile',openRunnerBoard),button('Nearby chat',openChat),button('TextMe',openTextWorld),button('World’s Fastest destinations',openWorld),button('Play online',openOnline),
    button('Car mode',openCarMode),button('Driving trails',openDrivingTrails),button('Network receipts',openReceipts),button('Gravy Globs',openGlobs),
    ...(state.mapId===hubId?nameCommands():[button('Return to the Backup Strats plate',()=>enter(hubId))]),lookField,button('Axiom Gauge',()=>gauge.show()),button('TextMe',openTextMe),button('Engine tutorial',openTutorial)
  ));
}
function visitCabinet(id) {
  if(id===installerId){if(!installerStation)return;id=installerStation.id;}
  if (isHollowSoul()) return;
  closeDialog();
  if (game.getState().mapId !== hubId) enter(hubId);
  takeControl();
  if (world.live() && !devices.get(id)?.form) {openDevice(devices.get(id));return;}
  selectDevice(id);
}
function openCabinets() {
  if (isHollowSoul()) return;
  if (commandBoard) {
    const items = cabinetDestinations.map(device => {
      const name = cabinetMenuName(device);
      const entry=button(name, () => visitCabinet(device.id));
      entry.dataset.bindingLabel=retiredCabinet(device)?name:deviceName(device);
      return entry;
    });
    if(ratLens || ratPracticeAvailable(game.getState()))items.push(button(ratLens?'Rat Race map':'Practice Safe Side Jungle',openRatMapCommands));
    openDialog('cabinet','Cabinets',list(...items));
  } else {
    const [field, select] = makeSelect('Cabinet', cabinetDestinations.map(device => [device.id, cabinetMenuName(device)]), game.getState().selectedDeviceId);
    openDialog('cabinet','Cabinets',field,button('Go to cabinet',() => visitCabinet(select.value)));
  }
}
// Cabinet placement and identifiers are part of the recorded World. A retired
// game's launch policy lives here, outside the saved geometry and simulation.
function retiredCabinet(device){
  return (device?.targetId??device?.id)==='subgame-3';
}
function cabinetMenuName(device){
  const name=deviceName(device);
  return device.availability==='unavailable' || retiredCabinet(device)?name+' · Exhibit only':name;
}
function openInstruments(){return buildInstrumentsPage(openDialog);}
function buildInstrumentsPage(present) {
  present('instruments','Key bindings',list(
    button('Remap play keys',() => {touchDeck.close(); touchDeck.openRemap();}),
    button('Control layout',() => touchDeck.openLayout(openInstruments)),
    button('Search',() => touchDeck.openSearch()), button('Task manager',() => touchDeck.openTasks())
  ));
}
function openMovement(){return buildMovementPage(openDialog);}
function buildMovementPage(present) {
  const controls = list();
  const state=game.getState(),route=state.map.componentRoute;
  if(route){
    controls.append(tex('p',state.map.description));
    if(route.cooldownTicks)controls.append(tex('p','Switch cooldown · '+route.cooldownTicks/120+' seconds of play.'));
  }else{
    for(const course of componentTraversals)controls.append(button('Start '+course.name,()=>enter(course.id)));
  }
  if (game.getState().mapId===hubId && ['idle','error','local'].includes(world.status().mode)) {
    const [field,select]=makeSelect('Local courtyard gravity fluid',[
      ['on','Present'],['off','Removed']
    ],game.getState().map.space.gravityFluid ? 'on' : 'off');
    select.onchange=()=>game.setCourtyardGravity(select.value==='on');
    controls.append(field,tex('p','With the fluid removed, jump or dive to drift. Warp stops the airborne sphere in place.'));
  }
  const library=movementLibrary.list(),owned=new Set(library.map(item=>item.source));
  const presets=Object.values(MOVEMENT_COMPONENTS).filter(component=>
    route?state.race.components.includes(component.id):
    !['janky','dicey'].includes(component.id) || owned.has(component.id));
  const choices=presets.map(({id,name})=>({source:id,name}));
  if(!route)choices.push(...library.filter(item=>typeof item.source==='object'));
  for (const {source:raw,preset,name} of choices) {
    const source=preset??raw;
    const entry = button(name, () => {
      if(!game.setMovement(source)){toast('Switch cooldown active.');return;}
      closeDialog();
      toast('Movement component · ' + name);
    });
    entry.setAttribute('aria-pressed',String(JSON.stringify(game.getMovementSource())===JSON.stringify(source)));
    controls.append(entry);
  }
  if(route){present('movement','Movement component',controls);return;}
  function downloadComponent(data) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data,null,2)], {type:'application/json'}));
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = 'movement-component.json'; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const equipped=button('Export equipped component',()=>{
    const source=game.getMovementSource();
    downloadComponent(typeof source==='string'?MOVEMENT_COMPONENTS[source]:source);
  });
  const sample=button('Download a sample script',()=>downloadComponent({id:'custom-stride', name:'Custom Stride',
    script:[['stride',42],['leap',108],['gravity',3],['blink',96]]}));
  const loader = button('Load movement JSON', () => input.click());
  const input = document.createElement('input');
  input.type = 'file'; input.accept = '.json,application/json'; input.hidden = true;
  let selection=0;
  input.onchange = async () => {
    const visit=++selection;
    const current=()=>visit===selection&&currentDialog==='movement'&&panel.open&&panelBody.contains(input);
    try {
      const loaded=await loadMovementFile(input.files[0],game,movementLibrary,current);
      if(!loaded||!current())return;
      closeDialog();
      toast('Movement component · ' + game.getState().movementName+(loaded.saved?'':' · Session only'));
    } catch (error) { if(current())result.textContent = error.code==='conflict'?
      'Movement identity already saved. Open Saved work → Movement variants to replace or fork.':error.message; }
  };
  const result = tex('p','');
  result.setAttribute('role','status');
  controls.append(document.createElement('hr'), loader, equipped, sample, input, result);
  for(const id of ['janky','dicey'])controls.append(button('Download '+MOVEMENT_COMPONENTS[id].name+' JSON',()=>downloadComponent(MOVEMENT_COMPONENTS[id])));
  present('movement', 'Movement component', controls);
}
function openMaps() {
  const groups = [...new Set(PLATE_MAPS.map(m => m.campaign))];
  const [groupField,group] = makeSelect('Collection', groups.map(g => [g,g]), game.getState().map.campaign);
  const [mapField,selection] = makeSelect('Map', []);
  const detail = tex('p',''), launch = button('Enter blockout', () => {
    const file=activeFile,practice=globPracticeFile;
    enter(selection.value,undefined,false,()=>{
      if(activeFile===file && globPracticeFile===practice){activeFile=null;globPracticeFile=null;}
    });
  }, 'start');
  const describe = () => { detail.textContent = knownMaps.get(selection.value)?.description || ''; };
  const refresh = () => {
    const maps = PLATE_MAPS.filter(m => m.campaign === group.value);
    selection.replaceChildren(...maps.map(m => new Option(m.name, m.id)));
    if (maps.some(m => m.id === game.getState().mapId)) selection.value = game.getState().mapId;
    describe();
  };
  group.onchange = refresh;
  selection.onchange = describe;
  refresh();
  openDialog('maps', 'Map blockouts', groupField, mapField, detail, launch);
}

function openScreens(displayId) {
  if (program) return;
  if (devices.has(displayId)) screenTarget = displayId;
  buildScreensPage(openDialog);
}
function buildScreensPage(present){
  const url = new URL('/plate/', location.origin);
  url.search = '?view=program'; url.hash = '';
  const clean = link('Open clean program view', url.href);
  clean.target = '_blank'; clean.rel = 'noopener';
  const [displayField, display] = makeSelect('Display',
    [['','Shared feed · all linked displays'], ...PLATE_DEVICES.map(d => [d.id, deviceName(d)])], screenTarget);
  const status = tex('p','');
  status.setAttribute('role','status');
  const input = document.createElement('input');
  input.type = 'file'; input.accept = 'video/*'; input.hidden = true;
  let fileTarget = screenTarget;
  const restore = button('Restore game feed', () => {
    screenFeeds.setRoute(display.value, 'game');
    update();
  });
  const inherit = button('Use shared feed', () => {
    screenFeeds.setRoute(display.value, 'shared');
    update();
  });
  const lower = button('Lower resolution', () => {
    screenFeeds.changeResolution(display.value, -1);
    update();
  });
  const raise = button('Raise resolution', () => {
    screenFeeds.changeResolution(display.value, 1);
    update();
  });
  const resetResolution = button('Use shared resolution', () => {
    screenFeeds.resetResolution(display.value);
    update();
  });
  function update() {
    if(present===openDialog)screenTarget=display.value;
    const info = screenFeeds.info(display.value);
    const feed = info.mode === 'shared' ? 'Shared feed' : info.mode === 'local' ? 'Local source' : 'Game feed';
    const size = info.outputHeight ? ` · ${info.outputWidth} × ${info.outputHeight}${info.native ? ' · native' : ''}` : '';
    status.textContent = feed + size;
    restore.disabled = info.mode === 'game';
    inherit.disabled = !display.value || info.mode === 'shared';
    lower.disabled = !info.lower;
    raise.disabled = !info.higher;
    resetResolution.disabled = !display.value || info.inherited;
  }
  function refresh() {
    update();
    if (touchDeck?.pageId === 'plate-screens' && panelBody.contains(display)) showDialogKeys('screens','Screens & OBS');
  }
  async function attach(id, source) {
    try {
      if (!await screenFeeds.attach(id, source)) return;
      toast(id ? 'The source is playing at ' + deviceName(devices.get(id)) + '.' : 'The source is playing on linked displays.');
      if (currentDialog === 'screens') refreshScreenOptions?.();
    } catch (error) {
      if (panelBody.contains(status)) {
        status.textContent = error.name === 'NotAllowedError' ? 'No screen was shared.' : 'Source unavailable. ' + error.message;
        if (touchDeck?.pageId === 'plate-screens') showDialogKeys('screens','Screens & OBS');
      }
    }
  }
  display.onchange = update;
  input.onchange = () => { if (input.files[0]) attach(fileTarget, input.files[0]); input.value=''; };
  const local = button('Choose a local video', () => {fileTarget=display.value;input.click();});
  const items = [button('VTuber companion stage',()=>openDialog('vtuber-stage','VTuber companion stage',createCompanionPanel(screenFeeds,window))),
    button('Runner profile and stream hub timer',openRunnerBoard),displayField, status, lower, raise, resetResolution, local, input];
  if (navigator.mediaDevices?.getDisplayMedia) items.push(button('Choose a window or screen', () =>
    attach(display.value, navigator.mediaDevices.getDisplayMedia({video:true,audio:false}))));
  items.push(restore, inherit,
    document.createElement('hr'), clean,
    tex('p','Use the clean URL in an OBS Browser Source for the title screen. A clean tab in the same browser profile follows the active game. To include a chosen video feed in OBS, capture the game window.'));
  if(present===openDialog)refreshScreenOptions=refresh;
  update();
  present('screens','Screens & OBS',list(...items));
}

function raceTime(ticks) {
  const centis = Math.floor(ticks * 100 / 120);
  return Math.floor(centis / 6000) + ':' + String(Math.floor(centis / 100) % 60).padStart(2,'0') + '.' + String(centis % 100).padStart(2,'0');
}
let lastWarpSequence = 0;
const turnNotice = $('play-turn');
let turnPanelKey='';
const turnForecast=tex('span','','turn-forecast');
const turnTiming=tex('span','','turn-timing');
function showTurnForecast(point,turn) {
  if(!cabinetMode && !turn?.peer)world?.forecastPeers(point);
  if(turn?.phase!=='planning' || !turnForecast.isConnected)return;
  const draft=cabinetMode?cabinetDraft:game.turnDraft;
  const seconds=turn.turnSizeMs/1000;
  if(point.choice!==draft.choice || Math.abs(point.seconds-seconds)>.001 ||
      ![point.x,point.y,point.z].every(Number.isFinite))return;
  const pose=[point.x,point.y,point.z].map(Math.round).join(', ');
  turnForecast.textContent='Projected position after '+seconds+' s · '+pose;
}
function drawTurnControls(turn,state) {
  if(!statusVisible)return;
  const cabinet=Boolean(cabinetMode);
  const controlsForTurn=cabinet?cabinetControls:game;
  if(!turn){
    if(!turnNotice.hidden)turnNotice.hidden=true;
    turnPanelKey='';return;
  }
  if(turnNotice.hidden)turnNotice.hidden=false;
  const draft=controlsForTurn.turnDraft;
  const recovery=turn.recovery;
  if(recovery && !recovery.local){
    const seconds=Math.max(0,Math.ceil((turn.nextAt-performance.now())/1000));
    const planning=turn.phase==='planning' || turn.phase==='waiting' && !turn.serial;
    const timer=planning && seconds?' · '+seconds+' s':'';
    const label='Turn '+recovery.index+' of '+recovery.total+' · '+turn.turnSizeMs/1000+' s per turn'+timer;
    if(turnTiming.textContent!==label)turnTiming.textContent=label;
  }
  const key=JSON.stringify([cabinet,cabinetAction,turn.round,turn.source,turn.phase,turn.peer,turn.anchored,turn.turnSizeMs,recovery?.total,draft,state.hasJump,state.hasDash]);
  if(key===turnPanelKey)return;
  turnPanelKey=key;
  const planning=turn.phase==='planning';
  const status=planning?(recovery?.local?'Movement paused':'Plan a turn'):turn.phase==='playback'?'Playing submitted turn':
    turn.peer && !turn.anchored?'Finding shared turn boundary':turn.peer?'Waiting for the other racer':'Turn submitted';
  turnNotice.replaceChildren(tex('span',(turn.source==='network'?'Network pressure':'Rendering pressure')+' · '+status));
  if(recovery && !recovery.local)turnNotice.append(turnTiming);
  if(!planning)return;
  if(document.pointerLockElement)document.exitPointerLock();
  turnForecast.textContent='';turnNotice.append(turnForecast);
  const controls=tex('span','','turn-choices');
  function allowEditing(){if(turn.automatic && !recovery)turn.nextAt=Math.max(turn.nextAt,performance.now()+2500);}
  controls.addEventListener('pointerdown',allowEditing);
  controls.addEventListener('focusin',allowEditing);
  controls.addEventListener('change',allowEditing);
  function optionsFor(label,key,options) {
    const select=document.createElement('select');
    select.setAttribute('aria-label',label);
    for(const [value,name] of options)select.add(new Option(name,value,false,String(draft[key])===String(value)));
    select.addEventListener('change',()=>controlsForTurn.configureTurn({[key]:key==='size'?Number(select.value):select.value}));
    controls.append(select);
  }
  optionsFor('Movement','choice',[['continue','Continue'],['stop','Stop'],['reverse','Reverse']]);
  if(!cabinet)optionsFor('Ability','ability',[['input','Use held inputs'],['none','No ability'],
    ...(turn.peer||state.hasJump?[['jump','Jump']]:[]),...(!turn.peer && state.hasDash?[['dash','Dash']]:[])]);
  if(!cabinet && (turn.peer || !world.drives(state.map))){
    optionsFor('After contact','reaction',[['continue','On contact · continue'],['stop','On contact · stop'],['reverse','On contact · reverse']]);
    optionsFor('After landing','landing',[['continue','On landing · continue'],['stop','On landing · stop'],['reverse','On landing · reverse']]);
  }
  if(!recovery)optionsFor('Turn length','size',[[500,'½ second'],[1000,'1 second']]);
  if(cabinet && cabinetAction)controls.append(tex('span',hollowScene.getState().actions?.find(item=>item.action===cabinetAction)?.label??cabinetAction));
  const auto=button(draft.automatic?'Auto on':'Auto off',()=>controlsForTurn.configureTurn({automatic:!draft.automatic}),'action');
  auto.setAttribute('aria-pressed',String(draft.automatic));
  if(!recovery)controls.append(auto);
  controls.append(button(recovery?.local?'Resume now':'Submit turn',()=>controlsForTurn.submitTurn(),'action'));
  controls.addEventListener('keydown',event=>event.stopPropagation());
  turnNotice.append(controls);
}
let announcedStart='',offeredStart=null;
function ticketStatus(state){
  const ticket=state.map.worldFoundation && world.jungle?.active()?world.jungle.ticket:null;
  // The command board hides the location panel. Use the existing status
  // output for the real simulation countdown, once per displayed second.
  const shared=world.jungleStart;
  const status=shared?.lockStatus || (shared?.lockId && shared.lockId===offeredStart?'Use to lock':'');
  const countdown=ticket?.phase==='reserved'?ticketLine(ticket):
    status && shared.view?.booking?'Block '+shared.view.booking.mark.number+' · '+status:'';
  const shown=(integrated || commandBoard) && statusVisible?countdown:'';
  if(shown!==announcedStart){
    if(shown)toast(shown);
    else if($('toast').textContent===announcedStart)$('toast').classList.remove('visible');
    announcedStart=shown;
  }
  if(countdown)return countdown;
  if(world.jungle?.watching)return 'Level Two · Spectator';
  if(world.jungle?.peaksResult)return ticketLine(world.jungle.peaksResult);
  return state.ratRaceActive && !state.race && ticket?ticketLine(ticket):'';
}
function updateRaceLine(state,hub,status='',timedPeaks=false,app=null) {
  let line=status;
  if(!line && hub && spiralPortals.active){
    const run=spiralPortals.active;
    line='Dev Spiral · '+run.from.level+' → '+run.to.level+
      (run.started===null?' · Reach start':' · '+raceTime(Math.max(0,state.tick-run.started)));
  } else if (!line && state.race && !hub) {
    const race = state.race;
    const shared=state.ratRaceActive && app?.room==='rat' && app.matchKind==='regular' && Number.isFinite(app.elapsed) && Number.isInteger(app.gate);
    const lines = shared ? [
      (app.racing?'Shared race ':'Shared finish ')+raceTime(Math.round(app.elapsed*120/1000)),
      'Gates '+app.gate+'/'+RAT_RACE_GATES.length,'Local course'
    ] : [raceTime(race.elapsedTicks)];
    if(timedPeaks && !race.ranked)lines.push('Unranked');
    if (race.bestTicks) lines.push('Best ' + raceTime(race.bestTicks));
    if (race.gateCount) lines.push('Gates ' + race.gateIndex + '/' + race.gateCount);
    if (shared || race.coins) {
      const required=shared && race.checkpoints?.[race.gateIndex]?.requiredCoins;
      lines.push('Coins '+race.coins+(required?' / '+required+' for gate '+(race.gateIndex+1):''));
    }
    if(state.monkey?.equipped)lines.push(state.monkey.boosted?'Monkey Ball boost':'Monkey Ball');
    line = lines.join('   ·   ');
  } else if (!line && state.globRun) {
    const gear=state.equipment;
    line=(globPracticeFile?'Practice · ':'')+'Gravy Globs '+state.globRun.found+'/'+state.globRun.total+
      ' · '+raceTime(state.globRun.elapsedTicks)+
      (gear?.magnetShield?' · Magnet Shield':'')+
      (gear?.gun?' · '+gear.mode+' · '+gear.ammo+' charges'+(gear.units?'':' · Find a Gun Power Unit'):'');
  }
  // Keep the text node attached. Replacing the child every tick forces a
  // layout on the next canvas size read even with the command board open.
  const output=$('race'),text=output.firstChild;
  if(line && text?.nodeType===3 && !text.nextSibling){
    if(text.data!==line)text.data=line;
  }else if(line || text)output.textContent=line;
}
function updateHud(state) {
  if (program) return;
  const turn=cabinetMode?currentCabinetTurn():game.playTurn;
  drawTurnControls(turn,state);
  if (currentDialog==='link-plates') refreshLinkOptions?.();
  const hub = state.mapId === hubId;
  offeredStart=startUseTarget(state)?.id??null;
  const ticket=ticketStatus(state);
  if(currentDialog==='jungle-tickets')refreshTicketPage(state,ticket);
  updateRaceLine(state,hub && !state.ratRaceActive,ticket,world.jungle?.peaksStart!=null,
    state.ratRaceActive && world.live()?world.frame?.app:null);
  // Rebuild controls on a visible state transition. Physics can tick 120 times a second.
  if (state.warpSequence !== lastWarpSequence) {
    lastWarpSequence = state.warpSequence;
    toast(state.lastWarpWasRecall ? (state.canStopDrift?'Drift stopped here':'Void recall · drift stopped') :
      state.warpDistance ? 'Warp · moved '+state.warpDistance+' world pixels' : 'Warp blocked');
  }
  const tutorialRoom=tutorialRoomAt(state.map,state.actor),crossing=tutorialJunctionAt(state.map,state.actor);
  const atExit=atTutorialExit(state.map,state.actor);
  const tutorialStop=tutorialRoom??crossing??(atExit?{id:'tutorial-exit'}:null);
  const nearPlace=state.map.waitRoom ? nearbyRoom : hub ? nearestRestaurant(sections(),state.actor) ?? world.nearby(state.actor) ?? nearbyRoom : null;
  const service=districtServiceAt(state,game.driving.manual);
  const areaName=hub && !state.map.waitRoom?creatorLocation(state.map,state.actor):'';
  const session=world.status();
  const worldSummary=world.summary;
  const museum=world.nearbyMuseum(state);
  const bonusGate=localCourtyard(state,session) && atBonusEntrance(state.actor);
  const fingerprint = [state.ratRaceActive,state.map.waitRoom?.id,tutorialStop?.id,nearPlace?.id,service?.id,service?.prompt,museum?.id,session.mode,session.connection,worldSummary,state.mapId,state.mode,state.selectedDeviceId,state.nearDeviceId,state.arcadeRide?.id,state.unlocked,
    areaName,state.storyPad?.label,state.castMember,state.web?.mode,state.hasDash,state.hasJump,state.hasClutch,state.hasCrawl,state.atNookMouth,state.canDive,state.canRecall,state.equipment?.gun,state.equipment?.modeCount,state.movement,state.passage?.to,state.pickup?.kind,state.puffCharges,state.diving].join('/');
  if (lastNotice !== state.notice) {
    lastNotice = state.notice;
    if (lastNotice.endsWith(' acquired') || lastNotice.endsWith(' gained speed') || lastNotice.endsWith(' activated') || lastNotice.includes(' joined the party') || lastNotice.startsWith('Find the matching') || lastNotice.startsWith('Fell to') ||
      lastNotice.startsWith('Seated.') || lastNotice.startsWith('Propeller ride')) toast(lastNotice);
  }
  const controls=fingerprint+(state.monkey?.prompt??'')+[offeredStart,bonusGate,state.bonus?.objective,state.bonus?.notice,state.bonus?.canUse].join('/');
  if (controls === previousHud) return;
  previousHud = controls;
  if(currentDialog==='gravy-globs')panelBody.querySelector('.glob-trial')?.refresh(state);
  if(!scopeAvailable() && reviveOptics?.enabled)scopeControls.enable(false);
  touchDeck?.refresh();
  root.classList.toggle('hub',hub);
  $('titlecard').hidden = true; $('selector').hidden = true;
  $('playhud').hidden = Boolean(commandBoard); $('playbar').hidden = false; $('touchpad').hidden = Boolean(commandBoard);
  $('back').hidden = hub;
  pushMuseumButton.hidden=!museum;
  $('use').hidden = (!hub && !state.passage && !state.storyPad);
  if (nearPlace || tutorialStop || state.map.worldActivity || state.monkey?.canUse) $('use').hidden=false;
  $('use').disabled = offeredStart===null && !service && !tutorialStop && !nearPlace && !state.map.waitRoom && !state.map.worldActivity && !state.nearDeviceId && !state.storyPad && !state.passage && !state.map.cabinetExhibit; $('dashpad').hidden = !state.hasDash;
  $('dashpad').textContent=state.castMember==='tangy'?'Glide / Dash':state.castMember==='spicy'?'Dash / Swing':'Dash';
  if(state.monkey?.canUse)$('use').disabled=false;
  if(bonusGate || state.bonus?.canUse){$('use').hidden=false;$('use').disabled=false;}
  root.querySelector('[data-hold="clutch"]').hidden=!state.hasClutch;
  root.querySelector('[data-hold="crawl"]').hidden=!state.hasCrawl;
  const jumpPad=root.querySelector('.jump-pad');
  jumpPad.hidden = !state.hasJump;
  jumpPad.textContent=state.puffCharges!=null ? (state.diving?'Diving':'Jump · '+state.puffCharges) : 'Jump';
  root.querySelector('[data-hold="shoot"]').hidden=!state.equipment?.gun;
  const modePad=root.querySelector('[data-hold="switchMode"]');
  modePad.hidden=!canSwitchMode(state);modePad.textContent=state.map.componentRoute?'Switch component':'Mode';
  const warpButton=root.querySelector('[data-hold="teleport"]');
  warpButton.hidden = !state.canWarp;
  warpButton.textContent=state.canRecall ? 'Recall' : 'Warp';
  warpButton.title=state.canStopDrift ? 'Stop drifting here' : state.canRecall ? 'Recall a recent position and stop drifting' : 'Warp forward';
  const divePad=root.querySelector('[data-hold="dive"]');
  divePad.hidden=!state.canDive;divePad.textContent=state.castMember==='spicy'?'Zip':'Dive';
  const currentCourse=state.ratRaceActive?state.map.sharedJungle:state.map;
  $('campaign').textContent = currentCourse.campaign;
  $('mapname').textContent = currentCourse.name;
  const nearby = devices.get(state.nearDeviceId);
  $('mapobjective').textContent = hub ? (nearby ? formatDevice(nearby) + ' · ' + nearby.name : 'Explore the arcade.')
    : state.passage ? 'Use to enter '+state.passage.label : state.storyPad ? 'Use · '+state.storyPad.label
    : state.castMember==='dicey' ? (state.diving?'Diving until landing.':state.puffCharges+' puffs. The last puff dives until landing.')
    : state.castMember==='spicy' ? (state.web?.mode==='cling'?'Clinging. Jump to push off.':'Hold Dash in the air to swing. Dive zips. Hold to stick or release before contact to slingshot.')
    : state.pickup && state.castMember==='janky' ? 'Collect the movement pickup to increase running speed.'
    : state.pickup && state.map.objective || (state.castMember==='tangy'?'Hold Dash to glide, Dive to gather speed, then Jump to bank upward.':'Reach the finish portal.');
  if (nearPlace && !nearby) $('mapobjective').textContent=nearPlace.name;
  if(areaName && !nearby)$('mapobjective').textContent=hollowDoorways.has(nearPlace?.id)
    ? (nearPlace.museumCut?'Use to return to the Hollow Soul district':nearPlace.name)+' · '+areaName : areaName;
  if (offersInstallers(nearby)) $('mapobjective').textContent='Use · '+installerService.name;
  else if (nearby?.availability==='unavailable' || retiredCabinet(nearby)) $('mapobjective').textContent=nearby.name+' · Exhibit only';
  if (state.map.waitRoom) $('mapobjective').textContent=nearbyRoom?'Use to inspect '+nearbyRoom.name:'Use for room access';
  if (state.arcadeRide?.id==='propeller-ride')$('mapobjective').textContent='Propeller ride in flight';
  else if(state.arcadeRide)$('mapobjective').textContent=retiredCabinet(devices.get(state.arcadeRide.id))?
    'Exhibit only · Jump to stand':'Use to play · Jump to stand';
  else if(nearby?.form && !retiredCabinet(nearby))$('mapobjective').textContent='Use to board '+nearby.name;
  if (state.map.worldActivity) $('mapobjective').textContent=worldSummary || state.map.description;
  if (currentCourse.campaign==='Rat Race' && currentCourse.depthCourse) $('mapobjective').textContent=currentCourse.description;
  if(state.map.componentRoute)$('mapobjective').textContent=state.race.components.length===1?state.map.description:
    state.movementName+' · Switch components with Mode (K). Land on the upper finish platform with a collected component.';
  if(state.monkey?.prompt)$('mapobjective').textContent=state.monkey.prompt;
  if (state.map.cabinetExhibit) $('mapobjective').textContent='Cross to the green gate to enter '+state.map.cabinetExhibit.name+'. The amber gate returns to the cabinet.';
  if(state.map.engineTutorial)$('mapobjective').textContent=tutorialRoom?'Use · '+tutorialRoom.title:
    crossing?'Use · '+crossing.title:atExit?'Use · Return to courtyard':'Follow a gallery to the next lesson.';
  if(service)$('mapobjective').textContent='Use · '+service.prompt;
  if(state.atNookMouth)$('mapobjective').textContent='Clutch to ride to the basin';
  if (state.canRecall) $('mapobjective').textContent='Void · Recall to stop drifting';
  if (state.canStopDrift) $('mapobjective').textContent='Void · Warp to stop here';
  $('world-session').textContent=session.mode==='idle' ? '' : session.message;
  if(bonusGate)$('mapobjective').textContent='Use · Enter AiAi’s time portal';
  if(state.bonus){
    const chapter=bonusRoute.chapters[state.bonus.chapter];
    $('campaign').textContent='AiAi · '+chapter.game;
    $('mapname').textContent=chapter.title;
    $('mapobjective').textContent=state.bonus.objective;
    $('world-session').textContent=state.bonus.notice;
  }
  canvas.setAttribute('aria-label', state.map.name + ', playing, ' + state.actor.name);
  const selected = devices.get(state.selectedDeviceId);
  if (selected) {
    const kind = selected.kind === 'handheld' ? 'Handheld' : 'Arcade cabinet';
    $('device-kind').textContent = kind + ' · ' + formatDevice(selected);
    for (const [id,entry] of railButtons) entry.setAttribute('aria-pressed', String(id === selected.id));
  }
  if (state.mode === 'play' && activeFile && state.map.campaign === 'Subgame Zero') {
    const slot = preferences.files[activeFile] || {};
    if (slot.map !== state.mapId || !slot.abilities) saveStory(state.mapId,state.abilities);
  }
}

const bindings = new Map(Object.entries({
  ArrowLeft:'left', KeyA:'left', ArrowRight:'right', KeyD:'right',
  KeyJ:'shoot',KeyK:'switchMode',KeyG:'clutch',KeyZ:'crawl',
  ArrowUp:'jump',KeyW:'jump',Space:'jump',KeyF:'dive',KeyT:'teleport',ShiftLeft:'dash',ShiftRight:'dash'
}));
const fourWayBindings = {KeyW:'forward', ArrowUp:'forward', KeyS:'backward', ArrowDown:'backward'};
const alternateCodes=new Set(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','ShiftRight']);
function canSwitchMode(state){return state.equipment?.modeCount>1 || state.race?.components?.length>1;}
const pressedKeys=new Map();
const heldSources = new Map();
const flightStick={x:0,y:0};
function hold(action, source, down, stillHeld) {
  const lens=game.ratLens;
  if(!lens && down && !heldSources.get(action)?.size && ['left','right','forward','backward','jump','dive'].includes(action))enterMovementView();
  // The first movement can switch layouts and synchronously remove this source.
  if (stillHeld && !stillHeld()) return;
  let holders = heldSources.get(action);
  if (!holders) { holders = new Set(); heldSources.set(action, holders); }
  const wasHeld = holders.size > 0;
  if (down) holders.add(source); else holders.delete(source);
  if (wasHeld === (holders.size > 0)) return;
  const downNow = holders.size > 0;
  if(lens){lens.hold(action,downNow);return;}
  if (isHollowSoul()) {
    if (downNow) {
      if((isMapWalk() || isOpeningWalk()) && hollowMovement.includes(action))nextWalkStep=performance.now()+160;
      cabinetInput(action);
    }
    return;
  }
  if(freeFlight())return;
  if(game.mapId===hubId && !game.driving.manual)return;
  world.input(action,downNow);
  game.press(action,downNow);
}
function clearMovementInputs() {
  game.ratLens?.clear();
  lookLock.release();
  for(const action of ['clutch','crawl'])if(heldSources.get(action)?.has('pad'))heldOnGuestExit.add(action);
  flightStick.x=flightStick.y=0;
  heldSources.clear(); pressedKeys.clear(); game.clearInput(); world?.clear();
  for (const button of document.querySelectorAll('[data-hold].held')) button.classList.remove('held');
}
function releaseInputs() {
  touchDeck?.releaseInputs?.();
  clearMovementInputs();
}
const startOrUse = () => interact();
const maneuverKeys={ArrowUp:'front',ArrowDown:'back',ArrowLeft:'left',ArrowRight:'right'};
window.addEventListener('keydown',event=>{
  if(game.ratLens || !event.altKey || event.ctrlKey || event.metaKey || !shellActive() || program || panel.open || controlsBlocked() ||
      event.target?.closest?.('input,textarea,select,[contenteditable="true"]'))return;
  if(event.code==='KeyO' && !event.shiftKey && game.getState().mode==='play'){
    event.preventDefault();event.stopImmediatePropagation();
    if(!event.repeat)toggleOuterComparison();
    return;
  }
  if(event.code==='KeyS' && !event.shiftKey && scopeAvailable()){
    event.preventDefault();event.stopImmediatePropagation();
    if(!event.repeat)toggleScope();
    return;
  }
  const move=maneuverKeys[event.code];
  if(!move || game.getState().mode!=='play')return;
  event.preventDefault();event.stopImmediatePropagation();
  if(!event.repeat)performEyeManeuver(move);
},true);
function keyboard(event, down) {
  if(event.code==='Escape' || event.code==='Backspace' ||
      event.key==='Escape' || event.key==='Backspace')return;
  if (!down && pressedKeys.has(event.code)) {
    hold(pressedKeys.get(event.code),event.code,false);
    pressedKeys.delete(event.code);
    return;
  }
  if (!shellActive() || program || event.altKey || event.ctrlKey || event.metaKey) return;
  if(panel.open && currentDialog==='snapshots' && world.recorder.running && event.target?.closest?.('[data-recording-drive]')){
    const action=fourWayBindings[event.code] || bindings.get(event.code);
    if(['left','right','forward','backward','jump','dive','clutch','dash','teleport'].includes(action) ||
        (action==='crawl' && game.getState().hasCrawl)){
      event.preventDefault();game.press(action,down);
    }
    return;
  }
  if (controlsBlocked() || event.target?.closest?.('input,textarea,select,[contenteditable="true"]') ||
      (commandBoard && touchDeck?.ownsCode?.(event.code))) return;
  if(!panel.open && event.code==='Slash' && down && !event.repeat){event.preventDefault();openChat();return;}
  if (event.code === 'KeyM' && down && !event.repeat) {
    event.preventDefault();
    if (panel.open) closeDialog(); else if (commandBoard) touchDeck.toggleMenu(); else openMenu();
    return;
  }
  if (panel.open) {
    if (down && !event.repeat && panelJumpButton && ['Space','ArrowUp','KeyW'].includes(event.code) &&
        (event.code !== 'Space' || !(document.activeElement instanceof HTMLButtonElement) || document.activeElement === panelJumpButton)) {
      event.preventDefault(); panelJumpButton.click();
    }
    return;
  }
  const state = game.getState();
  if (!commandBoard && ['Equal','Minus','KeyV','KeyX'].includes(event.code) && !isHollowSoul()){
    event.preventDefault();
    if(down && !event.repeat){
      if(event.code==='KeyV'){if(state.mode==='play')cycleMapView();}
      else if(event.code==='KeyX'){if(state.mode==='play')cycleMapVisibility();}
      else stepZoom(event.code==='Equal'?1.25:.8);
    }
    return;
  }
  if (!commandBoard && event.code === 'KeyC' && down && !event.repeat) {event.preventDefault();nextPlateCamera();return;}
  if (!commandBoard && (event.code === 'Enter' || event.code === 'KeyE')) {
    if (event.code === 'Enter' && document.activeElement instanceof HTMLButtonElement &&
        document.activeElement.dataset.device !== state.selectedDeviceId) return;
    event.preventDefault();
    if (down && !event.repeat) startOrUse();
    return;
  }
  if (commandBoard && !alternateCodes.has(event.code)) return;
  const flying=freeFlight();
  const action = ((flying || state.map.space || state.map.depthCourse || isHollowSoul()) && fourWayBindings[event.code]) || bindings.get(event.code);
  if (!action || (action==='dive' && !flying && !state.canDive) || (action==='clutch' && (flying || !state.hasClutch))) return;
  // An unavailable dash must not latch the runner's previous direction for a tick.
  if(action==='dash' && !game.ratLens && !state.hasDash && (state.ratRaceActive || state.map.campaign==='Rat Race'))return;
  if(action==='crawl' && (flying || isHollowSoul() || !state.hasCrawl))return;
  if((action==='shoot' && !state.equipment?.gun) || (action==='switchMode' && !canSwitchMode(state)))return;
  if (flying || game.getState().mode === 'play') {
    event.preventDefault();
    if (down && !event.repeat) {
      if (game.ratLens?.active===false && alternateCodes.has(event.code)) return;
      pressedKeys.set(event.code,action);
      hold(action,event.code,true);
    }
  }
}
window.addEventListener('keydown', e => keyboard(e,true));
window.addEventListener('keyup', e => keyboard(e,false));
function releaseWindowInputs() {
  releaseInputs();
  lastPad = {};
}
window.addEventListener('blur',releaseWindowInputs);
document.addEventListener('visibilitychange', () => { if (document.hidden) releaseWindowInputs(); });
for (const key of document.querySelectorAll('[data-hold]')) {
  const action = key.dataset.hold;
  key.addEventListener('pointerdown',e => {
    e.preventDefault(); key.setPointerCapture(e.pointerId); hold(action,'touch'+e.pointerId,true); key.classList.add('held');
  });
  const release = e => {hold(action,'touch'+e.pointerId,false); key.classList.remove('held');};
  key.addEventListener('pointerup',release); key.addEventListener('lostpointercapture',release);
}
$('help').onclick = openHelp; $('menu').onclick = openMenu;
if (integrated) $('menu').textContent = 'Settings';
$('start').onclick = startSelectedGame;
$('use').onclick = () => { interact(); if(!lessonOpen && !panel.open)canvas.focus({preventScroll:true}); };
$('back').onclick = () => { enter(hubId); };

let lastPad = {};
let heldOnGuestExit = new Set();
const readPadKeys = createFocusedGamepadReader(document, () => sampleStandardGamepad(navigator));
function pollPad(time) {
  if (program || document.hidden) return;
  const keys = readPadKeys();
  if (!keys) {
    heldOnGuestExit.clear();
    if (Object.keys(lastPad).length) {
      for (const action of ['left','right','forward','backward','jump','dive','teleport','dash','clutch','crawl','shoot','switchMode']) hold(action,'pad',false);
      lastPad = {};
    }
    return;
  }
  if(controlsBlocked() || panel.open){
    for(const action of ['clutch','crawl'])if(keys[action])heldOnGuestExit.add(action);
  }
  for (const action of heldOnGuestExit) {
    if (!keys[action]) heldOnGuestExit.delete(action);
    keys[action] = false;
  }
  const edge = action => keys[action] && !lastPad[action];
  if (controlsBlocked()) {
    lastPad = keys;
    return;
  }
  if (isHollowSoul()) {
    for (const action of hollowMovement) hold(action,'pad',!!keys[action]);
    if (edge('use')) cabinetInput('use');
    if (edge('start')) closeHollowSoul();
  } else if (panel.open) {
    if (edge('teleport')) closeDialog();
    else if (edge('jump') && panelJumpButton) panelJumpButton.click();
  } else {
    const state = game.getState();
    if (state.mode==='play' && !raceSpectator && (keys.lookX || keys.lookY)) {
      const seconds=Math.min(50,time-(lastDisplayTime??time))/1000;
      renderer.orbit(keys.lookX*270*seconds,keys.lookY*200*seconds);
    }
    if(freeFlight()){
      for(const action of ['left','right','forward','backward','jump','dive'])hold(action,'pad',keys[action]);
      if(edge('start'))openMenu();
    } else {
      for (const a of ['left','right','jump','teleport']) hold(a,'pad',keys[a]);
      hold('dive','pad',state.canDive && keys.dive);
      hold('clutch','pad',Boolean(state.hasClutch && keys.clutch));
      hold('crawl','pad',Boolean(state.hasCrawl && keys.crawl));
      hold('shoot','pad',Boolean(state.equipment?.gun && keys.shoot));
      hold('switchMode','pad',Boolean(canSwitchMode(state) && keys.switchMode));
      for (const a of ['forward','backward']) hold(a,'pad',Boolean(state.map.space || state.map.depthCourse) && keys[a]);
      hold('dash','pad',keys.dash);
      if (edge('use')) interact();
      if (edge('start')) openMenu();
    }
  }
  lastPad = keys;
}
try {
  const receive=program ? next=>{
    if (next?.actor && next.map?.platforms && Array.isArray(next.devices)) {
      const previous=monitorState?.map;
      // BroadcastChannel clones arrays. Keep the same courtyard geometry
      // between movement samples so OBS retains its built stage and far images.
      if(next.map.id===hubId && previous?.id===hubId && next.map.space?.terrainRevision &&
          next.map.space.terrainRevision===previous.space?.terrainRevision &&
            next.map.worldLayout?.signature===previous.worldLayout?.signature){
          syncCityGeometry(previous.worldLayout,next.map.worldLayout);
          next.map=previous;
        }
      if(next.map.engineTutorial)next.map=tutorialMap;
      // OBS receives a structured clone on every sample. Bonus geometry only
      // changes within a station when the unfolded ribbon joins the collision map.
      if(next.bonus && previous?.id===next.map.id &&
          previous.space.plates.length===next.map.space.plates.length)next.map=previous;
      if(next.map.cabinetExhibit && previous?.id===next.map.id && next.map.cabinetExhibit.signature===previous.cabinetExhibit?.signature)next.map=previous;
      monitorState=next;receivedAt=performance.now();
    }
  } : null;
  let service;
  try {service=navigator.serviceWorker;} catch {} // Storage can be blocked independently of the channel.
  broadcast=createProgramFeed(new BroadcastChannel('backup-strats.plate.program.v1'),{receive,service});
} catch {}
// Ordinary Immersion enters the registered stage. A saved cabinet is a
// selector preference, not an instruction to leave the starting surface.
const stageEntry=integrated && game.courtyardMap.worldFoundation===true &&
  ![...params].some(([key,value])=>key==='store'||(value!=='demo'&&['open','play','preview','view'].includes(key))) &&
  !invitedWorldHost() && !isCommaLocalOrigin(location);
choosingEntry=publicEntry && stageEntry && !root.dataset.initialCar && !root.directWorld;
if(stageEntry)renderer.prelinkOpening?.();
if(choosingEntry)root.dataset.voidPending='true';
const startup = {mapId:hubId,mode:'play',actorName:'Gravy Guy',
  deviceId:stageEntry?undefined:devices.has(preferences.device)?preferences.device:integrated?undefined:'subgame-0',
  unlocked:preferences.unlocked === true, records:preferences.records, storyFile:preferences.files[preferences.file]};
const controlsBlocked=()=>choosingEntry || lessonOpen || Boolean(touchDeck?.blocking);
function movement(label,short,action) {
  return {label,short,down:(source,stillHeld) => {
    hold(action,source,true,stillHeld);
  },up:source => hold(action,source,false)};
}
const directions={
  up:movement('Move forward','↑','forward'), down:movement('Move backward','↓','backward'),
  left:movement('Move left','←','left'), right:movement('Move right','→','right')
};
const textNavigation=createTextNavigation({
  game,world,maps:[...PLATE_MAPS,tutorialMap],districtCourses:[...creatorCourses.values()],
  devices:PLATE_DEVICES.map(d=>retiredCabinet(d)?{...d,name:cabinetMenuName(d)}:d),
  hold,use:interact,setManualDriving:manual=>selectCarCamera(manual?null:'director'),dismountCar:()=>visitCar('dismount'),isOpen:textViewActive,
  prepareMovement(){if(freeFlight())switchPlateView('follow');},
  enterMap(id){
    // Independent play owns the slot only after the chosen map opens.
    const file=activeFile,practice=globPracticeFile;
    return enter(id,undefined,true,()=>{
      if(activeFile===file && globPracticeFile===practice){activeFile=null;globPracticeFile=null;}
    });
  },
  selectDevice(id){selectDevice(id);return game.getState().selectedDeviceId===id;},
  guestScene(){
    const hollow=hollowScene.getState();
    if(hollow.visible){
      const actions=hollow.busy?[]:hollow.canRetry?
        [{id:'retry',label:hollow.retryLabel,run:hollowScene.retry}]:
        hollow.actions.map(item=>({id:item.action,label:item.label,run:()=>cabinetInput(item.action)}));
      return {state:hollow.plate,actions,notice:hollow.status,leave:closeHollowSoul};
    }
    return null;
  }
});
const featureKeyboard=createFeatureKeyboard(root,()=>touchDeck,toast);
function parkSavedScenePlayback(){
  const hold=Symbol();
  savedSceneHolds.add(hold);
  if(savedSceneHolds.size===1){
    if(cityRefreshPending){
      // Invalidate a running read as well as a scheduled one. Resume from the current scope.
      cityRequest++;
      clearTimeout(cityTimer);
    }
    releaseInputs();
    syncShell();
  }
  return ()=>{
    if(savedSceneHolds.delete(hold) && !savedSceneHolds.size){
      if(cityRefreshPending)scheduleCityExamples();
      syncShell();
    }
  };
}
function openCopyEvidence(gameId, retryEntry) {
  if (panel.open) closeDialog();
  const sourceGames = maps.map(map => map.sourceScenario?.sourceGameId).filter(id => typeof id === 'string' && id.trim());
  return openCopyEvidenceCommands(startFeature('Game copy evidence'), {gameId, retryEntry, sourceGames});
}
function localReplayState(display){
  if(program || world.watching || raceSpectator || courtyardTour?.active ||
    world.status().holdScene || savedSceneHolds.size>1)return null;
  const state=display??world.view(game.getState());
  return localCourtyard(state,world.status())?state:null;
}
const traversalScene=createTraversalScene(
  localReplayState,game.driving,world.recorder
);
world.recorder.traversalScene=traversalScene;
// The ordinary local Free spawn admission owns this visit, including when
// Android's port arrives after the player has chosen their name.
const phoneVisit={entered:false,get phone(){return phoneGhost(window);},sync:syncPhoneGhost};
world.recorder.phoneVisit=phoneVisit;
let observedPhone;
function syncPhoneGhost(){
  if(!phoneVisit.entered && (!choosingEntry || !shellActive() || document.hidden))return;
  const phone=phoneVisit.phone;
  if(!phone)return;
  if(phone!==observedPhone){
    observedPhone=phone;
    if(!currentWorldHost())toast(phone.enabled?
      phone.interval?'Google activity and steps move Gravy Guy and save a phone ghost. Stop in Vector Traversal.':
      'World’s Fastest uses physical activity to move Gravy Guy and save a local ghost. Stop in Vector Traversal.':
      'Phone ghost off · Enable in Vector Traversal');
    phone.watch(({status,description},before)=>{
      if(status!==before && !featureKeyboard.active && ['recording','denied','unavailable','off','busy'].includes(status))
        toast(status==='recording'?'Phone ghost on · Stop in Vector Traversal':description);
    });
  }
  phone.visit(Boolean(phoneVisit.entered && shellActive() && !document.hidden && !choosingEntry && !game.ratLens && !isHollowSoul() &&
    !raceSpectator && !courtyardTour?.active && !cardTable && !laVisit && !savedSceneHolds.size &&
    !world.watching && !world.savedEnvironment && !world.recorder.frozen && !world.recorder.privateFlight &&
    !world.jungle?.reservedOrRacing && !world.live() && !world.status().holdScene &&
    !world.recorder.running && !game.archiveDependency && world.recorder.available()));
  if(!phone.active || !shellActive() || document.hidden)phoneVisit.dock?.hide();
}
window.addEventListener('pagehide',()=>phoneVisit.phone?.visit(false));
function startFeature(title,instance,options){
  const ctx=featureKeyboard.begin(title,instance,options);
  if(window.maxAndroid)ctx.openAndroidRecorder=back=>openAndroidRecorder({...ctx,renderer,
    invalidate:()=>{settingsFrame=null;}},window.maxAndroid,showAndroidWorld,back);
  return Object.assign(ctx,{game,world,toast,phoneVisit:world.recorder?.phoneVisit,traversalScene,releaseInputs,navigation:textNavigation,openTextMe:()=>openTextWorld(),parkSavedScenePlayback,openLATrail,
    returnTo3D:closeDialog,pinsAvailable:()=>extraViewVisible,
    renderingAllocations:()=>renderingResources.inspect(visit=>{
      ObservationMap.allocations(observationMap.parentElement.children,visit,canvas);
      preparePinMap?.allocations(visit);
    }),
    renderingCache(){
      const map=game.getState().map,cache=renderer?.fields.renderCache?.();
      if(!cache?.storage || cache.mapId!==map.id)return null;
      return {...cache,current:()=>cache.storage.current() && game.getState().map===map,
        repaint(){paintedMap=null;lastPinSample=null;}};
    },
    openPins:back=>openPinControls(back,ctx.show),openConnection:back=>openSharedConnection(ctx,back),
    resumeSnapshot(snapshot){
      const active=ctx.currentVisit(),file=selectedScene();
      return resumeAfterField(snapshot,()=>active() && selectedScene()===file,()=>{
        if(!world.restore(snapshot))throw Error('The saved scene could not be restored.');
        closeDialog();
        takeControl();
      });
    }
  });
}
async function launchRecordApp(id,title){
  const ctx=startFeature(title);
  try{await workRecordApps(ctx).find(app=>app.id===id).run();}
  catch(error){ctx.show({id:id+'-unavailable',title,description:error.message,items:[
    {id:'retry',label:'Retry',run:()=>launchRecordApp(id,title)}
  ]});}
}
function moveWithStick(x,y) {
  if(game.ratLens){game.ratLens.analog(x,y);return;}
  if(x || y)enterMovementView();
  if(freeFlight()){flightStick.x=x;flightStick.y=y;return;}
  if (isHollowSoul()) {
    for(const [action,pressed] of [['forward',y<-.25],['backward',y>.25],['left',x<-.25],['right',x>.25]])
      hold(action,'hollow-stick',pressed);
    return;
  }
  if(game.mapId===hubId && !game.driving.manual)return;
  game.setAnalog(x,y);
  world.analog(x,y);
}
if (commandBoard) {
  const actions = {
    ...directions,
    jump:movement('Jump','Jump','jump'), warp:movement('Warp','Warp','teleport'),
    clutch:movement('Clutch','Clutch','clutch'),
    crawl:movement('Crawl','Crawl','crawl'),
    dash:{...movement('Dash','Dash','dash'),get boardLabel(){return game.getState().castMember==='spicy'?'Dash / Swing':'Dash';}},
    shoot:movement('Fire charge','Fire','shoot'),switchMode:{...movement('Change mode','Mode','switchMode'),get boardLabel(){return game.getState().map.componentRoute?'Switch component':'Mode';}},
    dive:{...movement('Dive','Dive','dive'),get boardLabel(){return game.getState().castMember==='spicy'?'Web zip':'Dive';}},
    recall:{...movement('Recall a recent position and stop drifting','Recall','teleport'),boardLabel:'Recall'},
    use:{label:'Use',down:()=>interact()},
    pushMuseum:{label:'Push museum plate',down:pushNearbyMuseum},
    camera:{label:'Camera',down:nextPlateCamera},
    zoomIn:zoomAction('Zoom in',1.25),zoomOut:zoomAction('Zoom out',.8),
    mapFocus:{get label(){return game.ratLens?'Open cabinet commands':'Cycle holographic view';},get boardLabel(){return game.ratLens?'Map':null;},down:cycleMapView},
    mapVisibility:{label:'Cycle visible layers',down:cycleMapVisibility}
  };
  const apps = [
    {id:'settings',label:'Settings',run:openMenu}, {id:'cabinets',label:'Cabinets',run:openCabinets},
    {id:'camera',label:'Camera',run:openCameraViews}, {id:'minimap',label:'Holographic view',keywords:'minimap projection cinematic visibility layers',run:openMapSettings}, {id:'screens',label:'Screens & OBS',run:openScreens},
    {id:'online',label:'Play online',run:openOnline},
    {id:'car',label:'Car mode',keywords:'view car comma paired vehicle telemetry ride',run:openCarMode},
    {id:'comma',label:'PassApp · Driving trails',keywords:'comma 4 vehicle telemetry replay driving plans delivery breadcrumbs seed runs',run:openDrivingTrails},
    {id:'text-world',label:'TextMe',keywords:'chat files local objects text simple void',run:openTextWorld},
    {id:'spatial-chat',label:'Wait 4 Me',keywords:'nearby chat speak text rooms shared waiting admission',run:openChat},
    {id:'world',label:'World’s Fastest destinations',run:openWorld},
    {id:'game-museum',label:'Axiom Gauge · Game museum',keywords:'rankings functional lexicon Dark Souls Halo Hollow Soul supercuts',run:openMuseum},
    {id:'spiral-boards',label:'Dev Spiral boards',keywords:'start finish point link portals challenges',run:openSpiralBoards},
    {id:'zero-bonus',label:'Subgame Zero Bonus',searchOnly:true,keywords:'AiAi Mario Spyro time travel',run:openBonus},
    {id:'portal-network',label:'Portal network',keywords:'point link digital world hub portal permissions race',run:openPortalNetwork},
    {id:'plate-editor',label:'Tectonic plate editor',run:openWorkshop},
    ...(publicEntry?[{id:'display-case',label:'Display casing',run:editDisplayCase}]:[]),
    {id:'keyboard',label:'Keyboard controls',run:openInstruments},
    {id:'plate',label:'Return to plate',run:() => isHollowSoul() ? closeHollowSoul() : enter(hubId)},
    ...(integrated?[{id:'immersion',label:'Back to immersion',run:() => $('close-game').click()}]:[]),
    {id:'axiom-gauge',label:'Axiom Gauge',keywords:'community reviews subscriptions ratings contributions',run:()=>gauge.show()},
    {id:'textme',label:'TextMe records',keywords:'invoice receipt standards Encyclopedia of Proofs Axiom Gauge',run:()=>launchRecordApp('textme','TextMe records')},
    {id:'housing',label:'Housing & furniture',run:openHousing},
    {id:'engine-tutorial',label:'Engine tutorial',keywords:'lessons training movement guide',run:openTutorial}
  ];
  const hasMinimap=()=>extraViewVisible && (!ratLens||activeRatPlayer()) && !isHollowSoul();
  const mapTurns=minimapRotationCommands(minimapPins,()=>minimapState().mapId)
    .map(({id,label,run})=>({id:'page.minimap-pins.'+id,label,keywords:'lower minimap rotation macro',
      searchOnly:true,inPlace:true,run:()=>{
        if(!hasMinimap())return;
        try{run();}catch(error){toast(error.message);}
      }}));
  const cabinetCommands=cabinetDestinations.map(device=>({id:'cabinet-'+device.id,label:cabinetMenuName(device),
    keywords:'cabinet game '+device.id,searchOnly:true,run:()=>visitCabinet(device.id)}));
  const localApp={id:'local-play',label:'Local play',keywords:'jump courses challenges games stats rooms bots credits',run:openLocalPlay};
  const recordApps=workRecordApps({world,game}).map(({id,label,keywords})=>({id,label,keywords,run:()=>launchRecordApp(id,label)}));
  touchDeck=commandBoard.create({root,canvas,actions,discover:discoverPlatformPages,
    onMapSizeChange:refreshMapPresentation,apps:()=>[...entryPhoneApps(),...apps.filter(app=>extraViewVisible || app.id!=='minimap'),
      ...(hasMinimap()?mapTurns:[]),
      ...(world.recorder?.phoneVisit?.phone?.interval?[{id:'phone-strawmen',label:phonePanelTitle,
        keywords:'bottom panel strawman motion walking running google raw steps compare sync delay',
        searchOnly:true,run:()=>showPhonePanel(startFeature(phonePanelTitle))}]:[]),
      {id:'resume',label:'Resume',code:'Enter',keywords:'play world',
        run:()=>canvas.focus({preventScroll:true})},
      {id:'status',label:'Current location',keywords:'status campaign objective race session',run:()=>{
        const lines=[...$('playhud').children].map(node=>node.textContent.trim()).filter(Boolean);
        openDialog('location','Current location',...lines.map(line=>tex('p',line)));
      }},
      ...(renderer?[{id:'graphics',label:'Graphics',run:openGraphicsSettings},
        {id:'graphics-edition',label:'Switch graphics edition',searchOnly:true,run:switchGraphicsEdition}]:[]),
      ...(lookLock.supported && renderer?[{id:'look-lock',label:lookLock.locked()?'Unlock look':'Lock look',keywords:'pointer lock mouse',run:lookLock.toggle}]:[]),
      ...(scopeAvailable()?[{id:'scope',label:reviveOptics?.enabled?'Close scope':'Scope',keywords:'first person zoom optics',run:toggleScope}]:[]),
      {id:'controls-help',label:'Controls',searchOnly:true,run:openHelp},
      {id:'runner',label:'Runner profile',searchOnly:true,run:openRunnerBoard},
      {id:'receipts',label:'Network receipts',searchOnly:true,run:openReceipts},
      {id:'globs',label:'Gravy Globs',searchOnly:true,run:openGlobs},
      ...(!isHollowSoul()?cabinetCommands:[]),
      ...(localCourtyard(world.view(game.getState()),world.status())?[localApp]:[]),
      ...(tourAvailable()?[{id:'courtyard-tour',label:'Two-bot courtyard tour',keywords:'replay Cards World 1-1',run:openCourtyardTour}]:[]),
      {id:'car-store',label:'Car Store',keywords:'phone photo storefront inventory orders pickup QR',run:()=>openCarStoreCommands(startFeature('Car Store'))},
      {id:'copy-evidence',label:'Game copy evidence',keywords:'private photo camera import saved game copy',run:()=>openCopyEvidence()},
      {id:'snapshots',label:'Saved work',keywords:'development editor save reopen import export replay pins MAX Studio flight macros',run:openSnapshots},
      {id:'inspect-geometry',label:'Inspect geometry',keywords:'source physical mesh bounds display representation field',
        run:()=>openGeometryInspection(startFeature('Inspect geometry'),()=>renderer?.fields)},
      ...recordApps.filter(app=>app.id!=='textme'),
      ...(ratLens || ratPracticeAvailable(game.getState())?[{id:'rat-map',label:'Rat Race map',keywords:'practice cabinet Safe Side Jungle seat levels atlas walk trials secret missions',run:openRatMapCommands}]:[])],onStick:moveWithStick,
    isActive:()=>shellActive() && (!panel.open || dialogSearch?.active) && !lessonOpen,openSettings:openMenu,
    tasks:() => {
      const active = [{id:'game',label:game.getState().map.name,run:() => {closeDialog();canvas.focus({preventScroll:true});}}];
      if (screenFeeds.hasSources()) active.push({id:'screen-source',label:'Screen source',run:openScreens,close:screenFeeds.clear});
      return active;
    },
    onKeyboardChange:visible => document.body.classList.toggle('game-keyboard-visible',visible),
    readContext:() => {
      if(ratLens)return {id:'arcade',inputContext:ratLens.active?'rat-map-driving':'rat-map-'+ratLens.layer,blocked:!shellActive(),
        keys:[...(ratLens.active?['up','down','left','right','jump','dash','dive','clutch']:[]),
          'use','zoomIn','zoomOut','mapFocus']};
      if (isHollowSoul()) return hollowControlContext();
      if(freeFlight())return {id:'arcade',inputContext:'free-camera',keys:['up','down','left','right','jump','dive','camera','zoomIn','zoomOut',...(extraViewVisible?['mapFocus','mapVisibility']:[])],blocked:!shellActive()};
      const state=world.view(game.getState()), hub=state.mapId===hubId;
      const keys=['left','right'];
      if(state.hasJump) keys.push('jump');
      if(state.canWarp) keys.push(state.canRecall?'recall':'warp');
      if(state.canDive) keys.push('dive');
      if(state.map.space || state.map.depthCourse) keys.push('up','down');
      if(state.hasDash) keys.push('dash');
      if(state.hasClutch) keys.push('clutch');
      if(state.hasCrawl) keys.push('crawl');
      if(state.equipment?.gun)keys.push('shoot');
      if(canSwitchMode(state))keys.push('switchMode');
      if(state.map.waitRoom || !hub || districtServiceAt(state,game.driving.manual) || state.nearDeviceId || atRestaurant() || world.nearby(state.actor) || nearbyRoom || startUseTarget(state)) keys.push('use');
      keys.push('camera','zoomIn','zoomOut');
      if(extraViewVisible && state.mode==='play')keys.push('mapFocus','mapVisibility');
      if(world.nearbyMuseum(state))keys.push('pushMuseum');
      return {id:hub?'arcade':'course',inputContext:state.mapId+':'+world.live()+(state.castMember==='spicy'?':spicy':''),keys,blocked:!shellActive(),
        entryReceiving:integrated&&choosingEntry,backFromPlay:integrated&&choosingEntry?leaveEntry:undefined};
    }
  });
  dialogSearch=createDialogCommandSearch(panel,panelBody,touchDeck,dialogEntries,labelOf);
  document.body.classList.add('command-board-ready');
  document.addEventListener('shellcontrollayout',()=>{if(shellActive())touchDeck.openLayout();});
  new MutationObserver(()=>touchDeck.refresh()).observe(panel,{attributes:true,attributeFilter:['open']});
  document.addEventListener('max-platform-menu',()=>{
    if(!shellActive())return;
    if(choosingEntry)chooseDestination();
  });
  document.addEventListener('shellgamekeyboard',()=>{if(shellActive() && !choosingEntry){if(panel.open)dialogSearch.toggle();else touchDeck.toggleMenu();}});
}

function hollowControlContext() {
  const room=hollowScene.getState();
  const keys=room.view && !room.view.atLoadedControl && !room.canRetry ? ['left','right','up','down'] : [];
  if (room.canRetry || room.actions.some(action=>action.shortcut)) keys.push('use');
  // Use the same remap scope as the courtyard for the shared movement keys.
  return {id:'arcade',inputContext:'hollow-soul:'+room.view?.room,hudState:room.canRetry?'retry':keys.includes('up')?'hollow':'loaded',
    analog:false,keys,blocked:!shellActive()};
}

const observationMap = $('observationMap');
phoneVisit.dock=createPhoneDock(observationMap.parentElement);
let preparePinMap,lastPinSample;
function paintObservationPanes(snapshot,options,compact,opacity){
  const dock=observationMap.parentElement;
  const sizes=compact?options.paneSizes:['full'];
  const motion=dock.lastElementChild?.id==='phone-strawmen'?dock.lastElementChild:null;
  const count=sizes.length+Number(!!motion);
  while(dock.children.length>count)(motion?.previousElementSibling??dock.lastElementChild).remove();
  while(dock.children.length<count){
    const canvas=document.createElement('canvas');
    canvas.className='observation-map';canvas.setAttribute('role','img');
    if(motion)dock.insertBefore(canvas,motion);
    else dock.append(canvas);
  }
  // Reveal the entire row before measuring. Keep the lens proportions even
  // when the remaining panes shrink to share the available width.
  if(compact){
    const p=snapshot.cameraBasis.projection,aspect=String(p.y/p.x);
    if(dock.style.getPropertyValue('--map-aspect')!==aspect)dock.style.setProperty('--map-aspect',aspect);
  }
  for(const [index,size] of sizes.entries()){
    const pane=dock.children[index],off=size==='off';
    if(pane.hidden!==off)pane.hidden=off;
    if(pane.dataset.size!==size)pane.dataset.size=size;
    if(off)continue;
    const label='Minimap '+(index+1);
    if(pane.getAttribute('aria-label')!==label)pane.setAttribute('aria-label',label);
    if(pane.style.opacity!==String(opacity))pane.style.opacity=String(opacity);
  }
  const rendered=new Map();
  let drawn=0,coverageSkipped=0;
  for(const [index,size] of sizes.entries()){
    if(size==='off')continue;
    const pane=dock.children[index],width=pane.clientWidth,height=pane.clientHeight;
    const key=width+'/'+height,source=rendered.get(key);
    if(source){
      ObservationMap.copyFrame(pane,source);
      if(pane.dataset.localGlass!==source.dataset.localGlass)pane.dataset.localGlass=source.dataset.localGlass;
    }else{
      const paint=ObservationMap.draw(pane,snapshot,{...options,compact,palette:arcadeColors,viewport:{width,height}});
      drawn+=paint?.drawn??0;
      coverageSkipped+=paint?.skippedFaces??0;
      if(!pane.hidden)rendered.set(key,pane);
    }
  }
  return {visionOpacity:options.normal,drawn,coverageSkipped};
}
function refreshMapPresentation(){
  lastPinSample=null;loadoutRepaint=true;
  if(!ObservationMap.panes.includes('first') || ObservationMap.mode!=='second')dockViews.clear();
  root.dataset.observationView=ObservationMap.mode;
  touchDeck?.refresh();
  paintedMap=null;
  turnRendering?.reset();
}
function enterMovementView(){
  if(game.getState().mode==='play' && !isHollowSoul() && extraViewVisible && ObservationMap.moved()){
    refreshMapPresentation();
  }
}
function cycleMapView(){
  if(ratLens)return openRatMapCommands();
  if(!extraViewVisible)return;
  ObservationMap.cycle();refreshMapPresentation();
  toast(({cinematic:'Cinematic',second:'Holographic second view',projection:'Shadow projection'})[ObservationMap.mode]);
}
function cycleMapVisibility(){
  if(!extraViewVisible)return;
  if(ObservationMap.mode==='cinematic')ObservationMap.select('second');
  ObservationMap.cycleVisibility();refreshMapPresentation();toast(ObservationMap.layer.label);
}
let displayFrame = null, lastPaint=-Infinity, paintedMap=null, lastDisplayTime=null;
let entryVisit=null;
let paintedPinRevision=-1,loadoutRepaint=false,lastWidgetImage='',widgetRevision=0;
// Held images include projected key faces. Combine both display inputs locally
// so a changed face refreshes the still without moving the camera or resetting a turn.
const turnDisplay=renderer && Object.create(renderer,{
  cameraInputRevision:{get:()=>(renderer.cameraInputRevision??0)+widgetRevision}
});
const turnRendering=renderer && createTurnRendering(turnDisplay,showTurnForecast);
root.dataset.graphicsEdition=graphicsEdition();
const campaignForecast={
  get playTurn(){return currentCabinetTurn();},
  finishPreparation:round=>cabinetClock.prepared(round),
  get predictionRevision(){return cabinetPredictionRevision();},
  turnPredictions:()=>cabinetTurnPredictions()
};
let mapRequested=false,dockCheckPending=true,paintedDockBounds,paintedDockRatio;
function dockBounds(){
  const dock=observationMap.parentElement;
  return [root.clientWidth,root.clientHeight,dock.clientWidth,dock.clientHeight,dock.offsetLeft,dock.offsetTop];
}

let suspendedDock;
function measuredDock(snapshot,dock){
  const frame=root.getBoundingClientRect(),strip=dock.getBoundingClientRect();
  const available=Math.floor(rearDeckHeight(snapshot,frame.width,frame.height));
  // The user's placed or resized panes keep their saved box. On a stock
  // dock, grow up from the safe-area inset to the actual vision edge.
  // Read the unexpanded height independently to avoid resize feedback.
  const custom=dock.hasAttribute('data-loadout-placed') || dock.hasAttribute('data-loadout-height');
  const inset=frame.bottom-strip.bottom;
  const minimum=custom?frame.bottom-strip.top:inset+frame.height*({small:.1,medium:.15,large:.2}[ObservationMap.size]??.1);
  const fits=available>=minimum;
  return {fits,band:fits && !custom?available+'px':''};
}
let settingsFrame=null;
const staticMenus=new Set(['','camera','graphics','settings','minimap','receipts','textme','housing','local-play','spatial-chat','online','world-session','world-host','link-plates']);
const courtyardInterval=courtyardCadence();
let commandsBlocked = false;
function syncDisplayLoadout(){
  dockCheckPending=true;
  const extra=commandBoard?.loadoutVisible?.('extraView')!==false;
  const status=commandBoard?.loadoutVisible?.('status')!==false;
  const mapChanged=extra!==extraViewVisible,statusChanged=status!==statusVisible;
  if(!mapChanged && !statusChanged)return;
  // A release or page close can synchronously refresh the shared keyboard.
  extraViewVisible=extra;statusVisible=status;
  if(mapChanged){
    preparePinMap=null;lastPinSample=null;paintedPinRevision=-1;loadoutRepaint=true;
    if(!extra){
      const dock=observationMap.parentElement;
      world.recorder?.phoneVisit?.dock?.hide();
      while(dock.children.length>1)dock.lastElementChild.remove();
      // A fresh pin selector starts numbering revisions from the beginning.
      ObservationMap.hide(observationMap,true);
      ObservationMap.clearBackdrop(canvas);
      root.dataset.viewLayout='cinematic';
      const ownsMapPage=id=>/^(?:(?:plate-)?minimap(?:-|$)|observation-map-size(?:-|$))/.test(id??'');
      if(shellActive()){
        releaseInputs();
        if(ownsMapPage(touchDeck?.pageId) || panel.open && ownsMapPage(currentDialog))closeDialog();
      }
    }
  }
  if(statusChanged && !status){
    clearTimeout(toastTimer);$('toast').classList.remove('visible');$('toast').textContent='';
    turnNotice.hidden=true;turnNotice.replaceChildren();turnPanelKey='';
  }
}
document.addEventListener('maxloadoutchange',syncDisplayLoadout);
syncDisplayLoadout();
root.dataset.observationView=ObservationMap.mode;
await game.prepareCourt();
// A playback asset failure must leave free traversal and the original save available.
if(world.jungle)void world.jungle.prepare().catch(()=>{});
game.start(startup);
if(!program && world.jungle){
  world.openJungleDevice(()=>window.localStorage,raceRecords);
  const keepRace=()=>world.jungle.persist();
  window.addEventListener('pagehide',keepRace);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)keepRace();});
}
if(!publicEntry && stageEntry && world.jungle?.active())game.setRatRaceActive(true);
if(stageEntry && preferences.device)game.selectDevice(preferences.device,false);
function savedLocalPlayer(){
  try{return JSON.parse(window.localStorage.getItem(localPlayerKey));}catch{return null;}
}
const entrancePosition=game.playerSavePositionKey();
let rememberLocalPlayer=false;
if(sandbox)demoSave.start(sandbox,priorPlayer=>{
  // The title and cabinet joins must leave a previously parked save intact.
  if(choosingEntry || game.ratLens || !shellActive() || !world.canCapture() || game.archiveDependency || world.recorder.frozen || isHollowSoul() || raceSpectator)return;
  if(world.jungle?.pendingResume || world.jungle?.blocked)return;
  if(!rememberLocalPlayer && priorPlayer===undefined){
    if(game.playerSavePositionKey()===entrancePosition)return;
    const prior=savedLocalPlayer()?.sharedPlate?.jungleSchedule?.ticket;
    if(prior && ['reserved','racing'].includes(prior.phase) && !world.jungle?.ticket)return;
  }
  rememberLocalPlayer=true;
  const snapshot=world.capture({portable:world.savedEnvironment,asText:true});
  if(snapshot){
    // Regaining the housing writer does not refresh this window's race.
    if(world.jungle && !world.jungle.canSavePlayer)return;
    const refresh=demoSave.retainPlayer(snapshot,priorPlayer);
    if(priorPlayer===undefined)world.jungle?.afterPlayerSave(refresh);
  }
},()=>savedSceneHolds.size===0,toast);
function frame(time) {
  displayFrame=null;
  if(savedSceneHolds.size || !shellActive() || document.hidden) return;
  entryVisit?.refresh();
  // The Void is a still surface of the same engine. The active gameplay
  // renderer and motion clock do no work until the player leaves it.
  if(!program && (root.dataset.voidPending==='true' || root.dataset.textMeActive==='true')){
    if(root.dataset.voidConsole!=='true'){
      releaseInputs();
      game.setPaused(true);
      turnRendering.reset();
      reviveOptics.hide();
      voidConsole.show();
    }
    if(world.live())world.tick(time);
    displayFrame=requestAnimationFrame(frame);
    return;
  }
  if(root.dataset.voidConsole==='true'){
    voidConsole.hide();
    paintedMap=null;
    lastDisplayTime=null;
    renderer.prelinkOpening?.();
    syncShell();
    return;
  }
  world.recorder?.phoneVisit?.sync();
  carFeed?.expireIfDue();
  advanceCabinetTurn(time);
  if(currentDialog==='comma' && panel.open){
    const watching=drivingSession.draw(time,renderer,canvas);
    root.classList.toggle('driving-trail-view',watching);
    if(watching){
      turnRendering.reset();
      if(!raceSpectator && !courtyardTour?.active && !game.ratLens)world.tick(time);
      reviveOptics.hide();paintedMap=null;settingsFrame=null;lastDisplayTime=null;
      displayFrame=requestAnimationFrame(frame);return;
    }
  }
  const blocked=controlsBlocked();
  if (blocked && !commandsBlocked) {
    // Opening a command page already released play. A new tap may be in progress.
    if (touchDeck?.blocking) clearMovementInputs();
    else releaseInputs();
  }
  commandsBlocked=blocked;
  pollPad(time);
  if(!blocked && (isMapWalk() || isOpeningWalk()) && time>=nextWalkStep) {
    const action=hollowMovement.find(direction=>heldSources.get(direction)?.size);
    if(action) {
      cabinetInput(action);
      nextWalkStep=time+(isOpeningWalk()?(hollowScene.getState().view?.mode==='riding'?250:50):65);
    }
  }
  if(!blocked && !panel.open && !game.ratLens && freeFlight()){
    const held=action=>Number(Boolean(heldSources.get(action)?.size));
    const right=held('right')-held('left') || flightStick.x;
    const forward=held('forward')-held('backward') || -flightStick.y;
    const up=held('jump')-held('dive');
    const seconds=Math.min(100,time-(lastDisplayTime??time))/1000;
    if(right || forward || up)renderer.fly(right,up,forward,seconds);
  }
  if(courtyardTour && !tourAvailable())closeDialog();
  if (!program && !raceSpectator && !courtyardTour?.active && !game.ratLens) world.tick(time);
  if (!program) gauge.syncScope();
  const engine=game.getState(),baseWorld=world.view(game.ratLens?.exterior(engine)??engine);
  if(game.driving.mounted || game.driving.camera)carVisit.sync(engine);
  const observed=game.driving.view(baseWorld);
  const outer=courtyardTour?.active && observed.mapId!==hubId?engine:observed;
  if(game.ratLens){
    if(!game.ratLens.mounted(outer) || !ratPracticeAvailable(outer)){
      ratLens.close();ratLens=null;releaseInputs();loadoutRepaint=true;
      dismissClosedRatPage?.();
      touchDeck?.refresh();previousHud='';syncShell();return;
    }else game.ratLens.refresh(time,commandsBlocked || panel.open || document.hidden);
  }else dismissClosedRatPage?.(); // Search or Remap can uncover the same visit later.
  if(spiralPortals.active && (outer.mapId!==hubId || outer.mode!=='play' || !localCourtyard(outer,world.status())))spiralPortals.cancel();
  if(transfer){
    if(!outer.map.cabinetExhibit){transfer.still?.remove();transfer=null;chamberActions.hidden=true;}
    else {
      if(transfer.ready?.scene?.shared){
        const active=transfer.ready.scene.advance(time);
        if(active.ended){
          const reason=active.status;
          finishCabinetTransfer(false);toast(reason);displayFrame=requestAnimationFrame(frame);return;
        }
      }
      chamberActions.hidden=panel.open || commandsBlocked;
      if(transfer.still){
        const a=outer.actor,b=transfer.origin,angles=renderer.viewAngles();
        if(Math.hypot(a.x-b.x,a.y-b.y,(a.z??0)-(b.z??0))>.125 || angles.some((v,i)=>v!==transfer.angles[i])){
          transfer.still.remove();transfer.still=null;
        }
      }
      const gate=exhibitGate(outer.map,outer.actor);
      if(gate==='return' || (gate==='enter' && transfer.ready)){
        finishCabinetTransfer(gate==='enter');displayFrame=requestAnimationFrame(frame);return;
      }
    }
  }
  const local=outer;
  const hollow = hollowScene.getState();
  const interior=hollow.plate && hollow.mode==='rooms' ? {...hollow.plate,
    peers:hollowExplorationPeers(hollow.view,sandbox?.visiblePopulation.hollowVisits()??[])} : hollow.plate;
  const display=program && monitorState && time-receivedAt<2200?monitorState:interior??courtyardTour?.view(local)??local;
  const state=display.map.engineTutorial && !program ? {...display,tutorialFrame:tutorialView(display)} : display;
  if(!display.map.engineTutorial)lastLessonRoom=null;
  const worldView=!program && !hollow.visible && local.mode==='play';
  const mapAvailable=!game.ratLens && worldView;
  const openingCamera=false;
  const scoped=Boolean(mapAvailable && reviveOptics.enabled);
  renderer.setCinematic(!scoped && (state.actor.eyeManeuver || openingCamera),openingCamera);
  const displayGap=lastDisplayTime===null?undefined:time-lastDisplayTime;
  lastDisplayTime=time;
  const obscured=panel.open || commandsBlocked;
  const regularCourt=!program && state.mapId===hubId && state.mode==='play';
  const liveFeed=regularCourt && screenFeeds.hasSources();
  const sceneInterval=state.mode==='play'?courtyardInterval(time,state,renderer.viewAngles(),[canvas.clientWidth,canvas.clientHeight,
    devicePixelRatio,ObservationMap.mode,ObservationMap.visibility,scoped,reviveOptics.power,reviveOptics.focus,
    reducedMotion.matches,obscured,liveFeed,game.driving.revision]):0;
  // Keep the opening camera live behind the transparent keyboard.
  const interval=courtyardTour?.active?32:
    program || liveFeed || openingCamera && !panel.open && !lessonOpen && !newsroom.expanded?0:
    obscured?100:regularCourt?sceneInterval:0;
  // Keep the displayed courtyard behind a static menu. A software GPU can
  // otherwise spend every available frame repainting it while a player types.
  // Camera changes preview immediately; live sources and program views run on.
  const staticMenu=regularCourt && obscured && !liveFeed && staticMenus.has(currentDialog);
  let paint=state.map!==paintedMap || time-lastPaint>=interval;
  if(staticMenu){
    const field=renderer.fields.inspect();
    const optics=[canvas.clientWidth,canvas.clientHeight,devicePixelRatio,...renderer.viewAngles(),
      field.centerDistance,field.middleDistance,renderer.fields.farResolution(),worldRasterMode(),centerRasterMode(),outlineMode(),cabinetDetail()];
    paint=state.map!==paintedMap || !settingsFrame || optics.some((v,i)=>v!==settingsFrame[i]);
    settingsFrame=optics;
  }else if(settingsFrame){settingsFrame=null;paint=true;}
  // A map or equipment change can select a different saved dock. Apply it
  // before measuring the panes and capturing the image for a held turn.
  if(!hollow.visible)updateHud(local);
  // A cinematic uses the vision layer's exact lens for the gaps. The
  // The movable dock and its saved pins belong to ordinary play.
  // The transparent keyboard owns input. Only a separate screen or lesson hides the director layer.
  const film=!program && !hollow.visible && !panel.open && !lessonOpen && !scoped && !newsroom.expanded &&
    (mapAvailable && extraViewVisible && ObservationMap.mode!=='cinematic' &&
      (ObservationMap.mode!=='second' || ObservationMap.size!=='off') && ObservationMap.layer.normal && ObservationMap.layer.hologram>0) &&
    renderer.viewState().view==='director';
  if(root.dataset.cinematicProjection!==String(film)){
    root.dataset.cinematicProjection=String(film);
    lastPinSample=null;loadoutRepaint=true;
  }
  const activeMode=film?'projection':scoped?'second':ObservationMap.mode;
  // Only the active cabinet player owns the Rat Race pane. Selector glass,
  // inspection, comparison, program and exterior views keep their own layout.
  const ratDock=worldView && game.ratLens?.active && ratDevice(game.ratLens.id) && activeMode==='second' &&
    ObservationMap.size!=='off' &&
    !pendingFrameComparison && !newsroom.expanded && !raceSpectator && !courtyardTour?.active;
  const viewMode=film || extraViewVisible && (mapAvailable || ratDock) && !obscured?activeMode:'cinematic';
  const {normal,hologram}=scoped?ObservationMap.layers[0]:ObservationMap.layer;
  const dockOff=mapAvailable && !obscured && activeMode==='second' &&
    (!extraViewVisible || ObservationMap.size==='off' || !hologram);
  if(root.dataset.dockOff!==String(dockOff)){
    root.dataset.dockOff=String(dockOff);loadoutRepaint=true;
  }
  const showMap=!dockOff && viewMode!=='cinematic' && hologram>0;
  // A dimmed or hidden forward layer cannot promote a dock into a projection.
  const layout=showMap?viewMode:'cinematic';
  // Share only the lower display. Never select or resize a saved map, or
  // put the comparison in a projection, menu, programme or remote feed.
  const phoneScreen=world.recorder?.phoneVisit;
  if(phoneScreen?.dock){
    const visible=regularCourt && mapAvailable && worldView && !program && !scoped && !obscured &&
      !lessonOpen && !newsroom.expanded && !pendingFrameComparison && !courtyardTour?.active &&
      extraViewVisible && !dockOff && layout!=='projection' && !commandBoard?.editing;
    phoneScreen.dock.draw(visible?phoneScreen.phone:null,time,reducedMotion.matches);
  }
  // Keep the pin strip and actor vision independent. World only, regular
  // only, hologram only, scope and disabled docks retain the chosen layer.
  const forwardLayer=normal>0 && !scoped && !lessonOpen && !newsroom.expanded;
  // Keep the upper fill through first movement until an explicit view selection.
  const defaultFill=ObservationMap.viewChosen===false && activeMode==='cinematic' &&
    worldView && forwardLayer && extraViewVisible && !obscured && hologram>0 &&
    ObservationMap.size!=='off' && !pendingFrameComparison && !raceSpectator && !courtyardTour?.active && !transfer;
  // Rat Race supplies its forward fragments through the avatar pass.
  const behindDock=(layout==='second' && forwardLayer && !ratDock) || (defaultFill && mapAvailable);
  if(root.dataset.viewLayout!==layout){
    // Preserve the full title viewport for the first ordinary follow sample.
    // Both renderers read the scene aspect before drawMap measures the rear deck.
    // A saved box or an already measured dock keeps the existing sizing path.
    if(layout==='second' && root.dataset.dockInside===undefined && regularCourt &&
        !scoped && normal>0 && !state.actor.lookPitch && !state.actor.lookRoll){
      const {view,zoom,sightline,cameraHeight}=renderer.viewState(),dock=observationMap.parentElement;
      if(view==='follow' && zoom===1 && sightline==='elevated' && cameraHeight===0 &&
          !dock.hasAttribute('data-loadout-placed') && !dock.hasAttribute('data-loadout-height')){
        root.dataset.dockInside='true';
      }
    }
    root.dataset.viewLayout=layout;loadoutRepaint=true;
  }
  if(layout==='second' && root.dataset.mapSize!==ObservationMap.size){
    root.dataset.mapSize=ObservationMap.size;
    loadoutRepaint=true;
  }
  // A fixed-height dock can change pane widths when the display or size
  // setting changes. A held turn may have no later paint to correct it.
  const dockChanged=showMap && (loadoutRepaint || paintedDockRatio!==devicePixelRatio ||
    dockCheckPending && dockBounds().some((value,i)=>value!==paintedDockBounds?.[i]));
  if(!behindDock)ObservationMap.clearBackdrop(canvas);
  dockCheckPending=false;
  if(dockChanged){lastPinSample=null;loadoutRepaint=true;}
  // A hologram-only strip temporarily displaces a fitted dock. Check the
  // current box against the last compact lens before restoring the scene.
  if(layout==='second' && !normal && root.dataset.dockInside==='true'){
    suspendedDock={};
    root.dataset.dockInside='false';
  }else if(layout==='second' && normal && suspendedDock){
    if(suspendedDock.cameraBasis && measuredDock(suspendedDock,observationMap.parentElement).fits)root.dataset.dockInside='true';
    suspendedDock=null;
  }
  const showForwardVision=()=>!showMap || normal>0;
  let mapWork=null;
  function drawMap(inWorld=false,source=state){
    const started=performance.now(),compact=layout==='second';
    const snapshot=renderer.fields.mapFrame();
    if(!snapshot?.primary || !snapshot.cameraBasis){
      lastPinSample=null;
      ObservationMap.clearBackdrop(canvas);
      ObservationMap.hide(observationMap);
      return {visionOpacity:normal};
    }
    if(inWorld){
      ObservationMap.clearBackdrop(canvas);
      if(film){
        ObservationMap.hide(observationMap);
        return {visionOpacity:normal};
      }
    }else if(film || behindDock){
      let candidates=0;
      const projection=ObservationMap.blindSpots(state.map,(bounds,filter)=>{
        const solids=renderer.fields.mapSolids(local.selectedDeviceId,bounds,filter);
        candidates=solids.length;
        return solids;
      },time,{normal});
      if(behindDock){
        const surface=root.querySelector('.plate-world-fallback:not([hidden])')??canvas;
        ObservationMap.drawBackdrop(canvas,surface,snapshot,projection,hologram,arcadeColors);
        if(!showMap)return {visionOpacity:normal};
      }else{
        const result=paintObservationPanes(snapshot,projection,false,hologram);
        mapWork={candidates,drawn:result.drawn,coverageSkipped:result.coverageSkipped,
          cpuMs:performance.now()-started,reused:!candidates && !result.drawn};
        return result;
      }
    }
    const projection=viewMode==='projection',actorColor=source.actor.color;
    const plainTint=Number.isInteger(actorColor) && !source.castMember;
    const angle=compact?minimapPins.angle(source.mapId):0;
    const basis=ObservationMap.cameraFor(snapshot,projection,angle);
    const paneSizes=compact?(ObservationMap.paneSizes??ObservationMap.panes.map(()=>ObservationMap.size)):null;
    if(compact){
      const version=minimapPins.revision,dock=observationMap.parentElement;
      if(dock.getBoundingClientRect){
        if(!normal && suspendedDock){
          suspendedDock.cameraBasis=snapshot.cameraBasis;
          suspendedDock.rearDeck=snapshot.rearDeck?.map(({x,y,z})=>({x,y,z}));
        }
        const {fits,band}=normal>0?measuredDock(snapshot,dock):{fits:false,band:''};
        if(root.dataset.dockInside!==String(fits))root.dataset.dockInside=String(fits);
        if(root.style.getPropertyValue('--rear-band')!==band)root.style.setProperty('--rear-band',band);
      }
      // Keep the existing survey cadence for a still camera. Reproject turns,
      // zoom and player motion immediately, including the close third-person eye.
      const {eye,right,up,forward,projection:p}=basis,a=snapshot.primary;
      const pose=[source.map,source.mapId,source.map.space?.terrainRevision,source.selectedDeviceId,version,angle,
        actorColor,plainTint,dock.clientWidth,dock.clientHeight,hologram,...paneSizes,
        eye.x,eye.y,eye.z,right.x,right.y,right.z,up.x,up.y,up.z,forward.x,forward.y,forward.z,
        p.x,p.y,p.offsetX,p.offsetY,a.x,a.y,a.z,a.yaw,a.pitch,a.roll];
      const last=lastPinSample;
      if(last && time>=last.time && time-last.time<100 && pose.length===last.pose.length &&
          pose.every((v,i)=>v===last.pose[i]) && paneSizes.every((size,i)=>size==='off' || dock.children[i]?.hidden===false)){
        mapWork={candidates:0,prepared:0,selected:0,drawn:0,cpuMs:performance.now()-started,reused:true};
        return {visionOpacity:normal};
      }
      lastPinSample={time,pose};
    }else lastPinSample=null;
    preparePinMap??=createPinMapFrame(globalThis.THREE);
    const selection=preparePinMap(source.map,snapshot.primary,minimapPins.forMap(source.mapId),
      (bounds,metrics)=>renderer.fields.mapSolids(source.selectedDeviceId,bounds,undefined,metrics),{basis,compact,actorColor});
    const result=paintObservationPanes(snapshot,{
      selection,angle,projection,actorColor,plainTint,paneSizes,normal,time},compact,hologram);
    mapWork={boundsTested:selection.boundsTested,admitted:selection.admitted,candidates:selection.candidates,prepared:selection.prepared,selected:selection.selected,
      drawn:result.drawn,coverageSkipped:result.coverageSkipped,cpuMs:performance.now()-started};
    return result;
  }
  if(showMap!==mapRequested)paint=true;
  mapRequested=showMap;
  if(!showMap){
    ObservationMap.hide(observationMap);
    lastPinSample=null;
  }
  // The text table polls the same running simulation. Its opaque surface only
  // needs the scene primed when changing maps. Keep published program feeds live.
  if(textViewActive() && !liveFeed)paint=state.map!==paintedMap;
  let hold=false;
  if(pendingFrameComparison&&!pendingFrameComparison.current())pendingFrameComparison=false;
  const campaign=hollow.visible && isNativeCampaign(hollow.mode,hollow.view) && hollow.plate;
  const renderTurns=!game.ratLens && !program && !raceSpectator && (!hollow.visible || campaign) && !courtyardTour?.active &&
      !obscured && !transfer && state.mode==='play' && !textViewActive() && !pendingFrameComparison;
  const widgetImage=touchDeck?.widgetImage||'';
  if(widgetImage!==lastWidgetImage){
    lastWidgetImage=widgetImage;
    if(renderTurns && hasAvatarHudProjection(root)){
      widgetRevision++;
      loadoutRepaint=true;
    }
  }
  if(renderTurns){
    const plan=turnRendering.prepare(state,time,campaign?campaignForecast:game);
    hold=plan.hold;
    paint=hold?plan.paint:paint || plan.paint;
  }else{
    paint ||= turnRendering.holding;
    turnRendering.reset();
  }
  if(loadoutRepaint || game.ratLens && !obscured || showMap && paintedPinRevision!==minimapPins.revision)paint=true;
  if(paint || pendingFrameComparison){
    if(newsroom.expanded && !atNewsroomTable(state))closeDialog();
    const forecast=program?null:newsroom.view(state,time);
    const cameraState=newsroom.expanded?newsroomInspection(state,canvas.clientWidth,canvas.clientHeight):
      pendingFrameComparison && game.ratLens?state:game.ratLens?.display(state)??laVisit?.display(state,laMap?.recorded)??state;
    // The lower pane reads the same live map and avatar as the main lens.
    const mapDraw=ratDock?inWorld=>drawMap(inWorld,cameraState):drawMap;
    const ratInk=cameraState.ratLens?.layer==='avatar' && worldView && forwardLayer && !obscured &&
      extraViewVisible && ObservationMap.size!=='off' &&
      (activeMode==='second' || (defaultFill && game.ratLens?.active && ratDevice(game.ratLens.id)));
    const compare=pendingFrameComparison;
    pendingFrameComparison=false;
    const paintStart=performance.now();
    // Local displays never enter the world roster or the comparison sources.
    const localExtras=!cameraState.ratLens && !compare && !program && !newsroom.expanded;
    const ghost=localExtras && traversalScene.sample(state);
    const rehearsal=localExtras && !scoped && !savedSceneHolds.size && world.rehearsals?.sample(state,localReplayState);
    const extra=ghost || rehearsal ? [...(state.peers??[])] : undefined;
    if(ghost)extra.push(ghost);
    if(rehearsal)extra.push(rehearsal);
    const ratFeed=cameraState.ratLens?.feed,ratId=cameraState.ratLens?.device;
    const drawOptions={observeCabinet:screenFeeds.observe,
        screenFeed:ratFeed?id=>id===ratId?ratFeed:screenFeeds.drawable(id):screenFeeds.drawable,
        screenFeedRevision:ratFeed?id=>id===ratId?'rat-'+ratFeed.frame:screenFeeds.revision(id):screenFeeds.revision,
        peers:extra,
        avatarHud:!program && !panel.open && !commandBoard?.editing && !scoped && !textViewActive() && !compare,
        newsroom:forecast,newsroomExpanded:newsroom.expanded,newsroomSelected:newsroom.selected,
        newsroomPoint:newsroom.point,newsroomScale:cameraState.newsroomScale,
        reducedMotion:reducedMotion.matches,program,displayGap:interval?displayGap:undefined,cabinetStills:transfer?.stills,
        demoMenu:(currentDialog==='world' && panel.open) || touchDeck?.pageId==='plate-world',
        openingCamera,scoped,wakeMap:loadoutRepaint || showMap && paintedPinRevision!==minimapPins.revision,
        blindOpacity:!compare && (film || behindDock || ratInk)?hologram:0,
        drawBackdrop:!showMap && behindDock?drawMap:null,
        drawMap:showMap?mapDraw:null,projection:behindDock || showMap && viewMode==='projection'};
    if(compare)drawFrameComparison(compare,cameraState,drawOptions);
    else renderer.draw(program||newsroom.expanded?cameraState:withArrivalBank(cameraState),drawOptions);
    if(renderTurns){
      const paintCost=performance.now()-paintStart;
      const clock=campaign?cabinetClock:game;
      if(!hold)clock.notePaint(time,paintCost,displayGap,playBudget().rendering,
        courtyardInterval.changed && !local.terrainLoading && !local.courseLoading,state.mapId??state.map.id);
      turnRendering.painted(state.map,hold,clock.preparationPending);
    }
    reviveOptics.draw(state,renderer,time,mapAvailable && !obscured && showForwardVision(),{
      scopePeers:world.scopePeers,
      screenFeed:screenFeeds.drawable,screenFeedRevision:screenFeeds.revision,cabinetStills:transfer?.stills,
      reducedMotion:reducedMotion.matches});
    renderTutorialCaptions(tutorialRoomAt(state.map,state.actor),renderer.projectSpeech);
    const showSpiral=mapAvailable && state.mapId===hubId && !panel.open && !world.live() && (!state.ratRaceActive || state.raceExteriorVisible!==false);
    renderSpiralMarker(showSpiral && spiralPortals.active,showSpiral && spiralPortals.nearbyPoint,renderer.projectSpeech);
    globalThis.maxDesktopBenchmarkFrame?.({time,cost:performance.now()-paintStart,mode:state.mode,mapId:state.mapId,mapWork:showMap?mapWork:null,
      x:state.actor.x,y:state.actor.y,z:state.actor.z,activity:state.openingActivity,adapter:renderer.graphicsDevice?.()??'Canvas 2D',actorLight:renderer.actorLighting?.(),draw:renderer.drawSubmissions?.()});
    loadoutRepaint=false;
    if(showMap)paintedPinRevision=minimapPins.revision;
    // An auto-sized dock has its final dimensions only once the row is visible.
    if(dockChanged){paintedDockBounds=dockBounds();paintedDockRatio=devicePixelRatio;}
    paintedMap=state.map;lastPaint=time;
  }
  if(currentDialog==='graphics'){
    const raster=$('graphics-raster-size'),surface=renderer.frameSource?.()??canvas;
    const counts=renderer.drawSubmissions?.();
    const size='Scene buffer '+surface.width+' × '+surface.height+' px'+(counts?
      ' · Last 3D paint used '+counts.total+' WebGL draws ('+counts.world+' view, '+counts.eye+' eye depth, '+counts.panorama+' panorama), '+
      counts.triangles+' triangles, '+counts.lines+' lines, '+counts.points+' points':'')+' · '+effectiveRenderingLabel(renderer);
    if(raster && raster.textContent!==size){
      raster.textContent=size;
      if(commandBoard && touchDeck.pageId==='plate-graphics')showDialogKeys('graphics','Graphics');
    }
  }
  if(game.driving.pose || laVisit)updateDrivingControls();
  if(hollow.visible){
    drawTurnControls(currentCabinetTurn(),hollow.plate??local);
    const label=(hollow.view?.roomLabel || 'Hollow Soul')+', MAX Engine';
    if (canvas.getAttribute('aria-label')!==label) canvas.setAttribute('aria-label',label);
  }
  const showWorldLabels=mapAvailable && showForwardVision() && !panel.open && !commandsBlocked;
  const showPortals=!game.ratLens && local.mapId===hubId && !world.waitRooms.state().currentRoom && !program && !isHollowSoul() && !raceSpectator;
  localPortalWalk(showPortals && !world.recorder.privateFlight && !game.driving.mounted && !world.live() && localCourtyard(local,world.status()) && local.mode==='play'?local:null);
  renderPortalNetwork(world.live()?(world.portalState?.gates??[]):ARCHITECT_GATES,renderer.projectSpeech,showPortals&&showWorldLabels&&(!local.ratRaceActive || local.raceExteriorVisible!==false));
  const {outer:outerMetres,observer}=renderer.fields.displayState();
  renderSpeech(world,renderer.projectSpeech,local.actor,outerMetres,showWorldLabels);
  nearbyRoom=renderWaitRooms(world,renderer.projectSpeech,local.actor,outerMetres,showWorldLabels,time);
  if (!program && !world.recorder.privateFlight && broadcast?.frameDue(time)) {
    // A local car or seated viewpoint never enters the shared program feed.
    const source=state.drivingBodies?baseWorld:courtyardTour?.active?local:state,scope=game.ratLens || courtyardTour?.active?null:observer;
    broadcast.send({...source, observationAvatar:scope && {...scope,mapId:source.mapId}});
  }
  displayFrame=requestAnimationFrame(frame);
}
function syncShell() {
  renderer?.clearAvatarHud?.();
  if (!shellActive() && lessonOpen)EngineLessonPanel.close();
  if (!shellActive() && isHollowSoul()) hollowScene.close();
  const active=shellActive() && !document.hidden;
  // The title and name field own input while the existing World advances.
  // Keep pause, tab visibility, playback and occupied cabinets authoritative.
  const atTitle=choosingEntry && !document.hidden && !document.body.classList.contains('paused');
  const cabinetPaused=game.ratLens && (!game.ratLens.drivesMain || panel.open || controlsBlocked());
  game.setPaused(!(active || atTitle) || (active && (root?.dataset?.voidPending==='true' || root?.dataset?.textMeActive==='true')) || !!cabinetPaused || savedSceneHolds.size>0 || (isHollowSoul() && !isMapWalk()) || !!raceSpectator || !!cardTable || !!courtyardTour?.active);
  world.recorder?.phoneVisit?.sync();
  if(!active) {
    if(root?.dataset?.voidConsole==='true')voidConsole.hide();
    turnRendering?.reset();
    reviveOptics?.hide();
    if(displayFrame!==null) cancelAnimationFrame(displayFrame);
    displayFrame=null;
    releaseInputs();lastPad={};
    if(featureKeyboard.active && shellActive()){
      touchDeck.releaseInputs();
      return;
    }
    if(currentDialog==='comma' && shellActive())drivingSession?.suspend();
    else if(courtyardTour || (integrated && (!raceSpectator || !shellActive()))) closeDialog();
    touchDeck?.suspend();
    return;
  }
  touchDeck?.refresh();
  if(savedSceneHolds.size){
    if(displayFrame!==null)cancelAnimationFrame(displayFrame);
    displayFrame=null;
    lastDisplayTime=null;
    return;
  }
  if(renderer && displayFrame===null) displayFrame=requestAnimationFrame(frame);
}
function openEntry() {
  if (program) return;
  const url=new URL(location.href), entry=url.searchParams;
  if(entry.get('open')==='car' && !entry.has('store'))return openCarMode();
  if(entry.has('store') && commandBoard){
    openCarStoreCommands(startFeature('Car Store'),entry.get('store'));
  }else if(entry.get('open')==='runner-profile'){
    if(url.hash.length>1)openDialog('runner-board','Signed runner profile',sharedRunnerPanel(url.hash.slice(1)));
    else openRunnerBoard();
  }else if(entry.get('open')==='zero-bonus'){
    entry.delete('open');
    history.replaceState(history.state,'',url);
    takeControl();openBonus();
  } else if(isCommaLocalOrigin(location) && !entry.has('open') && !entry.has('play') && !entry.has('preview')){
    takeControl();
  } else if(entry.get('open')==='comma'){
    openDrivingTrails();
  } else if (entry.get('open')==='game-museum') {
    entry.delete('open');
    history.replaceState(history.state,'',url);
    takeControl();
    openMuseum();
  } else if (entry.get('open')==='hollow-soul') {
    entry.delete('open');
    history.replaceState(history.state,'',url);
    takeControl();
    game.selectDevice('hollow-soul');
  } else if (entry.get('preview')==='local') {
    world.go(WORLD_PLACES.find(place=>place.id==='spiral'));
  } else if (entry.get('play')==='online') {
    const form=openOnline();
    const hash=new URLSearchParams(url.hash.slice(1)), name=hash.get('name');
    if (form && name && !hash.has('world-host')) {
      hash.delete('name');url.hash=hash.toString();history.replaceState(history.state,'',url);
      form.elements.namedItem('name').value=name;form.requestSubmit();
    }
  }
}
if(!program){
  const config={enabled:game.driving.enabled,details:game.driving.details};
  carFeed=watchLiveCar(window,config);
  shortcut=carShortcut(window,carFeed);
  shortcut.mounted(viewCar,()=>shellActive() && !panel.open && !touchDeck?.blocking && !laVisit &&
    !game.driving.camera && game.driving.enabled && game.mapId===hubId && !game.getState().map.waitRoom &&
    !isHollowSoul());
  document.addEventListener('max-car-state',applyCarReading);
  window.addEventListener('max-android-ready',updateDrivingControls);
  document.addEventListener('shellstatechange',updateDrivingControls);
  document.addEventListener('max-view-car',()=>{choosingEntry=false;delete root.dataset.voidPending;viewCar();});
  if(commandBoard)discoverPairedCar(window,connect=>{
    pairedCar=connect;
    if(!connect){requestedCar=false;carFeed.disconnected();}
    updateDrivingControls();
  });
  attachCommaInput(window,config);
  // The title may already have received a verified reply before this listener.
  if(carFeed.canView)applyCarReading();
  else updateDrivingControls();
}
if(stageEntry){
  delete root.directWorld;
  delete root.dataset.initialCar;
  updateDrivingControls();
}
document.addEventListener('max-plate-entry',openEntry);
document.addEventListener('max-text-world',()=>{if(!program){choosingEntry=false;delete root.dataset.voidPending;openTextWorld();}});
document.addEventListener('max-plate-clutch',event=>{
  if(!program && shellActive() && !isHollowSoul())game.setClutchForced(event.detail?.forced);
});
window.addEventListener('hashchange',()=>{
  if(!program && shellActive() && invitedWorldHost()){openOnline(textViewActive());}
});
if (!integrated && !program) openEntry();
// Back to immersion can also hide a live race or an edit. Only a closed
// picker or a clean return with the original local body is a safe exit.
function canRefreshGame(){
  if(!root.hidden||entryVisit||panel.open||commandBoard?.editing||lessonOpen||savedSceneHolds.size||
    ratLens||transfer||raceSpectator||courtyardTour?.active||cardTable||laVisit||laRequest||
    world.live()||world.jungle?.reservedOrRacing||world.jungle?.pendingResume||
    world.jungle?.blocked||world.savedEnvironment||world.recorder.frozen||world.recorder.running||
    world.recorder.privateFlight||demoSave?.conflict||game.archiveDependency)return false;
  if(!world.canCapture()||!['local','idle'].includes(world.status().mode))return false;
  if(choosingEntry)return !world.playerName;
  const state=game.getState();
  return !rememberLocalPlayer&&game.playerSavePositionKey()===entrancePosition&&
    state.mapId===hubId&&!state.map.worldActivity&&!state.arcadeRide&&!state.map.waitRoom&&
    !state.courseLoading&&!state.terrainLoading;
}
if(publicEntry)root.canRefreshGame=canRefreshGame;
document.addEventListener('shellstatechange',syncShell);
document.addEventListener('visibilitychange',syncShell);
syncShell();
window.addEventListener('pagehide', event => {
  world?.strawmanRoom.leave();
  if(cardTable || courtyardTour)closeDialog();
  if (isHollowSoul()) hollowScene.close();
  if (event.persisted) return;
  editorBuilds.cancel();
  ratLens?.close();ratLens=null;
  screenFeeds.clear(); broadcast?.close(); game.destroy(); dockViews.clear();reviveOptics?.destroy();renderer?.destroy();
});
