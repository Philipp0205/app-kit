import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUSH = fs.readFileSync(path.join(ROOT, 'frontend', 'ak-sw-push.js'), 'utf8');
const SW = fs.readFileSync(path.join(ROOT, 'frontend', 'ak-sw.js'), 'utf8');
const BASE = 'https://app.test';

function note(data, log) {
  return { data, closed: false, close() { this.closed = true; if (log) log.push(data); } };
}

function createWorker() {
  const w = {
    listeners: {}, shown: [], delivered: [], badges: [], delays: [], fetches: [],
    windows: [], opened: [], getFilters: [],
    showFails: false, fetchPlan: [], getFails: false
  };
  const sandbox = {
    URL, Promise, JSON, Object, Error, Map, Set, TypeError, Request, Response,
    location: { origin: BASE },
    addEventListener(type, fn) { (w.listeners[type] = w.listeners[type] || []).push(fn); },
    setTimeout(fn, ms) { w.delays.push(ms); fn(); return 1; },
    fetch(url, init) {
      w.fetches.push({ url, init });
      const step = w.fetchPlan.shift();
      if (step === 'throw') return Promise.reject(new TypeError('offline'));
      return Promise.resolve({ status: step === undefined ? 200 : step });
    },
    navigator: {
      setAppBadge(n) { w.badges.push(n); return Promise.resolve(); },
      clearAppBadge() { w.badges.push(0); return Promise.resolve(); }
    },
    registration: {
      showNotification(title, options) {
        if (w.showFails) return Promise.reject(new Error('denied'));
        w.shown.push({ title, options });
        w.delivered.push(note(options.data));
        return Promise.resolve();
      },
      getNotifications(filter) {
        w.getFilters.push(filter);
        if (w.getFails) return Promise.reject(new Error('no'));
        const live = w.delivered.filter((n) => !n.closed);
        return Promise.resolve(filter && filter.tag ? live.filter((n) => n.data.tag === filter.tag) : live);
      }
    },
    clients: {
      matchAll() { return Promise.resolve(w.windows); },
      openWindow(url) { w.opened.push(url); return Promise.resolve(); }
    }
  };
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  w.sandbox = sandbox;
  w.load = (code) => vm.runInContext(code, sandbox);
  w.push = (payload, raw) => {
    let waited;
    const event = {
      data: raw === undefined && payload === undefined ? null : { json() { if (raw) throw new SyntaxError('bad'); return payload; } },
      waitUntil(p) { waited = p; }
    };
    w.listeners.push.forEach((fn) => fn(event));
    return waited;
  };
  w.click = (notification) => {
    let waited;
    const event = { notification, waitUntil(p) { waited = p; } };
    w.listeners.notificationclick.forEach((fn) => fn(event));
    return waited;
  };
  return w;
}

function start(options) {
  const w = createWorker();
  w.load(PUSH);
  w.sandbox.AppKitSW.push(options);
  return w;
}

const FALLBACK = { title: 'App', body: 'Fallback body', url: '/home', tag: 'app' };

test('adds only AppKitSW.push and registers listeners when called', () => {
  const w = createWorker();
  w.load(PUSH);
  assert.deepEqual(Object.keys(w.sandbox.AppKitSW), ['push']);
  assert.equal(w.listeners.push, undefined);
  w.sandbox.AppKitSW.push({ fallback: FALLBACK });
  assert.equal(w.listeners.push.length, 1);
  assert.equal(w.listeners.notificationclick.length, 1);
});

test('coexists with AppKitSW.setup', () => {
  const w = createWorker();
  Object.assign(w.sandbox, { caches: {}, skipWaiting() {}, clients: { ...w.sandbox.clients, claim() {} } });
  w.load(SW);
  w.load(PUSH);
  assert.equal(typeof w.sandbox.AppKitSW.setup, 'function');
  assert.equal(typeof w.sandbox.AppKitSW.push, 'function');
});

test('push shows the payload with icon, badge, tag and renotify, and syncs the badge', async () => {
  const w = start({ fallback: FALLBACK, icon: '/i.png', badge: '/b.png', renotify: true });
  await w.push({ title: 'Hi', body: 'There', url: '/chat/1', tag: 'chat-1' });
  assert.equal(w.shown.length, 1);
  assert.equal(w.shown[0].title, 'Hi');
  assert.deepEqual({ ...w.shown[0].options, data: { ...w.shown[0].options.data } }, {
    body: 'There', data: { url: '/chat/1', tag: 'chat-1' }, icon: '/i.png', badge: '/b.png', tag: 'chat-1', renotify: true
  });
  assert.deepEqual(w.badges, [1]);
});

test('push falls back for a missing payload, bad JSON and missing fields', async () => {
  const w = start({ fallback: FALLBACK });
  await w.push(undefined);
  await w.push(null, 'raw');
  await w.push({ body: 'only body' });
  assert.equal(w.shown[0].title, 'App');
  assert.equal(w.shown[0].options.body, 'Fallback body');
  assert.equal(w.shown[1].options.data.url, '/home');
  assert.equal(w.shown[2].options.body, 'only body');
  assert.equal(w.shown[2].title, 'App');
  assert.equal('renotify' in w.shown[0].options, false, 'renotify is opt-in');
});

