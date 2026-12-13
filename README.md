# app-kit

Shared frontend helpers for Hangry (free-now), Loan some (loaner), and Extrablatt.

- Plain JS and CSS for PWA install prompts and theme-color, plus a service worker script, its page-side register helper, and a manifest script. No push yet. No build step, no runtime dependencies.
- TypeScript server modules for the two TypeScript apps (`server/`): rate limiter, client key, time, HTTP, CSP, static files, health, graceful shutdown. `node:` built-ins only, except `web-push.ts` (loads the `web-push` package).
- A TypeScript auth module for the two TypeScript apps (`server/auth.ts`, see "Auth module" below).
- A chat module: `server/chat.ts` for the two TypeScript apps and `frontend/ak-chat.js` for the pane (see "Chat module" below).
- Shared Playwright behaviour tests (planned).

Apps pin a released git tag, not a branch tip.

## What is in frontend/

| File | What it does |
| --- | --- |
| `theme-color.js` | `AppKit.themeColor`: keeps the browser bar colour equal to the page background. |
| `install-prompt.js`, `install-prompt.css` | `AppKit.installPrompt`: an "install this app" banner (iOS steps, native button, or a menu hint). |
| `app-kit.css` | Safe-area variables (`--ak-safe-top` and friends) and the optional `html.ak-status-strip`. |
| `head.html` | A copy-paste `<head>` snippet: theme-color metas, iOS and Android app metas, manifest link. |
| `ak-tokens.css` | The `--ak-*` design tokens (colour, type, space, radii, motion). Dark default, light on a light phone, `data-ak-scheme` to force one. Also holds the per-app accent and font override points. |
| `ak-base.css` | Optional reset. Does nothing until `<html class="ak-base">`. |
| `ak-components.css` | Class-based components, all prefixed `ak-`, plus the `html.eink` layer. |
| `ak-dom.js` | `AppKit.h` (build elements, text is never parsed as HTML), `AppKit.copyText` and `AppKit.pop` (pop a popup in and out). |
| `ak-sheet.js` | `AppKit.sheet.show`: a bottom sheet with scrim, swipe down, Escape. |
| `ak-toast.js` | `AppKit.toast`: short messages in `#ak-toasts`. They pop in and out. |
| `ak-donate.js` | `AppKit.donate`: a voluntary PayPal tip button and sheet. It only links out. |
| `ak-tabbar.js` | `AppKit.tabbar`: a bottom tab bar with badges, and a short motion when a tab is selected. No routing. |
| `ak-nav.js` | `AppKit.nav.syncOverlayHistory`: Back closes the top overlay instead of leaving the app. |
| `ak-whats-new.js` | `AppKit.whatsNew`: pure helpers for a "what's new" list (`validId`, `normalizeEntries`, `latestId`, `unseenEntries`, `formatEntryDate`, `newerSeen`). No DOM. The entry schema is in `docs/whats-new.md`. |
| `ak-sw.js` | `AppKitSW.setup`: the service worker, loaded with `importScripts` from the app's own `sw.js`. A worker script, not a page script. Adds only `self.AppKitSW`. |
| `ak-sw-register.js` | `AppKit.sw.register` and `AppKit.sw.applyUpdate`: registers the worker and reports a waiting update. Opt-in `AppKit.sw.autoReload` (update check, safe reload, `holdReload`) and `AppKit.sw.isTypingTarget`. Guide: `docs/service-worker.md`. |
| `ak-native.css` | Opt-in native feel under `html.ak-native`: touch feel, glass navbar and tab bar, large title, system font, pull to refresh indicator, page slide, skeleton classes. |
| `ak-native.js` | `AppKit.largeTitle`, `AppKit.scroll.memory` and `.toTop`, `AppKit.pullToRefresh`. |
| `ak-transition.js` | `AppKit.transition.go` (View Transitions with an instant fallback) and `.swipeBack` (edge swipe, installed apps only). |
| `ak-view-transitions.css` | `@view-transition { navigation: auto; }` for multi-page apps. Link it on every page. |
| `ak-swr.js` | `AppKit.swr` and `AppKit.swr.clear`: render the cached value at once, then the fresh one. |
| `ak-chat.js`, `ak-chat.css` | `AppKit.chat.mount` (a chat pane with a send queue and retry) and `AppKit.chat.poll` (a visibility-aware poller). Guide: `docs/chat.md`. |
| `ak-chat-links.js` | `AppKit.chatLinks.find` and `.render` (http/https links in text). `AppKit.chat.mount(el, { links: true })` uses it. Guide: `docs/chat.md`. |
| `ak-clipboard.js` | `AppKit.clipboardImage(data)` and `AppKit.onPasteImage(target, handler, opts)`: take a pasted image. Guide: `docs/gestures.md`. |
| `ak-swipe-dismiss.js`, `ak-swipe-dismiss.css` | `AppKit.swipeDismiss(row, { onDismiss, ... })`: swipe a row left to dismiss it, with an X button for keyboard and mouse. Guide: `docs/gestures.md`. |
| `ak-keyboard.js`, `ak-keyboard.css` | `AppKit.keyboard.start` (soft keyboard: `--ak-kb-offset`, `--ak-vv-height`, `--ak-vv-top`, `html.ak-kb-open`, tab bar hiding, reveal the focused field) and the pure rules `offset`, `isOpen`, `overlapsTabbar`. Guide: `docs/keyboard.md`. |
| `ak-theme.js` | `AppKit.theme` (`get`, `set`, `apply`, `control`, `configure`): a system / dark / light choice on `html[data-ak-scheme]`. Guide: `docs/theme.md`. |
| `ak-sw-push.js` | `AppKitSW.push`: `push` and `notificationclick` handling for the app's `sw.js` (show, tag collapsing, badge, ack with retries). A worker script, adds only `self.AppKitSW.push`. Guide: `docs/push.md`. |
| `ak-tray.js` | `AppKit.tray.clean` and `.start`: close delivered notifications and clear the badge when the app comes to the front. Guide: `docs/push.md`. |
| `ak-image-cache.js` | `AppKit.imageCache({ fetch, max })`: blob URLs for images that need a token (`get`, `peek`, `forget`, `clear`). Guide: `docs/images.md`. |
| `ak-photo.js` | `AppKit.photo.shrink(file, opts)` (phone photo to a small WebP or JPEG blob) and `AppKit.photo.fitEdge`. Guide: `docs/images.md`. |
| `ak-chat-room.js`, `ak-chat-room.css` | `AppKit.chatRoom.mount` (a group chat with reactions, replies, edit and delete) and `AppKit.chatRoom.pure`. Guide: `docs/chat-room.md`. |
| `ak-mascot.js`, `ak-mascot.css` | `AppKit.mascot.mount(button, { art })` (a mascot with moods and a speech bubble: `setMood`, `say`, `destroy`) and `AppKit.mascot.pure`. You bring the art. Guide: `docs/mascot.md`. |
| `ak-speech-bubble.js`, `ak-speech-bubble.css` | `AppKit.speechBubble.show(anchor, { text, onTap })`, a floating bubble beside the mascot, and `AppKit.speechBubble.pure` (the per-day cap helpers). Guide: `docs/speech-bubble.md`. |
| `ak-offline.js` | `AppKit.offline`: `store` (IndexedDB key-value, never throws), `memoryStore`, `net` (online state) and `outbox` (writes kept in order, idempotency keys, retries, conflicts), plus `AppKit.offline.pure`. No routes, no server part. Guide: `docs/offline.md`. |
| `ak-offline-status.js`, `ak-offline-status.css` | `AppKit.offlineStatus.mount({ outbox, net })`: a calm pill with the offline state and the number of changes waiting to sync. Guide: `docs/offline.md`. |

