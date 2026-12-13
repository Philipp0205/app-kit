# Changelog

## 0.10.0 (unreleased)

Minor and additive: the chat room, the mascot and the offline modules, staged and tested in Boxophil. Nothing is breaking. `AppKit.chat` (`ak-chat.js`) and `server/chat.ts` are unchanged. The kit owns no routes, no schema and no art: the app wires its own routes, storage and permission checks, and brings its own mascot SVG.

### Speech bubble

- `frontend/ak-speech-bubble.js` and `frontend/ak-speech-bubble.css` (new): `AppKit.speechBubble.show(anchor, { text, onTap?, hideAfterMs?, label? })` returns `{ hide }`, plus `AppKit.speechBubble.hide()`. A floating bubble beside the anchor (mascot), inside its `offsetParent`, one at a time, hides after 6000 ms by default. `AppKit.speechBubble.pure` (`localDay`, `readShown`, `canShowToday`, `nextShown`) holds the "at most N shows per local day" rules. Adopted from Spontaco's taco bubble, without its copy. Keyboard: the bubble has `tabindex="0"`, Enter and Space act like a tap, and focus shows a ring.
- Docs: `docs/speech-bubble.md`, `README.md`. The mascot demo has a button that shows the bubble.
- Tests: `tests/speech-bubble.test.mjs`.

### Chat room

- `frontend/ak-chat-room.js` and `frontend/ak-chat-room.css` (new): `AppKit.chatRoom.mount(el, { meId, load, send, react?, edit?, remove?, markRead?, poll?, pollMs?, maxLength?, formatTime?, copy? })` returns `{ refresh, destroy }`, and `AppKit.chatRoom.pure` (`REACTIONS`, `COLORS`, `colorFor`, `dayKey`, `dayLabel`, `needsDayLine`, `isGrouped`, `toggleReaction`, `snippet`, `swipeReady`, `movedTooFar`, `enterSends`). Rows with a coloured bar and name, grouping, day lines, seven quick reactions (long press or hover button, pills that toggle), swipe or button reply with a quote, edit, delete, copy, pending and failed messages with retry. English default copy, every string overridable through `copy`. Kit tokens only (`--ak-*`). Text is set with `textContent` (links through `AppKit.chatLinks` when loaded).
- `server/chat-room.ts` (new): `CHAT_ROOM_REACTIONS`, `isAllowedReaction`, `planReaction`, `summarizeReactions`, `snippetOf`, `QUOTE_MAX`, `quoteOf`, `checkEdit`, `checkDelete`, `checkReact`, and the types `ReactionSummary`, `Quote`, `Refusal`. Storage-free. Re-exported from `server/index.ts`.
- Docs: `docs/chat-room.md` (what is in and out, the options, the server rules, suggested SQLite tables), `README.md`, `server/README.md`. `demo/chat-room/index.html` (new, linked from `demo/index.html`).
- Members, colors and mentions (additive): the new mount option `members` (an ordered `[{ id, name }]` or a function returning it) gives each member a unique color (`COLORS[index % 12]`, hash fallback for unknown ids) on rows, quotes and the reply preview, opens an `@` picker above the composer (new copy key `mentionsLabel`), and wraps `@Name` of a member in `.ak-room-mention` (`is-me` for me) in messages. `pure` gains `findMentions`, `mentionAt`, `mentionMatches`, `insertMention`, and `colorFor(id, ids?)`. `server/chat-room.ts` gains `findMentions`, `mentionedIds` and the type `MentionHit`; the kit sends no alert, the app calls `mentionedIds` on its send route. Without `members` nothing changes. The fake-dom `setSelectionRange` now records `selectionStart` and `selectionEnd`. The demo has a members list.
- Tests: `tests/chat-room.test.mjs`, `tests/server/chat-room.test.ts`, and the new exports in `tests/server/index.test.ts`.

### Mascot

- `frontend/ak-mascot.js` and `frontend/ak-mascot.css` (new): `AppKit.mascot.mount(button, { art, mood?, reducedMotion? })` returns `{ setMood, say, destroy }`, and `AppKit.mascot.pure` (`isNight`, `moodFor`, `faceFor`, `pickBubble`, `readDismissed`, `addDismissed`). A face that blinks, follows a finger, wobbles on a tap and can be petted, with moods happy, excited, sleepy and sad and a speech bubble (`aria-live="polite"`, `onTap`, `onDismiss`). Reduced motion (option or phone setting) turns off blinking, wobble, pet and eye movement. No art and no strings in the kit: the app passes an SVG with the face layer classes.
- Docs: `docs/mascot.md` (API, the art contract, the bubble, reduced motion), `README.md`. `demo/mascot/index.html` (new, with a neutral round-face art, linked from `demo/index.html`).
- Tests: `tests/mascot.test.mjs`.

### Offline

