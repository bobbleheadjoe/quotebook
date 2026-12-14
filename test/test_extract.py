#!/usr/bin/env python3
"""python3 test/test_extract.py : the extractor reads lines the way the shared examples say, and a folder of notes
the way the report says."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
from extract_quotes import extract, format_report, norm_key, note_authors, parse_quote_line  # noqa: E402


class Lines(unittest.TestCase):
    def test_examples(self):
        for f in json.loads((ROOT / "test/fixtures/lines.json").read_text(encoding="utf-8")):
            got = parse_quote_line(f["line"], f.get("tag", "quote"))
            seen = {"skip": got["skip"]} if "skip" in got else {k: got[k] for k in ("text", "author", "page")}
            self.assertEqual(seen, f["want"], f["line"])

    def test_words_are_kept(self):
        words = "It’s “free” time - or is it?"
        self.assertEqual(parse_quote_line(f"- 💬 P.9 - “{words}” [[David Kadavy]] #quote")["text"], words)

    def test_same_quote_same_key(self):
        self.assertEqual(norm_key("“It’s okay to be scared.”"), norm_key("its OKAY to be scared"))


class Folder(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        d = Path(self.tmp.name)
        (d / "Atomic Habits.md").write_text(
            '---\ntags:\n  - booknotes\nauthor:\n  - "[[James Clear]]"\npages: 320\n---\n# Notes\n'
            "- 💬 P.27 - “You do not rise to the level of your goals.” [[James Clear]] #quote\n"
            "\t- 💬 P.106 - “It is the anticipation of a reward that gets us to take action.” #quote\n"
            "- 💬 “Until you make the unconscious conscious, it will direct your life.” [[Carl Jung]] #quote\n"
            "- a note about #quote/ideas that has no quote in it: {{VALUE}}\n"
            "```\n- 💬 “Inside a code block.” [[Nobody]] #quote\n```\n",
            encoding="utf-8",
        )
        (d / "Make Time.md").write_text(
            '---\nauthor:\n  - "[[Jake Knapp]]"\n  - "[[John Zeratsky]]"\n---\n'
            "- 💬 P.109 - “We fear being out of the loop.” #quote\n"
            "- 💬 “You do not rise to the level of your goals!” [[James Clear]] #quote\n"
            "- 💬 P.138 a “To stand out, out-teach.” [[Paul Jarvis]] #quote\n",
            encoding="utf-8",
        )
        (d / "No Author.md").write_text("- 💬 “Nobody is named anywhere here.” #quote\n- 💬 #quote\n", encoding="utf-8")
        self.quotes, self.report = extract(d)
        self.dir = d

    def tearDown(self):
        self.tmp.cleanup()

    def test_quotes(self):
        self.assertEqual(
            self.quotes,
            [
                {"text": "You do not rise to the level of your goals.", "author": "James Clear", "book": "Atomic Habits", "page": "27"},
                {"text": "It is the anticipation of a reward that gets us to take action.", "author": "James Clear", "book": "Atomic Habits", "page": "106"},
                {"text": "Until you make the unconscious conscious, it will direct your life.", "author": "Carl Jung", "book": "Atomic Habits"},
                {"text": "We fear being out of the loop.", "author": "Jake Knapp & John Zeratsky", "book": "Make Time", "page": "109"},
                {"text": "To stand out, out-teach.", "author": "Paul Jarvis", "book": "Make Time", "page": "138"},
            ],
        )

    def test_report_names_everything_left_out_or_changed(self):
        r = self.report
        self.assertEqual(r["notes"], 3)
        self.assertEqual(r["notes_with_quotes"], 2)
        self.assertEqual([x[0] for x in r["duplicates"]], ["Make Time:7"])
        self.assertEqual(sorted(x[0] for x in r["skipped"]), ["Atomic Habits:12", "No Author:1", "No Author:2"])
        self.assertEqual([x[0] for x in r["tidied"]], ["Make Time:8"])
        self.assertEqual([x[0] for x in r["from_properties"]], ["Atomic Habits:10", "Make Time:6"])
        text = format_report(self.quotes, r, self.dir)
        for needle in ("5 quotes kept, 3 skipped, 1 duplicates dropped", "already in Atomic Habits", "a template, not a quote", "no author on the line", "dropped “a” after the page number"):
            self.assertIn(needle, text)

    def test_authors_from_properties(self):
        self.assertEqual(note_authors('---\nauthor:\n  - "[[A B]]"\n  - "[[C D]]"\n  - "[[E F]]"\n---\n'), "A B, C D & E F")
        self.assertEqual(note_authors("---\nauthor: Jane Doe\n---\n"), "Jane Doe")
        self.assertEqual(note_authors("no properties"), "")


if __name__ == "__main__":
    unittest.main(verbosity=1)
