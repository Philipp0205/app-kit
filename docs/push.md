# Push: service worker, tray and server

Three pieces, all opt-in. An app that uses none of them sees no change.

| Piece | File | Runs in |
| --- | --- | --- |
| Show and click handling | `frontend/ak-sw-push.js` (`AppKitSW.push`) | the service worker |
| Tray cleanup | `frontend/ak-tray.js` (`AppKit.tray`) | the page |
| Throttle | `server/push-throttle.ts` (`createPushThrottle`) | the server |
| Sender | `server/web-push.ts` (`createWebPushSender`) | the server |

The app owns the subscribe route, the subscription storage, the ack route and the copy. The kit ships helpers.

## Worker: `AppKitSW.push`

    importScripts('/app-kit/ak-sw.js');
    importScripts('/app-kit/ak-sw-push.js');
    AppKitSW.push({
      fallback: { title: 'My app', body: 'Something happened', url: '/', tag: 'app' },
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-96.png',
      ackUrl: '/api/push/ack',
      renotify: true
    });

Call it at the top level of `sw.js`: it adds the `push` and `notificationclick` listeners, and browsers only accept listeners added while the script first runs. It adds only `self.AppKitSW.push` and does not change `AppKitSW.setup`.

- **push.** The payload is JSON `{ title, body, url, tag, id }`. A missing field, or a payload that is not JSON, comes from `fallback`. Delivered notifications with the same tag are closed, then the new one is shown (`renotify` only applies when there is a tag). The app badge becomes the number of delivered notifications. With `ackUrl` and an `id` the worker POSTs `{ id }` as JSON. It retries after 1 s, 3 s and 9 s on a network error or a 5xx, never on a 4xx, and never rejects. A notification that failed to show is not acked.
- **notificationclick.** Closes the notification and the other delivered ones with the same `data.url`, syncs the badge, then focuses an open same-origin window (navigating it when it shows another URL, ignoring a rejected `navigate`) or opens a new one.
- Badge and `getNotifications` are best effort (iOS support is partial).

## Page: `AppKit.tray`

    <script src="/app-kit/ak-tray.js"></script>
    <script>AppKit.tray.start();</script>

When the app is in front, delivered notifications and the badge are stale. `AppKit.tray.clean()` closes every delivered notification and clears the badge, only when `Notification.permission === 'granted'`. It never asks for permission and never rejects. `AppKit.tray.start()` cleans now and whenever the page comes back (`visibilitychange` to visible, `pageshow`); it returns `stop()`.

## Server: `createPushThrottle`

    import { createPushThrottle } from "./app-kit/index.ts";
    const throttle = createPushThrottle({ criticalKinds: ["auth", "test"] });
    if (throttle.check(userId, "chat", chatId, Date.now()) === "ok") { /* send */ }

| Option | Default | Meaning |
| --- | --- | --- |
| `collapseMs` | 120000 | The same user and the same `kind:refId` inside this window: `"collapse"`. |
| `maxPerHour` | 10 | Most non-critical allowed pushes per user in the rolling window: more is `"cap"`. |
| `capWindowMs` | 3600000 | Length of the rolling window. |
| `criticalKinds` | none | Kinds that are always `"ok"` and never counted. |

In memory, one process. Only allowed pushes are recorded. Users out of the window are pruned. There is no env switch: an app that wants one in tests passes its own.

## Server: `createWebPushSender`

    import { createWebPushSender, createNoopPushSender, generateVapidKeys } from "./app-kit/web-push.ts";
    const sender = createWebPushSender({ subject: "mailto:me@example.com", publicKey, privateKey, ttl: 7200, urgency: "high" });
    await sender.send({ endpoint, p256dh, auth }, { title, body, url, tag, id });

- Defaults: `ttl` 86400 seconds, `urgency` `'normal'`. Free-now used 2 h and `high`, loaner 24 h and `normal`: pass your own.
- The payload is `JSON.stringify({ title, body, url, tag, id? })`, `id` only when present.
- `createNoopPushSender()` is for when Web Push is not configured. `generateVapidKeys()` makes a key pair.
- A second argument `lib` replaces the package (tests).

**Dependency.** `server/web-push.ts` is the only kit file that loads a package: `web-push`. The kit has no `package.json`, so an app that uses this file adds `web-push` to its own `package.json`. The package is loaded lazily inside the factory, so importing the file works without it, and a missing package throws an `Error` that says to add `web-push`. `server/index.ts` does not re-export `web-push.ts`: import it directly. `push-throttle.ts` uses `node:` built-ins only and is exported from `index.ts`.
