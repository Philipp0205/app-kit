import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEnv } from './helpers/fake-dom.mjs';

var ART = '<svg viewBox="0 0 10 10"><g class="ak-m ak-m-eyes-open"></g></svg>';

// A row with the mascot button in it, like the demo page.
function setup(options) {
  var env = createEnv(options && options.env);
  env.load('ak-mascot.js');
  var row = env.document.createElement('div');
  var button = env.document.createElement('button');
  row.appendChild(button);
  env.body.appendChild(row);
  var mascot = env.window.AppKit.mascot.mount(button, Object.assign({ art: ART }, options && options.opts));
  return { env: env, row: row, button: button, mascot: mascot, bubble: row.querySelector('.ak-mascot-bubble') };
}

function memory() {
  var data = {};
  return {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem: function (k, v) { data[k] = String(v); }
  };
}

test('mascot.mount sets the art, the class and a happy face, and adds only window.AppKit', function () {
  var t = setup();
  assert.ok(t.button.classList.contains('ak-mascot'));
  assert.equal(t.button.innerHTML, ART);
  assert.equal(t.button.getAttribute('data-mood'), 'happy');
  assert.equal(t.button.getAttribute('data-eyes'), 'open');
  assert.equal(t.button.getAttribute('data-mouth'), 'smile');
  assert.equal(t.button.getAttribute('data-brows'), '0');
  assert.equal(t.button.getAttribute('data-tear'), '0');
  assert.deepEqual(Object.keys(t.env.window.AppKit), ['mascot']);
  assert.deepEqual(Object.keys(t.env.window.AppKit.mascot).sort(), ['mount', 'pure']);
  assert.equal(t.bubble.parentNode, t.row);
  assert.equal(t.row.childNodes[1], t.bubble, 'the bubble sits right after the button');
});

test('mascot.setMood switches the face layers the css reads', function () {
  var t = setup();
  t.mascot.setMood('excited');
  assert.equal(t.button.getAttribute('data-mood'), 'excited');
  assert.equal(t.button.getAttribute('data-eyes'), 'big');
  assert.equal(t.button.getAttribute('data-mouth'), 'wide');
  t.mascot.setMood('sleepy');
  assert.equal(t.button.getAttribute('data-eyes'), 'closed');
  t.mascot.setMood('sad');
  assert.equal(t.button.getAttribute('data-mouth'), 'sad');
  assert.equal(t.button.getAttribute('data-brows'), '1');
  assert.equal(t.button.getAttribute('data-tear'), '1');
  t.mascot.setMood('happy');
  assert.equal(t.button.getAttribute('data-tear'), '0');
});

test('mascot starts with the mood option', function () {
  var t = setup({ opts: { mood: 'sad' } });
  assert.equal(t.button.getAttribute('data-mood'), 'sad');
});

test('mascot.say shows a polite live bubble with text and more, and say(null) hides it', function () {
  var t = setup();
  assert.equal(t.bubble.getAttribute('aria-live'), 'polite');
  assert.ok(t.bubble.hasAttribute('hidden'));
  t.mascot.say({ text: 'Two things to do', more: '+1 more' });
  assert.equal(t.bubble.hidden, false);
  assert.equal(t.bubble.querySelector('.ak-mascot-text').textContent, 'Two things to do');
  assert.equal(t.bubble.querySelector('.ak-mascot-more').textContent, '+1 more');
  assert.ok(t.row.classList.contains('ak-mascot-talking'));
  t.mascot.say({ text: 'Only one' });
  assert.equal(t.bubble.querySelector('.ak-mascot-more'), null);
  assert.equal(t.bubble.querySelector('.ak-mascot-text').textContent, 'Only one');
  t.mascot.say(null);
  assert.equal(t.bubble.hidden, true);
  assert.equal(t.bubble.children.length, 0);
  assert.equal(t.row.classList.contains('ak-mascot-talking'), false);
});

test('mascot bubble text is set as text, not markup', function () {
  var t = setup();
  t.mascot.say({ text: '<b>hi</b>', more: '<i>x</i>' });
  assert.equal(t.bubble.querySelector('.ak-mascot-text').textContent, '<b>hi</b>');
  assert.equal(t.bubble.querySelector('.ak-mascot-text').children.length, 0);
});

test('mascot bubble: a tap calls onTap, the X calls onDismiss and has a label from the options', function () {
  var t = setup();
  var log = [];
  t.mascot.say({ text: 'hi', onTap: function () { log.push('tap'); }, onDismiss: function () { log.push('dismiss'); }, dismissLabel: 'Ausblenden' });
  t.bubble.querySelector('.ak-mascot-say').click();
  t.bubble.querySelector('.ak-mascot-x').click();
  assert.deepEqual(log, ['tap', 'dismiss']);
  assert.equal(t.bubble.querySelector('.ak-mascot-x').getAttribute('aria-label'), 'Ausblenden');
  t.mascot.say({ text: 'again' });
  assert.equal(t.bubble.querySelector('.ak-mascot-x').getAttribute('aria-label'), 'Hide');
  t.bubble.querySelector('.ak-mascot-say').click();
  t.bubble.querySelector('.ak-mascot-x').click();
});

