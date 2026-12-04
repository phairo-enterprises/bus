import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const panel = '/plate/fgpt-panel.js';
const read = path => readFile(new URL(path.slice(1), root));

test('both courtyard titles resolve the optional arena module without requesting it at startup', async () => {
  const manifest = JSON.parse(await read('/map-stream-manifest.json'));
  const ui = (await read('/plate/plate-ui.js')).toString();
  assert.ok(/\bid\s*:\s*['"]fgpt['"][^}]+\brun\s*:\s*openFgpt\b/.test(ui), 'Apps registration');
  assert.match(ui, /\bimport\s*\(\s*['"]\.\/fgpt-panel\.js['"]\s*\)/, 'on-demand module import');
  assert.doesNotMatch(ui, /(?:\bfrom\s*|\bimport\s*)['"]\.\/fgpt-panel\.js['"]/, 'eager module import');
  assert.equal(manifest.startup.includes(panel), false, 'offline startup queue');

  const bytes = await read(panel);
  const digest = createHash('sha256').update(bytes).digest();
  assert.equal(manifest.files[panel]?.integrity, 'sha256-' + digest.toString('base64'));
  assert.equal(manifest.files[panel].bytes, bytes.length);
  for (const title of ['/index.html', '/plate/index.html']) {
    const html = (await read(title)).toString();
    const map = html.match(/<script\b[^>]*type="importmap"[^>]*>([\s\S]*?)<\/script>/);
    assert.ok(map, title + ' import map');
    assert.equal(JSON.parse(map[1]).imports[panel], panel + '?asset=' + digest.toString('hex'), title);
    assert.doesNotMatch(html, /<(?:script|link)\b[^>]*(?:src|href)=["'][^"']*\/fgpt-panel\.js\b/);
  }
});
