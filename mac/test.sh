#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
/usr/bin/python3 - <<'PY'
import subprocess
import tempfile
from pathlib import Path

with tempfile.TemporaryDirectory() as temp:
    tests = Path(temp) / "StoreTests"
    subprocess.run(["xcrun", "swiftc", "LedgerStore.swift", "StoreTests.swift", "-o", tests], check=True)
    subprocess.run([tests], check=True)
PY
