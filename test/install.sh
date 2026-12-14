#!/bin/sh
# sh test/install.sh <vault> : build, then copy the three plugin files into a TEST vault (never a real one).
set -e
cd "$(dirname "$0")/.."
case "$1" in *"/Documents/Obsidian/"*) echo "That looks like a real vault. Test vaults only."; exit 1;; esac
npm run build --silent
mkdir -p "$1/.obsidian/plugins/quotebook"
cp main.js manifest.json styles.css "$1/.obsidian/plugins/quotebook/"
echo "installed in $1"
