#!/bin/sh
# Build the Mac app, copy it to /Applications, and add it to the Dock (once).
set -e
cd "$(dirname "$0")"
export PATH="$HOME/.local/node/bin:$PATH"
npm run dist:mac
APP="dist/mac/PM-Central Lite.app"
DEST="/Applications/PM-Central Lite.app"
rm -rf "$DEST"
cp -R "$APP" "$DEST"
URL="file:///Applications/PM-Central%20Lite.app/"
if ! defaults read com.apple.dock persistent-apps 2>/dev/null | grep -q "PM-Central%20Lite"; then
  defaults write com.apple.dock persistent-apps -array-add "<dict><key>tile-data</key><dict><key>file-data</key><dict><key>_CFURLString</key><string>$URL</string><key>_CFURLStringType</key><integer>15</integer></dict></dict></dict>"
  killall Dock
  echo "Added to Dock."
else
  echo "Already in Dock."
fi
echo "Installed: $DEST"