test('push closes delivered notifications with the same tag first', async () => {
  const w = start({ fallback: FALLBACK });
  const old = note({ url: '/x', tag: 'chat-1' });
  const other = note({ url: '/y', tag: 'chat-2' });
  w.delivered.push(old, other);
  await w.push({ title: 'T', tag: 'chat-1' });
  assert.equal(old.closed, true);
  assert.equal(other.closed, false);
  assert.deepEqual(w.badges, [2]);
});

test('ack: posts { id } and retries 1s, 3s, 9s on network error and 5xx', async () => {
  const w = start({ fallback: FALLBACK, ackUrl: '/api/push/ack' });
  w.fetchPlan = ['throw', 503, 500, 200];
  await w.push({ title: 'T', id: 'd1' });
  assert.equal(w.fetches.length, 4);
  assert.deepEqual(w.delays, [1000, 3000, 9000]);
  assert.equal(w.fetches[0].url, '/api/push/ack');
  assert.equal(w.fetches[0].init.method, 'POST');
  assert.equal(w.fetches[0].init.body, JSON.stringify({ id: 'd1' }));
});

test('ack: gives up after the last delay, never rejects, never retries a 4xx', async () => {
  const w = start({ fallback: FALLBACK, ackUrl: '/ack' });
  w.fetchPlan = [500, 500, 500, 500, 500];
  await w.push({ title: 'T', id: 'd1' });
  assert.equal(w.fetches.length, 4);
  w.fetches.length = 0;
  w.fetchPlan = [404];
  await w.push({ title: 'T', id: 'd2' });
  assert.equal(w.fetches.length, 1);
});

test('ack: skipped without ackUrl or id, and after a failed show', async () => {
  const noUrl = start({ fallback: FALLBACK });
  await noUrl.push({ title: 'T', id: 'd1' });
  assert.equal(noUrl.fetches.length, 0);
  const noId = start({ fallback: FALLBACK, ackUrl: '/ack' });
  await noId.push({ title: 'T' });
  assert.equal(noId.fetches.length, 0);
  const failing = start({ fallback: FALLBACK, ackUrl: '/ack' });
  failing.showFails = true;
  await assert.rejects(failing.push({ title: 'T', id: 'd1' }));
  assert.equal(failing.fetches.length, 0);
});

test('a failing getNotifications does not stop the push', async () => {
  const w = start({ fallback: FALLBACK });
  w.getFails = true;
  await w.push({ title: 'T', tag: 'a' });
  assert.equal(w.shown.length, 1);
});

test('click closes it and the others with the same url, syncs the badge, opens a window', async () => {
  const w = start({ fallback: FALLBACK });
  await w.push({ title: 'A', url: '/chat/1', tag: 'a' });
  await w.push({ title: 'B', url: '/chat/1', tag: 'b' });
  await w.push({ title: 'C', url: '/chat/2', tag: 'c' });
  const [a, b, c] = w.delivered;
  await w.click(a);
  assert.equal(a.closed, true);
  assert.equal(b.closed, true);
  assert.equal(c.closed, false);
  assert.deepEqual(w.opened, [BASE + '/chat/1']);
  assert.equal(w.badges[w.badges.length - 1], 1);
});

test('click clears the badge when nothing is left', async () => {
  const w = start({ fallback: FALLBACK });
  await w.push({ title: 'A', url: '/a', tag: 'a' });
  await w.click(w.delivered[0]);
  assert.equal(w.badges[w.badges.length - 1], 0);
});

test('click focuses an open window, navigating only when the url differs', async () => {
  const w = start({ fallback: FALLBACK });
  const calls = [];
  w.windows.push({
    url: BASE + '/other',
    navigate(u) { calls.push('navigate ' + u); return Promise.resolve(); },
    focus() { calls.push('focus'); return Promise.resolve(); }
  });
  await w.click(note({ url: '/chat/1' }));
  assert.deepEqual(calls, ['navigate ' + BASE + '/chat/1', 'focus']);
  assert.deepEqual(w.opened, []);
  calls.length = 0;
  w.windows[0].url = BASE + '/chat/1';
  await w.click(note({ url: '/chat/1' }));
  assert.deepEqual(calls, ['focus']);
});

test('click tolerates a rejected navigate and ignores other origins', async () => {
  const w = start({ fallback: FALLBACK });
  const calls = [];
  w.windows.push({ url: 'https://evil.test/', focus() { calls.push('bad'); } });
  w.windows.push({
    url: BASE + '/x',
    navigate() { return Promise.reject(new Error('no')); },
    focus() { calls.push('focus'); return Promise.resolve(); }
  });
  await w.click(note({ url: '/y' }));
  assert.deepEqual(calls, ['focus']);
});
