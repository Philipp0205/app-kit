import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEnv } from './helpers/fake-dom.mjs';

function tick() {
  return new Promise(function (resolve) { setImmediate(resolve); });
}

async function settle() {
  for (var i = 0; i < 6; i++) await tick();
}

function deferred() {
  var d = {};
  d.promise = new Promise(function (resolve, reject) { d.resolve = resolve; d.reject = reject; });
  return d;
}

// A list of rows, each with a content div and an X button.
function setup(options) {
  var o = options || {};
  var env = createEnv({ media: o.reduced ? { '(prefers-reduced-motion: reduce)': true } : {} });
  env.load('ak-swipe-dismiss.js');
  var list = env.document.createElement('ul');
  env.body.appendChild(list);
  var rows = [];
  for (var i = 0; i < (o.count || 3); i++) {
    var row = env.document.createElement('li');
    var content = env.document.createElement('div');
    content.className = 'ak-swipe-content';
    var x = env.document.createElement('button');
    x.className = 'ak-swipe-x';
    row.appendChild(content);
    row.appendChild(x);
    list.appendChild(row);
    rows.push({ row: row, content: content, x: x, calls: 0, ctl: null });
  }
  var t = { env: env, list: list, rows: rows, AppKit: env.window.AppKit, errors: [] };
  t.attach = function (n, onDismiss) {
    var r = rows[n];
    r.ctl = t.AppKit.swipeDismiss(r.row, {
      onDismiss: function () { r.calls += 1; return onDismiss ? onDismiss() : undefined; },
      onError: function (err) { t.errors.push(err); },
      focusFallback: o.fallback
    });
    return r.ctl;
  };
  return t;
}

function ev(extra) {
  var e = { pointerType: 'touch', pointerId: 1, clientX: 200, clientY: 100, target: null, stopped: false, stopPropagation: function () { this.stopped = true; } };
  Object.keys(extra || {}).forEach(function (k) { e[k] = extra[k]; });
  return e;
}

function drag(row, dx, dy) {
  row.dispatch('pointerdown', ev());
  row.dispatch('pointermove', ev({ clientX: 200 + dx, clientY: 100 + (dy || 0) }));
}

function swipeVar(row) {
  return row.style['--ak-swipe'];
}

test('swipeDismiss: onDismiss is required', function () {
  var t = setup();
  assert.throws(function () { t.AppKit.swipeDismiss(t.rows[0].row, {}); }, /onDismiss is required/);
});

test('swipeDismiss: engages only leftwards after 10px', function () {
  var t = setup();
  t.attach(0);
  var row = t.rows[0].row;
  drag(row, -10);
  assert.doesNotMatch(row.className, /ak-swipe-active/);
  row.dispatch('pointerup', ev());
  drag(row, 60);
  assert.doesNotMatch(row.className, /ak-swipe-active/);
  row.dispatch('pointerup', ev());
  drag(row, -11);
  assert.match(row.className, /ak-swipe-active/);
  assert.equal(swipeVar(row), '-11px');
  assert.doesNotMatch(row.className, /ak-swipe-ready/);
  assert.equal(t.rows[0].calls, 0);
});

test('swipeDismiss: the row follows up to max, ready past the threshold', function () {
  var t = setup();
  t.attach(0);
  var row = t.rows[0].row;
  drag(row, -50);
  assert.match(row.className, /ak-swipe-ready/);
  row.dispatch('pointermove', ev({ clientX: 50, clientY: 100 }));
  assert.equal(swipeVar(row), '-72px');
});

test('swipeDismiss: vertical drift cancels before and after engaging', function () {
  var t = setup();
  t.attach(0);
  var row = t.rows[0].row;
  row.dispatch('pointerdown', ev());
  row.dispatch('pointermove', ev({ clientX: 195, clientY: 140 }));
  row.dispatch('pointermove', ev({ clientX: 100, clientY: 100 }));
  assert.doesNotMatch(row.className, /ak-swipe-active/);

  row.dispatch('pointerdown', ev());
  row.dispatch('pointermove', ev({ clientX: 150, clientY: 105 }));
  assert.match(row.className, /ak-swipe-active/);
  row.dispatch('pointermove', ev({ clientX: 150, clientY: 150 }));
  assert.doesNotMatch(row.className, /ak-swipe-active/);
  assert.equal(swipeVar(row), '0px');
  row.dispatch('pointerup', ev());
  t.env.runTimers();
  assert.equal(t.rows[0].calls, 0);
});

test('swipeDismiss: pointercancel restores the row', function () {
  var t = setup();
  t.attach(0);
  var row = t.rows[0].row;
  drag(row, -60);
  row.dispatch('pointercancel', ev());
  assert.doesNotMatch(row.className, /ak-swipe-active|ak-swipe-ready/);
  assert.equal(swipeVar(row), '0px');
});

test('swipeDismiss: a short swipe springs back, a mouse is ignored, a pointerdown on the X is ignored', function () {
  var t = setup();
  t.attach(0);
  var row = t.rows[0].row;
  drag(row, -30);
  row.dispatch('pointerup', ev());
  t.env.runTimers();
  assert.equal(t.rows[0].calls, 0);
  assert.equal(swipeVar(row), '0px');

  row.dispatch('pointerdown', ev({ pointerType: 'mouse' }));
  row.dispatch('pointermove', ev({ pointerType: 'mouse', clientX: 100 }));
  assert.doesNotMatch(row.className, /ak-swipe-active/);

  row.dispatch('pointerdown', ev({ target: t.rows[0].x }));
  row.dispatch('pointermove', ev({ clientX: 100 }));
  assert.doesNotMatch(row.className, /ak-swipe-active/);
});

