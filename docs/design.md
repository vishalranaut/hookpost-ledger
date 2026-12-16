# Integrations · decision 1

## Goal

Preserve per-customer delivery order across webhook retries for SaaS developers.

## Decision

Partition the outbox by customer. Only the oldest pending message per customer can hold a lease. A logical clock drives expiry, retry delays and monotonically increasing fencing tokens. Snapshotting retains the sequence and the deduplication index across restarts.

## Fair selection after timeouts

A scan from the first row on every claim can repeatedly select the same customers after leases expire. We keep pending row references grouped by customer in an insertion-ordered map. Each ordered set starts with the oldest unacknowledged row. A successful delivery removes that row. An empty customer leaves the rotation and re-enters at the back on new work.

Each claim inspects customers in turn, skips those waiting for lease expiry or retry, and moves only the customers it leased to the back. Rotation happens after the scan. With C continuously eligible customers and a batch size B, every customer receives a turn within ceil(C / B) claims. This bounds turns, not wall-clock latency.

Snapshots keep the original rows for deduplication and add an ordered list of pending customer IDs. Recovery rebuilds queues from row order before applying that list. Older snapshots without the list start in first-pending-row order.

## Costs

A claim visits at most C pending customers and copies at most B eligible heads. It no longer scans completed rows. Map and set updates are amortized constant time. The pending index adds one reference per pending row and one set per active customer. Snapshots add C customer IDs. Recovery takes linear time in retained rows plus customer count.

## Constraints

The caller supplies durable storage and an idempotent delivery endpoint. Simulated time is integral. Removal of acknowledged entries requires a separate retention policy.

## Verification

The [test suite](../engine.test.mjs) simulates ten worker crashes with 17 customers, 16 slots and 30-tick leases. No deliveries settle. Before rotation the last customer received zero leases. With rotation each customer receives nine or ten. Separate cases cover stale tokens, delayed retries, arrivals during a lease, FIFO ordering and legacy snapshots.
