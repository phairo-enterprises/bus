import {gameSupercuts} from './creator-district.js';
import {PLATE_DEVICES} from './plate-devices.js';
import {museumGames} from '../axiom-gauge/game-lexicon.js';
import {outsideWorks} from '../axiom-gauge/works-lexicon.js';

// Emit a row even when an edition has no authored excerpt yet. A cabinet,
// a city berth and a functional assessment each have a different identity.
export function compilationMaps() {
  const rows = new Map();
  function row(id, title) {
    if (!rows.has(id)) rows.set(id, {id, title, visits: []});
    return rows.get(id);
  }
  for (const cut of gameSupercuts) {
    row(cut.cabinet, cut.campaign).visits.push({id: cut.id, label: cut.name});
  }
  for (const game of museumGames) {
    const entry = row(game.id, game.title);
    for (const [id, label] of game.visits) {
      if (id !== 'hollow-soul-cabinet') entry.visits.push({id, label});
    }
  }
  for (const device of PLATE_DEVICES) {
    if (device.targetId) continue;
    if (device.slot != null || device.id === 'backup-strats-card') row(device.id, device.name);
  }
  for (const game of outsideWorks) {
    if (game.medium === 'game') row(game.id, game.title);
  }
  return [...rows.values()];
}
