# hookpost-ledger

Preserve per-customer delivery order across webhook retries.

Each customer has a FIFO queue. A claim leases only the oldest pending message per customer, then moves those customers to the back of the rotation. A delayed retry blocks later messages from the same customer while other customers keep moving. The logical clock, fencing tokens and scheduling order survive restarts.

## Run the checks

Use Node.js 24.12 or newer and npm. From the repository root run the same checks as CI.

```sh
bash verify.sh
```

## Try a worker restart

Run this example from the repository root. Two slots serve three customers. The first worker stops before acknowledging its leases.

```sh
node --input-type=module <<'JS'
import { Outbox } from "./src/index.ts";
let queue = new Outbox();
for (const id of ["A", "B", "C"]) queue.enqueue(id, id, "example");
console.log(queue.claim(2).map(r => r.customer)); // A, B
queue = Outbox.recover(queue.snapshot());
queue.tick(30);
console.log(queue.claim(2).map(r => r.customer)); // C, A
JS
```

The next claim starts with C, even after both previous leases expire. Use the current token to settle each delivery. Receipts from an earlier lease are stale.

[Source](src/index.ts) · [Regression tests](engine.test.mjs) · [Design and complexity](docs/design.md)

## Limits

The caller supplies durable storage and an idempotent delivery endpoint. Simulated time is integral. Removal of acknowledged entries requires a separate retention policy.

Recover only trusted snapshots. Earlier snapshots load in pending message order.

See [contribution notes](CONTRIBUTING.md) and [license](LICENSE).
