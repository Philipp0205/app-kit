import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEnv } from './helpers/fake-dom.mjs';

function tick() {
  return new Promise(function (resolve) { setImmediate(resolve); });
}

async function settle() {
  for (var i = 0; i < 6; i++) await tick();
}

var NOW = Date.now();
var MIN = 60 * 1000;
var DAY = 24 * 60 * MIN;

function msg(id, userId, userName, body, at, extra) {
  return Object.assign({ id: id, userId: userId, userName: userName, body: body, createdAt: at === undefined ? NOW : at }, extra || {});
}

// Mounts a room in a fresh fake page. Polling is off. Every hook records its calls.
async function setup(options) {
  var o = options || {};
  var env = createEnv({ clipboard: o.clipboard });
  env.load('ak-chat-room.js');
  if (o.links) env.load('ak-chat-links.js');
  env.window.confirm = function () { calls.confirms += 1; return o.confirm !== false; };
  var host = env.document.createElement('div');
  env.body.appendChild(host);
  var calls = { load: 0, send: [], react: [], edit: [], remove: [], markRead: 0, confirms: 0 };
  var opts = {
    meId: 'me',
    poll: false,
    load: function () { calls.load += 1; return Promise.resolve({ messages: (o.messages || []).slice() }); },
    send: function (text, extra) {
      calls.send.push(extra ? [text, extra] : [text]);
      return Promise.resolve(msg('srv-' + calls.send.length, 'me', 'Me', text));
    },
    react: function (id, emoji, on) { calls.react.push([id, emoji, on]); return Promise.resolve(); },
    edit: function (id, text) { calls.edit.push([id, text]); return Promise.resolve({ body: text, editedAt: NOW }); },
    remove: function (id) { calls.remove.push(id); return Promise.resolve(); },
    markRead: function () { calls.markRead += 1; return Promise.resolve(); },
    formatTime: function () { return '10:00'; }
  };
  Object.keys(o.opts || {}).forEach(function (k) { opts[k] = o.opts[k]; });
  var room = env.window.AppKit.chatRoom.mount(host, opts);
  await settle();
  var q = function (sel) { return env.document.querySelector(sel); };
  return {
    env: env,
    host: host,
    room: room,
    calls: calls,
    q: q,
    all: function (sel) { return env.document.querySelectorAll(sel); },
    type: function (text) {
      var input = q('.ak-room-input');
      input.value = text;
      input.dispatch('input', {});
    },
    submit: function () {
      q('.ak-room-compose').dispatch('submit', { preventDefault: function () {} });
    },
    openBar: function (id) {
      q('.ak-room-msg[data-id="' + id + '"]').querySelector('.ak-room-react-btn').click();
    }
  };
}

test('chatRoom.mount needs an element, meId, load and send, and adds only window.AppKit', function () {
  var env = createEnv();
  env.load('ak-chat-room.js');
  var mount = env.window.AppKit.chatRoom.mount;
  var host = env.document.createElement('div');
  assert.throws(function () { mount(null, {}); }, { name: 'TypeError' });
  assert.throws(function () { mount(host, { load: function () {}, send: function () {} }); }, /meId/);
  assert.throws(function () { mount(host, { meId: 'me' }); }, /load and send/);
  assert.deepEqual(Object.keys(env.window.AppKit), ['chatRoom']);
});

test('chatRoom renders rows with name, time and text, and "You" for my own', async function () {
  var t = await setup({ messages: [msg('a', 'u1', 'Ann', 'hello'), msg('b', 'me', 'Me', 'hi back')] });
  var rows = t.all('.ak-room-msg');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].querySelector('.ak-room-name').textContent, 'Ann');
  assert.equal(rows[0].querySelector('.ak-room-text').textContent, 'hello');
  assert.equal(rows[0].querySelector('.ak-room-time').textContent, '10:00');
  assert.equal(rows[1].querySelector('.ak-room-name').textContent, 'You');
  assert.ok(rows[1].classList.contains('is-me'));
  assert.ok(rows[0].style['--person'], 'a person colour is set');
  assert.equal(t.q('.ak-room-log').getAttribute('role'), 'log');
});

test('chatRoom sets message text with textContent, never as markup', async function () {
  var t = await setup({ messages: [msg('a', 'u1', '<b>Ann</b>', '<img src=x onerror=alert(1)>')] });
  assert.equal(t.q('.ak-room-text').textContent, '<img src=x onerror=alert(1)>');
  assert.equal(t.q('.ak-room-text').children.length, 0);
  assert.equal(t.q('.ak-room-name').textContent, '<b>Ann</b>');
});