Each script is a plain IIFE and adds only `window.AppKit` (`ak-sw.js` and `ak-sw-push.js` run in a worker and add only `self.AppKitSW`). See `docs/pwa-bars.md` for how the bars work and what the kit cannot fix. Open `demo/index.html` for a demo page, and `demo/design.html` for the design system. `demo/sw/` is a small runnable service worker demo (`node demo/sw/serve.mjs`). `demo/native/` shows the native feel pieces (serve the repo root and open `/demo/native/`). `demo/gestures/` shows swipe to dismiss and paste an image (serve the repo root and open `/demo/gestures/`). `demo/keyboard/` shows the keyboard variables and `demo/theme/` the theme control (same way). `demo/images/` shows the image cache and photo shrinking. `demo/chat-room/`, `demo/mascot/` and `demo/offline/` show the chat room, the mascot and the offline outbox. `tests/helpers/playwright.mjs` has Playwright helpers for app UI tests; it is not synced (copy it, see `docs/gestures.md`).

## Design

The look is Hangry's, shared by all three apps. Each app keeps its own accent colour and may set its own font. This is additive: the v0.1.0 files, classes and variables work as before.

Load order in the page head:

    <link rel="stylesheet" href="/app-kit/ak-tokens.css">
    <link rel="stylesheet" href="/app-kit/ak-base.css">        <!-- optional -->
    <link rel="stylesheet" href="/app-kit/ak-components.css">
    <link rel="stylesheet" href="/app-kit/app-kit.css">