- `frontend/ak-offline.js` (new): `AppKit.offline` with `store(dbName, names)` (IndexedDB key-value, resolves `null` or `[]` instead of throwing), `memoryStore()`, `net` and `createNet()` (online state), `outbox({ store, send, classify?, onConflict?, onDrained?, name?, net?, delays?, intervalMs? })` returning `{ add, list, count, drain, start, stop, on }`, and `AppKit.offline.pure` (`classify`, `delayFor`, `nextSeq`). Writes keep their order, each with its own idempotency key that a retry reuses. Retries after 5 s, 15 s, then 60 s. A conflict drops the record and calls `onConflict`. One drain at a time. No routes, no server dedupe and no response overlay: the app owns which writes may queue, how to show them before they sync, and the server side.
- `frontend/ak-offline-status.js` and `frontend/ak-offline-status.css` (new): `AppKit.offlineStatus.mount({ outbox, net, parent?, copy?, syncedMs? })` returns `{ destroy }`, and `AppKit.offlineStatus.pure.textFor`. A calm pill (`role="status"`) with the offline state, the pending count and a short "synced" message. English default copy, overridable through `copy`.
- Docs: `docs/offline.md` (what is in and out, the API, the record shape, retries and conflicts, the `Idempotency-Key` contract for the server with a suggested SQLite table, how it fits with `ak-sw.js` and `AppKit.swr`), `README.md`. `demo/offline/index.html` (new, linked from `demo/index.html`).
- Tests: `tests/offline.test.mjs`. Staged and tested in Boxophil first.

### Test helper

- `tests/helpers/fake-dom.mjs`: nodes gain `classList`, `closest`, `after`, `replaceChildren`, `parentElement`, `scrollIntoView`, `setSelectionRange`, and `style.setProperty` and `getPropertyValue`. Nothing existing changes. The new tests need them.

## 0.9.0 (2026-12-10)

Minor and additive: reusable pieces from free-now, plus the pull-to-refresh hold from #20. Details below.

### Pull-to-refresh hold (#20)

- `frontend/ak-native.js`: `AppKit.pullToRefresh` keeps the spinner for at least `minMs` (default 700 ms). It hides when `onRefresh` has settled and the time has passed, on resolve and on reject, and when `onRefresh` throws or returns a plain value. `minMs: 0` hides as soon as it settles, as before. A second refresh cannot start during the hold. `destroy()` clears the pending hold. Reduced motion keeps the hold.
- `frontend/ak-native.css`: `--ak-ptr-progress` and `--ak-ptr-y` are registered with `@property`, so the hide eases out. `.ak-ptr` has a 320 ms ease-out transform and opacity transition (was 220 ms, which never ran because the variables did not interpolate), only under `prefers-reduced-motion: no-preference`. Under reduced motion there is no slide or fade, but the hold stays.
- Docs: `docs/native-feel.md` and `README.md` (`minMs`). A string tab icon is set as text, so an inline SVG markup string shows as text. Pass inline SVG icons as DOM nodes. `AppKit.tabbar` is unchanged.
- Tests: hold, `minMs` and CSS tests in `tests/native.test.mjs`. The pull-to-refresh tests that expected an instant hide now run the hold timer first.

### Free-now extraction: paste image, swipe dismiss, chat links, Playwright helpers

- `frontend/ak-clipboard.js` (new): `AppKit.clipboardImage(data)` (first image from `files`, then file `items`, else null) and `AppKit.onPasteImage(target, handler, { accept? })` (cancels only an image paste, returns a detach function). Docs: `docs/gestures.md`.
- `frontend/ak-swipe-dismiss.js` and `.css` (new): `AppKit.swipeDismiss(row, { onDismiss, content, button, threshold, max, remove, focusFallback, onError })` returns `{ dismiss, destroy }`. Touch and pen swipe left, X button for keyboard. Two fixes over the free-now version: after a keyboard dismiss focus goes to the next row's X, else the previous, else `focusFallback` (free-now focused the first X on the page), and a failed `onDismiss` puts the row back and calls `onError` (free-now left it invisible). Reduced motion calls `onDismiss` at once.
- `frontend/ak-chat-links.js` (new): `AppKit.chatLinks.find(text)` and `.render(el, text)` for http/https links. `AppKit.chat.mount(el, { links: true })` uses it (default off, nothing changes for existing apps). `frontend/ak-chat.css`: link style in bubbles. Docs: `docs/chat.md`.
- `tests/helpers/playwright.mjs` (new, not synced): `swipeTouch` (Chrome CDP), `pasteImage`, `pasteText`, `contrast`, `parseCss`. No imports, no `package.json`. Docs: `docs/gestures.md`.
- `demo/gestures/index.html` (new, linked from `demo/index.html`); `demo/chat/index.html` has a "links" toggle.
- Tests: `tests/clipboard.test.mjs`, `tests/swipe-dismiss.test.mjs`, `tests/chat-links.test.mjs`, `tests/playwright-helpers.test.mjs`, and links cases in `tests/chat.test.mjs`.

### Free-now extraction: keyboard, update check, theme choice