test('chatRoom shows the empty text, and a copy override replaces the default words', async function () {
  var plain = await setup();
  assert.equal(plain.q('.ak-room-empty').textContent, 'No messages yet.');
  assert.equal(plain.q('.ak-room-send').textContent, 'Send');
  var t = await setup({ opts: { copy: { empty: 'Nichts hier.', send: 'Senden', placeholder: 'Nachricht' } } });
  assert.equal(t.q('.ak-room-empty').textContent, 'Nichts hier.');
  assert.equal(t.q('.ak-room-send').textContent, 'Senden');
  assert.equal(t.q('.ak-room-input').getAttribute('placeholder'), 'Nachricht');
  assert.equal(t.q('.ak-room-input').getAttribute('aria-label'), 'Nachricht');
});

test('chatRoom groups messages of one person within five minutes on one day', async function () {
  var base = NOW - 2 * 60 * MIN;
  var t = await setup({ messages: [
    msg('a', 'u1', 'Ann', '1', base),
    msg('b', 'u1', 'Ann', '2', base + 4 * MIN),
    msg('c', 'u1', 'Ann', '3', base + 12 * MIN),
    msg('d', 'u2', 'Ben', '4', base + 13 * MIN)
  ] });
  var grouped = t.all('.ak-room-msg').map(function (r) { return r.classList.contains('is-grouped'); });
  assert.deepEqual(grouped, [false, true, false, false]);
});

test('chatRoom puts a day line above the first message and when the day changes', async function () {
  var t = await setup({ messages: [
    msg('a', 'u1', 'Ann', 'old', NOW - 5 * DAY),
    msg('b', 'u1', 'Ann', 'old too', NOW - 5 * DAY + MIN),
    msg('c', 'u1', 'Ann', 'new', NOW)
  ] });
  var days = t.all('.ak-room-day');
  assert.equal(days.length, 2);
  assert.equal(days[1].textContent, 'Today');
  assert.equal(days[0].getAttribute('role'), 'separator');
  var kids = t.q('.ak-room-log').children.map(function (n) { return n.className.split(' ')[0]; });
  assert.deepEqual(kids, ['ak-room-day', 'ak-room-msg', 'ak-room-msg', 'ak-room-day', 'ak-room-msg']);
  assert.equal(t.all('.ak-room-msg')[1].classList.contains('is-grouped'), true);
  assert.equal(t.all('.ak-room-msg')[2].classList.contains('is-grouped'), false, 'a new day starts a group');
});

test('chatRoom day line words come from copy', async function () {
  var t = await setup({ messages: [msg('a', 'u1', 'Ann', 'x', NOW)], opts: { copy: { today: 'Heute' } } });
  assert.equal(t.q('.ak-room-day').textContent, 'Heute');
});

test('chatRoom reaction pills show counts, mine is pressed, and a tap calls react and updates at once', async function () {
  var t = await setup({ messages: [msg('a', 'u1', 'Ann', 'hi', NOW, { reactions: [{ emoji: '\uD83D\uDC4D', count: 2, mine: false }, { emoji: '\uD83D\uDD25', count: 1, mine: true }] })] });
  var pills = t.all('.ak-room-pill');
  assert.equal(pills.length, 2);
  assert.equal(pills[0].querySelector('.ak-room-count').textContent, '2');
  assert.equal(pills[0].getAttribute('aria-pressed'), 'false');
  assert.equal(pills[1].getAttribute('aria-pressed'), 'true');
  pills[0].click();
  assert.deepEqual(t.calls.react, [['a', '\uD83D\uDC4D', true]]);
  var after = t.all('.ak-room-pill');
  assert.equal(after[0].querySelector('.ak-room-count').textContent, '3');
  assert.equal(after[0].getAttribute('aria-pressed'), 'true');
  after[1].click();
  assert.deepEqual(t.calls.react[1], ['a', '\uD83D\uDD25', false]);
  assert.equal(t.all('.ak-room-pill').length, 1, 'a count of zero disappears');
  await settle();
});

test('chatRoom takes the reactions the server sends back', async function () {
  var t = await setup({
    messages: [msg('a', 'u1', 'Ann', 'hi')],
    opts: { react: function () { return Promise.resolve({ reactions: [{ emoji: '\uD83D\uDE02', count: 5, mine: true }] }); } }
  });
  t.openBar('a');
  t.q('.ak-room-pick').click();
  await settle();
  var pills = t.all('.ak-room-pill');
  assert.equal(pills.length, 1);
  assert.equal(pills[0].getAttribute('data-emoji'), '\uD83D\uDE02');
  assert.equal(pills[0].querySelector('.ak-room-count').textContent, '5');
});

