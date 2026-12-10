// Connect the title to the same command board used after entering play.
(() => {
    const root = document.getElementById('shell-overlay');
    const entry = document.getElementById('immersion-prompt');
    let suspended = false;
    const isActive = () => !suspended && !document.hidden &&
        !document.body.classList.contains('playing') && !document.body.classList.contains('paused');

    const board = window.MAXCommandBoard.create({
        root, canvas: entry, mode: 'cave', isActive,
        rawActions: [
            {id:'cave.play', code:'Enter', label:'Enter World’s Fastest', run:() => entry.click()},
            {id:'cave.mouse', code:'KeyM', label:'Mouse', run:() => window.dispatchEvent(new Event('max:toggle-pointer'))},
            {id:'cave.bar', code:'KeyB', label:'Move bar', run:() => window.dispatchEvent(new Event('max:toggle-bumper-lock'))}
        ],
        readContext: () => ({id:'cave', keys:[]}),
        onKeyboardChange(visible) {
            document.body.classList.toggle('qwerty-visible', visible);
            document.body.classList.toggle('game-keyboard-visible', visible);
        }
    });
    document.addEventListener('shellkeyboardtoggle', event => {
        if (!isActive()) return;
        event.preventDefault();
        board.toggleMenu();
    });
    document.addEventListener('shellcontrollayout', () => { if (isActive()) board.openLayout(); });
    function sync() {
        if (isActive()) board.refresh(true);
        else board.suspend();
    }
    document.addEventListener('shellstatechange', sync);
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('pagehide', () => { suspended = true; sync(); });
    window.addEventListener('pageshow', () => { suspended = false; sync(); });
})();
