// main.js - v0.10

function labelEntry(prompt, paused = false) {
    const resume = document.getElementById('entry-resume');
    const continuing = document.getElementById('new-demo')?.hidden === false;
    if (resume) resume.hidden = !paused && !continuing;
    prompt.setAttribute?.('aria-label', paused ? 'Resume' :
        continuing ? 'Initiate Immersion · Resume' : 'Initiate Immersion');
}

function setShellLaunched(launched) {
    document.body.classList.toggle('launched', launched);
    document.body.classList.toggle('paused', !launched);
    const prompt = document.getElementById('immersion-prompt');
    if (prompt) {
        labelEntry(prompt, !launched);
        if (!launched) prompt.focus({ preventScroll: true });
    }
    document.dispatchEvent(new Event('shellstatechange'));
}

// This script follows the controls in both entry documents. Bind the tap
// immediately, even while the 3D scene is still loading on a phone.
(() => {
    
    const immersionPrompt = document.getElementById('immersion-prompt');
    const pointerTemp = document.getElementById('pointer-temp');
    const trackpadArea = document.getElementById('trackpad-area');

    const status = document.getElementById('entry-status');
    function setEntryStatus(text) {
        if(window.MAXCommandBoard?.loadoutVisible('status')!==false)status.textContent=text;
    }
    const player = document.getElementById('game-player');
    const closeGame = document.getElementById('close-game');
    const gameThemes = document.querySelectorAll('link[data-game-theme]');
    const plateDocument = document.currentScript.dataset.plateDocument;
    const plateModule = document.currentScript.dataset.plateModule;
    // Load the presentation in parallel. A slow or missing effect must never
    // delay the first input, the World download or a launcher retry.
    const intro = player && immersionPrompt?.animate ?
        import('/plate/immersion.js').catch(() => null) : null;
    let gameModule;
    let loadAttempt = 0;
    const route = new URLSearchParams(location.search);
    let pendingTextEntry = route.get('view') === 'text';
    let pendingCarEntry = false;
    const localCarStart = location.origin === 'http://192.168.66.1:12783' && !route.has('open');
    let pendingWorldEntry = localCarStart || route.has('store') || route.get('play') === 'online' || route.get('preview') === 'local' ||
        ['hollow-soul','revive','game-museum','comma','car','zero-bonus','runner-profile'].includes(route.get('open'));

    // A normal title click continues a saved tour. Only an explicit New
    // Demo may replace the existing slot. Direct World links bypass the slot.
    const newDemo = document.getElementById('new-demo');
    let fresh = false;
    const build = document.body.dataset?.titleBuild;
    const demoSlot = player && build ? import('/plate/demo-save.js').then(({demoSave}) => {
        const slot = demoSave(build);
        if (slot.read() && !document.body.classList.contains('launched') && newDemo) {
            newDemo.hidden = false;
            labelEntry(immersionPrompt);
        }
        return slot;
    }).catch(() => null) : null;

    async function mountGame() {
        await globalThis.mapStreamReady;
        // An earlier cached title can load this entry without either release
        // attribute. Ask for the current plate document on the same Play click.
        const documentURL = plateDocument || '/plate/index.html?entry=' + Date.now();
        const response = await fetch(documentURL);
        if (!response.ok) throw new Error('The game could not load.');
        const page = new DOMParser().parseFromString(await response.text(), 'text/html');
        const plate = page.getElementById('plate');
        if (!plate) throw new Error('The game could not load.');
        // The embedded game normally inherits its import map from the title.
        // Older titles can recover the exact module graph from the plate HTML.
        const releaseImports = page.getElementById('release-imports');
        if (releaseImports && !document.getElementById('release-imports')) {
            const imports = document.createElement('script');
            imports.type = 'importmap';
            imports.id = 'release-imports';
            imports.textContent = releaseImports.textContent;
            document.head.append(imports);
        }
        // Reuse the same game markup as the standalone OBS program. The
        // document, bumper and input focus continue to belong to this shell.
        const game = document.importNode(plate, true);
        // A first visit through View Car opens the resident World directly.
        // A later visit must preserve the running Demo and its selected bot.
        if (pendingCarEntry) game.dataset.initialCar = 'true';
        game.directWorld = pendingTextEntry || pendingWorldEntry;
        game.demoSlot = await demoSlot;
        game.freshDemo = fresh;
        // The shell's Menu command lives on the shared keyboard.
        const cornerMenu=game.querySelector?.('#menu');
        if(cornerMenu && window.MAXCommandBoard){cornerMenu.hidden=true;cornerMenu.disabled=true;}
        player.replaceChildren(game);
        game.hidden = true;
        loadAttempt++;
        const embeddedModule = plateModule || (releaseImports &&
            JSON.parse(releaseImports.textContent).imports['/plate/plate-ui.js']);
        const moduleURL = new URL(embeddedModule || '/plate/plate-ui.js', location.href);
        if (loadAttempt > 1) moduleURL.searchParams.set('retry', String(loadAttempt));
        await import(moduleURL.href);
        return game;
    }

    function syncGameVisibility() {
        if (!player) return;
        const playing = document.body.classList.contains('playing');
        const paused = document.body.classList.contains('paused');
        player.hidden = !playing;
        player.inert = !playing || paused;
        for (const theme of gameThemes) theme.media = player.inert ? 'not all' : 'all';
        const game = document.getElementById('plate');
        if (game) game.hidden = !playing;
    }

    function openPendingEntry() {
        if (pendingCarEntry) {
            pendingCarEntry = pendingTextEntry = pendingWorldEntry = false;
            document.dispatchEvent(new Event('max-view-car'));
        } else if (pendingTextEntry) {
            pendingTextEntry = false;
            pendingWorldEntry = false;
            document.dispatchEvent(new Event('max-text-world'));
        } else if (pendingWorldEntry) {
            pendingWorldEntry = false;
            document.dispatchEvent(new Event('max-plate-entry'));
        }
    }

    async function enter() {
        if (!player && window.backupStratsRendererUnavailable) return;
        const modes = document.body.classList;
        if (modes.contains('loading-game')) return;
        if (player && !modes.contains('playing')) modes.add('loading-game');
        setShellLaunched(true);
        if (!player) return;
        if (document.body.classList.contains('playing')) {
            document.getElementById('scene')?.focus({preventScroll:true});
            if (pendingCarEntry || pendingTextEntry || pendingWorldEntry) openPendingEntry();
            else document.dispatchEvent(new Event('max-platform-menu'));
            return;
        }
        let transition, opening = true;
        // Keep the entrance in place. A retry clears only the previous error.
        if (status.textContent) setEntryStatus('');
        try {
            if (!pendingWorldEntry && !pendingTextEntry && !pendingCarEntry && !fresh) {
                intro?.then(module => {
                    if (opening) transition = module?.playImmersion(immersionPrompt);
                });
            }
            gameModule ??= mountGame();
            await gameModule;
            opening = false;
            if (transition?.beat) await transition.beat;
            document.body.classList.add('playing');
            setEntryStatus('');
            syncGameVisibility();
            document.dispatchEvent(new Event('shellstatechange'));
            if (!player.inert) document.getElementById('scene')?.focus({preventScroll:true});
            if (pendingCarEntry || pendingTextEntry || pendingWorldEntry) openPendingEntry();
            else document.dispatchEvent(new Event('max-platform-menu'));
        } catch (error) {
            console.error('World’s Fastest could not open.',error);
            pendingCarEntry = false;
            gameModule = null;
            player.replaceChildren();
            setEntryStatus((/WebGL|3D rendering/i.test(error?.message) ? '3D rendering is unavailable. ' : '') +
                'World’s Fastest could not open. Select Initiate Immersion to retry.');
        } finally {
            opening = false;
            transition?.close();
            modes.remove('loading-game');
            if (!modes.contains('playing')) {
                modes.remove('launched');
                labelEntry(immersionPrompt);
                document.dispatchEvent(new Event('shellstatechange'));
                immersionPrompt?.focus({preventScroll:true});
            }
        }
    }

    // The Android host transfers a port to the loaded top-level title. The
    // same website in a regular browser never receives a native capability.
    if (player && window === window.top && location.origin === 'https://backupstrats.com' &&
        (location.pathname === '/' || location.pathname === '/index.html')) {
        window.addEventListener('message', function connectAndroid(event) {
            if (!event.isTrusted || event.source !== null || event.data !== 'max.android.v1' ||
                event.ports?.length !== 1) return;
            window.removeEventListener('message', connectAndroid);
            import('/plate/live-car.js').then(({acceptAndroidPort, mountCarEntry}) => {
                if (!acceptAndroidPort(window, event)) return;
                mountCarEntry(window, () => {
                    pendingCarEntry = true;
                    enter();
                });
            }).catch(error => console.error('Android connection unavailable.', error));
        });
    }
    if (immersionPrompt) {
        if (window.rememberTitlePlay) immersionPrompt.removeEventListener('click', window.rememberTitlePlay);
        if (immersionPrompt.tagName !== 'BUTTON') immersionPrompt.addEventListener('keydown', event => {
            if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); immersionPrompt.click(); }
        });
        immersionPrompt.addEventListener('click', enter);
        newDemo?.addEventListener('click', () => {
            if (!newDemo.hidden && !document.body.classList.contains('loading-game')) {
                fresh = true;
                enter();
            }
        });
        // Title Space and Enter belong to Start before the cave can consume
        // either key. Leave focused links, forms and the open keyboard alone.
        window.addEventListener('keydown', event => {
            const mode = document.body.classList;
            if (!player || (mode.contains('playing') && !mode.contains('paused')) ||
                mode.contains('qwerty-visible') || mode.contains('cave-debug') ||
                event.ctrlKey || event.metaKey || event.altKey || event.isComposing ||
                !['Space', 'Enter'].includes(event.code) ||
                event.target !== immersionPrompt && event.target?.closest?.('button,input,textarea,select,a[href],[contenteditable]')) return;
            event.preventDefault();
            event.stopImmediatePropagation();
            if (!event.repeat) immersionPrompt.click();
        }, true);
    }
    closeGame?.addEventListener('click', () => {
        document.body.classList.remove('playing');
        syncGameVisibility();
        document.dispatchEvent(new Event('shellstatechange'));
        immersionPrompt?.focus({preventScroll:true});
    });
    document.addEventListener('shellstatechange', syncGameVisibility);
    document.getElementById('enter-text-world')?.addEventListener('click', event => {
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
        event.preventDefault();
        pendingTextEntry = true;
        enter();
    });
    // Consume an interrupted Play before the first mount. An ordinary
    // launch, a different address or a different controller cannot replay it.
    if (player && immersionPrompt) try {
        const pending = sessionStorage.getItem('map-stream:pending-play');
        if (pending) {
            sessionStorage.removeItem('map-stream:pending-play');
            const worker = navigator.serviceWorker?.controller;
            if (worker && performance.getEntriesByType('navigation')[0]?.type === 'reload' &&
                pending === location.href + ' ' + worker.scriptURL) immersionPrompt.dataset.playRequested = 'true';
        }
    } catch {}
    if (player && (pendingWorldEntry || pendingTextEntry || immersionPrompt?.dataset?.playRequested)) {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => enter(), {once:true});
        } else {
            enter();
        }
    }

    if (pointerTemp && trackpadArea && !pointerTemp.closest('.cave-bumper')) {
        let active = false, touchId = null, initialX = 0, initialY = 0, xOffset = 0, yOffset = 0, startX = 0, startY = 0, moved = false;
        function place(x, y) {
            const rect = pointerTemp.getBoundingClientRect();
            const baseLeft = rect.left - xOffset, baseTop = rect.top - yOffset;
            xOffset = Math.max(-baseLeft, Math.min(window.innerWidth - baseLeft - rect.width, x));
            yOffset = Math.max(-baseTop, Math.min(window.innerHeight - baseTop - rect.height, y));
            pointerTemp.style.transform = `translateX(-50%) translate3d(${xOffset}px, ${yOffset}px, 0)`;
        }
        function stopDrag() { active = false; touchId = null; pointerTemp.classList.remove('dragging'); }
        function startDrag(e) {
            if (active || e.target !== pointerTemp || !document.body.classList.contains('launched')) return;
            const point = e.type === 'touchstart' ? e.changedTouches[0] : e;
            if (!point || (e.type === 'mousedown' && e.button !== 0)) return;
            if(e.type === 'touchstart')e.preventDefault();
            startX=point.clientX;startY=point.clientY;moved=false;
            active = true; touchId = e.type === 'touchstart' ? point.identifier : null;
            initialX = point.clientX - xOffset; initialY = point.clientY - yOffset;
            pointerTemp.classList.add('dragging'); trackpadArea.classList.add('visible', 'side-right');
        }
        function drag(e) {
            if (!active) return;
            const point = touchId === null ? (e.type === 'mousemove' ? e : null) : Array.from(e.changedTouches || []).find(t => t.identifier === touchId);
            if (!point) return;
            e.preventDefault();
            if(Math.hypot(point.clientX-startX,point.clientY-startY)>1.5)moved=true;
            place(point.clientX - initialX, point.clientY - initialY);
        }
        function endDrag(e) {
            if (touchId !== null && !Array.from(e.changedTouches || []).some(t => t.identifier === touchId)) return;
            const tap=active&&!moved&&['mouseup','touchend'].includes(e.type);
            stopDrag();
            if(tap)document.dispatchEvent(new Event('shellkeyboardtoggle'));
        }
        window.addEventListener('mousedown', startDrag);
        window.addEventListener('mousemove', drag);
        window.addEventListener('mouseup', endDrag);
        window.addEventListener('touchstart', startDrag, { passive: false });
        window.addEventListener('touchmove', drag, { passive: false });
        window.addEventListener('touchend', endDrag);
        window.addEventListener('touchcancel', endDrag);
        window.addEventListener('blur', stopDrag);
        window.addEventListener('pagehide', stopDrag);
        window.addEventListener('pointercancel', stopDrag);
        document.addEventListener('shellstatechange', stopDrag);
        document.addEventListener('visibilitychange', stopDrag);
        window.addEventListener('resize', () => { stopDrag(); place(xOffset, yOffset); });
    }
})();

function reportSceneFailure(error) {
    window.backupStratsRendererUnavailable = true;
    console.warn('The renderer could not start.', error);
    // The entrance and its software controls remain available for a retry.
    if (document.getElementById('game-player')) return;
    setShellLaunched(false);
    const prompt = document.getElementById('immersion-prompt');
    if (prompt) { prompt.textContent = '// RENDERER UNAVAILABLE: RELOAD PAGE //'; prompt.setAttribute('aria-disabled', 'true'); }
}