test('swipeDismiss: commits at >= 40px, leaves, then calls onDismiss and removes the row', async function () {
  var t = setup();
  t.attach(0);
  var row = t.rows[0].row;
  drag(row, -40);
  row.dispatch('pointerup', ev());
  assert.match(row.className, /ak-swipe-leaving/);
  assert.equal(t.rows[0].calls, 0, 'waits for the slide');
  assert.equal(t.env.timers.length, 1);
  assert.equal(t.env.timers[0].ms, 160);
  assert.equal(row.parentNode, t.list);
  t.env.runTimers();
  assert.equal(t.rows[0].calls, 1);
  await settle();
  assert.equal(row.parentNode, null);
});

test('swipeDismiss: a click right after a committed swipe is swallowed', function () {
  var t = setup();
  t.attach(0);
  var row = t.rows[0].row;
  var before = ev();
  row.dispatch('click', before);
  assert.equal(before.stopped, false);
  drag(row, -60);
  row.dispatch('pointerup', ev());
  var after = ev();
  row.dispatch('click', after);
  assert.equal(after.stopped, true);
});

test('swipeDismiss: remove: false keeps the row', async function () {
  var t = setup();
  var r = t.rows[0];
  r.ctl = t.AppKit.swipeDismiss(r.row, { onDismiss: function () {}, remove: false });
  r.ctl.dismiss();
  t.env.runTimers();
  await settle();
  assert.equal(r.row.parentNode, t.list);
});

test('swipeDismiss: a failed onDismiss restores the row and calls onError', async function () {
  var t = setup();
  var gate = deferred();
  t.attach(0, function () { return gate.promise; });
  var row = t.rows[0].row;
  drag(row, -60);
  row.dispatch('pointerup', ev());
  t.env.runTimers();
  assert.match(row.className, /ak-swipe-leaving/);
  var err = new Error('offline');
  gate.reject(err);
  await settle();
  assert.doesNotMatch(row.className, /ak-swipe-leaving/);
  assert.equal(swipeVar(row), '0px');
  assert.equal(row.parentNode, t.list);
  assert.deepEqual(t.errors, [err]);
  // A second try works.
  t.rows[0].ctl.dismiss();
  t.env.runTimers();
  assert.equal(t.rows[0].calls, 2);
});

test('swipeDismiss: a throwing onDismiss is a failure too', async function () {
  var t = setup();
  t.attach(0, function () { throw new Error('boom'); });
  t.rows[0].ctl.dismiss();
  t.env.runTimers();
  await settle();
  assert.equal(t.errors.length, 1);
  assert.equal(t.rows[0].row.parentNode, t.list);
});

test('swipeDismiss: keyboard dismiss focuses the next X', async function () {
  var t = setup();
  t.attach(0);
  t.env.document.activeElement = t.rows[0].x;
  t.rows[0].x.click();
  t.env.runTimers();
  await settle();
  assert.equal(t.rows[1].x.focused, true);
  assert.equal(t.rows[2].x.focused, undefined);
});

test('swipeDismiss: with no next row it focuses the previous X, then the fallback', async function () {
  var t = setup({ count: 2, fallback: '#fb' });
  var fb = t.env.document.createElement('button');
  fb.id = 'fb';
  t.env.body.appendChild(fb);
  t.attach(1);
  t.env.document.activeElement = t.rows[1].x;
  t.rows[1].x.click();
  t.env.runTimers();
  await settle();
  assert.equal(t.rows[0].x.focused, true);

  t.attach(0);
  t.env.document.activeElement = t.rows[0].x;
  t.rows[0].x.click();
  t.env.runTimers();
  await settle();
  assert.equal(fb.focused, true);
});

test('swipeDismiss: a swipe (focus not on the X) does not move focus', async function () {
  var t = setup();
  t.attach(0);
  drag(t.rows[0].row, -60);
  t.rows[0].row.dispatch('pointerup', ev());
  t.env.runTimers();
  await settle();
  assert.equal(t.rows[1].x.focused, undefined);
  assert.equal(t.rows[2].x.focused, undefined);
});

test('swipeDismiss: reduced motion skips the leaving delay', async function () {
  var t = setup({ reduced: true });
  t.attach(0);
  var row = t.rows[0].row;
  drag(row, -60);
  row.dispatch('pointerup', ev());
  assert.equal(t.rows[0].calls, 1);
  assert.equal(t.env.timers.length, 0);
  assert.doesNotMatch(row.className, /ak-swipe-leaving/);
  await settle();
  assert.equal(row.parentNode, null);
});

test('swipeDismiss: destroy removes every listener', function () {
  var t = setup();
  var ctl = t.attach(0);
  var row = t.rows[0].row;
  ctl.destroy();
  ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'click'].forEach(function (type) {
    assert.equal((row.listeners[type] || []).length, 0, type);
  });
  assert.equal((t.rows[0].x.listeners.click || []).length, 0);
  drag(row, -60);
  row.dispatch('pointerup', ev());
  t.env.runTimers();
  assert.equal(t.rows[0].calls, 0);
});

test('swipeDismiss: without opts.content only the inner .ak-swipe-content slides, not the row too', function () {
  var t = setup();
  t.attach(0);
  var r = t.rows[0];
  var rowHas = (' ' + r.row.className + ' ').indexOf(' ak-swipe-content ') >= 0;
  assert.equal(rowHas, false, 'the row itself must not also be the sliding content (double shift)');
  assert.ok((' ' + r.content.className + ' ').indexOf(' ak-swipe-content ') >= 0);
});
