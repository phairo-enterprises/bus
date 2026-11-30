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
        // The child changes its controls as a player enters, starts a demo,
        // opens dialogs or moves touch keys. Keep the shell return target out
        // of those hit areas without shrinking the game viewport.
        const controls='button,a[href],input,select,textarea,[role="button"]';
        let disconnectControls=()=>{};
        frame.addEventListener('load',()=>{
            disconnectControls();
            closeGame.style.removeProperty('--back-dx');
            closeGame.style.removeProperty('--back-dy');
            const view=frame.contentDocument;
            if(!view?.body || player.hidden)return;
            let pending=0;
            function placeReturn() {
                pending=0;
                if(player.hidden || view!==frame.contentDocument)return;
                const shellStyle=getComputedStyle(closeGame);
                const left=parseFloat(shellStyle.left), top=parseFloat(shellStyle.top);
                const w=closeGame.offsetWidth,h=closeGame.offsetHeight;
                const maxX=Math.max(0,frame.clientWidth-w-left),maxY=Math.max(0,frame.clientHeight-h-top);
                const blocked=[];
                for(const control of view.querySelectorAll(controls)){
                    // The virtual mouse must be able to point at this button.
                    if(control.classList.contains('mouse-point'))continue;
                    const rect=control.getBoundingClientRect();
                    if(rect.width && rect.height && view.defaultView.getComputedStyle(control).visibility==='visible')blocked.push(rect);
                }
                let bestX=left,bestY=top,least=Infinity;
                function candidate(x,y){
                    let overlap=0;
                    for(const r of blocked)overlap+=Math.max(0,Math.min(x+w+2,r.right)-Math.max(x-2,r.left))*
                        Math.max(0,Math.min(y+h+2,r.bottom)-Math.max(y-2,r.top));
                    if(overlap<least){bestX=x;bestY=y;least=overlap;}
                    return overlap===0;
                }
                // Top-left normally occupies just the decorative brand mark.
                // Prefer the same edge when a saved layout puts a key there.
                if(!candidate(left,top)){
                    for(let y=top;y<=maxY && least;y+=h+4){
                        if(candidate(left,y)||candidate(maxX,y))break;
                    }
                    for(let x=left;x<=maxX && least;x+=w+4){
                        if(candidate(x,top)||candidate(x,maxY))break;
                    }
                }
                closeGame.style.setProperty('--back-dx',(bestX-left)+'px');
                closeGame.style.setProperty('--back-dy',(bestY-top)+'px');
            }
            const schedule=()=>{if(!pending)pending=requestAnimationFrame(placeReturn);};
            const observer=new MutationObserver(records=>{
                if(records.some(r=>r.type==='attributes'
                    ? r.oldValue!==r.target.getAttribute(r.attributeName) && !r.target.closest('#max-mouse')
                    : r.target.closest('button,nav') || [...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1)))schedule();
            });
            observer.observe(view.body,{subtree:true,childList:true,attributes:true,attributeOldValue:true,
                attributeFilter:['hidden','open','style','class']});
            window.addEventListener('resize',schedule);
            view.addEventListener('scroll',schedule,true);
            placeReturn();
            disconnectControls=()=>{
                observer.disconnect();cancelAnimationFrame(pending);
                window.removeEventListener('resize',schedule);
                view.removeEventListener('scroll',schedule,true);
            };
        });
        openGame.addEventListener('click', () => {
            document.body.classList.add('playing');
            player.hidden = false;
            document.dispatchEvent(new Event('shellstatechange'));
            frame.src = '/plate/' + location.search + location.hash;
            frame.focus();
        });
        closeGame.addEventListener('click', () => {
            disconnectControls();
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
