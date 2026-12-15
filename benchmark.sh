#!/usr/bin/env bash
set -euo pipefail
# Wall time for the whole developer verification cycle including tool startup.
for i in 1 2 3; do time bash verify.sh >/dev/null; done
