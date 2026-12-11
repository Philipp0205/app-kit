# app-kit chat room module, 0.10.0

Files: `server/chat-room.ts` (rules only), `frontend/ak-chat-room.js` and `frontend/ak-chat-room.css` (`AppKit.chatRoom`). The server file is re-exported from `server/index.ts`. Demo: `demo/chat-room/index.html`.

This is the group chat with reactions, replies, edit and delete. The plain bubble pane (`AppKit.chat`, `docs/chat.md`) is a different module and stays as it is. The two can live in one app, but they are not meant to be mounted on the same element.

## What is in

- Message rows with a coloured bar and name (a stable colour per user id), time, grouping of a person's messages within five minutes, day lines (Today, Yesterday, a short date).
- Reactions: seven quick reactions (`👍 ❤️ 😂 😮 😢 🔥 😍`), pills under the message with counts, mine outlined. Touch: hold a message for about 500 ms to open the bar. Mouse: a small react button on hover or focus.
- Replies: swipe a row right (about 60 px) or use Reply in the bar. A preview sits above the composer, the sent message shows a one-line quote that scrolls to the original when tapped. A deleted original shows "Original message deleted".
- Edit and delete of your own messages, with an "edited" mark. Delete asks `window.confirm` first.
- Copy of the message text from the bar.
- A composer that grows to a few lines. Enter sends on desktop, Shift+Enter breaks the line, on touch Enter breaks the line.
- Pending and failed messages with tap to retry, sends in order, stick to the bottom only when near it, `markRead` only while the page is visible, a visibility-aware poll.
- Server rules in `server/chat-room.ts`: the reaction list, reaction toggle and counts, quote shape, edit and delete rules.

## What is out

