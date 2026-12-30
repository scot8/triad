# Guideline reference: rejection triggers and fixes

Organized by Apple's five sections. Each entry is a real rejection trigger and
the concrete fix. Guideline numbers are cited so they can be quoted back to
App Review or looked up directly.

This file is a fix checklist, not current law. Before citing any number below,
run `scripts/fetch_latest_policies.py` and read the live `guidelines.txt`
snapshot. If Apple's page disagrees with this file, follow Apple. Official URLs
are in [policy-sources.md](policy-sources.md).

---

## 1. Safety

### 1.1 Objectionable content
Rejected: defamatory or mean-spirited content about religion, race, sexual
orientation, gender, or ethnicity (1.1.1); realistic depictions of people or
animals being killed or tortured, or enemies that solely target a real race,
culture, government, or corporation (1.1.2); content encouraging illegal weapon
use or facilitating firearm/ammunition purchase (1.1.3); pornography, hookup
apps, anything facilitating prostitution or trafficking (1.1.4); inflammatory
religious commentary or misquoted religious texts (1.1.5).

**1.1.6 is the one that catches ordinary apps.** False information and
features, including inaccurate device data and trick or joke functionality such
as fake location trackers. Labelling it "for entertainment purposes" does not
help. Apps enabling anonymous or prank calls or SMS are rejected outright.

1.1.7: do not build on recent violent conflicts, terrorist attacks, or
epidemics.

### 1.2 User-generated content
The moment users can post anything visible to others, four things are
mandatory:

1. A method for filtering objectionable material before it posts.
2. A mechanism to report offensive content, plus timely response to reports.
3. The ability to block abusive users.
4. Published contact information reachable from the app.

Apps used primarily for pornographic content, Chatroulette-style or random or
anonymous chat, "hot-or-not" style objectification of real people, physical
threats, or bullying are removed without notice. Apple clarified in February
2026 that **random or anonymous chat apps are squarely subject to 1.2**.

**1.2.1(a) Creator apps** must let users identify content that exceeds the
app's age rating and must gate it with an age-restriction mechanism based on
verified or declared age.

### 1.3 Kids Category
No links out, no purchasing opportunities, no other distractions unless behind
a parental gate. No personally identifiable or device information to third
parties. No third-party analytics or advertising, with narrow exceptions:
analytics that transmit no IDFA and nothing identifying the child, their
location, or their device; contextual advertising only from providers with
published Kids Category policies that include human review of ad creatives.

Once users expect Kids Category behavior, subsequent updates must keep meeting
these rules **even if the category is deselected**.

### 1.4 Physical harm
1.4.1 Medical apps get extra scrutiny. Accuracy claims about health
measurements must disclose data and methodology; apps claiming to measure blood
pressure, body temperature, blood glucose, blood oxygen, or take x-rays using
only device sensors are not permitted. Remind users to consult a doctor. Submit
regulatory clearance documentation if you have it.

1.4.2 Drug dosage calculators must come from a manufacturer, hospital,
university, insurer, pharmacy, other approved entity, or carry FDA-equivalent
approval.

1.4.3 No encouraging tobacco, vape, illegal drugs, or excessive alcohol; no
facilitating sale of controlled substances or tobacco (licensed pharmacies and
legal cannabis dispensaries excepted).

1.4.5 No urging users into bets, challenges, or device use that risks physical
harm.

### 1.5 Developer information
The app and its Support URL must both provide an easy way to contact you. Stale
contact info is a rejection and in some jurisdictions a legal violation.

### 1.6 Data security
Implement appropriate security for collected user information. In practice:
no plaintext transport, no credentials in logs, no globally disabled App
Transport Security, no secrets committed to the binary.

### 1.7 Reporting criminal activity
Must involve local law enforcement and only be offered where that involvement
is active.

---

## 2. Performance

### 2.1 App Completeness — the most common rejection
Submissions must be final. Scrub placeholder text, empty websites, and
temporary content. Test on device for bugs and stability. **Turn the backend
on.** Provide demo account info for any login, or a built-in demo mode
exhibiting full functionality with prior Apple approval. Incomplete bundles and
binaries that crash or show obvious technical problems are rejected.

2.1(b): every configured in-app purchase must be complete, current, visible to
the reviewer, and functional. If an IAP cannot be exercised in review, explain
why in the review notes.

