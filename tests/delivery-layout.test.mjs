import test from 'node:test';
import assert from 'node:assert/strict';
import {createPieceLibrary, createWorkshop} from '../plate/plate-workshop.js';
import {deliveryHouse, deliveryDrop} from '../plate/delivery-layout.js';

const library = createPieceLibrary([], null);
function openDraft() {
  let saved;
  const storage = {getItem: () => saved, setItem: (_, value) => { saved = value; }};
  return () => createWorkshop({library, storage});
}

test('a quarter-turned delivery layout saves the exact pad and can undo both placements together', () => {
  const reopen = openDraft();
  const offsets = [[272,122], [122,-272], [-272,-122], [-122,272]];
  for (const [turn,[dx,dz]] of offsets.entries()) {
    const editor = reopen();
    const result = editor.placeDeliveryExercise({x: 100, y: 9, z: -40, turn});
    assert.deepEqual(result.dropPose, {x: 100+dx, y: 11, z: -40+dz, turn});
    const draft = reopen().document;
    const target = draft.placements.find(p => p.id === result.dropId);
    assert.deepEqual([target.x,target.y,target.z], [100+dx,11,-40+dz]);
    assert.equal(draft.items.find(item => item.id === target.item).name, deliveryDrop.name);
    assert.equal(draft.placements.length, 2);
    editor.undo();
    assert.equal(reopen().document.placements.length, 0);
  }
});

test('the practice house decompiles into independently movable pieces while the drop target stays in place', () => {
  const reopen = openDraft(), editor = reopen();
  assert(library.entries.some(entry => entry.id === deliveryHouse.id));
  assert(library.entries.some(entry => entry.id === deliveryDrop.id));
  const {houseId,dropId} = editor.placeDeliveryExercise({x: -20, y: 8, z: 100, turn: 3});
  const geometry = () => editor.projected().map(({asset,x,y,z,turn,size,color}) =>
    JSON.stringify({asset,x,y,z,turn,size,color})).sort();
  const before = geometry();
  const pad = editor.document.placements.find(p => p.id === dropId);
  const parts = editor.decompile([houseId]);
  assert.equal(parts.length, deliveryHouse.parts.length);
  assert.deepEqual(geometry(), before);
  editor.move([parts.at(-1)], {x: -10, y: 30, z: 90, turn: 1});
  assert.deepEqual(reopen().document.placements.find(p => p.id === dropId), pad);
});
