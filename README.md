# hookpost-ledger

Preserve per-customer delivery order across webhook retries.

Partition the outbox by customer. Only the oldest pending message per customer can hold a lease. A logical clock drives expiry, retry delays and monotonically increasing fencing tokens. Snapshotting retains the sequence and the deduplication index across restarts.

## Run the checks

Use Node.js 24.12 or newer and npm. From the repository root run the same checks as CI.

```sh
bash verify.sh
```

## Executable example

[Source](src/index.ts) · [Full test suite](engine.test.mjs) · [Design decision](docs/design.md)

The excerpt below comes from the test suite.

```typescript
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
```

## Limits

The caller supplies durable storage and an idempotent delivery endpoint. Simulated time is integral. Removal of acknowledged entries requires a separate retention policy.

## Further work

Add endpoint fairness. See [contribution notes](CONTRIBUTING.md) and [license](LICENSE).
