"use strict";

// Host adapter for jsdom/whatwg-url v14.2.0. SpacetimeDB 2.14 supports
// UTF-8 and rejects the TextDecoder ignoreBOM option. Prefix the rare BOM
// case with ASCII NUL so even consecutive BOM code points survive decoding.
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8");

module.exports.utf8Encode = input => encoder.encode(input);
module.exports.utf8DecodeWithoutBOM = bytes => {
  if (bytes[0] !== 0xEF || bytes[1] !== 0xBB || bytes[2] !== 0xBF) {
    return decoder.decode(bytes);
  }
  const prefixed = new Uint8Array(bytes.length + 1);
  prefixed.set(bytes, 1);
  return decoder.decode(prefixed).slice(1);
};
