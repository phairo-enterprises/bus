import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {openRecording} from '../plate/saved-scene-playback.js';

test('the keyboard holds a single working session across playback, slow frames, seek and dismissal', t => {
  const scene = JSON.parse(readFileSync(new URL('./fixtures/classic-claim-scene.json', import.meta.url)));
  scene.app.room = 'rat';
  const bytes = JSON.stringify(scene);
  let now = 0, raf = null, releases = 0, parks = 0, page, field, submit, cancel;
  const win = Object.assign(new EventTarget(), {
    performance:{now:() => now},
    requestAnimationFrame(fn) { assert.equal(raf, null); raf = fn; return 1; },
    cancelAnimationFrame() { raf = null; }
  });
  const doc = Object.assign(new EventTarget(), {
    defaultView:win,
    createElement:tag => Object.assign(new EventTarget(), {
      tag, style:{}, children:[], setAttribute(){}, remove(){}, select(){},
      append(...children) { this.children.push(...children); }
    })
  });
  const original = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', {configurable:true, value:doc});
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'document', original);
    else delete globalThis.document;
  });
  const deck = {
    get pageId() { return field ? null : page?.id; },
    get editingField() { return field; },
    openPage(next) { page?.onClose(); page = next; field = null; },
    openField(input, back, accept) { field = input; cancel = back; submit = accept; },
    openApps() { page?.onClose(); page = field = null; }
  };
  const errors = [];
  const keyboard = createFeatureKeyboard({ownerDocument:doc, append(){}}, () => deck, err => errors.push(err));
  const ctx = keyboard.begin('Saved work');
  ctx.parkSavedScenePlayback = () => { parks++; return () => { releases++; }; };
  ctx.toast = assert.fail;
  const open = () => openRecording(ctx, scene, () => ctx.show({id:'saved',title:'Saved work',items:[]}));
  const press = id => page.items.find(item => item.id === id).run();
  const reading = () => page.content.children[1].textContent;
  function advance(elapsed) {
    now += elapsed;
    const callback = raf;
    assert.ok(callback);
    raf = null;
    callback(now);
  }

  open();
  press('play');
  press('play');
  advance(25);
  assert.match(reading(), /Playing · Tick 3 /);
  advance(4000);
  assert.match(reading(), /display-limited.*Tick 11 /);
  press('pause');
  assert.equal(raf, null);
  assert.match(reading(), /Paused · Tick 11 /);
  press('seek');
  field.value = '137';
  submit();
  assert.match(errors.pop(), /0 to 136/);
  field.value = '16';
  submit();
  assert.match(reading(), /Tick 16 .*Recording gap/);
  press('classic-witness');
  assert.match(reading(), /Compatible classic reconstruction · inferred inputs/);
  press('seek');
  cancel();
  assert.match(reading(), /Tick 16 /);
  press('seek');
  field.value = '121';
  submit();
  assert.match(reading(), /Tick 121 .*Reconstructed input replay/);
  press('previous-tick');
  assert.match(reading(), /Tick 120 /);
  assert.deepEqual([parks, releases], [1, 0]);
  press('play');
  press('exit');
  assert.equal(deck.pageId, 'saved');
  assert.equal(raf, null);
  assert.deepEqual([parks, releases], [1, 1]);

  open();
  const oldExit=page.items.find(item=>item.id==='exit').run;
  press('seek');
  field.value='11';
  const oldSubmit=submit;
  cancel();
  press('seek');
  const next=field;
  field.value='12';
  oldSubmit();
  assert.equal(field,next);
  const oldCancel=cancel;
  submit();
  assert.match(reading(),/Tick 12 /);
  press('seek');
  const third=field;
  field.value='14';
  oldCancel();
  assert.equal(field,third);
  submit();
  assert.match(reading(),/Tick 14 /);
  press('exit');
  assert.deepEqual([parks, releases], [2, 2]);
  open();
  press('seek');
  const fourth=field;
  oldExit();
  assert.equal(field,fourth);
  assert.deepEqual([parks, releases], [3, 2]);
  deck.openApps();
  assert.deepEqual([parks, releases], [3, 3]);
  assert.equal(JSON.stringify(scene), bytes);
});
