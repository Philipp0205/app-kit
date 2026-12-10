import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  contrast, parseCss, hex, touchPlan, pasteScript, swipeTouch, pasteImage, pasteText
} from './helpers/playwright.mjs';

test('contrast: black on white is 21, equal colours are 1, order does not matter', function () {
  assert.ok(Math.abs(contrast('#000000', '#ffffff') - 21) < 1e-9);
  assert.ok(Math.abs(contrast('#ffffff', '#000000') - 21) < 1e-9);
  assert.ok(Math.abs(contrast('#777777', '#777777') - 1) < 1e-9);
  // #767676 on white is the well-known AA limit, 4.54.
  assert.ok(Math.abs(contrast('#767676', '#ffffff') - 4.54) < 0.01);
  assert.deepEqual(hex('#0f6b6b'), [15, 107, 107]);
});

test('parseCss reads rgb, rgba and color(srgb)', function () {
  assert.deepEqual(parseCss('rgb(15, 107, 107)'), { rgb: [15, 107, 107], alpha: 1 });
  assert.deepEqual(parseCss('rgba(0, 0, 0, 0.5)'), { rgb: [0, 0, 0], alpha: 0.5 });
  assert.deepEqual(parseCss('rgb(10 20 30 / 50%)'), { rgb: [10, 20, 30], alpha: 0.5 });
  var s = parseCss('color(srgb 1 0.5 0 / 0.25)');
  assert.deepEqual(s.rgb, [255, 127.5, 0]);
  assert.equal(s.alpha, 0.25);
  assert.throws(function () { parseCss('hotpink'); }, /unreadable colour/);
});

test('touchPlan: start, evenly spaced moves, end', function () {
  var plan = touchPlan(100, 50, -80, 0, 4);
  assert.deepEqual(plan.map(function (p) { return p.type; }), ['touchStart', 'touchMove', 'touchMove', 'touchMove', 'touchMove', 'touchEnd']);
  assert.deepEqual(plan[0].touchPoints, [{ x: 100, y: 50 }]);
  assert.deepEqual(plan[1].touchPoints, [{ x: 80, y: 50 }]);
  assert.deepEqual(plan[4].touchPoints, [{ x: 20, y: 50 }]);
  assert.deepEqual(plan[5].touchPoints, []);
});

test('swipeTouch sends the plan through a CDP session and detaches', async function () {
  var sent = [];
  var detached = false;
  var page = {
    context: function () {
      return { newCDPSession: async function () {
        return { send: async function (name, args) { sent.push([name, args]); }, detach: async function () { detached = true; } };
      } };
    },
    waitForTimeout: async function () {}
  };
  var locator = { boundingBox: async function () { return { x: 10, y: 20, width: 200, height: 40 }; } };
  await swipeTouch(page, locator, { dx: -60, steps: 3 });
  assert.equal(sent.length, 5);
  assert.ok(sent.every(function (s) { return s[0] === 'Input.dispatchTouchEvent'; }));
  assert.deepEqual(sent[0][1].touchPoints, [{ x: 110, y: 40 }]);
  assert.equal(sent[4][1].type, 'touchEnd');
  assert.equal(detached, true);
});

test('pasteScript is valid JS and builds an image or text clipboard', function () {
  var script = pasteScript();
  assert.doesNotThrow(function () { new Function('return ' + script); });
  assert.match(script, /new ClipboardEvent\("paste"/);
  assert.match(script, /defaultPrevented/);
  assert.match(script, /image\/png/);
  assert.match(script, /text\/plain/);
});

test('pasteImage and pasteText evaluate the script with their arguments in the page', async function () {
  var seen = [];
  var page = { evaluate: async function (expression) { seen.push(expression); return true; } };
  assert.equal(await pasteImage(page, '#box', 'QUJD'), true);
  assert.equal(await pasteText(page, '#box', 'say "hi"'), true);
  assert.ok(seen[0].endsWith('({"kind":"image","selector":"#box","value":"QUJD"})'));
  assert.ok(seen[1].endsWith('({"kind":"text","selector":"#box","value":"say \\"hi\\""})'));

  // Run the built expression against fakes, as the browser would.
  var dispatched = [];
  function FakeFile(parts, name, opts) { this.name = name; this.type = opts.type; }
  var ctx = {
    DataTransfer: function () {
      var self = this;
      self.items = { add: function (f) { self.file = f; } };
      self.setData = function (type, value) { self.text = [type, value]; };
    },
    File: FakeFile,
    ClipboardEvent: function (type, init) { this.type = type; this.data = init.clipboardData; this.defaultPrevented = !!init.clipboardData.file; },
    document: { querySelector: function (s) { return { dispatchEvent: function (e) { dispatched.push([s, e]); } }; } },
    atob: atob,
    Uint8Array: Uint8Array
  };
  var run = new Function('ctx', 'with (ctx) { return ' + seen[0] + '; }');
  assert.equal(run(ctx), true);
  assert.equal(dispatched[0][0], '#box');
  assert.equal(dispatched[0][1].data.file.type, 'image/png');
  var runText = new Function('ctx', 'with (ctx) { return ' + seen[1] + '; }');
  assert.equal(runText(ctx), false);
  assert.deepEqual(dispatched[1][1].data.text, ['text/plain', 'say "hi"']);
});
