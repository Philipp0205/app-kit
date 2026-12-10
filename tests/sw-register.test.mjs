import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = fs.readFileSync(path.join(ROOT, 'frontend', 'ak-sw-register.js'), 'utf8');

function emitter() {
  const handlers = {};
  return {
    handlers,
    addEventListener(type, fn) { (handlers[type] = handlers[type] || []).push(fn); },
    fire(type, event) { (handlers[type] || []).slice().forEach((fn) => fn(event || {})); },
  };
}

function fakeWorker(state) {
  const w = emitter();
  w.state = state;
  w.posted = [];
  w.postMessage = (message) => { w.posted.push(message); };
  return w;
}

// Options: supported, controller, waiting, readyState, registerError.
function createEnv(options) {
  const o = options || {};
  const registration = emitter();
  registration.waiting = o.waiting || null;
  registration.installing = null;
  registration.active = null;

  const container = emitter();
  container.controller = o.controller || null;
  container.registered = [];
  container.register = (url, opts) => {
    container.registered.push({ url, scope: opts && opts.scope });
    return o.registerError ? Promise.reject(new Error('nope')) : Promise.resolve(registration);
  };

  const win = emitter();
  const doc = emitter();
  doc.readyState = o.readyState || 'complete';
  doc.visibilityState = 'visible';
  doc.activeElement = null;
  doc.removeEventListener = (type, fn) => {
    const list = doc.handlers[type] || [];
    const at = list.indexOf(fn);
    if (at >= 0) list.splice(at, 1);
  };
  container.removeEventListener = (type, fn) => {
    const list = container.handlers[type] || [];
    const at = list.indexOf(fn);
    if (at >= 0) list.splice(at, 1);
  };
  container.getRegistration = () => Promise.resolve(registration);
  registration.updates = 0;
  registration.update = () => { registration.updates++; return Promise.resolve(); };
  const timers = [];
  const clock = { now: 1000000 };
  const reloads = { count: 0 };
  const sandbox = {
    Promise,
    navigator: o.supported === false ? {} : { serviceWorker: container },
    document: doc,
    location: { reload() { reloads.count++; } },
    addEventListener: win.addEventListener,
    setTimeout(fn, ms) { timers.push({ fn, ms }); return timers.length; },
    clearTimeout(id) { if (timers[id - 1]) timers[id - 1].cleared = true; },
    Date: { now: () => clock.now }
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(SOURCE, sandbox, { filename: 'ak-sw-register.js' });
  return {
    sw: sandbox.AppKit.sw, window: sandbox, registration, container, reloads, win, doc, timers, clock,
    // Fires the retry timers that are due (not cleared).
    runTimers() {
      const run = timers.splice(0, timers.length).filter((t) => !t.cleared);
      run.forEach((t) => t.fn());
    },
    async flush() { for (let i = 0; i < 10; i++) await Promise.resolve(); },
    // A new worker starts installing, as the browser does it.
    startInstall() {
      const worker = fakeWorker('installing');
      registration.installing = worker;
      registration.fire('updatefound');
      return worker;
    },
    finishInstall(worker) {
      worker.state = 'installed';
      registration.installing = null;
      registration.waiting = worker;
      worker.fire('statechange');
    },
  };
}

test('only window.AppKit is added, with sw.register, applyUpdate, autoReload and isTypingTarget', function () {
  const env = createEnv();
  assert.deepEqual(Object.keys(env.window).filter((k) => !['Promise', 'navigator', 'document', 'location', 'addEventListener', 'window', 'setTimeout', 'clearTimeout', 'Date'].includes(k)), ['AppKit']);
  assert.deepEqual(Object.keys(env.sw).sort(), ['applyUpdate', 'autoReload', 'isTypingTarget', 'register']);
});

test('register: unsupported returns null', function () {
  const env = createEnv({ supported: false });
  assert.equal(env.sw.register({}), null);
});

test('register: registers /sw.js with scope / by default', async function () {
  const env = createEnv();
  const registration = await env.sw.register();
  assert.equal(registration, env.registration);
  assert.deepEqual(env.container.registered, [{ url: '/sw.js', scope: '/' }]);
});

test('register: passes url and scope', async function () {
  const env = createEnv();
  await env.sw.register({ url: '/app/sw.js', scope: '/app/' });
  assert.deepEqual(env.container.registered, [{ url: '/app/sw.js', scope: '/app/' }]);
});

test('register: a failing register resolves null and never rejects', async function () {
  const env = createEnv({ registerError: true });
  assert.equal(await env.sw.register({ onUpdate() { throw new Error('unused'); } }), null);
});

test('register: waits for load when the page has not finished loading', async function () {
  const env = createEnv({ readyState: 'loading' });
  const pending = env.sw.register();
  assert.deepEqual(env.container.registered, []);
  env.win.fire('load');
  assert.equal(await pending, env.registration);
  assert.equal(env.container.registered.length, 1);
});

test('onUpdate: not called on the very first install (no controller)', async function () {
  const calls = [];
  const env = createEnv({ controller: null });
  await env.sw.register({ onUpdate: (u) => calls.push(u) });
  env.finishInstall(env.startInstall());
  assert.equal(calls.length, 0);
});

test('onUpdate: not called for a waiting worker without a controller', async function () {
  const calls = [];
  const env = createEnv({ controller: null, waiting: fakeWorker('installed') });
  await env.sw.register({ onUpdate: (u) => calls.push(u) });
  assert.equal(calls.length, 0);
});

test('onUpdate: called at registration when a worker is waiting under a controller', async function () {
  const calls = [];
  const env = createEnv({ controller: {}, waiting: fakeWorker('installed') });
  await env.sw.register({ onUpdate: (u) => calls.push(u) });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].registration, env.registration);
  assert.equal(typeof calls[0].apply, 'function');
});

