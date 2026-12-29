import { test } from "node:test";
import a from "node:assert/strict";
import { Outbox } from "./src/index.ts";

test("recover an active lease without extending its deadline", () => {
  const q = new Outbox();
  q.tick(10);
  q.enqueue("a", "one", "data");
  const [receipt] = q.claim(1, 5);
  q.tick(14);
  const restored = Outbox.recover(q.snapshot());
  a.deepEqual(restored.claim(), []);
  restored.tick(15);
  const [retry] = restored.claim();
  a.equal(retry.id, receipt.id);
  a.notEqual(retry.token, receipt.token);
  a.throws(() => restored.settle("a", receipt.token, true), /stale receipt/);
  restored.settle("a", retry.token, true);
  a.deepEqual(restored.claim(), []);
});

test("reject duplicate collisions, stale settlements and reversed clocks", () => {
  let q = new Outbox();
  q.enqueue("a", "one", "x");
  a.equal(q.enqueue("a", "one", "x"), false);
  a.throws(() => q.enqueue("a", "one", "y"));
  const [r] = q.claim();
  q.tick(30);
  a.throws(() => q.settle("a", r.token, true));
  a.throws(() => q.tick(0));
});
test("customer ordering survives failed attempts and crash recovery", () => {
  let q = new Outbox();
  for (let i = 0; i < 300; i++) q.enqueue(String(i), String(i % 7), "data");
  let seen = Array.from({ length: 7 }, (_, i) => i - 7);
  for (let clock = 0; clock < 200; clock++) {
    q.tick(clock);
    for (const m of q.claim()) {
      let ok = +m.id % 3 !== 0 || m.attempts > 1;
      q.settle(m.id, m.token, ok);
      if (ok) {
        a.equal(+m.id, seen[m.customer] + 7);
        seen[m.customer] = +m.id;
      }
    }
    q = Outbox.recover(q.snapshot());
  }
  a.equal(Math.min(...seen), 293);
});

test("expired leases rotate across restarts with more customers than slots", () => {
  let q = new Outbox();
  const ids = Array.from({ length: 17 }, (_, i) => String(i));
  for (const id of ids) q.enqueue(id, id, "data");
  const counts = new Map(ids.map((id) => [id, 0]));
  for (let round = 0; round < 10; round++) {
    q.tick(round * 30);
    const batch = q.claim();
    a.equal(batch.length, 16);
    a.equal(new Set(batch.map((r) => r.customer)).size, 16);
    for (const r of batch) counts.set(r.customer, counts.get(r.customer) + 1);
    if (round === 1) a.equal(batch[0].customer, "16");
    // Simulate a worker crash before any delivery was acknowledged.
    q = Outbox.recover(q.snapshot());
  }
  a.equal(Math.min(...counts.values()), 9);
  a.equal(Math.max(...counts.values()), 10);
});

test("new arrivals cannot overtake a waiting customer or bypass a leased head", () => {
  let q = new Outbox();
  q.enqueue("a1", "a", "first");
  q.enqueue("a2", "a", "second");
  q.enqueue("b1", "b", "third");
  const [first] = q.claim(1, 5);
  q.enqueue("c1", "c", "fourth");
  q = Outbox.recover(q.snapshot());
  q.tick(5);
  a.equal(q.claim(1)[0].id, "b1");
  const retry = q.claim(1)[0];
  a.equal(retry.id, "a1");
  a.throws(() => q.settle(first.id, first.token, true), /stale receipt/);
  a.deepEqual(
    q.claim().map((r) => r.id),
    ["c1"],
  );
  q.settle(retry.id, retry.token, true);
  a.equal(q.claim()[0].id, "a2");
});

test("recovery accepts previous snapshots and keeps completed IDs deduplicated", () => {
  const original = new Outbox();
  original.enqueue("a", "one", "first");
  original.enqueue("b", "two", "second");
  original.enqueue("c", "one", "third");
  const [r] = original.claim(1);
  original.settle(r.id, r.token, true);
  const { now, seq, rows } = JSON.parse(original.snapshot());
  const q = Outbox.recover(JSON.stringify({ now, seq, rows }));
  a.equal(q.enqueue("a", "one", "first"), false);
  a.deepEqual(
    q.claim().map((m) => m.id),
    ["b", "c"],
  );
});

test("a delayed retry holds its customer queue while other customers advance", () => {
  const q = new Outbox();
  q.enqueue("a1", "a", "first");
  q.enqueue("a2", "a", "second");
  const [r] = q.claim();
  q.settle(r.id, r.token, false);
  q.enqueue("b1", "b", "other");
  const [other] = q.claim();
  a.equal(other.id, "b1");
  q.settle(other.id, other.token, true);
  a.deepEqual(q.claim(), []);
  q.tick(2);
  a.deepEqual(
    q.claim().map((m) => m.id),
    ["a1"],
  );
});
