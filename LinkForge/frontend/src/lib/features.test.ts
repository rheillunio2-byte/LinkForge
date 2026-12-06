import { test } from 'node:test';
import assert from 'node:assert/strict';
import { qrSvg, isSafeLogo, type Matrix } from './qrStyle.ts';
import { mergeSaved, parseBackup, serializeBackup } from './backup.ts';
import type { Saved } from './saved.ts';

const size = 25;
const checker: Matrix = { size, get: (r, c) => ((r * 7 + c * 3) % 2 === 0 ? 1 : 0) };
const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const count = (s: string, re: RegExp) => (s.match(re) || []).length;

test('qrSvg draws three eyes, a background and the right dot shape', () => {
  const sq = qrSvg(checker, { fg: '#111111', bg: '#ffffff', margin: 2 });
  assert.match(sq, /viewBox="0 0 29 29"/);
  assert.equal(count(sq, /stroke-width="1"/g), 3);
  assert.ok(!sq.includes('<circle'));
  const dots = qrSvg(checker, { fg: '#111111', bg: '#ffffff', margin: 2, dots: 'Dots', eyes: 'Circle' });
  assert.ok(count(dots, /<circle/g) > 50);
  assert.ok(!dots.includes('crispEdges'));
});

test('data modules never overlap the finder patterns', () => {
  const full: Matrix = { size, get: () => 1 };
  const svg = qrSvg(full, { fg: '#000000', bg: '#ffffff', margin: 0 });
  // 25*25 modules minus 3 finder blocks of 49 = 478 data rects, plus the background and 6 eye rects
  assert.equal(count(svg, /<rect/g), 625 - 147 + 1 + 6);
});

test('logo clears the centre and unsafe logos are ignored', () => {
  const full: Matrix = { size, get: () => 1 };
  const plain = count(qrSvg(full, { fg: '#000000', bg: '#ffffff', margin: 0 }), /<rect/g);
  const withLogo = qrSvg(full, { fg: '#000000', bg: '#ffffff', margin: 0, logo: PNG, logoSize: 20 });
  assert.ok(withLogo.includes('<image'));
  assert.ok(count(withLogo, /<rect/g) < plain);
  const evil = qrSvg(full, { fg: '#000000', bg: '#ffffff', margin: 0, logo: 'data:image/svg+xml;base64,PHN2Zz4=' });
  assert.ok(!evil.includes('<image'));
  assert.equal(isSafeLogo('javascript:alert(1)'), false);
  assert.equal(isSafeLogo('data:image/png;base64,AAAA" onload="x'), false);
});

test('colours are validated before reaching the SVG', () => {
  const svg = qrSvg(checker, { fg: 'red" onload="x', bg: '#fff', margin: 1 });
  assert.ok(!svg.includes('onload'));
});

const item = (over: Partial<Saved> = {}): Saved => ({ id: 'a1', name: 'QR · x', kind: 'QR', value: 'https://x.test', date: '2026-01-01T00:00:00.000Z', favorite: false, ...over });

test('backup round-trips', () => {
  const items = [item({ options: { fg: '#111111', dots: 'Dots', logo: PNG, logoSize: 18 } }), item({ id: 'b2', kind: 'Barcode', value: '12345', options: { format: 'CODE128', height: 100 } })];
  const parsed = parseBackup(serializeBackup(items));
  assert.ok('items' in parsed);
  if ('items' in parsed) {
    assert.equal(parsed.items.length, 2);
    assert.equal(parsed.items[0].options?.dots, 'Dots');
    assert.equal(parsed.skipped, 0);
  }
});

test('importer rejects bad files and sanitises items', () => {
  assert.ok('error' in parseBackup('not json'));
  assert.ok('error' in parseBackup(JSON.stringify({ app: 'Other', items: [] })));
  assert.ok('error' in parseBackup(JSON.stringify({ app: 'LinkForge', version: 99, items: [] })));
  const dirty = parseBackup(JSON.stringify({ app: 'LinkForge', version: 1, items: [
    { id: '<script>', kind: 'QR', value: 'ok', options: { fg: 'url(x)', dots: 'Evil', logo: 'http://evil/x.png', margin: 999, level: 'H' } },
    { kind: 'Nope', value: 'x' },
    { kind: 'QR', value: '' },
    null,
  ] }));
  assert.ok('items' in dirty);
  if ('items' in dirty) {
    assert.equal(dirty.items.length, 1);
    assert.equal(dirty.skipped, 3);
    assert.notEqual(dirty.items[0].id, '<script>');
    assert.deepEqual(dirty.items[0].options, { level: 'H' });
  }
});

test('merge skips duplicates by id or by kind+value', () => {
  const existing = [item()];
  const { merged, added } = mergeSaved(existing, [item(), item({ id: 'z9' }), item({ id: 'c3', value: 'new', date: '2026-06-01T00:00:00.000Z' })]);
  assert.equal(added, 1);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].value, 'new');
});
