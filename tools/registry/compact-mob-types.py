#!/usr/bin/env python3
"""Vendor factual mob IDs from ExportMobTypes, recording the local client hash."""
import argparse
import hashlib
import json
from pathlib import Path
import re

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("export", type=Path)
parser.add_argument("client", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args()
raw = args.export.read_bytes()
data = json.loads(raw)
ids = data["mobs"]
if data["minecraft"] != "26.3":
    parser.error("Expected the pinned Java 26.3 client.")
if not ids or len(ids) != len(set(ids)) or not all(re.fullmatch(r"minecraft:[a-z0-9_]+", value) for value in ids):
    parser.error("Expected unique canonical vanilla mob IDs.")
if not isinstance(data["classified_entity_types"], int) or data["classified_entity_types"] < len(ids):
    parser.error("Entity-classification coverage metadata is invalid.")
packed = (json.dumps(sorted(value.removeprefix("minecraft:") for value in ids), separators=(",", ":")) + "\n").encode()
source_file = args.output.with_name("sources.json")
sources = json.loads(source_file.read_text())
sources["mobs"] = {
    "source": "Java 26.3 public EntityTypes generic declarations and BuiltInRegistries.ENTITY_TYPE",
    "classification": "Mob.class.isAssignableFrom(concrete generic entity class); coverage asserted for every registered entity type",
    "client_sha256": hashlib.sha256(args.client.read_bytes()).hexdigest(),
    "vendored_sha256": hashlib.sha256(packed).hexdigest(),
    "entity_types": data["classified_entity_types"],
    "mob_types": len(ids),
}
args.output.write_bytes(packed)
source_file.write_text(json.dumps(sources, indent=2) + "\n")
print(f"Vendored {len(ids)} mob IDs with pinned-client provenance.")
