# Never Reject

**A Codex skill that keeps Apple apps out of preventable App Review rejections.**

Never Reject fetches Apple's live App Review Guidelines on every use, screens the product before code exists, enforces the current rules while you build, and blocks “ready to submit” until a real audit has run — including, on a Mac with Xcode, a launch of the app in the iOS Simulator.

It is built for [Codex](https://chatgpt.com/download/) (the coding agent inside the ChatGPT desktop app and the Codex CLI). Install it once; it then applies across your Apple projects.

> Apple is not affiliated with this project. A high score is not an approval. Approval still depends on human review.

## Why this exists

Most App Store rejections are cheap to prevent and expensive to fix. Guideline **2.1 (App Completeness)** alone accounts for over 40% of unresolved issues — crashes, placeholder content, dead backends, and reviewers who cannot sign in. A few problems, including **4.2 minimum functionality** and **4.3 spam**, cannot be patched after the app is built.

Never Reject is the gate you run *before* you write the feature, *while* you write it, and *immediately before* you upload.

## What you get

| Mode | When it runs | What it does |
|---|---|---|
| **Design** | You describe a new app, feature, or monetization model | Screens 4.2, 4.3, prohibited and license-gated businesses before any code exists |
| **Build** | You add login, IAP, permissions, UGC, AI, ads, Kids, VPN, health, … | Ships the paired App Review requirement in the same change |
| **Gate** | You say the app is ready for TestFlight or the App Store | Live policy refresh → static audit → simulator reviewer run → metadata / privacy / score |

Supporting pieces:

- Live snapshot of Apple's guidelines, news, and upcoming requirements, with change detection
- Static preflight audit of the project (`preflight_audit.py`)
- Automated iOS Simulator reviewer (`simulator_review.py`) — cold launch, permission denial, dark mode, Dynamic Type, iPad, crash scan, screenshots
- Weighted approval confidence score (`confidence_score.py`)
- Rejection reply and App Review Board playbook

## Install as a Codex skill

These commands install Never Reject as a **personal Codex skill** (`$never-reject`) on macOS, Windows, and Linux.

### One command (recommended)

Requires [Node.js](https://nodejs.org/). Same command on every OS:

```bash
npx skills add AryanAliPro/never-reject --agent codex --global --yes
```

That writes the skill into Codex's user skill directory so it is available in every project.

### Without Node — macOS or Linux

```bash
mkdir -p ~/.agents/skills
git clone --depth 1 https://github.com/AryanAliPro/never-reject.git ~/.agents/skills/never-reject
```

### Without Node — Windows (PowerShell)

```powershell
New-Item -ItemType Directory -Force -Path "$env:USERPROFILE\.agents\skills" | Out-Null
git clone --depth 1 https://github.com/AryanAliPro/never-reject.git "$env:USERPROFILE\.agents\skills\never-reject"
```

### From inside Codex

In a Codex session, ask:

```text
Install the skill from AryanAliPro/never-reject
```

Or point the built-in installer at this repo:

```bash
python3 "$HOME/.codex/skills/.system/skill-installer/scripts/install-skill-from-github.py" \
  --repo AryanAliPro/never-reject --path . --name never-reject
```

After install, start a **new Codex thread** and invoke it with `$never-reject`, or just describe an Apple app — Codex will pick the skill up from the description.

### Pin it to one repository

```bash
mkdir -p .agents/skills
git clone --depth 1 https://github.com/AryanAliPro/never-reject.git .agents/skills/never-reject
```

Commit that folder so everyone on the repo gets the same gate.

## Examples

### Screen an idea before you write it

```text
$never-reject I want to build an iPhone app that wraps our marketing site
and lets users book appointments. Will this get rejected?
```

Expected: a short design-gate verdict. A thin website wrapper fails **4.2**. The skill should say so before any Swift is written, and name what native value would have to exist for the app to be viable.

### Enforce rules while building

```text
$never-reject Add email/password sign-up and a “Continue with Google” button.
```

Expected: account creation ships with **in-app account deletion** (5.1.1(v)), a way to use the app without an account unless login is core, and **Sign in with Apple** alongside Google (4.8). Those are not follow-ups — they ship in the same change.

### Gate a submission

```text
$never-reject Is this build ready for the App Store? Scheme is MyApp,
bundle is com.example.myapp. First submission, new developer account.
```

Expected: live policy refresh, `preflight_audit.py` against the project, a simulator reviewer run on macOS (or an explicit “unverified” completeness mark on Windows/Linux), review notes, and a confidence score with the remaining work ranked by rejection risk. A first submission treats warnings as blockers.

### After a rejection

```text
$never-reject App Review rejected us for 2.1 — they could not sign in.
Here is the Resolution Center message: …
```

Expected: classify metadata vs binary rejection, fix the access path, rewrite review notes, and refuse a “just resubmit the same binary with an argument.”

### Approval odds

```text
$never-reject How likely is this app to be approved? Give me the confidence score.
```

Expected: an attestation of what was actually verified, not a guess from reading the code. Unverified App Completeness caps the score at 70. The skill leads with remaining work, not the number.

## How a gate run works

From the project root, after the skill is installed:

```bash
SKILL_DIR="$HOME/.agents/skills/never-reject"          # Windows: $env:USERPROFILE\.agents\skills\never-reject

python3 "$SKILL_DIR/scripts/fetch_latest_policies.py"   # live Apple pages; bundled notes are fallback only
python3 "$SKILL_DIR/scripts/preflight_audit.py" .       # add --kids or --vpn when those rules apply
python3 "$SKILL_DIR/scripts/simulator_review.py" --check-env
python3 "$SKILL_DIR/scripts/simulator_review.py" \
  --app path/to/MyApp.app \
  --device "iPhone 17" --ipad "iPad Pro 11" \
  --out ./review-artifacts --emit-attestation ./attest.json
python3 "$SKILL_DIR/scripts/confidence_score.py" --audit /tmp/audit.json --attest ./attest.json
```

On Windows and Linux the first two scripts still run. The simulator reviewer requires **macOS + Xcode**. If it cannot run, Never Reject marks App Completeness `unverified` instead of inventing a pass.

## Requirements

| Capability | Needed for | Platform |
|---|---|---|
| Codex (ChatGPT desktop or Codex CLI) | Loading the skill | macOS, Windows, Linux |
| Python 3 | All scripts | macOS, Windows, Linux |
| Network | Live policy refresh | All |
| Xcode + iOS Simulator | Automated 2.1 reviewer run | macOS only |

## Repository layout

```text
SKILL.md                    Codex instructions (name: never-reject)
design-gate.md              Pre-build 4.2 / 4.3 / business-model screen
guidelines-reference.md     Guideline-by-guideline triggers and fixes
policy-sources.md           Official Apple URLs and the live-vs-bundled rule
privacy-and-technical.md    Privacy manifests, purpose strings, upload floors
rejection-playbook.md       Resolution Center replies and appeals
reviewer-simulation.md      Manual 2.1 walkthrough
simulator-automation.md     simctl / sandbox notes for Codex
submission-checklist.md     App Store Connect metadata and privacy
scripts/
  fetch_latest_policies.py
  preflight_audit.py
  simulator_review.py
  confidence_score.py
```

`SKILL.md` is what Codex loads. Everything else is read on demand.

## Disclaimer

Never Reject is an independent tool. It is not published, endorsed, or certified by Apple. App Review Guidelines change; the skill refreshes live pages for that reason, but it cannot replace reading Apple's current text or a human reviewer. Use of this skill does not guarantee App Store approval.

## License

[MIT](LICENSE)
