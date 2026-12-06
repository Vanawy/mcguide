#!/usr/bin/env python3
"""Run the application's shared validator; never maintain a second grammar here."""
import argparse
import os
from pathlib import Path
import shutil
import subprocess
import sys


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("guide", type=Path)
    parser.add_argument("--json", action="store_true", help="Emit machine-readable diagnostics")
    parser.add_argument("--budget", type=int, help="Explicit user-approved operation limit for this guide/session")
    args = parser.parse_args()
    if args.budget is not None and args.budget < 1:
        parser.error("--budget must be positive")
    path = args.guide.expanduser().resolve()
    validator = os.environ.get("MCGUIDE_BIN") or shutil.which("mcguide")
    cwd = None
    if validator:
        command = [validator, "validate", str(path)]
    else:
        root = next((p for p in Path(__file__).resolve().parents if (p / "crates/mcguide-cli/Cargo.toml").is_file()), None)
        if root is None:
            parser.error("Install the mcguide CLI or set MCGUIDE_BIN to its executable path.")
        cwd = root
        command = ["cargo", "run", "--quiet", "--locked", "-p", "mcguide-cli", "--", "validate", str(path)]
    if args.budget is not None:
        command.extend(["--budget", str(args.budget)])
    if args.json:
        command.append("--json")
    try:
        return subprocess.run(command, cwd=cwd, check=False).returncode
    except OSError as error:
        print(f"Cannot run MCGuide validator: {error}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
