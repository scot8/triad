# Rejection playbook

What to do after App Review rejects a submission. The goal is to resolve it on
the next submission, not to win an argument.

Useful calibration before anything else: Apple states that **over 40% of
unresolved issues relate to guideline 2.1, App Completeness** — crashes,
placeholder content, incomplete information, reviewer access. Check that class
of cause first even when the letter cites something else.

## Step 1: classify the rejection before changing anything

App Store Connect's **status** tells you which tool to open, so read it before
reading the message.

| Status | Meaning | Action |
|---|---|---|
| **Metadata Rejected** | The issue is in the listing, not the build | Edit the fields, reply in Resolution Center, resubmit. **No new binary, no build-number bump, no reprocessing.** |
| **Rejected** | The issue is in the binary or the app's behavior | Fix, increment the build number, upload, resubmit. You re-enter the queue at the back and get a full fresh review, not a spot-check |
| **Developer Rejected** | You withdrew it yourself | Resubmit when ready |

Two mechanics worth internalizing. Reviewers **stop at the first blocking
issue**, so a metadata rejection is *not* evidence your binary passed — expect a
second round. And upload-time validation (`ITMS-*` errors, SDK version, privacy
manifests) is a separate gate that happens *before* a human sees the build, with
no appeal flow.

Metadata-only causes: screenshots and previews, app name, subtitle, keywords,
description, "What's New," category, age-rating answers, and broken privacy
policy, support, or marketing URLs. Binary causes: crashes, missing reviewer
access, unreachable features, missing account deletion, missing ATT prompt,
IAP bypass, missing user-generated-content controls, and 4.2 or 4.3 judgments.
App Privacy label problems are usually metadata — unless the finding is that
the binary behaves differently than the label, which is a 5.1.2 binary
rejection.

Then read the message for the guideline number. Everything downstream depends on
which of these four situations you are in.

**Metadata rejection.** The binary is fine; something in App Store Connect is
not — screenshots, description, keywords, name, subtitle, privacy policy URL,
age rating, App Privacy answers, or review notes. Fix the metadata in App Store
Connect and reply in Resolution Center. **You usually do not need a new build**,
which means resolution can take hours rather than a full review cycle. Do not
upload a new binary reflexively; it restarts the queue for nothing.

**Binary rejection.** Code or behavior must change. Fix, rebuild, increment the
build number, upload, and resubmit with review notes explaining precisely what
changed and where to verify it.

**Information request.** App Review is asking a question — for a demo account,
a license, documentation, or an explanation of how a feature works. This is not
a rejection of the app's merits. Answer completely and attach documentation. A
thorough first reply here is often the entire fix.

**Guideline dispute.** You believe the guideline was misapplied or does not
apply to your app. This is the only case where appealing is the right move, and
it should still start with a Resolution Center reply.

## Step 2: fix the actual cause, not the symptom

Map the cited guideline to
[guidelines-reference.md](guidelines-reference.md) and read the full text of
that guideline, not just the reviewer's summary. Then look for the same class of
problem everywhere else in the app. Reviewers cite one example; the next
reviewer will find the others, and repeated rejections for the same guideline
make review slower for every future submission.

Before resubmitting, re-run the audit and the gate in
[SKILL.md](SKILL.md):

```bash
python3 $SKILL_DIR/scripts/preflight_audit.py .
```

## Step 3: reply in Resolution Center

Be factual and specific. Reviewers handle a high volume; make the verification
path trivial for them. Never argue about fairness, never mention revenue impact,
never reference other apps that "do the same thing" — that last one is
counterproductive and Apple states outcomes are per-app.

```
Hello App Review team,

Thank you for the feedback regarding guideline <number> — <name>.

WHAT WE CHANGED
<Specific change 1, and the screen or flow it affects.>
<Specific change 2.>

HOW TO VERIFY
1. <Exact tap-by-tap path to the changed behavior.>
2. <Second path if needed.>
Demo account: <username> / <password>   (backend is live)

<If a fact was misunderstood:>
CLARIFICATION
<One short paragraph of fact, no argument. E.g. "The external link appears only
on the United States storefront, where guideline 3.1.1(a) states the entitlement
is not required.">

<If relying on a carve-out or entitlement:>
BASIS
<Guideline number and why the app qualifies, with documentation attached.>

Please let us know if anything else would help.
```

Attach supporting documentation whenever the rejection touches licensing,
regulatory status, rights to content, or a third-party service's terms. Apple
asks for authorization "upon request" in several guidelines — supplying it
unprompted saves a round trip.

