# Submission checklist

Work through this in full before every submission, including updates. Items
marked **blocker** cause rejection on their own.

Run `scripts/fetch_latest_policies.py` first. If Upcoming Requirements or the
live screenshot / age-rating / trader pages disagree with a line below, follow
the live page. See [policy-sources.md](policy-sources.md).

---

## Reviewer access — fix this first

More submissions stall here than anywhere else, and the failure mode is
"We were unable to review your app," which costs a full review cycle.

- [ ] **Blocker.** Backend, API, and any required services are live and will stay
      live throughout review. Not a staging environment that gets torn down.
- [ ] **Blocker.** If the app has a login: a **non-expiring** demo account with
      credentials in the App Review Information section, tested from a clean
      install today. Alternatively a full-featured demo mode, which requires
      **prior Apple approval** under 2.1(a).
- [ ] Include SSO demo credentials too if the app offers Google, Facebook, or
      similar sign-in.
- [ ] Review Information phone number is in international format, starting with
      `+` and the country code — the field rejects a digits-only entry.
- [ ] If the app streams video over cellular, include a **test stream URL** in
      the notes.
- [ ] For background location, sensitive permissions, or anything hard to reach,
      attach an unlisted demo video showing the feature working. This removes
      most back-and-forth on 2.5.4 and 5.1.5.
- [ ] Demo account is not rate-limited, region-locked, or dependent on an SMS or
      email code the reviewer cannot receive. If two-factor is unavoidable,
      explain the workaround in the notes.
- [ ] Demo account has realistic content — an empty account looks like a broken
      app.
- [ ] **Blocker.** Every configured in-app purchase is reachable and functional
      in the submitted build. Any that cannot be exercised are explained in the
      notes (2.1(b)).
- [ ] Any required hardware, accessory, sample QR code, or test data is described
      and supplied.
- [ ] Contact information in App Store Connect is current so App Review can
      reach you (1.5).
- [ ] Region-restricted features: state which storefront to review from.

## Build and runtime

- [ ] **Blocker.** No crashes on launch or in the primary flows, tested on a real
      device, on the release configuration (2.1).
- [ ] Built with the currently required SDK — see
      [privacy-and-technical.md](privacy-and-technical.md).
- [ ] **Blocker.** Every permission prompt handles denial gracefully with a
      usable fallback (5.1.1(iv)).
- [ ] No placeholder screens, lorem ipsum, "coming soon," or dead links (2.1).
- [ ] No localhost, staging, or `example.com` endpoints in the release build.
- [ ] All URLs in the app and metadata resolve.
- [ ] iPhone app runs correctly on iPad, or iPad support is deliberately
      excluded (2.4.1).
- [ ] Works on an IPv6-only network (2.5.5).
- [ ] No excessive battery drain, heat, or unrelated background work (2.4.2).
- [ ] Every declared background mode is actually implemented (2.5.4).
- [ ] Supports the current OS version and expected device sizes; layout survives
      larger text sizes.
- [ ] Sign in with Apple, if implemented, works end to end including on a fresh
      device.
- [ ] Restore purchases works and is discoverable (3.1.1).
- [ ] No debug UI, developer menus, test flags, or verbose logging of user data.
- [ ] No hardcoded secrets or API keys recoverable from the binary.

## App Store Connect metadata

Field limits — note that two of them are **bytes, not characters**, which
matters for CJK and accented localizations:

| Field | Limit | Editable without a new version |
|---|---|---|
| Name | 2–30 characters | No |
| Subtitle | 30 characters | No |
| Promotional Text | 170 characters | **Yes** |
| Description | 4,000 characters, plain text | No |
| Keywords | 100 **bytes** | No |
| What's New | 4,000 characters | No |
| App Review Notes | 4,000 **bytes** | Yes, any time |

- [ ] **Blocker.** App name is 30 characters or fewer, unique, and free of
      trademarked terms, other app names, prices, and keyword stuffing (2.3.7).
- [ ] Keywords: comma-separated with **no space after each comma** (spaces
      inside a phrase are fine), each term longer than two characters, no
      duplication of your app or company name — both are already searchable —
      and **no other apps' or companies' names** (2.3.7, plus trademark
      exposure).
- [ ] Description contains no pricing, which is already shown on the page and
      can be wrong per storefront. The first ~225 characters show before "more."
- [ ] Copyright is the rights-owning person or entity preceded by the year, as
      in `2026 Example, Inc.` The © symbol is added automatically — do not type
      it.
- [ ] "What's New" is present. It is not available for a first version and is
      **required for every version after that**.
- [ ] Subtitle follows standard metadata rules: no prices, no references to
      other apps, no unverifiable product claims (2.3.7).
- [ ] Keywords are accurate and not padded with competitor names, trademarks, or
      irrelevant phrases (2.3.7).
