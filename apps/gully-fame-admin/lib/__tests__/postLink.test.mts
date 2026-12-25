/**
 * The link button of a post: admins must see the same button as people in the app, and where it
 * really leads.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { linkHost, parsePostLink } = await import('../postLink.ts');

test('shows the button as people see it in the app', () => {
  const url = 'https://example.com/shows?id=5';
  assert.deepEqual(parsePostLink({ label: 'Book a show', url }), { label: 'Book a show', url });
  assert.deepEqual(parsePostLink({ label: '', url }), { label: 'Visit link', url });
  assert.equal(parsePostLink({ label: 'x'.repeat(500), url })?.label.length, 30);
});

test('anything but a web address is no link: it could run code in the panel', () => {
  const bad = [undefined, null, {}, 'https://example.com', { url: 5 }, { url: '' }, { url: 'javascript:alert(1)' }, { url: ' https://example.com' }];
  for (const raw of bad) assert.equal(parsePostLink(raw), null, JSON.stringify(raw));
});

test('names the website a link really opens', () => {
  assert.equal(linkHost('https://www.example.com/a?b=c'), 'example.com');
  assert.equal(linkHost('https://gullyfame.com@shop.example/login'), 'shop.example');
  assert.equal(linkHost('https://gullyfame.com.shop.example'), 'gullyfame.com.shop.example');
  // A look-alike written with another alphabet is easy to spot.
  assert.match(linkHost('https://gullyf\u0430me.com'), /^xn--/);
  assert.equal(linkHost('https://['), 'https://[');
});