- `frontend/ak-keyboard.js` and `.css` (new): `AppKit.keyboard.start({ tabbar, hideTabbar, reveal })` returns `{ stop, refresh }`. Sets `--ak-kb-offset`, `--ak-vv-height`, `--ak-vv-top` and `html.ak-kb-open`, hides `.ak-tabbar` while the keyboard covers it (class `ak-kb-hide-tabbar`), scrolls a covered focused field into view after 400 ms. Pure rules `offset`, `isOpen`, `overlapsTabbar`, and `isOpenNow()`. Free-now's sheet docking and special cases are left out. Docs: `docs/keyboard.md`.
- `frontend/ak-sw-register.js`: opt-in `AppKit.sw.autoReload({ canReload, checkEveryMs, waitMs, retryMs, onWaiting })` returning `{ checkNow, holdReload, retry, pending, stop }`, and `AppKit.sw.isTypingTarget(node)`. `register` and `applyUpdate` behave as before. Docs: `docs/service-worker.md`.
- `frontend/ak-theme.js` (new): `AppKit.theme.get/set/apply/control/configure`, a system / dark / light choice on `html[data-ak-scheme]` stored under `ak-theme`, with a three-button `.ak-segment` control. Docs: `docs/theme.md`.
- `demo/keyboard/index.html` and `demo/theme/index.html` (new, linked from `demo/index.html`); `demo/sw/` has an auto reload toggle and a "new version waiting" state.
- Tests: `tests/keyboard.test.mjs`, `tests/theme.test.mjs`, and autoReload cases in `tests/sw-register.test.mjs` (the key list check now includes the two new functions).

### Free-now extraction: push worker, tray, server throttle and sender

- `frontend/ak-sw-push.js` (new, worker file): `AppKitSW.push({ fallback, icon, badge, ackUrl, renotify })` adds the `push` and `notificationclick` listeners: JSON payload with fallback, delivered notifications with the same tag closed first, badge synced to the delivered count, ack POST with retries after 1 s, 3 s and 9 s (network error or 5xx, never 4xx, never rejects), click closes same-url notifications and focuses, navigates or opens a window. Adds only `self.AppKitSW.push`; `AppKitSW.setup` is unchanged.
- `frontend/ak-tray.js` (new): `AppKit.tray.clean()` and `AppKit.tray.start()` close delivered notifications and clear the badge when the app comes to the front, only with granted permission, never asking.
- `server/push-throttle.ts` (new): `createPushThrottle({ collapseMs, maxPerHour, capWindowMs, criticalKinds })` returns `{ check }`. Free-now's hangry-specific critical kinds, its global throttle and the `PUSH_THROTTLE=off` switch are not carried over. Re-exported from `server/index.ts`.
- `server/web-push.ts` (new): `createWebPushSender`, `createNoopPushSender`, `generateVapidKeys`, with defaults `ttl` 86400 and urgency `normal` (apps pass their own). **Dependency note:** this is the only kit file that loads a package, `web-push`. Apps that use it add `web-push` to their own `package.json`; the kit still has none. The package loads lazily, so importing the file works without it. Not re-exported from `index.ts`: import `./app-kit/web-push.ts` directly.
- Docs: new `docs/push.md`, `docs/service-worker.md` (push and tray section), `README.md`, `server/README.md`.
- Tests: `tests/sw-push.test.mjs`, `tests/tray.test.mjs`, `tests/server/push-throttle.test.ts`, `tests/server/web-push.test.ts`. `tests/server/index.test.ts` now allows exactly `server/web-push.ts` to load `web-push` and no other file.

### Free-now extraction: image cache, photo shrinking, server image checks

- `frontend/ak-image-cache.js` (new): `AppKit.imageCache({ fetch, max })` returns `{ get, peek, forget, clear }`: blob URLs for token-protected images. One request per key, a missing image remembered as `null`, a network error forgets the key, least recently used entries evicted and revoked. Promises only (free-now used Preact signals).
- `frontend/ak-photo.js` (new): `AppKit.photo.shrink(file, { maxEdge, maxBytes, types, messages })` returns a WebP or JPEG blob (white background, quality 0.82 down to 0.4, edge x0.75, 4 attempts, friendly errors with a HEIC message) and `AppKit.photo.fitEdge`.
- `server/images.ts` (new): `sniffImage(bytes)` and `createImageStore({ dir, prefix })` with `write`, `read`, `remove`, `sweep`. Magic bytes only, strict ids, atomic write, sweep lists before it asks for live ids. Bodies are still read with `readBody`. Re-exported from `server/index.ts`.
- Docs: new `docs/images.md`, `README.md`, `server/README.md`. `demo/images/index.html` (new, linked from `demo/index.html`).
- Tests: `tests/image-cache.test.mjs`, `tests/photo.test.mjs`, `tests/server/images.test.ts`, and the export list in `tests/server/index.test.ts`.

This release supersedes #20 (its notes are above).

## 0.8.0 (2026-11-21)

Minor and additive: a generic chat module, server and frontend. Nothing is breaking. No existing name, API or token value changes. The kit owns no schema and no routes: the app implements `ChatStore` over its own tables and wires its own routes and membership checks. Guide: `docs/chat.md`.

