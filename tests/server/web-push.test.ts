import assert from "node:assert/strict";
import test from "node:test";
import { createNoopPushSender, createWebPushSender, generateVapidKeys } from "../../server/web-push.ts";
import type { WebPushLib } from "../../server/web-push.ts";

function fakeLib() {
  const calls: { vapid: unknown[][]; sent: Array<{ sub: unknown; payload: string; options: unknown }> } = { vapid: [], sent: [] };
  const lib: WebPushLib = {
    setVapidDetails: (...args) => void calls.vapid.push(args),
    sendNotification: async (sub, payload, options) => void calls.sent.push({ sub, payload, options }),
    generateVAPIDKeys: () => ({ publicKey: "pub", privateKey: "priv" }),
  };
  return { lib, calls };
}

const sub = { endpoint: "https://push.test/1", p256dh: "p", auth: "a" };
const config = { subject: "mailto:a@b.test", publicKey: "pub", privateKey: "priv" };

test("sends with the default ttl and urgency and maps the subscription keys", async () => {
  const { lib, calls } = fakeLib();
  const sender = createWebPushSender(config, lib);
  await sender.send(sub, { title: "T", body: "B", url: "/x", tag: "t" });
  assert.deepEqual(calls.vapid, [["mailto:a@b.test", "pub", "priv"]]);
  assert.deepEqual(calls.sent[0].sub, { endpoint: "https://push.test/1", keys: { p256dh: "p", auth: "a" } });
  assert.deepEqual(JSON.parse(calls.sent[0].payload), { title: "T", body: "B", url: "/x", tag: "t" });
  assert.deepEqual(calls.sent[0].options, { TTL: 86400, urgency: "normal" });
});

test("ttl and urgency come from the config, id only when present", async () => {
  const { lib, calls } = fakeLib();
  const sender = createWebPushSender({ ...config, ttl: 7200, urgency: "high" }, lib);
  await sender.send(sub, { title: "T", body: "B", url: "/", tag: "t", id: "d1" });
  assert.deepEqual(JSON.parse(calls.sent[0].payload).id, "d1");
  assert.deepEqual(calls.sent[0].options, { TTL: 7200, urgency: "high" });
});

test("a failing send rejects with the library error", async () => {
  const { lib } = fakeLib();
  lib.sendNotification = async () => { throw new Error("410 gone"); };
  await assert.rejects(createWebPushSender(config, lib).send(sub, { title: "", body: "", url: "/", tag: "" }), /410 gone/);
});

test("generateVapidKeys uses the lib", () => {
  assert.deepEqual(generateVapidKeys(fakeLib().lib), { publicKey: "pub", privateKey: "priv" });
});

test("the noop sender does nothing", async () => {
  await createNoopPushSender().send(sub, { title: "", body: "", url: "/", tag: "" });
});

test("without the package and without a lib, the error says to add web-push", () => {
  let installed = true;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    import.meta.resolve("web-push");
  } catch {
    installed = false;
  }
  if (installed) return;
  assert.throws(() => generateVapidKeys(), /add web-push to the app's package\.json/);
});