### 2.2 Beta testing
Demos, betas, and trial versions belong on TestFlight. Do not ship a build that
presents itself as a beta. TestFlight builds must be intended for public
distribution, must comply with these guidelines, and may not be distributed to
testers in exchange for compensation of any kind, including crowdfunding
rewards.

### 2.3 Accurate metadata
**2.3.1(a)** No hidden, dormant, or undocumented features. All new features,
functionality, and product changes must be described **with specificity** in
Notes for Review — generic descriptions will be rejected. Misleading marketing,
promoting features the app does not have (Apple names iOS virus and malware
scanners as an example), or promoting a false price inside or outside the App
Store is grounds for removal and account termination.

**2.3.2** If there are in-app purchases, the description, screenshots, and
previews must clearly indicate which featured items, levels, or subscriptions
require additional purchase. Handle `SKPaymentTransactionObserver` correctly so
App Store-promoted IAPs complete on launch.

**2.3.3** Screenshots must show the app in use — not title art, a login page,
or a splash screen. Text and image overlays are allowed.

**2.3.4** Previews may only use video screen captures of the app itself.

**2.3.5** Pick the right category; Apple may change it if you are far off.

**2.3.6** Answer the age rating questionnaire honestly. Mis-rating can trigger
regulator inquiries. You are responsible for local content-rating and warning
requirements in every territory.

**2.3.7** Unique app name, accurate keywords. No packing metadata with
trademarked terms, popular app names, pricing information, or irrelevant
phrases. **App names are limited to 30 characters.** Subtitles must not include
prices, terms, references to other apps, or unverifiable product claims.

**2.3.8** All metadata — icons, screenshots, previews, including IAP assets —
must be 4+-appropriate even if the app is rated higher. "For Kids" and "For
Children" are reserved for the Kids Category. Keep all icon variants similar to
each other.

**2.3.9** Secure rights to everything in icons, screenshots, and previews. Use
fictional account data, never a real person's.

**2.3.10** No names, icons, or imagery of other mobile platforms or alternative
app marketplaces in the app or metadata.

**2.3.12** "What's New" must describe new features and product changes
specifically. Only genuine bug fixes, security updates, and performance work
may use a generic description.

### 2.4 Hardware compatibility
2.4.1 iPhone apps should run on iPad wherever possible. 2.4.2 No rapid battery
drain, excessive heat, unnecessary resource strain, or unrelated background
processes such as cryptocurrency mining — including inside third-party ads.
2.4.4 Never suggest restarting the device or changing unrelated system
settings, and never tell users to disable Wi-Fi or security features.

2.4.5 Mac App Store adds requirements: proper sandboxing; packaged with Xcode
technologies only; no auto-launch at login without consent; no downloading
standalone apps, kexts, or additional code; no root escalation or setuid; no
license screens, license keys, or custom copy protection; updates only through
the Mac App Store; all localizations in a single bundle.

### 2.5 Software requirements
**2.5.1** Public APIs only, running on the currently shipping OS. Phase out
deprecated frameworks. Use frameworks for their intended purpose — HomeKit for
home automation, HealthKit for health and fitness integrated with the Health
app — and say so in the description.

**2.5.2** Self-contained bundles. No reading or writing outside the container.
No downloading, installing, or executing code that introduces or changes
features. The narrow exception is educational apps teaching code, where the
source must be fully viewable and editable by the user.

**2.5.4** Background services only for their intended purposes: VoIP, audio
playback, location, task completion, local notifications. Declaring a
background mode the app does not implement is a reliable rejection.

**2.5.5** Must be fully functional on IPv6-only networks. Test this; it is
easy to miss and easy to fail.

**2.5.6** Web browsing must use WebKit and WebKit JavaScript, unless you hold
an alternative-browser-engine entitlement (EU and Japan).

**2.5.8** No alternate desktop or home screen environments.

**2.5.9** Do not alter or disable standard switches or native UI behaviors, and
do not block links out to other apps that users expect to work.

**2.5.11 SiriKit and Shortcuts** — only register intents you can handle
standalone and that users would expect from your stated functionality; keep
plist vocabulary and aliases specific to your app; resolve requests directly
with no ads or marketing inserted before fulfillment.