## Step 4: appeal only when the guideline was misapplied

Appeal to the App Review Board when you have a genuine disagreement about
whether a guideline applies, and you have already replied in Resolution Center
without resolution. An appeal is not a way to escalate a correct rejection you
dislike — the Board looks for guidelines **misapplied**, not guidelines you find
unreasonable.

Apple's three rules for appeals: give specific reasons the app complies, submit
**only one appeal per rejected submission**, and answer any outstanding requests
for information *before* appealing. Include the app's Apple ID and the guideline
cited. There is no live status in Resolution Center for an appeal and no
published turnaround, so if a genuinely changed build would resolve the issue,
resubmit rather than wait.

```
GUIDELINE CITED
<Number and name.>

WHY WE BELIEVE IT DOES NOT APPLY
<Two or three factual points. Quote the guideline text that supports you.>

WHAT THE APP ACTUALLY DOES
<Plain description of the relevant behavior.>

WHY THE CURRENT IMPLEMENTATION MEETS THE GUIDELINE'S INTENT
<One paragraph.>

SUPPORTING DOCUMENTATION
<List of attachments.>
```

You may also suggest changes to the guidelines themselves through the appeal
form, which Apple explicitly invites.

## The bug-fix submission path

If the app is already on the App Store and the new build is a bug fix, Apple
will not hold the fix over an unrelated guideline violation — except for legal
or safety issues. Reply in Resolution Center stating that you would like to use
the bug-fix submission process and that you plan to address the cited issue in
your next submission. This gets an urgent fix to users while a guideline
question stays open.

## Expedited review

Submit the build normally first — it must already be in the queue. Apple accepts
two categories: a **critical bug fix** (include exact reproduction steps against
the currently shipping version) and a **time-sensitive event release** (include
the event, its date, and the app's association with it). Security
vulnerabilities and regulatory deadlines are accepted in practice.

Not accepted: wanting to launch sooner, a feature launch with no public
commitment, minor UI or performance changes, or vague justification. It is free,
there is no paid fast track, abuse costs you the privilege, and it **only speeds
review — it does not improve the odds of approval**. It is also not an appeal
path.

Underused in the other direction: you can contact App Review through the same
contact form **before** submitting, to ask for guidance on a novel monetization
model or an unusual use of a sensitive API. That is far cheaper than discovering
the answer through a rejection.

## Ask before you build, for anything unusual

If a business model, entitlement, or regulated-category question is genuinely
ambiguous after reading the guideline, raise it with Apple pre-submission rather
than guessing. The same applies to a built-in demo mode in place of a demo
account, which requires **prior Apple approval** under 2.1(a).

## TestFlight is a separate, narrower gate

Internal testing allows up to 100 App Store Connect users and needs **no Beta
App Review**. External testing allows up to 10,000 testers and **requires Beta
App Review on the first build of each version**, plus a beta app description and
feedback email. Builds expire after 90 days.

Two traps. Builds uploaded as **"TestFlight Internal Only"** are permanently
marked internal and can never be added to an external group — distribute as
"App Store Connect" to keep external eligibility. And Beta App Review is
evaluated against the App Review Guidelines but is narrower in scope: metadata,
screenshots, and product-page rules are not checked, so passing it says nothing
about whether you will clear 2.3.

## Rejection patterns worth recognizing

**Rejected again for the same guideline.** The fix addressed the reviewer's
example rather than the underlying cause. Re-read the guideline in full, audit
the entire app for that class of issue, and enumerate every change in the reply.
Repeated same-guideline rejections slow all future reviews.

**"We were unable to review your app."** Almost always reviewer access: dead
backend, expired or wrong demo credentials, a required verification code the
reviewer cannot receive, region-locked content, or hardware the reviewer does
not have. Fix access and say explicitly in the notes that the backend is live.

**Rejected under 4.3 (spam) or 4.2 (minimum functionality).** These are
judgments about the product, not defects in the build. Metadata edits will not
resolve them. The app needs materially more functionality or genuine
differentiation. Say so honestly to the user rather than iterating on
resubmissions.

**Rejected under 2.3.1 for hidden functionality.** Treat this as serious. Apple
regards concealing features from review as fraud, with removal and account
termination on the table. Find and remove any remote flag, dormant code path, or
region gate that shows reviewers something different from users.

**Approved, then removed later.** Approval is not permanent. Apps that stop
working, are no longer supported, degrade in quality, accumulate excessive
refunds and negative reviews, or fall behind the guidelines can be removed
under App Store Improvements and 5.6.4. Keep the app maintained and current.
