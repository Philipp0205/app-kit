import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEnv } from './helpers/fake-dom.mjs';

// A positioned parent with an anchor button in it, like the mascot row.
function setup() {
  var env = createEnv();
  env.load('ak-speech-bubble.js');
  var parent = env.document.createElement('div');
  var anchor = env.document.createElement('button');
  anchor.offsetParent = parent;
  anchor.offsetLeft = 10;
  anchor.offsetTop = 4;
  anchor.offsetWidth = 96;
  parent.appendChild(anchor);
  env.body.appendChild(parent);
  return { env: env, parent: parent, anchor: anchor, api: env.window.AppKit.speechBubble };
}

function bubbles(t) {
  return t.parent.querySelectorAll('.ak-speech-bubble');
}

test('speechBubble.show places one polite status bubble beside the anchor', function () {
  var t = setup();
  t.api.show(t.anchor, { text: 'Two requests', label: 'Helper says' });
  var list = bubbles(t);
  assert.equal(list.length, 1);
  assert.equal(list[0].parentNode, t.parent);
  assert.equal(list[0].getAttribute('role'), 'status');
  assert.equal(list[0].getAttribute('aria-live'), 'polite');
  assert.equal(list[0].getAttribute('aria-label'), 'Helper says');
  assert.equal(list[0].textContent, 'Two requests');
  assert.equal(list[0].style.left, '114px');
  assert.equal(list[0].style.top, '4px');
});

test('speechBubble text is set as text, not markup', function () {
  var t = setup();
  t.api.show(t.anchor, { text: '<b>hi</b>' });
  assert.equal(bubbles(t)[0].textContent, '<b>hi</b>');
  assert.equal(bubbles(t)[0].children.length, 0);
});

test('speechBubble: a tap calls onTap, then hides', function () {
  var t = setup();
  var log = [];
  t.api.show(t.anchor, { text: 'hi', onTap: function () { log.push(bubbles(t).length); } });
  bubbles(t)[0].click();
  assert.deepEqual(log, [1], 'onTap runs while the bubble is still there');
  assert.equal(bubbles(t).length, 0);
});

test('speechBubble is reachable with Tab (tabindex 0)', function () {
  var t = setup();
  t.api.show(t.anchor, { text: 'hi' });
  assert.equal(bubbles(t)[0].getAttribute('tabindex'), '0');
});

test('speechBubble: Enter and Space act like a tap, Space prevents scrolling', function () {
  ['Enter', ' '].forEach(function (key) {
    var t = setup();
    var taps = 0;
    var prevented = false;
    t.api.show(t.anchor, { text: 'hi', onTap: function () { taps++; } });
    bubbles(t)[0].dispatch('keydown', { key: key, preventDefault: function () { prevented = true; } });
    assert.equal(taps, 1);
    assert.equal(bubbles(t).length, 0);
    assert.equal(prevented, key === ' ');
  });
});

test('speechBubble: other keys are ignored', function () {
  var t = setup();
  var taps = 0;
  t.api.show(t.anchor, { text: 'hi', onTap: function () { taps++; } });
  ['a', 'Tab', 'Escape', 'ArrowDown'].forEach(function (key) {
    bubbles(t)[0].dispatch('keydown', { key: key, preventDefault: function () {} });
  });
  assert.equal(taps, 0);
  assert.equal(bubbles(t).length, 1);
});

test('speechBubble hides by itself after 6000 ms by default, or after hideAfterMs', function () {
  var t = setup();
  t.api.show(t.anchor, { text: 'hi' });
  assert.equal(t.env.timers[0].ms, 6000);
  t.env.runTimers();
  assert.equal(bubbles(t).length, 0);
  t.api.show(t.anchor, { text: 'again', hideAfterMs: 1500 });
  assert.equal(t.env.timers[0].ms, 1500);
});

test('speechBubble: a new show replaces the old one, and the old timer leaves the new one alone', function () {
  var t = setup();
  t.api.show(t.anchor, { text: 'first' });
  t.api.show(t.anchor, { text: 'second' });
  assert.equal(bubbles(t).length, 1);
  assert.equal(bubbles(t)[0].textContent, 'second');
  t.env.timers.shift().fn();
  assert.equal(bubbles(t).length, 1, 'the first timer is stale');
  t.env.runTimers();
  assert.equal(bubbles(t).length, 0);
});

test('speechBubble.hide and the returned hide remove the bubble; a stale handle does nothing', function () {
  var t = setup();
  t.api.show(t.anchor, { text: 'a' });
  t.api.hide();
  assert.equal(bubbles(t).length, 0);
  var old = t.api.show(t.anchor, { text: 'b' });
  t.api.show(t.anchor, { text: 'c' });
  old.hide();
  assert.equal(bubbles(t).length, 1);
  var handle = t.api.show(t.anchor, { text: 'd' });
  handle.hide();
  assert.equal(bubbles(t).length, 0);
  t.api.hide();
});

test('speechBubble adds only speechBubble to window.AppKit', function () {
  var t = setup();
  assert.deepEqual(Object.keys(t.env.window.AppKit), ['speechBubble']);
  assert.deepEqual(Object.keys(t.api).sort(), ['hide', 'pure', 'show']);
});

test('speechBubble.pure.localDay is the local YYYY-MM-DD', function () {
  var pure = setup().api.pure;
  assert.equal(pure.localDay(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
  assert.equal(pure.localDay(new Date(2026, 11, 13, 0, 1)), '2026-12-13');
});

test('speechBubble.pure.readShown reads today, and junk or an old day is count 0', function () {
  var pure = setup().api.pure;
  var now = new Date(2026, 5, 10, 12);
  var today = JSON.stringify({ day: '2026-06-10', count: 2 });
  assert.deepEqual({ ...pure.readShown(today, now) }, { day: '2026-06-10', count: 2 });
  var zero = { day: '2026-06-10', count: 0 };
  assert.deepEqual({ ...pure.readShown(JSON.stringify({ day: '2026-06-09', count: 3 }), now) }, zero);
  assert.deepEqual({ ...pure.readShown('{not json', now) }, zero);
  assert.deepEqual({ ...pure.readShown(null, now) }, zero);
  assert.deepEqual({ ...pure.readShown('"x"', now) }, zero);
  assert.deepEqual({ ...pure.readShown(JSON.stringify({ day: '2026-06-10', count: 'many' }), now) }, zero);
});

test('speechBubble.pure.canShowToday and nextShown count up to the cap', function () {
  var pure = setup().api.pure;
  var shown = { day: '2026-06-10', count: 0 };
  assert.equal(pure.canShowToday(shown, 3), true);
  shown = JSON.parse(pure.nextShown(shown));
  assert.deepEqual(shown, { day: '2026-06-10', count: 1 });
  shown = JSON.parse(pure.nextShown(JSON.parse(pure.nextShown(shown))));
  assert.equal(shown.count, 3);
  assert.equal(pure.canShowToday(shown, 3), false);
  assert.equal(typeof pure.nextShown(shown), 'string');
});
