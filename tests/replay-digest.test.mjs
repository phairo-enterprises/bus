import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import test from 'node:test';
import {replayDigest} from '../plate/replay-digest.js';

test('replay SHA-256 reproduces standard vectors without Web Crypto', t => {
  // The onboard game opens on a local HTTP address. There is no SubtleCrypto
  // there, and IndexedDB request callbacks need a synchronous result.
  t.mock.getter(globalThis, 'crypto', () => undefined);
  assert.equal(replayDigest(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(replayDigest('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(replayDigest('a'.repeat(1_000_000)), 'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0');
});

test('replay bytes agree with native SHA-256 across padding and UTF-8 boundaries', () => {
  const fixtures = Array.from({length: 193}, (_, size) => 'x'.repeat(size));
  fixtures.push('車🚗', 'x'.repeat(55) + '🚦', JSON.stringify(['MAX', 'reverse', -420, 3000]));
  for (const text of fixtures) {
    assert.equal(replayDigest(text), createHash('sha256').update(text, 'utf8').digest('hex'));
  }
  assert.throws(() => replayDigest({input:[]}), TypeError);
});

test('signed high bits, block joins and non-ASCII native proof text match SHA-256',()=>{
  for(let tick=0;tick<129;tick++){
    const row=[tick,0x80000000-tick,0xffffffff+tick,-2024*tick,'移動 🟢'.repeat(tick%24)];
    const text=JSON.stringify([row,'a'.repeat(tick),row,'\uffff'.repeat(tick*9)]);
    assert.equal(replayDigest(text),createHash('sha256').update(text,'utf8').digest('hex'));
  }
});

test('alternating tiny records, near-full proof buffers and long UTF-8 rows retain exact SHA bytes',t=>{
  const verify=value=>assert.equal(replayDigest(value),createHash('sha256').update(value,'utf8').digest('hex'));
  const fixtures=['\ud83d','\udc10','𝌆','測','\0','x'];
  for(const character of fixtures)for(const size of [2705,2706,2707,2750,8183,8192]){
    verify(character.repeat(size));
    verify('a'.repeat(size%64));
    verify('');
  }
  const prior=Object.getOwnPropertyDescriptor(TextEncoder.prototype,'encodeInto');
  t.after(()=>Object.defineProperty(TextEncoder.prototype,'encodeInto',prior));
  delete TextEncoder.prototype.encodeInto;
  verify('証拠'.repeat(400)+'\udc10');
  verify('abc');
});
