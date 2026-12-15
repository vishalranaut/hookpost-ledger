# Contributing

Run `bash verify.sh` before proposing changes. Include a minimal reproducer for each behavioral fix. Update [engine.test.mjs](engine.test.mjs) and describe the effect on memory use and running time.

The caller supplies durable storage and an idempotent delivery endpoint. Simulated time is integral. Removal of acknowledged entries requires a separate retention policy.
