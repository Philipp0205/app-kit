# Gestures and testing helpers

Three small pieces for touch apps, all plain ES5 and dependency-free: pasting an image, swiping a row away, and Playwright helpers for testing both. Demo: `demo/gestures/index.html` (serve the repo root).

## Paste an image: `ak-clipboard.js`

    <script src="/app-kit/ak-clipboard.js"></script>

    AppKit.clipboardImage(event.clipboardData)   // the first image File, or null
    var detach = AppKit.onPasteImage(textarea, function (file, event) {
      stage(file);                                // your preview, upload, size check
    }, { accept: function (file) { return file.size < 8e6; } });

`clipboardImage` looks at `data.files` first, then at `data.items` with `kind === 'file'` and a `type` that starts with `image/` (through `getAsFile()`). Text items are skipped. Missing data gives `null`.

`onPasteImage(target, handler, opts?)` adds a `paste` listener. When an image is found (and `opts.accept(file)`, if given, returns true) it calls `event.preventDefault()` and then `handler(file, event)`. A paste with only text is left to the browser. It returns a function that removes the listener.

The kit does not know your rules, so keep them in your handler: skip a chat that cannot take photos, skip while a send is running. `AppKit.chat` has no attachments, so there is no hook there.

## Swipe to dismiss: `ak-swipe-dismiss.js` and `.css`

    <link rel="stylesheet" href="/app-kit/ak-swipe-dismiss.css">
    <script src="/app-kit/ak-swipe-dismiss.js"></script>

    <li class="ak-swipe-row">
      <div class="ak-swipe-content">Water the plants</div>
      <button type="button" class="ak-swipe-x" aria-label="Dismiss alert">&times;</button>
    </li>

    var ctl = AppKit.swipeDismiss(row, {
      onDismiss: function () { return api.dismiss(id); },   // required, may return a Promise
      content: '.ak-swipe-content',  // the part that slides (default: .ak-swipe-content inside the row, else the row)
      button: '.ak-swipe-x',         // the X button (selector or element)
      threshold: 40,                 // px to commit
      max: 72,                       // px the row follows the finger
      remove: true,                  // remove the row after a successful dismiss
      focusFallback: '#list-title',  // element or selector, focused when no other X is left
      onError: function (err) {}     // after the row is back
    });
    ctl.dismiss(fromKeyboard);       // the same path as a committed swipe
    ctl.destroy();

- Touch and pen only. A mouse never drags, and a pointerdown on the X is not a swipe. The drag starts after a leftwards move of more than 10px that is also more than the vertical move. Vertical drift gives the gesture back to scrolling (`touch-action: pan-y` is on the row).
- While dragging, the row has `--ak-swipe` (negative px), `.ak-swipe-active` (no easing) and, past the threshold, `.ak-swipe-ready`.
- A committed swipe adds `.ak-swipe-leaving` (the content slides to -100% and fades, 160 ms), then calls `onDismiss`. With `prefers-reduced-motion: reduce` there is no slide, and `onDismiss` is called at once.
- Resolved: the row is removed. Rejected or thrown: the leaving class goes, `--ak-swipe` is 0 again, the row eases back and `onError(err)` is called. The row never stays invisible after a failed request.
- Focus: if the X of the row has the focus when the dismiss starts (a keyboard user), focus moves to the X of the next row, else the previous row, else `focusFallback`. `dismiss(true)` or `dismiss(false)` overrides that guess. A swipe never moves focus.
- The click a finger lift may fire after a committed swipe is swallowed for 350 ms.
- The X is a real button, so Enter and Space work. Its `aria-label` is your text. `.ak-swipe-x` is 28px, round, `--ak-muted`, with the kit focus ring. The CSS uses kit tokens and works in light and dark.

## Playwright helpers: `tests/helpers/playwright.mjs`

This file is for the app's own UI tests, so `scripts/sync.sh` does not copy it. Copy it into your test folder (for example `test/ui/kit-playwright.mjs`) and import it. It takes a Playwright `page` and imports nothing, so the kit still has no `package.json`.

    import { swipeTouch, pasteImage, pasteText, contrast, parseCss } from './kit-playwright.mjs';

    await swipeTouch(page, page.locator('.alert-row'), { dx: -90, dy: 1, steps: 9 });
    var taken = await pasteImage(page, '#composer', pngBase64);   // true when the page cancelled it
    var left  = await pasteText(page, '#composer', 'just words'); // false: left to the browser
    contrast('#767676', '#ffffff');                               // 4.54

- `swipeTouch` is Chrome only: it sends `Input.dispatchTouchEvent` through a CDP session. The browser context needs `hasTouch: true`.
- `pasteImage` and `pasteText` fire a real `ClipboardEvent('paste')` with a `DataTransfer` and work in Chromium, Firefox and WebKit.
- `contrast(a, b)` takes `#rrggbb` strings (or `[r, g, b]`). `parseCss(css)` reads a computed `rgb()`, `rgba()` or `color(srgb ...)` into `{ rgb, alpha }`.
