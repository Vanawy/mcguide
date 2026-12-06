"""Verify fixture PASS markers after Impeccable captures have settled.

Run against captures of reader-regressions.html through the dev-only fixture
proxy. The marker is emitted only after the actual browser DOM assertions pass.
Its green background remains distinguishable beneath a native dialog backdrop.
"""
import sys
from PIL import Image

assert len(sys.argv) > 1, "Provide at least one settled reader fixture capture"
for path in sys.argv[1:]:
    image = Image.open(path).convert("RGB")
    red, green, blue = image.getpixel((image.width - 5, image.height - 5))
    assert green - red > 20 and green - blue > 10, f"Browser fixture did not report PASS: {path}"
    print(f"Browser fixture passed: {path}")
