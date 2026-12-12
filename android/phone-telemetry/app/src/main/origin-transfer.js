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
      'page.copy-evidence-error':['retry']
    };
    function slot(code) {
      return typeof code === 'string' &&
        /^(?:Key[A-Z]|Digit[0-9]|F(?:1|[5-9]|1[0-2])|Backquote|Minus|Equal|Backspace|Insert|Home|PageUp|BracketLeft|BracketRight|Backslash|Delete|End|PageDown|CapsLock|Semicolon|Quote|Enter|ShiftLeft|ShiftRight|Comma|Period|Slash|Space|Arrow(?:Up|Right|Down|Left))$/.test(code);
    }
    function binding(map) {
      if (slot(map?.['app.copy-evidence'])) delete map['app.copy-evidence'];
    }
    function page(scope,map) {
      return Object.prototype.hasOwnProperty.call(pages,scope) && map && typeof map === 'object' &&
        !Array.isArray(map) && Object.keys(map).every(key => pages[scope].includes(key) && slot(map[key]));
    }
    for (const [scope,map] of Object.entries(data.layouts || {})) {
      if (page(scope,map)) delete data.layouts[scope];
      else binding(map);
    }
    for (const [scope,book] of Object.entries(data.keyPages || {})) {
      if (!Array.isArray(book?.copies)) continue;
      if (Object.prototype.hasOwnProperty.call(pages,scope) &&
          Object.keys(book).every(k => ['active','copies'].includes(k)) &&
          (book.active === undefined || Number.isSafeInteger(book.active) && book.active >= 0 && book.active <= book.copies.length) &&
          book.copies.every(copy => copy && Object.keys(copy).every(k => ['name','bindings'].includes(k)) &&
            typeof copy.name === 'string' && safe(copy.name) && page(scope,copy.bindings))) {
        delete data.keyPages[scope];
      } else for (const copy of book.copies) binding(copy?.bindings);
    }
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
  function eligible(key) {
    return Object.prototype.hasOwnProperty.call(choices,key) || numeric.has(key) || structured.has(key) ||
      /^max\.(?:plate\.race-best|spiral|museum\.position)\.v1\//.test(key);
  }
  function allowed(key, text) {
    if (typeof key !== 'string' || typeof text !== 'string' || !text.length) return;
    if (Object.prototype.hasOwnProperty.call(choices,key) && choices[key].split(' ').includes(text)) return text;
    if (numeric.has(key) && /^-?\d+(?:\.\d+)?$/.test(text) && Number.isFinite(Number(text))) return text;
    if (/^max\.plate\.race-best\.v1\/[\w,./>:-]+\/[1-9]\d*$/.test(key) && text === '1') return text;
    if (/^max\.spiral\.v1\/(?:earned|visit|link)\/[-\d,.>]+$/.test(key) && text === '1') return text;
    if (/^max\.spiral\.v1\/extra\/\d+$/.test(key) && /^[-\d.]+,[-\d.]+,[-\d.]+$/.test(text)) return text;
    if (!structured.has(key) && !/^max\.museum\.position\.v1\/[a-z0-9-]+$/.test(key)) return;
    try {
      const value = JSON.parse(text);
      if (!value || typeof value !== 'object') return;
      if (key === 'max.command-board.v1') keyboard(value);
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
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!eligible(key)) continue;
      const text = allowed(key,localStorage.getItem(key));
      if (text !== undefined) rows.push([key,text]);
    }
    return rows;
  }
  function restore(rows) {
    let copied = 0, conflicts = 0, failed = 0;
    for (const row of rows) {
      try {
        if (!Array.isArray(row) || row.length !== 2 || typeof row[1] !== 'string' ||
            allowed(row[0],row[1]) !== row[1]) { failed++; continue; }
        const [key,text] = row;
        const current = localStorage.getItem(key);
        if (current !== null) {
          if (current !== text) conflicts++;
          continue;
        }
        localStorage.setItem(key,text);
        if (localStorage.getItem(key) === text) copied++; else failed++;
      } catch { failed++; }
    }
    return {copied,conflicts,failed};
  }
  return {collect,restore};
})()