**Tokens.** `ak-tokens.css` defines `--ak-bg`, `--ak-text`, `--ak-muted`, `--ak-surface` (and `-2`, `-3`), `--ak-hairline`, `--ak-danger`, type (`--ak-fs-*`), space (`--ak-s1` to `--ak-s5`), radii (`--ak-radius-*`), chrome (`--ak-tab`, `--ak-tab-icon-size`, `--ak-phone`) and motion (`--ak-duration*`, `--ak-ease-spring`, `--ak-pop-duration`, `--ak-pop-ease`). Dark is the default. On a light phone only the colours change. To force a scheme, set `<html data-ak-scheme="dark">` or `"light"`. That wins over the phone setting. It also defines `--ak-safe-*`, so it works without `app-kit.css`.

**Stacking.** The chrome z-order is a token set: `--ak-z-tabbar` (20) < `--ak-z-sheet-layer` (40) < `--ak-z-toast` (60). Inside the sheet layer the scrim (`--ak-z-scrim`, 30) sits under the sheet (`--ak-z-sheet`, 31). The layer has its own z-index, so an open sheet covers the tab bar. Apps no longer need their own `.ak-sheet-layer { z-index }` rule. Keep any app fixed bars below `--ak-z-sheet-layer`.

**Contrast.** Muted, danger and accent text reach WCAG AA (4.5:1) on the page surfaces in both schemes, and the error toast too. A test checks this.

**Accent and font.** Set these after the kit CSS. Nothing else needs to change:

    :root {
      --ak-accent: #e3166b;         /* main accent */
      --ak-accent-2: #ff4d8d;       /* focus ring */
      --ak-accent-strong: #c40e52;  /* deeper accent */
      --ak-accent-ink: #ffffff;     /* text on an accent fill */
      --ak-font: Inter, system-ui, sans-serif;
      --ak-font-article: Georgia, serif;   /* Extrablatt, for long text */
    }

The defaults are Hangry pink. Light and dark each have their own accent, so an app that supports both sets it twice: in `@media (prefers-color-scheme: light)`, and for `html[data-ak-scheme="dark"]` and `html[data-ak-scheme="light"]` if it forces a scheme. Loan some, for example, sets `--ak-accent`, `--ak-accent-2` and `--ak-accent-strong` to `#00857a` in light and `#2bb3a3` in dark, and `--ak-font` to Inter if it wants it.

**Classes.** Every component class starts with `ak-` (`ak-btn`, `ak-chip`, `ak-sheet`, `ak-tabbar`, `ak-input`, `ak-grad-0` to `ak-grad-13`, and so on). The CSS never styles a bare element, so including it does not change existing markup. The reset in `ak-base.css` only applies once the page adds `ak-base` to `<html>`.

**JS helpers.** Plain scripts, no modules, no build. Load `ak-dom.js` first (the sheet and tab bar do not need it, but the demo and most apps use `AppKit.h` with them):

    <script src="/app-kit/ak-dom.js"></script>
    <script src="/app-kit/ak-sheet.js"></script>
    <script src="/app-kit/ak-donate.js"></script>
    <script src="/app-kit/ak-toast.js"></script>
    <script src="/app-kit/ak-tabbar.js"></script>
    <script src="/app-kit/ak-nav.js"></script>

