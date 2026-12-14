#!/usr/bin/env python3
"""Pull the quotes out of a folder of book notes into data/quotes.json.

A quote is a line tagged #quote (a list line, the way LifeHQ writes them, or a plain line):

    - 💬 P.38 - “Every action you take is a vote for the type of person you wish to become.” [[James Clear]] #quote

Each quote keeps its words exactly as written. Only the wrapping is taken off: the bullet, the 💬, the page
marker, the outer quote marks, the author link and the tag. The book is the note's name. A quote with no author
link is credited to the author in the note's properties.

    python3 tools/extract_quotes.py                      # LifeHQ's book notes -> data/quotes.json
    python3 tools/extract_quotes.py --notes <folder> --out <file.json> --report <file.txt>

It prints a report of everything it skipped, dropped as a duplicate, or had to tidy, so it can be checked by eye.
The same rules are in src/parse.ts (the plugin reads the user's own quotes with them); test/fixtures/lines.json
holds the examples both must agree on.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import unicodedata
from pathlib import Path

DEFAULT_NOTES = Path.home() / "Documents/Obsidian/LifeHQ/Books & Quotes/Book Notes"
ROOT = Path(__file__).resolve().parent.parent

DQ = "\"“”„«»"  # double quote marks that can wrap a quote
SQ = "'‘’"
PARTICLES = {"de", "del", "della", "der", "di", "da", "du", "la", "le", "van", "von", "of", "the", "bin", "ibn", "al", "y", "e", "and", "&"}

# an optional quote/callout ">" and an optional bullet, number or checkbox
LINE_RE = re.compile(r"^\s*(?:>\s*)*(?:(?:[-*+]|\d+[.)])\s+(?:\[.\]\s+)?)?(.*)$")
NOT_PROSE_RE = re.compile(r"^(?:#{1,6}\s|\||<!--|```)")
PAGE_RE = re.compile(r"^(?:pp?|pg|page)\.?\s*(\d+(?:[-–]\d+)?)(?![A-Za-z0-9])\s*(?:[-–—:,.]\s*)?", re.I)
LINK_RE = re.compile(r"\[\[([^\[\]]+)\]\]")
LINKS_END_RE = re.compile(r"(?:\s*[-–—~]\s*)?((?:\[\[[^\[\]]+\]\](?:\s*(?:,|&|and)\s*|\s*))+)$")
OTHER_TAGS_END_RE = re.compile(r"(?:\s+#[A-Za-z0-9_/-]+)+\s*$")
QUOTED_THEN_NAME_RE = re.compile(r"^([" + re.escape(DQ) + r"].*[" + re.escape(DQ) + r"])\s*(?:[-–—~]\s*)?(.+)$")
DASH_THEN_NAME_RE = re.compile(r"^(.*\S)\s+(?:[—–]|--)\s*(.+)$")


def tag_re(tag: str) -> re.Pattern:
    return re.compile(r"(^|\s)#" + re.escape(tag.lstrip("#")) + r"(?:/[A-Za-z0-9_/-]+)?(?![A-Za-z0-9_/-])", re.I)


def norm_key(text: str) -> str:
    """What makes two quotes the same quote: their letters and digits, nothing else."""
    out = []
    for ch in unicodedata.normalize("NFKD", text).lower():
        if unicodedata.category(ch)[0] in ("L", "N"):
            out.append(ch)
    return "".join(out)


def link_name(inner: str) -> str:
    """[[Folder/Name#Heading|Alias]] -> Alias, or Name."""
    if "|" in inner:
        return inner.split("|", 1)[1].strip()
    return inner.split("#", 1)[0].split("/")[-1].strip()


def join_names(names: list[str]) -> str:
    names = [n for n in names if n]
    if len(names) <= 2:
        return " & ".join(names)
    return ", ".join(names[:-1]) + " & " + names[-1]


def looks_like_name(s: str) -> bool:
    words = s.split()
    if not 1 <= len(words) <= 6 or len(s) > 60 or any(c in DQ for c in s):
        return False
    if not (words[0][0].isupper() or words[0][0].isdigit()):
        return False
    return all(w[0].isupper() or w.lower() in PARTICLES for w in words)


def strip_markers(s: str) -> str:
    """Leading emoji and symbols (💬 and friends)."""
    i = 0
    while i < len(s) and (s[i].isspace() or s[i] in "️‍" or unicodedata.category(s[i]) in ("So", "Sk")):
        i += 1
    return s[i:]


def parse_quote_line(line: str, tag: str = "quote") -> dict:
    """One line -> {"text", "author", "page", "notes"} or {"skip": reason}. Mirrors parseQuoteLine in src/parse.ts."""
    rest = LINE_RE.match(line).group(1)
    tre = tag_re(tag)
    if not tre.search(rest):
        return {"skip": "no tag"}
    if NOT_PROSE_RE.match(rest):
        return {"skip": "a heading, table or code, not a quote"}
    if "{{" in rest or "<%" in rest:
        return {"skip": "a template, not a quote"}
    notes: list[str] = []
    rest = tre.sub(r"\1", rest)
    rest = OTHER_TAGS_END_RE.sub("", rest)
    rest = strip_markers(rest).strip()

    page = ""
    pm = PAGE_RE.match(rest)
    if pm:
        page = pm.group(1).replace("–", "-")
        rest = rest[pm.end():].lstrip()
        # "P.138 a “To stand out…": a stray character or two between the page and the quote
        if rest and rest[0] not in DQ:
            for i in range(1, 4):
                if i < len(rest) and rest[i] in DQ:
                    notes.append(f"dropped “{rest[:i].strip()}” after the page number")
                    rest = rest[i:]
                    break

    author = ""
    lm = LINKS_END_RE.search(rest)
    if lm and lm.start() > 0:
        author = join_names([link_name(x) for x in LINK_RE.findall(lm.group(1))])
        rest = rest[: lm.start()].rstrip()
    else:
        qm = QUOTED_THEN_NAME_RE.match(rest)
        dm = DASH_THEN_NAME_RE.match(rest)
        if qm and looks_like_name(qm.group(2).strip().strip("*_")):
            author = qm.group(2).strip().strip("*_").strip()
            rest = qm.group(1)
        elif dm and looks_like_name(dm.group(2).strip().strip("*_")):
            author = dm.group(2).strip().strip("*_").strip()
            rest = dm.group(1)

    # links inside the quote read as their words
    rest = LINK_RE.sub(lambda x: link_name(x.group(1)), rest)
    text = rest.strip()
    if text and text[0] in DQ:
        text = text[1:]
        # Something after the closing mark. A stray character is dropped. Anything more (words, brackets, an emoji)
        # is the note-taker's own remark on the quote, often a disagreement, so the line isn't one for the card.
        last = max((i for i, c in enumerate(text) if c in DQ), default=-1)
        tail = text[last + 1:].strip() if last >= 0 else ""
        if tail and sum(c in DQ for c in text[: last + 1]) % 2 == 1:
            if len(tail) <= 3 and not any(c.isalpha() or unicodedata.category(c) in ("So", "Sk") for c in tail):
                notes.append(f"dropped “{tail}” after the quote")
                text = text[: last + 1]
            else:
                return {"skip": "has a remark after the quote"}
        if text and text[-1] in DQ:
            text = text[:-1]
        elif sum(c in DQ for c in text) % 2 == 0:
            notes.append("no closing quote mark")
    elif text and text[-1] in DQ and sum(c in DQ for c in text) % 2 == 1:
        text = text[:-1]
        notes.append("no opening quote mark")
    elif len(text) > 2 and text[0] in SQ and text[-1] in SQ:
        text = text[1:-1]
    text = re.sub(r"\s+", " ", text).strip()

    if not text:
        return {"skip": "no words"}
    if len(text.split()) < 2:
        return {"skip": "only one word"}
    return {"text": text, "author": author, "page": page, "notes": notes}


def note_authors(md: str) -> str:
    """The author property of a note, as "A & B"."""
    if not md.startswith("---"):
        return ""
    end = md.find("\n---", 3)
    if end < 0:
        return ""
    names: list[str] = []
    in_author = False
    for line in md[3:end].splitlines():
        if re.match(r"^authors?\s*:", line, re.I):
            in_author = True
            value = line.split(":", 1)[1].strip()
            if value:
                names += [v for v in re.split(r"\s*,\s*", value.strip("[]")) if v]
                in_author = False
            continue
        if in_author:
            item = re.match(r"^\s+-\s+(.*)$", line)
            if item:
                names.append(item.group(1))
            else:
                in_author = False
    cleaned = []
    for n in names:
        n = n.strip().strip("\"'")
        lm = LINK_RE.fullmatch(n)
        cleaned.append(link_name(lm.group(1)) if lm else n)
    return join_names(cleaned)


def extract(notes_dir: Path, tag: str = "quote") -> tuple[list[dict], dict]:
    quotes: list[dict] = []
    seen: dict[str, dict] = {}
    report = {"notes": 0, "notes_with_quotes": 0, "lines": 0, "skipped": [], "duplicates": [], "tidied": [], "from_properties": [], "no_author": []}
    tre = tag_re(tag)
    for path in sorted(notes_dir.glob("*.md"), key=lambda p: p.name.lower()):
        report["notes"] += 1
        md = path.read_text(encoding="utf-8")
        book = path.stem
        book_author = note_authors(md)
        found = False
        in_code = False
        for n, line in enumerate(md.splitlines(), 1):
            if line.lstrip().startswith("```"):
                in_code = not in_code
                continue
            if in_code or not tre.search(line):
                continue
            report["lines"] += 1
            where = f"{book}:{n}"
            got = parse_quote_line(line, tag)
            if "skip" in got:
                report["skipped"].append((where, got["skip"], line.strip()))
                continue
            author = got["author"]
            if not author:
                author = book_author
                if author:
                    report["from_properties"].append((where, author, got["text"]))
                else:
                    report["no_author"].append((where, got["text"]))
                    report["skipped"].append((where, "no author on the line or in the note's properties", line.strip()))
                    continue
            key = norm_key(got["text"])
            if key in seen:
                report["duplicates"].append((where, f'{seen[key]["book"]}', got["text"]))
                continue
            for note in got["notes"]:
                report["tidied"].append((where, note, got["text"]))
            q = {"text": got["text"], "author": author, "book": book}
            if got["page"]:
                q["page"] = got["page"]
            seen[key] = q
            quotes.append(q)
            found = True
        if found:
            report["notes_with_quotes"] += 1
    return quotes, report


def format_report(quotes: list[dict], report: dict, notes_dir: Path) -> str:
    out = [
        f"Quotebook extraction from {notes_dir}",
        f"{report['notes']} notes read, {report['notes_with_quotes']} with quotes, {report['lines']} tagged lines.",
        f"{len(quotes)} quotes kept, {len(report['skipped'])} skipped, {len(report['duplicates'])} duplicates dropped.",
        "",
    ]

    def section(title: str, rows: list, fmt) -> None:
        out.append(f"== {title} ({len(rows)})")
        out.extend(fmt(r) for r in rows)
        out.append("")

    section("Skipped: not in the plugin", report["skipped"], lambda r: f"  {r[0]}  [{r[1]}]\n      {r[2]}")
    section("Duplicates dropped: the same words are already in", report["duplicates"], lambda r: f"  {r[0]}  [already in {r[1]}]\n      {r[2]}")
    section("Tidied: kept, with a small repair", report["tidied"], lambda r: f"  {r[0]}  [{r[1]}]\n      {r[2]}")
    section("No author on the line: credited to the note's author", report["from_properties"], lambda r: f"  {r[0]}  -> {r[1]}\n      {r[2]}")
    lengths = sorted(len(q["text"]) for q in quotes)
    if lengths:
        out.append(f"Length in characters: shortest {lengths[0]}, middle {lengths[len(lengths) // 2]}, longest {lengths[-1]}; {sum(n > 300 for n in lengths)} over 300.")
    out.append(f"{len({q['author'] for q in quotes})} authors, {len({q['book'] for q in quotes})} books.")
    return "\n".join(out) + "\n"


def main() -> int:
    ap = argparse.ArgumentParser(description="Pull #quote lines out of book notes into a JSON file.")
    ap.add_argument("--notes", type=Path, default=DEFAULT_NOTES, help="folder of book notes (default: LifeHQ's)")
    ap.add_argument("--out", type=Path, default=ROOT / "data" / "quotes.json")
    ap.add_argument("--report", type=Path, default=ROOT / "data" / "extract-report.txt")
    ap.add_argument("--tag", default="quote")
    args = ap.parse_args()
    if not args.notes.is_dir():
        print(f"No such folder: {args.notes}", file=sys.stderr)
        return 1
    quotes, report = extract(args.notes, args.tag)
    text = format_report(quotes, report, args.notes)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(quotes, ensure_ascii=False, indent="\t") + "\n", encoding="utf-8")
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text(text, encoding="utf-8")
    print(text)
    print(f"Wrote {len(quotes)} quotes to {args.out}")
    print(f"Wrote this report to {args.report}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
