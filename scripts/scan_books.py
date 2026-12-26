#!/usr/bin/env python3
"""Scan the `books/` directory and generate `data/books.json` and `data/books.js`.

Usage:
    python3 scripts/scan_books.py

Directory convention:
    books/<Category>/<Title> - <Author>.pdf (or .epub, .mobi, .azw3, .djvu, .txt)
    Optional matching cover image next to the book: <same_basename>.jpg / .png / .webp
"""

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BOOKS_DIR = ROOT / "books"
DATA_DIR = ROOT / "data"

BOOK_EXTENSIONS = {".pdf", ".epub", ".mobi", ".azw3", ".djvu", ".txt", ".md"}
COVER_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp"]


def parse_filename(stem: str) -> tuple[str, str]:
    """Extract (title, author) from `Title - Author` or return `(stem, '')`."""
    if " - " in stem:
        parts = stem.split(" - ", 1)
        return parts[0].strip(), parts[1].strip()
    cleaned = re.sub(r"[_]+", " ", stem).strip()
    return cleaned, ""


def find_cover(book_path: Path) -> str:
    for ext in COVER_EXTENSIONS:
        candidate = book_path.with_suffix(ext)
        if candidate.exists():
            return candidate.relative_to(ROOT).as_posix()
    return ""


def scan() -> list[dict]:
    if not BOOKS_DIR.exists():
        BOOKS_DIR.mkdir(parents=True, exist_ok=True)
        return []

    books: list[dict] = []
    for path in sorted(BOOKS_DIR.rglob("*")):
        if not path.is_file():
            continue
        if path.suffix.lower() not in BOOK_EXTENSIONS:
            continue

        rel_to_books = path.relative_to(BOOKS_DIR)
        category = rel_to_books.parts[0] if len(rel_to_books.parts) > 1 else "General"
        title, author = parse_filename(path.stem)
        cover = find_cover(path)

        books.append({
            "title": title,
            "author": author,
            "category": category,
            "cover": cover,
        })

    return books


def main() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    books = scan()

    if not books:
        print("No book files found in 'books/'. Keeping existing data/books.js.")
        return

    json_path = DATA_DIR / "books.json"
    js_path = DATA_DIR / "books.js"

    json_text = json.dumps(books, ensure_ascii=False, indent=2)
    json_path.write_text(json_text + "\n", encoding="utf-8")
    js_path.write_text(f"window.LIBRARY_BOOKS = {json_text};\n", encoding="utf-8")
    print(f"Generated {len(books)} book(s) -> {json_path} & {js_path}")


if __name__ == "__main__":
    main()
