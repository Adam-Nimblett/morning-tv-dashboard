#!/usr/bin/env bash
# Build a sideload zip whose root is the channel (manifest, source, components, images).
set -euo pipefail
cd "$(dirname "$0")"

python3 validate_channel.py --preflight

rm -f morning-board-roku.zip
if command -v zip >/dev/null 2>&1; then
  zip -r -X -9 morning-board-roku.zip manifest source components images -x "*.DS_Store"
else
  python3 - <<'PY'
import zipfile
from pathlib import Path
root = Path(".")
with zipfile.ZipFile("morning-board-roku.zip", "w", compression=zipfile.ZIP_DEFLATED) as archive:
    archive.write("manifest", "manifest")
    for folder in ("source", "components", "images"):
        for path in sorted(Path(folder).rglob("*")):
            if path.is_file() and path.name != ".DS_Store":
                archive.write(path, path.as_posix())
PY
fi

python3 validate_channel.py --zip morning-board-roku.zip
echo
echo "Archive root:"
unzip -l morning-board-roku.zip
echo
echo "Built $(pwd)/morning-board-roku.zip"
