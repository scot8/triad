#!/usr/bin/env python3
"""Compute an App Store approval confidence score.

The score combines two inputs, because most rejection causes are not statically
detectable:

  1. preflight_audit.py --json output (mechanical findings)
  2. an attestation file recording what a human or agent actually verified

Anything not verified counts as unverified, never as passing. The maximum
achievable score is deliberately capped below 100: App Review involves human
judgment on guidelines 4.2, 4.3 and 2.3, so no static process can promise
approval.

Usage:
    python3 confidence_score.py --template > attest.json
    python3 preflight_audit.py . --json > audit.json
    python3 confidence_score.py --audit audit.json --attest attest.json

Exit codes: 0 = score >= 85, 1 = below 85 (work remains), 2 = bad usage.
"""

from __future__ import annotations

import argparse
import json
import re
import sys

PASS, PARTIAL, UNVERIFIED, FAIL, NA = "pass", "partial", "unverified", "fail", "na"
STATE_FACTOR = {PASS: 1.0, PARTIAL: 0.6, UNVERIFIED: 0.35, FAIL: 0.0}

# Weights reflect how often each area actually causes rejections, not how much
# text the guidelines devote to it. 2.1 dominates: Apple reports that over 40%
# of unresolved issues relate to App Completeness.
CATEGORIES = [
    {
        "id": "completeness",
        "weight": 26,
        "label": "2.1 App Completeness (no crashes, no placeholders, real content)",
        "guidelines": ("2.1",),
        "verify": "Run reviewer-simulation.md sections A-D on a real device.",
    },
    {
        "id": "reviewer_access",
        "weight": 14,
        "label": "2.1(a) Reviewer access (demo account, live backend, reachable IAPs)",
        "guidelines": (),
        "verify": "Confirm demo credentials work on a fresh install and the "
                  "production backend is live and not region-locked.",
    },
    {
        "id": "product_judgment",
        "weight": 14,
        "label": "4.2 / 4.3 Minimum functionality and differentiation",
        "guidelines": ("4.2", "4.3"),
        "verify": "Run design-gate.md sections 2 and 3 and name the native "
                  "capabilities and the differentiator.",
    },
    {
        "id": "metadata",
        "weight": 12,
        "label": "2.3 Accurate metadata (screenshots, description, name)",
        "guidelines": ("2.3",),
        "verify": "Work through the metadata section of submission-checklist.md.",
    },
    {
        "id": "privacy",
        "weight": 12,
        "label": "5.1.1-5.1.2 Privacy (purpose strings, manifest, App Privacy, ATT)",
        "guidelines": ("5.1.1(i", "5.1.1(ii", "5.1.1(iii", "5.1.2", "1.6",
                       "App Privacy", "Privacy manifest", "ITMS-91"),
        "verify": "Confirm code, PrivacyInfo.xcprivacy, privacy policy and the "
                  "App Privacy answers all describe the same data practices.",
    },
    {
        "id": "payments",
        "weight": 10,
        "label": "3.1 Payments (IAP, paywall disclosures, restore)",
        "guidelines": ("3.1",),
        "verify": "Complete a sandbox purchase and a restore; check the paywall "
                  "shows price, period, renewal, Terms and Privacy links.",
    },
    {
        "id": "accounts",
        "weight": 6,
        "label": "5.1.1(v) / 4.8 Accounts (in-app deletion, sign-in equivalence)",
        "guidelines": ("5.1.1(v", "4.8"),
        "verify": "Delete a real account from inside the app end to end.",
    },
    {
        "id": "safety",
        "weight": 6,
        "label": "1.2 / 2.3.6 Safety (UGC controls, age rating honesty)",
        "guidelines": ("1.2", "2.3.6", "1.3", "5.1.4"),
        "verify": "Exercise reporting and blocking; re-answer the age-rating "
                  "questionnaire accounting for UGC, chat and AI output.",
    },
    {
        "id": "legal",
        "weight": 6,
        "label": "5.x Legal and category rules (licences, regional compliance)",
        "guidelines": ("5.2", "5.3", "5.4", "5.5", "5.6"),
        "verify": "Confirm the submitting entity holds any required licence and "
                  "the app is geo-restricted to permitted regions.",
    },
    {
        "id": "technical",
        "weight": 4,
        "label": "Upload gates (SDK floor, signed manifests, export compliance)",
        "guidelines": ("2.5", "Export compliance", "ITMS-90"),
        "verify": "Build against the current required SDK and upload to "
                  "TestFlight once to clear validation.",
    },
]