- `server/chat.ts` (new): `createChat({ store, now?, newId?, maxLength?, threadLimit? })` with `post`, `thread`, `markRead`, `unreadCounts` and `setMuted`. `cleanChatText` (trim, CRLF to LF, control characters removed, length by code points), `CHAT_TEXT_MAX` (1000), `CHAT_THREAD_LIMIT` (200), the `ChatStore`, `ChatMessage`, `ChatPush` and related types, and `CHAT_SQLITE_SCHEMA` (the suggested SQLite layout, `CREATE TABLE IF NOT EXISTS`).
- `server/chat.ts`: the push batcher. `createChatPushBatcher({ send, stillEligible?, format?, ... })` with `schedule`, `flush`, `pending` and `dispose`, `nextChatPushDelay`, `CHAT_PUSH_WINDOW_MS` (15 s) and `CHAT_PUSH_GAP_MS` (60 s). Messages for one recipient in one chat within the window become one push, and pushes for that pair are at least 60 s apart. A failing `send` is logged by error name only.
- `server/index.ts`: re-exports `chat.ts`.
- `frontend/ak-chat.js` and `frontend/ak-chat.css` (new): `AppKit.chat.mount(el, { meId, load, send, markRead?, poll?, pollMs?, ... })` returns `{ send, refresh, setMessages, destroy }`, and `AppKit.chat.poll(fn, { ms })` is a visibility-aware poller that never overlaps. Pending and failed bubbles with tap-to-retry, sends in order, stick to the bottom only when near it, `markRead` only while the page is visible. Text is always set with `textContent`.
- `demo/chat/index.html` (new), linked from `demo/index.html`.
- Docs: `docs/chat.md` (with the SQL for each `ChatStore` method), `README.md` and `server/README.md`. `scripts/sync.sh` header comment: the repo is public (comment only, no behaviour change).
- Tests: `tests/server/chat.test.ts` with `tests/server/chat-memory-store.ts`, `tests/chat.test.mjs`, and the new exports in `tests/server/index.test.ts`.

## 0.7.0 (2026-11-18)

Minor and additive: tab bar motion, sheet close-from-drag, and popup pop. Nothing is breaking. No existing name, API or token value changes, and `scripts/sync.sh`, `ak-sw.js` and `ak-sw-register.js` are untouched. No new frontend file. Guide: `docs/native-feel.md`.

- `frontend/ak-components.css`: tab bar motion that works without `html.ak-native`. `.ak-tab-icon` (width and height `--ak-tab-icon-size`), the icon dip on press (`.ak-tabbar .ak-tab:active .ak-tab-icon`, scale 0.9, with `--ak-duration`, `--ak-duration-press` and `--ak-ease-spring`), `.ak-tab-in` (`ak-tab-in`: label colour muted to text, `ak-tab-icon-in`: icon scale 0.86 to 1) and `.ak-page-in` (`ak-page-in`: opacity only, no layout shift). Under `prefers-reduced-motion: reduce` there is no tab-in, icon-in or page-in, no press transform and no icon transition.
- `frontend/ak-components.css`: popup pop. `@keyframes ak-pop-in`, `ak-pop-out` and `ak-fade-out`, `.ak-pop` and `.ak-pop-out`. `.ak-toast` and `.ak-card-menu:not([hidden])` pop in by themselves. Only opacity and transform change. Under reduced motion it is a fade with no scale.
- `frontend/ak-tokens.css`: new tokens `--ak-tab-icon-size` (26px), `--ak-pop-duration` (140ms) and `--ak-pop-ease`. Existing token values are unchanged.
- `frontend/ak-native.css`: under `html.ak-native`, tab bar items are no longer dimmed to opacity 0.6 on press. A more specific `html.ak-native .ak-tabbar .ak-tab:active` rule keeps opacity at 1 and does not scale the button, so the icon dip from `ak-components.css` is what you see. Other buttons and `[role=button]` dim as before. Apps can drop their own override.
- `frontend/ak-tabbar.js`: every icon gets `ak-tab-icon` (a DOM node gets the class added, a string is wrapped in `<span class="ak-tab-icon">`, no icon adds nothing). `update({ active })` to a different id adds `ak-tab-in` to the new tab and removes it on its own `animationend`. Not on the first render, an unchanged `active`, a re-select tap or with reduced motion. New helpers `AppKit.tabbar.animateIn(el)` and `AppKit.tabbar.animatePage(el)` for apps with their own tab bar. They work without calling `AppKit.tabbar`, and never throw. No new option.
- `frontend/ak-sheet.js`: `close()` no longer clears the inline transform before closing, which made the sheet jump to rest. It keeps the current offset (partial drag, mid-open, half snap), then slides to `translateY(100%)` over `--ak-duration-sheet`. Reduced motion still removes at once.
- `frontend/ak-dom.js`: `AppKit.pop.in(el)` and `AppKit.pop.out(el)`. `out` adds `ak-pop-out`, waits for `animationend` (140 ms fallback), then hides a `hidden` element or `.ak-card-menu`, or removes any other element. It returns a Promise and ignores a missing element.
- `frontend/ak-toast.js`: a toast pops out after its stay time before it is removed. It uses `AppKit.pop.out` if `ak-dom.js` is loaded and does the same itself if not. Stay times (5000 ms for errors, else 2800 ms, or `ms`) are unchanged.
- `demo/native/`: the tab icons show as `.ak-tab-icon`, a tab switch plays `.ak-page-in`, a "Show toast" button and a card menu opened with `AppKit.pop`. `?toast=1` and `?menu=1` open those states.
- Docs: `docs/native-feel.md` (touch feel, "Tab bar motion", "Popups", sheets) and `README.md`.
- Tests: tab bar, `AppKit.pop` and toast tests in `tests/design.test.mjs`, close-from-offset tests in `tests/sheet.test.mjs`, and CSS tests in `tests/native.test.mjs`. The `.ak-tab:active` dim test and the toast `runTimers` tests are updated. They now expect the out step, and a second `runTimers()` removes the toast.

