import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEnv } from './helpers/fake-dom.mjs';

function tick() {
  return new Promise(function (resolve) { setImmediate(resolve); });
}

// Objects made inside the vm sandbox have another Object prototype, so compare plain copies.
function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

function offlineEnv() {
  var env = createEnv();
  env.load('ak-offline.js');
  env.load('ak-offline-status.js');
  return env;
}

function rec(path) {
  return { method: 'PUT', path: path, body: {} };
}

/** An outbox over a memory store whose send() answers from a script and remembers what it was given. */
function make(env, statuses, extra) {
  var kit = env.window.AppKit;
  var sent = [];
  var log = { conflicts: [], drained: [] };
  var net = kit.offline.createNet();
  var options = {
    store: kit.offline.memoryStore(),
    net: net,
    send: function (r) {
      sent.push({ path: r.path, key: r.key });
      return Promise.resolve(statuses.length ? statuses.shift() : 200);
    },
    onConflict: function (r) { log.conflicts.push(r.path); },
    onDrained: function (n) { log.drained.push(n); }
  };
  Object.keys(extra || {}).forEach(function (k) { options[k] = extra[k]; });
  return { box: kit.offline.outbox(options), sent: sent, net: net, log: log };
}

test('offline: classify maps statuses and delayFor backs off and repeats the last delay', function () {
  var pure = offlineEnv().window.AppKit.offline.pure;
  [200, 201, 204].forEach(function (s) { assert.equal(pure.classify(s), 'done', String(s)); });
  [0, 401, 408, 429, 500, 503].forEach(function (s) { assert.equal(pure.classify(s), 'retry', String(s)); });
  [400, 403, 404, 409, 422].forEach(function (s) { assert.equal(pure.classify(s), 'conflict', String(s)); });
  assert.deepEqual([1, 2, 3, 9].map(function (n) { return pure.delayFor(n); }), [5000, 15000, 60000, 60000]);
  assert.equal(pure.delayFor(1, [10, 20]), 10);
  assert.equal(pure.nextSeq([]), 1);
  assert.equal(pure.nextSeq([{ seq: 4 }, { seq: 2 }]), 5);
});

test('offline: the memory store keeps numeric keys in order and returns copies', async function () {
  var store = offlineEnv().window.AppKit.offline.memoryStore();
  await store.put('s', 10, { n: 'ten' });
  await store.put('s', 2, { n: 'two' });
  assert.deepEqual(plain(await store.all('s')).map(function (row) { return row.key; }), [2, 10]);
  assert.equal((await store.get('s', 2)).n, 'two');
  assert.equal(await store.get('s', 99), null);
  await store.del('s', 2);
  assert.equal((await store.all('s')).length, 1);
  await store.clear();
  assert.deepEqual(plain(await store.all('s')), []);
});

test('offline: without IndexedDB the store resolves to null and [] instead of throwing', async function () {
  var store = offlineEnv().window.AppKit.offline.store('none', ['a']);
  assert.equal(await store.get('a', 'k'), null);
  assert.equal(await store.put('a', 'k', 1), null);
  assert.deepEqual(plain(await store.all('a')), []);
});

test('offline: records keep their order, each with its own idempotency key', async function () {
  var t = make(offlineEnv(), []);
  await Promise.all([t.box.add(rec('/a')), t.box.add(rec('/b')), t.box.add(rec('/c'))]);
  var list = plain(await t.box.list());
  assert.deepEqual(list.map(function (r) { return [r.seq, r.path, r.tries]; }), [[1, '/a', 0], [2, '/b', 0], [3, '/c', 0]]);
  assert.equal(new Set(list.map(function (r) { return r.key; })).size, 3);
  var result = await t.box.drain();
  assert.deepEqual(t.sent.map(function (s) { return s.path; }), ['/a', '/b', '/c']);
  assert.deepEqual(plain(result), { sent: 3, conflicts: 0, left: 0 });
});

