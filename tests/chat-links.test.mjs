import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEnv } from './helpers/fake-dom.mjs';

function links() {
  var env = createEnv();
  env.load('ak-chat-links.js');
  return env;
}

function find(text) {
  var out = links().window.AppKit.chatLinks.find(text);
  // Copy out of the vm realm so deepEqual compares plain objects.
  return Array.from(out.map(function (l) { return { start: l.start, end: l.end, url: l.url }; }));
}

function urls(text) {
  return Array.from(find(text).map(function (l) { return l.url; }));
}

test('find: a plain link, with positions that slice back to the url', function () {
  var text = 'see https://example.com/a?b=1 now';
  var found = find(text);
  assert.equal(found.length, 1);
  assert.equal(found[0].url, 'https://example.com/a?b=1');
  assert.equal(text.slice(found[0].start, found[0].end), found[0].url);
});

test('find: several links in order, http and https, no text gives none', function () {
  assert.deepEqual(urls('http://a.io x https://b.io'), ['http://a.io', 'https://b.io']);
  assert.deepEqual(urls(''), []);
  assert.deepEqual(urls(null), []);
  assert.deepEqual(urls('no links here'), []);
});

test('find: trailing punctuation is not part of the link', function () {
  assert.deepEqual(urls('Go to https://example.com.'), ['https://example.com']);
  assert.deepEqual(urls('https://example.com/x, https://example.org/y!?'), ['https://example.com/x', 'https://example.org/y']);
  assert.deepEqual(urls("'https://example.com'"), ['https://example.com']);
  assert.deepEqual(urls('https://example.com/a.b'), ['https://example.com/a.b']);
});

test('find: a closing bracket only stays when the link has its opener', function () {
  assert.deepEqual(urls('(see https://example.com/x)'), ['https://example.com/x']);
  assert.deepEqual(urls('https://en.wikipedia.org/wiki/Foo_(bar)'), ['https://en.wikipedia.org/wiki/Foo_(bar)']);
  assert.deepEqual(urls('[https://example.com/x]'), ['https://example.com/x']);
  assert.deepEqual(urls('(https://en.wikipedia.org/wiki/Foo_(bar)).'), ['https://en.wikipedia.org/wiki/Foo_(bar)']);
});

test('find: only http and https', function () {
  assert.deepEqual(urls('javascript:alert(1)'), []);
  assert.deepEqual(urls('data:text/html,<b>x</b>'), []);
  assert.deepEqual(urls('ftp://example.com'), []);
  assert.deepEqual(urls('click javascript:alert(1) or https://ok.io'), ['https://ok.io']);
});

test('find: a link glued to a word is skipped', function () {
  assert.deepEqual(urls('xhttps://example.com'), []);
  assert.deepEqual(urls('abc_https://example.com'), []);
  assert.deepEqual(urls('(https://example.com'), ['https://example.com']);
});

test('find: the host needs a letter or a digit, and a link ends at an angle bracket or quote', function () {
  assert.deepEqual(urls('https://.'), []);
  assert.deepEqual(urls('https://---'), []);
  assert.deepEqual(urls('<https://example.com>'), ['https://example.com']);
  assert.deepEqual(urls('"https://example.com"'), ['https://example.com']);
});

test('render: text nodes and anchors with safe attributes', function () {
  var env = links();
  var el = env.document.createElement('div');
  env.window.AppKit.chatLinks.render(el, 'hi https://example.com/a. bye');
  assert.equal(el.textContent, 'hi https://example.com/a. bye');
  var anchors = el.querySelectorAll('a');
  assert.equal(anchors.length, 1);
  assert.equal(anchors[0].getAttribute('href'), 'https://example.com/a');
  assert.equal(anchors[0].getAttribute('target'), '_blank');
  assert.equal(anchors[0].getAttribute('rel'), 'noopener noreferrer');
  assert.equal(anchors[0].textContent, 'https://example.com/a');
});

test('render: markup stays text, and a second render replaces the first', function () {
  var env = links();
  var el = env.document.createElement('div');
  var chatLinks = env.window.AppKit.chatLinks;
  chatLinks.render(el, '<b>bold</b> https://example.com');
  assert.equal(el.querySelectorAll('b').length, 0);
  assert.equal(el.textContent, '<b>bold</b> https://example.com');
  chatLinks.render(el, 'plain');
  assert.equal(el.querySelectorAll('a').length, 0);
  assert.equal(el.textContent, 'plain');
});
