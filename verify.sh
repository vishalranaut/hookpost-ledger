#!/usr/bin/env bash
set -euo pipefail
CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
npm ci --ignore-scripts --no-audit --no-fund
npm run check
