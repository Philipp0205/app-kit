# app-kit offline, 0.10.0

Files: `frontend/ak-offline.js` (`AppKit.offline`), `frontend/ak-offline-status.js` and `frontend/ak-offline-status.css` (`AppKit.offlineStatus`). Demo: `demo/offline/index.html`. Staged and tested in Boxophil first, like the chat room and the mascot.

For an app that is used where the connection drops: a lift, a basement, a field. Reads come from a local copy, writes wait in an outbox and go out in order when the network is back. The kit ships the generic parts: a small key-value store on IndexedDB, an online state, the outbox, and a calm status pill.

    <link rel="stylesheet" href="/app-kit/ak-tokens.css">
    <link rel="stylesheet" href="/app-kit/ak-offline-status.css">
    <script src="/app-kit/ak-offline.js"></script>
    <script src="/app-kit/ak-offline-status.js"></script>

    var store = AppKit.offline.store('my-app', ['responses', 'outbox']);
    var outbox = AppKit.offline.outbox({
      store: store,
      send: function (record) {
        return fetch(record.path, {
          method: record.method,
          headers: { 'Content-Type': 'application/json', 'Idempotency-Key': record.key },
          body: JSON.stringify(record.body),
        }).then(function (r) { return r.status; }, function () { return 0; });
      },
      onConflict: function (record, status) { /* tell the user this change was refused */ },
    });
    outbox.add({ method: 'PUT', path: '/api/items/7', body: { name: 'x' } });
    outbox.start();
    AppKit.offlineStatus.mount({ outbox: outbox, net: AppKit.offline.net });

Plain ES5, no build step, no imports. `ak-offline.js` adds only `window.AppKit.offline`, `ak-offline-status.js` only `window.AppKit.offlineStatus`.

## What is in and out

In: the store, the online state, the outbox (order, idempotency keys, retries, conflicts) and the pill.

Out, on purpose. The kit has no routes, no server dedupe and no response overlay. The app owns:

- **Which writes may queue.** A queued write is sent later, maybe hours later. Queue only writes that are safe to apply late. Anything that needs the answer now (a purchase, a sign-in) should fail visibly instead.
- **How to show queued changes before they sync.** The kit does not patch the cached responses. The app reads `outbox.list()` and shows the change itself (a "pending" row, or an overlay on the cached list).
- **The server side.** Honouring the `Idempotency-Key` header (below), and answering with the right status codes.

## AppKit.offline

### Store

`AppKit.offline.store(dbName, names)` is one IndexedDB database (version 1) with one object store per name. Keys are out of line. Every call returns a Promise.

- `get(store, key)`: the value, or `null`.
- `put(store, key, value)`: `true` when the value was kept.
- `del(store, key)`: `true`.
- `all(store)`: `[{ key, value }]` in key order.
- `clear()`: empties every store.

When IndexedDB is missing or throws (some private modes), every call resolves to `null`, or `[]` for `all`, so the app still works online. `AppKit.offline.memoryStore()` has the same API in memory, for tests, demos and browsers without IndexedDB.

### Net

`AppKit.offline.net` is the online state. `offline()` is true when the browser says so (`navigator.onLine`) or after `markOffline()`, until `markOnline()` or the window `online` event. `markOnline()` and `markOffline()` are for your own fetch code: call `markOffline()` when a request fails with a network error, `markOnline()` when one gets through. `on(fn)` calls `fn(offline)` only when the state changes and returns an off function. `browserOffline()` is the browser's answer alone. `AppKit.offline.createNet()` makes a separate state (tests).

### Outbox

`AppKit.offline.outbox(opts)`:

| Option | Default | Meaning |
| --- | --- | --- |
| `store` | required | A store (IndexedDB or memory). |
| `send(record)` | required | Sends one record and resolves to the HTTP status, or `0` for a network error. A rejection counts as `0`. Send `record.key` as the `Idempotency-Key` header. |
| `classify(status)` | `pure.classify` | Returns `'done'`, `'conflict'` or `'retry'`. |
| `onConflict(record, status)` | none | Called when a record is dropped as a conflict. |
| `onDrained(count)` | none | Called when the queue became empty after sending. |
| `name` | `'outbox'` | The object store name. |
| `net` | `AppKit.offline.net` | The online state. |
| `delays` | `[5000, 15000, 60000]` | Retry waits in ms. The last one repeats. |
| `intervalMs` | `20000` | The background drain interval. |

It returns:

- `add(record)`: queues at the end, resolves to the stored record. It rejects with `Could not save on this device` when the store could not keep it.
- `list()`: the records, oldest first. `count()`: how many.
- `drain()`: sends the queue now. Resolves `{ sent, conflicts, left }`.
- `start()`: drains now, on `online`, on `focus`, when the page becomes visible, when the net comes back, and every 20 s. `stop()` undoes it.
- `on(fn)`: calls `fn(count)` after every add and delete. Returns an off function.

