#!/usr/bin/env python3
"""Fetch Apple's live App Review and submission policy pages.

Run this at the start of every skill invocation. The snapshots are the source
of truth for this session. Bundled markdown in the skill is a fallback only.

Usage:
    python3 fetch_latest_policies.py [--json] [--out DIR]

Exit codes: 0 = all required sources fetched, 1 = at least one required source
failed (agent must retry with WebFetch), 2 = bad usage.
"""

from __future__ import annotations

import argparse
import calendar
import hashlib
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

UA = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15"
)

# Required sources must succeed for a clean refresh. Optional sources add
# context (SDK floor, news, privacy manifests) but a miss is not fatal.
SOURCES = [
    {
        "id": "guidelines",
        "title": "App Review Guidelines",
        "url": "https://developer.apple.com/app-store/review/guidelines/",
        "required": True,
        "watch": [
            r"Last Updated[:\s]+([A-Za-z]+ \d{1,2}, \d{4})",
            r"guideline 3\.1",
            r"guideline 5\.1\.2",
            r"third-party AI",
            r"United States storefront",
        ],
    },
    {
        "id": "news",
        "title": "Apple Developer News",
        "url": "https://developer.apple.com/news/",
        "required": True,
        "watch": [
            r"App Review Guidelines",
            r"Upcoming SDK",
            r"age rating",
            r"trader status",
            r"privacy manifest",
            r"Core Technology",
        ],
    },
    {
        "id": "upcoming",
        "title": "Upcoming Requirements",
        "url": "https://developer.apple.com/news/upcoming-requirements/",
        "required": True,
        "watch": [
            r"SDK",
            r"Xcode",
            r"must be built",
            r"Starting ",
            r"April ",
        ],
    },
    {
        "id": "app-review",
        "title": "App Review / avoiding common issues",
        "url": "https://developer.apple.com/distribute/app-review/",
        "required": False,
        "watch": [r"2\.1", r"common", r"40%"],
    },
    {
        "id": "sdk-list",
        "title": "Third-party SDK requirements",
        "url": "https://developer.apple.com/support/third-party-SDK-requirements/",
        "required": False,
        "watch": [r"privacy manifest", r"signature"],
    },
    {
        "id": "required-reason",
        "title": "Required-reason API",
        "url": "https://developer.apple.com/documentation/bundleresources/describing-use-of-required-reason-api.md",
        "required": False,
        "watch": [r"NSPrivacyAccessedAPICategory", r"May 1"],
    },
    {
        "id": "screenshot-specs",
        "title": "Screenshot specifications",
        "url": "https://developer.apple.com/help/app-store-connect/reference/screenshot-specifications",
        "required": False,
        "watch": [r"6\.9", r"13-inch", r"1320"],
    },
]

HEADLINE_HINTS = re.compile(
    r"(app review guidelines|guideline|sdk|xcode|age rating|"
    r"privacy manifest|trader|in-app purchase|external purchase|"
    r"notarization|digital services|core technology|kids category|"
    r"declared age|account deletion|tracking transparency)",
    re.IGNORECASE,
)


class _TextExtractor(HTMLParser):
    SKIP = {"script", "style", "noscript", "svg", "nav"}

    def __init__(self):
        super().__init__()
        self._skip = 0
        self.parts: list[str] = []

    def handle_starttag(self, tag, attrs):
        if tag in self.SKIP:
            self._skip += 1
        if tag in {"p", "div", "li", "h1", "h2", "h3", "h4", "br", "tr"}:
            self.parts.append("\n")

    def handle_endtag(self, tag):
        if tag in self.SKIP and self._skip:
            self._skip -= 1

    def handle_data(self, data):
        if self._skip:
            return
        text = data.strip()
        if text:
            self.parts.append(text + " ")


def html_to_text(html: str) -> str:
    parser = _TextExtractor()
    try:
        parser.feed(html)
    except Exception:
        text = re.sub(r"(?is)<(script|style).*?>.*?</\1>", " ", html)
        text = re.sub(r"(?s)<[^>]+>", " ", text)
        return re.sub(r"[ \t]+\n", "\n", re.sub(r"[ \t]{2,}", " ", text)).strip()
    raw = "".join(parser.parts)
    raw = re.sub(r"[ \t]{2,}", " ", raw)
    raw = re.sub(r"\n{3,}", "\n\n", raw)
    return raw.strip()


def fetch(url: str, timeout: int = 30) -> tuple[int | None, str, str | None]:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": UA,
            "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            body = resp.read()
            charset = resp.headers.get_content_charset() or "utf-8"
            return resp.status, body.decode(charset, errors="replace"), None
    except urllib.error.HTTPError as e:
        try:
            body = e.read().decode("utf-8", errors="replace")
        except Exception:
            body = ""
        return e.code, body, f"HTTP {e.code}"
    except Exception as e:
        return None, "", str(e)


def last_updated(text: str) -> str | None:
    m = re.search(r"Last Updated[:\s]+([A-Za-z]+ \d{1,2}, \d{4})", text)
    if m:
        return m.group(1)
    m = re.search(
        r"(January|February|March|April|May|June|July|August|September|"
        r"October|November|December)\s+\d{1,2},\s+\d{4}",
        text,
    )
    return m.group(0) if m else None


