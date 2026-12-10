# Theme choice

`frontend/ak-theme.js`. A system / dark / light choice that the person can change. The kit tokens already follow the phone setting; this adds the override through `html[data-ak-scheme]` (see `ak-tokens.css`). Plain ES5, adds only `window.AppKit`.

    AppKit.theme.get();                 // 'system' | 'dark' | 'light'
    AppKit.theme.set('dark');           // saves it and applies it
    AppKit.theme.apply();               // sets or removes html[data-ak-scheme]
    AppKit.theme.control({ labels: { system: 'Auto', dark: 'Dark', light: 'Light' } });
    AppKit.theme.configure({ storageKey: 'my-theme' });   // default 'ak-theme'

- `system` removes `data-ak-scheme`, so the phone setting wins. `dark` and `light` set it.
- `apply()` then calls `AppKit.themeColor.start()` when `theme-color.js` is loaded, so the browser bar follows the new scheme.
- A missing or invalid stored value is `system`. Storage errors (private mode) are ignored: the choice then lasts for the page only.
- `control()` returns a `.ak-segment` element with three `.ak-segment-btn` buttons. The current choice has `aria-pressed="true"`. Labels are set as text. The app owns the copy: pass `labels` for another language. Put the element where you want it, for example in settings.
- `configure({ storageKey })` is the only option. Call it before the first `get`, `set` or `apply`. The app owns the storage key.

## Avoid a flash

Apply the choice before the first paint. Load the script without `defer` in the `<head>` and call it right after:

    <script src="/app-kit/ak-theme.js"></script>
    <script>AppKit.theme.apply();</script>

The kit ships no separate inline snippet file. If the app uses its own storage key, call `AppKit.theme.configure({ storageKey: '...' })` before `apply()`. If `theme-color.js` is loaded after, call `AppKit.themeColor.start()` yourself.
