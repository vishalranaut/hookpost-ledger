import { test } from "node:test";
import a from "node:assert/strict";
import { Outbox } from "./src/index.ts";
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
