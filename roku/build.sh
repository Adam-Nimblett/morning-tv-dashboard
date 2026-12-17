#!/usr/bin/env bash
# Build a sideload zip whose root is the channel (manifest, source, components, images).
set -euo pipefail
cd "$(dirname "$0")"

python3 validate_channel.py --preflight

rm -f morning-board-roku.zip
zip -r -X -9 morning-board-roku.zip manifest source components images -x "*.DS_Store"

python3 validate_channel.py --zip morning-board-roku.zip
echo
echo "Archive root:"
unzip -l morning-board-roku.zip
echo
echo "Built $(pwd)/morning-board-roku.zip"