test('chatRoom reaction bar has the seven quick reactions, Reply and Copy, and closes on Escape', async function () {
  var t = await setup({ messages: [msg('a', 'u1', 'Ann', 'hi')] });
  assert.equal(t.q('.ak-room-bar'), null);
  t.openBar('a');
  assert.equal(t.all('.ak-room-pick').length, 7);
  assert.ok(t.q('.ak-room-act-reply') && t.q('.ak-room-act-copy'));
  assert.equal(t.q('.ak-room-react-btn').getAttribute('aria-expanded'), 'true');
  t.env.fireKey('Escape');
  assert.equal(t.q('.ak-room-bar'), null);
  t.openBar('a');
  t.all('.ak-room-pick')[1].click();
  assert.deepEqual(t.calls.react, [['a', '\u2764\uFE0F', true]]);
  assert.equal(t.q('.ak-room-bar'), null, 'picking closes the bar');
  await settle();
});

test('chatRoom without a react hook has no react button and disabled pills', async function () {
  var t = await setup({
    messages: [msg('a', 'u1', 'Ann', 'hi', NOW, { reactions: [{ emoji: '\uD83D\uDC4D', count: 1, mine: false }] })],
    opts: { react: undefined }
  });
  assert.equal(t.q('.ak-room-react-btn'), null);
  assert.equal(t.q('.ak-room-pill').disabled, true);
});

test('chatRoom reply: the preview shows, send passes replyTo, the row shows the quote, a gone original says so', async function () {
  var t = await setup({ messages: [
    msg('a', 'u1', 'Ann', 'who has a   drill?\nI need it'),
    msg('b', 'u2', 'Ben', 'me', NOW, { replyTo: { id: 'a', userId: 'u1', name: 'Ann', snippet: 'who has a drill?', deleted: false } }),
    msg('c', 'u2', 'Ben', 'and', NOW, { replyTo: { id: 'x', userId: '', name: '', snippet: '', deleted: true } })
  ] });
  var quotes = t.all('.ak-room-quote');
  assert.equal(quotes[0].getAttribute('data-quote-id'), 'a');
  assert.equal(quotes[0].querySelector('strong').textContent, 'Ann');
  assert.equal(quotes[0].querySelector('span').textContent, 'who has a drill?');
  assert.equal(quotes[1].textContent, 'Original message deleted');
  assert.ok(quotes[1].classList.contains('is-gone'));

  t.openBar('a');
  t.q('.ak-room-act-reply').click();
  var preview = t.q('.ak-room-reply');
  assert.ok(preview);
  assert.equal(preview.querySelector('strong').textContent, 'Ann');
  assert.equal(preview.querySelector('span').textContent, 'who has a drill? I need it');
  assert.equal(t.q('.ak-room-input').focused, true);
  t.type('I do');
  t.submit();
  await settle();
  assert.deepEqual(JSON.parse(JSON.stringify(t.calls.send)), [['I do', { replyTo: 'a' }]]);
  assert.equal(t.q('.ak-room-reply'), null, 'the preview is gone after sending');
  await settle();
});

test('chatRoom reply can be cancelled and then sends a plain message', async function () {
  var t = await setup({ messages: [msg('a', 'u1', 'Ann', 'hi')] });
  t.openBar('a');
  t.q('.ak-room-act-reply').click();
  t.q('.ak-room-reply-cancel').click();
  assert.equal(t.q('.ak-room-reply'), null);
  t.type('plain');
  t.submit();
  await settle();
  assert.deepEqual(t.calls.send, [['plain']]);
  await settle();
});

test('chatRoom edit: only my live messages have Edit and Delete, edit calls the hook and shows "edited"', async function () {
  var t = await setup({ messages: [msg('a', 'u1', 'Ann', 'theirs'), msg('b', 'me', 'Me', 'mine')] });
  assert.equal(t.all('.ak-room-own').length, 1);
  t.q('.ak-room-edit-btn').click();
  var area = t.q('.ak-room-edit-input');
  assert.equal(area.value, 'mine');
  area.value = '  mine, fixed ';
  t.q('.ak-room-edit').dispatch('submit', { preventDefault: function () {} });
  await settle();
  assert.deepEqual(t.calls.edit, [['b', 'mine, fixed']]);
  assert.equal(t.all('.ak-room-text')[1].textContent, 'mine, fixed');
  assert.equal(t.q('.ak-room-edited').textContent, 'edited');
  assert.equal(t.q('.ak-room-edit'), null);
});

test('chatRoom edit: cancel and an unchanged text do not call the hook; a failed edit stays open', async function () {
  var toasts = [];
  var t = await setup({ messages: [msg('b', 'me', 'Me', 'mine')], opts: { edit: function () { return Promise.reject(new Error('Nope')); } } });
  t.env.window.AppKit.toast = function (text, o) { toasts.push([text, o]); };
  t.q('.ak-room-edit-btn').click();
  t.q('.ak-room-edit-cancel').click();
  assert.equal(t.q('.ak-room-edit'), null);
  t.q('.ak-room-edit-btn').click();
  t.q('.ak-room-edit').dispatch('submit', { preventDefault: function () {} });
  assert.equal(t.q('.ak-room-edit'), null, 'same text just closes');
  t.q('.ak-room-edit-btn').click();
  t.q('.ak-room-edit-input').value = 'changed';
  t.q('.ak-room-edit').dispatch('submit', { preventDefault: function () {} });
  await settle();
  assert.ok(t.q('.ak-room-edit'), 'the editor stays open after a failure');
  assert.deepEqual(JSON.parse(JSON.stringify(toasts)), [['Nope', { kind: 'error' }]]);
});