MAX_SCORE = 95  # Human judgment on 4.2/4.3/2.3 is never fully predictable.


def template() -> str:
    obj = {
        "_comment": (
            "Set each value to pass, partial, unverified, fail, or na. "
            "'na' removes the category from scoring — use it only when the "
            "category genuinely does not apply (e.g. payments in a free app "
            "with no purchases). Leave anything you did not actually check as "
            "unverified; that is what it is."
        ),
        "_submission_type": "first | update",
        "categories": {c["id"]: UNVERIFIED for c in CATEGORIES},
        "notes": {c["id"]: "" for c in CATEGORIES},
    }
    return json.dumps(obj, indent=2)


def guideline_matches(key: str, guideline: str) -> bool:
    """Match a guideline key without matching a different number that merely
    contains it — '3.1' must not match '2.3.10', but must match '3.1.2'."""
    if not key:
        return False
    if not key[0].isdigit():
        return key in guideline
    return bool(re.search(r"(?<![\d.])" + re.escape(key) + r"(?![\d])", guideline))


def apply_audit(states: dict, audit: dict) -> dict:
    """Downgrade categories that the static audit found problems in."""
    evidence = {}
    for f in audit.get("findings", []):
        g, sev = f.get("guideline", ""), f.get("severity", "")
        for cat in CATEGORIES:
            if states.get(cat["id"]) == NA:
                continue
            if not any(guideline_matches(k, g) for k in cat["guidelines"]):
                continue
            cid = cat["id"]
            evidence.setdefault(cid, []).append(f"{sev}: {f.get('title')}")
            if sev == "BLOCKER":
                states[cid] = FAIL
            elif sev == "WARN" and states.get(cid) == PASS:
                states[cid] = PARTIAL
    return evidence


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--template", action="store_true",
                    help="print a blank attestation file and exit")
    ap.add_argument("--attest", help="attestation JSON file")
    ap.add_argument("--audit", help="preflight_audit.py --json output")
    ap.add_argument("--json", action="store_true", help="machine-readable output")
    args = ap.parse_args()

    if args.template:
        print(template())
        return 0

    states = {c["id"]: UNVERIFIED for c in CATEGORIES}
    notes, submission_type = {}, "unknown"

    if args.attest:
        try:
            data = json.loads(open(args.attest, encoding="utf-8").read())
        except Exception as e:
            print(f"Cannot read attestation file: {e}", file=sys.stderr)
            return 2
        submission_type = data.get("_submission_type", "unknown")
        notes = data.get("notes", {}) or {}
        for cid, val in (data.get("categories") or {}).items():
            if cid in states:
                v = str(val).strip().lower()
                if v not in (PASS, PARTIAL, UNVERIFIED, FAIL, NA):
                    print(f"Invalid state '{val}' for '{cid}'", file=sys.stderr)
                    return 2
                states[cid] = v

    audit_evidence, audit_counts = {}, None
    if args.audit:
        try:
            audit = json.loads(open(args.audit, encoding="utf-8").read())
        except Exception as e:
            print(f"Cannot read audit file: {e}", file=sys.stderr)
            return 2
        audit_evidence = apply_audit(states, audit)
        audit_counts = audit.get("counts")

    # Score only the categories that apply.
    earned = possible = 0.0
    rows = []
    for cat in CATEGORIES:
        st = states[cat["id"]]
        if st == NA:
            rows.append((cat, st, 0.0, 0.0))
            continue
        w = float(cat["weight"])
        got = w * STATE_FACTOR[st]
        earned += got
        possible += w
        rows.append((cat, st, got, w))

    raw = (earned / possible * 100.0) if possible else 0.0
    score = min(raw, float(MAX_SCORE))

    caps = []
    failed = [c for c, st, _, _ in rows if st == FAIL]
    if failed:
        score = min(score, 35.0)
        caps.append("A category is failing, so the score is capped at 35. "
                    "Submitting with a known blocker risks a rejection that "
                    "slows every future review for this account.")
    if states["completeness"] == UNVERIFIED or states["reviewer_access"] == UNVERIFIED:
        score = min(score, 70.0)
        caps.append("App Completeness or reviewer access is unverified, so the "
                    "score is capped at 70. This is the single largest cause of "
                    "rejection and it cannot be checked statically — it needs a "
                    "device run.")
    unverified = [c["label"] for c, st, _, _ in rows if st == UNVERIFIED]
    if unverified:
        score = min(score, 88.0)
        caps.append(f"{len(unverified)} category(ies) are unverified, so the "
                    "score is capped at 88. Scores above that are reserved for "
                    "apps where every applicable area was actually checked.")
    if states["product_judgment"] == UNVERIFIED:
        score = min(score, 80.0)
        caps.append("Minimum functionality and differentiation (4.2/4.3) are "
                    "unverified, so the score is capped at 80. These are "
                    "judgment calls that no script can settle.")
    if submission_type == "first" and any(
            st in (PARTIAL, UNVERIFIED) for _, st, _, _ in rows):
        score = min(score, 82.0)
        caps.append("First submissions and new developer accounts get more "
                    "scrutiny, so unresolved partials cap the score at 82. "
                    "Treat every warning as a blocker on a first release.")

    score = round(score)
    if score >= 85:
        band = "STRONG — no known blockers and the judgment-based areas are addressed"
    elif score >= 70:
        band = "MODERATE — approval plausible, but named gaps remain"
    elif score >= 50:
        band = "HIGH RISK — a rejection is more likely than not"
    else:
        band = "DO NOT SUBMIT — known blockers or almost nothing verified"

    # Ranked list of the cheapest ways to raise the score.
    actions = []
    for cat, st, got, w in rows:
        if st in (FAIL, UNVERIFIED, PARTIAL) and w:
            actions.append((w - got, cat, st))
    actions.sort(key=lambda t: -t[0])

    if args.json:
        print(json.dumps({
            "score": score,
            "max_possible": MAX_SCORE,
            "band": band,
            "submission_type": submission_type,
            "caps_applied": caps,
            "categories": [
                {"id": c["id"], "label": c["label"], "weight": c["weight"],
                 "state": st, "earned": round(got, 1),
                 "audit_evidence": audit_evidence.get(c["id"], []),
                 "note": notes.get(c["id"], "")}
                for c, st, got, w in rows
            ],
            "top_actions": [
                {"gain": round(g, 1), "id": c["id"], "verify": c["verify"]}
                for g, c, _ in actions[:5]
            ],
            "disclaimer": (
                "This is a risk estimate, not a prediction. App Review applies "
                "human judgment and no score guarantees approval."
            ),
        }, indent=2))
        return 0 if score >= 85 else 1

    print("=" * 70)
    print(f"APP STORE APPROVAL CONFIDENCE: {score}/100   (ceiling {MAX_SCORE})")
    print(f"{band}")
    print("=" * 70)
    if audit_counts:
        print(f"Static audit: {audit_counts.get('blocker', 0)} blockers, "
              f"{audit_counts.get('warn', 0)} warnings")
    print(f"Submission type: {submission_type}\n")

    label_w = 62
    for cat, st, got, w in rows:
        if st == NA:
            print(f"  {'n/a':>10}  {cat['label'][:label_w]}")
            continue
        print(f"  {st:>10}  {cat['label'][:label_w]}  {got:.1f}/{w:.0f}")
        for e in audit_evidence.get(cat["id"], [])[:3]:
            print(f"              - {e}")
        if notes.get(cat["id"]):
            print(f"              note: {notes[cat['id']]}")
    print()

    if caps:
        print("CAPS APPLIED")
        for c in caps:
            print(f"  - {c}")
        print()

    if actions:
        print("HIGHEST-VALUE WORK REMAINING")
        for gain, cat, st in actions[:5]:
            print(f"  +{gain:.1f} pts  [{st}] {cat['label']}")
            print(f"            {cat['verify']}")
        print()

    print("This is a risk estimate, not a prediction. App Review applies human")
    print("judgment on minimum functionality, differentiation and metadata, so")
    print("no score can guarantee approval. What it does tell you is whether you")
    print("have removed the causes that are within your control.")
    return 0 if score >= 85 else 1


if __name__ == "__main__":
    sys.exit(main())
