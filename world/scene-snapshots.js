const storageKey = 'wf-local-save-v1';
const rooms = new Map([['world', 'Dev Spiral'], ['rat', 'Rat Race'], ['house', 'Jungle Skybox'], ['cloud', 'Turn cloud']]);

export function parseSceneSnapshot(text) {
  const data = JSON.parse(text);
  const session = data?.session;
  const validPose = pose => pose && [pose.x, pose.y, pose.z].every(Number.isSafeInteger);
  if (data?.format !== 'wf-local-scene-1' || !rooms.has(data.app?.room) ||
      session?.format !== 'worlds-fastest-session-v1' || !Number.isSafeInteger(session.tick) ||
      session.tick < 0 || !validPose(session.actor) ||
      (data.app.room !== 'world' && !validPose(data.app.outer)) ||
      !Array.isArray(session.receipts) || !Array.isArray(session.checkpoints) || !session.checkpoints.length) {
    throw new Error('This file is not a World’s Fastest scene snapshot.');
  }
  return data;
}

export function createSnapshotPanel(onResume) {
  const section = document.createElement('section');
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  const importLabel = document.createElement('label');
  importLabel.textContent = 'Open snapshot file ';
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  importLabel.append(input);
  const resume = document.createElement('button');
  resume.type = 'button';
  resume.textContent = 'Resume local scene';
  const download = document.createElement('button');
  download.type = 'button';
  download.textContent = 'Export original snapshot';
  resume.disabled = download.disabled = true;
  section.append(status, importLabel, resume, download);

  let original, snapshot;
  let name = 'worlds-fastest-snapshot.json';
  function select(text, filename) {
    const next = parseSceneSnapshot(text);
    original = text;
    snapshot = next;
    name = filename;
    const place = next.app.room === 'world' ? next.app.outerName || 'Dev Spiral' : rooms.get(next.app.room);
    status.textContent = String(place) + ' · Tick ' + next.session.tick.toLocaleString();
    resume.disabled = download.disabled = false;
  }

  try {
    const stored = localStorage.getItem(storageKey);
    if (stored) select(stored, name);
    else status.textContent = 'Open an exported World’s Fastest snapshot to resume it here.';
  } catch {
    status.textContent = 'The saved scene on this device could not be opened. A snapshot file can still be opened.';
  }

  input.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file) return;
    try {
      if (file.size > 36e6) throw new Error('The snapshot exceeds 36 MB.');
      select(await file.text(), file.name);
    } catch (error) {
      status.textContent = error instanceof SyntaxError ? 'The file is not valid JSON.' : error.message;
    } finally {
      input.value = '';
    }
  });
  resume.addEventListener('click', () => {
    if (snapshot) onResume(snapshot);
  });
  download.addEventListener('click', () => {
    if (!original) return;
    const url = URL.createObjectURL(new Blob([original], {type:'application/json'}));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    section.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  return section;
}