test('chatRoom delete asks first, calls remove and shows the deleted note', async function () {
  var no = await setup({ messages: [msg('b', 'me', 'Me', 'mine')], confirm: false });
  no.q('.ak-room-delete').click();
  assert.equal(no.calls.confirms, 1);
  assert.deepEqual(no.calls.remove, []);

  var t = await setup({ messages: [msg('b', 'me', 'Me', 'mine', NOW, { reactions: [{ emoji: '\uD83D\uDC4D', count: 1, mine: false }] })] });
  t.q('.ak-room-delete').click();
  await settle();
  assert.deepEqual(t.calls.remove, ['b']);
  assert.equal(t.q('.ak-room-gone').textContent, 'Message deleted');
  assert.equal(t.q('.ak-room-pill'), null);
  assert.equal(t.q('.ak-room-own'), null);
  assert.ok(t.q('.ak-room-msg').classList.contains('is-deleted'));
});

test('chatRoom without edit and remove hooks shows no Edit or Delete', async function () {
  var t = await setup({ messages: [msg('b', 'me', 'Me', 'mine')], opts: { edit: undefined, remove: undefined } });
  assert.equal(t.q('.ak-room-edit-btn'), null);
  assert.equal(t.q('.ak-room-delete'), null);
});

test('chatRoom copy puts the message text on the clipboard, and copy strings can be overridden', async function () {
  var written = [];
  var toasts = [];
  var t = await setup({
    messages: [msg('a', 'u1', 'Ann', 'copy me')],
    clipboard: { writeText: function (text) { written.push(text); return Promise.resolve(); } },
    opts: { copy: { copy: 'Kopieren', reply: 'Antworten', copied: 'Kopiert' } }
  });
  t.env.window.AppKit.toast = function (text) { toasts.push(text); };
  t.openBar('a');
  assert.equal(t.q('.ak-room-act-copy').textContent, 'Kopieren');
  assert.equal(t.q('.ak-room-act-reply').textContent, 'Antworten');
  t.q('.ak-room-act-copy').click();
  await settle();
  assert.deepEqual(written, ['copy me']);
  assert.deepEqual(toasts, ['Kopiert']);
});

test('chatRoom send: Enter sends, Shift+Enter does not, an empty message does not', async function () {
  var t = await setup();
  assert.equal(t.q('.ak-room-send').disabled, true);
  t.type('hello');
  assert.equal(t.q('.ak-room-send').disabled, false);
  var shift = { key: 'Enter', shiftKey: true, prevented: false, preventDefault: function () { this.prevented = true; } };
  t.q('.ak-room-input').dispatch('keydown', shift);
  assert.equal(shift.prevented, false);
  await settle();
  assert.deepEqual(t.calls.send, []);
  var enter = { key: 'Enter', shiftKey: false, prevented: false, preventDefault: function () { this.prevented = true; } };
  t.q('.ak-room-input').dispatch('keydown', enter);
  assert.equal(enter.prevented, true);
  await settle();
  assert.deepEqual(t.calls.send, [['hello']]);
  assert.equal(t.q('.ak-room-input').value, '');
  t.type('   ');
  t.submit();
  await settle();
  assert.equal(t.calls.send.length, 1);
  await settle();
  assert.equal(t.all('.ak-room-msg').length, 1);
});

test('chatRoom a failed send shows a retry note and a tap sends it again', async function () {
  var fail = true;
  var sent = 0;
  var t = await setup({ opts: { send: function (text) {
    sent += 1;
    return fail ? Promise.reject(new Error('x')) : Promise.resolve(msg('srv', 'me', 'Me', text));
  } } });
  t.type('hi');
  t.submit();
  await settle();
  var row = t.q('.ak-room-msg');
  assert.ok(row.classList.contains('is-failed'));
  assert.equal(row.querySelector('.ak-room-note').textContent, 'Not sent. Tap to retry.');
  fail = false;
  row.click();
  await settle();
  assert.equal(sent, 2);
  assert.equal(t.q('.ak-room-msg').classList.contains('is-failed'), false);
});

