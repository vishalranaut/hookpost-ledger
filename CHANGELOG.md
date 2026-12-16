# Unreleased

- Rotate leased customers to the back of the pending queue so repeated worker timeouts cannot starve later customers.
- Restore scheduling order across snapshots and support recovery from the original row-only format.

# 0.1.0

Initial implementation. Preserve per-customer delivery order across webhook retries. See the [design](docs/design.md) for scope and limitations.
