#!/bin/sh
# sh test/shots.sh <port> <outdir> : the screenshots in screenshots/, from the Library test vault at 1204 x 642.
# Each is saved at the size it is on screen (1x), which is the size to judge text at.
set -e
cd "$(dirname "$0")/.."
PORT="$1"; OUT="$2"; TMP="$OUT/.full"; mkdir -p "$TMP"
SHORT="Foresee the worst"; MID="You do not rise to the level"; LONG="We hear about balance so much"; LONGEST="When we use our smartphones"
shot() { # name, ARGS json
  ARGS="$2" node test/shot.mjs "$PORT" "$TMP/$1" test/js/show.js >/dev/null
  mv "$TMP/$1@1x.png" "$OUT/$1.png"; echo "$1"
}
for T in dark light; do
  TH=obsidian; [ "$T" = light ] && TH=moonstone
  shot "sidebar-$T"         "{\"theme\":\"$TH\",\"quote\":\"$MID\"}"
  shot "note-$T"            "{\"theme\":\"$TH\",\"quote\":\"$MID\",\"note\":\"Daily Notes/2026-12-11.md\",\"right\":false}"
  shot "tab-$T"             "{\"theme\":\"$TH\",\"quote\":\"$MID\",\"where\":\"tab\",\"right\":false}"
done
shot "sidebar-short-dark"   "{\"quote\":\"$SHORT\"}"
shot "sidebar-long-dark"    "{\"quote\":\"$LONG\"}"
shot "sidebar-longest-dark" "{\"quote\":\"$LONGEST\"}"
shot "sidebar-only-dark"    "{\"quote\":\"$LONG\",\"left\":false}"
shot "another-dark"         "{\"browse\":\"$SHORT\"}"
shot "empty-dark"           "{\"empty\":true}"
shot "note-hover-dark"      "{\"quote\":\"$MID\",\"note\":\"Daily Notes/2026-12-11.md\",\"right\":false,\"hover\":true}"
shot "note-longest-dark"    "{\"quote\":\"$LONGEST\",\"note\":\"Daily Notes/2026-12-11.md\",\"right\":false}"
shot "note-both-dark"       "{\"quote\":\"$LONG\",\"note\":\"Daily Notes/2026-12-11.md\"}"
shot "note-none-dark"       "{\"quote\":\"$LONG\",\"note\":\"Daily Notes/2026-12-11.md\",\"left\":false,\"right\":false}"
shot "tab-longest-none-dark" "{\"quote\":\"$LONGEST\",\"where\":\"tab\",\"left\":false,\"right\":false}"
shot "tab-longest-left-dark" "{\"quote\":\"$LONGEST\",\"where\":\"tab\",\"right\":false}"
shot "tab-longest-both-dark" "{\"quote\":\"$LONGEST\",\"where\":\"tab\"}"
# leave the test window as it was: dark, no pinned quote, Quotebook in the sidebar
ARGS='{}' node test/shot.mjs "$PORT" "$TMP/reset" test/js/show.js >/dev/null
rm -rf "$TMP"