- `AppKit.h(tag, attrs, ...children)`: text is always a text node. `AppKit.copyText(text)` returns a Promise of true or false. `AppKit.pop.in(el)` and `AppKit.pop.out(el)` pop a popup in and out (`.ak-pop`, `--ak-pop-duration`, `--ak-pop-ease`). `out` returns a Promise, then hides a menu or removes any other element. Reduced motion: fade only.
- `AppKit.sheet.show(node, { head, onClose, focus })` returns `{ close }`, or `null` if a sheet is already open. Optional: `snaps`, `snap`, `scaleBackground`, and `snapTo(index)` on the result (see "Native feel"). Closing slides down from where the sheet is, with no jump back first.
- `AppKit.donate.button({ url, label })` and `AppKit.donate.show({ url, appName, text, amounts })`: `url` must be https on `paypal.me`, `www.paypal.me` or `www.paypal.com`, else it throws. `show` opens a sheet with a note, optional amount chips (`{url}/{amount}EUR`) and a "Donate with PayPal" link. It only links out; there are no payments in the kit. Needs `ak-dom.js` and `ak-sheet.js` first.
- `AppKit.toast(message, { kind, ms })`. Kind `'error'` uses `role="alert"`. The toast pops in, stays `ms`, then pops out (140 ms) and is removed. It uses `AppKit.pop.out` when `ak-dom.js` is loaded, and works alone without it.
- `AppKit.tabbar({ tabs, active, onSelect, badge, badgeLabel, label })` returns `{ el, update }`. The kit does no routing. The badge has `role="img"` and an aria-label. A count is named `"{text} {badgeLabel}"`, for example `"3 new"` or `"99+ new"`, and `badgeLabel` defaults to `'new'`. Custom text such as `"new"` is used as the label as it is. Optional: `onReselect`, `scrollTopOnReselect`, `scroller`, `rememberScroll` (see "Native feel"). Every icon gets the class `ak-tab-icon` (size `--ak-tab-icon-size`, 26px), and a string icon is wrapped in a span and set as text, so an inline SVG markup string shows as text: pass inline SVG icons as DOM nodes (a real SVG element, or one built with `AppKit.h`). A real switch through `update({ active })` adds `ak-tab-in` to the new tab for the length of its animation. `AppKit.tabbar.animateIn(el)` and `AppKit.tabbar.animatePage(el)` (`ak-tab-in` / `ak-page-in`) do the same for an app with its own tab bar and for its pages.
- `AppKit.nav.syncOverlayHistory({ depth, onPop })`: `depth` is a number or a function that returns how many overlays are open. Call it after every render.

**Server pages (Extrablatt Kindle, legal, billing).** Include `ak-tokens.css` and `ak-components.css` only. No JS is needed. Add `class="eink"` to `<html>` for e-ink.

**E-ink.** `html.eink` (in `ak-components.css`) turns the kit greyscale and high contrast. Colours go to black and white, the accent is black, there is no blur, no shadow and no press motion, radii are 4 to 8px, and tap targets are at least 52px.

## Getting the files into an app

This repo is public. Apps copy the files with the sync script instead of installing from a git tag in CI, so builds never fetch the kit. Run it on your own machine and commit the result:

    scripts/sync.sh <tag> <dest-dir>

It fetches the tag with `gh api repos/Philipp0205/app-kit/tarball/<tag>` (or `git clone --depth 1 --branch <tag>` if `gh` is not usable), copies `frontend/` into the destination, and writes `<dest-dir>/VERSION` with the tag. Files that are no longer in the kit are removed. It is safe to run again. For the TypeScript server modules, see "Syncing the TS apps" below.

Copy `frontend/head.html` into the page head by hand. It is a snippet, not a file to serve.

## Service worker and manifest

`frontend/ak-sw.js` is a reusable service worker (network-first shell, cache-first runtime rules, `/api/` untouched, no automatic `skipWaiting`), `frontend/ak-sw-register.js` registers it and reports updates, and `scripts/manifest.mjs` writes `manifest.webmanifest`. Adoption steps, options, update flow and the manifest script: [docs/service-worker.md](docs/service-worker.md).

    scripts/sync.sh v0.5.0 public/app-kit    # brings ak-sw.js and ak-sw-register.js

Server notes: serve `sw.js` from the scope root with `Content-Type: text/javascript` and `Cache-Control: no-cache`, and `manifest.webmanifest` as `application/manifest+json`. Bump `?v=` on the manifest link when it changes. Apps already on Workbox (Hangry) keep their build.

