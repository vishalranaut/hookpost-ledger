# Integrations · decision 1

## Goal

Preserve per-customer delivery order across webhook retries for SaaS developers.

## Decision

Partition the outbox by customer. Only the oldest pending message per customer can hold a lease. A logical clock drives expiry, retry delays and monotonically increasing fencing tokens. Snapshotting retains the sequence and the deduplication index across restarts.

## Constraints

The caller supplies durable storage and an idempotent delivery endpoint. Simulated time is integral. Removal of acknowledged entries requires a separate retention policy.

## Verification

The [test suite](../engine.test.mjs) exercises the public interface. The initial local check took 1221 ms including setup and compilation where applicable. This measures the verification command on one Linux workspace. It does not estimate production throughput.
