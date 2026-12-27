import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';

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

const root = new URL('../', import.meta.url);
const exists = (p) => fs.existsSync(new URL(p, root));
const retired = ['jaxfne', 'jnwb'];

for (const name of retired) {
  test(`slides/${name}: the old URL redirects to a deck that exists`, () => {
    const html = read(`${name}/index.html`);
    const target = html.match(/<meta http-equiv="refresh" content="0; url=([^"]+)">/)?.[1];
    assert.equal(target, `../${name}-interactive/`);
    assert.ok(exists(`slides/${name}-interactive/index.html`));
    assert.ok(html.includes(`<link rel="canonical" href="${target}">`));
    assert.ok(html.includes(`<a href="${target}">`));
    assert.doesNotMatch(html, /<script/);
  });
}

test('cards and registry entries point only at images that exist', () => {
  const window = {};
  vm.runInNewContext(fs.readFileSync(new URL('assets/projects.js', root), 'utf8'), { window });
  const registry = JSON.parse(fs.readFileSync(new URL('labyrinth/registry.fallback.json', root), 'utf8'));
  const images = [
    ...window.PROJECTS.filter((c) => c.image).map((c) => c.image.replace(/^\//, '')),
    ...registry.apps.filter((a) => a.image?.startsWith('../')).map((a) => a.image.slice(3)),
  ];
  assert.ok(images.length > 5);
  for (const image of images) assert.ok(exists(image), `missing ${image}`);
});

test('no tracked file references the removed deck files', () => {
  const removed = /slides\/(?:jaxfne|jnwb)\/(?:pages\b|slides\.pdf|thumb\.png)/;
  const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
  const hits = tracked.filter((f) => /\.(?:html|css|js|mjs|json|md|py)$/.test(f) && exists(f)
    && removed.test(fs.readFileSync(new URL(f, root), 'utf8')));
  assert.deepEqual(hits, []);
  for (const name of retired) assert.deepEqual(fs.readdirSync(new URL(`slides/${name}/`, root)), ['index.html']);
});
