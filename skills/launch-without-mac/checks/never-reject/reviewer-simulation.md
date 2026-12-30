# Reviewer simulation

Apple states that **over 40% of unresolved issues relate to guideline 2.1, App
Completeness**. That single guideline outweighs every exotic policy question in
this skill, and almost all of it is caught by using the app the way a reviewer
does before the reviewer does.

A reviewer is not a friendly beta tester. They install a fresh build on a device
they have never used, with no account, no seeded data, and no context beyond
your review notes, and they stop at the first blocking problem. Everything below
reproduces those conditions.

Run this on a **real device** for a first submission, and on any release that
touches auth, payments, permissions, or onboarding. The Simulator hides camera,
push, StoreKit, and performance failures.

## A. Cold start, as a stranger

Delete the app first — a fresh install is the single highest-yield test, because
developer devices carry state that hides broken onboarding.

1. Install the exact build you will submit, on a device with no prior data.
2. Launch. It must not crash, hang, or show a blank screen. Crash on launch is
   the most common rejection there is.
3. Go through onboarding without skipping. Every screen must be finished and
   real: no lorem ipsum, no "Coming soon," no placeholder art, no dead links,
   no visible debug or test UI.
4. Reach the app's primary value **without an account**, or confirm that the
   demo credentials in App Store Connect actually work on this fresh install.
5. Reach every feature you described in the metadata and review notes. Anything
   a reviewer cannot find, they treat as missing.

## B. Deny everything

Reviewers routinely decline permissions, and an app that breaks when denied
fails 2.1.

- Tap **Don't Allow** on every permission prompt in turn. The app must keep
  working in a degraded but coherent way, never crash, and never dead-end.
- Confirm each prompt appears **at the moment the feature is used**, not at
  launch, and that the purpose string on screen names the specific feature.
- Decline App Tracking Transparency. Nothing may be withheld for declining, and
  no tracking may occur.
- Decline notifications. No functionality may be gated on enabling them.
- Where a permission is essential to a feature, the app should explain why and
  offer a path to Settings — not simply fail.

## C. Hostile network conditions

- **Airplane mode.** Every screen must show a real error state, not a spinner
  forever, a blank page, or a crash.
- **Slow network** (Network Link Conditioner, 3G). No frozen UI, no timeouts
  that look like hangs.
- **IPv6-only network.** Apple's review network is IPv6-only and hardcoded IPv4
  addresses fail there while working perfectly on your Wi-Fi. This produces
  "we were unable to review your app" rejections that are invisible locally.
- **Backend live.** Confirm the production backend the reviewer will hit is up,
  not rate-limited, and not IP- or region-restricted. Reviews are commonly
  performed from outside your primary market.

## D. Devices, orientations, and system settings

- **iPad.** An iPhone-only app must still run correctly on iPad in compatibility
  mode. Broken layout on iPad is an explicit rejection cause.
- Smallest and largest supported screens; check nothing is clipped or
  unreachable behind the home indicator or Dynamic Island.
- Both orientations if supported, and rotation mid-flow.
- **Dark mode** and **largest Dynamic Type**. Unreadable or overlapping text at
  accessibility sizes gets cited under 4.0 design.
- **VoiceOver** on the primary flow. Not strictly a rejection trigger for most
  apps, but unlabeled controls do get flagged, and it is cheap to fix.
- Interruptions: incoming call, backgrounding mid-purchase, low-power mode.

## E. Purchases, exactly as a reviewer will

- Every product configured in App Store Connect must be **reachable in the
  build**. Products submitted but unreachable are a standard rejection.
- Complete a purchase end to end in the sandbox, including the receipt or
  entitlement unlocking the right content.
- **Restore Purchases** must be visible and must work.
- The paywall must state, before purchase: title, duration, price per period,
  what is included, and that it auto-renews — plus working links to Terms of
  Use and the Privacy Policy. Missing links on the paywall is one of the most
  common 3.1.2 rejections.
- Confirm there is no path anywhere in the app to buy digital content outside
  StoreKit, including links, promo codes, or "contact us to upgrade."
- Cancel and re-subscribe to check the app handles lapsed entitlements.

## F. Accounts

- Create an account from scratch on the fresh install. Any verification code
  must be receivable by someone who is not you — avoid a code sent to a phone
  number the reviewer does not have.
- Find **account deletion** from inside the app. It must be discoverable
  (Settings or Profile, not buried), initiate deletion in-app, and delete the
  account rather than merely deactivating it. A link to a support email or a
  website form does not satisfy 5.1.1(v).
- If Sign in with Apple is offered, confirm deletion also revokes the Apple
  token server-side.
- If a third-party social login is the primary option, confirm the
  privacy-preserving equivalent is present and works.

## G. Read your own listing as a stranger

- Do the **screenshots** show the app actually in use? Splash screens, login
  screens, and pure marketing collages are rejected. Do they match the current
  build?
- Does the description promise anything the build does not do? Every claim is
  testable and reviewers test them.
- Is all metadata appropriate for a 4+ audience regardless of the app's rating?
- Do the privacy policy, support, and marketing URLs load, and does the privacy
  policy describe this app's actual data practices?
- Do the App Privacy answers match what the code really collects, including
  every SDK?
- Does the age rating account for UGC, chat, and AI-generated content?

## H. The review-notes rehearsal

Read your own review notes as if you had never seen the app, then follow them
literally on the device. If any step does not lead where it says, the reviewer
will hit the same wall — and they will reject rather than investigate.

Attach a short screen recording for anything hard to reach, hardware-dependent,
or region-specific. It converts a likely rejection into an approval.

## Reporting the result

When the agent cannot run the app itself, do not silently skip this. Produce the
list of checks the user must perform, marked clearly:

```
REVIEWER SIMULATION — needs manual verification
[ ] Fresh install on device, no prior data, no crash on launch
[ ] All permissions denied — app still works, no dead ends
[ ] Airplane mode and IPv6-only network
[ ] iPad compatibility mode
[ ] Every IAP reachable; purchase and restore succeed in sandbox
[ ] Account deletion reachable in-app and actually deletes
[ ] Demo credentials work on a fresh install
[ ] Review notes followed literally, end to end
```

Unverified is not the same as passing. Say which items are outstanding before
telling a user they are ready to submit.