## 0.6.0 (2026-11-17)

Minor and additive: "native feel". Nothing is breaking. Every piece is opt-in, so an app that syncs this version and changes nothing looks and behaves as on 0.5.0. No existing name, API or token value changes, and `scripts/sync.sh`, `ak-sw.js` and `ak-sw-register.js` are untouched. Guide: `docs/native-feel.md`.

- `frontend/ak-transition.js`: `AppKit.transition.go(update, { direction })` runs `update` inside `document.startViewTransition` with `data-ak-nav` on `<html>` (`push`, `pop`; `none`, reduced motion and no support call `update()` directly), and returns a Promise that never throws synchronously. `AppKit.transition.swipeBack({ onBack, edge, threshold, target, force })` is an edge swipe back that only runs in an installed app (or with `force: true`) and returns `{ destroy }`.
- `frontend/ak-view-transitions.css`: `@view-transition { navigation: auto; }` and a reduced-motion guard, for multi-page apps. Its own file because an at-rule cannot be class-scoped.
- `frontend/ak-native.css`: under `html.ak-native` touch feel (no tap highlight, `touch-action: manipulation`, `user-select: none` on chrome only, instant `:active`), glass tab bar, the push and pop page slide, `html.ak-no-bounce` and `.ak-contain`. Also `html.ak-system-font`, `.ak-navbar` and `.ak-large-title`, the `.ak-ptr` indicator, and `.ak-skeleton*` classes. An `@supports` fallback gives the bars an opaque background without `backdrop-filter`. Reduced motion turns the animations off.
- `frontend/ak-native.js`: `AppKit.largeTitle` (toggles `ak-collapsed` with `IntersectionObserver`, scroll fallback), `AppKit.scroll.memory` and `AppKit.scroll.toTop`, `AppKit.pullToRefresh`, and one passive `touchstart` no-op listener so iOS applies `:active`.
- `frontend/ak-swr.js`: `AppKit.swr(key, fetcher, render, { maxAge, onError })` renders the `localStorage` copy (`ak-swr:` keys) at once, then the fresh value unless it is identical. Shared in-flight fetches, a broken `localStorage` means no cache. `AppKit.swr.clear(key)`.
- `frontend/ak-sheet.js`: velocity close, `snaps` and `snap` options with `snapTo(index)` on the result, and `scaleBackground`. The old API is unchanged.
- `frontend/ak-tabbar.js`: `onReselect`, `scrollTopOnReselect`, `scroller` and `rememberScroll`. Without them the tab bar is unchanged.
- `frontend/ak-components.css`: the snap and scaled-background rules for the sheet (`.ak-sheet-snaps`, `.ak-sheet-behind`, `html.ak-sheet-scaled`), and `--ak-glass` for `html.eink`. `frontend/ak-tokens.css`: the new token `--ak-glass` for the dark and light schemes and both `data-ak-scheme` values. Existing token values are unchanged.
- `demo/native/`: one phone-sized page with every piece. `?sheet=plain`, `?sheet=snap`, `?screen=detail` and `?skeleton=1` open each state.
- Docs: `docs/native-feel.md` (new), and updates to `README.md`, `docs/service-worker.md` (how `AppKit.swr` and the worker fit together) and `docs/pwa-bars.md`. The push note in `docs/service-worker.md` no longer says v0.6.0.
- Tests: `tests/transition.test.mjs`, `tests/sheet.test.mjs`, `tests/native.test.mjs`, `tests/swr.test.mjs`. `tests/helpers/fake-dom.mjs` gains scrolling, touch and rAF helpers for them.

## 0.5.0 (2026-11-16)

Minor and additive: a service worker script and a manifest helper. Nothing is breaking. No existing name or API changes, and `scripts/sync.sh` works as before. Guide: `docs/service-worker.md`.

- `frontend/ak-sw.js`: `AppKitSW.setup({ version, prefix, shell, networkOnly, runtime, offlineFallback })` for a worker script loaded with `importScripts`. Shell cache `prefix-shell-version` precached with `cache: 'reload'` requests, no `skipWaiting` on install. Fetch: non-GET, cross-origin and `Range` requests and `networkOnly` prefixes (default `/api/`) are not handled. Runtime rules (`cache-first` or `network-first`, own unversioned cache, only status 200 stored) come before the shell logic, which is network-first and only refreshes entries already in the shell cache, with an offline fallback page for navigations. Activate deletes every `prefix-*` cache that is not current, then claims. A `SKIP_WAITING` message calls `skipWaiting`. Based on page-match's worker. No push handlers (planned for v0.6.0).
- `frontend/ak-sw-register.js`: `AppKit.sw.register` (never rejects, `null` when unsupported or failing) with `onUpdate({ registration, apply })` for a waiting worker under an existing controller, and `AppKit.sw.applyUpdate(registration)`, which posts `SKIP_WAITING` and reloads once.
- `scripts/manifest.mjs`: writes `manifest.webmanifest` from a small JSON config (`name`, `color` required, unknown keys are an error). Both manifest colours come from one `color`. It checks that the three fixed icons exist, are PNGs and have the declared size, reports all problems, and writes nothing on failure (exit 1, usage mistakes exit 2). Not synced to apps: run it from a checkout of the tag. No icon generation.
- `demo/sw/`: a runnable demo (`node demo/sw/serve.mjs`) with a version switch to try the update flow, and its generated manifest and icons.
- `docs/service-worker.md` (new), and updates to `README.md` and `docs/pwa-bars.md`.
- Tests: `tests/sw.test.mjs`, `tests/sw-register.test.mjs`, `tests/manifest.test.mjs`.

