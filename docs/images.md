# Images: cache, shrink and server checks

Three pieces, all opt-in. The app owns the routes, the auth, the storage keys and the copy.

| Piece | File | Runs in |
| --- | --- | --- |
| Authed image cache | `frontend/ak-image-cache.js` (`AppKit.imageCache`) | the page |
| Phone photo shrinking | `frontend/ak-photo.js` (`AppKit.photo`) | the page |
| Image checks and store | `server/images.ts` (`sniffImage`, `createImageStore`) | the server |

Demo: `demo/images/index.html` (serve the repo root).

## Authed image cache

An `<img src>` cannot send a Bearer token, so a protected image has to be fetched and shown as a blob URL.

```js
var cache = AppKit.imageCache({
  fetch: function (key) {
    return fetch('/api/messages/' + encodeURIComponent(key) + '/photo', { headers: { authorization: 'Bearer ' + token } })
      .then(function (r) { return r.ok ? r.blob() : null; });
  },
  max: 100
});
cache.get(id).then(function (url) { if (url) img.src = url; });
cache.peek(id);    // blob URL | null | undefined (undefined = not loaded yet)
cache.forget(id);  // revoke and drop one
cache.clear();     // revoke all: sign-out, leaving the screen
```

- The same key shares one request.
- `fetch` returns a Promise of a Blob, or `null`. `null` and an empty blob are remembered as `null` (a 404 is asked once).
- A rejected `fetch` (offline) makes `get` resolve `null` and forgets the key, so the next `get` asks again.
- Past `max` entries (default 100) the least recently used one is evicted and its blob URL revoked.
- A result that arrives after `forget` or `clear` is revoked, not stored.
- No signals, no change events: use the Promise from `get`.

## Phone photo shrinking

```js
AppKit.photo.shrink(file, {
  maxEdge: 1600,                        // long edge, px
  maxBytes: 400 * 1024,
  types: ['image/webp', 'image/jpeg'],  // tried in order
  messages: { unreadable: '...', heic: '...', tooBig: '...' }
}).then(upload, function (err) { showError(err.message); });

AppKit.photo.fitEdge(4000, 3000, 1600);  // { width: 1600, height: 1200 }, never enlarges
```

- Decodes with `createImageBitmap`, then `<img>` and `decode()`. The bitmap is closed.
- Draws on white, so a transparent PNG does not turn black as a JPEG.
- A type is used only when the browser really encodes it (the blob type matches). Quality goes from 0.82 to 0.4 in steps of 0.1. If no type fits, the edge shrinks by 0.75 and it tries again, 4 attempts in all.
- Errors are friendly `Error` messages, safe to show. A HEIC the browser cannot read has its own message. `opts.messages` replaces the English defaults.
- Keep the server limit a little above `maxBytes` (free-now: 400 KB client, 600 KB server).

## Server image checks

```ts
import { createImageStore, readBody } from "./app-kit/index.ts";

const photos = createImageStore({ dir: "data/photos", prefix: "chat" });
const body = await readBody(req, 600 * 1024);        // size limit and 413 come from http.ts
const { ext, mime } = await photos.write(id, body);  // throws if not JPEG, PNG or WebP
const found = await photos.read(id);                 // { data, mime } | null
await photos.remove(id);
await photos.sweep(() => liveIdsFromDb(), { graceMs: 30000 });  // number removed, never throws
```

- `sniffImage(bytes)` looks at magic bytes only: JPEG `FF D8 FF`, PNG `89 50 4E 47 0D 0A 1A 0A`, `RIFF....WEBP`. SVG, GIF and anything else gives `null`. Never trust the client's content type.
- Files are named `<prefix>-<id><ext>`. Ids must match `^[A-Za-z0-9_-]{1,64}$` (anything else throws, so no path tricks). The prefix may hold letters, digits, `_` and `-`. If several stores share a directory, use prefixes that do not start with each other (`chat` and `moment`, not `img` and `img-chat`).
- `write` uses a temp file and a rename, so a reader never sees half an image, and removes the same id in the other formats.
- `sweep` deletes files whose id is not live and that are older than `graceMs`. It lists the directory before it calls `liveIds`, so an image saved in between is never swept. Insert the row before you write the file.
- `readBody` stays the only body reader. Serve `read` results with the `mime` it returns and `X-Content-Type-Options: nosniff` (`sendJson` and the kit's security headers already set it for JSON).