- **Routes.** The app writes them and maps the rule answers (`status`, `reason`) onto responses.
- **Schema and storage.** The kit has no database code. A suggestion is below.
- **Permission checks.** The app checks that the user may see and write in the chat, and who may delete (the rules only know "the author"; an app that lets admins delete other people's messages adds that itself).
- **Push, unread counts, mute.** Use `createChat` and the push batcher from `docs/chat.md` next to these rules.
- Photos, pagination, and any custom reactions beyond the seven.

## Frontend

    <link rel="stylesheet" href="/app-kit/ak-tokens.css">
    <link rel="stylesheet" href="/app-kit/ak-components.css">
    <link rel="stylesheet" href="/app-kit/ak-chat-room.css">
    <script src="/app-kit/ak-chat-room.js"></script>
    <script src="/app-kit/ak-chat-links.js"></script>   <!-- optional: http and https links -->

Plain ES5, no build step, adds only `window.AppKit.chatRoom`. The CSS uses kit tokens only. `.ak-room` fills its parent, so give the host element a height.

    var room = AppKit.chatRoom.mount(el, {
      meId: me.id,
      load: function () { return api('/api/chat'); },                     // { messages } or an array, oldest first
      send: function (text, extra) {                                      // extra is { replyTo: id } for a reply
        return api('/api/chat', { text: text, replyTo: extra && extra.replyTo });   // resolves the saved message
      },
      react: function (id, emoji, on) { return api('/api/chat/' + id + '/react', { emoji: emoji, on: on }); },  // resolves { reactions }
      edit: function (id, text) { return api('/api/chat/' + id, { text: text }); },   // resolves the saved message
      remove: function (id) { return api('/api/chat/' + id, null, 'DELETE'); },
      markRead: function () { return api('/api/chat/read', {}); }
    });
    // later: room.refresh(); room.destroy();

`mount` throws `TypeError` when `el`, `meId`, `load` or `send` is missing. It returns `{ refresh, destroy }`.

| Option | Default | Meaning |
| --- | --- | --- |
| `meId` | required | The signed-in user id. Own messages say "You" and get Edit and Delete. |
| `load()` | required | Resolves `{ messages: [...] }` or an array, oldest first. |
| `send(text, extra?)` | required | Resolves the saved message. `extra` is `{ replyTo: id }` for a reply, and not passed otherwise. A rejection marks the message failed. |
| `react(id, emoji, on)` | none | Resolves `{ reactions }` (or the array). `on` is the state wanted, so a retry cannot undo itself. The pills update at once and are reset from the answer. Without it there is no react button and the pills are disabled. |
| `edit(id, text)` | none | Resolves the saved message (`body`, `editedAt`). A rejection with a message shows it in a toast and keeps the editor open. Without it there is no Edit. |
| `remove(id)` | none | Resolves when deleted. Without it there is no Delete. |
| `markRead()` | none | Called after messages from others arrive, only while the page is visible. |
| `poll`, `pollMs` | on, 3000 | `poll: false` turns polling off. |
| `members` | none | Ordered `[{ id, name }]`, or a function returning it (read on every render). Turns on unique colours and `@` mentions. See below. |
| `maxLength` | 1000 | Longest text, in code points. |
| `formatTime(ms)` | `toLocaleTimeString` | The time shown on each row. |
| `copy` | English | Strings, see below. |

A message from `load` is `{ id, userId, userName, body, createdAt, reactions?, replyTo?, editedAt?, deleted? }`. `reactions` is `[{ emoji, count, mine }]`, `replyTo` is `{ id, userId, name, snippet, deleted }`. These are the shapes `summarizeReactions` and `quoteOf` produce. Text is always set with `textContent`.

`copy` keys (every one optional): `send`, `sending`, `failed`, `empty`, `placeholder`, `you`, `edited`, `deleted`, `react`, `reply`, `copy`, `copied`, `edit`, `del`, `save`, `cancel`, `editLabel`, `cancelReply`, `deleteConfirm`, `quoteGone`, `today`, `yesterday`, `reactFailed`, `editFailed`, `deleteFailed`, `mentionsLabel` (the accessible name of the mention picker, "Mention a member"). Failures show a toast through `AppKit.toast` when `ak-toast.js` is loaded, and are silent otherwise.

`AppKit.chatRoom.pure` has the logic without DOM: `REACTIONS`, `COLORS`, `colorFor(id, ids?)`, `dayKey`, `dayLabel`, `needsDayLine`, `isGrouped`, `toggleReaction`, `snippet`, `swipeReady`, `movedTooFar`, `enterSends`, `findMentions(text, names)`, `mentionAt(text, caret)`, `mentionMatches(people, query, selfId, limit = 6)`, `insertMention(text, start, caret, name)`. Its `REACTIONS` equals `CHAT_ROOM_REACTIONS` on the server, and its `findMentions` gives the same hits as the server one.

## Members, colors and mentions

Pass `members: [{ id, name }, ...]` (or a function that returns that array; it is read on every render, so a new member shows up on the next poll). Without it the room behaves as before.

- **Colors.** A member gets `COLORS[index % 12]`, where index is the place in the list you pass, so the first twelve members have twelve different colors and the thirteenth wraps to the first. An id that is not in the list (a member who left, or no list at all) keeps the stable hash color. The color is used for the row bar and name, the reply quote and the reply preview. `colorFor(id, ids?)` takes the ordered id list as an optional second argument. Keep the order stable (for example by join date), or colors move when the list changes.
- **Picker.** Typing `@` at the start of the text or after a non-word character opens a list above the input (`.ak-room-mentions`, `role="listbox"`, options `role="option"`) with the matching members, except you, each with a dot in the member's color. At most six show, names that start with the query first. Tap or click inserts `@Name ` and puts the caret after it; the textarea keeps the focus, so the on-screen keyboard stays open. Keys: Arrow Up and Down move, Enter or Tab select (Enter does not send while the list is open), Escape closes. On touch, Enter still breaks the line. The list closes on blur, when the caret leaves the mention, and after a send.
- **Highlight.** In a message, each `@Name` that names a member is wrapped in `<span class="ak-room-mention">` with `--mention` set to that member's color. A mention of you also gets `is-me` (a soft fill). Names match without regard to case, the longest name wins (`@Alexandra` is not `@Alex`), and a name must end at a non-word character. An `@` after a letter or digit (an email address) is not a mention. Text is split into text nodes and spans, never parsed as markup, and links made by `AppKit.chatLinks` are left alone.
- **The alert is the app's.** The kit sends nothing. On its send route the app calls `mentionedIds(text, members, senderId)` and notifies those ids with its own push or in-app notice. The function returns the ids of members the text names, without the sender, once each, in member order, and only members you pass in can come back.

## Server rules

    import { checkEdit, checkDelete, checkReact, planReaction, summarizeReactions, quoteOf, findMentions, mentionedIds } from "./app-kit/index.ts";

| Function | What it does |
| --- | --- |
| `CHAT_ROOM_REACTIONS`, `isAllowedReaction(emoji)` | The seven quick reactions; nothing else is accepted. |
| `planReaction(has, on)` | `"add"`, `"remove"` or `"none"`. `on` is the wanted state; without a boolean the request flips. Asking for the state already in place is `"none"`. |
| `summarizeReactions(rows, meId)` | Raw `{ userId, emoji }` rows to `[{ emoji, count, mine }]`, quick order first. |
| `snippetOf(text, max?)`, `QUOTE_MAX` (120) | One line, whitespace collapsed, cut with three dots. |
| `quoteOf(original, id)` | The quote of a reply's original. A deleted or missing original gives `deleted: true` and no author or text, so nothing leaks. |
| `checkEdit(message, actorId, raw, max?)` | Author only, not deleted, text cleaned like a new message. `{ ok: true, text }` or `{ ok: false, status, reason }`. |
| `checkDelete(message, actorId)` | Author only, and not twice. |
| `checkReact(message, emoji)` | A live message and an allowed emoji. |
| `findMentions(text, names)` | The `@Name` hits `{ start, end, name }` for the given names. Same rules as the client. |
| `mentionedIds(text, members, senderId)` | Ids of the members the text names: not the sender, once each, in member order. |

`status` is 400, 403 or 404 and maps straight onto the HTTP answer. Types: `ReactionSummary`, `Quote`, `Refusal`, `MentionHit`.

## Suggested SQLite tables

The app owns the schema. Boxophil keeps the `chat_messages` table from `CHAT_SQLITE_SCHEMA` (`docs/chat.md`) and adds three nullable columns and one table, in one idempotent migration (a column that exists is skipped):

    ALTER TABLE chat_messages ADD COLUMN reply_to TEXT;      -- id of the original, no foreign key so a delete cannot break replies
    ALTER TABLE chat_messages ADD COLUMN edited_at INTEGER;
    ALTER TABLE chat_messages ADD COLUMN deleted_at INTEGER; -- soft delete: the row stays, the body is cleared
    CREATE TABLE IF NOT EXISTS chat_reactions (
      message_id TEXT NOT NULL REFERENCES chat_messages(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL,
      emoji TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (message_id, user_id, emoji)
    );
    CREATE INDEX IF NOT EXISTS chat_reactions_message ON chat_reactions(message_id);

A reaction request: load the message, `checkReact`, read whether `(message, user, emoji)` exists, `planReaction(has, body.on)`, then `INSERT ... ON CONFLICT DO NOTHING` or `DELETE`, then answer with `summarizeReactions` for that message. Edit: `checkEdit`, then `UPDATE chat_messages SET body = ?, edited_at = ?`. Delete: `checkDelete`, then clear the body and set `deleted_at`, and drop its reactions. Listing: join reactions with `summarizeReactions` and build each `replyTo` with `quoteOf`.
