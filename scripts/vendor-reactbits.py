#!/usr/bin/env python3
"""Vendor React Bits micro components (plain-CSS variant) into the app.

Usage:  python3 scripts/vendor-reactbits.py [--dest DIR]
Each component lands in <dest>/<Name>/<Name>.tsx + <Name>.css, verbatim from
the reactbits.dev registry. Re-running overwrites, so the vendor files stay a
pure copy of upstream (never hand-edit them; wrap them instead).
"""
import json
import os
import sys
import urllib.request

COMPONENTS = [
    "HoldButton", "FuseButton", "LatticeLoader", "CodeSlots", "SwipeToast",
    "PromptBar", "FolderFloat", "KeyReveal", "ActivityRibbon", "RewriteDiff",
    "AgentRelay",
]

REGISTRY = "https://reactbits.dev/r/{name}-TS-CSS.json"

# The registry 403s requests without a browser-ish Accept/UA header pair.
HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/131.0 Safari/537.36"
    ),
    "Accept": "application/json",
}


def main() -> int:
    dest = os.path.join("src", "frontend", "components", "reactbits")
    if "--dest" in sys.argv:
        dest = sys.argv[sys.argv.index("--dest") + 1]

    failures = []
    for name in COMPONENTS:
        url = REGISTRY.format(name=name)
        try:
            with urllib.request.urlopen(
                urllib.request.Request(url, headers=HEADERS), timeout=30
            ) as resp:
                payload = json.load(resp)
        except Exception as exc:  # noqa: BLE001 - report and continue
            failures.append(f"{name}: {exc}")
            continue

        out_dir = os.path.join(dest, name)
        os.makedirs(out_dir, exist_ok=True)
        for item in payload.get("files", []):
            filename = os.path.basename(item["path"])
            with open(os.path.join(out_dir, filename), "w", encoding="utf-8") as fh:
                fh.write(item["content"])
        print(f"  {name}: {', '.join(os.path.basename(i['path']) for i in payload.get('files', []))}")

    if failures:
        print("\nFAILED:")
        for f in failures:
            print(" ", f)
        return 1
    print(f"\nAll {len(COMPONENTS)} components vendored into {dest}/")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
