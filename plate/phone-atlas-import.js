import {normalizeEditorDocument} from './editor-document.js';
import {plateCost} from './editor-mesh.js';

export const phoneAtlasLimit = 262144;

export function localAtlasDocument(source) {
  if (typeof source !== 'string' || source.length > phoneAtlasLimit) throw Error('Atlas mesh file exceeds 256 KiB.');
  const value = JSON.parse(source);
  const doc = normalizeEditorDocument(value);
  if (!doc || !doc.items.length || !doc.placements.length || doc.subscriptionId !== undefined ||
      !doc.items.every(item => item.parts.every(part => part.asset === 'shape/mesh')))
    throw Error('Choose an exported Android Atlas mesh.');
  const cost = plateCost(doc);
  if (cost.vertices > cost.limit || cost.polygons > cost.polygonLimit)
    throw Error('Atlas mesh exceeds its plate geometry allowance.');
  return doc;
}

// One Android page grows as new observations arrive. A previous export can be
// retried after a newer one; both orders must preserve the longer page.
export function mergeLocalAtlasPage(current, incoming) {
  if (!current) return incoming;
  function extendsPage(base, candidate) {
    const {items, placements, ...meta} = base;
    const {items: nextItems, placements: nextPlacements, ...nextMeta} = candidate;
    const prefix = (a,b) => a.length <= b.length && a.every((row,i) =>
      JSON.stringify(row) === JSON.stringify(b[i]));
    return JSON.stringify(meta) === JSON.stringify(nextMeta) &&
      prefix(items,nextItems) && prefix(placements,nextPlacements);
  }
  if (extendsPage(incoming,current)) return current;
  if (extendsPage(current,incoming)) return incoming;
  throw Error('A different local draft already has this Atlas plate ID.');
}