## Native feel

Opt-in pieces that make an installed app behave more like a phone app: page transitions and an edge swipe back, sheets with snaps and a scaled background, touch feel, glass bars with a large title, scroll memory, pull to refresh, and `AppKit.swr` with skeletons for instant screens. An app that syncs this and changes nothing looks and behaves as before. Link `ak-native.css` and add `class="ak-native"` to `<html>` to turn on the CSS. Guide, options and iOS limits: [docs/native-feel.md](docs/native-feel.md). Under `html.ak-native` tab bar items dip the icon on press instead of dimming, and popups, toasts and card menus pop in and out (see the guide, "Tab bar motion" and "Popups").

    <link rel="stylesheet" href="/app-kit/ak-native.css">
    <script src="/app-kit/ak-native.js"></script>
    <script src="/app-kit/ak-transition.js"></script>
    <script src="/app-kit/ak-swr.js"></script>

## Server modules (TS)

`server/` holds the plumbing Hangry (free-now) and Loan some (loaner) both wrote by hand. It is TypeScript on `node:` built-ins only: no `package.json`, no build step, and no dependencies except that `web-push.ts` loads the `web-push` package, which an app that uses it adds to its own `package.json`. The apps keep their own route tables. The kit has no router and no request wrapper that swallows your routing.

| Module | One line |
| --- | --- |
| `rate-limit.ts` | `createRateLimiter`: fixed window per key with `hit`, `resetIn`, a `maxKeys` bound and pruning. The clock is the `now` you pass in. |
| `client-key.ts` | `clientKey(req)`: the rightmost `X-Forwarded-For` hop (Railway appends the real client), else the socket address. |
| `time.ts` | `isoDate`, `addDays`, `isCalendarDate`, `daysBetween`, `isTimeZone`, `assertTimeZone`, `zonedParts`, `zonedDateTime` (DST safe), `endOfDay`. No label formatters. |
| `http.ts` | `HttpError`, `SECURITY_HEADERS`, `sendJson`, `sendEmpty`, capped `readBody`, `readJson`, `sendError`. A body over the cap is drained and answered with 413. |
| `csp.ts` | `buildCsp`: a CSP header from your own per-directive allowlists, strict defaults, throws on injection. |
| `static.ts` | `serveStatic(root, options)`: GET and HEAD, no path escape (`..`, NUL, symlinks), SPA fallback, configurable caching. |
| `health.ts` | `healthHandler`: `GET /api/health` is `{"ok":true}`, other methods 405, other paths untouched. |
| `shutdown.ts` | `installGracefulShutdown`: closes the server on SIGTERM and SIGINT, force-exits after 8 s, runs your `onClose` once. |
| `chat.ts` | `createChat` (post, thread, mark read, unread counts, mute over your `ChatStore`), `cleanChatText`, `createChatPushBatcher` and `CHAT_SQLITE_SCHEMA`. Guide: `docs/chat.md`. |
| `chat-room.ts` | The rules of a group chat with reactions, replies, edit and delete: `CHAT_ROOM_REACTIONS`, `planReaction`, `summarizeReactions`, `quoteOf`, `checkEdit`, `checkDelete`, `checkReact`. No storage. Guide: `docs/chat-room.md`. |
| `push-throttle.ts` | `createPushThrottle`: collapse the same `kind:refId` and cap pushes per user per hour, with your own `criticalKinds`. Guide: `docs/push.md`. |
| `web-push.ts` | `createWebPushSender`, `createNoopPushSender`, `generateVapidKeys`. The one module that loads a package (`web-push`, add it to your own `package.json`). Not in `index.ts`: import it directly. Guide: `docs/push.md`. |
| `images.ts` | `sniffImage` (JPEG, PNG or WebP by magic bytes) and `createImageStore({ dir, prefix })` (`write`, `read`, `remove`, `sweep`). Guide: `docs/images.md`. |

Full export list: `server/README.md`. The Java side of the same rules (limiter, client key, health, error JSON, security headers) is in `docs/java-conventions.md`.

**Node version.** The files are plain `.ts` that run on Node's type stripping: Node >= 22.18, or 24 (the kit's own tests run on 24). Apps that run under `tsx` work too. The code uses only erasable syntax (no enums, namespaces or constructor parameter properties) and relative imports end in `.ts`.

