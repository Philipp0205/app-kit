import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEnv } from './helpers/fake-dom.mjs';

function setup(options) {
  const o = options || {};
  const env = createEnv({ media: o.media || {}, maxTouchPoints: o.maxTouchPoints || 0 });
  const root = env.html;
  const vars = {};
  root.style.setProperty = (k, v) => { vars[k] = v; };
  root.style.removeProperty = (k) => { delete vars[k]; };
  const classes = new Set();
  root.classList = {
    add: (c) => classes.add(c),
    remove: (c) => classes.delete(c),
    contains: (c) => classes.has(c)
  };
  const win = env.window;
  win.innerHeight = o.innerHeight || 800;
  win.innerWidth = 400;
  win.clearTimeout = () => {};
  const vvHandlers = {};
  const vv = {
    height: win.innerHeight, offsetTop: 0,
    addEventListener: (t, fn) => { (vvHandlers[t] = vvHandlers[t] || []).push(fn); },
    removeEventListener: (t, fn) => {
      const l = vvHandlers[t] || [];
      if (l.indexOf(fn) >= 0) l.splice(l.indexOf(fn), 1);
    }
  };
  if (o.noViewport !== true) win.visualViewport = vv;
  env.load('ak-keyboard.js');
  return { env, vars, classes, vv, vvHandlers, win, AppKit: win.AppKit, root };
}

test('keyboard.offset: layout minus visual height minus offsetTop, clamped, rounded', function () {
  const { AppKit } = setup();
  assert.equal(AppKit.keyboard.offset(800, 500, 0), 300);
  assert.equal(AppKit.keyboard.offset(800, 500, 40), 260);
  assert.equal(AppKit.keyboard.offset(800, 800, 0), 0);
  assert.equal(AppKit.keyboard.offset(800, 900, 0), 0);
  assert.equal(AppKit.keyboard.offset(800, 500.4, 0), 300);
  assert.equal(AppKit.keyboard.offset(800, NaN, 0), 0);
  assert.equal(AppKit.keyboard.offset(800, 500), 300);
});

test('keyboard.isOpen: the three thresholds', function () {
  const { AppKit } = setup();
  const base = { offset: 0, focused: false, restingHeight: 800, viewportHeight: 800, virtualKeyboardHeight: 0, touchUi: false };
  assert.equal(AppKit.keyboard.isOpen(base), false);
  // offset >= 80, any device
  assert.equal(AppKit.keyboard.isOpen(Object.assign({}, base, { offset: 79 })), false);
  assert.equal(AppKit.keyboard.isOpen(Object.assign({}, base, { offset: 80 })), true);
  // touch UI with a virtual keyboard >= 80
  assert.equal(AppKit.keyboard.isOpen(Object.assign({}, base, { virtualKeyboardHeight: 80 })), false);
  assert.equal(AppKit.keyboard.isOpen(Object.assign({}, base, { virtualKeyboardHeight: 80, touchUi: true })), true);
  assert.equal(AppKit.keyboard.isOpen(Object.assign({}, base, { virtualKeyboardHeight: 79, touchUi: true })), false);
  // touch UI, focused, shrunk by >= 120
  const shrunk = Object.assign({}, base, { touchUi: true, focused: true, viewportHeight: 680 });
  assert.equal(AppKit.keyboard.isOpen(shrunk), true);
  assert.equal(AppKit.keyboard.isOpen(Object.assign({}, shrunk, { viewportHeight: 681 })), false);
  assert.equal(AppKit.keyboard.isOpen(Object.assign({}, shrunk, { focused: false })), false);
  assert.equal(AppKit.keyboard.isOpen(Object.assign({}, shrunk, { touchUi: false })), false, 'a desktop resize is not a keyboard');
  assert.equal(AppKit.keyboard.isOpen(Object.assign({}, shrunk, { restingHeight: NaN })), false);
});

test('keyboard.overlapsTabbar: occluded band, resized layout, virtual keyboard rect', function () {
  const { AppKit } = setup();
  const f = AppKit.keyboard.overlapsTabbar;
  const bar = { barTop: 740, barBottom: 800, layoutHeight: 800, offset: 0, shrunk: 0 };
  assert.equal(f(bar), false);
  assert.equal(f(Object.assign({}, bar, { offset: 300 })), true);
  assert.equal(f(Object.assign({}, bar, { offset: 300, barTop: 100, barBottom: 160 })), false, 'a bar above the keyboard');
  assert.equal(f(Object.assign({}, bar, { shrunk: 300 })), true, 'layout resized, bar flush with the bottom');
  assert.equal(f(Object.assign({}, bar, { shrunk: 300, barBottom: 700, barTop: 640 })), false);
  assert.equal(f(Object.assign({}, bar, { virtualKeyboardTop: 500, virtualKeyboardBottom: 800 })), true);
  assert.equal(f(Object.assign({}, bar, { virtualKeyboardTop: 790, virtualKeyboardBottom: 800 })), false, 'a thin rect is not a keyboard');
  assert.equal(f({ barTop: null, barBottom: null, layoutHeight: 800, offset: 300, shrunk: 0 }), false);
});

