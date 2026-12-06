"""Check the 600x420 Impeccable capture of fixtures/editor-selection.html.

This verifies pixels from the real editor, not just its theme configuration.
Requires Pillow. Coordinates sample empty space below the selected glyphs and
the same visual line outside the selection in this fixed regression fixture.
"""
import sys
from PIL import Image

image = Image.open(sys.argv[1]).convert("RGB")
assert image.size == (600, 420), "Capture the selection fixture at 600x420"
selected = image.getpixel((160, 60))
unselected = image.getpixel((400, 60))
assert selected != unselected, "Selected text is invisible on the active editor line"
assert selected[1] - selected[0] >= 5, "Selection should retain its green highlight"
print("Rendered editor selection is visible on the active line.")