test('mascot reduced motion: still class, no blink timer, no wobble, no pet', function () {
  var t = setup({ opts: { reducedMotion: true } });
  assert.ok(t.button.classList.contains('ak-mascot-still'));
  assert.equal(t.env.timers.length, 0, 'no blink is scheduled');
  t.button.dispatch('pointerdown', { clientX: 0, clientY: 0 });
  t.env.runTimers();
  t.button.dispatch('click', { stopImmediatePropagation: function () {}, preventDefault: function () {} });
  assert.equal(t.button.classList.contains('ak-mascot-wobble'), false);
  assert.equal(t.button.classList.contains('ak-mascot-pet'), false);
});

test('mascot reduced motion follows prefers-reduced-motion when the option is not set', function () {
  var t = setup({ env: { media: { '(prefers-reduced-motion: reduce)': true } } });
  assert.ok(t.button.classList.contains('ak-mascot-still'));
  var moving = setup();
  assert.equal(moving.button.classList.contains('ak-mascot-still'), false);
});

test('mascot tap wobbles, a long press pets and swallows the tap', function () {
  var t = setup();
  var swallowed = 0;
  var event = { stopImmediatePropagation: function () { swallowed += 1; }, preventDefault: function () {} };
  t.button.dispatch('click', event);
  assert.ok(t.button.classList.contains('ak-mascot-wobble'));
  assert.equal(swallowed, 0);
  t.button.dispatch('pointerdown', { clientX: 0, clientY: 0 });
  t.env.runTimers();
  assert.ok(t.button.classList.contains('ak-mascot-pet'));
  t.button.dispatch('pointerup', {});
  t.button.dispatch('click', event);
  assert.equal(swallowed, 1, 'the click after a pet is swallowed');
  t.button.dispatch('click', event);
  assert.equal(swallowed, 1, 'the next tap goes through');
});

test('mascot pupils follow the finger while it is down and come back on lift', function () {
  var t = setup();
  t.button.rect = { left: 0, top: 0, width: 100, height: 100 };
  t.button.dispatch('pointerdown', { clientX: 100, clientY: 50 });
  assert.equal(t.button.style['--ak-ex'], '3.0');
  assert.equal(t.button.style['--ak-ey'], '0.0');
  t.button.dispatch('pointerup', {});
  assert.equal(t.button.style['--ak-ex'], '0');
});

test('mascot.destroy removes the bubble and the listeners, and stops the timers', function () {
  var t = setup();
  t.mascot.say({ text: 'hi' });
  t.mascot.destroy();
  assert.equal(t.row.querySelector('.ak-mascot-bubble'), null);
  assert.equal(t.row.classList.contains('ak-mascot-talking'), false);
  ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'pointerleave', 'click', 'contextmenu'].forEach(function (type) {
    assert.equal((t.button.listeners[type] || []).length, 0, type);
  });
});

test('mascot.pure: night runs from 22:00 to 6:59, mood and face rules', function () {
  var pure = setup().env.window.AppKit.mascot.pure;
  [22, 23, 0, 3, 6].forEach(function (h) { assert.equal(pure.isNight(h), true, String(h)); });
  [7, 12, 21].forEach(function (h) { assert.equal(pure.isNight(h), false, String(h)); });
  assert.equal(pure.moodFor({ bubble: true, hour: 23 }), 'excited');
  assert.equal(pure.moodFor({ bubble: false, hour: 23 }), 'sleepy');
  assert.equal(pure.moodFor({ bubble: false, hour: 12 }), 'happy');
  assert.equal(pure.faceFor('happy', false).eyes, 'open');
  assert.equal(pure.faceFor('excited', false).eyes, 'big');
  assert.equal(pure.faceFor('excited', true).eyes, 'closed');
  assert.equal(pure.faceFor('sleepy', true).eyes, 'closed');
  var sad = pure.faceFor('sad', false);
  assert.deepEqual([sad.eyes, sad.mouth, sad.brows, sad.tear], ['open', 'sad', true, true]);
});

test('mascot.pure: pickBubble says the first open entry and counts the rest', function () {
  var pure = setup().env.window.AppKit.mascot.pure;
  var list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  var first = pure.pickBubble(list, []);
  assert.equal(first.entry.id, 'a');
  assert.equal(first.more, 2);
  var second = pure.pickBubble(list, ['a']);
  assert.equal(second.entry.id, 'b');
  assert.equal(second.more, 1);
  assert.equal(pure.pickBubble(list, ['a', 'b', 'c']), null);
  assert.equal(pure.pickBubble([], []), null);
});

test('mascot.pure: dismissed ids are saved once each, capped at 200, and junk reads as empty', function () {
  var pure = setup().env.window.AppKit.mascot.pure;
  var s = memory();
  assert.deepEqual(Array.from(pure.readDismissed(s, 'k')), []);
  pure.addDismissed(s, 'k', 'a');
  pure.addDismissed(s, 'k', 'b');
  assert.deepEqual(Array.from(pure.addDismissed(s, 'k', 'a')), ['b', 'a']);
  assert.deepEqual(Array.from(pure.readDismissed(s, 'k')), ['b', 'a']);
  s.setItem('bad', '{not json');
  assert.deepEqual(Array.from(pure.readDismissed(s, 'bad')), []);
  s.setItem('obj', '{"a":1}');
  assert.deepEqual(Array.from(pure.readDismissed(s, 'obj')), []);
  for (var i = 0; i < 250; i++) pure.addDismissed(s, 'k', 'id' + i);
  assert.equal(pure.readDismissed(s, 'k').length, 200);
  assert.equal(pure.readDismissed({ getItem: function () { throw new Error('blocked'); } }, 'k').length, 0);
});
