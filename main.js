// main.js - v0.10

function fullscreenElement() {
    return document.fullscreenElement || document.webkitFullscreenElement;
}

function setShellLaunched(launched) {
    document.body.classList.toggle('launched', launched);
    document.body.classList.toggle('paused', !launched);
    const prompt = document.getElementById('immersion-prompt');
    if (prompt) {
        prompt.textContent = launched ? '// INITIATE IMMERSION //' : '// RESUME //';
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

    if (immersionPrompt) {
        if (immersionPrompt.tagName !== 'BUTTON') immersionPrompt.addEventListener('keydown', event => {
            if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); immersionPrompt.click(); }
        });
        immersionPrompt.addEventListener('click', () => {
            if (window.backupStratsRendererUnavailable && !document.getElementById('open-game')) return;
            const root = document.documentElement;
            const status = document.getElementById('entry-status');
            const installed = navigator.standalone || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
            function showWindowedStatus() {
                if (!status || !document.body.classList.contains('launched') || fullscreenElement()) return;
                status.textContent = /iPhone|iPod/.test(navigator.userAgent)
                    ? 'For a view without Safari controls, use Share → Add to Home Screen → Open as Web App.'
                    : 'This browser is keeping its controls visible.';
            }
            if (status) status.textContent = '';
            let windowed = false;
            try {
                if (fullscreenElement() || installed) {
                    // The browser or installed web app already owns the display.
                } else if (root.requestFullscreen) {
                    root.requestFullscreen({ navigationUI: 'hide' }).catch(showWindowedStatus);
                } else if (root.webkitRequestFullscreen) {
                    root.webkitRequestFullscreen();
                } else {
                    windowed = true;
                }
            } catch {
                windowed = true;
            }
            setShellLaunched(true);
            if (windowed) showWindowedStatus();
        });
    }

    const openGame = document.getElementById('open-game');
    if (openGame) {
        const player = document.getElementById('game-player');
        const frame = document.getElementById('game-frame');
        const closeGame = document.getElementById('close-game');
        openGame.addEventListener('click', () => {
            document.body.classList.add('playing');
            player.hidden = false;
            document.dispatchEvent(new Event('shellstatechange'));
            frame.src = '/plate/' + location.search + location.hash;
            frame.focus();
        });
        closeGame.addEventListener('click', () => {
            player.hidden = true;
            frame.removeAttribute('src');
            document.body.classList.remove('playing');
            document.dispatchEvent(new Event('shellstatechange'));
            openGame.focus();
        });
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

function syncFullscreen() {
    setShellLaunched(Boolean(fullscreenElement()));
}
document.addEventListener('fullscreenchange', syncFullscreen);
document.addEventListener('webkitfullscreenchange', syncFullscreen);

function reportSceneFailure(error) {
    window.backupStratsRendererUnavailable = true;
    console.warn('The renderer could not start.', error);
    // The homepage's existing 2D game can still run on devices without WebGL.
    if (document.getElementById('open-game')) return;
    setShellLaunched(false);
    const prompt = document.getElementById('immersion-prompt');
    if (prompt) { prompt.textContent = '// RENDERER UNAVAILABLE: RELOAD PAGE //'; prompt.setAttribute('aria-disabled', 'true'); }
}