- [ ] Description matches what the app actually does; nothing promised that is
      absent (2.3.1).
- [ ] **Blocker.** If there are in-app purchases, the description, screenshots,
      and previews clearly indicate which content requires additional purchase
      (2.3.2).
- [ ] **Blocker.** Screenshots show the app in use — not title art, a splash
      screen, or a login screen (2.3.3).
- [ ] Screenshots: at least one 6.9-inch iPhone set, plus a 13-inch iPad set if
      the app runs on iPad. Apple scales down to smaller classes. Accepted 6.9-inch
      portrait sizes are 1320×2868, 1290×2796, or 1260×2736; 13-inch iPad accepts
      2064×2752 or 2048×2732. One to ten per localization, JPEG or PNG, no alpha
      channel or transparency.
- [ ] Screenshots do not contain device frames that misrepresent the platform,
      other platforms' imagery, or real users' personal data (2.3.9, 2.3.10).
- [ ] Screenshots are final. Once a version is approved, **changing screenshots
      requires creating a new version**.
- [ ] App previews use only screen captures of the app itself (2.3.4).
- [ ] **Blocker.** All metadata including icons and IAP assets is
      4+-appropriate regardless of the app's rating (2.3.8).
- [ ] All app icon variants — small, large, Watch, alternates — are visually
      consistent; no alpha channel (2.3.8).
- [ ] "For Kids" / "For Children" wording used only if the app is in the Kids
      Category (2.3.8).
- [ ] No references to Android, Google Play, or alternative marketplaces
      anywhere in the app or metadata (2.3.10).
- [ ] Category is the most appropriate one (2.3.5).
- [ ] Support URL is live and provides a real way to contact you (1.5).
- [ ] **Blocker.** Privacy policy URL is live, and the policy is also linked
      inside the app (5.1.1(i)).
- [ ] Marketing URL, if provided, is live and relevant.
- [ ] Copyright field is correct.
- [ ] "What's New" specifically describes new features and product changes;
      generic text only for genuine bug fixes and performance work (2.3.12).
- [ ] Localized metadata is genuinely translated, not machine-garbled, in every
      locale offered.
- [ ] In-app event metadata, if used, pertains to the event itself and the deep
      link resolves (2.3.13).

## Privacy declarations

- [ ] **Blocker.** Every `NS*UsageDescription` for a used resource is present and
      specific (5.1.1(ii)).
- [ ] No purpose strings for permissions the app does not use (5.1.1(iii)).
- [ ] **Blocker.** `PrivacyInfo.xcprivacy` declares every required-reason API
      category with approved reason codes.
- [ ] Every third-party SDK is on a version that ships a privacy manifest and
      valid signature.
- [ ] **Blocker.** App Privacy answers match the code and every SDK's actual
      collection.
- [ ] Privacy policy identifies collected data, collection method, all uses,
      third-party recipients, retention and deletion, and how to revoke consent
      (5.1.1(i)).
- [ ] **Blocker.** If the app supports account creation, account deletion exists
      inside the app (5.1.1(v)).
- [ ] Users can use the app without an account unless account features are core
      (5.1.1(v)).
- [ ] **Blocker.** Any cross-app tracking is gated behind App Tracking
      Transparency (5.1.2(i)).
- [ ] **Blocker.** Sharing personal data with third parties, **including
      third-party AI**, is disclosed with explicit permission obtained
      (5.1.2(i)).
- [ ] No functionality, content, or reward gated on enabling push notifications,
      location, or tracking (5.1.2(i)).
- [ ] Age rating questionnaire answered honestly, accounting for AI, chatbot, and
      user-generated content (2.3.6).
- [ ] Health data is not used for advertising or stored in iCloud (5.1.3).

## Monetization

- [ ] **Blocker.** All digital content and functionality unlocks use In-App
      Purchase (3.1.1).
- [ ] No license keys, QR codes, crypto, or other custom unlock mechanisms
      (3.1.1).
- [ ] **Blocker.** Subscription paywall discloses duration, price per period,
      what is included, that it auto-renews until cancelled, and how to cancel
      (3.1.2(c)).
- [ ] **Blocker.** Paywall has working links to Terms of Use (EULA) and Privacy
      Policy.
- [ ] Free trial terms — duration, what stops working, downstream charges — are
      disclosed before the trial starts (3.1.1, 3.1.2(a)).
- [ ] Upgrade and downgrade paths cannot produce duplicate overlapping
      subscriptions (3.1.2(b)).
- [ ] Purchased credits and in-game currency do not expire; restore works
      (3.1.1).
- [ ] Loot box odds are disclosed before purchase (3.1.1).
- [ ] Physical goods and real-world services use Apple Pay or card entry, not IAP
      (3.1.3(e)).
- [ ] Any non-IAP payment path maps to a specific 3.1.3 carve-out, named in the
      review notes with the guideline number.
