// FIPS 180-4 SHA-256. Saving a replay seals its canonical UTF-8 bytes inside
// the same IndexedDB transaction, including on the comma's plain HTTP origin.
// Keep the working words in signed 32-bit storage throughout compression.
// Both representations use the same low 32 bits for every modular sum.
const roundConstants = Int32Array.of(
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
);

const rotateRight = (word, bits) => (word >>> bits) | (word << (32 - bits));

function compress(state, words, block, offset) {
  for (let i = 0; i < 16; i++) words[i] = block.getUint32(offset + 4 * i);
  for (let i = 16; i < 64; i++) {
    const x = words[i - 15], y = words[i - 2];
    const sigma0 = rotateRight(x, 7) ^ rotateRight(x, 18) ^ (x >>> 3);
    const sigma1 = rotateRight(y, 17) ^ rotateRight(y, 19) ^ (y >>> 10);
    words[i] = words[i - 16] + sigma0 + words[i - 7] + sigma1;
  }

  let a = state[0], b = state[1], c = state[2], d = state[3];
  let e = state[4], f = state[5], g = state[6], h = state[7];
  for (let i = 0; i < 64; i++) {
    const choose = (e & f) ^ (~e & g);
    const majority = (a & b) ^ (a & c) ^ (b & c);
    const sum1 = rotateRight(e, 6) ^ rotateRight(e, 11) ^ rotateRight(e, 25);
    const sum0 = rotateRight(a, 2) ^ rotateRight(a, 13) ^ rotateRight(a, 22);
    const temp1 = (h + sum1 + choose + roundConstants[i] + words[i]) | 0;
    h = g; g = f; f = e; e = (d + temp1) | 0;
    d = c; c = b; b = a; a = (temp1 + sum0 + majority) | 0;
  }
  state[0] += a; state[1] += b; state[2] += c; state[3] += d;
  state[4] += e; state[5] += f; state[6] += g; state[7] += h;
}

const encoder = new TextEncoder();
const hex = Array.from({length:256}, (_, i) => i.toString(16).padStart(2, '0'));
// Synchronous capture hashes an evidence row and a collision receipt on
// most ticks. Keep a fixed buffer for small UTF-8 inputs and the last two
// blocks of longer ones. Three bytes per UTF-16 code unit is an upper bound.
const scratch = new Uint8Array(8192);
const padding = new DataView(scratch.buffer);
const words = new Int32Array(64);
const initial = Int32Array.of(0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
  0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19);
const state = new Int32Array(8);

export function replayDigest(canonicalString) {
  if (typeof canonicalString !== 'string') throw TypeError('Expected canonical replay text.');
  let block, length, start;
  state.set(initial);
  if (canonicalString.length * 3 + 72 <= scratch.length && encoder.encodeInto) {
    length = encoder.encodeInto(canonicalString, scratch).written;
    block = padding;
    start = length - length % 64;
  } else {
    const bytes = encoder.encode(canonicalString);
    length = bytes.length;
    block = new DataView(bytes.buffer, bytes.byteOffset, length);
    scratch.set(bytes.subarray(length - length % 64));
    start = 0;
  }
  const remaining = length % 64;
  for (let offset = 0; offset < length - remaining; offset += 64) compress(state, words, block, offset);

  const end = start + (remaining < 56 ? 64 : 128);
  scratch[start + remaining] = 0x80;
  scratch.fill(0, start + remaining + 1, end - 8);
  padding.setUint32(end - 8, Math.floor(length / 0x20000000));
  padding.setUint32(end - 4, length * 8);
  for (let offset = start; offset < end; offset += 64) compress(state, words, padding, offset);
  let output = '';
  for (let i = 0; i < 8; i++) {
    const n = state[i];
    output += hex[n >>> 24] + hex[(n >>> 16) & 255] + hex[(n >>> 8) & 255] + hex[n & 255];
  }
  scratch.fill(0, 0, end);
  words.fill(0);
  state.fill(0);
  return output;
}