**Import.**

    import { clientKey, createRateLimiter } from "./app-kit/index.ts";

An app whose `tsconfig.json` type-checks these files needs `"allowImportingTsExtensions": true` (with `"noEmit": true`, or `"rewriteRelativeImportExtensions": true`), and `"module": "nodenext"` or similar. The kit's files are not compiled separately. They live in your source tree like your own.

**Example.** One `node:http` server with the pieces wired together. The route table is the app's own:

    import http from "node:http";
    import {
      buildCsp, clientKey, createRateLimiter, healthHandler, HttpError,
      installGracefulShutdown, readJson, sendError, sendJson, serveStatic,
    } from "./app-kit/index.ts";

    const csp = buildCsp({
      "script-src": ["'self'"],
      "style-src": ["'self'", "'unsafe-inline'"],
      "img-src": ["'self'", "data:"],
      "connect-src": ["'self'"],
    });
    const limiter = createRateLimiter({ limit: 10, windowMs: 60_000 });
    const files = serveStatic("public", { htmlCacheControl: "no-cache" });

    const server = http.createServer(async (req, res) => {
      try {
        res.setHeader("content-security-policy", csp);
        if (healthHandler(req, res)) return;

        const { pathname } = new URL(req.url ?? "/", "http://localhost");
        if (req.method === "POST" && pathname === "/api/feedback") {
          if (!limiter.hit(clientKey(req), Date.now())) {
            throw new HttpError(429, "slow down", "rate_limited");
          }
          const body = await readJson(req, { max: 4096 });
          sendJson(res, 200, { received: Object.keys(body).length });
          return;
        }
        if (await files(req, res, pathname)) return;
        throw new HttpError(404, "not found");
      } catch (error) {
        sendError(res, error);
      }
    });

    server.listen(3000, "0.0.0.0");
    installGracefulShutdown({ server, onClose: () => db.close() });

`healthHandler` and `serveStatic` answer or return `false`, so the app decides the order. `res.setHeader` before `sendJson` keeps the CSP, because `sendJson` only adds its own headers. `serveStatic` also sets the shared security headers. A 429 with `Retry-After` is a `sendJson(res, 429, { error }, { "retry-after": ... })` call using `limiter.resetIn`.

### Auth module

`server/auth.ts` (with `auth-code.ts` and `mailer.ts`): sign-up with a mandatory email, recovery-code login, a verify-email link, a lost-code link by mail, and sessions. One `createAuth(...)` object. The kit owns no schema: the app implements the 14-method `AuthStore` over its own tables. Design, store contract and rules: [docs/auth.md](docs/auth.md).

    import { createAuth, resendMailer, createRateLimiter, clientKey, needsEmail, readJson, sendJson } from "./app-kit/index.ts";

    const auth = createAuth({
      store: sqliteAuthStore(db),               // the app's ~15 small queries
      mailer: process.env.RESEND_API_KEY ? resendMailer({ apiKey: process.env.RESEND_API_KEY, from: process.env.MAIL_FROM! }) : undefined,
      limiter: createRateLimiter({ limit: 10, windowMs: 10 * 60_000 }),
      linkUrl: (kind, token) => `${origin}/${kind === "verify" ? "verify" : "recover"}#t=${token}`,
      appName: "Loan some",
    });

    // POST /api/auth/start
    const r = await auth.signup({ name, email });
    if (!r.ok) throw new HttpError(400, "that email does not look right");
    const { token } = await auth.startSession(r.user.id);
    sendJson(res, 200, { token, recoveryCode: r.recoveryCode, user: r.user });

    // every authed route
    const user = await auth.userForToken(bearer);
    if (!user) throw new HttpError(401, "sign in");
    if (needsEmail(user) && !isAddEmailRoute) throw new HttpError(403, "add an email first");

### Chat module

