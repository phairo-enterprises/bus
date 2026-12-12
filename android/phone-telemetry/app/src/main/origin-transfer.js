(() => {
  'use strict';
  // Data-only compatibility for the old WebView profile. Run under verified
  // origins in empty, network-disabled views before opening the hosted game.
  const choices = {
    'backup-strats.arcade-look':'tesseract red orange yellow green cyan blue purple vanilla',
    'max.plate.follow-sightline':'elevated level shoulder',
    'max.plate.level-follow':'true false',
    'max.plate.near-endpoint':'head barrel',
    'max.minimap-display-size':'off small medium large',
    'max.world.bounce-lighting.v1':'auto off demo',
    'max.world.cabinet-detail.v1':'auto low high',
    'max.world.graphics-edition.v1':'4.0 5.0',
    'max.world.gpu-preference.v1':'default low-power high-performance',
    'max.world.center-resolution.v1':'blob coarser coarse standard low high native',
    'max.world.viewport-resolution.v1':'low standard high display native'
  };
  const structured = new Set([
    'max.command-board.v1','max.touch-controls.v2','max.plate-movement-controls.v1',
    'backup-strats.cave-bumper.v1','backup-strats.desktop-bumper.v1',
    'max.plate.camera-height.v1','max.plate.camera.v1','max.plate.minimaps.v1',
    'max.world.object-lod-metres.v1','max.world.field-radii.v1',
    'max.world.rendering.v2','max.world.play-budget.v1',
    'max.hollow-soul.design-exploration.v1','max.hollow-soul.map-walk.v1',
    'max.sandbox.housing.v1','max.sandbox.mobile-plates.v1','max.tectonic-workshop.v1',
    'max.sandbox.v1.clock','max.sandbox.v1.economy','max.sandbox.v1.residentMarket',
    'max.local-demo.attract.v1','max.local-demo.card-courtyard-tour.v1',
    'max-level-madness.plate.v1','wf-local-save-v1','max.local-demo.player-scene.v1'
  ]);
  const numeric = new Set([
    'max.plate.marble-slot.v1','max.world.bounce-palette.v1','max.world.far-snapshot-pixels.v1',
    'max.world.middle-distance-metres.v1','max.sandbox.v1.seed','max.sandbox.v1.clock',
    'max.sandbox.v1.residentPaceSince','max.sandbox.v1.flightPaceSince'
  ]);
  const plateFields = new Set(['device','file','files','unlocked','monkeyBall','records','driving',
    'hideWorldPointer','cameraSmoothing','mouseTurn']);
  const sensitive = /(?:^proto$|^constructor$|^prototype$|secret|password|credential|private|token|auth(?!ored)|cookie|bearer|identity|account|admission|signature|keypair|accesskey|apikey|^key$|keystore|wallet|email|phone|address|latitude|longitude|gps|locationhistory|atlas|recording|evidence|transcript|attachment|upload|subscription|guestname|runnername|sharedhost|websocket|endpointurl|^url$)/i;
  function safe(value) {
    if (typeof value === 'string') return !/(?:-----BEGIN |^(?:https?|wss?|content|file|data|blob):|^Bearer |^eyJ[\w-]+\.)/i.test(value);
    if (!value || typeof value !== 'object') return true;
    return Object.keys(value).every(k => !sensitive.test(k.replace(/[-_ ]/g,'')) && safe(value[k]));
  }
  function keyboard(data) {
    // Only documented commands and assignable slots qualify. The command
    // selector can also contain private game IDs, never eligible for import.
    const pages = {
      'page.copy-evidence':['choose-game'],
      'page.copy-evidence-game':['capture','import','retry-entry','reopen','export','remove'],
      'page.copy-evidence-error':['retry'],
      'page.android-recorder':['start','stop','options','corrections','atlas','export','data','parked'],
      'page.android-options':['gps','wifi'],
      'page.android-corrections':['heading','position','patrol','copy'],
      'page.android-attach':['cancel','attach'],
      'page.android-data':['remove'],
      'page.android-erase':['cancel','erase'],
      'page.android-export':[],
      'page.android-atlas':['view-0','view-1','panel','suggest','surface','maps'],
      'page.android-atlas-replace':['keep','replace'],
      'page.android-atlas-maps':['previous','next'],
      'page.feature-shared-host':['server','database','local','save']
    };
    for (const index of [0,1]) {
      pages['page.android-atlas-view-'+index] = ['pick','photo','video','camera','undo'];
      pages['page.android-atlas-camera-'+index] = ['frame','east','north','radius','bearing','height','fov','review'];
    }
    function slot(code) {
      return typeof code === 'string' &&
        /^(?:Key[A-Z]|Digit[0-9]|F(?:1|[5-9]|1[0-2])|Backquote|Minus|Equal|Backspace|Insert|Home|PageUp|BracketLeft|BracketRight|Backslash|Delete|End|PageDown|CapsLock|Semicolon|Quote|Enter|ShiftLeft|ShiftRight|Comma|Period|Slash|Space|Arrow(?:Up|Right|Down|Left))$/.test(code);
    }
    function binding(map) {
      if (slot(map?.['app.copy-evidence'])) delete map['app.copy-evidence'];
    }
    function fixed(scope) { return Object.prototype.hasOwnProperty.call(pages,scope); }
    function page(scope,map) {
      return map && typeof map === 'object' &&
        !Array.isArray(map) && Object.keys(map).every(key => pages[scope].includes(key) && slot(map[key]));
    }
    for (const [scope,map] of Object.entries(data.layouts || {})) {
      if (!fixed(scope)) { binding(map); continue; }
      if (!page(scope,map)) return false;
      delete data.layouts[scope];
    }
    for (const [scope,book] of Object.entries(data.keyPages || {})) {
      if (!fixed(scope)) {
        if (Array.isArray(book?.copies)) for (const copy of book.copies) binding(copy?.bindings);
        continue;
      }
      if (Array.isArray(book?.copies) &&
          Object.keys(book).every(k => ['active','copies'].includes(k)) &&
          (book.active === undefined || Number.isSafeInteger(book.active) && book.active >= 0 && book.active <= book.copies.length) &&
          book.copies.every(copy => copy && Object.keys(copy).every(k => ['name','bindings'].includes(k)) &&
            typeof copy.name === 'string' && safe(copy.name) && page(scope,copy.bindings))) {
        delete data.keyPages[scope];
      } else return false;
    }
    // Only physical key geometry at the real HUD layout path. Coordinates
    // can legitimately lie outside the screen.
    const profile = /^(?:entrance|hollow|loaded|retry|revive|(?:arcade|flight|course(?:-side)?(?:-spicy)?(?:-(?:armed|multimode))?)\.(?:cinematic|second|projection))$/;
    for (const orientation of ['portrait','landscape']) {
      for (const [name,controls] of Object.entries(data.hud?.[orientation] || {})) {
        const box = controls?.['app.copy-evidence'];
        if (!profile.test(name) || !box || typeof box !== 'object' || Array.isArray(box)) continue;
        if (Object.keys(box).every(k => ['x','y','dx','dy','w','h'].includes(k) ? Number.isFinite(box[k]) :
          ['visible','removed'].includes(k) && typeof box[k] === 'boolean')) delete controls['app.copy-evidence'];
      }
    }
    return true;
  }
  function movement(record,tick) {
    if (record?.format !== 'wf-courtyard-movement-1' || ![0,5,30].includes(record.retention) ||
        Object.keys(record).some(k => !['format','retention','checkpoints','details'].includes(k))) return false;
    function timeline(rows,width,limit) {
      return Array.isArray(rows) && rows.length <= limit && rows.every((row,i) =>
        Array.isArray(row) && row.length === width && row.every(Number.isSafeInteger) &&
        row[0] >= 0 && row[0] <= tick && (!i || row[0] > rows[i-1][0]) &&
        Math.abs(row[7]) <= 1024 && Math.abs(row[8]) <= 1024 &&
        (width === 9 || row[9] >= 0 && row[9] < 32768 && Math.abs(row[10]) <= 1024 &&
          Math.abs(row[11]) <= 1024 && row[12] >= 0 && row[12] <= 1024));
    }
    return timeline(record.checkpoints,9,600) && timeline(record.details,13,record.retention * 120);
  }
  function housing(data) {
    const entries = data.economy?.accounts;
    if (!Array.isArray(entries) || !Array.isArray(data.homes) || !Array.isArray(data.residents)) return false;
    // Only the simulated furniture ledger and in-game home subscriptions.
    if (!entries.every(a => a && /^(?:sandbox-B\d{4}|local-player)$/.test(a.id) &&
        Object.keys(a).every(k => ['id','credits','license'].includes(k)) &&
        Number.isSafeInteger(a.credits) && Number.isSafeInteger(a.license))) return false;
    delete data.economy.accounts;
    for (const home of data.homes) {
      if (typeof home?.subscriptionId !== 'string' || !safe(home.subscriptionId)) return false;
      delete home.subscriptionId;
    }
    return true;
  }
  function drafts(data) {
    if (!Array.isArray(data.documents) || data.version !== undefined && data.version !== 1) return false;
    return data.documents.every(row => {
      const doc = row?.document;
      return !row?.original && !row?.origin && !row?.vertexOwner && !Object.keys(row?.sources || {}).length &&
        doc?.schema === 1 && typeof doc.id === 'string' && !/^earth-/i.test(doc.id) &&
        !/^Local Earth observations/i.test(doc.name) && Array.isArray(doc.items) && Array.isArray(doc.placements);
    });
  }
  // Frozen public storage namespaces from the 0.3 release. No imported
  // map names, private rooms, free-form labels or later set replacements.
  const pins = 'max.minimap-pin.v1/', pinSets = 'max.minimap-set.v1/';
  const publicMaps = new Set((
    'backup-strats world-rat world-house world-cloud world-proof-course engine-tutorial ' +
    'component-fork component-fork-cooldown bonus-painting bonus-dragon bonus-battlezone bonus-quake ' +
    'bonus-gran-turismo bonus-shenmue dev-spiral spiral-portal-two spiral-portal-three dev-challenge ' +
    'safeside-jungle doomland sweeper-slide song-of-ages cartown laughing-meadows ' +
    'garden-grows hardland lacks-momentum alrend-pass mark-bridge lost-heartway ' +
    'holden-over hover-hound-ridgeway almond-cliff disk-drag dupeland skyview-isle ' +
    'good-luck-empire force-field handle-bar olden-daze harmony-homes lasting-tension ' +
    'open-maze card-tower oldy-but-goody lessons-learned horned-statue left-overs ' +
    'right-over golden-greens lamp-slide lord-of-ages voice-of-the-future heavens-gates ' +
    'underside-slums abandoned-slums carton-expeller core-exchange-labyrinth infiltration admittance-center ' +
    'lost-callway croissant-coval holdout-village aardvark-ridge young-windlands cold-surface ' +
    'mistaken-marsh final-pass rush-legend-land long-way castle-line locked-cove ' +
    'old-pathway forgotten-glooms large-way homebound rest-easy begin-again ' +
    'locked-secret city-of-weight golden-secret-horned-statue lemon-ridge court-of-insanity severed-land ' +
    'hardcoded out-of-time out-sight mind-mine serenity-slide alliteration-alps ' +
    'hold-off doubt-rising deadly-skywalk the-new-hall-of-legends'
  ).split(' '));
  function pinAddress(key) {
    try {
      const tuple = JSON.parse(key.slice(pins.length));
      if (!Array.isArray(tuple) || tuple.length !== 2 || pins + JSON.stringify(tuple) !== key) return;
      const [map,id] = tuple;
      if (typeof map !== 'string' || !publicMaps.has(map) && !/^rat-(?:00[1-9]|0[1-9]\d|100)$/.test(map)) return;
      if (id === null || typeof id === 'string' &&
          /^[0-9a-f]{8}-(?:[0-9a-f]{4}-)4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id)) return tuple;
    } catch {}
  }
  function replacedMaps() {
    const maps = new Set();
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(pinSets)) maps.add(key.slice(pinSets.length));
    }
    return maps;
  }
  function pinValue(key,text) {
    const tuple = pinAddress(key);
    if (!tuple) return;
    try {
      const [map,id] = tuple, pin = JSON.parse(text);
      if (JSON.stringify(pin) !== text) return;
      const angle = x => Number.isFinite(x) && x >= 0 && x < 2 * Math.PI;
      if (id === null) return angle(pin) ? text : undefined;
      if (pin?.id !== id || pin.mapId !== map || typeof pin.name !== 'string' ||
          !/^Pin [1-9]\d*$/.test(pin.name) || !Number.isSafeInteger(Number(pin.name.slice(4))) ||
          !['point','directional'].includes(pin.type) || typeof pin.enabled !== 'boolean' ||
          !angle(pin.yaw) || ![pin.pitch,pin.roll,pin.reach].every(Number.isFinite) ||
          pin.reach < 8 || pin.reach > 512 || Object.keys(pin).length !== 10) return;
      const p = pin.position;
      if (p && [p.x,p.y,p.z].every(Number.isFinite) && Object.keys(p).length === 3) return text;
    } catch {}
  }
  const workshop = 'max.tectonic-workshop.v1';
  function reward(key) {
    return typeof key === 'string' && /^max\.spiral\.v1\/reward\/[1-9]\d*$/.test(key) &&
      Number.isSafeInteger(Number(key.slice(key.lastIndexOf('/') + 1)));
  }
  function linkedWorkshop(rows) {
    const matches = rows.filter(row => Array.isArray(row) && row.length === 2 && row[0] === workshop);
    if (matches.length !== 1) return;
    const text = allowed(workshop,matches[0][1]);
    if (!text) return;
    const ids = JSON.parse(text).documents.map(row => row.document.id);
    if (new Set(ids).size === ids.length) return {text,ids:new Set(ids)};
  }
  function eligible(key) {
    return Object.prototype.hasOwnProperty.call(choices,key) || numeric.has(key) || structured.has(key) ||
      /^max\.(?:plate\.race-best|spiral|museum\.position)\.v1\//.test(key);
  }
  function allowed(key, text) {
    if (typeof key !== 'string' || typeof text !== 'string' || !text.length) return;
    if (key.startsWith(pins)) return pinValue(key,text);
    if (Object.prototype.hasOwnProperty.call(choices,key) && choices[key].split(' ').includes(text)) return text;
    if (reward(key) && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(text)) return text;
    if (numeric.has(key) && /^-?\d+(?:\.\d+)?$/.test(text) && Number.isFinite(Number(text))) return text;
    if (/^max\.plate\.race-best\.v1\/[\w,./>:-]+\/[1-9]\d*$/.test(key) && text === '1') return text;
    if (/^max\.spiral\.v1\/(?:earned|visit|link)\/[-\d,.>]+$/.test(key) && text === '1') return text;
    if (/^max\.spiral\.v1\/extra\/\d+$/.test(key) && /^[-\d.]+,[-\d.]+,[-\d.]+$/.test(text)) return text;
    if (!structured.has(key) && !/^max\.museum\.position\.v1\/[a-z0-9-]+$/.test(key)) return;
    try {
      const value = JSON.parse(text);
      if (!value || typeof value !== 'object') return;
      if (key === 'max.command-board.v1' && !keyboard(value)) return;
      if (key === 'max.sandbox.housing.v1' && !housing(value)) return;
      if (key === 'max.tectonic-workshop.v1' && !drafts(value)) return;
      if (key === 'max-level-madness.plate.v1') {
        const clean = {};
        for (const field of Object.keys(value)) {
          if (plateFields.has(field) && safe(value[field])) clean[field] = value[field];
        }
        if (Object.keys(clean).length) return Object.keys(clean).length === Object.keys(value).length ? text : JSON.stringify(clean);
        return;
      }
      if (key === 'wf-local-save-v1' || key === 'max.local-demo.player-scene.v1') {
        const {format,session,app} = value;
        if (!(format === 'wf-local-scene-1' && session?.format === 'worlds-fastest-session-v1' ||
            format === 'wf-plate-scene-1' && session?.format === 'wf-plate-session-1') ||
            !Number.isSafeInteger(session.tick) || session.tick < 0 ||
            !['world','rat','house','cloud'].includes(app?.room) ||
            !['x','y','z'].every(axis => Number.isSafeInteger(session.actor?.[axis]))) return;
        // The city simulation writes a null geometric attachment on an
        // unextended plate. Actual attachments and unrelated paths stay local.
        if (Array.isArray(app.cityTectonics?.cities)) {
          for (const city of app.cityTectonics.cities) {
            if (typeof city?.id === 'string' && city.attachments === null) delete city.attachments;
          }
        }
        if (value.sharedPlate?.nativeRecording !== undefined) {
          if (!movement(value.sharedPlate.nativeRecording,session.tick)) return;
          // Validate the parsed copy separately. The original bytes survive.
          delete value.sharedPlate.nativeRecording;
        }
      }
      if (safe(value)) return text;
    } catch {}
  }
  function collect() {
    const rows = [];
    let replaced;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(pins)) {
        const tuple = pinAddress(key);
        if (!tuple || (replaced ??= replacedMaps()).has(tuple[0])) continue;
      } else if (!eligible(key)) continue;
      const text = allowed(key,localStorage.getItem(key));
      if (text !== undefined) rows.push([key,text]);
    }
    if (!rows.some(row => reward(row[0]))) return rows;
    const source = linkedWorkshop(rows);
    return rows.filter(([key,id]) => !reward(key) || source?.ids.has(id));
  }
  function restore(rows) {
    let copied = 0, conflicts = 0, failed = 0, replaced;
    // A reward is a reference to a local Workshop plate. Install drafts first
    // even when the storage engine returned the claim before the document.
    const claims = rows.filter(row => reward(row?.[0]));
    const source = claims.length ? linkedWorkshop(rows) : null;
    const ordered = claims.length ? rows.filter(row => !reward(row?.[0])).concat(claims) : rows;
    for (const row of ordered) {
      try {
        if (!Array.isArray(row) || row.length !== 2 || typeof row[1] !== 'string' ||
            allowed(row[0],row[1]) !== row[1]) { failed++; continue; }
        const [key,text] = row;
        if (key.startsWith(pins) && (replaced ??= replacedMaps()).has(pinAddress(key)[0])) {
          conflicts++;
          continue;
        }
        const current = localStorage.getItem(key);
        if (current !== null) {
          if (current !== text) conflicts++;
          continue;
        }
        if (reward(key)) {
          if (!source?.ids.has(text)) { failed++; continue; }
          const destination = localStorage.getItem(workshop);
          if (destination !== source.text) {
            if (destination === null) failed++; else conflicts++;
            continue;
          }
        }
        localStorage.setItem(key,text);
        if (localStorage.getItem(key) === text) copied++; else failed++;
      } catch { failed++; }
    }
    return {copied,conflicts,failed};
  }
  return {collect,restore};
})()
