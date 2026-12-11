import {createCopyEvidenceStore} from './copy-evidence-store.js';
import {chooseLocalPhoto} from './local-photo.js';

const key = (id, label, run) => ({id, label, run});

export function openCopyEvidenceCommands(ctx, {
  gameId, retryEntry, sourceGames = [], browser = window, store = createCopyEvidenceStore(browser)
} = {}) {
  const doc = browser.document;
  let revision = 0;

  function show(page, cleanup) {
    ctx.show({...page, onClose() { revision++; cleanup?.(); }});
    return revision;
  }

  function readError(title, error, retry, back) {
    show({id: 'copy-evidence-error', title, description: error.message || 'Private storage unavailable.',
      items: [key('retry', 'Retry', retry)], back});
  }

  async function games() {
    const request = ++revision;
    try {
      const saved = await store.listGameIds();
      if (request !== revision) return;
      const titles = [...new Set([...sourceGames, ...saved])].sort((a, b) => a.localeCompare(b));
      show({id: 'copy-evidence', title: 'Game copy evidence', back: ctx.back,
        description: 'Select the exact game title or source-game ID.',
        items: [key('choose-game', 'Enter game title or ID', () => ctx.edit('Exact game title or source-game ID', '', text => {
          const id = text.trim();
          if (id) return openGame(id);
          ctx.toast('Enter a game title or source-game ID.');
        }, games)), ...titles.map(id => key('game.' + id, id, () => openGame(id)))]});
    } catch (error) {
      if (request === revision) readError('Game copy evidence', error, games, ctx.back);
    }
  }

  async function openGame(id, preview = false) {
    const request = ++revision;
    let blob, saved, reading = true, writing = false, invalidated = false;
    let pageRevision;
    const current = () => revision === pageRevision && ctx.isPage('copy-evidence-game');
    const stopWatching = store.watch?.(id, () => {
      if (reading || writing) invalidated = true;
      else if (current()) void openGame(id, preview);
    });
    try {
      do {
        invalidated = false;
        if (preview) {
          blob = await store.reopen(id);
          saved = Boolean(blob);
        } else {
          saved = await store.has(id);
        }
      } while (invalidated && request === revision);
    } catch (error) {
      stopWatching?.();
      if (request === revision) readError(id, error, () => openGame(id, preview), games);
      return;
    }
    reading = false;
    if (request !== revision) { stopWatching?.(); return; }

    const content = doc.createElement('div');
    if (saved) {
      const label = doc.createElement('label');
      const check = doc.createElement('input');
      check.type = 'checkbox';
      check.checked = true;
      check.disabled = true;
      label.append(check, ' Private evidence saved');
      content.append(label);
    }
    let imageUrl;
    if (blob) {
      imageUrl = browser.URL.createObjectURL(blob);
      const image = doc.createElement('img');
      image.alt = 'Private game-copy photograph for ' + id;
      image.src = imageUrl;
      content.append(image);
    }

    async function change(operation) {
      if (writing || !current()) return;
      writing = true;
      try {
        await operation();
        if (current()) await openGame(id);
      } catch (error) {
        if (current()) ctx.toast(error.message || 'Private evidence could not be changed.');
      } finally {
        writing = false;
        if (invalidated && current()) await openGame(id, preview);
      }
    }
    function pick(camera) {
      if (writing || !current()) return;
      chooseLocalPhoto({document: doc, camera, onPhoto: file => change(() => store.save(id, file))});
    }
    async function download() {
      const photo = await store.exportPhoto(id);
      if (!current()) return;
      if (!photo) return openGame(id);
      const url = browser.URL.createObjectURL(photo.blob);
      try {
        const link = doc.createElement('a');
        link.href = url;
        link.download = photo.filename;
        link.click();
      } finally {
        browser.setTimeout(() => browser.URL.revokeObjectURL(url), 10000);
      }
    }

    const items = [key('capture', saved ? 'Replace with camera' : 'Take photo', () => pick('user')),
      key('import', saved ? 'Replace from file' : 'Import photo', () => pick())];
    if (saved) {
      if (retryEntry && id === gameId) items.unshift(key('retry-entry', 'Retry scenario', () => {
        if (retryEntry()) ctx.returnTo3D();
        else ctx.toast('Select the scenario again to enter.');
      }));
      if (!preview) items.push(key('reopen', 'Reopen photo', () => !writing && openGame(id, true)));
      items.push(key('export', 'Export photo', download), key('remove', 'Remove photo', () => change(() => store.remove(id))));
    }
    pageRevision = show({id: 'copy-evidence-game', title: id, back: games, content, items,
      description: saved ? undefined : 'Take or import a photograph of the participant with a physical or digital copy of ' + id + '.'},
    () => { stopWatching?.(); if (imageUrl) browser.URL.revokeObjectURL(imageUrl); });
  }

  return gameId ? openGame(gameId) : games();
}