test('chatRoom marks read only for messages from others, and refresh reloads', async function () {
  var t = await setup({ messages: [msg('a', 'u1', 'Ann', 'hi')] });
  assert.equal(t.calls.markRead, 1);
  var loads = t.calls.load;
  await t.room.refresh();
  assert.equal(t.calls.load, loads + 1);
  assert.equal(t.calls.markRead, 1, 'nothing new arrived');
  var mine = await setup({ messages: [msg('a', 'me', 'Me', 'hi')] });
  assert.equal(mine.calls.markRead, 0);
});

test('chatRoom destroy removes the DOM and the document listeners, and later calls do nothing', async function () {
  var t = await setup({ messages: [msg('a', 'u1', 'Ann', 'hi')] });
  assert.ok(t.env.docHandlerCount('keydown') >= 1);
  t.room.destroy();
  assert.equal(t.q('.ak-room'), null);
  assert.equal(t.env.docHandlerCount('keydown'), 0);
  assert.equal(t.env.docHandlerCount('pointerdown'), 0);
  var loads = t.calls.load;
  await t.room.refresh();
  assert.equal(t.calls.load, loads);
  t.room.destroy();
});

test('chatRoom polling starts after the first load and destroy stops it', async function () {
  var t = await setup({ messages: [], opts: { poll: true, pollMs: 50 } });
  assert.equal(t.env.timers.length, 1, 'one poll timer armed');
  t.room.destroy();
  var loads = t.calls.load;
  t.env.runTimers();
  await settle();
  assert.equal(t.calls.load, loads, 'a timer that fires after destroy loads nothing');
});

test('chatRoom.pure: reactions match the server list and toggleReaction flips mine in quick order', function () {
  var env = createEnv();
  env.load('ak-chat-room.js');
  var pure = env.window.AppKit.chatRoom.pure;
  assert.deepEqual(Array.from(pure.REACTIONS), ['\uD83D\uDC4D', '\u2764\uFE0F', '\uD83D\uDE02', '\uD83D\uDE2E', '\uD83D\uDE22', '\uD83D\uDD25', '\uD83D\uDE0D']);
  var none = [];
  var one = pure.toggleReaction(none, '\uD83D\uDC4D');
  assert.deepEqual(JSON.parse(JSON.stringify(one)), [{ emoji: '\uD83D\uDC4D', count: 1, mine: true }]);
  assert.equal(none.length, 0, 'the old list is not changed');
  assert.equal(pure.toggleReaction(one, '\uD83D\uDC4D').length, 0);
  var mixed = pure.toggleReaction([{ emoji: '\uD83D\uDD25', count: 2, mine: false }], '\u2764\uFE0F');
  assert.deepEqual(Array.from(mixed, function (r) { return r.emoji; }), ['\u2764\uFE0F', '\uD83D\uDD25']);
});

test('chatRoom.pure: colours, day lines, grouping, snippet, swipe, long press and Enter', function () {
  var env = createEnv();
  env.load('ak-chat-room.js');
  var pure = env.window.AppKit.chatRoom.pure;
  assert.equal(pure.colorFor('u1'), pure.colorFor('u1'));
  assert.ok(pure.COLORS.indexOf(pure.colorFor('u1')) >= 0);
  assert.ok(pure.COLORS.indexOf(pure.colorFor('')) >= 0);
  var a = { userId: 'u1', createdAt: new Date(2026, 11, 10, 10, 0).getTime() };
  var b = { userId: 'u1', createdAt: new Date(2026, 11, 10, 10, 4).getTime() };
  var c = { userId: 'u1', createdAt: new Date(2026, 11, 11, 0, 5).getTime() };
  assert.equal(pure.needsDayLine(null, a), true);
  assert.equal(pure.needsDayLine(a, b), false);
  assert.equal(pure.needsDayLine(b, c), true);
  assert.equal(pure.needsDayLine(a, { userId: 'u1' }), false);
  assert.equal(pure.isGrouped(a, b), true);
  assert.equal(pure.isGrouped(a, c), false);
  var now = new Date(2026, 11, 11, 12, 0).getTime();
  assert.equal(pure.dayLabel(c.createdAt, now), 'Today');
  assert.equal(pure.dayLabel(a.createdAt, now), 'Yesterday');
  assert.equal(pure.snippet('  hi\n there  '), 'hi there');
  assert.equal(pure.snippet('a'.repeat(30), 10), 'a'.repeat(7) + '...');
  assert.equal(pure.swipeReady(60, 0), true);
  assert.equal(pure.swipeReady(59, 0), false);
  assert.equal(pure.swipeReady(80, 60), false);
  assert.equal(pure.movedTooFar(3, 4), false);
  assert.equal(pure.movedTooFar(6, 6), true);
  var enter = { key: 'Enter', shiftKey: false, isComposing: false, keyCode: 13 };
  assert.equal(pure.enterSends(enter, false), true);
  assert.equal(pure.enterSends(enter, true), false);
  assert.equal(pure.enterSends(Object.assign({}, enter, { shiftKey: true }), false), false);
  assert.equal(pure.enterSends(Object.assign({}, enter, { keyCode: 229 }), false), false);
});

