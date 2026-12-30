# Design gate — run before writing code

Every other file in this skill fixes defects. This one prevents the rejections
that **cannot be fixed by a code change**: 4.2 minimum functionality, 4.3 spam,
and business models that are not permitted on the App Store at all.

Those rejections are judgments about what the product *is*. By the time the app
is built, the only remedies are to build materially more app or to abandon the
submission. That is why this gate runs at the idea stage, and why it is worth
five minutes even when the user is impatient to start.

Run it whenever a user describes a new app, a new major feature area, or a
monetization model — even if they did not ask for a compliance check. State the
conclusion plainly, then build.

## 1. The permitted-business-model check

Some concepts cannot ship regardless of execution quality. Stop and say so
before any code exists.

Not allowed at all: apps whose purpose is to sell content or services the
guidelines prohibit; unlicensed real-money gambling; apps facilitating illegal
drug sales; apps whose primary function is to distribute other apps or code;
apps that exist to sell an object that has no purpose beyond status.

Allowed only with a specific legal entity, license, or entitlement — do not
start until the user confirms they have it:

| Category | What is actually required |
|---|---|
| Real-money gaming, lotteries, sports betting | Licensed entity as the seller, geo-restricted to licensed regions, free to download |
| Banking, brokerage, lending, money transfer | Submitted by the licensed financial institution, not a contractor or individual |
| Crypto exchange or custody | Licensed exchange, permitted regions only |
| Medical diagnosis, dosage calculation | Regulatory clearance where required, methodology and data sources disclosed |
| Cannabis, tobacco, alcohol sales | Licensed retailer, legal jurisdictions only, no facilitation of delivery where prohibited |
| VPN | Organization enrollment (never individual), `NEVPNManager`, published data policy |
| MDM, device management, parental control | Documented commercial need; broad-access APIs require approval |
| Contact tracing, health data collection | Government or recognized institution affiliation |

The most expensive version of this mistake is an individual developer account
building a fintech or gambling app. Apple requires the *licensed organization*
to be the seller of record, so no amount of rework saves the submission — the
account itself is wrong. Flag it on day one.

## 2. The 4.2 minimum-functionality test

Apple's bar: the app must offer "lasting value" and do something a website
cannot. Ask these, and require a concrete answer, not an intention.

1. **What does this do that the mobile website cannot?** If nothing, the app
   does not pass. Acceptable answers are capabilities, not conveniences:
   offline access to real content, home-screen widgets, Live Activities,
   Shortcuts and App Intents, share extension, notifications tied to real
   events, camera or sensor use, background location, HealthKit, on-device
   processing.
2. **Does it work with no network?** A shell that shows an error offline reads
   as a wrapped website.
3. **Is there content or state that persists between launches?**
4. **Would a user open this more than once?** Single-use utilities, one-page
   calculators, and static reference content are routinely rejected.
5. **Is the primary content someone else's, reformatted?** Aggregators and
   scrapers fail both 4.2 and, if the content is not licensed, 5.2.

If the answer set is thin, name **at least two native capabilities to build
before submission** and treat them as launch scope rather than nice-to-haves.
Widgets and App Intents are usually the cheapest credible additions.

Specific patterns Apple names as insufficient on their own: a repackaged
website, a link collection, a "book" or single-song app, a template or generated
app with no customization, a demo or trial, a beta labelled as such, or an app
whose only function is to advertise the developer's other products.

## 3. The 4.3 differentiation test

4.3 has two distinct forms and they need different answers.

**4.3(a) duplicate submissions.** Do not ship near-identical binaries under
different Bundle IDs to cover variants, white labels, or one-per-client builds.
Consolidate into a single app with in-app selection. If the user genuinely needs
per-client apps, they need the Apple Developer Enterprise Program or custom app
distribution, not the public App Store.

**4.3(b) saturated categories.** Apple explicitly calls out categories where the
bar is raised: fart apps, burping apps, flashlights, fortune telling, dating,
horoscopes, drinking games, solitaire, wallpaper, sound effects, simple timers,
and QR scanners. Also risky in practice: habit trackers, to-do lists, budget
apps, meditation timers, calculators, unit converters, and thin ChatGPT
wrappers.

If the concept lands in that space, ask what a reviewer would see in ninety
seconds that they have not seen a hundred times. Real differentiators are a
distinct data source or model, a genuinely different interaction, a specific
underserved audience with features built for it, or integration into a workflow
the alternatives ignore. A different colour scheme, a marketing angle, and "ours
is simpler" are not differentiators.

An honest answer here is worth more than an optimistic one. Tell the user
directly if the concept as described is likely to be rejected, and what would
change that. A single 4.3 rejection also slows every later review for that
account.

## 4. The AI-wrapper test

Thin LLM wrappers are a heavily scrutinized 4.3(b) case and now carry their own
obligations. Before building, confirm:

- The app does something beyond forwarding prompts to a public model — a
  proprietary dataset, retrieval over the user's own content, a structured
  workflow, or an output format that is the actual product.
- Where the consent screen for third-party AI data sharing will live, and that
  it names the provider and appears before the first request.
- How model output will be moderated: it is user-facing generated content and
  needs filtering, reporting, and blocking under 1.2.
- What the age rating will be once AI-generated content is declared honestly.
  Under-rating an AI app is an active enforcement area, and the questionnaire
  now asks specifically about chatbot and generated content.

## 5. Scope decisions that are cheap now and expensive later

Build these in from the start rather than retrofitting them under rejection
pressure:

- **Accounts.** If there will be sign-in, plan in-app account deletion and a
  guest path in the same sprint. Retrofitting deletion across a backend late is
  the most common self-inflicted delay.
- **Sign in with Apple.** If any third-party social login will be the primary
  login, an equivalent privacy-preserving option is required at launch.
- **Monetization.** Decide digital versus physical goods now. Digital content,
  features, subscriptions, and unlocks must use StoreKit; only a specific set of
  carve-outs may use other payment methods.
- **Permissions.** List each one and the in-context moment it will be requested.
  Anything requested at launch will need reworking.
- **UGC.** If users can post anything at all — including messages to each other
  or AI output shown to others — filtering, reporting, blocking, and published
  contact information are launch scope, not v2.
- **Kids.** Decide whether the Kids Category is intended. It forbids third-party
  analytics and ads outright, which changes the business model, and "Kids" or
  "For Children" wording in metadata is reserved for that category.

## Output of this gate

Give the user a short verdict before building:

```
DESIGN GATE
Business model: <permitted / needs license or entity: which>
4.2 minimum functionality: <passes because … / needs: two named native features>
4.3 differentiation: <clear / saturated category, differentiator is … / high risk>
Launch-scope compliance work: <account deletion, SIWA, IAP, UGC controls, …>
Biggest rejection risk: <one sentence>
```
