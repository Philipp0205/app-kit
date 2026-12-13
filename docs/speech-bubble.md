# app-kit speech bubble, 0.10.0

Files: `frontend/ak-speech-bubble.js` and `frontend/ak-speech-bubble.css` (`AppKit.speechBubble`). Demo: `demo/mascot/index.html`.

A floating speech bubble beside any element, made for the mascot (`docs/mascot.md`). It does not replace `mascot.say()`, which is the inline bubble in the row. The kit ships no strings: the app passes the text.

    <link rel="stylesheet" href="/app-kit/ak-tokens.css">
    <link rel="stylesheet" href="/app-kit/ak-speech-bubble.css">
    <script src="/app-kit/ak-speech-bubble.js"></script>

    var b = AppKit.speechBubble.show(mascotButton, { text: 'Two requests', onTap: open, hideAfterMs: 6000, label: 'Helper says' });
    b.hide();                        // or AppKit.speechBubble.hide()

Plain ES5, no build step, adds only `window.AppKit.speechBubble`.

## API

`show(anchor, opts)` places one `div.ak-speech-bubble` (`role="status"`, `aria-live="polite"`) inside the anchor's `offsetParent`, absolutely positioned to the right of the anchor, and returns `{ hide }`. A bubble already on screen is replaced. The `offsetParent` needs `position: relative` (or any non-static position).

| Option | Default | Meaning |
| --- | --- | --- |
| `text` | none | The words, set as text, never markup. |
| `onTap` | none | Called when the bubble is tapped or activated with Enter or Space, then the bubble hides. |
| `hideAfterMs` | `6000` | The bubble hides itself after this time. |
| `label` | none | An `aria-label` for the bubble, if the app wants one. |

`AppKit.speechBubble.hide()` hides the current bubble. A `hide` from an older bubble does nothing once it was replaced.

Keyboard: the bubble has `tabindex="0"`, so Tab reaches it. Enter and Space do what a tap does (`onTap`, then hide); Space does not scroll the page; other keys are ignored. Focus shows a ring in `--ak-accent-2`. It keeps `role="status"` and `aria-live="polite"`.

The CSS uses the kit tokens and has the speech-bubble corner (bottom left) toward the anchor. The 220 ms pop animation runs only under `prefers-reduced-motion: no-preference`.

## AppKit.speechBubble.pure

No DOM, for "at most N automatic shows per local day". The app keeps the string in `localStorage` and picks N.

- `localDay(date)`: local day as `YYYY-MM-DD`.
- `readShown(raw, now)`: `{ day, count }` from the saved string. Junk or another day reads as count 0.
- `canShowToday(shown, max)`: true while `shown.count < max`.
- `nextShown(shown)`: the json string to save, with `count + 1`.

        var shown = AppKit.speechBubble.pure.readShown(localStorage.getItem(KEY), new Date());
        if (AppKit.speechBubble.pure.canShowToday(shown, 3)) {
          localStorage.setItem(KEY, AppKit.speechBubble.pure.nextShown(shown));
          AppKit.speechBubble.show(button, { text: line });
        }
