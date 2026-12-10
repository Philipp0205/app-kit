import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createImageStore, sniffImage } from "../../server/images.ts";

const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 9]);
const WEBP = Uint8Array.from([...Buffer.from("RIFF"), 1, 0, 0, 0, ...Buffer.from("WEBP"), 7]);

function tempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "ak-images-"));
}

test("sniffImage knows JPEG, PNG and WebP by magic bytes", () => {
  assert.deepEqual(sniffImage(JPEG), { ext: ".jpg", mime: "image/jpeg" });
  assert.deepEqual(sniffImage(PNG), { ext: ".png", mime: "image/png" });
  assert.deepEqual(sniffImage(WEBP), { ext: ".webp", mime: "image/webp" });
  assert.deepEqual(sniffImage(Buffer.from(JPEG)), { ext: ".jpg", mime: "image/jpeg" });
});

test("sniffImage rejects GIF, SVG, short and RIFF non-WebP input", () => {
  assert.equal(sniffImage(Buffer.from("GIF89a....")), null);
  assert.equal(sniffImage(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>")), null);
  assert.equal(sniffImage(new Uint8Array(0)), null);
  assert.equal(sniffImage(Uint8Array.from([0xff, 0xd8])), null);
  assert.equal(sniffImage(Uint8Array.from([0x89, 0x50, 0x4e, 0x47])), null);
  assert.equal(sniffImage(Uint8Array.from([...Buffer.from("RIFF"), 1, 0, 0, 0, ...Buffer.from("WAVE")])), null);
});

test("write then read round-trips and names the file prefix-id.ext", async () => {
  const dir = tempDir();
  const store = createImageStore({ dir, prefix: "chat" });
  assert.deepEqual(await store.write("a1", PNG), { ext: ".png", mime: "image/png" });
  assert.deepEqual(fs.readdirSync(dir), ["chat-a1.png"]);
  const got = await store.read("a1");
  assert.equal(got?.mime, "image/png");
  assert.deepEqual(new Uint8Array(got!.data), PNG);
  assert.equal(await store.read("nope"), null);
});

test("the default prefix is img", async () => {
  const dir = tempDir();
  await createImageStore({ dir }).write("x", JPEG);
  assert.deepEqual(fs.readdirSync(dir), ["img-x.jpg"]);
});

test("write rejects non-images and leaves nothing behind; creates the dir", async () => {
  const dir = path.join(tempDir(), "nested");
  const store = createImageStore({ dir });
  await assert.rejects(store.write("a", Buffer.from("GIF89a")));
  assert.equal(fs.existsSync(dir), false);
  await store.write("a", WEBP);
  assert.deepEqual(fs.readdirSync(dir), ["img-a.webp"]);
});

test("writing another format of the same id removes the old one, no temp files stay", async () => {
  const dir = tempDir();
  const store = createImageStore({ dir });
  await store.write("a", JPEG);
  await store.write("a", WEBP);
  assert.deepEqual(fs.readdirSync(dir), ["img-a.webp"]);
  assert.equal((await store.read("a"))?.mime, "image/webp");
});

test("ids and prefixes that could be path tricks are rejected", async () => {
  const dir = tempDir();
  const store = createImageStore({ dir });
  for (const id of ["", "../x", "a/b", "a.b", "a b", "x".repeat(65)]) {
    await assert.rejects(store.write(id, JPEG), `write ${id}`);
    await assert.rejects(store.read(id), `read ${id}`);
    await assert.rejects(store.remove(id), `remove ${id}`);
  }
  await store.write("x".repeat(64), JPEG);
  await store.write("A_b-9", JPEG);
  for (const prefix of ["", "a/b", "../x", "a.b"]) assert.throws(() => createImageStore({ dir, prefix }), TypeError);
  assert.throws(() => createImageStore({ dir: "" }), TypeError);
});

test("remove deletes every format and is fine when nothing exists", async () => {
  const dir = tempDir();
  const store = createImageStore({ dir });
  await store.write("a", PNG);
  await store.remove("a");
  await store.remove("a");
  assert.deepEqual(fs.readdirSync(dir), []);
  assert.equal(await store.read("a"), null);
});

test("sweep deletes old files that are not live, keeps live, young and foreign files", async () => {
  const dir = tempDir();
  const store = createImageStore({ dir });
  for (const id of ["live", "dead", "young"]) await store.write(id, JPEG);
  fs.writeFileSync(path.join(dir, "other-dead.jpg"), JPEG);
  fs.writeFileSync(path.join(dir, "notes.txt"), "x");
  const old = new Date(Date.now() - 120_000);
  for (const name of ["img-live.jpg", "img-dead.jpg", "other-dead.jpg"]) fs.utimesSync(path.join(dir, name), old, old);
  const removed = await store.sweep(() => new Set(["live"]));
  assert.equal(removed, 1);
  assert.deepEqual(fs.readdirSync(dir).sort(), ["img-live.jpg", "img-young.jpg", "notes.txt", "other-dead.jpg"]);
});

test("sweep honours graceMs and now", async () => {
  const dir = tempDir();
  const store = createImageStore({ dir });
  await store.write("a", JPEG);
  assert.equal(await store.sweep(() => new Set()), 0);
  assert.equal(await store.sweep(() => new Set(), { graceMs: 1000, now: Date.now() + 5000 }), 1);
  assert.deepEqual(fs.readdirSync(dir), []);
});

test("sweep lists the directory before it asks for the live ids", async () => {
  const dir = tempDir();
  const store = createImageStore({ dir });
  await store.write("old", JPEG);
  const old = new Date(Date.now() - 120_000);
  fs.utimesSync(path.join(dir, "img-old.jpg"), old, old);
  // The photo saved while liveIds runs is not in the listing, so it survives even though it is not live.
  const removed = await store.sweep(() => {
    fs.writeFileSync(path.join(dir, "img-late.jpg"), JPEG);
    fs.utimesSync(path.join(dir, "img-late.jpg"), old, old);
    return new Set<string>();
  });
  assert.equal(removed, 1);
  assert.deepEqual(fs.readdirSync(dir), ["img-late.jpg"]);
});

test("sweep never throws: missing dir gives 0, a throwing liveIds gives 0", async () => {
  assert.equal(await createImageStore({ dir: path.join(tempDir(), "missing") }).sweep(() => new Set()), 0);
  const dir = tempDir();
  const store = createImageStore({ dir });
  await store.write("a", JPEG);
  assert.equal(await store.sweep(() => { throw new Error("db down"); }, { graceMs: 0 }), 0);
  assert.deepEqual(fs.readdirSync(dir), ["img-a.jpg"]);
});
