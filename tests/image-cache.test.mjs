import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEnv } from './helpers/fake-dom.mjs';

function setup(fetchImpl, max) {
  const env = createEnv();
  const log = { created: [], revoked: [] };
  env.window.URL = {
    createObjectURL(blob) { const url = 'blob:' + blob.name; log.created.push(url); return url; },
    revokeObjectURL(url) { log.revoked.push(url); }
  };
  env.load('ak-image-cache.js');
  const calls = [];
  const cache = env.window.AppKit.imageCache({
    fetch(key) { calls.push(key); return fetchImpl(key); },
    max: max
  });
  return { cache, calls, log };
}

const blob = (name) => ({ name, size: 10 });
const tick = () => new Promise((resolve) => setImmediate(resolve));

test('get fetches once per key, even when called twice at the same time', async () => {
  const { cache, calls } = setup((key) => Promise.resolve(blob(key)));
  const [a, b] = await Promise.all([cache.get('a'), cache.get('a')]);
  assert.equal(a, 'blob:a');
  assert.equal(b, 'blob:a');
  assert.equal(await cache.get('a'), 'blob:a');
  assert.deepEqual(calls, ['a']);
});

test('peek is undefined while loading, then the URL', async () => {
  const { cache } = setup((key) => Promise.resolve(blob(key)));
  assert.equal(cache.peek('a'), undefined);
  const pending = cache.get('a');
  assert.equal(cache.peek('a'), undefined);
  await pending;
  assert.equal(cache.peek('a'), 'blob:a');
});

test('a missing image (null or empty blob) is remembered as null', async () => {
  const { cache, calls } = setup((key) => Promise.resolve(key === 'gone' ? null : { name: key, size: 0 }));
  assert.equal(await cache.get('gone'), null);
  assert.equal(await cache.get('gone'), null);
  assert.equal(await cache.get('empty'), null);
  assert.equal(cache.peek('gone'), null);
  assert.deepEqual(calls, ['gone', 'empty']);
});

test('a network error resolves null and the next get asks again', async () => {
  let fail = true;
  const { cache, calls } = setup((key) => (fail ? Promise.reject(new Error('offline')) : Promise.resolve(blob(key))));
  assert.equal(await cache.get('a'), null);
  assert.equal(cache.peek('a'), undefined);
  fail = false;
  assert.equal(await cache.get('a'), 'blob:a');
  assert.deepEqual(calls, ['a', 'a']);
});

test('a fetch that throws synchronously counts as a failure', async () => {
  const { cache } = setup(() => { throw new Error('boom'); });
  assert.equal(await cache.get('a'), null);
  assert.equal(cache.peek('a'), undefined);
});

test('forget revokes one URL and the next get fetches again', async () => {
  const { cache, calls, log } = setup((key) => Promise.resolve(blob(key)));
  await cache.get('a');
  await cache.get('b');
  cache.forget('a');
  assert.deepEqual(log.revoked, ['blob:a']);
  assert.equal(cache.peek('a'), undefined);
  assert.equal(cache.peek('b'), 'blob:b');
  cache.forget('nothing');
  await cache.get('a');
  assert.deepEqual(calls, ['a', 'b', 'a']);
});

test('clear revokes everything', async () => {
  const { cache, log } = setup((key) => Promise.resolve(key === 'n' ? null : blob(key)));
  await cache.get('a');
  await cache.get('b');
  await cache.get('n');
  cache.clear();
  assert.deepEqual(log.revoked.sort(), ['blob:a', 'blob:b']);
  assert.equal(cache.peek('a'), undefined);
});

test('a result that arrives after forget or clear is revoked, not stored', async () => {
  let release;
  const { cache, log } = setup((key) => new Promise((resolve) => { release = () => resolve(blob(key)); }));
  const pending = cache.get('a');
  await tick();
  cache.forget('a');
  release();
  assert.equal(await pending, null);
  assert.deepEqual(log.revoked, ['blob:a']);
  assert.equal(cache.peek('a'), undefined);

  const second = cache.get('b');
  await tick();
  cache.clear();
  release();
  await second;
  assert.deepEqual(log.revoked, ['blob:a', 'blob:b']);
});

test('past max the least recently used entry is evicted and revoked', async () => {
  const { cache, log } = setup((key) => Promise.resolve(blob(key)), 2);
  await cache.get('a');
  await cache.get('b');
  await cache.get('a'); // a is now newer than b
  await cache.get('c');
  assert.deepEqual(log.revoked, ['blob:b']);
  assert.equal(cache.peek('b'), undefined);
  assert.equal(cache.peek('a'), 'blob:a');
  assert.equal(cache.peek('c'), 'blob:c');
});

test('imageCache needs a fetch function', () => {
  const env = createEnv();
  env.load('ak-image-cache.js');
  assert.throws(() => env.window.AppKit.imageCache({}), { name: 'TypeError' });
});
