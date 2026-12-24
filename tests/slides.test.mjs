import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = (p) => fs.readFileSync(new URL(`../slides/${p}`, import.meta.url), 'utf8');
const decks = ['jaxfne-interactive', 'jnwb-interactive'];
const network = /\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|\bimport\s*\(/;

for (const deck of decks) {
  const html = read(`${deck}/index.html`);
  const js = read(`${deck}/slides.js`);

  test(`${deck}: scripts and styles are local and make no network calls`, () => {
    const assets = [...html.matchAll(/<(?:script|link)\b[^>]*?(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(assets.length >= 4);
    for (const a of assets) assert.doesNotMatch(a, /^(?:https?:)?\/\//);
    for (const source of [js, read('engine/deck.js')]) assert.doesNotMatch(source, network);
  });

  test(`${deck}: every element the script looks up exists`, () => {
    const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
    const used = [...js.matchAll(/(?:\$\("#|onSlide\(")([a-z0-9-]+)"/g)].map((m) => m[1]);
    assert.ok(used.length > 10);
    for (const id of used) assert.ok(ids.has(id), `missing #${id}`);
  });

  test(`${deck}: data.js loads and names the library version and commit`, () => {
    const window = {};
    vm.runInNewContext(read(`${deck}/data.js`), { window });
    const meta = window.DATA.meta;
    assert.match(meta.sha, /^[0-9a-f]{40}$/);
    assert.match(meta[deck.split('-')[0]], /^\d+\.\d+\.\d+/);
  });
}
