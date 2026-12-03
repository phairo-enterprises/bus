import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const output = process.argv[2];
if (process.argv.length !== 3 || !output?.endsWith('.html')) {
  throw new Error('Usage: node scripts/export-world.mjs <new-output-file.html>');
}

const root = new URL('../', import.meta.url);
let html = await readFile(new URL('world/classic.html', root), 'utf8');

// Keep the same script elements, document order and defer timing as the web client.
const assets = [
  ['href', '/plate/plate-touch.css', 'text/css'],
  ['src', '/plate/plate-touch.js', 'text/javascript'],
  ['src', '/plate/plate-pointer.js', 'text/javascript'],
];

for (const [attribute, path, type] of assets) {
  const reference = attribute + '="' + path + '"';
  if (html.split(reference).length !== 2) {
    throw new Error('Expected exactly one reference to ' + path);
  }
  const bytes = await readFile(new URL(path.slice(1), root));
  const embedded = 'data:' + type + ';charset=utf-8;base64,' + bytes.toString('base64');
  html = html.replace(reference, () => attribute + '="' + embedded + '"');
}

await writeFile(resolve(output), html, { flag: 'wx' });