- [ ] Outside the United States storefront, no buttons, external links, or calls
      to action steering users to other purchasing methods without the relevant
      StoreKit External Purchase Link Entitlement (3.1.1(a), 3.1.3).
- [ ] Nothing is gated behind rating the app, downloading other apps, or social
      posting (3.2.2(x), 3.1.2(a)).
- [ ] Prices are not irrationally high relative to what is delivered (Section 3
      preamble).

## Content, safety, and design

- [ ] The app is meaningfully more than a wrapped website or link collection
      (4.2).
- [ ] Not indistinguishable from apps already widely available; if in a saturated
      category — dating, flashlight, sound effects, wallpaper, simple timers,
      fortune telling — it offers a meaningfully different or improved experience
      (4.3(b)).
- [ ] Not one of several Bundle IDs of the same app differing only by locale,
      team, or institution (4.3(a)).
- [ ] Not built from a commercialized template unless submitted by the content
      provider (4.2.6).
- [ ] Does not copy another app's name, icon, brand, or UI (4.1).
- [ ] **Blocker.** User-generated content has filtering, reporting, blocking, and
      published contact info (1.2).
- [ ] Third-party or social login for the primary account is paired with an
      equivalent privacy-preserving login, or a 4.8 exemption applies.
- [ ] Ads only in the main binary, labelled, dismissible, age-appropriate, not
      targeted on health, classroom, or kids data, and reportable (2.5.18).
- [ ] Ratings prompts use `SKStoreReviewController` only (5.6.1).
- [ ] All content, imagery, audio, fonts, and trademarks are owned or licensed
      (5.2.1).
- [ ] Third-party services are used within their terms of use, with
      authorization available on request (5.2.2).
- [ ] No media downloading or conversion from third-party sources without
      authorization (5.2.3).
- [ ] Nothing implies Apple endorsement or resembles an Apple product or app
      (5.2.4, 5.2.5).

## Category-specific

Only the rows that apply, but each one applies fully. See
[guidelines-reference.md](guidelines-reference.md) for detail.

- [ ] **Kids Category** — parental gate on all links out and purchases; no
      third-party analytics or advertising; privacy policy; COPPA and GDPR
      compliance (1.3, 5.1.4).
- [ ] **Health or medical** — no unvalidated sensor-based measurement claims;
      doctor-consultation reminders; regulatory clearance documentation;
      regulated medical device status declared for EEA, UK, US (1.4.1).
- [ ] **Finance, banking, trading, crypto exchange** — submitted by the licensed
      legal entity, licensed in every region offered (5.1.1(ix), 3.1.5, 3.2.2).
- [ ] **Loan apps** — all terms disclosed, maximum APR at or below 36%, no
      repayment required within 60 days (3.2.2(ix)).
- [ ] **Gambling or real money gaming** — licensed, geo-restricted, free on the
      App Store, no IAP for gaming credit; official rules in the app stating
      Apple is not a sponsor (5.3).
- [ ] **VPN** — `NEVPNManager`, organization enrollment, data disclosure screen
      before use, no third-party data sharing, license in review notes where
      required (5.4).
- [ ] **MDM or configuration profiles** — capability requested from Apple,
      eligible entity, data disclosure screen, no third-party data sharing (5.5).
- [ ] **Cannabis** — geo-restricted to legal jurisdictions (5.1.1(ix)).
- [ ] **Mini apps, plug-ins, chatbots, emulators** — filtering, reporting,
      blocking, an index with universal links, age gating, no native API exposure
      without Apple permission, IAP for digital goods (4.7).
- [ ] **Keyboard extensions** — typed input, next-keyboard control, works without
      full access and without network, no launching apps other than Settings
      (4.4.1).
- [ ] **Remote desktop** — user-owned host on the same LAN, host-side execution
      and account creation, no store-like UI (4.2.7).
- [ ] **Sweepstakes or contests** — developer-sponsored, official rules in the
      app disclaiming Apple involvement (5.3.1, 5.3.2).
- [ ] **EU distribution** — trader status entered and verified.
- [ ] **Social media with Australian availability** — under-16 accounts
      prevented and existing ones deactivated.

## Final gate

- [ ] Automated audit re-run and clean:
      `python3 $SKILL_DIR/scripts/preflight_audit.py .`
- [ ] Every warning from the audit either fixed or explicitly triaged.
- [ ] Review notes written using the template in [SKILL.md](SKILL.md), naming
      every new feature specifically — generic notes are rejected under 2.3.1.
- [ ] Supporting documentation attached for any license, regulatory approval,
      entitlement, or third-party authorization relied on.
- [ ] Build number incremented.
- [ ] Export compliance answered; `ITSAppUsesNonExemptEncryption` declared.
- [ ] Release option chosen deliberately — manual release, automatic, or phased.