**2.5.12** CallKit and SMS Fraud Extensions may only block confirmed spam,
must disclose the feature and blocking criteria in marketing text, and the data
may not be used for tracking or profiling.

**2.5.13** Facial recognition for account authentication must use
`LocalAuthentication`, not ARKit or other facial recognition, and must offer an
alternate method for users under 13.

**2.5.14** Recording or logging user activity — camera, microphone, screen
recording, other inputs — requires explicit consent and a clear visual or
audible indication.

**2.5.15** File pickers must include Files app items and the user's iCloud
documents.

**2.5.16** Widgets, extensions, and notifications must relate to the app's
content and functionality. App Clip features must all live in the main binary,
and App Clips cannot contain advertising.

**2.5.18 Advertising.** Ads only in the main app binary — not extensions, App
Clips, widgets, notifications, keyboards, or watchOS apps. Ads must match the
app's age rating, let users see all information used to target them without
leaving the app, and must not target on health/medical data, ClassKit school
data, or data from Kids Category apps. Interstitials must be clearly labelled
as ads, must not trick users into tapping, and need an easily accessible,
visible close button large enough to dismiss. The app must let users report
inappropriate or age-inappropriate ads.

---

## 3. Business

Pricing is yours, but Apple rejects "clear rip-offs" and irrationally high
prices. Manipulating reviews or chart rankings — paid, incentivized, filtered,
or fake feedback, whether direct or via a third-party service — risks expulsion
from the Developer Program.

### 3.1.1 In-App Purchase
Unlocking features or functionality — subscriptions, in-game currency, game
levels, premium content, full-version unlocks — **must** use IAP. You may not
use your own mechanisms: license keys, AR markers, QR codes, cryptocurrencies,
or crypto wallets.

Also in 3.1.1:
- Tipping the developer or content providers may use IAP currencies.
- Purchased credits and in-game currencies may not expire, and restorable IAPs
  need a restore mechanism.
- Gifting IAP-eligible items is allowed; gifts refund only to the original
  purchaser and cannot be exchanged.
- Loot boxes and other randomized-item purchases must disclose the odds of each
  item type before purchase.
- Digital gift cards, certificates, vouchers, and coupons redeemable for
  digital goods must be sold via IAP. Physical gift cards mailed to customers
  may use other payment methods.
- Non-subscription apps may offer a free time-based trial using a Price Tier 0
  non-consumable named `XX-day Trial`, disclosing duration, what stops working,
  and downstream charges before the trial starts.
- NFTs: IAP may sell minting, listing, and transferring. Users may view their
  own NFTs provided ownership does not unlock app features, and may browse
  others' collections — but **outside the United States storefront**, no
  buttons, external links, or calls to action to non-IAP purchasing.

**3.1.1(a) Links to other purchase methods.** Entitlements exist to link out to
a developer-owned website for digital purchases: the StoreKit External Purchase
Link Entitlements, and the Music Streaming Services Entitlements for music
streaming apps in specific regions. Both are storefront-limited.

**The United States storefront is the exception.** Per the current guidelines,
these entitlements "are not required for developers to include buttons,
external links, or other calls to action in their United States storefront
apps." Everywhere else, apps and their metadata may not include buttons,
external links, or calls to action steering customers to non-IAP purchasing
without the relevant entitlement. Misleading marketing, scams, or fraud in
connection with an entitlement means removal from the App Store and possibly
the Developer Program.