test('offline: a retry keeps the same key, counts a try and stops the queue', async function () {
  var env = offlineEnv();
  var t = make(env, [0, 200, 200]);
  await t.box.add(rec('/a'));
  await t.box.add(rec('/b'));
  var first = await t.box.drain();
  assert.deepEqual(plain(first), { sent: 0, conflicts: 0, left: 2 });
  assert.deepEqual(t.sent.map(function (s) { return s.path; }), ['/a'], 'the queue stops at the failed record');
  assert.deepEqual(env.timers.map(function (x) { return x.ms; }), [5000]);
  assert.equal((await t.box.list())[0].tries, 1);
  var again = await t.box.drain();
  assert.deepEqual(plain(again), { sent: 2, conflicts: 0, left: 0 });
  assert.equal(t.sent[1].key, t.sent[0].key, 'the retry sends the same idempotency key');
  assert.deepEqual(t.sent.map(function (s) { return s.path; }), ['/a', '/a', '/b']);
  assert.deepEqual(t.log.drained, [2]);
});

test('offline: delays grow 5 s, 15 s, 60 s with each failed try', async function () {
  var env = offlineEnv();
  var t = make(env, [500, 503, 0, 0]);
  await t.box.add(rec('/a'));
  for (var i = 0; i < 4; i++) await t.box.drain();
  assert.deepEqual(env.timers.map(function (x) { return x.ms; }), [5000, 15000, 60000, 60000]);
});

test('offline: a conflict drops the record, calls onConflict and goes on', async function () {
  var t = make(offlineEnv(), [409, 200]);
  await t.box.add(rec('/a'));
  await t.box.add(rec('/b'));
  var result = await t.box.drain();
  assert.deepEqual(plain(result), { sent: 1, conflicts: 1, left: 0 });
  assert.deepEqual(t.sent.map(function (s) { return s.path; }), ['/a', '/b']);
  assert.deepEqual(t.log.conflicts, ['/a']);
  assert.deepEqual(t.log.drained, [2]);
});

test('offline: a custom classify decides what is a conflict', async function () {
  var t = make(offlineEnv(), [418], { classify: function (s) { return s === 418 ? 'conflict' : 'done'; } });
  await t.box.add(rec('/a'));
  assert.equal((await t.box.drain()).conflicts, 1);
  assert.deepEqual(t.log.conflicts, ['/a']);
});

test('offline: only one drain runs at a time', async function () {
  var env = offlineEnv();
  var kit = env.window.AppKit;
  var release = function () {};
  var calls = 0;
  var box = kit.offline.outbox({
    store: kit.offline.memoryStore(),
    net: kit.offline.createNet(),
    send: function () { calls++; return new Promise(function (resolve) { release = resolve; }); }
  });
  await box.add(rec('/a'));
  var one = box.drain();
  var two = box.drain();
  assert.equal(one, two, 'a second call returns the running drain');
  await tick();
  release(200);
  await one;
  assert.equal(calls, 1);
  assert.equal(await box.count(), 0);
});

test('offline: nothing is sent while the net is offline, and the queue stays', async function () {
  var t = make(offlineEnv(), []);
  await t.box.add(rec('/a'));
  t.net.markOffline();
  assert.deepEqual(plain(await t.box.drain()), { sent: 0, conflicts: 0, left: 1 });
  assert.equal(t.sent.length, 0);
  t.net.markOnline();
  assert.equal((await t.box.drain()).sent, 1);
});

test('offline: the net tells its listeners only when the state changes', function () {
  var net = offlineEnv().window.AppKit.offline.createNet();
  var seen = [];
  var off = net.on(function (value) { seen.push(value); });
  net.markOffline();
  net.markOffline();
  net.markOnline();
  off();
  net.markOffline();
  assert.deepEqual(seen, [true, false]);
});

test('offline: the outbox tells its listeners the count after every add and delete', async function () {
  var t = make(offlineEnv(), []);
  var counts = [];
  t.box.on(function (n) { counts.push(n); });
  await t.box.add(rec('/a'));
  await t.box.add(rec('/b'));
  await t.box.drain();
  assert.deepEqual(counts, [1, 2, 1, 0]);
});

test('offline status: the text joins offline and pending, shows synced, and hides otherwise', function () {
  var status = offlineEnv().window.AppKit.offlineStatus;
  var textFor = status.pure.textFor;
  var copy = status.COPY;
  assert.equal(textFor({ offline: true, count: 0, synced: false }, copy), 'Offline');
  assert.equal(textFor({ offline: false, count: 1, synced: false }, copy), '1 change waiting to sync');
  assert.equal(textFor({ offline: true, count: 2, synced: false }, copy), 'Offline \u00b7 2 changes waiting to sync');
  assert.equal(textFor({ offline: false, count: 0, synced: true }, copy), 'All changes synced');
  assert.equal(textFor({ offline: false, count: 0, synced: false }, copy), '');
});