`server/chat.ts` and `frontend/ak-chat.js` with `ak-chat.css`: one chat per id, a thread, unread counts, mute, a push batcher (many messages become one notice per recipient and chat), and a browser pane with a send queue, retry and a visibility-aware poller. The kit owns no schema and no routes, and it does not check membership: the app implements the six-method `ChatStore` and calls the kit after its own access check. Store contract with SQL for the suggested schema, the batcher rules and the frontend options: [docs/chat.md](docs/chat.md).

    import { createChat, createChatPushBatcher } from "./app-kit/index.ts";

    const chat = createChat({ store: sqliteChatStore(db) });          // the app's small queries
    const batcher = createChatPushBatcher({ send: (push) => sendWebPush(push.userId, push.body) });

    // POST /api/groups/:id/chat, after the membership check
    const r = await chat.post(chatId, { id: user.id, name: user.name }, body.text);
    if (!r.ok) throw new HttpError(400, "message not accepted", r.reason);
    batcher.schedule({ chatId, recipients: otherMembers, body: `${user.name}: ${r.message.body}` });

    // in the page
    AppKit.chat.mount(el, { meId: me.id, load: loadThread, send: postMessage, markRead: markThreadRead });

### Syncing the TS apps

The repo is public, and the apps copy-sync it. There are no git-tag installs in CI. Run both commands on your own machine and commit the result:

    scripts/sync.sh v0.3.0 public/app-kit              # frontend/ into the static dir
    scripts/sync.sh --server v0.3.0 src/app-kit        # server/ into the source tree

`--server` works like the frontend mode: the same tag check, the same refusal of a non-empty destination without a `VERSION` file, the same `gh` then `git clone` fetch. It copies `server/` instead of `frontend/`, writes `src/app-kit/VERSION`, and removes files that are no longer in `server/`. A tag older than v0.3.0 has no `server/` and fails with `tag '...' has no server/ directory`. Each destination has its own `VERSION` file with the tag it came from, so the frontend and the server copies can be on different tags, but keep them equal where you can.

Extrablatt (Java) does not take the TypeScript code. It uses the docs only: `docs/whats-new.md` for the changelog entry schema and `docs/java-conventions.md` for the limiter, client key, health and error conventions.

### What's new

`frontend/ak-whats-new.js` and `docs/whats-new.md`: a changelog entry is `{ id, date, title, bullets }`, newest first, with a stored "seen" id. The kit ships the helpers and the schema, no UI.

    <script src="/app-kit/ak-whats-new.js"></script>
    var entries = AppKit.whatsNew.normalizeEntries(json);
    var fresh = AppKit.whatsNew.unseenEntries(entries, localStorage.getItem('seen'));
    // an empty seen id gives every entry, an unknown seen id gives none

The doc also maps Extrablatt's `{ releases: [...] }` changelog to this shape.

## Hangry (free-now)

Static dir: `public/app-kit`.

    scripts/sync.sh v0.1.0 public/app-kit

In the page head and before the end of the body:

    <link rel="stylesheet" href="/app-kit/app-kit.css">
    <link rel="stylesheet" href="/app-kit/install-prompt.css">
    <script src="/app-kit/theme-color.js" defer></script>
    <script src="/app-kit/install-prompt.js" defer></script>

Init, after those scripts have run. Hold the banner back until onboarding is done:

    AppKit.themeColor.start();
    AppKit.installPrompt.init({
      appName: 'Hangry',
      iconUrl: '/icons/icon-192.png',
      dismiss: { days: 3 },
      shouldShow: function () {
        return isOnboarded();   // your own check. Return false while onboarding is open.
      }
    });

`shouldShow` only holds the banner back. It cannot show it when the app is installed or the banner was closed. The kit never stores an "installed" flag, so removing the app brings the prompt back.

## Loan some (loaner)

Static dir: `public/app-kit`.

    scripts/sync.sh v0.1.0 public/app-kit

Tags:

    <link rel="stylesheet" href="/app-kit/app-kit.css">
    <link rel="stylesheet" href="/app-kit/install-prompt.css">
    <script src="/app-kit/theme-color.js"></script>
    <script src="/app-kit/install-prompt.js"></script>

Init, once, when the app starts. The banner is added to `document.body`, so a router that redraws the page does not remove it:

    AppKit.themeColor.start();
    AppKit.installPrompt.init({
      appName: 'Loan some',
      iconUrl: '/icons/icon-192.png'
    });

`theme-color.js` replaces loaner's own `theme-color.js`. It reads both `rgb(15, 28, 31)` and `rgb(15 28 31)`, so the bar no longer sticks on dark.

## Extrablatt