test('onUpdate: called after updatefound once the installing worker is installed', async function () {
  const calls = [];
  const env = createEnv({ controller: {} });
  await env.sw.register({ onUpdate: (u) => calls.push(u) });
  const worker = env.startInstall();
  assert.equal(calls.length, 0);
  worker.fire('statechange'); // still installing
  assert.equal(calls.length, 0);
  env.finishInstall(worker);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].registration, env.registration);
});

test('onUpdate: at most once per waiting worker', async function () {
  const calls = [];
  const waiting = fakeWorker('installed');
  const env = createEnv({ controller: {}, waiting });
  await env.sw.register({ onUpdate: (u) => calls.push(u) });
  assert.equal(calls.length, 1);
  // The same worker reports again (a second statechange, or a second updatefound).
  env.registration.installing = waiting;
  env.registration.fire('updatefound');
  waiting.fire('statechange');
  waiting.fire('statechange');
  assert.equal(calls.length, 1);
  // A different, newer worker is a new update.
  env.finishInstall(env.startInstall());
  assert.equal(calls.length, 2);
});

test('register without onUpdate does not throw on an update', async function () {
  const env = createEnv({ controller: {}, waiting: fakeWorker('installed') });
  await env.sw.register();
  env.finishInstall(env.startInstall());
});

test('apply posts SKIP_WAITING to the waiting worker and reloads once on controllerchange', async function () {
  const waiting = fakeWorker('installed');
  const env = createEnv({ controller: {}, waiting });
  let update;
  await env.sw.register({ onUpdate: (u) => { update = u; } });
  update.apply();
  assert.deepEqual(waiting.posted.map((m) => m.type), ['SKIP_WAITING']);
  assert.equal(env.reloads.count, 0, 'no reload before the controller changes');
  env.container.fire('controllerchange');
  assert.equal(env.reloads.count, 1);
  env.container.fire('controllerchange');
  env.container.fire('controllerchange');
  assert.equal(env.reloads.count, 1, 'no reload loop');
});

test('apply twice still reloads once', async function () {
  const waiting = fakeWorker('installed');
  const env = createEnv({ controller: {}, waiting });
  let update;
  await env.sw.register({ onUpdate: (u) => { update = u; } });
  update.apply();
  update.apply();
  env.container.fire('controllerchange');
  assert.equal(env.reloads.count, 1);
});

test('applyUpdate(registration) is the same action', function () {
  const waiting = fakeWorker('installed');
  const env = createEnv({ controller: {} });
  env.registration.waiting = waiting;
  env.sw.applyUpdate(env.registration);
  assert.deepEqual(waiting.posted.map((m) => m.type), ['SKIP_WAITING']);
  env.container.fire('controllerchange');
  assert.equal(env.reloads.count, 1);
});

test('applyUpdate with no waiting worker does nothing', function () {
  const env = createEnv({ controller: {} });
  env.sw.applyUpdate(env.registration);
  env.sw.applyUpdate(null);
  env.container.fire('controllerchange');
  assert.equal(env.reloads.count, 0);
});

