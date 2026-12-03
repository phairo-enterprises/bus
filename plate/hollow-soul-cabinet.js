import {projectHollowSoul, actionForInput} from './hollow-soul-cartridge.js';

// The cabinet owns the presentation. Each accepted action comes back through
// the same campaign journal used by the full guest game.
export function mountHollowSoulCabinet({screen, dialog, campaign, client, renderer,
  readPad, hasBoard, boardBlocking, continueCampaign, returnToCourt}) {
  let scene = projectHollowSoul(campaign);
  if (!scene.supported || !renderer.drawHollowSoul) return null;

  let active = true, busy = false, retry = null, frame = 0;
  let lastPad = readPad() || {};
  const listeners = new AbortController();
  const panel = document.createElement('section');
  panel.className = 'soul-reader';
  panel.setAttribute('aria-label','Hollow Soul campaign');
  const title = document.createElement('h2');
  const objective = document.createElement('p');
  const dialogue = document.createElement('div');
  const choices = document.createElement('div');
  choices.className = 'soul-choices';
  const journal = document.createElement('details');
  const status = document.createElement('p');
  status.setAttribute('role','status');
  const makeButton = (label, run) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click',run);
    return button;
  };
  const resume = makeButton('Continue in full campaign',continueCampaign);
  const retryButton = makeButton('Try again',() => retry && submit(retry));
  retryButton.hidden = true;
  panel.append(title,objective,choices,status,retryButton,dialogue,journal);
  dialog.querySelector('header').insertBefore(resume,dialog.querySelector('#guest-return'));
  screen.replaceChildren(panel);
  dialog.classList.add('soul-scene');

  function paragraphs(lines) {
    return lines.map(({speaker,text}) => {
      const line = document.createElement('p');
      if (speaker) {
        const name = document.createElement('strong');
        name.textContent = speaker + ' ';
        line.append(name);
      }
      line.append(text);
      return line;
    });
  }
  function show() {
    title.textContent = scene.roomLabel;
    objective.textContent = scene.description;
    dialogue.replaceChildren(...paragraphs(scene.dialogue));
    journal.hidden = !scene.journal.length;
    const summary = document.createElement('summary');
    summary.textContent = 'Journal (' + scene.journal.length + ')';
    journal.replaceChildren(summary);
    for (const record of [...scene.journal].reverse()) {
      const heading = document.createElement('h3');
      heading.textContent = record.title + ' · r' + record.revision;
      journal.append(heading,...paragraphs(record.lines));
    }
    const focused = document.activeElement?.dataset.soulAction;
    choices.replaceChildren(...scene.actions.map(({action,label}) => {
      const choice = makeButton(label,() => input(action));
      choice.dataset.soulAction = action;
      return choice;
    }));
    if (focused) {
      const current = [...choices.children].find(button => button.dataset.soulAction === focused);
      (current || choices.firstElementChild || resume).focus({preventScroll:true});
    }
    status.textContent = '';
  }

  async function submit(request) {
    if (!active || busy) return;
    busy = true;
    resume.disabled = true;
    choices.inert = true;
    retryButton.disabled = true;
    status.textContent = 'Waiting for the campaign…';
    try {
      const accepted = await request();
      if (!active) return;
      scene = projectHollowSoul(accepted);
      if (!scene.supported) { continueCampaign(); return; }
      retry = null;
      show();
    } catch (error) {
      if (!active) return;
      // An ambiguous response must reuse its original requestId. A rejected
      // revision must refresh before the player chooses a new action.
      const stale = error.status === 409;
      retry = stale ? () => client.open() : () => client.retry();
      status.textContent = stale ? 'Your save changed. Refresh to continue.' : 'The campaign has not confirmed this action.';
      retryButton.textContent = stale ? 'Refresh campaign' : 'Retry action';
    } finally {
      busy = false;
      retryButton.disabled = false;
      retryButton.hidden = !retry;
      choices.inert = !!retry;
      resume.disabled = false;
    }
  }
  function input(value) {
    if (!active || busy || retry) return;
    const action = actionForInput(scene,value);
    if (action) void submit(() => client.input(action));
  }
  function draw() {
    if (!active || !dialog.open) return;
    if (!document.hidden) {
      try { renderer.drawHollowSoul(scene); }
      catch { continueCampaign(); return; }
      const pad = readPad() || {};
      const edge = key => pad[key] && !lastPad[key];
      if (!boardBlocking()) {
        if (edge('teleport')) { returnToCourt(); return; }
        if (edge('use') || edge('jump')) input('interact');
        else for (const key of ['forward','backward','left','right']) {
          if (edge(key)) { input(key); break; }
        }
      }
      lastPad = pad;
    }
    frame = requestAnimationFrame(draw);
  }
  dialog.addEventListener('keydown', event => {
    if (boardBlocking() || event.defaultPrevented || event.repeat || event.altKey || event.metaKey || event.ctrlKey) return;
    // The shared board owns its assigned physical keys. Arrow keys are also
    // available on the standalone plate when its original cabinet is opened.
    const key = hasBoard ? null : ({
      ArrowUp:'north', ArrowDown:'south', ArrowLeft:'west', ArrowRight:'east',
      KeyW:'north',KeyS:'south',KeyA:'west',KeyD:'east',KeyE:'interact'
    })[event.code];
    if (key) { event.preventDefault(); input(key); }
  },{signal:listeners.signal});
  show();
  frame = requestAnimationFrame(draw);
  return {input, destroy() {
    active = false;
    cancelAnimationFrame(frame);
    listeners.abort();
    dialog.classList.remove('soul-scene');
    resume.remove();
    panel.remove();
  }};
}