**Re-verify the US position before relying on it.** This carve-out exists
because of ongoing litigation, not settled policy, and it is the single most
volatile rule in this document — the commission Apple may charge on linked-out
US purchases has been litigated through a contempt finding, a partial appellate
reversal, and a Supreme Court grant of certiorari. Check guideline 3.1.1(a) and
[Apple Developer News](https://developer.apple.com/news/) immediately before any
launch that depends on it. Independently of commission, the accurate-metadata
and no-false-pricing rules in 2.3.1(a) still apply.

EU note: from October 1, 2026 Apple moved all EU developers to unified business
terms that **allow alternative payment options alongside Apple In-App
Purchase** — previously prohibited — using the `ExternalPurchaseCustomLink` API
with StoreKit disclosure sheets, under the StoreKit External Purchases or Offers
Entitlement. Commission runs 26% for App Store with Apple IAP, 20% with
alternative in-app payment processing, 15% for link-outs, and a 5% Core
Technology Commission for alternative marketplaces and Web Distribution, with
reduced rates for Small Business Program and similar participants. Practical
obligations: your payment-option choice is locked for **12 months**, alternative
payment transactions must be reported to Apple **within 15 days** of each
month's end, and the store-services attribution window is **7 days** from the
link tap. EU child-safety rules additionally require parental gates on
alternative-payment flows for minors, and forbid out-of-app purchase offers for
under-13s and Kids Category apps.

### 3.1.2 Subscriptions
Auto-renewable subscriptions are allowed in any category. Requirements:

- Provide ongoing value; minimum period seven days; must work across all the
  user's devices where the app is available.
- Do not make users perform tasks — social posts, contact uploads, check-ins —
  to get what they paid for.
- If migrating an existing app to subscriptions, do not remove primary
  functionality existing users already paid for.
- **3.1.2(b)** Seamless upgrade and downgrade; users must not be able to
  accidentally subscribe to multiple variants of the same thing.
- **3.1.2(c)** Before subscribing, clearly describe what the user gets for the
  price. Disclose the renewal term length and that it continues until
  cancelled, what is provided each period, the actual charges, and how to
  cancel. Include working Terms of Use (EULA) and Privacy Policy links.

Tricking users into a subscription under false pretenses, bait-and-switch, or
scam practices means removal from the App Store and possibly the program.

### 3.1.3 Carve-outs from IAP
Apps in this section may use other purchase methods, and **may not encourage
users toward non-IAP purchasing inside the app**, except on the United States
storefront and as allowed by 3.1.1(a) and 3.1.3(a). Out-of-app communication to
your own user base about other purchasing methods is permitted.

- **(a) Reader apps** — access to previously purchased magazines, newspapers,
  books, audio, music, video. May offer free-tier account creation and account
  management. The External Link Account Entitlement covers an informational
  account link (not required for US storefront apps).
- **(b) Multiplatform services** — users may access content, subscriptions, or
  features acquired elsewhere, including consumable items in multiplatform
  games, **provided those items are also available as IAP in the app**.
- **(c) Enterprise services** — sold directly to organizations for their
  employees or students. Consumer, single-user, and family sales need IAP.
- **(d) Person-to-person services** — real-time services between two
  individuals (tutoring, medical consultation, real estate tours, fitness
  training). One-to-few and one-to-many real-time services must use IAP.
- **(e) Goods and services consumed outside the app** — physical goods and
  real-world services **must not** use IAP; use Apple Pay or card entry.
- **(f) Free standalone companions** to paid web tools (VoIP, cloud storage,
  email, hosting), with no purchasing or purchase calls to action in the app.
- **(g) Advertising management apps** for advertisers to buy and manage
  campaigns across media. Buying in-app boosts for in-app content still needs
  IAP.

### 3.1.4 Hardware-specific content
Functionality dependent on specific hardware may unlock without IAP. Features
that work with an approved physical product may unlock without IAP only if an
IAP option also exists. You may not require purchase of unrelated products or
marketing engagement to unlock functionality.

### 3.1.5 Cryptocurrencies
Wallets require organization enrollment. No on-device mining (off-device is
fine). Exchanges only where properly licensed. ICOs, crypto futures, and
crypto-securities trading must come from established banks, securities firms,
FCMs, or approved financial institutions. No paying currency for tasks like
downloading apps, referring users, or social posting.

### 3.2.1 Acceptable
Promoting your own apps (but not as a mere catalog); curated third-party app
collections for an approved need with robust editorial content; expiry of
approved rental content only; Wallet passes for payments, offers, and
identification; insurance apps (must be free, no IAP); approved nonprofits
fundraising with Apple Pay support and disclosed use of funds; optional
person-to-person monetary gifts where 100% goes to the recipient and nothing
digital is received in return; financial trading and money management apps
submitted by the licensed institution.

### 3.2.2 Unacceptable
App Store-like interfaces for third-party apps, extensions, or plug-ins;
artificially inflating ad impressions or click-throughs, or apps designed
predominantly to display ads; collecting charity funds in-app unless an approved
nonprofit; arbitrarily restricting who may use the app by location or carrier;
artificially manipulating a user's status or rank on other services; binary
options trading (CFDs and other derivatives require licensing everywhere
offered).

**3.2.2(ix)** Personal loan apps must conspicuously disclose all terms
including maximum equivalent APR and payment due date, **may not charge a
maximum APR above 36%** including costs and fees, and may not require full
repayment in 60 days or less.

**3.2.2(x)** Apps must not force users to rate the app, review it, download
other apps, or take other store-related actions to access functionality or
content. Other in-app incentives (completing a level, watching an ad) are fine.

---

## 4. Design

### 4.1 Copycats
Do not clone a popular app or make minor changes to another app's name or UI.
Impersonating other apps or services violates the Developer Code of Conduct.
**4.1(c)**: you cannot use another developer's icon, brand, or product name in
your app's icon or name without their approval.

### 4.2 Minimum functionality
The app needs features, content, and UI that elevate it beyond a repackaged
website. If it is not particularly useful, unique, or "app-like," or offers no
lasting entertainment value or adequate utility, it is rejected.

- 4.2.1 ARKit apps must provide rich, integrated AR — not a model dropped into
  an AR view.
- 4.2.2 Other than catalogs, apps should not primarily be marketing material,
  advertisements, web clippings, content aggregators, or link collections.
- 4.2.3 The app must work on its own without requiring another app. If it
  downloads resources on first launch, disclose the size and prompt first.
- **4.2.6** Apps built from a commercialized template or app-generation service
  are rejected unless submitted directly by the provider of the app's content.
  Template providers should instead ship a single binary hosting all client
  content in an aggregated or picker model.
- 4.2.7 Remote desktop clients that mirror specific software rather than the
  host device: user-owned personal computer or dedicated console only, host and
  client on the same LAN, all execution and rendering on the host, account
  creation initiated from the host, and no App Store-like browsing or
  purchasing UI. Thin clients for cloud-based apps are not appropriate for the
  App Store.

### 4.3 Spam
**(a)** No multiple Bundle IDs of the same app — one worldwide map app, not one
per city. Variations by location, team, or university should be a single app
with in-app purchase.

**(b)** No apps indistinguishable from what is widely available. Apple names
saturated categories where new submissions are refused unless meaningfully
different or improved: **dating, flashlight, sound effects, wallpaper, simple
timers, fortune telling**. It names low-effort categories that do not belong at
all: drinking games, Kama Sutra, fart, and burp apps. Repeated submissions of
this kind can mean removal from the Developer Program. Existing apps in these
categories may be removed if not updated, improved, or attracting customers.

The operational difference between the two halves matters, because the
rejection letter usually says only "Guideline 4.3 – Design – Spam" without
telling you which applies:

- **4.3(a) is about your portfolio** — many near-identical apps. Mechanically
  fixable: consolidate into one binary and express the variants as in-app
  purchase, remote config, or content selection.
- **4.3(b) is about your one app versus the whole store.** A subjective
  judgment, and the hardest rejection to overturn.

This is the guideline most likely to reject a technically perfect app. If the
concept is in a saturated category, the compliance answer is a materially
better or genuinely differentiated product — not a metadata change. The
patterns drawing 4.3(b) now are thin AI wrappers (a chat UI over one LLM
endpoint), new entrants in the six named categories, and recognizably
template-derived apps.

Three things that actually help: ship at least one differentiator that is
**visible on first launch** rather than buried in settings, since cosmetic
changes to color, icon, font, or tab order get re-rejected; name that
differentiator explicitly in the review notes and say what it does that the
nearest competitors do not; and never submit several similar apps in parallel,
which Apple warns ties up review and risks all of them failing.

Note also that 4.3(b) authorizes **removal of existing apps** that are not
updated or improved, or that "do not attract customers." It is not only a
submission gate.

### 4.4 Extensions
Must comply with the App Extension Programming Guide or the relevant Safari
extension documentation, include functionality such as help screens and
settings where possible, be accurately disclosed in marketing text, and contain
no marketing, advertising, or in-app purchases.

**4.4.1 Keyboard extensions** must provide typed-character input, follow
Sticker guidelines for images or emoji, provide a way to progress to the next
keyboard, remain functional without full network access and without requiring
full access, and collect user activity only to enhance the keyboard on device.
They must not launch other apps besides Settings or repurpose keyboard buttons.

**4.4.2 Safari extensions** must run on the current Safari version, must not
interfere with System or Safari UI, must never include malicious or misleading
content or code (violation means removal from the program), and should not
claim access to more websites than strictly necessary.

### 4.5 Apple sites and services
No scraping Apple sites or building rankings from that data (4.5.1). MusicKit:
users must initiate playback with standard controls; no requiring payment or
indirectly monetizing Apple Music access; no downloading, uploading, or sharing
MusicKit-sourced files; cover art and metadata only in connection with playback,
not marketing (4.5.2). Apple Music user data access must be disclosed in the
purpose string and never used to identify users or target advertising.

4.5.3 No spam, phishing, or unsolicited messages via Apple services including
Game Center, Push Notifications, and Live Activities. No reverse-lookup or
mining of Game Center Player IDs.

**4.5.4** Push Notifications must not be required for the app to function and
must not carry sensitive or confidential information. Promotional or direct
marketing notifications require explicit in-app opt-in with consent language
and an in-app way to opt out.

4.5.6 Apple emoji may be used as Unicode in the app and metadata, but not on
other platforms or embedded in the binary.

### 4.7 Mini apps, mini games, streaming games, chatbots, plug-ins, emulators
Apps may offer non-embedded software: HTML5 and JavaScript mini apps and mini
games, streaming games, chatbots, plug-ins, and downloadable games for retro
console and PC emulators. **You are responsible for all of it**, including its
compliance with every guideline and applicable law.

- 4.7.1 That software must follow the 5.1 privacy rules, include filtering,
  reporting, and blocking, and follow 3.1 for digital goods.
- 4.7.2 Do not extend or expose native platform APIs or technologies to that
  software without prior Apple permission.
- 4.7.3 Do not share data or privacy permissions with any individual piece of
  that software without explicit user consent in each instance.
- 4.7.4 Provide an index of the software and metadata available in the app,
  including universal links to all of it.
- 4.7.5 Provide a way for users to identify software exceeding the app's age
  rating, and gate it by verified or declared age.

### 4.8 Login services
If a third-party or social login service (Facebook, Google, X, LinkedIn,
Amazon, WeChat, and similar) sets up or authenticates the user's **primary
account**, you must also offer an equivalent login service that:

- limits data collection to the user's name and email address;
- lets users keep their email address private during setup; and
- does not collect interactions with your app for advertising without consent.

Sign in with Apple satisfies all three. No second service is required if: the
app exclusively uses your company's own account and sign-in systems; the app is
an alternative app marketplace or distributed from one and uses a
marketplace-specific login; the app is an education, enterprise, or business
app requiring an existing education or enterprise account; the app uses a
government or industry-backed citizen ID or eID; or the app is a client for a
specific third-party service where users sign in directly to that account to
reach their own content.

### 4.9 Apple Pay
Provide all material purchase information before sale, and use Apple Pay
branding and UI correctly. Recurring payments via Apple Pay must disclose the
renewal term length and that it continues until cancelled, what is provided
each period, the actual charges, and how to cancel.

### 4.10 Monetizing built-in capabilities
You may not monetize hardware or OS capabilities such as Push Notifications,
the camera, or the gyroscope, or Apple services such as Apple Music access,
iCloud storage, or Screen Time APIs.

---

## 5. Legal

### 5.1.1 Data collection and storage
**(i) Privacy policy** — required both as an App Store Connect metadata link
and inside the app in an easily accessible manner. It must identify what data
is collected, how, and every use; confirm that third parties receiving user
data (analytics, ad networks, third-party SDKs, parents, subsidiaries, related
entities) provide equal protection; and explain retention and deletion,
including how users revoke consent and request deletion.

**(ii) Permission** — consent is required for collecting user or usage data
even if anonymous. Paid functionality must not depend on granting data access.
Provide an accessible, understandable way to withdraw consent. Purpose strings
must clearly and completely describe the use.

**(iii) Data minimization** — request only data relevant to core functionality.
Prefer the out-of-process picker or share sheet over full access to Photos or
Contacts.

**(iv) Access** — respect permission settings; never manipulate, trick, or
force consent to unnecessary access. Apple's own examples: a photo-posting app
must not require microphone access first; if a user declines Location, offer
manual address entry.

**(v) Account sign-in** — if the app lacks significant account-based features,
let people use it without a login. **If the app supports account creation, it
must offer account deletion within the app.** Do not require personal
information to function unless directly relevant to core functionality or
legally required. If core functionality is unrelated to a specific social
network, provide access without that login. Pulling basic profile info,
sharing, and inviting friends are **not** core functionality. Provide an in-app
mechanism to revoke social credentials and disable data access. Never store
social tokens off-device.

The account-deletion requirement has specific mechanics that catch people:

- It must be **initiated inside the app**. An email link or "contact us" page is
  insufficient, and so is deactivation or disabling — the account record and
  associated personal data must be deleted, except what you are legally required
  to retain.
- It must be **easy to find**. Burying it fails review.
- **If the app offers Sign in with Apple, deletion must call the Sign in with
  Apple REST API to revoke the user's tokens.** That means storing the refresh
  token at sign-in time, or you cannot revoke later. Reviewers check this.
- It applies to **auto-generated and guest accounts** too.
- It must be available to **all users in all regions**, not only GDPR or CCPA
  users.
- Only apps in the 5.1.1(ix) highly-regulated categories may route deletion
  through customer service; everyone else must not require a phone call or
  email.
- Reasonable re-authentication before deletion is permitted.
- If the flow must finish on the web, link **directly to that page**, not to
  your homepage.

**(vi)** Surreptitiously discovering passwords or private data means removal
from the program.

**(vii)** `SafariViewController` must be visible and unobscured, and may not be
used to track users without knowledge and consent.

**(viii)** No compiling personal information from sources other than directly
from the user with explicit consent — even public databases.

**(ix)** Apps in highly regulated fields — banking and financial services,
healthcare, gambling, legal cannabis, air travel, **crypto exchanges** — or
requiring sensitive user information must be submitted by the legal entity
providing the service, not an individual developer. Cannabis sale apps must be
geo-restricted to the legal jurisdiction.

**(x)** Basic contact info may be requested only if optional, with features not
conditional on providing it.

### 5.1.2 Data use and sharing
**(i)** No using, transmitting, or sharing personal data without permission.
Provide access to information about how and where data is used. **You must
clearly disclose where personal data will be shared with third parties,
including with third-party AI, and obtain explicit permission before doing so.**
Data may only be shared to improve the app or serve advertising. Tracking
requires explicit permission via the App Tracking Transparency APIs. **The app
may not require users to enable push notifications, location services, or
tracking to access functionality, content, or compensation.**

**(ii)** Data collected for one purpose may not be repurposed without further
consent.

**(iii)** No surreptitious profile building; no attempting or facilitating
re-identification of anonymous, aggregated, or anonymized data.

**(iv)** Do not use Contacts, Photos, or other user-data APIs to build a
contact database for your use or for sale, and do not collect which other apps
are installed for analytics or marketing.

**(v)** Do not contact people using data from Contacts or Photos except at the
user's explicit individualized initiative. No "Select All," no default
selection of all contacts. Show the user exactly how the message will appear to
the recipient and who the sender appears to be.

**(vi)** Data from HomeKit, HealthKit, Clinical Health Records, MovementDisorder
APIs, ClassKit, or depth and facial mapping tools (ARKit, Camera, Photos APIs)
may not be used for marketing, advertising, or use-based data mining, including
by third parties.

**(vii)** Apple Pay data may only be shared to facilitate or improve delivery
of goods and services.

### 5.1.3 Health and health research
No using or disclosing health, fitness, or medical research data — Clinical
Health Records, HealthKit, Motion and Fitness, MovementDisorder, or
health-related human subject research — for advertising, marketing, or
use-based data mining. You may use it to give a direct benefit to that user
(such as a reduced insurance premium) if the app is submitted by the entity
providing the benefit and the data is not shared. Disclose the specific health
data collected. Never write false data into HealthKit, and never store personal
health information in iCloud. Human subject research requires informed consent
covering nature, purpose, duration, procedures, risks, benefits,
confidentiality, a contact point, and the withdrawal process — plus approval
from an independent ethics review board, provable on request.

### 5.1.4 Kids
Comply with COPPA, GDPR, and other applicable children's privacy laws.
Birthdate and parental contact info may only be requested to comply with those
statutes, and the app must offer useful functionality regardless of age. Apps
primarily for kids should not include third-party analytics or advertising
(narrow exceptions per 1.3). Kids Category apps and any app that collects,
transmits, or can share personal information from a minor — name, address,
email, location, photos, videos, drawings, chat capability, other personal
data, or persistent identifiers combined with the above — must include a
privacy policy and comply with all applicable children's privacy statutes.
**A parental gate is not the same as parental consent** for data collection.
Apps outside the Kids Category cannot imply in the name, subtitle, icon,
screenshots, or description that children are the main audience.

### 5.1.5 Location services
Use Location Services only when directly relevant to the app's features. Not
for emergency services or autonomous control of vehicles or aircraft (small
drones, toys, and remote car alarms excepted). Notify and get consent before
collecting, transmitting, or using location data, and explain the purpose in
the app.

### 5.2 Intellectual property
5.2.1 No protected third-party trademarks, copyrighted works, or patented ideas
without permission; no misleading, false, or copycat representations, names, or
metadata in the bundle or developer name. Apps must be submitted by the person
or entity owning or licensing the rights.

5.2.2 Using, accessing, monetizing, or displaying content from a third-party
service requires that the service's terms specifically permit it; authorization
must be provided on request.

5.2.3 No facilitating illegal file sharing, and no saving, converting, or
downloading media from third-party sources such as Apple Music, YouTube,
SoundCloud, or Vimeo without explicit authorization. Streaming may also violate
their terms.

5.2.4 Do not suggest Apple is a source, supplier, or endorser.

5.2.5 Do not create an app confusingly similar to an existing Apple product,
interface, or app. No Apple emoji in apps, extensions, third-party keyboards,
or Sticker packs. iTunes and Apple Music previews may not be used for
entertainment value, and displaying previews requires a link to the
corresponding music. Activity rings must not visualize Move, Exercise, or Stand
data resembling the Activity control. Apple Weather data must follow WeatherKit
attribution requirements.

### 5.3 Gaming, gambling, and lotteries
Sweepstakes and contests must be sponsored by the developer (5.3.1), with
official rules in the app stating Apple is not a sponsor or involved (5.3.2).
**IAP may not be used to buy credit or currency for real money gaming of any
kind** (5.3.3). Real money gaming — sports betting, poker, casino games, horse
racing — and lotteries require licensing and permissions where used, must be
geo-restricted to those locations, and **must be free on the App Store**
(5.3.4). No illegal gambling aids including card counters. Lottery apps need
consideration, chance, and a prize.

Regional note: Brazil now permits fixed-odds betting apps with a valid SPA
license. Submit a new app version with the license in the App Review
Information Notes field and supporting documents attached — updating that
section alone does not start a review. Answering "Yes" to the gambling question
sets the Brazil age rating to A18.

### 5.4 VPN apps
Must use the `NEVPNManager` API and may only be offered by developers enrolled
as an organization. Declare on an app screen, before any purchase or use, what
user data is collected and how it is used. May not sell, use, or disclose any
data to third parties for any purpose, and must commit to that in the privacy
policy. Provide license information in App Review Notes for territories
requiring a VPN license. Parental control, content blocking, and security apps
from approved providers may also use `NEVPNManager`. Non-compliance means
removal and possible program expulsion.

### 5.5 Mobile Device Management
MDM capability must be requested from Apple, and is limited to commercial
enterprises, educational institutions, government agencies, and in limited
cases parental control or device security companies. Declare collected data and
its use on an app screen before purchase or use. No selling, using, or
disclosing data to third parties; commit to that in the privacy policy.
Third-party analytics only for the MDM app's own performance, never about the
user, the device, or other apps. Apps offering configuration profiles are held
to the same requirements.

### 5.6 Developer Code of Conduct
Treat everyone with respect in review responses, support, and App Store Connect
communication. Repeated manipulative, misleading, or fraudulent conduct means
removal from the program. Never prey on users, rip off customers, trick them
into unwanted purchases, force unnecessary data sharing, raise prices in a
tricky manner, or charge for undelivered features.

- **5.6.1** Use the provided review-prompt API only; custom review prompts are
  disallowed. Keep responses to customer reviews targeted, with no personal
  information, spam, or marketing.
- **5.6.2** Your representation of yourself, your business, and your offerings
  must be truthful, relevant, and current.
- **5.6.3** Manipulating charts, search, reviews, or referrals is not
  permitted.
- **5.6.4** Excessive negative reviews and refund requests are treated as
  evidence of failing App Quality and can factor into a Code of Conduct
  determination.
