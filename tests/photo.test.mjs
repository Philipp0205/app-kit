import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEnv } from './helpers/fake-dom.mjs';

// A fake browser: bitmap decode, a canvas whose toBlob asks `sizeFor`.
function setup(o) {
  o = o || {};
  const env = createEnv();
  const log = { canvases: [], encodes: [], closed: 0, revoked: [] };
  const bitmap = { width: o.width || 4000, height: o.height || 3000, close() { log.closed++; } };
  if (o.decode !== 'img') {
    env.window.createImageBitmap = o.bitmapFails
      ? () => Promise.reject(new Error('bad'))
      : () => Promise.resolve(o.empty ? { width: 0, height: 0, close() { log.closed++; } } : bitmap);
  }
  env.window.Image = function () {
    const img = { width: 800, height: 600 };
    img.decode = () => (o.imgFails ? Promise.reject(new Error('bad')) : Promise.resolve());
    return img;
  };
  env.window.URL = { createObjectURL: () => 'blob:x', revokeObjectURL: (u) => log.revoked.push(u) };
  const sizeFor = o.sizeFor || (() => 100);
  const canEncode = o.canEncode || ['image/webp', 'image/jpeg'];
  env.document.createElement = function (tag) {
    assert.equal(tag, 'canvas');
    const ops = [];
    const canvas = {
      width: 0, height: 0, ops,
      getContext() {
        return {
          fillRect: (...a) => ops.push(['fillRect', ...a]),
          drawImage: (...a) => ops.push(['drawImage', ...a.slice(1)]),
          set fillStyle(v) { ops.push(['fillStyle', v]); },
          set imageSmoothingQuality(v) { ops.push(['smoothing', v]); }
        };
      },
      toBlob(cb, type, quality) {
        log.encodes.push({ type, quality, width: canvas.width });
        if (!canEncode.includes(type)) return cb({ type: 'image/png', size: 1 });
        cb({ type, size: sizeFor(type, quality, canvas.width) });
      }
    };
    log.canvases.push(canvas);
    return canvas;
  };
  env.load('ak-photo.js');
  return { photo: env.window.AppKit.photo, log };
}

const file = (name, type) => ({ name: name || 'a.jpg', type: type === undefined ? 'image/jpeg' : type });

test('fitEdge scales the long edge down and never enlarges', () => {
  const { photo } = setup();
  assert.deepEqual({ ...photo.fitEdge(4000, 3000, 1600) }, { width: 1600, height: 1200 });
  assert.deepEqual({ ...photo.fitEdge(3000, 4000, 1600) }, { width: 1200, height: 1600 });
  assert.deepEqual({ ...photo.fitEdge(800, 600, 1600) }, { width: 800, height: 600 });
  assert.deepEqual({ ...photo.fitEdge(10000, 1, 1600) }, { width: 1600, height: 1 });
  assert.deepEqual({ ...photo.fitEdge(1, 10000, 100) }, { width: 1, height: 100 });
});

test('a small result is taken at once: webp at 0.82 on a white canvas, bitmap closed', async () => {
  const { photo, log } = setup();
  const blob = await photo.shrink(file());
  assert.equal(blob.type, 'image/webp');
  assert.deepEqual(log.encodes, [{ type: 'image/webp', quality: 0.82, width: 1600 }]);
  const ops = log.canvases[0].ops;
  assert.deepEqual(ops[0], ['fillStyle', '#fff']);
  assert.deepEqual(ops[1], ['fillRect', 0, 0, 1600, 1200]);
  assert.equal(log.canvases[0].height, 1200);
  assert.equal(log.closed, 1);
});

test('quality steps down 0.82 to 0.4 until the blob fits', async () => {
  const { photo, log } = setup({ sizeFor: (type, q) => (q <= 0.62 ? 1000 : 10 * 1024 * 1024) });
  const blob = await photo.shrink(file(), { maxBytes: 5000 });
  assert.equal(blob.size, 1000);
  assert.deepEqual(log.encodes.map((e) => e.quality), [0.82, 0.72, 0.62]);
});

test('falls to the next type when the first never fits, and when it cannot encode', async () => {
  const fits = setup({ sizeFor: (type) => (type === 'image/jpeg' ? 10 : 1e9) });
  assert.equal((await fits.photo.shrink(file(), { maxBytes: 100 })).type, 'image/jpeg');
  assert.deepEqual(fits.log.encodes.map((e) => e.quality).slice(0, 6), [0.82, 0.72, 0.62, 0.52, 0.42, 0.4]);

  const noWebp = setup({ canEncode: ['image/jpeg'] });
  assert.equal((await noWebp.photo.shrink(file())).type, 'image/jpeg');
  assert.deepEqual(noWebp.log.encodes.map((e) => e.type), ['image/webp', 'image/jpeg']);
});

test('when no type fits the edge shrinks by 0.75, 4 attempts, then tooBig', async () => {
  const { photo, log } = setup({ sizeFor: () => 1e9, canEncode: ['image/jpeg'] });
  await assert.rejects(photo.shrink(file(), { types: ['image/jpeg'] }), { message: /too big/ });
  assert.deepEqual([...new Set(log.encodes.map((e) => e.width))], [1600, 1200, 900, 675]);
  assert.equal(log.closed, 1);
});

test('a later edge can fit', async () => {
  const { photo, log } = setup({ sizeFor: (t, q, w) => (w <= 1200 ? 10 : 1e9) });
  const blob = await photo.shrink(file(), { maxBytes: 100 });
  assert.equal(blob.type, 'image/webp');
  assert.equal(log.canvases.at(-1).width, 1200);
});

test('options: maxEdge, types and custom messages', async () => {
  const { photo, log } = setup({ sizeFor: () => 1e9 });
  await assert.rejects(photo.shrink(file(), { maxEdge: 400, types: ['image/jpeg'], messages: { tooBig: 'Too large!' } }), { message: 'Too large!' });
  assert.equal(log.canvases[0].width, 400);
  assert.equal(log.encodes[0].type, 'image/jpeg');
});

test('an unreadable file gets the friendly message; HEIC its own', async () => {
  const bad = setup({ bitmapFails: true, imgFails: true });
  await assert.rejects(bad.photo.shrink(file('a.jpg')), { message: /could not be read/ });
  await assert.rejects(bad.photo.shrink(file('IMG_1.HEIC', '')), { message: /HEIC/ });
  await assert.rejects(bad.photo.shrink(file('x', 'image/heif')), { message: /HEIC/ });
  await assert.rejects(bad.photo.shrink(file('x', 'image/heic'), { messages: { heic: 'Use JPEG' } }), { message: 'Use JPEG' });
  await assert.rejects(bad.photo.shrink(file('a.jpg'), { messages: { unreadable: 'Nope' } }), { message: 'Nope' });
  await assert.rejects(bad.photo.shrink(null), { message: /could not be read/ });
});

test('a zero-size image is unreadable and the bitmap is closed', async () => {
  const { photo, log } = setup({ empty: true });
  await assert.rejects(photo.shrink(file()), { message: /could not be read/ });
  assert.equal(log.closed, 1);
});

test('falls back to <img> when createImageBitmap is missing or fails', async () => {
  for (const o of [{ decode: 'img' }, { bitmapFails: true }]) {
    const { photo, log } = setup(o);
    const blob = await photo.shrink(file());
    assert.equal(blob.type, 'image/webp');
    assert.equal(log.canvases[0].width, 800, 'drawn at the <img> size');
  }
});
