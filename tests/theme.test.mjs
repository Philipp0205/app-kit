import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEnv } from './helpers/fake-dom.mjs';

function setup(options) {
  const o = options || {};
  const env = createEnv({ htmlBg: 'rgb(15, 28, 31)' });
  const storage = o.storage || env.window.localStorage;
  env.window.localStorage = storage;
  if (o.themeColor) env.load('theme-color.js');
  env.load('ak-theme.js');
  return { env, storage, theme: env.window.AppKit.theme, html: env.html };
}

test('theme.get: default, stored values, invalid values are system', function () {
  const { theme, storage } = setup();
  assert.equal(theme.get(), 'system');
  storage.setItem('ak-theme', 'dark');
  assert.equal(theme.get(), 'dark');
  storage.setItem('ak-theme', 'light');
  assert.equal(theme.get(), 'light');
  storage.setItem('ak-theme', 'purple');
  assert.equal(theme.get(), 'system');
});

test('theme.set: persists and applies, system removes the attribute', function () {
  const { theme, storage, html } = setup();
  theme.set('dark');
  assert.equal(storage.getItem('ak-theme'), 'dark');
  assert.equal(html.getAttribute('data-ak-scheme'), 'dark');
  theme.set('light');
  assert.equal(html.getAttribute('data-ak-scheme'), 'light');
  theme.set('system');
  assert.equal(storage.getItem('ak-theme'), 'system');
  assert.equal(html.getAttribute('data-ak-scheme'), null);
  theme.set('nonsense');
  assert.equal(theme.get(), 'system');
});

test('theme.apply: reads the stored choice, then starts themeColor when it is loaded', function () {
  const { theme, storage, html, env } = setup({ themeColor: true });
  storage.setItem('ak-theme', 'dark');
  theme.apply();
  assert.equal(html.getAttribute('data-ak-scheme'), 'dark');
  assert.equal(env.themeMetas().length, 1, 'themeColor.start ran');
});

test('theme.apply: works without themeColor', function () {
  const { theme, storage, html } = setup();
  storage.setItem('ak-theme', 'light');
  theme.apply();
  assert.equal(html.getAttribute('data-ak-scheme'), 'light');
});

test('theme.configure: another storage key', function () {
  const { theme, storage } = setup();
  theme.configure({ storageKey: 'my-theme' });
  theme.set('dark');
  assert.equal(storage.getItem('my-theme'), 'dark');
  assert.equal(storage.getItem('ak-theme'), null);
  assert.equal(theme.get(), 'dark');
});

test('theme: storage errors are ignored and the choice lasts in memory', function () {
  const broken = {
    getItem() { throw new Error('denied'); },
    setItem() { throw new Error('denied'); }
  };
  const { theme, html } = setup({ storage: broken });
  assert.equal(theme.get(), 'system');
  theme.set('dark');
  assert.equal(theme.get(), 'dark');
  assert.equal(html.getAttribute('data-ak-scheme'), 'dark');
});

test('theme.control: three buttons, default labels, aria-pressed follows the choice', function () {
  const { theme, storage, html } = setup();
  const el = theme.control();
  assert.match(el.className, /ak-segment/);
  const buttons = el.querySelectorAll('.ak-segment-btn');
  assert.deepEqual(buttons.map((b) => b.textContent), ['System', 'Dark', 'Light']);
  assert.deepEqual(buttons.map((b) => b.getAttribute('aria-pressed')), ['true', 'false', 'false']);
  buttons[1].click();
  assert.equal(storage.getItem('ak-theme'), 'dark');
  assert.equal(html.getAttribute('data-ak-scheme'), 'dark');
  assert.deepEqual(buttons.map((b) => b.getAttribute('aria-pressed')), ['false', 'true', 'false']);
  buttons[2].click();
  assert.deepEqual(buttons.map((b) => b.getAttribute('aria-pressed')), ['false', 'false', 'true']);
  buttons[0].click();
  assert.equal(html.getAttribute('data-ak-scheme'), null);
  assert.deepEqual(buttons.map((b) => b.getAttribute('aria-pressed')), ['true', 'false', 'false']);
});

test('theme.control: starts on the stored choice and takes custom labels (as text)', function () {
  const { theme, storage } = setup();
  storage.setItem('ak-theme', 'light');
  const el = theme.control({ labels: { system: 'Auto', dark: '<b>Night</b>' } });
  const buttons = el.querySelectorAll('.ak-segment-btn');
  assert.deepEqual(buttons.map((b) => b.textContent), ['Auto', '<b>Night</b>', 'Light']);
  assert.deepEqual(buttons.map((b) => b.getAttribute('aria-pressed')), ['false', 'false', 'true']);
});
