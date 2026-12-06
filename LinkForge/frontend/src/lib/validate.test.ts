import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aliasError, contrastRatio, endOfLocalDayIso, isEmail, isHttpUrl, isPhone, mailtoPayload, normalizeUrl, parseBatch, passwordError, qrColorWarning, telPayload, wifiPayload } from './validate.ts';

test('normalizeUrl adds https only to bare domains', () => {
  assert.equal(normalizeUrl(' example.com/path '), 'https://example.com/path');
  assert.equal(normalizeUrl('localhost:3000'), 'https://localhost:3000');
  assert.equal(normalizeUrl('http://a.io'), 'http://a.io');
  assert.equal(normalizeUrl('mailto:a@b.co'), 'mailto:a@b.co');
  assert.equal(normalizeUrl('hello world'), 'hello world');
});

test('isHttpUrl only accepts http(s) without credentials', () => {
  assert.equal(isHttpUrl('https://example.com'), true);
  assert.equal(isHttpUrl('javascript:alert(1)'), false);
  assert.equal(isHttpUrl('https://u:p@example.com'), false);
  assert.equal(isHttpUrl('example.com'), false);
});

test('alias and password rules mirror the API', () => {
  assert.equal(aliasError(''), null);
  assert.equal(aliasError('my-link_1'), null);
  assert.ok(aliasError('ab'));
  assert.ok(aliasError('has space'));
  assert.ok(aliasError('API'));
  assert.equal(passwordError(''), null);
  assert.ok(passwordError('12345'));
  assert.equal(passwordError('123456'), null);
});

test('email and phone validation', () => {
  assert.equal(isEmail('hi@example.com'), true);
  assert.equal(isEmail('hi@example'), false);
  assert.equal(isPhone('+1 (555) 000-0000'), true);
  assert.equal(isPhone('abc'), false);
  assert.equal(isPhone('123'), false);
  assert.equal(mailtoPayload(' a@b.co '), 'mailto:a@b.co');
  assert.equal(telPayload('+1 (555) 000-0000'), 'tel:+15550000000');
});

test('wifiPayload escapes reserved characters and omits password for open networks', () => {
  assert.equal(wifiPayload('Home;Net', 'pa:ss,"x"\\', 'WPA'), 'WIFI:T:WPA;S:Home\\;Net;P:pa\\:ss\\,\\"x\\"\\\\;;');
  assert.equal(wifiPayload('Cafe', 'ignored', 'nopass'), 'WIFI:T:nopass;S:Cafe;;');
  assert.equal(wifiPayload('Cafe', 'pw', 'WPA', true), 'WIFI:T:WPA;S:Cafe;P:pw;H:true;;');
});

test('QR colour warnings', () => {
  assert.equal(qrColorWarning('#111310', '#ffffff'), null);
  assert.ok(qrColorWarning('#ffffff', '#000000'));
  assert.ok(qrColorWarning('#777777', '#888888'));
  assert.ok(contrastRatio('#000000', '#ffffff') > 20.9);
});

test('parseBatch trims, drops blanks and caps at the limit', () => {
  assert.deepEqual(parseBatch(' a \n\n b;c\r\nd', 3), { values: ['a', 'b', 'c'], truncated: 1 });
});

test('endOfLocalDayIso is in the future for tomorrow and rejects junk', () => {
  const t = new Date(Date.now() + 86_400_000);
  const s = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  assert.ok(new Date(endOfLocalDayIso(s)!).getTime() > Date.now());
  assert.equal(endOfLocalDayIso('nope'), undefined);
});