### Record shape

The app gives any fields it needs (the examples use `method`, `path`, `body`). `add` fills these:

| Field | Meaning |
| --- | --- |
| `key` | The idempotency key (a UUID, or a random string when `crypto.randomUUID` is missing). Kept if the app passes one. |
| `seq` | The order, oldest first. One more than the highest seq in the queue. It is also the store key. |
| `at` | `Date.now()` when queued. Kept if the app passes one. |
| `tries` | Failed attempts so far, starting at 0. |

### Retries and conflicts

`drain()` sends one record at a time in `seq` order. Two drains never run at once: a second call returns the running one. A drain while `net.offline()` does nothing and resolves with the queue size as `left`. By default `classify` says:

| Status | Verdict | What happens |
| --- | --- | --- |
| 2xx | `done` | The record is removed. |
| `0` (network), 401, 408, 429, 5xx | `retry` | `tries` goes up, the queue stops here, and a new try comes after 5 s, then 15 s, then 60 s each time. The record keeps its key and its place. |
| other 4xx | `conflict` | The record is removed, `onConflict(record, status)` is called, and the queue goes on. |

A 401 retries so a record is not lost while the user signs in again. `onDrained(count)` runs when a drain leaves the queue empty and it sent or dropped at least one record.

`AppKit.offline.pure` holds the logic without DOM: `classify(status)`, `delayFor(tries, delays?)` and `nextSeq(records)`.

## Idempotency-Key contract (server)

A retry can follow a request that reached the server whose answer was lost. The same record is then sent again with the same `Idempotency-Key`. For every queued route the server must:

1. Read the `Idempotency-Key` header.
2. Look up `(user, key)`. If there is a stored reply, return that status and body again, and do nothing else.
3. Otherwise do the work, store the reply under `(user, key)` in the same transaction as the work, and return it.
4. Keep the stored replies for a few days, then delete them.

The key is per user: two users may send the same key. Never replay a reply to a different user. A reply that was an error you want the client to retry (5xx) should not be stored.

A suggested SQLite table:

    CREATE TABLE idempotency (
      user_id    TEXT    NOT NULL,
      key        TEXT    NOT NULL,
      status     INTEGER NOT NULL,
      body       TEXT    NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (user_id, key)
    );
    CREATE INDEX idempotency_created ON idempotency (created_at);
    -- sweep, for example once a day: DELETE FROM idempotency WHERE created_at < ?  (now minus 3 days)

## AppKit.offlineStatus

A small pill under the top safe area. It never takes taps. It needs an outbox and a net.

`AppKit.offlineStatus.mount({ outbox, net, parent?, copy?, syncedMs? })` returns `{ destroy }`.

| Option | Default | Meaning |
| --- | --- | --- |
| `outbox`, `net` | required | The outbox and the net it watches. |
| `parent` | `document.body` | Where the pill is added. |
| `copy` | English | Overrides any of `offline`, `pending(n)`, `synced`, `join`. |
| `syncedMs` | `2500` | How long the synced text stays. |

The pill is `div.ak-offline-pill`, `role="status"` with `aria-live="polite"`, plus `data-offline-pill` and `data-pending-count`. `data-state` is `offline`, `synced`, `pending` or `idle`. It shows `Offline` while offline, `1 change waiting to sync` or `n changes waiting to sync` while records wait (joined with ` · ` when both apply), and `All changes synced` for `syncedMs` after the queue drains. Otherwise it is `hidden`. The CSS uses kit tokens with fallbacks and fades in only when motion is allowed. `AppKit.offlineStatus.pure.textFor({ offline, count, synced }, copy)` is the text logic without DOM.

## With the service worker and `AppKit.swr`

**ak-sw.js.** The worker caches the app shell, not data (`/api/` stays network-only, see `docs/service-worker.md`). The shell must list every file the page needs, and that includes every module the app imports: `ak-offline.js`, `ak-offline-status.js`, `ak-offline-status.css` and the app's own scripts. A module that is missing from `shell` is a network request, so offline the app is a blank page. Bump the worker `version` when the list changes.

**AppKit.swr.** `AppKit.swr` keeps list copies in `localStorage` for an instant first paint and revalidates in the page. That is the right place for small read copies. Use the IndexedDB store here for what `localStorage` is bad at: the outbox (ordered, larger, must survive), and bigger or more numerous cached responses. The two do not conflict. Do not cache the same API URL in both the worker and swr (see "Data cache with `AppKit.swr`" in `docs/service-worker.md`).