// ---------- members, colours and mentions ----------

var PEOPLE = [
  { id: 'me', name: 'Me' }, { id: 'u1', name: 'Ann' }, { id: 'u2', name: 'Ben' }, { id: 'u3', name: 'Ada Lovelace' }
];

function typeAt(t, text, caret) {
  var input = t.q('.ak-room-input');
  input.value = text;
  input.selectionStart = caret === undefined ? text.length : caret;
  input.dispatch('input', {});
}

function key(t, name, extra) {
  var event = Object.assign({ key: name, prevented: false, preventDefault: function () { this.prevented = true; } }, extra || {});
  t.q('.ak-room-input').dispatch('keydown', event);
  return event;
}

function optionNames(t) {
  return t.all('.ak-room-mention-option').map(function (o) { return o.textContent; });
}

test('chatRoom.pure.colorFor: twelve members get twelve different colours, then it wraps', function () {
  var env = createEnv();
  env.load('ak-chat-room.js');
  var pure = env.window.AppKit.chatRoom.pure;
  var ids = [];
  for (var i = 0; i < 14; i++) ids.push('p' + i);
  var colors = ids.map(function (id) { return pure.colorFor(id, ids); });
  assert.equal(new Set(colors.slice(0, 12)).size, 12);
  assert.deepEqual(colors.slice(0, 12), Array.from(pure.COLORS));
  assert.equal(colors[12], colors[0]);
  assert.equal(colors[13], colors[1]);
  assert.equal(pure.colorFor('stranger', ids), pure.colorFor('stranger'), 'unknown id falls back to the hash');
  assert.equal(pure.colorFor('p3'), pure.colorFor('p3', undefined), 'without a list nothing changes');
});

test('chatRoom colours rows, quotes and the reply preview by member order, and without members as before', async function () {
  var quote = { id: 'a', userId: 'u2', name: 'Ben', snippet: 'x', deleted: false };
  var t = await setup({
    messages: [msg('a', 'u2', 'Ben', 'x'), msg('b', 'u1', 'Ann', 'y', NOW, { replyTo: quote }), msg('c', 'ghost', 'Ghost', 'z')],
    opts: { members: PEOPLE }
  });
  var pure = t.env.window.AppKit.chatRoom.pure;
  var rows = t.all('.ak-room-msg');
  assert.equal(rows[0].style['--person'], pure.COLORS[2]);
  assert.equal(rows[1].style['--person'], pure.COLORS[1]);
  assert.equal(rows[1].querySelector('.ak-room-quote').style['--quote'], pure.COLORS[2]);
  assert.equal(rows[2].style['--person'], pure.colorFor('ghost'), 'unknown id keeps the hash');
  rows[0].querySelector('.ak-room-react-btn').click();
  t.q('.ak-room-act-reply').click();
  assert.equal(t.q('.ak-room-reply').style['--person'], pure.COLORS[2]);
  var plain = await setup({ messages: [msg('a', 'u2', 'Ben', 'x')] });
  assert.equal(plain.q('.ak-room-msg').style['--person'], pure.colorFor('u2'));
  assert.equal(plain.q('.ak-room-mentions').hasAttribute('hidden'), true);
});

test('chatRoom.pure mentions: findMentions, mentionAt, mentionMatches and insertMention', function () {
  var env = createEnv();
  env.load('ak-chat-room.js');
  var pure = env.window.AppKit.chatRoom.pure;
  var names = ['Alex', 'Alexandra', 'Ada Lovelace', 'Bea'];
  var found = function (text) { return Array.from(pure.findMentions(text, names).map(function (h) { return text.slice(h.start, h.end); })); };
  assert.deepEqual(found('@Alexandra and @alex'), ['@Alexandra', '@alex']);
  assert.deepEqual(found('(@Alexandra) @Alexander'), ['@Alexandra']);
  assert.deepEqual(found('mail@bea.test @Bea, @Bea2 @bea'), ['@Bea', '@bea']);
  assert.deepEqual(JSON.parse(JSON.stringify(pure.mentionAt('hi @Be', 6))), { start: 3, query: 'Be' });
  assert.deepEqual(JSON.parse(JSON.stringify(pure.mentionAt('@', 1))), { start: 0, query: '' });
  assert.equal(pure.mentionAt('mail@be', 7), null, 'an @ after a word character is not a mention');
  assert.deepEqual(JSON.parse(JSON.stringify(pure.mentionAt('@Ada Lov', 8))), { start: 0, query: 'Ada Lov' }, 'a name may hold a space');
  assert.equal(pure.mentionAt('@a\nb', 4), null, 'a line break ends it');
  assert.equal(pure.mentionAt('@ x', 3), null, 'a space right after the @');
  var people = [{ id: 'me', name: 'Max' }, { id: 'u1', name: 'Maya' }, { id: 'u2', name: 'Ada Max' }, { id: 'u3', name: 'Bo' }];
  assert.deepEqual(Array.from(pure.mentionMatches(people, 'ma', 'me').map(function (p) { return p.id; })), ['u1', 'u2'], 'not me, prefix first then word start');
  assert.equal(pure.mentionMatches(people, '', 'me').length, 3);
  assert.equal(pure.mentionMatches(people, '', 'me', 2).length, 2);
  var many = [];
  for (var i = 0; i < 9; i++) many.push({ id: 'p' + i, name: 'P' + i });
  assert.equal(pure.mentionMatches(many, 'p', 'x').length, 6, 'default limit is 6');
  assert.deepEqual(JSON.parse(JSON.stringify(pure.insertMention('hi @Be there', 3, 6, 'Bea'))), { text: 'hi @Bea  there', caret: 8 });
});

