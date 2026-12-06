"""Reduce the export's state dimensions without losing any queried predicate.

Usage: python compact-redstone-traits.py RAW_JSON CLIENT_SHA1 OUTPUT_JSON
Generate RAW_JSON with ExportRedstoneTraits.java against the pinned client and
its libraries. Do not copy game code, assets, or the client into this repository.
"""
import json
import sys
from collections import defaultdict
from pathlib import Path

raw = json.loads(Path(sys.argv[1]).read_text())
blocks = {}
for block, states in sorted(raw.items()):
    properties = sorted(states[0]["properties"])
    relevant = []
    for prop in properties:
        groups = defaultdict(set)
        for state in states:
            key = tuple(state["properties"][p] for p in properties if p != prop)
            groups[key].add(state["mask"])
        if any(len(values) > 1 for values in groups.values()):
            relevant.append(prop)
    reduced = {}
    for state in states:
        key = ",".join(state["properties"][p] for p in relevant)
        if key in reduced:
            assert reduced[key] == state["mask"], (block, key)
        reduced[key] = state["mask"]
    blocks[block] = {"properties": relevant, "states": dict(sorted(reduced.items()))} if relevant else reduced[""]
    for state in states:
        assert reduced[",".join(state["properties"][p] for p in relevant)] == state["mask"]

output = {
    "minecraft_version": "26.3", "client_sha1": sys.argv[2],
    "bits": ["conductor", "sturdy_up", "sturdy_north", "sturdy_east", "sturdy_south", "sturdy_west", "connect_north", "connect_east", "connect_south", "connect_west", "connect_null", "trapdoor"],
    "blocks": blocks,
}
Path(sys.argv[3]).write_text(json.dumps(output, separators=(",", ":")) + "\n")
print(f"Validated {sum(map(len, raw.values()))} states; {len(blocks)} blocks")
