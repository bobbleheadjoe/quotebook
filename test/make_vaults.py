#!/usr/bin/env python3
"""Builds two throwaway vaults for testing Quotebook. Nothing in a real vault is touched.

    python3 test/make_vaults.py <scratch>

<scratch>/vaults/Fresh    an empty vault with only the plugin
<scratch>/vaults/Library  a copy of LifeHQ's book notes and Quote List (text only), a few quotes "of the reader's
                          own" in other shapes, a daily note and a home note with a quotebook block
"""
import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LIFEHQ = Path.home() / "Documents/Obsidian/LifeHQ"


def base(vault: Path) -> None:
    if vault.exists():
        shutil.rmtree(vault)
    plug = vault / ".obsidian/plugins/quotebook"
    plug.mkdir(parents=True)
    for f in ("main.js", "manifest.json", "styles.css"):
        shutil.copy(ROOT / f, plug / f)
    (vault / ".obsidian/community-plugins.json").write_text('["quotebook"]')
    # nativeMenus off so a right-click in the hidden copy never opens a real macOS menu
    (vault / ".obsidian/app.json").write_text(json.dumps({"nativeMenus": False, "showInlineTitle": True}))
    (vault / ".obsidian/appearance.json").write_text(json.dumps({"theme": "obsidian"}))


def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__)
        return 1
    vaults = Path(sys.argv[1]) / "vaults"
    fresh, lib = vaults / "Fresh", vaults / "Library"
    base(fresh)
    base(lib)

    notes = lib / "Books & Quotes/Book Notes"
    notes.mkdir(parents=True)
    src = LIFEHQ / "Books & Quotes/Book Notes"
    n = 0
    for f in sorted(src.glob("*.md")):
        shutil.copy(f, notes / f.name)
        n += 1
    shutil.copy(LIFEHQ / "Books & Quotes/Quote List.md", lib / "Books & Quotes/Quote List.md")
    shutil.copy(LIFEHQ / "Books & Quotes/Quotebook.md", lib / "Books & Quotes/Quotebook.md")

    (lib / "My Quotes.md").write_text(
        "# My Quotes\n\n"
        "- “A plain bullet with a link.” [[Ada Lovelace]] #quote\n"
        "- \"Straight quote marks and a dash.\" - Grace Hopper #quote\n"
        "- No quote marks at all, just a dash — Mary Oliver #quote\n"
        "* 💬 P.12 - “A star bullet with a page.” [[Annie Dillard]] #quote/favorite\n"
        "1. “A numbered line, tag first.” #quote [[Wendell Berry]]\n"
        "“Not a list line, still a quote.” [[E. B. White]] #quote\n"
        "- A line that is #quoted but not tagged the same.\n"
        "- `- 💬 \"{{VALUE:Quote}}\" [[{{VALUE:Author}}]] #quote` is how the template writes one.\n\n"
        "```\n- “Inside a code block, so not a quote.” [[Nobody]] #quote\n```\n",
        encoding="utf-8",
    )
    daily = lib / "Daily Notes"
    daily.mkdir()
    (daily / "2026-12-11.md").write_text(
        "```quotebook\n```\n\n## Plan\n\n- [ ] Write the newsletter\n- [ ] Record the Quotebook video\n- [ ] Walk before lunch\n\n## Notes\n\n",
        encoding="utf-8",
    )
    (daily / "2026-12-01.md").write_text("```quotebook\n```\n\n## Plan\n\n- [x] Outline the 12 Days videos\n", encoding="utf-8")
    (lib / "Home.md").write_text(
        "Welcome back.\n\n```quotebook\n```\n\n## Jump to\n\n- [[2026-12-11|Today’s note]]\n- [[Quote List]]\n- [[My Quotes]]\n",
        encoding="utf-8",
    )
    print(f"Fresh: {fresh}\nLibrary: {lib} ({n} book notes)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