def headlines(text: str, limit: int = 12) -> list[str]:
    lines = [ln.strip(" -•\t") for ln in text.splitlines()]
    out, seen = [], set()
    for ln in lines:
        if 18 <= len(ln) <= 160 and HEADLINE_HINTS.search(ln):
            key = ln.lower()
            if key in seen:
                continue
            seen.add(key)
            out.append(ln)
            if len(out) >= limit:
                break
    return out


def default_out_dir() -> Path:
    skill_dir = Path(__file__).resolve().parent.parent
    return skill_dir / ".cache" / "policy"


def load_previous(out_dir: Path, sid: str) -> tuple[dict | None, str | None]:
    """Return (previous meta, previous snapshot text) for change detection."""
    meta_path = out_dir / f"{sid}.meta.json"
    snap_path = out_dir / f"{sid}.txt"
    meta = None
    if meta_path.exists():
        try:
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
        except Exception:
            meta = None
    text = None
    if snap_path.exists():
        try:
            text = snap_path.read_text(encoding="utf-8")
        except Exception:
            text = None
    return meta, text


def diff_summary(old: str, new: str, limit: int = 25) -> dict:
    """Substantive added/removed lines between two policy snapshots."""
    def norm(t: str) -> list[str]:
        return [ln.strip() for ln in t.splitlines() if len(ln.strip()) > 40]

    old_lines, new_lines = norm(old), norm(new)
    old_set, new_set = set(old_lines), set(new_lines)
    added = [ln for ln in new_lines if ln not in old_set]
    removed = [ln for ln in old_lines if ln not in new_set]
    return {
        "added_count": len(added),
        "removed_count": len(removed),
        "added": added[:limit],
        "removed": removed[:limit],
    }


# Guideline numbers this skill enforces. If a number is absent from the live
# guidelines it was renumbered or deleted (as 2.5.10 was) and must not be cited.
TRACKED_GUIDELINES = [
    "1.2", "1.3", "1.6", "2.1", "2.3.1", "2.3.6", "2.3.7", "2.3.8", "2.3.10",
    "2.5.2", "2.5.4", "2.5.18", "3.1.1", "3.1.2", "3.1.3", "3.1.5", "3.2.2",
    "4.1", "4.2", "4.3", "4.5.4", "4.8", "5.1.1", "5.1.2", "5.1.4", "5.2",
    "5.3", "5.4", "5.5", "5.6.1", "5.6.3", "5.6.4",
]