Static dir: `static/app-kit` (a Spring Boot app, so `src/main/resources/static/app-kit`).

    scripts/sync.sh v0.1.0 src/main/resources/static/app-kit

Tags, deferred like the app's other script:

    <link rel="stylesheet" href="/app-kit/app-kit.css">
    <script src="/app-kit/theme-color.js" defer></script>

Init. Extrablatt skips the bar colour on its e-ink layout:

    AppKit.themeColor.start({
      skip: 'html.eink',
      media: ['(max-width: 719px)']
    });

Extrablatt has no install prompt today. To add one, include `install-prompt.css` and `install-prompt.js` and call `AppKit.installPrompt.init({ appName: 'Extrablatt' })` the same way as above.

## API

Offline globals (details in [docs/offline.md](docs/offline.md)):

- `AppKit.offline.store(dbName, names)`: returns `{ get, put, del, all, clear }`, all Promises, `null` or `[]` when IndexedDB is missing. `AppKit.offline.memoryStore()`: the same in memory.
- `AppKit.offline.net`: `offline()`, `markOnline()`, `markOffline()`, `on(fn)`. `AppKit.offline.createNet()`: a separate state.
- `AppKit.offline.outbox({ store, send, classify, onConflict, onDrained, name, net, delays, intervalMs })`: returns `{ add, list, count, drain, start, stop, on }`.
- `AppKit.offline.pure`: `classify`, `delayFor`, `nextSeq`.
- `AppKit.offlineStatus.mount({ outbox, net, parent, copy, syncedMs })`: returns `{ destroy }`. `AppKit.offlineStatus.pure.textFor(state, copy)`.

Native feel globals (details in [docs/native-feel.md](docs/native-feel.md)):

- `AppKit.transition.go(update, { direction })`: returns a Promise. `AppKit.transition.swipeBack({ onBack, edge, threshold, target, force })`: returns `{ destroy }`.
- `AppKit.largeTitle(titleEl, { navbar, scroller })`: returns `{ destroy }`.
- `AppKit.scroll.memory({ el })`: returns `{ save, restore, forget }`. `AppKit.scroll.toTop(el, { smooth })`.
- `AppKit.pullToRefresh({ onRefresh, el, threshold, minMs })`: returns `{ destroy }`.
- `AppKit.swr(key, fetcher, render, { maxAge, onError })`: returns a Promise. `AppKit.swr.clear(key)`.

`AppKit.themeColor.start(opts)`

- `skip`: a function (skip when it returns true) or a selector string such as `'html.eink'`.
- `media`: extra media queries to listen for, for example `['(max-width: 719px)']`. `(prefers-color-scheme: dark)` is always watched.

`AppKit.themeColor.toHex(value)`: turns `rgb()` or `rgba()` (comma or space form) into `'#rrggbb'`. Fully transparent and unknown values give `null`.

`AppKit.installPrompt.init(opts)`, `.show()`, `.hide()`

- `appName` (default `'this app'`), `iconUrl` (optional), `storageKey` (default `'ak-install-prompt-dismissed'`).
- `dismiss`: `'session'` (default) or `{ days: n }`.
- `shouldShow`: a function. Return false to hold the banner back.
- `mount`: the element to prepend to (default `document.body`).
- `iosNonSafari`: `'open-in-safari'` (default) or `'share-steps'`. Other iOS browsers (Chrome, Firefox, Edge, in-app) show the "open in Safari" hint by default. With `'share-steps'` they show the same Share / Add to Home Screen steps as Safari. Safari is unchanged.
- Text: `title`, `text`, `installLabel`, `closeLabel`, `iosShareStep`, `iosAddStep`, `iosSafariHint`, `genericHint`.
- `show()` forces the banner even if it was closed. It never shows when the app is installed.
- `hide()` closes the banner and records it as set by `dismiss`.

## Checks

`scripts/check.sh` runs `node --check` on `frontend/*.js`, `bash -n` and `shellcheck` (if installed) on `scripts/*.sh`, and the tests with `node --test`: `tests/*.test.mjs` (including the service worker, register and manifest tests, which import `scripts/manifest.mjs`) and the TypeScript server tests in `tests/server/*.test.ts` (Node type stripping, so Node >= 22.18 or 24). It does not `node --check` `scripts/*.mjs`; the tests import the manifest script instead.
