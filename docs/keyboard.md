# Keyboard

`frontend/ak-keyboard.js` and `ak-keyboard.css`. Tells the page where the soft keyboard is, so a fixed composer can sit above it, and hides the tab bar while the keyboard covers it. Plain ES5, adds only `window.AppKit`.

    <link rel="stylesheet" href="/app-kit/ak-keyboard.css">
    <script src="/app-kit/ak-keyboard.js"></script>
    var kb = AppKit.keyboard.start({ tabbar: '.ak-tabbar', hideTabbar: true, reveal: true });
    // kb.refresh() measures now, kb.stop() removes every listener, class and variable

## What it sets on `<html>`

| Name | Meaning |
| --- | --- |
| `--ak-kb-offset` | px between the layout viewport bottom and the visual viewport bottom (0 when the layout already shrank with the keyboard). |
| `--ak-vv-height` | Visual viewport height in px. |
| `--ak-vv-top` | Visual viewport offset from the top in px. |
| `ak-kb-open` | A soft keyboard is open. When the tab bar is on the page, only while it covers the bar. |
| `ak-kb-hide-tabbar` | Set by `start` when `hideTabbar` is true (the default). The CSS `html.ak-kb-hide-tabbar.ak-kb-open .ak-tabbar { visibility: hidden; pointer-events: none; }` then hides the bar. |

Use the variables in your own CSS, for example `padding-bottom: var(--ak-kb-offset)` on a fixed composer, or `height: var(--ak-vv-height)` on a full-screen pane.

## Options

- `tabbar` (default `'.ak-tabbar'`): the selector used to measure the bar. The shipped CSS hides `.ak-tabbar` only; for another class, add your own rule on `html.ak-kb-hide-tabbar.ak-kb-open`.
- `hideTabbar` (default `true`): `false` leaves the bar visible (no class).
- `reveal` (default `true`): 400 ms after a text field gets focus, or the viewport changes while one has it, the field is scrolled into view with `scrollIntoView({ block: 'nearest' })` if the keyboard covers it.

Listens to `visualViewport` resize and scroll, window `resize` and `orientationchange` (resets the resting height), `focusin` and `focusout`, and `navigator.virtualKeyboard` `geometrychange` when present. It never turns on `overlaysContent`.

## The rules (pure, usable on their own)

- `AppKit.keyboard.offset(layoutHeight, viewportHeight, offsetTop)`: `layout - viewport - offsetTop`, rounded, never below 0.
- `AppKit.keyboard.isOpen({ offset, focused, restingHeight, viewportHeight, virtualKeyboardHeight, touchUi })`: true when `offset >= 80`; or a touch UI with a virtual keyboard of at least 80 px; or a touch UI, a focused text field and the viewport at least 120 px shorter than its resting height. The last rule is touch-only, so a resized desktop window is not a keyboard.
- `AppKit.keyboard.overlapsTabbar({ barTop, barBottom, layoutHeight, offset, shrunk, virtualKeyboardTop, virtualKeyboardBottom })`: the bar is in the covered band, or the layout shrank and the bar is flush with the new bottom, or it intersects the virtual keyboard rectangle.
- `AppKit.keyboard.isOpenNow()`: the current state of `ak-kb-open`.

## Not included

Free-now also docks sheets above the keyboard, blocks touchmove behind sheets and has special cases for its search and GIF sheets. Those are app-specific and stay in the app.

`demo/keyboard/index.html` shows the variables as text. A page cannot fake a keyboard: use Chrome device emulation or Playwright with a small viewport to see it.
