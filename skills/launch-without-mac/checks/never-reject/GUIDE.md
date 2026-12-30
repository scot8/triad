---
name: never-reject
description: >-
  Prevents App Store rejections by fetching Apple's live App Review Guidelines
  on every use, screening the app concept before any code is written, enforcing
  those current rules while building, and running a pre-submission audit before
  release. Use as soon as a user describes or plans an iOS, iPadOS, macOS,
  watchOS, tvOS, or visionOS app idea, feature, or monetization model — the
  minimum-functionality (4.2), spam (4.3), and licensed-category rejections can
  only be prevented at that stage. Also use when building, reviewing, or
  shipping any such app; when adding
  permissions, sign-in, accounts, in-app purchases, subscriptions, paywalls,
  user-generated content, chat, AI or LLM features, analytics, advertising, or
  tracking SDKs; when writing App Store Connect metadata, screenshots, age
  ratings, or App Privacy answers; when preparing an app for submission or
  TestFlight; and when an app has been rejected and needs a fix, a reply to
  App Review, or an appeal; and when asked how likely an app is to be approved
  or for an approval confidence score. On macOS with Xcode it also runs the app
  on the iOS Simulator to verify App Completeness automatically. Always refresh
  live Apple policy first — bundled notes are fallback only.
metadata:
  short-description: Keep Apple apps out of preventable App Review rejections
---

# Never Reject

Apple rejects apps for a small, well-known set of reasons. Almost all of them
are cheaper to prevent while writing the feature than to fix after a rejection,
and a few cannot be fixed afterwards at all. This skill operates in three modes
**after** a live policy refresh.

**Design mode** — before code exists, whenever a user describes a new app, a new
feature area, or a monetization model. Run [design-gate.md](design-gate.md).
This is the only point at which 4.2 minimum functionality, 4.3 spam, and
prohibited business models can still be addressed cheaply; once the app is
built, the only remedy is to build a materially different app. Do this even
when the user did not ask for a compliance check, and keep it to a short
verdict rather than an interrogation.

