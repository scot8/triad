# Privacy manifests, purpose strings, and technical requirements

Everything here fails the submission mechanically — at upload, at build
validation, or on the reviewer's first launch — rather than through
human judgment. That makes it all fully preventable.

SDK floors, screenshot sizes, listed SDKs, and reason codes change. Refresh
live pages first (`scripts/fetch_latest_policies.py` and
[policy-sources.md](policy-sources.md)). Upcoming Requirements overrides any
Xcode/SDK date written below.

---

## Privacy manifest (`PrivacyInfo.xcprivacy`)

A property list added to the app target (and separately to each third-party
SDK bundle). Apple's authoritative reference is
[TN3183](https://developer.apple.com/documentation/technotes/tn3183-adding-required-reason-api-entries-to-your-privacy-manifest)
and
[Describing use of required reason API](https://developer.apple.com/documentation/BundleResources/describing-use-of-required-reason-api).

**App Store Connect rejects uploads that use a required-reason API without
declaring it.** This is an automated rejection, not a reviewer decision.

Key rule that trips people up: an SDK's privacy manifest cannot cover your
app's usage, and your app's manifest cannot cover an SDK's usage. Every
executable or dynamic library that touches a required-reason API needs a
manifest in its own bundle.

### The five required-reason API categories

There are exactly five valid values for `NSPrivacyAccessedAPIType`. Declaring a
code that belongs to a different category is the most common cause of
`ITMS-91055`, so never shotgun codes across categories to make an
`ITMS-91053` go away.

**`NSPrivacyAccessedAPICategoryUserDefaults`** — `UserDefaults`,
`NSUserDefaults`, `CFPreferences`, `@AppStorage`.

| Code | Approved reason |
|---|---|
| `CA92.1` | Read/write information accessible only to the app itself |
| `1C8F.1` | Read/write information shared across apps, extensions, and App Clips in the same App Group |
| `C56D.1` | **Third-party SDK only** — SDK wraps the API, accessed only when the host app calls the wrapper |
| `AC6B.1` | Read `com.apple.configuration.managed` or write `com.apple.feedback.managed` (MDM) |

**`NSPrivacyAccessedAPICategoryFileTimestamp`** — `creationDate`,
`modificationDate`, `contentModificationDateKey`, `stat`, `fstat`, `lstat`,
`getattrlist` and relatives.

| Code | Approved reason |
|---|---|
| `DDA9.1` | Display file timestamps to the person using the device — may not be sent off-device |
| `C617.1` | Access timestamps or metadata of files in the app container, App Group container, or the app's CloudKit container |
| `3B52.1` | Access timestamps or metadata of files the user specifically granted access to, such as via a document picker |
| `0A2A.1` | **Third-party SDK only** — wrapper function, not for the SDK's own purposes |

**`NSPrivacyAccessedAPICategorySystemBootTime`** — `systemUptime`,
`mach_absolute_time()`.

| Code | Approved reason |
|---|---|
| `35F9.1` | Measure elapsed time between in-app events or drive timers. Boot time may not leave the device; elapsed time may |
| `8FFB.1` | Calculate absolute timestamps for in-app events. Timestamps may leave the device; boot time may not |
| `3D61.1` | Include boot time in an optional, user-submitted bug report, prominently displayed to the user |

**`NSPrivacyAccessedAPICategoryDiskSpace`** — `volumeAvailableCapacity*Key`,
`volumeTotalCapacityKey`, `systemFreeSize`, `systemSize`, `statfs`, `statvfs`.

| Code | Approved reason |
|---|---|
| `85F4.1` | Display disk space to the user. Never over the Internet; local-network transfer to the same person's device needs explicit permission |
| `E174.1` | Check space before writing, or detect low space to delete files. **The app must behave observably differently based on disk space** |
| `7D9E.1` | Include in an optional, user-submitted bug report, prominently displayed |
| `B728.1` | Health research apps only, to inform participants that low disk space affects data collection. The app must offer no other functionality |

**`NSPrivacyAccessedAPICategoryActiveKeyboards`** —
`UITextInputMode.activeInputModes`.

| Code | Approved reason |
|---|---|
| `3EC4.1` | The app is a custom keyboard app, and providing a systemwide keyboard is its primary functionality |
| `54BD.1` | Present correct customized UI. The app must have text entry fields and behave observably differently based on active keyboards |

Pick the code matching actual behavior, not the most permissive one. Never use
`0A2A.1` or `C56D.1` in an app's own manifest — Apple reserves those for SDK
manifests. If you have a legitimate use not on the list, Apple accepts
[requests for new approved reasons](https://developer.apple.com/contact/request/privacy-manifest-reason/),
and reviews the list periodically, so re-check before a major release.

Validate the file before archiving:

```bash
plutil -lint path/to/PrivacyInfo.xcprivacy
```

### Data collection entries

Each dictionary in `NSPrivacyCollectedDataTypes` has exactly four keys:
`NSPrivacyCollectedDataType`, `NSPrivacyCollectedDataTypeLinked` (boolean),
`NSPrivacyCollectedDataTypeTracking` (boolean), and
`NSPrivacyCollectedDataTypePurposes`. Purpose constants are
`NSPrivacyCollectedDataTypePurpose` plus `ThirdPartyAdvertising`,
`DeveloperAdvertising`, `Analytics`, `ProductPersonalization`,
`AppFunctionality`, or `Other`. The data types map one-to-one onto the App Store
Connect nutrition-label types. See
[TN3184](https://developer.apple.com/documentation/technotes/tn3184-adding-data-collection-details-to-your-privacy-manifest).

Apple states plainly that you may use these APIs and their derived data **only**
for the declared reasons, the reasons must match the app's user-facing
functionality, and the data may never be used for tracking. Fingerprinting is
prohibited regardless of whether the user granted tracking permission.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"
  "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>NSPrivacyTracking</key>
    <false/>
    <key>NSPrivacyTrackingDomains</key>
    <array/>
    <key>NSPrivacyCollectedDataTypes</key>
    <array/>
    <key>NSPrivacyAccessedAPITypes</key>
    <array>
        <dict>
            <key>NSPrivacyAccessedAPIType</key>
            <string>NSPrivacyAccessedAPICategoryUserDefaults</string>
            <key>NSPrivacyAccessedAPITypeReasons</key>
            <array>
                <string>CA92.1</string>
            </array>
        </dict>
        <dict>
            <key>NSPrivacyAccessedAPIType</key>
            <string>NSPrivacyAccessedAPICategoryDiskSpace</string>
            <key>NSPrivacyAccessedAPITypeReasons</key>
            <array>
                <string>E174.1</string>
            </array>
        </dict>
    </array>
</dict>
</plist>
```

If `NSPrivacyTracking` is `true`, every domain used for tracking must be listed
in `NSPrivacyTrackingDomains`, and those domains are blocked at runtime unless
the user grants ATT permission.

### Third-party SDK signatures and manifests

Apple maintains a
[list of commonly used SDKs](https://developer.apple.com/support/third-party-SDK-requirements/)
— roughly 86 entries — that must ship a privacy manifest, and a valid signature
when used as a binary dependency. Any version of a listed SDK, and anything
repackaging one, is covered.

The list leans heavily toward Flutter, React Native, Cordova, and Unity plugin
ecosystems, so a cross-platform project very likely trips several
transitively. Frequent entries: Alamofire, AFNetworking, AppAuth, Capacitor,
Cordova, the `FBSDK*` and `FBAEMKit` family, most `Firebase*` modules,
Flutter and its `flutter_*`/`*_plus` plugins, FMDB, GoogleSignIn,
GoogleUtilities, GTMSessionFetcher, hermes, IQKeyboardManager, Kingfisher,
Lottie, MBProgressHUD, nanopb, OneSignal, OpenSSL, Protobuf, Reachability,
RealmSwift, the Rx family, SDWebImage, SnapKit, sqflite, Starscream,
SVProgressHUD, SwiftyJSON, UnityFramework, and `webview_flutter_wkwebview`.

After archiving, verify what actually shipped:

```bash
find /path/to/YourApp.app -name "PrivacyInfo.xcprivacy"
```

Compare that against the frameworks present in `YourApp.app/Frameworks/`.

### Upload errors that block distribution

The email says "We identified one or more issues with a recent delivery" and
does **not** name the offending SDK, which is the hard part of diagnosis.

| Error | Cause | Fix |
|---|---|---|
| `ITMS-91053` | Missing API declaration — a required-reason API is used but undeclared | Add the category and an approved reason to the manifest **in the bundle that makes the call**. If a dependency makes it, update that dependency; do not declare its usage in your manifest |
| `ITMS-91054` | Invalid API category — value empty, wrong type, or not one of the five | Fix the typo |
| `ITMS-91055` | Invalid API reason — not an array of strings, empty, or a code invalid for that category | Use codes listed for that specific category |
| `ITMS-91056` | Invalid privacy manifest — malformed plist or invalid keys/values | `plutil -lint`; check the tracking-key states below |
| `ITMS-91061` | A listed third-party SDK ships no privacy manifest | Update or replace the SDK |
| `ITMS-91065` | A binary dependency is unsigned | Update to a signed version |
| `ITMS-90713` | `CFBundleIconName` missing | Supply icons via an asset catalog and set the key, normally `AppIcon` |
| `ITMS-90704` | Missing app icon | Add a 1024×1024 PNG to the asset catalog |
| `ITMS-90717` | App Store icon is transparent or has an alpha channel | Re-export with alpha unchecked or flatten onto a solid background |
| `ITMS-90338` | Non-public API usage | See below — this is a **name-collision** check |
| `ITMS-90809` | Deprecated API usage — `UIWebView` | Migrate to `WKWebView`; check dependencies too |

Invalid tracking-key states that produce `ITMS-91056`: `NSPrivacyTracking` true
with an empty `NSPrivacyTrackingDomains`; true with malformed domain entries
(a domain must include a TLD or subdomain and contain no path, query, or
trailing slash); or false while `NSPrivacyTrackingDomains` is non-empty. If you
no longer track, remove both keys.

`ITMS-90338` deserves special attention because it surprises people: Apple
matches **selector names**, not the call graph. Your own method named
`applicationWillTerminate` or `firstName` will trip it. Three causes: your code
collides by name (rename it), a dependency contains the symbol (update or
remove it), or dead symbols survive from an unlinked SDK (enable the linker /
dead-code stripping). Frequent offenders are CocoaAsyncSocket's `socket:did…`
cluster, ad and analytics SDKs, and `UnityFramework`.

The alpha-channel icon failure is deceptive — a visually opaque PNG can still
carry an alpha channel. Check with Finder, Get Info, More Info, "Alpha channel."
Rounded corners applied in an image editor are a common culprit. Also confirm
`Assets.xcassets` is not inside a folder listed under Development Assets, which
silently breaks `CFBundleIconName` resolution.

Bitcode is fully deprecated: Xcode 16 and later reject builds containing it.
Set `ENABLE_BITCODE = NO` everywhere, and strip prebuilt dependencies that
carry it with `xcrun bitcode_strip -r`.

---

## Purpose strings

Every protected resource needs its `NS*UsageDescription` key declared, either
in `Info.plist` or as an `INFOPLIST_KEY_*` build setting. **A missing key
crashes the app at the moment of the request** — which reads to the reviewer as
a 2.1 crash, on top of the 5.1.1(ii) violation.

| Resource | Key |
|---|---|
| Location, in use | `NSLocationWhenInUseUsageDescription` |
| Location, always | `NSLocationAlwaysAndWhenInUseUsageDescription` |
| Camera | `NSCameraUsageDescription` |
| Microphone | `NSMicrophoneUsageDescription` |
| Photo library, read | `NSPhotoLibraryUsageDescription` |
| Photo library, write only | `NSPhotoLibraryAddUsageDescription` |
| Contacts | `NSContactsUsageDescription` |
| Calendars | `NSCalendarsFullAccessUsageDescription` / `NSCalendarsWriteOnlyAccessUsageDescription` |
| Reminders | `NSRemindersFullAccessUsageDescription` |
| HealthKit | `NSHealthShareUsageDescription`, `NSHealthUpdateUsageDescription` |
| Motion and fitness | `NSMotionUsageDescription` |
| Bluetooth | `NSBluetoothAlwaysUsageDescription` |
| Local network | `NSLocalNetworkUsageDescription` (plus `NSBonjourServices`) |
| Speech recognition | `NSSpeechRecognitionUsageDescription` |
| Media library / Apple Music | `NSAppleMusicUsageDescription` |
| Face ID | `NSFaceIDUsageDescription` |
| App Tracking Transparency | `NSUserTrackingUsageDescription` |
| NFC | `NFCReaderUsageDescription` |
| Siri | `NSSiriUsageDescription` |
| Home data | `NSHomeKitUsageDescription` |
| Focus status | `NSFocusStatusUsageDescription` |
| Nearby interaction | `NSNearbyInteractionUsageDescription` |
| Removable volumes (macOS) | `NSRemovableVolumesUsageDescription` |
| Desktop / Documents / Downloads (macOS) | `NSDesktopFolderUsageDescription`, `NSDocumentsFolderUsageDescription`, `NSDownloadsFolderUsageDescription` |

A purpose string is acceptable when it names the specific feature and the
specific user benefit. It is rejected when it is empty, generic, circular, or a
restatement of the permission.

- Rejected: "We need access to your camera." / "Required for the app to work." /
  "For a better experience." / "Camera access."
- Accepted: "Camera access lets you scan a receipt so the app can add it to your
  expense report." / "Your location is used to show cafés within walking
  distance. You can also enter an address manually."

Two further rules from 5.1.1: requesting a permission the app never uses
violates data minimization (iii), and paid functionality must not be
conditional on granting data access (ii).

---

## App Privacy details in App Store Connect

The privacy nutrition label must match what the code and every third-party SDK
actually do. Mismatches are a routine rejection and can trigger removal.
Answers are **app-level** across all platforms, must be answered in the most
comprehensive way if one platform collects more than another, and can be updated
any time without shipping a new version.

**Apple's definition of "collect"** is narrower than people assume:
transmitting data off the device in a way that lets you or your partners access
it *for longer than necessary to service the transmitted request in real time*.
On-device-only processing is not collection. An auth token or IP address sent
on a server call and not retained is not collection.

Do not answer from memory. Generate the Xcode privacy report when preparing for
distribution — it merges every bundled SDK's manifest — and use that as the
input to the questionnaire. Ad, attribution, analytics and crash-reporting SDKs
almost always collect more than developers expect, and **their collection is
your declaration to make**. For each data type, declare whether it is linked to
identity and whether it is used for tracking.

Points that resolve most mismatches, from Apple's own guidance:

- **Web views** — data collected via web traffic must be declared, unless you
  are simply enabling navigation of the open web.
- **IP addresses** — declare based on *use*: Precise Location, Coarse Location,
  Device ID, or Diagnostics.
- **Precise vs Coarse Location** — precise means resolution at or finer than a
  latitude/longitude with three or more decimal places. If you coarsen before
  storing, declare Coarse only.
- **In-app messaging** — declare Emails or Text Messages; "text messages"
  covers non-SMS too.
- **Game saves, multiplayer matching, gameplay logic** — declare Gameplay
  Content.
- **Free-form text fields** — Other User Content generically, Audio Data for
  voice. But if you *ask* for a specific type, declare that specific type.
- **Apple frameworks** (MapKit, CloudKit, App Analytics) — declare what *you*
  collect, not what Apple collects.
- **Collection that varies** by child/adult, free/paid, or region — disclose
  everything, and use the Privacy Choices or Privacy Policy links for nuance.

Keep these four artifacts in agreement at all times: the App Privacy answers,
the privacy policy text, `PrivacyInfo.xcprivacy`, and the code. A Privacy Policy
URL is required for every app; a Privacy Choices URL is optional.

---

## App Tracking Transparency

Tracking means linking user or device data collected in your app with data from
other companies' apps, websites, or offline properties for advertising or
measurement, or sharing it with a data broker.

Requirements: call
`ATTrackingManager.requestTrackingAuthorization` before any tracking begins,
declare `NSUserTrackingUsageDescription`, and handle denial gracefully.
`advertisingIdentifier` returns all zeros without authorization.

Guideline 5.1.2(i) also forbids requiring users to enable tracking — or push
notifications, or location — to access functionality, content, or compensation
including gift cards and codes. Do not re-prompt after denial, and do not offer
incentives for granting it.

---

## Build and SDK requirements

New uploads must be built with a recent SDK, and Apple raises the floor
annually with an announced deadline. **Since April 28, 2026**, apps uploaded to
App Store Connect must be built with **Xcode 26 or later** using an SDK for
iOS 26, iPadOS 26, tvOS 26, visionOS 26, or watchOS 26. watchOS apps must also
include 64-bit support.

Three things about this gate matter operationally:

- It is enforced at **upload**, by App Store Connect, before a human sees the
  build. There is no appeal path — you simply cannot ship until you migrate.
- **Deployment target is unaffected.** You can still support older iOS versions.
  Apps already live built with older SDKs stay live.
- **You cannot make metadata-only changes without a compliant build on file.**
  Swapping a screenshot or fixing a typo requires the active version to be an
  iOS 26 SDK build. Teams that read the deadline as "don't ship yet" discovered
  it means "can't change anything."

Rebuilding against the iOS 26 SDK also opts the app into Liquid Glass
rendering, which changes standard UIKit and SwiftUI control appearance. A build
can compile cleanly and still look broken, which becomes a 2.3 problem when
screenshots no longer match. `UIDesignRequiresCompatibility = YES` in
`Info.plist` opts out. Audit native plugins and cross-platform toolchains, and
update CI runners' `DEVELOPER_DIR`.

Apple announces each new floor roughly eight months ahead, so confirm the
current one at
[Upcoming Requirements](https://developer.apple.com/news/upcoming-requirements/)
before a release rather than assuming.

Other build-level causes of rejection or upload failure:

- Any reference to `UIWebView` (removed; `ITMS-90809`). Use `WKWebView`.
- Non-public API usage, including reaching underscore-prefixed selectors or keys
  by string (2.5.1).
- Downloading or evaluating remote code that changes functionality (2.5.2).
- Missing required app icon sizes, or an icon with an alpha channel or
  transparency.
- Background modes declared but not implemented (2.5.4).
- Failure on IPv6-only networks (2.5.5) — test this explicitly.
- macOS and Mac Catalyst apps that are not properly sandboxed (2.4.5).
- Entitlements in the build that the provisioning profile does not authorize.

## Export compliance

Declare `ITSAppUsesNonExemptEncryption` in `Info.plist`, counting **third-party
libraries you link against**, not just your own code. Set it to `false` when the
app uses no encryption or only export-exempt encryption; `true` otherwise, in
which case you also set `ITSEncryptionExportComplianceCode` to the code Apple
issues after reviewing your documentation. Leaving the key out means answering
the export-compliance questionnaire on **every** upload.

| Encryption in use | Documentation required |
|---|---|
| Only encryption provided by the Apple OS (HTTPS/TLS via Apple APIs, CryptoKit) | None |
| Industry-standard algorithm not provided by the Apple OS (e.g. bundled OpenSSL) | French encryption declaration¹ |
| Proprietary algorithms not accepted by IEEE, IETF, or ITU | US CCATS **and** French declaration¹ |

¹ Only required if you distribute on the App Store in France.

---

## Capabilities requiring Apple's approval

Managed capabilities need an entitlement assigned to your account by Apple
before you can enable them. Request them under Certificates, Identifiers &
Profiles, on the App ID's **Capability Requests** tab. **Only the Account Holder
can submit the request** — plan for that if the account holder is not on the
engineering team.

| Capability | Entitlement |
|---|---|
| Family Controls / Screen Time API | `com.apple.developer.family-controls` |
| Critical Alerts | `com.apple.developer.usernotifications.critical-alerts` |
| Verifiable Health Records | `com.apple.developer.healthkit` with `health-records` |
| CarPlay | App-type-specific CarPlay entitlements |
| HotSpot Helper | `com.apple.developer.networking.HotspotHelper` |
| Multicast networking | `com.apple.developer.networking.multicast` |

Two practical notes. For Family Controls, submit the **same request for each
Screen Time extension** — Device Activity Monitor, Device Activity Report,
Shield Action, Shield Configuration — not just the app target. And Critical
Alerts approval often arrives with no email; you discover it when an "Additional
Capabilities" tab appears under the App ID.

Separately, **Game Center** features require the Game Center entitlement in the
entitlements plist *and* Game Center configured in App Store Connect before
submission.

Signing failures in this area usually read as "Provisioning profile doesn't
include the `com.apple.developer.…` entitlement," meaning the capability is not
yet assigned or the App ID configuration was not refreshed. Fix the App ID
first, then regenerate profiles.

---

## Regional and legal declarations

These block distribution in specific regions independently of guideline
compliance.

- **European Union — trader status.** Required under the Digital Services Act.
  Apps without verified trader status are removed from the EU App Store, and
  updates cannot be submitted without it. Entered by the Account Holder or Admin
  in App Store Connect.
- **European Union — business terms.** Apple moved all EU developers to a single
  set of business terms, replacing the per-install Core Technology Fee with a 5%
  Core Technology Commission on digital transactions in apps distributed outside
  the App Store, and removing the Initial Acquisition Fee and Store Services
  Fee. Alternative payment options may be offered alongside Apple In-App
  Purchase in the EU.
- **Japan and Brazil.** Regulatory settlements (the MSCA in Japan, a CADE
  agreement in Brazil) allow alternative marketplaces, web distribution, and
  payments outside Apple In-App Purchase, under their own attachments to the
  Developer Program License Agreement.
- **Regulated medical device status (EEA, UK, US).** Required for new apps whose
  primary or secondary category is Health & Fitness or Medical, or that are
  marked as containing frequent references to Medical or Treatment Information
  in the age-rating questionnaire. Select "No" if the app is not a regulated
  medical device — but the declaration itself is mandatory, and existing apps
  that have not declared will lose the ability to submit updates.
- **Age assurance (Texas, and Utah and Louisiana following).** Texas SB 2420
  requires age assurance and parental consent for minors. Apple's supporting
  APIs are the Declared Age Range API, the Significant Change API under
  `PermissionKit`, a new age-rating property type in StoreKit, and an App Store
  server notification for consent withdrawal. Determining what counts as a
  significant change to the app is the developer's responsibility.
- **Australia.** Social media platforms must prevent under-16s from holding an
  account, including deactivating existing ones. The 15+ rating no longer
  exists in Australia.
- **Korea.** Region-specific ratings for Games and Entertainment; a GRAC Rating
  Classification Number can override the assigned rating. Developers based in
  Korea must provide a server-to-server notification endpoint when registering
  or updating a Services ID for Sign in with Apple.
- **Vietnam.** Region-specific age ratings (00+, 12+, 16+, 18+) under Article 38
  of Decree 147.
- **Brazil.** Fixed-odds betting requires an SPA license, submitted with a new
  app version via the App Review Information Notes field with documents
  attached. Updating that section alone does not start a review.

---

## Age ratings

The rating system spans 4+, 9+, 13+, 16+, and 18+, assigned per country or
region, with region-specific variants where local law requires them. The old
12+ and 17+ tiers no longer exist, and every app was automatically re-rated
from its prior questionnaire answers.

**If an app has not answered the current questionnaire, updates are blocked in
App Store Connect.** The deadline was January 31, 2026 and has passed, so a
dormant app untouched since 2025 is very likely blocked on exactly this. Check
it first when an update mysteriously cannot be submitted.

The
questionnaire covers in-app controls, capabilities, medical and wellness
topics, violent themes, and social media capabilities — the latter defined as
the ability to redistribute, amplify, or interact with user-generated content
through a social feed or similar discovery method. You may set a rating higher
than the one Apple calculates if your policy requires a higher minimum age.

Apple is explicit that **AI assistant and chatbot functionality must be
accounted for** when judging how often sensitive content can appear. Under-rating
an AI app is an active enforcement area, and 2.3.6 warns that mis-rating can
trigger regulator inquiries.

---

## Accessibility Nutrition Labels

Currently voluntary, and Apple has said labels will eventually be required to
submit new apps and updates. They declare support for accessibility features
across VoiceOver, Voice Control, larger text, sufficient contrast, dark
interface, differentiate without color alone, reduced motion, captions, and
audio descriptions, per device.

Only claim a feature after evaluating the app's common tasks — login, purchase,
settings — against Apple's published evaluation criteria on each supported
device. Larger Text support requires working well up to at least 200% text size.
Claiming unsupported features is a metadata accuracy problem under 2.3, so
under-claim rather than over-claim.