def check_tracked_guidelines(text: str) -> list[str]:
    missing = []
    for g in TRACKED_GUIDELINES:
        # Match the number as a guideline reference, not as arbitrary digits.
        if not re.search(r"(?<![\d.])" + re.escape(g) + r"(?![\d])", text):
            missing.append(g)
    return missing


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--out", default=None, help="directory for snapshots")
    ap.add_argument("--check-only", action="store_true",
                    help="report snapshot age without fetching; "
                         "exit 1 if a refresh is required")
    ap.add_argument("--max-age-hours", type=float, default=12.0,
                    help="snapshots older than this need a refresh (default 12)")
    args = ap.parse_args()

    out_dir = Path(args.out) if args.out else default_out_dir()
    out_dir.mkdir(parents=True, exist_ok=True)

    if args.check_only:
        idx_path = out_dir / "index.json"
        if not idx_path.exists():
            print("No policy snapshot exists. Full refresh required.")
            return 1
        try:
            idx = json.loads(idx_path.read_text(encoding="utf-8"))
            # fetched_at is UTC; timegm avoids the local-time shift mktime adds.
            then = calendar.timegm(time.strptime(idx["fetched_at"],
                                                 "%Y-%m-%dT%H:%M:%SZ"))
        except Exception:
            print("Policy snapshot unreadable. Full refresh required.")
            return 1
        age_h = (time.time() - then) / 3600.0
        fresh = age_h <= args.max_age_hours and idx.get("ok")
        print(f"Last refresh: {idx['fetched_at']} ({age_h:.1f}h ago)")
        if not idx.get("ok"):
            print(f"Previous refresh was incomplete: "
                  f"{idx.get('failed_required')}")
        print("FRESH — reuse this session's snapshots." if fresh
              else f"STALE (> {args.max_age_hours}h) — refresh before advising.")
        return 0 if fresh else 1

    results = []
    failed_required = []
    changed_sources = []
    missing_guidelines = []
    fetched_at = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())

    for src in SOURCES:
        prev_meta, prev_text = load_previous(out_dir, src["id"])
        status, body, err = fetch(src["url"])
        text = html_to_text(body) if body else ""
        ok = status == 200 and len(text) > 400
        # Apple documentation HTML is often a JS shell; the .md twin is readable.
        if not ok and "documentation/" in src["url"] and not src["url"].endswith(".md"):
            alt = src["url"].rstrip("/") + ".md"
            status, body, err = fetch(alt)
            text = html_to_text(body) if body else ""
            ok = status == 200 and len(text) > 400
            if ok:
                src = {**src, "url": alt}
        if not ok and src["required"]:
            failed_required.append(src["id"])

        snap = out_dir / f"{src['id']}.txt"
        meta_path = out_dir / f"{src['id']}.meta.json"
        digest = hashlib.sha256(text.encode("utf-8")).hexdigest()[:16] if text else None

        prev_digest = (prev_meta or {}).get("sha256_16")
        prev_updated = (prev_meta or {}).get("last_updated")
        now_updated = last_updated(text) if text else None
        first_run = prev_meta is None
        changed = bool(text) and not first_run and digest != prev_digest
        date_changed = bool(now_updated) and bool(prev_updated) and \
            now_updated != prev_updated
        diff = None
        if changed and prev_text:
            diff = diff_summary(prev_text, text)
            # Save the diff so the agent can read exactly what Apple altered.
            (out_dir / f"{src['id']}.diff.json").write_text(
                json.dumps(diff, indent=2), encoding="utf-8")
            if changed:
                changed_sources.append(src["id"])

        if text:
            snap.write_text(text, encoding="utf-8")

        if src["id"] == "guidelines" and text:
            missing_guidelines = check_tracked_guidelines(text)

        meta = {
            "id": src["id"],
            "title": src["title"],
            "url": src["url"],
            "required": src["required"],
            "http_status": status,
            "ok": ok,
            "error": None if ok else (err or f"short or empty body ({len(text)} chars)"),
            "bytes": len(body),
            "text_chars": len(text),
            "sha256_16": digest,
            "last_updated": now_updated,
            "previous_last_updated": prev_updated,
            "first_run": first_run,
            "content_changed": changed,
            "last_updated_changed": date_changed,
            "diff": diff,
            "headlines": headlines(text) if text else [],
            "fetched_at": fetched_at,
            "snapshot": str(snap) if text else None,
        }
        meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
        results.append(meta)

    index = {
        "fetched_at": fetched_at,
        "ok": not failed_required,
        "failed_required": failed_required,
        "changed_since_last_refresh": changed_sources,
        "guideline_numbers_not_found": missing_guidelines,
        "out_dir": str(out_dir),
        "sources": results,
        "rule": (
            "Live Apple text in these snapshots is the source of truth for this "
            "session. Bundled skill markdown is fallback only. If a snapshot "
            "conflicts with guidelines-reference.md or privacy-and-technical.md, "
            "follow the snapshot and say so."
        ),
    }
    (out_dir / "index.json").write_text(json.dumps(index, indent=2), encoding="utf-8")

    if args.json:
        print(json.dumps(index, indent=2))
    else:
        print(f"App Store live policy refresh — {fetched_at}")
        print(f"Snapshots: {out_dir}\n")
        for r in results:
            mark = "OK " if r["ok"] else "FAIL"
            extra = f"  last updated: {r['last_updated']}" if r["last_updated"] else ""
            flag = ""
            if r["ok"]:
                if r["first_run"]:
                    flag = "  [first snapshot]"
                elif r["last_updated_changed"]:
                    flag = (f"  [REVISED — was {r['previous_last_updated']}]")
                elif r["content_changed"]:
                    flag = "  [CHANGED since last refresh]"
            print(f"[{mark}] {r['title']}{extra}{flag}")
            print(f"       {r['url']}")
            if not r["ok"]:
                print(f"       {r['error']}")
            for h in r["headlines"][:5]:
                print(f"       - {h}")
        print()

        if changed_sources:
            print("=" * 70)
            print("POLICY CHANGED SINCE THE LAST REFRESH — read before advising")
            print("=" * 70)
            for r in results:
                if not r.get("diff"):
                    continue
                d = r["diff"]
                print(f"\n{r['title']}: +{d['added_count']} / "
                      f"-{d['removed_count']} substantive lines")
                print(f"  full diff: {out_dir / (r['id'] + '.diff.json')}")
                for ln in d["added"][:8]:
                    print(f"  + {ln[:150]}")
                for ln in d["removed"][:5]:
                    print(f"  - {ln[:150]}")
            print("\nAny rule you are about to enforce that appears above must be "
                  "re-read in the live snapshot, and the change reported to the "
                  "user.\n")

        if missing_guidelines:
            print("GUIDELINE NUMBERS NOT FOUND IN THE LIVE TEXT: "
                  + ", ".join(missing_guidelines))
            print("These were renumbered or deleted. Do not cite or enforce them; "
                  "find the current number in guidelines.txt first.\n")
        if failed_required:
            print("REQUIRED SOURCE FAILED. Retry with WebFetch on:")
            for r in results:
                if r["id"] in failed_required:
                    print(f"  {r['url']}")
            print("Do not treat bundled skill markdown as current until those "
                  "pages are read.")
            return 1
        print("Live pages are the source of truth for this session.")
        guidelines = next((r for r in results if r["id"] == "guidelines"), None)
        if guidelines and guidelines.get("last_updated"):
            print(f"Guidelines last updated: {guidelines['last_updated']}")
        print("Read snapshots before applying any guideline that is storefront-, "
              "date-, payment-, age-rating-, or SDK-specific.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
