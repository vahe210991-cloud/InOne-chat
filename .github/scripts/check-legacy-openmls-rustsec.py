#!/usr/bin/env python3
"""Fail closed unless the isolated legacy fixture has exactly its reviewed RustSec findings."""
import json
import sys
from pathlib import Path

REPORT = Path(sys.argv[1])
ALLOWLIST = Path(".github/security/openmls-legacy-fixture-rustsec-allowlist.json")

def normalized(items):
    return sorted(
        (item["advisory"]["id"], item["package"]["name"], item["package"]["version"])
        for item in items
    )

report = json.loads(REPORT.read_text(encoding="utf-8"))
policy = json.loads(ALLOWLIST.read_text(encoding="utf-8"))
actual = normalized(report.get("vulnerabilities", {}).get("list", []))
expected = sorted(
    (item["advisory_id"], item["package"], item["version"])
    for item in policy["accepted_findings"]
)

if actual != expected:
    print("Legacy fixture RustSec findings differ from the reviewed allowlist.", file=sys.stderr)
    print(f"Expected: {expected}", file=sys.stderr)
    print(f"Actual:   {actual}", file=sys.stderr)
    raise SystemExit(1)

print(f"Verified {len(actual)} exact, pre-reviewed legacy-fixture advisories; no new finding accepted.")