test('a second load of the script keeps the first AppKit.sw', function () {
  const env = createEnv();
  const first = env.sw;
  vm.runInContext(SOURCE, env.window);
  assert.equal(env.window.AppKit.sw, first);
});

// ---------- autoReload ----------

test('default register is unchanged: no document listener, no timer, no reload', async function () {
  const env = createEnv({ controller: {}, waiting: fakeWorker('installed') });
  await env.sw.register({});
  env.container.fire('controllerchange');
  assert.deepEqual(Object.keys(env.doc.handlers), []);
  assert.equal(env.timers.length, 0);
  assert.equal(env.reloads.count, 0);
});

test('autoReload: the first worker claiming an uncontrolled page is an install, not an update', function () {
  const env = createEnv({ controller: null });
  const auto = env.sw.autoReload({});
  env.container.fire('controllerchange');
  assert.equal(env.reloads.count, 0);
  assert.equal(auto.pending, false);
  env.container.fire('controllerchange'); // a later takeover is an update
  assert.equal(env.reloads.count, 1);
});

test('autoReload: an update reloads once per page load', function () {
  const env = createEnv({ controller: {} });
  const auto = env.sw.autoReload({});
  env.container.fire('controllerchange');
  env.container.fire('controllerchange');
  auto.retry();
  assert.equal(env.reloads.count, 1);
  assert.equal(auto.pending, true);
});

test('autoReload: the guard blocks, then the retry reloads', function () {
  const env = createEnv({ controller: {} });
  let safe = false;
  env.sw.autoReload({ canReload: () => safe, retryMs: 250 });
  env.container.fire('controllerchange');
  assert.equal(env.reloads.count, 0);
  assert.equal(env.timers.length, 1);
  assert.equal(env.timers[0].ms, 250);
  env.runTimers(); // still blocked: looks again
  assert.equal(env.reloads.count, 0);
  assert.equal(env.timers.length, 1);
  safe = true;
  env.runTimers();
  assert.equal(env.reloads.count, 1);
  assert.equal(env.timers.length, 0);
});

test('autoReload: by default typing in a text field blocks the reload', function () {
  const env = createEnv({ controller: {} });
  env.doc.activeElement = { tagName: 'TEXTAREA' };
  env.sw.autoReload({});
  env.container.fire('controllerchange');
  assert.equal(env.reloads.count, 0);
  env.doc.activeElement = { tagName: 'BUTTON' };
  env.runTimers();
  assert.equal(env.reloads.count, 1);
});

test('autoReload: holdReload keeps the reload back until released', function () {
  const env = createEnv({ controller: {} });
  const auto = env.sw.autoReload({});
  const release = auto.holdReload();
  env.container.fire('controllerchange');
  assert.equal(env.reloads.count, 0);
  release();
  assert.equal(env.reloads.count, 1);
  release(); // a second release does nothing
  assert.equal(env.reloads.count, 1);
});

test('autoReload: release without a new build does not reload', function () {
  const env = createEnv({ controller: {} });
  const release = env.sw.autoReload({}).holdReload();
  release();
  assert.equal(env.reloads.count, 0);
});

test('autoReload: checkNow is throttled to checkEveryMs unless forced', async function () {
  const env = createEnv({ controller: {} });
  const auto = env.sw.autoReload({ checkEveryMs: 60000 });
  assert.equal(await auto.checkNow(), false);
  assert.equal(env.registration.updates, 0, 'throttled right after start');
  env.clock.now += 59999;
  await auto.checkNow();
  assert.equal(env.registration.updates, 0);
  env.clock.now += 1;
  await auto.checkNow();
  assert.equal(env.registration.updates, 1);
  await auto.checkNow();
  assert.equal(env.registration.updates, 1, 'throttled again');
  await auto.checkNow({ force: true });
  assert.equal(env.registration.updates, 2);
});

test('autoReload: coming back to the app checks, throttled', async function () {
  const env = createEnv({ controller: {} });
  env.sw.autoReload({});
  env.clock.now += 61000;
  env.doc.visibilityState = 'hidden';
  env.doc.fire('visibilitychange');
  await env.flush();
  assert.equal(env.registration.updates, 0);
  env.doc.visibilityState = 'visible';
  env.doc.fire('visibilitychange');
  await env.flush();
  assert.equal(env.registration.updates, 1);
  env.doc.fire('visibilitychange');
  await env.flush();
  assert.equal(env.registration.updates, 1);
});

