# app-kit mascot, 0.10.0

Files: `frontend/ak-mascot.js` and `frontend/ak-mascot.css` (`AppKit.mascot`). Demo: `demo/mascot/index.html`.

A round mascot button with a face that blinks, follows a finger, wobbles on a tap and can be petted (hold about 600 ms), plus a speech bubble that says one thing at a time. The kit ships no art and no strings: the app passes an SVG string and every word.

    <link rel="stylesheet" href="/app-kit/ak-tokens.css">
    <link rel="stylesheet" href="/app-kit/ak-mascot.css">
    <script src="/app-kit/ak-mascot.js"></script>

    <div class="row"><button type="button" id="mascot" aria-label="Helper"></button></div>

    var m = AppKit.mascot.mount(document.getElementById('mascot'), { art: svgString, mood: 'happy' });
    m.setMood('excited');                       // happy, excited, sleepy or sad
    m.say({ text: 'Two things to do', more: '+1 more', onTap: open, onDismiss: hide, dismissLabel: 'Hide' });
    m.say(null);                                // hide the bubble
    m.destroy();

Plain ES5, no build step, adds only `window.AppKit.mascot`.

## API

`AppKit.mascot.mount(button, opts)` turns the button into the mascot and returns `{ setMood, say, destroy }`.

| Option | Default | Meaning |
| --- | --- | --- |
| `art` | empty | The SVG markup, set as the button's content. It is trusted markup from the app, never user text. |
| `mood` | `'happy'` | The first mood. |
| `reducedMotion` | the `prefers-reduced-motion` setting | `true` or `false` overrides the setting. |

- `setMood(mood)`: `'happy'`, `'excited'`, `'sleepy'` or `'sad'`.
- `say({ text, more?, onTap?, onDismiss?, dismissLabel? })`: shows the bubble. `text` and `more` are set as text. `more` is a ready string such as `"+2 more"`. A tap on the text calls `onTap`, the X calls `onDismiss` (the app decides what dismissing means, for example remembering the id). `dismissLabel` is the X button's accessible name (default `Hide`). `say(null)` hides the bubble.
- `destroy()`: stops the timers, removes the listeners and the bubble.

The bubble is a `div.ak-mascot-bubble` placed right after the button, with `aria-live="polite"`, so a new line is read out. While it shows, the button's parent gets the class `ak-mascot-talking` (hide your own hint with it). Put the button in a flex row; the bubble takes the rest of the width. The button's own accessible name is the app's: give it an `aria-label`.

## Art contract

The art is one `<svg>` string. The script and CSS show and hide layers by class, so the art needs these layers. Every layer also carries the class `ak-m`, which the CSS hides by default:

| Class | Shown when |
| --- | --- |
| `ak-m ak-m-eyes-open` | happy and sad. Put a group with class `ak-m-pupils` inside it: it follows the finger. |
| `ak-m ak-m-eyes-big` | excited |
| `ak-m ak-m-eyes-closed` | sleepy, and during a blink |
| `ak-m ak-m-brows-sad` | sad |
| `ak-m ak-m-tear` | sad |
| `ak-m ak-m-mouth-smile` | happy and sleepy |
| `ak-m ak-m-mouth-wide` | excited |
| `ak-m ak-m-mouth-sad` | sad |

The body and anything else without the `ak-m` class is always visible. The script writes `data-mood`, `data-eyes`, `data-mouth`, `data-brows` and `data-tear` on the button and the CSS reads them, so an app can also style by `[data-mood="sad"]`. The pupils move by the variables `--ak-ex` and `--ak-ey` (units of the SVG, at most 3). `demo/mascot/index.html` has a small neutral art to copy.

## Reduced motion

With `reducedMotion` (or the phone setting) the button gets `ak-mascot-still`: no blinking, no wobble, no pet animation, the pupils do not follow, and the CSS turns off animations and transitions. The mood, the bubble and every handler still work. The CSS also has a `prefers-reduced-motion: reduce` rule, so a page with `reducedMotion: false` on such a phone still does not animate through CSS.

## AppKit.mascot.pure

No DOM, for the app's own logic:

- `isNight(hour)`: true from 22:00 to 6:59.
- `moodFor({ bubble, hour })`: `'excited'` while a bubble shows, else `'sleepy'` at night, else `'happy'`.
- `faceFor(mood, blinking)`: `{ eyes, mouth, brows, tear }`.
- `pickBubble(entries, dismissedIds)`: from an ordered list of `{ id, ... }`, `{ entry, more }` for the first one not dismissed (`more` counts the rest), or `null`.
- `readDismissed(storage, key)` and `addDismissed(storage, key, id)`: dismissed ids kept in a `Storage` (newest last, at most 200). Junk or blocked storage reads as an empty list.
