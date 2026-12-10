import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEnv } from './helpers/fake-dom.mjs';

function setup() {
  var env = createEnv();
  env.load('ak-clipboard.js');
  return env;
}

function img(name) { return { name: name, type: 'image/png' }; }
function textFile() { return { name: 't.txt', type: 'text/plain' }; }

test('clipboardImage prefers an image in files', function () {
  var env = setup();
  var png = img('a.png');
  var other = img('b.png');
  var data = {
    files: [textFile(), png],
    items: [{ kind: 'file', type: 'image/png', getAsFile: function () { return other; } }]
  };
  assert.equal(env.window.AppKit.clipboardImage(data), png);
});

test('clipboardImage falls back to file items and skips string items', function () {
  var env = setup();
  var png = img('c.png');
  var data = {
    files: [],
    items: [
      { kind: 'string', type: 'image/png', getAsFile: function () { throw new Error('must not be called'); } },
      { kind: 'file', type: 'text/plain', getAsFile: function () { return textFile(); } },
      { kind: 'file', type: 'image/png', getAsFile: function () { return png; } }
    ]
  };
  assert.equal(env.window.AppKit.clipboardImage(data), png);
});

test('clipboardImage gives null for text only and for missing data', function () {
  var env = setup();
  var AppKit = env.window.AppKit;
  assert.equal(AppKit.clipboardImage({ files: [], items: [{ kind: 'string', type: 'text/plain' }] }), null);
  assert.equal(AppKit.clipboardImage({ files: [textFile()] }), null);
  assert.equal(AppKit.clipboardImage(null), null);
  assert.equal(AppKit.clipboardImage(undefined), null);
  assert.equal(AppKit.clipboardImage({ items: [{ kind: 'file', type: 'image/png', getAsFile: function () { return null; } }] }), null);
});

function pasteEvent(data) {
  return { clipboardData: data, defaultPrevented: false, preventDefault: function () { this.defaultPrevented = true; } };
}

test('onPasteImage cancels only an image paste and passes the file', function () {
  var env = setup();
  var target = env.document.createElement('textarea');
  var seen = [];
  env.window.AppKit.onPasteImage(target, function (file, event) { seen.push([file, event]); });
  var png = img('d.png');
  var yes = pasteEvent({ files: [png] });
  target.dispatch('paste', yes);
  assert.equal(yes.defaultPrevented, true);
  assert.equal(seen.length, 1);
  assert.equal(seen[0][0], png);
  assert.equal(seen[0][1], yes);

  var no = pasteEvent({ files: [], items: [{ kind: 'string', type: 'text/plain' }] });
  target.dispatch('paste', no);
  assert.equal(no.defaultPrevented, false);
  assert.equal(seen.length, 1);
});

test('onPasteImage opts.accept can refuse a file', function () {
  var env = setup();
  var target = env.document.createElement('textarea');
  var calls = 0;
  env.window.AppKit.onPasteImage(target, function () { calls += 1; }, { accept: function () { return false; } });
  var event = pasteEvent({ files: [img('e.png')] });
  target.dispatch('paste', event);
  assert.equal(event.defaultPrevented, false);
  assert.equal(calls, 0);
});

test('the detach function removes the listener', function () {
  var env = setup();
  var target = env.document.createElement('textarea');
  var calls = 0;
  var detach = env.window.AppKit.onPasteImage(target, function () { calls += 1; });
  assert.equal((target.listeners.paste || []).length, 1);
  detach();
  assert.equal((target.listeners.paste || []).length, 0);
  target.dispatch('paste', pasteEvent({ files: [img('f.png')] }));
  assert.equal(calls, 0);
});