## 0.4.1 (2026-11-15)

Patch. Additive. Fixes two gaps found while adopting 0.4.0 in free-now. No names or APIs change.

- `healthHandler`: the status variable is typed `200 | 503`, so TypeScript no longer narrows it to literal `200` and fails when an app type-checks the whole `src/` including the kit.
- `AppKit.donate`: the url allowlist now also accepts `www.paypal.me` (https only), so a `https://www.paypal.me/<name>` link renders. Amount chips work for that host the same way. `paypal.me` and `www.paypal.com` are unchanged.

## 0.4.0 (2026-11-15)

Minor and additive: the auth module and a voluntary PayPal donate component. Nothing is breaking. No existing name or API changes, and `scripts/sync.sh` works as before. Design and store contract: `docs/auth.md`.

- `server/auth.ts`: `createAuth(options)` returns one object with `signup`, `rotateCode`, `setEmail`, `verifyEmail`, `loginByCode`, `requestLostCode`, `consumeLostCode`, `startSession`, `userForToken` and `endSession`. The kit owns no schema: the app implements `AuthStore` (14 small methods, atomic only in `takeLink`). Options are checked once and a missing `store`, `limiter`, `linkUrl` or `appName` throws `TypeError`. Link and session tokens are 32 random bytes in base64url and are stored only as their sha256. Verify links last 24 h, lost-code links 20 min.
- `server/auth-code.ts`: `generateRecoveryCode` (`XXXX-XXXX-XXXX`, CSPRNG without modulo bias), `normalizeRecoveryCode`, `hashSecret`, `normalizeEmail`, `needsEmail`.
- `server/mailer.ts`: `resendMailer({ apiKey, from, fetch? })` (a non-2xx answer throws `MailerError` naming only the status), `stubMailer()`, types `Mailer` and `MailMessage`.
- Mandatory email rules: `signup` requires an email (`invalid_email` otherwise) and `setEmail` is how an existing user adds one. `needsEmail(user)` is true for an existing user without an email, and the app blocks everything but the add-email prompt. Recovery by email goes only to verified addresses, and `requestLostCode` answers `{ ok: true }` whatever the address, with the mail sent in the background and failures logged by error name only. "Unique among verified addresses" is the app's unique index: the kit reports `email_taken`.
- Three small gaps from loaner, all additive: `sendJson` with an `undefined` body sends `null`, `readBody(req, maxBytes, { message? })` takes the 413 message, and `healthHandler(req, res, check?)` takes an optional check (a `Promise<boolean>`; a failing check answers `503 {"ok":false}` with nothing leaked). Without a check `healthHandler` is unchanged and synchronous.
- Tests: `tests/server/auth.test.ts`, `auth-code.test.ts`, `mailer.test.ts` (with an in-memory store in `tests/server/auth-memory-store.ts`), and new cases in `http.test.ts`, `health.test.ts` and `index.test.ts`.
- `consumeLostCode` rotates the recovery code by default and returns the new code once as `recoveryCode`. Apps that want the old code to keep working pass `rotateOnLostCode: false`. This is not a break against 0.3.0.
- `frontend/ak-donate.js`: `AppKit.donate.button({ url, label })` (an `ak-btn`, default label "Donate") and `AppKit.donate.show({ url, appName, text, amounts })`, a voluntary tip sheet on `AppKit.sheet`. It has a grabber head, a short note (default English with `appName`, or `text`), optional amount chips and a "Donate with PayPal" link. Everything is built with `AppKit.h`, so text is never parsed as HTML. Load after `ak-dom.js` and `ak-sheet.js`; it throws a clear error if either is missing.
- URL rule: `url` must be `https:` and the host must be exactly `paypal.me` or `www.paypal.com`. Anything else throws a `TypeError`.
- Amounts: `amounts` is a non-empty array of positive finite numbers. A chip links to the url with one trailing slash stripped, plus `/{amount}EUR`. EUR is fixed.
- It only links out (`target="_blank"`, `rel="noopener noreferrer"`). No payments, no PayPal SDK, no tracking, no network calls.
- `ak-components.css`: `.ak-donate-amounts` (wrapping chip row) and `.ak-donate-note`. No new colours. `.ak-chip` now sets `text-decoration: none`, so amount chips used as links have no underline.
- `demo/index.html`: loads the design CSS and the sheet helpers, and has a Donate section with a fake `https://paypal.me/appkitdemo` link.
- Tests: `tests/donate.test.mjs`. `tests/helpers/fake-dom.mjs` now gives the sandbox a `URL`.

## 0.3.0 (2026-11-15)

Minor and additive: "platform primitives". Nothing from 0.2.x changes its name or API. `scripts/sync.sh <tag> <dest-dir>` works as before.

