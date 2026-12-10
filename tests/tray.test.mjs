import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEnv } from './helpers/fake-dom.mjs';

function setup(opts) {
  const o = opts || {};
  const env = createEnv();
  const log = { closed: 0, badgeCleared: 0, getCalls: 0 };
  const notes = [1, 2, 3].map(() => ({ close() { log.closed++; } }));
  if (o.permission !== null) env.window.Notification = { permission: o.permission || 'granted' };
  env.window.navigator.serviceWorker = {
    ready: Promise.resolve({
      getNotifications() {
        log.getCalls++;
        if (o.getFails) return Promise.reject(new Error('no'));
        return Promise.resolve(notes);
      }
    })
  };
  env.window.navigator.clearAppBadge = function () {
    log.badgeCleared++;
    return o.badgeFails ? Promise.reject(new Error('no')) : Promise.resolve();
  };
  env.load('ak-tray.js');
  return { env, log, tray: env.window.AppKit.tray };
}

test('clean closes delivered notifications and clears the badge when granted', async () => {
  const { tray, log } = setup();
  await tray.clean();
  assert.equal(log.closed, 3);
  assert.equal(log.badgeCleared, 1);
});

test('clean touches nothing unless permission is granted', async () => {
  for (const permission of ['default', 'denied']) {
    const { tray, log } = setup({ permission });
    await tray.clean();
    assert.deepEqual(log, { closed: 0, badgeCleared: 0, getCalls: 0 });
  }
  const none = setup({ permission: null });
  await none.tray.clean();
  assert.equal(none.log.getCalls, 0);
});

test('clean never rejects', async () => {
  await setup({ getFails: true }).tray.clean();
  await setup({ badgeFails: true }).tray.clean();
});

test('start cleans now, on visible and on pageshow, and stop removes the listeners', async () => {
  const { env, tray, log } = setup();
  const stop = tray.start();
  const flush = () => new Promise((resolve) => setImmediate(resolve));
  await flush();
  assert.equal(log.getCalls, 1);
  env.document.hidden = true;
  env.fireDocument('visibilitychange');
  await flush();
  assert.equal(log.getCalls, 1, 'hidden does not clean');
  env.document.hidden = false;
  env.fireDocument('visibilitychange');
  await flush();
  assert.equal(log.getCalls, 2);
  env.fireWindow('pageshow');
  await flush();
  assert.equal(log.getCalls, 3);
  stop();
  assert.equal(env.docHandlerCount('visibilitychange'), 0);
  assert.equal(env.windowHandlerCount('pageshow'), 0);
});