test('mention parsing matches on client and server', async function () {
  var env = createEnv();
  env.load('ak-chat-room.js');
  var client = env.window.AppKit.chatRoom.pure;
  var server = await import('../server/chat-room.ts');
  var names = ['Alex', 'Alexandra', 'Ada Lovelace', 'Bea'];
  ['@Alexandra and @alex', 'hi @Ada Lovelace!', 'mail@bea.test @Bea, @Bea2 @bea', '@@Alex @', '(@Alexandra) @Alexander'].forEach(function (text) {
    assert.deepEqual(JSON.parse(JSON.stringify(client.findMentions(text, names))), server.findMentions(text, names), text);
  });
});

test('chatRoom picker opens on @, filters, and shows a colour dot per member but not me', async function () {
  var t = await setup({ opts: { members: PEOPLE } });
  var pure = t.env.window.AppKit.chatRoom.pure;
  var picker = t.q('.ak-room-mentions');
  assert.equal(picker.getAttribute('role'), 'listbox');
  assert.equal(picker.hasAttribute('hidden'), true);
  typeAt(t, 'hi @');
  assert.equal(picker.hasAttribute('hidden'), false);
  assert.deepEqual(optionNames(t), ['Ann', 'Ben', 'Ada Lovelace']);
  assert.equal(t.q('.ak-room-mention-option').getAttribute('role'), 'option');
  assert.equal(t.all('.ak-room-mention-dot')[1].style['--mention'], pure.COLORS[2]);
  typeAt(t, 'hi @a');
  assert.deepEqual(optionNames(t), ['Ann', 'Ada Lovelace']);
  typeAt(t, 'hi @zz');
  assert.equal(picker.hasAttribute('hidden'), true);
  typeAt(t, 'mail@a');
  assert.equal(picker.hasAttribute('hidden'), true, 'no picker after a word character');
});

test('chatRoom picker: a click inserts "@Name " with the caret after it and keeps the focus', async function () {
  var t = await setup({ opts: { members: PEOPLE } });
  typeAt(t, 'hi @b there', 5);
  var option = t.all('.ak-room-mention-option')[0];
  var down = { prevented: 0, preventDefault: function () { this.prevented += 1; } };
  option.dispatch('pointerdown', down);
  option.dispatch('mousedown', down);
  assert.equal(down.prevented, 2);
  option.click();
  var input = t.q('.ak-room-input');
  assert.equal(input.value, 'hi @Ben  there');
  assert.equal(input.selectionStart, 8);
  assert.equal(t.q('.ak-room-mentions').hasAttribute('hidden'), true);
  assert.equal(input.focused, true);
  assert.equal(t.q('.ak-room-send').disabled, false);
});

test('chatRoom picker keys: arrows move, Enter and Tab select, Escape closes, Enter does not send', async function () {
  var t = await setup({ opts: { members: PEOPLE } });
  typeAt(t, '@');
  assert.ok(t.all('.ak-room-mention-option')[0].classList.contains('is-active'));
  key(t, 'ArrowDown');
  assert.ok(t.all('.ak-room-mention-option')[1].classList.contains('is-active'));
  key(t, 'ArrowUp');
  key(t, 'ArrowUp');
  assert.ok(t.all('.ak-room-mention-option')[2].classList.contains('is-active'), 'wraps up');
  var enter = key(t, 'Enter');
  assert.equal(enter.prevented, true);
  assert.equal(t.q('.ak-room-input').value, '@Ada Lovelace ');
  await settle();
  assert.deepEqual(t.calls.send, [], 'Enter picked, it did not send');
  typeAt(t, '@');
  key(t, 'ArrowDown');
  key(t, 'Tab');
  assert.equal(t.q('.ak-room-input').value, '@Ben ');
  typeAt(t, '@');
  key(t, 'Escape');
  assert.equal(t.q('.ak-room-mentions').hasAttribute('hidden'), true);
  assert.equal(key(t, 'Enter').prevented, true, 'with the picker closed Enter sends');
  await settle();
  assert.equal(t.calls.send.length, 1);
});