- `server/`: new TypeScript modules for the two TypeScript apps. `node:` built-ins only, no `package.json`, no dependencies, plain `.ts` on Node type stripping (Node >= 22.18 or 24, erasable syntax only, relative imports end in `.ts`). No router and no app wrapper: the apps keep their own route tables. `server/index.ts` re-exports everything, `server/README.md` lists the exports.
  - `rate-limit.ts`: `createRateLimiter` from Hangry. Fixed window, `hit`, `resetIn`, `size`, bounded by `maxKeys` (default 10,000) with pruning. The clock is the `now` argument.
  - `client-key.ts`: `clientKey(req)`, the rightmost `X-Forwarded-For` hop (the Railway rule), else the socket address, else `"unknown"`. Takes any `{ headers, socket }`. Several header lines are read as one list.
  - `time.ts`: `isoDate`, `addDays`, `isCalendarDate`, `daysBetween`, `isTimeZone`, `assertTimeZone`, `zonedParts`, `zonedDateTime` (first instant on fall-back, RFC 5545 gap rule), `endOfDay`. The label formatters (`shortDate`, `dayLabel`, `clockLabel`, `noticeDay`) are left out on purpose.
  - `http.ts`: `HttpError` (status, message, optional code), `SECURITY_HEADERS`, `sendJson`, `sendEmpty`, a capped `readBody` that drains an oversize body without keeping it and rejects with 413, `readJson` (per-call `max`, default 16 KiB, 400 on invalid JSON), `errorBody` and `sendError` (unknown errors are `500 {"error":"internal error"}`, nothing leaked).
  - `csp.ts`: `buildCsp(directives)`, a parameterised Content-Security-Policy with strict defaults. It throws on `;`, `,`, whitespace and control characters. It has no built-in CDN list.
  - `static.ts`: `serveStatic(root, options)`. GET and HEAD, rejects `..`, NUL and malformed encoding, stays inside the real root (symlinks and prefix siblings too), SPA fallback to `index.html`, common content types, configurable cache-control.
  - `health.ts`: `healthHandler`, `isHealthRequest`. `GET`/`HEAD /api/health` is `200 {"ok":true}`, other methods are 405, other paths are not handled.
  - `shutdown.ts`: `installGracefulShutdown`, modelled on loaner's `server.ts`. `server.close`, `closeIdleConnections`, an unref'd force-exit timer (8 s), a one-shot `onClose`. Signals, exit, timers and logging can be injected. Returns `{ shutdown, dispose }`.