test('autoReload: checkNow resolves true when a new build installs and activates', async function () {
  const env = createEnv({ controller: {} });
  const auto = env.sw.autoReload({});
  const worker = fakeWorker('installing');
  env.registration.update = () => {
    env.registration.installing = worker;
    return Promise.resolve();
  };
  const result = auto.checkNow({ force: true });
  await env.flush();
  worker.state = 'installed';
  env.registration.installing = null;
  env.registration.waiting = worker;
  worker.fire('statechange');
  assert.deepEqual(worker.posted.map((m) => m.type), ['SKIP_WAITING'], 'a kit worker is asked to take over');
  worker.state = 'activated';
  worker.fire('statechange');
  assert.equal(await result, true);
});

test('autoReload: checkNow resolves false for a failed build, a dead connection and an error', async function () {
  let env = createEnv({ controller: {} });
  let auto = env.sw.autoReload({});
  const worker = fakeWorker('installing');
  env.registration.update = () => { env.registration.installing = worker; return Promise.resolve(); };
  let result = auto.checkNow({ force: true });
  await env.flush();
  worker.state = 'redundant';
  worker.fire('statechange');
  assert.equal(await result, false);

  env = createEnv({ controller: {} });
  auto = env.sw.autoReload({ waitMs: 5000 });
  env.registration.update = () => new Promise(() => {});
  result = auto.checkNow({ force: true });
  await env.flush();
  assert.ok(env.timers.some((t) => t.ms === 5000));
  env.runTimers();
  assert.equal(await result, false);

  env = createEnv({ controller: {} });
  auto = env.sw.autoReload({});
  env.registration.update = () => Promise.reject(new Error('offline'));
  assert.equal(await auto.checkNow({ force: true }), false);
});

test('autoReload: a waiting worker is told to take over only when canReload allows', async function () {
  const waiting = fakeWorker('installed');
  const env = createEnv({ controller: {}, waiting });
  const seen = [];
  let safe = false;
  env.sw.autoReload({ canReload: () => safe, onWaiting: (r) => seen.push(r) });
  await env.flush();
  assert.deepEqual(seen, [env.registration]);
  assert.equal(waiting.posted.length, 0);
  safe = true;
  env.runTimers();
  assert.deepEqual(waiting.posted.map((m) => m.type), ['SKIP_WAITING']);
  env.runTimers();
  assert.equal(waiting.posted.length, 1, 'asked once');
  env.container.fire('controllerchange');
  assert.equal(env.reloads.count, 1);
});

test('autoReload: a worker that skips waiting by itself still reloads the page once', async function () {
  const env = createEnv({ controller: {} });
  env.sw.autoReload({});
  await env.flush();
  env.finishInstall(env.startInstall()); // a hangry-style worker would activate right away
  env.container.fire('controllerchange');
  env.container.fire('controllerchange');
  assert.equal(env.reloads.count, 1);
});

test('autoReload: stop removes the listeners', function () {
  const env = createEnv({ controller: {} });
  const auto = env.sw.autoReload({});
  auto.stop();
  assert.equal(env.container.handlers.controllerchange.length, 0);
  assert.equal(env.doc.handlers.visibilitychange.length, 0);
  env.container.fire('controllerchange');
  assert.equal(env.reloads.count, 0);
});

test('autoReload: without service worker support it is inert', async function () {
  const env = createEnv({ supported: false });
  const auto = env.sw.autoReload({});
  assert.equal(await auto.checkNow(), false);
  auto.holdReload()();
  auto.stop();
});

test('isTypingTarget: textarea, text-like inputs and contenteditable', function () {
  const { isTypingTarget } = createEnv().sw;
  assert.equal(isTypingTarget(null), false);
  assert.equal(isTypingTarget({ tagName: 'TEXTAREA' }), true);
  assert.equal(isTypingTarget({ tagName: 'INPUT' }), true);
  assert.equal(isTypingTarget({ tagName: 'INPUT', type: 'search' }), true);
  assert.equal(isTypingTarget({ tagName: 'INPUT', type: 'checkbox' }), false);
  assert.equal(isTypingTarget({ tagName: 'INPUT', type: 'submit' }), false);
  assert.equal(isTypingTarget({ tagName: 'DIV', isContentEditable: true }), true);
  assert.equal(isTypingTarget({ tagName: 'DIV' }), false);
});