test('keyboard.start: sets the variables and toggles ak-kb-open with the visual viewport', function () {
  const { env, vars, classes, vv, vvHandlers, AppKit } = setup();
  const bar = env.document.createElement('nav');
  bar.className = 'ak-tabbar';
  bar.rect = { top: 740, bottom: 800 };
  env.body.appendChild(bar);
  const kb = AppKit.keyboard.start();
  assert.equal(vars['--ak-kb-offset'], '0px');
  assert.equal(vars['--ak-vv-height'], '800px');
  assert.equal(vars['--ak-vv-top'], '0px');
  assert.equal(classes.has('ak-kb-open'), false);
  assert.equal(classes.has('ak-kb-hide-tabbar'), true, 'hideTabbar defaults to true');
  assert.equal(AppKit.keyboard.isOpenNow(), false);

  vv.height = 480;
  vvHandlers.resize.forEach((fn) => fn());
  assert.equal(vars['--ak-kb-offset'], '320px');
  assert.equal(vars['--ak-vv-height'], '480px');
  assert.equal(classes.has('ak-kb-open'), true);
  assert.equal(AppKit.keyboard.isOpenNow(), true);

  vv.height = 800;
  vvHandlers.scroll.forEach((fn) => fn());
  assert.equal(vars['--ak-kb-offset'], '0px');
  assert.equal(classes.has('ak-kb-open'), false);

  kb.stop();
  assert.equal(classes.has('ak-kb-hide-tabbar'), false);
  assert.equal(vars['--ak-kb-offset'], undefined);
  assert.equal((vvHandlers.resize || []).length, 0);
  assert.equal((vvHandlers.scroll || []).length, 0);
});

test('keyboard.start: a keyboard that does not reach the tab bar leaves it alone', function () {
  const { env, classes, vv, AppKit } = setup();
  const bar = env.document.createElement('nav');
  bar.className = 'ak-tabbar';
  bar.rect = { top: 100, bottom: 160 };
  env.body.appendChild(bar);
  const kb = AppKit.keyboard.start();
  vv.height = 480;
  kb.refresh();
  assert.equal(classes.has('ak-kb-open'), false);
});

test('keyboard.start: hideTabbar false adds no hide class; without a tab bar the keyboard alone counts', function () {
  const { classes, vv, AppKit } = setup();
  const kb = AppKit.keyboard.start({ hideTabbar: false });
  assert.equal(classes.has('ak-kb-hide-tabbar'), false);
  vv.height = 480;
  kb.refresh();
  assert.equal(classes.has('ak-kb-open'), true);
});

test('keyboard.start: no visualViewport gives offset 0 and the layout height', function () {
  const { vars, classes, AppKit } = setup({ noViewport: true });
  AppKit.keyboard.start();
  assert.equal(vars['--ak-kb-offset'], '0px');
  assert.equal(vars['--ak-vv-height'], '800px');
  assert.equal(classes.has('ak-kb-open'), false);
});

test('keyboard.start: a touch phone whose layout shrinks with the keyboard counts as open while typing', function () {
  const { env, win, classes, AppKit } = setup({ media: { '(pointer: coarse)': true } });
  const bar = env.document.createElement('nav');
  bar.className = 'ak-tabbar';
  env.body.appendChild(bar);
  const field = env.document.createElement('textarea');
  env.body.appendChild(field);
  const kb = AppKit.keyboard.start();
  // The layout viewport shrinks with the keyboard: offset stays 0.
  win.innerHeight = 500;
  win.visualViewport.height = 500;
  bar.rect = { top: 440, bottom: 500 };
  env.document.activeElement = field;
  kb.refresh();
  assert.equal(classes.has('ak-kb-open'), true);
  // Orientation change resets the resting height: no longer "shrunk".
  env.fireWindow('orientationchange');
  assert.equal(classes.has('ak-kb-open'), false);
});

test('keyboard.start: reveal scrolls a covered, focused field into view after 400 ms', function () {
  const { env, vv, vvHandlers, AppKit } = setup();
  const field = env.document.createElement('input');
  field.rect = { top: 700, bottom: 740 };
  const calls = [];
  field.scrollIntoView = (o) => calls.push(o);
  env.body.appendChild(field);
  AppKit.keyboard.start();
  vv.height = 480;
  env.document.activeElement = field;
  env.fireDocument('focusin', { target: field });
  assert.equal(env.timers.length, 1);
  assert.equal(env.timers[0].ms, 400);
  env.runTimers();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].block, 'nearest');
  // Visible field: nothing to do.
  field.rect = { top: 100, bottom: 140 };
  vvHandlers.resize.forEach((fn) => fn());
  env.runTimers();
  assert.equal(calls.length, 1);
});

test('keyboard.start: reveal false and a non-text focus do not schedule anything', function () {
  const { env, AppKit } = setup();
  const field = env.document.createElement('input');
  const button = env.document.createElement('button');
  AppKit.keyboard.start({ reveal: false });
  env.fireDocument('focusin', { target: field });
  assert.equal(env.timers.length, 0);
  AppKit.keyboard.start();
  env.fireDocument('focusin', { target: button });
  assert.equal(env.timers.length, 0);
});

test('keyboard.start: stop removes the document and window listeners; start twice keeps one set', function () {
  const { env, AppKit } = setup();
  AppKit.keyboard.start();
  const kb = AppKit.keyboard.start();
  assert.equal(env.docHandlerCount('focusin'), 1);
  assert.equal(env.windowHandlerCount('resize'), 1);
  kb.stop();
  assert.equal(env.docHandlerCount('focusin'), 0);
  assert.equal(env.docHandlerCount('focusout'), 0);
  assert.equal(env.windowHandlerCount('resize'), 0);
  assert.equal(env.windowHandlerCount('orientationchange'), 0);
});