- `frontend/ak-whats-new.js`: `AppKit.whatsNew` helpers `validId`, `normalizeEntries`, `latestId`, `unseenEntries`, `formatEntryDate` and `newerSeen`. Pure, no DOM. An empty seen id gives every entry, an unknown seen id gives none.
- `docs/whats-new.md`: the changelog entry schema (`id`, ISO `date`, `title`, `bullets`, newest first, unique ids), the seen-id rules, and how Extrablatt's `{ releases }` / `highlights` / `changes` / human-date format maps to it. Extrablatt's `unseenSince` returns only the latest release, which differs from `unseenEntries`.
- `docs/java-conventions.md`: the Java-side spec for the limiter, the client key, `/api/health`, the error JSON and the security headers. Extrablatt's `RateLimiter` and `ClientIpResolver` already match; Actuator health stays at `/actuator/health`.
- `scripts/sync.sh --server <tag> <dest-dir>`: copies `server/` instead of `frontend/` (for example into `src/app-kit`), with its own `VERSION` file, the same safety rules, and a clear error when the tag has no `server/`. The usage `scripts/sync.sh <tag> <dest-dir>` is unchanged.
- `README.md`: a "Server modules (TS)" section with a wired-together example, the sync commands for TS apps, and the `allowImportingTsExtensions` note.
- Tests: `tests/server/*.test.ts` (rate limiter, client key, time with Hangry's DST cases, HTTP on a real `node:http` server, CSP, static, health, shutdown, and a check that `server/` uses only `node:` imports and erasable syntax), `tests/whats-new.test.mjs`, and `--server` cases in `tests/sync.test.mjs`. `scripts/check.sh` now also runs `tests/server/*.test.ts`.

## 0.2.1 (2026-11-15)

Patch. Additive. Fixes gaps found while adopting 0.2.0. No names or APIs change.

- Sheet z-order: `.ak-sheet-layer` now has its own `z-index` (40), so an open sheet paints above the tab bar (20) and its Done / Send taps are no longer eaten. The toast (60) stays on top. New tokens `--ak-z-tabbar`, `--ak-z-sheet-layer`, `--ak-z-scrim`, `--ak-z-sheet`, `--ak-z-toast`. Apps can drop their own `.ak-sheet-layer { z-index: 31 }` workaround.
- Light contrast: `--ak-muted` `#8e8e93` -> `#636366` (3.26:1 on white, now 5.99:1), `--ak-danger` `#ff3b30` -> `#c0281f` (3.55:1, now 5.89:1). Both reach 4.5:1 on every light surface token.
- Dark contrast: `--ak-muted` `#8e8e93` -> `#a6a6aa` and `--ak-danger` `#ff453a` -> `#ff7f77`, so muted and danger text reach 4.5:1 on `--ak-surface-3` too. This is also what makes the error toast text pass on `--ak-surface-2` in both schemes, so no toast-only colour was needed.
- Dark accent: `--ak-accent` `#ff2d78` -> `#e3166b` and `--ak-accent-strong` `#e0115f` -> `#c40e52`, so white accent ink reaches 4.5:1 (it was 3.56:1). Still Hangry pink. `--ak-accent-2` is unchanged. The install prompt's dark fallback colour follows.
- `AppKit.tabbar`: the badge now has `role="img"` and an `aria-label` of `"{text} {badgeLabel}"` for a count, for example `"3 new"` and `"99+ new"`. Custom text such as `"new"` is the label as it is. New option `badgeLabel` (default `'new'`). The label is set on create and refreshed by `update()`. The visible text is unchanged.
- `AppKit.installPrompt`: new option `iosNonSafari: 'open-in-safari' | 'share-steps'`. The default is `'open-in-safari'`, as before. `'share-steps'` shows the Share steps in iOS Chrome, Firefox, Edge and in-app browsers.
- Tests: a WCAG contrast test over the tokens in both schemes (and the toast text), a z-order test for the sheet layer, tab bar and toast, badge aria tests, and `iosNonSafari` tests.

## 0.2.0 (2026-11-15)

Minor and additive. Nothing from 0.1.0 changes its name or API.

- Shared design system, the Hangry look. Each app keeps its own accent and may set its own font (`--ak-accent*`, `--ak-font`).
- `frontend/ak-tokens.css`: `--ak-*` tokens for colour, type, space, radii, chrome and motion. Dark by default, light on a light phone (colours only), and `html[data-ak-scheme="dark|light"]` to force one. Also defines `--ak-safe-*`, same values as `app-kit.css`, and `--ak-ink` / `--ak-line` aliases.
- `frontend/ak-base.css`: an opt-in reset, scoped under `html.ak-base`.
- `frontend/ak-components.css`: class-based components, all `ak-` prefixed, no bare element selectors: buttons, icon button, toggle, chip, pill, badge, cards, card menu, panel, list and row, divider, scrim, sheet, tab bar, screen head, field and input, segment, toast, banner, empty state, avatars, `ak-grad-0` to `ak-grad-13`. Press feel at zero specificity. An `html.eink` layer for e-ink pages.
- JS helpers on `window.AppKit`: `h` and `copyText` (`ak-dom.js`), `sheet.show` (`ak-sheet.js`), `toast` (`ak-toast.js`), `tabbar` (`ak-tabbar.js`), `nav.syncOverlayHistory` (`ak-nav.js`).
- `demo/design.html`: every component, with scheme, accent and e-ink switches. `demo/index.html` links to it.
- `tests/design.test.mjs`: the new helpers, and a lint that fails on a non-`ak-` class or a bare element selector in `ak-components.css`. `tests/helpers/fake-dom.mjs` gained `style`, `remove`, `focus`, a `textContent` setter, comma selectors, timers, key events, and a fake history.
- `install-prompt.css`: the `--ak-ip-*` variables still win, and the class names are unchanged. The final fallbacks are now the Hangry tokens (dark first, light on a light phone) instead of the old paper colours, and the font follows `--ak-font`. A page that loads `ak-tokens.css` gets the new look by default. A page that defines its own `--ak-surface` and friends is unaffected.

## 0.1.0 (2026-11-15)

- `frontend/theme-color.js`: `AppKit.themeColor.start(opts)` keeps one `theme-color` meta equal to the painted page background. It removes media-bound metas, falls back to `body` when `html` is transparent, and re-syncs on colour-scheme changes, extra media queries (`opts.media`), and resize. `opts.skip` takes a function or a selector such as `html.eink`.
- `AppKit.themeColor.toHex(value)` reads `rgb()` and `rgba()` in both comma and space form, including `/ alpha` and `0%`. Fully transparent gives `null`. This fixes the bar sticking on dark with the older comma-only parser.
- `frontend/install-prompt.js` and `install-prompt.css`: `AppKit.installPrompt.init/show/hide`. Variants: iOS Share steps (with an "open in Safari" hint in other iOS browsers), a native Install button from `beforeinstallprompt`, and a generic menu hint.
- Install detection uses only `display-mode: standalone`, `display-mode: fullscreen`, and `navigator.standalone`. No "installed" flag is stored, so an uninstall brings the prompt back.
- Dismissal is per session, or `{ days: n }` in localStorage with an expiry. `shouldShow` hook for apps with an onboarding gate.
- `frontend/app-kit.css`: `--ak-safe-*` variables and the optional `html.ak-status-strip`.
- `frontend/head.html`: copy-paste head snippet with the four `theme-color` metas (dark phone first) and the app metas.
- `docs/pwa-bars.md`: how Android, Chrome, and Firefox treat the bar colours, and manifest caching.
- `scripts/sync.sh <tag> <dest-dir>`: copies a tagged `frontend/` into an app. The repo is private, so apps sync instead of installing from a git tag in CI.
- `demo/index.html`: a phone-sized demo page.
- `scripts/check.sh` now also runs `bash -n`, and the `node --test` tests in `tests/`.