test('chatRoom picker closes on blur, when the caret leaves the mention, and after a send', async function () {
  var t = await setup({ opts: { members: PEOPLE } });
  var input = t.q('.ak-room-input');
  typeAt(t, 'hi @a');
  input.dispatch('blur', {});
  assert.equal(t.q('.ak-room-mentions').hasAttribute('hidden'), true);
  typeAt(t, 'hi @a');
  input.selectionStart = 2;
  input.dispatch('keyup', { key: 'ArrowLeft' });
  assert.equal(t.q('.ak-room-mentions').hasAttribute('hidden'), true, 'caret before the @');
  typeAt(t, 'hi @a');
  t.submit();
  assert.equal(t.q('.ak-room-mentions').hasAttribute('hidden'), true);
  assert.equal(t.all('.ak-room-mention-option').length, 0);
});

test('chatRoom picker: on touch Enter still breaks the line', async function () {
  var t = await setup({ opts: { members: PEOPLE } });
  t.env.setMedia('(hover: none) and (pointer: coarse)', true);
  typeAt(t, '@');
  var enter = key(t, 'Enter');
  assert.equal(enter.prevented, false);
  assert.equal(t.q('.ak-room-input').value, '@');
});

test('chatRoom without members never opens a picker', async function () {
  var t = await setup();
  typeAt(t, 'hi @');
  assert.equal(t.q('.ak-room-mentions').hasAttribute('hidden'), true);
  assert.equal(key(t, 'Enter').prevented, true);
});

test('chatRoom wraps @Name of a member in a span with that member colour, and is-me for me', async function () {
  var t = await setup({
    messages: [msg('a', 'u1', 'Ann', 'hey @ben and @Ada Lovelace, ask @Me. @Nobody mail@ben.test')],
    opts: { members: PEOPLE }
  });
  var pure = t.env.window.AppKit.chatRoom.pure;
  var spans = t.all('.ak-room-mention');
  assert.deepEqual(spans.map(function (s) { return s.textContent; }), ['@ben', '@Ada Lovelace', '@Me']);
  assert.equal(spans[0].style['--mention'], pure.COLORS[2]);
  assert.equal(spans[1].style['--mention'], pure.COLORS[3]);
  assert.equal(spans[2].style['--mention'], pure.COLORS[0]);
  assert.deepEqual(spans.map(function (s) { return s.classList.contains('is-me'); }), [false, false, true]);
  assert.equal(t.q('.ak-room-text').textContent, 'hey @ben and @Ada Lovelace, ask @Me. @Nobody mail@ben.test');
});

test('chatRoom keeps links working next to a mention and does not touch link text', async function () {
  var t = await setup({
    links: true,
    messages: [msg('a', 'u1', 'Ann', '@Ben see https://example.com/@Ben ok')],
    opts: { members: PEOPLE }
  });
  var links = t.q('.ak-room-text').querySelectorAll('a');
  assert.equal(links.length, 1);
  assert.equal(links[0].textContent, 'https://example.com/@Ben');
  var spans = t.all('.ak-room-mention');
  assert.equal(spans.length, 1);
  assert.equal(spans[0].textContent, '@Ben');
  assert.equal(t.q('.ak-room-text').textContent, '@Ben see https://example.com/@Ben ok');
});

test('chatRoom mention text is never markup, even for a name with < in it', async function () {
  var odd = [{ id: 'me', name: 'Me' }, { id: 'u9', name: '<b>x' }];
  var t = await setup({ messages: [msg('a', 'u1', 'Ann', 'hi @<b>x <img src=x>')], opts: { members: odd } });
  var span = t.q('.ak-room-mention');
  assert.equal(span.textContent, '@<b>x');
  assert.equal(span.children.length, 0);
  assert.equal(t.q('.ak-room-text').textContent, 'hi @<b>x <img src=x>');
  assert.equal(t.q('.ak-room-text').querySelectorAll('b, img').length, 0);
});

test('chatRoom members as a function are read on every render, so a new member shows up', async function () {
  var list = [{ id: 'me', name: 'Me' }, { id: 'u1', name: 'Ann' }];
  var t = await setup({ messages: [msg('a', 'u1', 'Ann', 'hi @Cy')], opts: { members: function () { return list; } } });
  assert.equal(t.all('.ak-room-mention').length, 0);
  list = list.concat([{ id: 'u5', name: 'Cy' }]);
  await t.room.refresh();
  var spans = t.all('.ak-room-mention');
  assert.equal(spans.length, 1);
  assert.equal(spans[0].style['--mention'], t.env.window.AppKit.chatRoom.pure.COLORS[2]);
});
