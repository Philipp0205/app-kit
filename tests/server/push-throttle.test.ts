import assert from "node:assert/strict";
import test from "node:test";
import { createPushThrottle } from "../../server/push-throttle.ts";

const MIN = 60_000;

test("allows the first push and collapses the same kind:ref inside the window", () => {
  const t = createPushThrottle();
  assert.equal(t.check("u1", "chat", "c1", 0), "ok");
  assert.equal(t.check("u1", "chat", "c1", MIN), "collapse");
  assert.equal(t.check("u1", "chat", "c2", MIN), "ok");
  assert.equal(t.check("u2", "chat", "c1", MIN), "ok");
  assert.equal(t.check("u1", "chat", "c1", 2 * MIN), "ok");
});

test("a collapsed push is not recorded, so it does not extend the window", () => {
  const t = createPushThrottle();
  t.check("u", "k", null, 0);
  assert.equal(t.check("u", "k", null, 119_000), "collapse");
  assert.equal(t.check("u", "k", null, 120_000), "ok");
});

test("caps at maxPerHour per rolling hour and recovers", () => {
  const t = createPushThrottle({ maxPerHour: 3 });
  for (let i = 0; i < 3; i++) assert.equal(t.check("u", "k", String(i), i * 1000), "ok");
  assert.equal(t.check("u", "k", "x", 5000), "cap");
  assert.equal(t.check("u", "k", "x", 3_600_000 + 1000), "ok");
});

test("critical kinds are never throttled or counted", () => {
  const t = createPushThrottle({ maxPerHour: 1, criticalKinds: ["alarm"] });
  for (let i = 0; i < 5; i++) assert.equal(t.check("u", "alarm", "a", i), "ok");
  assert.equal(t.check("u", "k", "1", 10), "ok");
  assert.equal(t.check("u", "k", "2", 11), "cap");
});

test("by default no kind is critical", () => {
  const t = createPushThrottle();
  assert.equal(t.check("u", "test", "a", 0), "ok");
  assert.equal(t.check("u", "test", "a", 1), "collapse");
});

test("options change the windows", () => {
  const t = createPushThrottle({ collapseMs: 10, capWindowMs: 100, maxPerHour: 1 });
  assert.equal(t.check("u", "k", "a", 0), "ok");
  assert.equal(t.check("u", "k", "a", 5), "collapse");
  assert.equal(t.check("u", "k", "b", 50), "cap");
  assert.equal(t.check("u", "k", "b", 100), "ok");
});

test("users out of the window are pruned (state does not leak between checks)", () => {
  const t = createPushThrottle({ maxPerHour: 1 });
  t.check("old", "k", "a", 0);
  t.check("new", "k", "a", 4_000_000);
  // "old" is gone: a fresh check is allowed and not a cap
  assert.equal(t.check("old", "k", "a", 4_000_001), "ok");
});