**Build mode** — active continuously while writing app code. When a trigger in
[Build-mode triggers](#build-mode-triggers) fires, apply the paired requirement
in the same change. Do not defer it to submission time.

**Gate mode** — a blocking audit before any App Store submission. Run
[The submission gate](#the-submission-gate). Never tell the user an app is ready
to submit without completing it.

On macOS with Xcode installed you can do something most agents cannot: actually
run the app. Guideline 2.1 is over 40% of unresolved issues and is only
detectable by launching the build, so drive the iOS Simulator yourself rather
than handing the user a checklist. See
[simulator-automation.md](simulator-automation.md). Measured results also lift
the confidence score's ceiling, because unverified completeness caps it at 70.

Two calibrations that should shape how hard you push. A **first submission** and
a **new developer account** get materially more scrutiny than a routine update,
so treat every warning as a blocker on a first release. And a rejection is not
just a delay: repeated rejections against the same guideline slow every future
review for that account, so shipping a submission you expect to fail is worse
than spending another day on it.

## Skill directory

`$SKILL_DIR` is the folder that contains this `SKILL.md`. Codex injects the
absolute path when the skill loads. If you need to set it yourself:

```bash
# macOS / Linux
SKILL_DIR="${HOME}/.agents/skills/never-reject"

# Windows PowerShell
# $SKILL_DIR = "$env:USERPROFILE\.agents\skills\never-reject"
```

Repo-local installs live at `.agents/skills/never-reject`. Legacy Codex
installs may be at `~/.codex/skills/never-reject`. Run every script as
`python3 "$SKILL_DIR/scripts/<script>.py"` (or `python` on Windows if
`python3` is not on PATH).

## Live policy refresh — required first, every time

Apple revises the guidelines several times a year. Bundled files in this skill
go stale. **Do not apply, cite, or enforce a rule from memory or from the
bundled markdown until this step has run in the current conversation.**

1. Check whether a usable snapshot already exists, so a long session does not
   refetch on every question:

```bash
cd "$SKILL_DIR"
python3 scripts/fetch_latest_policies.py --check-only   # exit 1 = refresh needed
python3 scripts/fetch_latest_policies.py                # the actual refresh
```

2. **Read the change report.** The fetcher compares every page against the
   previous snapshot and prints a `POLICY CHANGED SINCE THE LAST REFRESH`
   section with the added and removed lines, plus a full diff at
   `.cache/policy/<id>.diff.json`. If a rule you are about to enforce appears
   there, re-read it in the live snapshot and tell the user what changed. A
   `[REVISED — was …]` marker means Apple moved the Last Updated date, which is
   the strongest signal that something material shifted.
3. **Heed `GUIDELINE NUMBERS NOT FOUND IN THE LIVE TEXT`.** The fetcher verifies
   that every guideline number this skill cites still exists. Anything listed
   was renumbered or deleted — 2.5.10 on empty ad banners was deleted this way.
   Do not cite or enforce a number that is no longer in the live text; find the
   current one in `guidelines.txt` first.
4. Read `.cache/policy/index.json`, then the `guidelines.txt`, `news.txt`, and
   `upcoming.txt` snapshots for anything you are about to enforce. Official URLs
   and the conflict rule are in [policy-sources.md](policy-sources.md).
5. If the script exits 1, WebFetch the failed required URLs. Do not skip them.
6. **Live Apple text wins.** If a snapshot disagrees with
   `guidelines-reference.md` or `privacy-and-technical.md`, follow the snapshot
   and tell the user the live wording and the guidelines' Last Updated date.
7. Re-run the fetcher at the start of **gate mode**, and again if the
   conversation has gone idle or the user is submitting after more work.
   Snapshots are stale after 12 hours: a refresh from earlier in the same
   working session can be reused, one from a previous day cannot.

Always re-check against live pages — never the bundled files alone — for
**payments and external-link rules by storefront**, **SDK/Xcode upload floors**,
**age-rating questionnaires**, and **regional terms** (EU, Japan, Brazil, Korea,
US state age-assurance). If the live guidelines no longer contain a number the
skill mentions, do not enforce that number. Guideline 2.5.10 (empty ad banners)
was deleted; treat any similar deletion the same way.

## The nine that cause most rejections

Check these first, on every app, no exceptions. The ordering is not arbitrary:
Apple states that **over 40% of unresolved issues relate to guideline 2.1, App
Completeness** — crashes, placeholder content, incomplete information, and
reviewer access. Nothing else comes close, so start there every time.

1. **2.1 App Completeness** — crashes, placeholder content, dead URLs, a
   backend that is off, or a login App Review cannot get past. Provide a working
   demo account or a full-featured demo mode.
2. **5.1.1(v) Account deletion** — if the app can create an account, it must
   delete the account from inside the app. A support email or web form does not
   satisfy this.
3. **5.1.1(ii) Purpose strings** — every permission needs a specific, honest
   reason string naming the feature and the user benefit.
4. **3.1.1 In-App Purchase** — anything that unlocks digital content or
   functionality goes through IAP, with the required paywall disclosures.
5. **2.3.1 / 2.3.7 Accurate metadata** — screenshots must show the real app,
   descriptions must not promise absent features, no hidden features, no
   keyword stuffing.
6. **4.2 Minimum functionality** — a wrapped website, a link collection, or a
   thin client will be rejected.
7. **4.3 Spam** — indistinguishable from what already exists, or one of the
   saturated categories (dating, flashlight, sound effects, wallpaper, simple
   timers, fortune telling) without a meaningfully better experience.
8. **1.2 User-generated content** — filtering, reporting, blocking, and
   published contact info are mandatory the moment users can post anything.
9. **5.1.2(i) Tracking and data sharing** — App Tracking Transparency consent
   before any cross-app tracking, and explicit disclosure and permission before
   sharing personal data with third parties, **including third-party AI**.

## Build-mode triggers

When the left column happens, the right column ships in the same change.

| If the app… | Then it must… |
|---|---|
| Requests any permission | Declare a specific `NS*UsageDescription`; request it in context, at the moment of use, not at launch (5.1.1(ii)) |
| Reads photos or contacts | Prefer the out-of-process picker or share sheet over full library access (5.1.1(iii)) |
| Lets users create an account | Offer in-app account deletion, and let users use the app without an account unless account features are core (5.1.1(v)) |
| Uses Google/Facebook/X/WeChat/LINE/Kakao login for the primary account | Also offer an equivalent login that limits data to name and email, allows a private email, and does not track for ads — Sign in with Apple qualifies (4.8) |
| Sells or unlocks anything digital | Use StoreKit In-App Purchase, and show duration, price, what is included, auto-renewal, and working Terms of Use and Privacy Policy links on the paywall (3.1.1, 3.1.2(c)) |
| Uses a third-party payment processor | Confirm it falls under a 3.1.3 carve-out (reader, multiplatform, enterprise, real-time person-to-person, physical goods/real-world services) and state which one in the review notes |
| Lets users post, comment, chat, or upload | Add content filtering, in-app reporting with real response, user blocking, and published contact info (1.2) |
| Calls a third-party AI or LLM API | Disclose that personal data goes to third-party AI and get explicit permission; moderate model output as user-generated content; answer the age-rating questionnaire for AI-generated sensitive content (5.1.2(i), 1.2, 2.3.6) |
| Includes analytics, attribution, or ad SDKs | Gate cross-app tracking behind `ATTrackingManager` with `NSUserTrackingUsageDescription`; record every SDK for the App Privacy answers; confirm each SDK ships a signed privacy manifest (5.1.2, ITMS-91xxx) |
| Uses `UserDefaults`, file timestamps, disk space, boot time, or active keyboards | Declare the matching required-reason API category in `PrivacyInfo.xcprivacy` (see [privacy-and-technical.md](privacy-and-technical.md)) |
| Declares a background mode | Actually implement it for its intended purpose; remove unused modes (2.5.4) |
| Targets children or uses "Kids"/"For Children" wording | Follow Kids Category rules: parental gate, no third-party analytics or ads, privacy policy, and reserve that wording for the Kids Category (1.3, 2.3.8, 5.1.4) |
| Handles health, finance, gambling, crypto exchange, cannabis, VPN, or MDM | Be submitted by the licensed legal entity, geo-restrict to licensed regions, and use the required framework (`NEVPNManager` for VPN) (5.1.1(ix), 5.3, 5.4, 5.5) |
| Embeds a web view as the main experience | Add genuine native features, content, and UI beyond the website (4.2) |
| Loads or evaluates remote code | Keep functionality in the bundle; remote code that changes features violates 2.5.2 |
| Shows ads | Keep them out of extensions, widgets, and watchOS; label them; give a large dismiss control; no targeting on health, classroom, or kids data; let users report inappropriate ads (2.5.18) |
| Prompts for a rating | Use `SKStoreReviewController`/`requestReview` only, and never gate content on rating (5.6.1, 3.2.2(x)) |

Two habits matter as much as the table. Ask for permissions late and in context,
because premature prompts are both a rejection risk and a conversion problem.
And collect the minimum data the feature actually needs, because every extra
field has to be justified in the privacy policy, the App Privacy answers, and
to the reviewer.

## The submission gate

Run this before every submission, including updates. Copy the checklist and
work through it.

```
App Store submission gate:
- [ ] 0. Live Apple policy refresh completed this session
- [ ] 1. Automated audit clean (no BLOCKER findings)
- [ ] 2. Reviewer simulation run on a real device
- [ ] 3. Reviewer access confirmed working
- [ ] 4. App Store Connect metadata reviewed
- [ ] 5. Privacy and age-rating declarations consistent with the code
- [ ] 6. Category-specific rules confirmed
- [ ] 7. Review notes written
- [ ] 8. Approval confidence score computed and reported
```

**Step 0 — live policy refresh.** Run `fetch_latest_policies.py` (or WebFetch
the required URLs if it fails). Confirm the guidelines Last Updated date and
scan News plus Upcoming Requirements for anything that changes payments, SDK
floor, age ratings, or regional compliance. Live text overrides this skill.

**Step 1 — automated audit.** From the project root:

```bash
python3 "$SKILL_DIR/scripts/preflight_audit.py" .
# add --kids for Kids Category apps, --vpn for VPN apps, --json for parsing
```

Exit code 1 means at least one blocker. Fix every blocker and re-run until
clean. Triage each warning explicitly: either fix it or record why it does not
apply. The script only catches mechanically detectable causes, so a clean run is
necessary, never sufficient.

**Step 2 — reviewer simulation.** Targets guideline 2.1, which Apple says
accounts for over 40% of unresolved issues — more than every other guideline in
this skill combined. **Automate it.** Build for the simulator, then:

```bash
S="$SKILL_DIR/scripts"
python3 $S/simulator_review.py --check-env   # must pass before the run
python3 $S/simulator_review.py --app path/to/MyApp.app \
    --device "iPhone 17" --ipad "iPad Pro 11" \
    --out ./review-artifacts --emit-attestation ./attest.json
```

This inspects the built bundle, then does a fresh install, cold launch with
crash detection, relaunch with every revocable permission denied, dark mode,
largest Dynamic Type, relaunch stability, iPad compatibility, and a
crash-report scan, capturing a screenshot per state. Exit 1 means something
failed.

If `--check-env` reports that simctl cannot reach CoreSimulatorService, Xcode is
not broken — the agent sandbox is denying the Mach lookup, and neither booting
the simulator first nor widening `writable_roots` fixes it. Re-run outside the
sandbox (approve the escalation, or `codex --sandbox danger-full-access`). See
[simulator-automation.md](simulator-automation.md). If policy forbids that, mark
App Completeness `unverified` and give the user the manual checklist; never
report a pass you did not measure.

Then **read the screenshots**. The script proves the process survived; it cannot
see a blank screen, placeholder copy, or text clipped at accessibility sizes,
and all three still fail 2.1.

Finish with the parts a simulator cannot reach — IPv6-only network, real offline
behaviour, camera denial, sandbox purchase and restore, demo-account sign-in,
account deletion — using [reviewer-simulation.md](reviewer-simulation.md) and
the limits table in [simulator-automation.md](simulator-automation.md). Report
those as outstanding rather than passed. Also confirm the app builds against the
currently required SDK ([privacy-and-technical.md](privacy-and-technical.md)).

**Step 3 — reviewer access.** This is the single most common avoidable delay.
The backend must be live. Any login must have a working demo account (or an
approved full-featured demo mode) with credentials in App Store Connect. Every
configured in-app purchase must be reachable in the build. Any hardware, QR
code, or sample data the reviewer needs must be described and supplied.

**Step 4 — metadata.** Work through the metadata section of
[submission-checklist.md](submission-checklist.md). Screenshots must show the
app in use rather than a splash or login screen, all metadata must be
4+-appropriate regardless of the app's rating, and the app name is capped at 30
characters.

**Step 5 — privacy and age rating.** The App Privacy answers, the privacy
policy, `PrivacyInfo.xcprivacy`, and the code must all tell the same story. The
age-rating questionnaire must account for AI, chatbot, and user-generated
content. Mismatches here are a frequent rejection and, for age ratings, a
regulatory exposure.

**Step 6 — category rules.** If the app touches any regulated or
specially-governed area, re-read that guideline in the **live**
`guidelines.txt` snapshot, then the matching section of
[guidelines-reference.md](guidelines-reference.md) only as a fix checklist.

**Step 7 — review notes.** Use the template below. Generic notes get rejected
under 2.3.1; specificity measurably speeds up review.

```
WHAT THIS APP DOES
<Two or three sentences on the core user value.>

DEMO ACCESS
Username: <…>   Password: <…>
<Or: full-featured demo mode, no login required.>
Backend status: live and accessible.

HOW TO REACH THE MAIN FEATURES
1. <Step-by-step path to the primary feature.>
2. <Path to any feature that is not obvious from the UI.>

IN-APP PURCHASES
<Each IAP, what it unlocks, and exactly where to find it in the app.
Note any that cannot be exercised in review and why.>

NEW IN THIS VERSION
<Specific description of each new feature and product change.>

PERMISSIONS AND DATA
<Each permission, the feature that needs it, and what happens if denied.>
<Any third-party AI or data sharing, and where the user consents to it.>

COMPLIANCE NOTES
<Licenses, regulatory approvals, entitlements, or guideline carve-outs relied
on, with the guideline number and supporting documentation attached.>
```

**Step 8 — approval confidence score.** Finish with a score, not a claim of
success. Fill in an attestation file recording what was *actually* verified in
steps 1-7, then combine it with the audit:

```bash
cd <project>
S="$SKILL_DIR/scripts"
python3 $S/preflight_audit.py . --json > /tmp/audit.json
# Prefer the attestation emitted by simulator_review.py in step 2 — it records
# what was measured. Otherwise start from a blank one:
#   python3 $S/confidence_score.py --template > ./attest.json
# Then fill in the categories only a human can confirm: reviewer_access,
# product_judgment, metadata, payments, accounts, safety, legal.
python3 $S/confidence_score.py --audit /tmp/audit.json --attest ./attest.json
```

The score weights each area by how often it actually causes rejections, so App
Completeness carries 26 points and upload gates carry 4. The audit downgrades
categories automatically: a blocker fails its category, a warning caps it at
partial. Ceilings apply — a failing category caps the score at 35, unverified
completeness or reviewer access caps it at 70, and any unverified category at
all caps it at 88. The maximum is 95, never 100.

Three rules when reporting it:

- **Mark unverified things unverified.** Setting a category to `pass` because it
  looks fine in code, when nobody ran the app, produces a number that is worse
  than no number. Use `na` only when a category genuinely does not apply, such
  as payments in an app with no purchases.
- **Lead with the remaining work, not the score.** The
  `HIGHEST-VALUE WORK REMAINING` list is ranked by points recoverable, which is
  also roughly ranked by rejection risk. That is the actionable output.
- **Never present the score as a guarantee.** Say what it is: an estimate of how
  much controllable risk has been removed. Approval also depends on human
  judgment about minimum functionality, differentiation, and metadata, which no
  script can settle. Below 85, say plainly that submitting now is a gamble and
  name the most likely rejection reason.

## If the app is rejected

Do not resubmit the same binary with an argument attached. Read
[rejection-playbook.md](rejection-playbook.md), which covers reading the
rejection correctly, the difference between a metadata rejection and a binary
rejection, how to reply in Resolution Center, when to appeal to the App Review
Board, and the bug-fix submission path that lets an already-shipped app push a
fix while a guideline dispute is open.

## Hard rules

These end developer accounts, not just submissions. Never help implement any of
them, and flag them immediately if they appear in a codebase.

- Hiding, gating, or remotely toggling functionality so App Review sees a
  different app than users do (2.3.1) — this is treated as fraud.
- Shipping remote code or config that changes the app's features after approval
  (2.5.2).
- Tracking users, harvesting contacts, or building profiles without consent
  (5.1.2).
- Manipulating ratings, reviews, charts, search, or referrals (5.6.3).
- Impersonating another app or developer, or reusing their icon, brand, or
  product name (4.1).
- Dark patterns around purchases: bait-and-switch, tricking users into
  subscriptions, charging for undelivered content (5.6).

## Reference files

Bundled files are implementation checklists. They are **not** current policy
until the live refresh agrees with them.

- [policy-sources.md](policy-sources.md) — official Apple URLs, what to extract,
  and the live-vs-bundled conflict rule.
- [design-gate.md](design-gate.md) — pre-build gate for 4.2, 4.3, prohibited and
  license-gated business models, and launch-scope compliance decisions.
- [reviewer-simulation.md](reviewer-simulation.md) — the adversarial device
  walkthrough that catches guideline 2.1 issues before a reviewer does.
- [simulator-automation.md](simulator-automation.md) — driving the iOS Simulator
  with `simctl` and XcodeBuildMCP, and what it cannot tell you.
- [guidelines-reference.md](guidelines-reference.md) — guideline-by-guideline
  rejection triggers and the fix for each.
- [submission-checklist.md](submission-checklist.md) — metadata, screenshots,
  App Privacy, and App Store Connect checklist.
- [privacy-and-technical.md](privacy-and-technical.md) — privacy manifests,
  required-reason APIs, purpose strings, upload errors, SDK floors.
- [rejection-playbook.md](rejection-playbook.md) — after a rejection: reply and
  appeal templates.

## Scripts

- `scripts/fetch_latest_policies.py` — live policy refresh, change detection
  against the previous snapshot, and verification that cited guideline numbers
  still exist. `--check-only` reports snapshot age without refetching.
- `scripts/preflight_audit.py` — static rejection-risk audit of a project.
  `--json` for machine output, `--kids`, `--vpn` for category rules.
- `scripts/simulator_review.py` — automated reviewer simulation on the iOS
  Simulator: bundle inspection, cold launch, permission denial, dark mode,
  Dynamic Type, iPad, crash scan, screenshots. `--emit-attestation` feeds the
  score with measured results.
- `scripts/confidence_score.py` — weighted approval confidence score from the
  audit plus an attestation of what was actually verified. `--template` prints
  a blank attestation file.

## Codex notes

Invoke with `$never-reject`, or `/skills` to browse. Codex also selects it
when the request matches the description (new Apple app, App Review, TestFlight,
submission, rejection, approval odds).

A personal install in `~/.agents/skills/never-reject` applies to every
repository. To pin the same gate for a team, copy this directory to
`.agents/skills/never-reject` in that repo and commit it.

For persistent per-repo rules — the target SDK, the scheme and simulator to
build, the bundle identifier, whether the app is Kids Category — put them in
`AGENTS.md` at the repo root. `AGENTS.md` is always-on context; this skill loads
on demand. Recording the build invocation there makes step 2 one command
instead of a rediscovery every session.
