#!/usr/bin/env bash
set -euo pipefail
CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
# Wall time for the whole developer verification cycle including tool startup.
for i in 1 2 3; do time bash verify.sh >/dev/null; done