function mountPill(env, t, extra) {
  var options = { outbox: t.box, net: t.net };
  Object.keys(extra || {}).forEach(function (k) { options[k] = extra[k]; });
  return env.window.AppKit.offlineStatus.mount(options);
}

function pillOf(env) {
  return env.document.querySelector('[data-offline-pill]');
}

test('offline status: the pill is hidden while online with nothing pending', async function () {
  var env = offlineEnv();
  mountPill(env, make(env, []));
  await tick();
  var pill = pillOf(env);
  assert.ok(pill, 'the pill is on the page');
  assert.equal(pill.hidden, true);
  assert.equal(pill.textContent, '');
  assert.equal(pill.getAttribute('data-pending-count'), '0');
  assert.equal(pill.getAttribute('role'), 'status');
  assert.equal(pill.getAttribute('aria-live'), 'polite');
  assert.equal(pill.getAttribute('class'), 'ak-offline-pill');
});

test('offline status: it shows Offline while the net is offline and hides when it is back', async function () {
  var env = offlineEnv();
  var t = make(env, []);
  mountPill(env, t);
  await tick();
  t.net.markOffline();
  var pill = pillOf(env);
  assert.equal(pill.hidden, false);
  assert.equal(pill.textContent, 'Offline');
  assert.equal(pill.getAttribute('data-state'), 'offline');
  t.net.markOnline();
  assert.equal(pill.hidden, true);
});

test('offline status: it shows the pending count and data-pending-count', async function () {
  var env = offlineEnv();
  var t = make(env, []);
  mountPill(env, t);
  await t.box.add(rec('/a'));
  var pill = pillOf(env);
  assert.equal(pill.hidden, false);
  assert.equal(pill.textContent, '1 change waiting to sync');
  assert.equal(pill.getAttribute('data-pending-count'), '1');
  await t.box.add(rec('/b'));
  assert.equal(pill.textContent, '2 changes waiting to sync');
  assert.equal(pill.getAttribute('data-pending-count'), '2');
  t.net.markOffline();
  assert.equal(pill.textContent, 'Offline \u00b7 2 changes waiting to sync');
});

test('offline status: it counts records that were already queued when it mounted', async function () {
  var env = offlineEnv();
  var t = make(env, []);
  await t.box.add(rec('/a'));
  mountPill(env, t);
  await tick();
  assert.equal(pillOf(env).textContent, '1 change waiting to sync');
});

test('offline status: after a drain it says synced for a moment, then hides', async function () {
  var env = offlineEnv();
  var t = make(env, []);
  mountPill(env, t, { syncedMs: 1234 });
  await t.box.add(rec('/a'));
  await t.box.drain();
  var pill = pillOf(env);
  assert.equal(pill.hidden, false);
  assert.equal(pill.textContent, 'All changes synced');
  assert.equal(pill.getAttribute('data-state'), 'synced');
  assert.equal(pill.getAttribute('data-pending-count'), '0');
  assert.deepEqual(env.timers.map(function (x) { return x.ms; }), [1234]);
  env.runTimers();
  assert.equal(pill.hidden, true);
  assert.equal(pill.textContent, '');
});

test('offline status: copy overrides replace only the strings given', async function () {
  var env = offlineEnv();
  var t = make(env, []);
  mountPill(env, t, {
    copy: { offline: 'Sin conexion', pending: function (n) { return n + ' pendientes'; }, join: ' / ' }
  });
  await t.box.add(rec('/a'));
  var pill = pillOf(env);
  assert.equal(pill.textContent, '1 pendientes');
  t.net.markOffline();
  assert.equal(pill.textContent, 'Sin conexion / 1 pendientes');
  t.net.markOnline();
  await t.box.drain();
  assert.equal(pill.textContent, 'All changes synced', 'the synced text is still the default');
});

test('offline status: destroy removes the pill and stops listening', async function () {
  var env = offlineEnv();
  var t = make(env, []);
  var status = mountPill(env, t);
  await tick();
  var pill = pillOf(env);
  status.destroy();
  assert.equal(pillOf(env), null);
  assert.equal(pill.parentNode, null);
  t.net.markOffline();
  await t.box.add(rec('/a'));
  assert.equal(pill.textContent, '', 'a destroyed pill is no longer updated');
});
