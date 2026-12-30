#!/usr/bin/env python3
"""Static App Store rejection-risk audit for an Xcode project.

Usage:
    python3 preflight_audit.py /path/to/project [--json] [--kids] [--vpn]

Exit codes: 0 = no BLOCKER findings, 1 = one or more BLOCKERs, 2 = bad usage.

Findings are heuristic. A clean run does not prove compliance; it only proves
the mechanically detectable rejection causes are absent.
"""

import argparse
import json
import os
import plistlib
import re
import sys
from collections import defaultdict

SOURCE_EXT = {".swift", ".m", ".mm", ".h", ".c", ".cpp", ".js", ".ts", ".tsx",
              ".jsx", ".kt", ".dart"}
SKIP_DIRS = {".git", "node_modules", "Pods", "Carthage", "build", ".build",
             "DerivedData", ".swiftpm", "vendor", "Frameworks", ".next",
             "dist", "__pycache__", ".venv", "venv"}

BLOCKER, WARN, INFO = "BLOCKER", "WARN", "INFO"


class Audit:
    def __init__(self, root):
        self.root = root
        self.findings = []
        self.sources = {}        # relpath -> text
        self.plists = {}         # relpath -> dict
        self.pbxproj = ""
        self.dep_manifests = {}  # Podfile / Package.resolved / pubspec / package.json
        self.infoplist_keys = {}  # merged Info.plist + INFOPLIST_KEY_* build settings
        self.project_types = []  # Expo / React Native / Flutter / Capacitor / native

    # ---------- collection ----------

    def load(self):
        for dirpath, dirnames, filenames in os.walk(self.root):
            dirnames[:] = [d for d in dirnames
                           if d not in SKIP_DIRS and not d.endswith(".xcassets")]
            for fn in filenames:
                full = os.path.join(dirpath, fn)
                rel = os.path.relpath(full, self.root)
                ext = os.path.splitext(fn)[1]
                try:
                    if ext in SOURCE_EXT:
                        if os.path.getsize(full) > 4_000_000:
                            continue
                        with open(full, "r", encoding="utf-8", errors="ignore") as f:
                            self.sources[rel] = f.read()
                    elif fn == "project.pbxproj":
                        with open(full, "r", encoding="utf-8", errors="ignore") as f:
                            self.pbxproj += f.read()
                    elif fn in ("Podfile", "Podfile.lock", "Package.resolved",
                                "Package.swift", "pubspec.yaml", "pubspec.lock",
                                "package.json", "Cartfile"):
                        with open(full, "r", encoding="utf-8", errors="ignore") as f:
                            self.dep_manifests[rel] = f.read()
                    elif ext in (".plist", ".xcprivacy") or fn == "Info.plist":
                        with open(full, "rb") as f:
                            self.plists[rel] = plistlib.load(f)
                except Exception:
                    continue

        # Merge declared Info.plist keys from both classic plists and modern
        # INFOPLIST_KEY_* build settings, since Xcode 13+ projects often have
        # no Info.plist file at all.
        for rel, data in self.plists.items():
            if rel.endswith(".xcprivacy"):
                continue
            if isinstance(data, dict) and (
                    "CFBundleIdentifier" in data
                    or any(k.startswith("NS") and k.endswith("UsageDescription")
                           for k in data)
                    or "UIBackgroundModes" in data):
                for k, v in data.items():
                    self.infoplist_keys.setdefault(k, v)
        for m in re.finditer(r"INFOPLIST_KEY_([A-Za-z0-9_]+)\s*=\s*(.+?);",
                             self.pbxproj):
            key, val = m.group(1), m.group(2).strip().strip('"')
            self.infoplist_keys.setdefault(key, val)

    def add(self, severity, guideline, title, detail, evidence=None):
        self.findings.append({
            "severity": severity, "guideline": guideline, "title": title,
            "detail": detail, "evidence": evidence or [],
        })

    def grep(self, pattern, limit=6, flags=0):
        """Return [(relpath, lineno, line)] for a regex across source files."""
        hits, rx = [], re.compile(pattern, flags)
        for rel, text in self.sources.items():
            for i, line in enumerate(text.splitlines(), 1):
                if rx.search(line):
                    hits.append((rel, i, line.strip()[:160]))
                    if len(hits) >= limit:
                        return hits
        return hits

    def has(self, pattern, flags=0):
        return bool(self.grep(pattern, limit=1, flags=flags))

    @staticmethod
    def ev(hits):
        return [f"{r}:{n}: {l}" for r, n, l in hits]

    # ---------- checks ----------

    # API usage -> (required purpose-string keys, human label)
    PURPOSE_MAP = [
        (r"\bCLLocationManager\b|requestWhenInUseAuthorization|CoreLocation",
         ["NSLocationWhenInUseUsageDescription",
          "NSLocationAlwaysAndWhenInUseUsageDescription"], "Location"),
        (r"\bAVCaptureDevice\b|UIImagePickerController|\.camera\b|CameraCaptureMode",
         ["NSCameraUsageDescription"], "Camera"),
        (r"AVAudioRecorder|requestRecordPermission|\.record\b|AVAudioSession.*record",
         ["NSMicrophoneUsageDescription"], "Microphone"),
        (r"PHPhotoLibrary|PHAssetChangeRequest|UIImageWriteToSavedPhotosAlbum",
         ["NSPhotoLibraryUsageDescription",
          "NSPhotoLibraryAddUsageDescription"], "Photo library"),
        (r"\bCNContactStore\b|CNContactPickerViewController",
         ["NSContactsUsageDescription"], "Contacts"),
        (r"\bEKEventStore\b", ["NSCalendarsFullAccessUsageDescription",
                               "NSRemindersFullAccessUsageDescription",
                               "NSCalendarsUsageDescription"], "Calendars/Reminders"),
        (r"\bHKHealthStore\b|HealthKit", ["NSHealthShareUsageDescription",
                                          "NSHealthUpdateUsageDescription"], "HealthKit"),
        (r"\bCMMotionManager\b|CMPedometer|CoreMotion",
         ["NSMotionUsageDescription"], "Motion & fitness"),
        (r"ATTrackingManager|AppTrackingTransparency",
         ["NSUserTrackingUsageDescription"], "App Tracking Transparency"),
        (r"\bLAContext\b|LocalAuthentication", ["NSFaceIDUsageDescription"], "Face ID"),
        (r"\bCBCentralManager\b|CBPeripheralManager|CoreBluetooth",
         ["NSBluetoothAlwaysUsageDescription"], "Bluetooth"),
        (r"SFSpeechRecognizer|SFSpeechAudioBufferRecognitionRequest",
         ["NSSpeechRecognitionUsageDescription"], "Speech recognition"),
        (r"\bMPMediaLibrary\b|MusicKit|MPMediaQuery|SKCloudServiceController",
         ["NSAppleMusicUsageDescription"], "Media library / Apple Music"),
        (r"NEHotspotHelper|NWBrowser|NetService|Bonjour|_tcp\.local",
         ["NSLocalNetworkUsageDescription"], "Local network"),
        (r"\bNFCTagReaderSession\b|CoreNFC", ["NFCReaderUsageDescription"], "NFC"),
        (r"\bCXCallDirectory\b|CallKit", ["NSContactsUsageDescription"], "CallKit"),
    ]

    PLACEHOLDER_PURPOSE = re.compile(
        r"^\s*$|^(?:.{0,14})$|TODO|FIXME|XXX|lorem|placeholder|test|asdf|"
        r"^we need (?:your )?(?:this|access)\.?$|^required\.?$|^needed\.?$|"
        r"^for (?:a )?better (?:user )?experience\.?$|^to use this (?:app|feature)\.?$|"
        r"^\$\(|^app would like",
        re.IGNORECASE)

    def check_purpose_strings(self):
        declared = self.infoplist_keys
        for pattern, keys, label in self.PURPOSE_MAP:
            hits = self.grep(pattern, limit=3)
            if not hits:
                continue
            if not any(k in declared for k in keys):
                self.add(BLOCKER, "5.1.1(ii)",
                         f"{label} API used with no purpose string declared",
                         f"Code touches {label} but none of {', '.join(keys)} is "
                         f"declared in Info.plist or INFOPLIST_KEY_* build settings. "
                         f"The app will crash on the permission prompt and App Review "
                         f"will reject it.", self.ev(hits))

        for key, val in declared.items():
            if not (key.startswith("NS") and key.endswith("UsageDescription")) \
                    and key != "NFCReaderUsageDescription":
                continue
            if not isinstance(val, str) or self.PLACEHOLDER_PURPOSE.match(val.strip()):
                self.add(BLOCKER, "5.1.1(ii)",
                         f"Purpose string for {key} is vague or placeholder",
                         f'Current value: "{val}". Rewrite it to name the specific '
                         f'feature and the specific user benefit, e.g. "Camera access '
                         f'lets you scan receipts to add them to an expense report."')

        # Declared but unused permissions are a data-minimization rejection.
        for pattern, keys, label in self.PURPOSE_MAP:
            for key in keys:
                if key in declared and not self.has(pattern):
                    self.add(WARN, "5.1.1(iii)",
                             f"{key} declared but no matching {label} API found",
                             "Requesting access the app never uses violates data "
                             "minimization. Remove the key unless a dependency needs it.")
                    break

    # Approved reason codes per category. Declaring a code that belongs to a
    # different category turns an ITMS-91053 into an ITMS-91055.
    VALID_REASON_CODES = {
        "NSPrivacyAccessedAPICategoryFileTimestamp":
            {"DDA9.1", "C617.1", "3B52.1", "0A2A.1"},
        "NSPrivacyAccessedAPICategorySystemBootTime":
            {"35F9.1", "8FFB.1", "3D61.1"},
        "NSPrivacyAccessedAPICategoryDiskSpace":
            {"85F4.1", "E174.1", "7D9E.1", "B728.1"},
        "NSPrivacyAccessedAPICategoryActiveKeyboards":
            {"3EC4.1", "54BD.1"},
        "NSPrivacyAccessedAPICategoryUserDefaults":
            {"CA92.1", "1C8F.1", "C56D.1", "AC6B.1"},
    }

    # Codes Apple reserves for third-party SDKs wrapping the API. An app's own
    # manifest must not use them.
    SDK_ONLY_CODES = {"0A2A.1", "C56D.1"}

    REQUIRED_REASON_APIS = [
        (r"\bUserDefaults\b|NSUserDefaults|@AppStorage", "NSPrivacyAccessedAPICategoryUserDefaults",
         "User defaults (typical reason: CA92.1)"),
        (r"NSFileModificationDate|contentModificationDate|\bstat\(|\bfstat\(|"
         r"creationDateKey|\.fileModificationDate", "NSPrivacyAccessedAPICategoryFileTimestamp",
         "File timestamp (typical reason: C617.1 / DDA9.1)"),
        (r"systemUptime|mach_absolute_time|\bNSProcessInfo\b.*systemUptime",
         "NSPrivacyAccessedAPICategorySystemBootTime", "System boot time (35F9.1)"),
        (r"volumeAvailableCapacity|\bstatfs\b|systemFreeSize|systemSize",
         "NSPrivacyAccessedAPICategoryDiskSpace", "Disk space (E174.1 / 85F4.1)"),
        (r"activeInputModes|UITextInputMode\.activeInputModes",
         "NSPrivacyAccessedAPICategoryActiveKeyboards", "Active keyboards (3EC4.1)"),
    ]

    def check_privacy_manifest(self):
        manifests = {r: d for r, d in self.plists.items() if r.endswith(".xcprivacy")}
        used = [(rx, cat, label) for rx, cat, label in self.REQUIRED_REASON_APIS
                if self.has(rx)]
        if not used:
            return
        if not manifests:
            self.add(BLOCKER, "5.1.2 / ITMS-91053",
                     "Required-reason API used but no PrivacyInfo.xcprivacy exists",
                     "App Store Connect rejects the upload with ITMS-91053 "
                     "(Missing API declaration). Add a PrivacyInfo.xcprivacy to the "
                     "app target and declare each category below.",
                     [f"{label} — needs {cat}" for _, cat, label in used])
            return
        declared_cats = set()
        for rel, data in manifests.items():
            for entry in (data.get("NSPrivacyAccessedAPITypes") or []):
                cat = entry.get("NSPrivacyAccessedAPIType")
                reasons = entry.get("NSPrivacyAccessedAPITypeReasons") or []
                if cat:
                    declared_cats.add(cat)
                if cat not in self.VALID_REASON_CODES:
                    self.add(BLOCKER, "ITMS-91054",
                             f"Unrecognized privacy manifest API category: {cat!r}",
                             "NSPrivacyAccessedAPIType must exactly match one of "
                             "Apple's five category strings. Check for a typo.",
                             [rel])
                    continue
                if not reasons:
                    self.add(BLOCKER, "ITMS-91055",
                             f"{cat} declared with no reason codes",
                             "Every NSPrivacyAccessedAPIType needs a non-empty "
                             "NSPrivacyAccessedAPITypeReasons array of approved "
                             "codes.", [rel])
                    continue
                for code in reasons:
                    if code not in self.VALID_REASON_CODES[cat]:
                        self.add(BLOCKER, "ITMS-91055",
                                 f"Reason code {code} is not valid for {cat}",
                                 "Cross-category code mixing is the most common "
                                 "cause of ITMS-91055. Valid codes for this "
                                 "category: "
                                 + ", ".join(sorted(self.VALID_REASON_CODES[cat]))
                                 + ".", [rel])
                    elif code in self.SDK_ONLY_CODES:
                        self.add(WARN, "ITMS-91055",
                                 f"Reason code {code} is reserved for third-party SDKs",
                                 "Apple reserves this code for an SDK that wraps the "
                                 "API on behalf of its host app. An app's own "
                                 "manifest should declare the reason describing its "
                                 "actual use instead.", [rel])
        for _, cat, label in used:
            if cat not in declared_cats:
                self.add(BLOCKER, "ITMS-91053",
                         f"{label} used but {cat} not declared in privacy manifest",
                         "Add this category with an approved reason code, or remove "
                         "the API usage.")

        # TN3181 invalid tracking-key states.
        for rel, data in manifests.items():
            tracking = data.get("NSPrivacyTracking")
            domains = data.get("NSPrivacyTrackingDomains")
            if tracking is True and not domains:
                self.add(BLOCKER, "ITMS-91056",
                         "NSPrivacyTracking is true but NSPrivacyTrackingDomains is empty",
                         "Apple treats this as an invalid privacy manifest. List every "
                         "domain used for tracking, or set NSPrivacyTracking to false.",
                         [rel])
            if tracking is not True and domains:
                self.add(BLOCKER, "ITMS-91056",
                         "NSPrivacyTrackingDomains is set but NSPrivacyTracking is not true",
                         "Remove NSPrivacyTrackingDomains, or set NSPrivacyTracking to "
                         "true if the app really does track.", [rel])
            for d in (domains or []):
                if "/" in d or "?" in d or "." not in d:
                    self.add(BLOCKER, "ITMS-91056",
                             f"Malformed tracking domain: {d!r}",
                             "Tracking domains must include a TLD or subdomain and "
                             "contain no path, query, or trailing slash.", [rel])

    # Apple requires a privacy manifest, and a signature when used as a binary
    # dependency, for the SDKs on its commonly-used list. These are the entries
    # most likely to appear in a modern project.
    LISTED_SDKS = [
        "Alamofire", "AFNetworking", "AppAuth", "Capacitor", "Cordova",
        "DKImagePickerController", "FBAEMKit", "FBSDKCoreKit", "FBSDKLoginKit",
        "FBSDKShareKit", "FirebaseAuth", "FirebaseCore", "FirebaseCrashlytics",
        "FirebaseFirestore", "FirebaseMessaging", "FirebaseRemoteConfig",
        "FirebaseABTesting", "FirebaseDynamicLinks", "FirebaseInstallations",
        "Flutter", "flutter_inappwebview", "flutter_local_notifications",
        "FMDB", "geolocator_apple", "GoogleDataTransport", "GoogleSignIn",
        "GoogleUtilities", "GoogleToolboxForMac", "GTMAppAuth",
        "GTMSessionFetcher", "hermes", "image_picker_ios", "IQKeyboardManager",
        "IQKeyboardManagerSwift", "Kingfisher", "Lottie", "MBProgressHUD",
        "nanopb", "OneSignal", "OpenSSL", "OrderedSet", "package_info_plus",
        "path_provider", "Protobuf", "Reachability", "RealmSwift", "RxSwift",
        "RxCocoa", "RxRelay", "SDWebImage", "share_plus",
        "shared_preferences_ios", "SnapKit", "sqflite", "Starscream",
        "SVProgressHUD", "SwiftyGif", "SwiftyJSON", "UnityFramework",
        "url_launcher_ios", "video_player_avfoundation",
        "webview_flutter_wkwebview",
    ]

    def check_listed_sdks(self):
        blob = "\n".join(self.dep_manifests.values())
        if not blob:
            return
        found = sorted({s for s in self.LISTED_SDKS if s in blob})
        if found:
            self.add(INFO, "ITMS-91061 / ITMS-91065",
                     f"{len(found)} dependencies are on Apple's privacy-manifest SDK list",
                     "Each must be on a version that ships its own signed "
                     "PrivacyInfo.xcprivacy. Old versions cause ITMS-91061 (missing "
                     "manifest) or ITMS-91065 (missing signature) at upload. After "
                     "archiving, verify with: "
                     "find YourApp.app -name PrivacyInfo.xcprivacy",
                     found)

    def check_bitcode(self):
        if re.search(r"ENABLE_BITCODE\s*=\s*YES", self.pbxproj):
            self.add(BLOCKER, "Build validation",
                     "ENABLE_BITCODE is set to YES",
                     "Bitcode is deprecated and Xcode 16 and later reject builds "
                     "containing it. Set ENABLE_BITCODE = NO in all targets. If a "
                     "prebuilt dependency carries bitcode, strip it with "
                     "xcrun bitcode_strip -r.")

    def check_siwa_revocation(self):
        if not self.has(r"ASAuthorizationAppleIDProvider|SignInWithAppleButton"):
            return
        if not self.has(r"delete(?:My)?Account|accountDeletion|deleteUser",
                        flags=re.IGNORECASE):
            return
        if not self.has(r"revoke|/auth/revoke|appleid\.apple\.com/auth/revoke|"
                        r"refresh_token", flags=re.IGNORECASE):
            self.add(WARN, "5.1.1(v)",
                     "Sign in with Apple plus account deletion, with no token revocation found",
                     "When an app offers Sign in with Apple, deleting an account must "
                     "also call the Sign in with Apple REST API to revoke the user's "
                     "tokens. That requires storing the refresh token at sign-in time. "
                     "Reviewers check this specifically.")

    def check_account_deletion(self):
        signup = self.grep(r"createAccount|signUp|sign_up|register(?:User|Account)|"
                           r"createUser|auth/register|SignUpView", limit=4,
                           flags=re.IGNORECASE)
        if not signup:
            return
        if not self.has(r"delete(?:My)?Account|accountDeletion|deleteUser|"
                        r"/account/delete|DeleteAccountView|closeAccount",
                        flags=re.IGNORECASE):
            self.add(BLOCKER, "5.1.1(v)",
                     "Account creation exists with no in-app account deletion",
                     "Apps that support account creation must offer account deletion "
                     "inside the app. Deep-linking to a support email or web form is "
                     "not sufficient. This is one of the most consistently enforced "
                     "rejection reasons.", self.ev(signup))

    def check_login_equivalency(self):
        social = self.grep(r"GoogleSignIn|GIDSignIn|FBSDKLoginKit|LoginManager\(\)|"
                           r"FacebookLogin|TwitterKit|WeChatSDK|LineSDK|KakaoSDK",
                           limit=4)
        if not social:
            return
        if not self.has(r"ASAuthorizationAppleIDProvider|SignInWithAppleButton|"
                        r"ASAuthorizationController"):
            self.add(BLOCKER, "4.8",
                     "Third-party social login without an equivalent privacy-preserving option",
                     "When a social login sets up the user's primary account you must "
                     "also offer a login service that limits collection to name and "
                     "email, lets users hide their email, and does not track them for "
                     "ads. Sign in with Apple satisfies this. Exemptions exist (own "
                     "account system only, education/enterprise, government eID, "
                     "client-for-a-specific-service) — confirm none applies before "
                     "dismissing.", self.ev(social))

    def check_payments(self):
        digital = self.grep(r"subscription|premium|unlock(?:Pro|Full|Premium)|"
                            r"proVersion|coins?\b|credits?\b|remove ?ads",
                            limit=4, flags=re.IGNORECASE)
        third_party = self.grep(r"stripe|Stripe|paypal|PayPal|razorpay|braintree|"
                                r"paddle\.com|lemonsqueezy|checkout\.com|"
                                r"squareup|paytm|payu",
                                limit=6)
        storekit = self.has(r"StoreKit|SKProduct|Product\.products|"
                            r"AppStore\.sync|purchase\(|RevenueCat|Purchases\.shared")
        if digital and third_party and not storekit:
            self.add(BLOCKER, "3.1.1",
                     "Digital content appears to be sold outside In-App Purchase",
                     "Unlocking features, subscriptions, in-app currency or premium "
                     "content must use In-App Purchase. A third-party payment SDK is "
                     "present and no StoreKit usage was found. This is only acceptable "
                     "for the carve-outs in 3.1.3 (reader, multiplatform, enterprise, "
                     "person-to-person real-time services, physical goods) — document "
                     "which one applies in the review notes.",
                     self.ev(third_party))
        elif digital and third_party:
            self.add(WARN, "3.1.1 / 3.1.3",
                     "Both StoreKit and a third-party payment SDK are present",
                     "Confirm the third-party processor is only used for physical "
                     "goods, real-world services, or a documented 3.1.3 carve-out. "
                     "Outside the US storefront, do not add buttons or calls to action "
                     "steering users to external purchasing without the relevant "
                     "StoreKit External Purchase Link Entitlement.",
                     self.ev(third_party))

        if self.has(r"subscri", flags=re.IGNORECASE) and storekit:
            missing = [w for w in ("cancel", "renew", "term", "privacy", "eula",
                                   "terms of use")
                       if not self.has(re.escape(w), flags=re.IGNORECASE)]
            if len(missing) >= 4:
                self.add(WARN, "3.1.2(c)",
                         "Subscription paywall may be missing required disclosures",
                         "The paywall must show subscription length, price per period, "
                         "what the user gets, that it auto-renews until cancelled, and "
                         "functional links to your Terms of Use (EULA) and Privacy "
                         "Policy. Missing links are a very common rejection.")

        if self.has(r"licen[cs]e ?key|activation ?code|redeem ?code|serial ?number",
                    flags=re.IGNORECASE) and digital:
            self.add(WARN, "3.1.1",
                     "Possible license-key unlock mechanism",
                     "Apps may not use their own mechanisms (license keys, QR codes, "
                     "crypto) to unlock features or content.")

    def check_deprecated_and_private_api(self):
        for pattern, guideline, title, detail in [
            (r"\bUIWebView\b", "2.5.1", "UIWebView is used",
             "UIWebView has been removed; App Store Connect rejects binaries that "
             "reference it (ITMS-90809). Migrate to WKWebView."),
            (r"performSelector\(\s*NSSelectorFromString\(\s*\"_|"
             r"setValue:.*forKey:\s*@\"_|valueForKey:\s*@\"_",
             "2.5.1", "Possible private API access via string selectors",
             "Apps may only use public APIs. Reflection onto underscore-prefixed "
             "selectors or keys is treated as private API usage."),
            (r"\bdlopen\s*\(|NSClassFromString\(\s*\"_", "2.5.2",
             "Dynamic code loading detected",
             "Apps may not download, install, or execute code that changes features "
             "or functionality."),
            (r"JSContext|JavaScriptCore.*evaluateScript.*http", "2.5.2",
             "Remote script evaluation detected",
             "Executing remotely fetched code that alters app functionality violates "
             "2.5.2. Keep interpreted logic bundled or purely declarative."),
        ]:
            hits = self.grep(pattern, limit=4)
            if hits:
                sev = BLOCKER if guideline == "2.5.1" and "UIWebView" in pattern else WARN
                self.add(sev, guideline, title, detail, self.ev(hits))

    def check_background_modes(self):
        modes = self.infoplist_keys.get("UIBackgroundModes")
        if isinstance(modes, str):
            modes = modes.split()
        if not modes:
            return
        expectations = {
            "location": r"allowsBackgroundLocationUpdates|startMonitoringSignificantLocationChanges|startUpdatingLocation",
            "audio": r"AVAudioSession|AVPlayer|AVAudioPlayer|playback",
            "voip": r"CXProvider|PushKit|PKPushRegistry",
            "bluetooth-central": r"CBCentralManager",
            "bluetooth-peripheral": r"CBPeripheralManager",
            "processing": r"BGProcessingTaskRequest|BGTaskScheduler",
            "fetch": r"BGAppRefreshTaskRequest|performFetchWithCompletionHandler|BGTaskScheduler",
            "remote-notification": r"didReceiveRemoteNotification|UNUserNotificationCenter",
        }
        for mode in modes:
            rx = expectations.get(mode)
            if rx and not self.has(rx):
                self.add(BLOCKER, "2.5.4",
                         f'UIBackgroundModes declares "{mode}" with no matching implementation',
                         "Background modes may only be used for their intended "
                         "purpose. Declaring a mode the app does not actually need is "
                         "a reliable rejection. Remove it.")

    def check_placeholders_and_completeness(self):
        hits = self.grep(r"example\.com|localhost:\d|127\.0\.0\.1|lorem ipsum|"
                         r"YOUR_API_KEY|INSERT_|CHANGEME|<your |dummy_?data|"
                         r"Coming soon|Not implemented yet|TODO: ?(?:before|prior to) "
                         r"(?:launch|release|submit)", limit=8, flags=re.IGNORECASE)
        if hits:
            self.add(WARN, "2.1",
                     "Placeholder content, localhost endpoints or stub text found",
                     "Submissions must be final versions. Placeholder text, empty "
                     "screens, non-functional URLs and unreachable backends are "
                     "rejected under App Completeness. Verify none of these ship in "
                     "the release configuration.", self.ev(hits))

        beta = self.grep(r"\"(?:[^\"]*\b(?:beta|alpha|demo|trial|test(?:ing)? "
                         r"version|preview)\b[^\"]*)\"", limit=4, flags=re.IGNORECASE)
        name = str(self.infoplist_keys.get("CFBundleDisplayName", "")) + " " + \
            str(self.infoplist_keys.get("CFBundleName", ""))
        if re.search(r"\b(beta|alpha|demo|trial|test)\b", name, re.IGNORECASE):
            self.add(BLOCKER, "2.2",
                     "App name marks the build as a beta/demo/trial",
                     "Betas, demos and trial versions belong on TestFlight, not the "
                     "App Store. Remove beta/demo wording from the app name.")
        elif beta:
            self.add(INFO, "2.2", "Beta/demo wording found in UI strings",
                     "Make sure the shipped build is not presented to users as a beta "
                     "or trial.", self.ev(beta))

    def check_encryption_declaration(self):
        if "ITSAppUsesNonExemptEncryption" not in self.infoplist_keys:
            self.add(WARN, "Export compliance",
                     "ITSAppUsesNonExemptEncryption is not declared",
                     "Without this key App Store Connect asks the export-compliance "
                     "question on every upload and can hold the build. Set it "
                     "explicitly (false for apps that only use standard HTTPS/"
                     "platform crypto; true plus documentation otherwise).")

    def check_ats(self):
        ats = self.infoplist_keys.get("NSAppTransportSecurity")
        if isinstance(ats, dict) and ats.get("NSAllowsArbitraryLoads") is True:
            self.add(WARN, "1.6",
                     "App Transport Security is globally disabled",
                     "NSAllowsArbitraryLoads = true allows plaintext HTTP to any host "
                     "and invites a data-security rejection. Scope exceptions to "
                     "specific domains with NSExceptionDomains instead.")

    def check_tracking(self):
        att = self.has(r"ATTrackingManager|requestTrackingAuthorization")
        ad_sdk = self.grep(r"AppsFlyer|Adjust|Branch\.io|BranchSDK|Facebook.*AppEvents|"
                           r"FBSDKCoreKit|Amplitude|Mixpanel|Segment|GoogleMobileAds|"
                           r"AdMob|IronSource|AppLovin|Firebase.*Analytics", limit=8)
        idfa = self.has(r"advertisingIdentifier|ASIdentifierManager")
        if (ad_sdk or idfa) and not att:
            self.add(BLOCKER, "5.1.2(i)",
                     "Advertising/attribution SDK or IDFA present without App Tracking Transparency",
                     "Tracking users across apps or websites requires explicit "
                     "permission via ATTrackingManager.requestTrackingAuthorization "
                     "and an NSUserTrackingUsageDescription string. Apple rejects and "
                     "removes apps that track without it. If these SDKs are configured "
                     "not to track, confirm and document that.", self.ev(ad_sdk))
        if idfa and not att:
            self.add(BLOCKER, "5.1.2(i)", "IDFA accessed without ATT permission",
                     "advertisingIdentifier returns all zeros without ATT consent and "
                     "using it for tracking without consent is a removal-level "
                     "violation.")
        if ad_sdk:
            self.add(INFO, "5.1.2 / Privacy nutrition label",
                     "Third-party data-collecting SDKs detected",
                     "Every one of these must be reflected in the App Privacy answers "
                     "in App Store Connect and in your privacy policy, and each SDK on "
                     "Apple's commonly-used list must ship a signed privacy manifest.",
                     self.ev(ad_sdk))

    def check_ugc(self):
        ugc = self.grep(r"\bpost(?:Comment|Message)\b|sendMessage|uploadPhoto|"
                        r"createPost|chatRoom|comment(?:s)?Collection|feedItem",
                        limit=5, flags=re.IGNORECASE)
        if not ugc:
            return
        missing = []
        if not self.has(r"\breport(?:Content|User|Abuse|Post)\b|flagContent|"
                        r"reportButton", flags=re.IGNORECASE):
            missing.append("a mechanism to report offensive content")
        if not self.has(r"\bblock(?:User|Account)\b|blockedUsers|muteUser",
                        flags=re.IGNORECASE):
            missing.append("the ability to block abusive users")
        if not self.has(r"moderat|profanityFilter|contentFilter|badWords|"
                        r"OpenAI.*moderation|Perspective ?API", flags=re.IGNORECASE):
            missing.append("a filter for objectionable material")
        if missing:
            self.add(BLOCKER, "1.2",
                     "User-generated content without the required safeguards",
                     "Apps with user-generated content or social features must include "
                     "a content filter, a reporting mechanism with timely responses, "
                     "user blocking, and published contact information. Missing: "
                     + "; ".join(missing) + ".", self.ev(ugc))

    def check_ai(self):
        ai = self.grep(r"api\.openai\.com|OpenAI|anthropic|claude-|gemini|"
                       r"generativelanguage\.googleapis|api\.groq|replicate\.com|"
                       r"huggingface|mistral\.ai|deepseek", limit=6)
        if not ai:
            return
        self.add(WARN, "5.1.2(i) / 1.2 / 2.3.6",
                 "Third-party AI service integration detected",
                 "Three obligations follow. (1) You must clearly disclose that personal "
                 "data is shared with third-party AI and obtain explicit permission "
                 "before doing so. (2) Model output is user-facing generated content: "
                 "you need filtering, reporting and blocking. (3) The age rating "
                 "questionnaire must account for how AI/chatbot features affect the "
                 "frequency of sensitive content — under-rating an AI app is an active "
                 "enforcement area.", self.ev(ai))

    def check_kids(self, kids_mode):
        if not kids_mode:
            return
        bad = self.grep(r"GoogleMobileAds|AdMob|Firebase.*Analytics|Mixpanel|"
                        r"Amplitude|AppsFlyer|Adjust|Facebook|advertisingIdentifier",
                        limit=8)
        if bad:
            self.add(BLOCKER, "1.3 / 5.1.4",
                     "Third-party analytics or advertising SDK in a Kids Category app",
                     "Kids Category apps must not send personally identifiable or "
                     "device information to third parties and should not include "
                     "third-party analytics or advertising.", self.ev(bad))
        if not self.has(r"parentalGate|ParentalGate|parent(?:al)?Verif", flags=re.IGNORECASE):
            self.add(BLOCKER, "1.3",
                     "No parental gate implementation found",
                     "Links out of the app, purchasing opportunities and other "
                     "distractions must sit behind a parental gate.")

    def check_vpn(self, vpn_mode):
        if not vpn_mode:
            return
        if not self.has(r"NEVPNManager|NETunnelProviderManager"):
            self.add(BLOCKER, "5.4", "VPN app not using NEVPNManager",
                     "VPN services must use the NEVPNManager API and may only be "
                     "offered by developers enrolled as an organization.")

    def detect_project_type(self):
        """Identify the toolchain so platform-specific traps can be reported."""
        blob = "\n".join(self.dep_manifests.values())
        kinds = []
        if re.search(r'"expo"|expo-modules|app\.json|eas\.json', blob) or \
                any("app.json" in r or "eas.json" in r for r in self.dep_manifests):
            kinds.append("Expo")
        if re.search(r'"react-native"', blob):
            kinds.append("React Native")
        if re.search(r"^\s*flutter:", blob, re.MULTILINE) or "Flutter" in blob:
            kinds.append("Flutter")
        if re.search(r'"@capacitor/core"|capacitor\.config', blob):
            kinds.append("Capacitor")
        if re.search(r'"cordova', blob):
            kinds.append("Cordova")
        if self.pbxproj and not kinds:
            kinds.append("native Xcode")
        self.project_types = kinds
        if not kinds:
            return
        if {"Capacitor", "Cordova"} & set(kinds):
            self.add(WARN, "4.2",
                     f"{' / '.join(kinds)} project — elevated minimum-functionality risk",
                     "Web-shell toolchains are the most common source of 4.2 "
                     "rejections. The app needs native capability a mobile website "
                     "cannot provide: offline use, widgets, Live Activities, "
                     "Shortcuts/App Intents, share extension, or device sensors. "
                     "Confirm at least one before submitting.")
        if {"Expo", "React Native", "Flutter"} & set(kinds):
            self.add(INFO, "5.1.1(ii) / ITMS-91053",
                     f"{' / '.join(kinds)} project — check generated Info.plist and manifests",
                     "Purpose strings and PrivacyInfo.xcprivacy are generated from "
                     "config (app.json/app.config, Podfile, plugin defaults), not "
                     "hand-written. Verify the built .app actually contains them, and "
                     "that every plugin ships its own signed privacy manifest.")

    def check_webview_only(self):
        wv = self.grep(r"WKWebView|SFSafariViewController|InAppWebView|"
                       r"react-native-webview|webview_flutter", limit=8)
        if not wv:
            return
        native_signals = 0
        for pattern in (r"WidgetKit|@main\s+struct.*Widget|TimelineProvider",
                        r"ActivityKit|Live ?Activit",
                        r"AppIntent|INIntent|SiriKit|Shortcut",
                        r"CoreLocation|CLLocationManager",
                        r"AVCaptureDevice|UIImagePickerController|PhotosPicker",
                        r"HealthKit|HKHealthStore",
                        r"CoreData|SwiftData|Realm|sqlite|offline",
                        r"UNUserNotificationCenter|PushKit",
                        r"CoreBluetooth|NFCTagReaderSession|ARKit|CoreMotion",
                        r"ShareExtension|NSExtension"):
            if self.has(pattern, flags=re.IGNORECASE):
                native_signals += 1
        # A shell with a web view and almost no native surface reads as 4.2.
        if native_signals <= 1:
            self.add(BLOCKER, "4.2",
                     "App looks like a web view with little native functionality",
                     "Apple rejects apps that are repackaged websites, content "
                     "aggregators, or link collections. Only "
                     f"{native_signals} native capability signal(s) were found "
                     "alongside the web view. Add features a mobile browser cannot "
                     "deliver — offline access, widgets, Live Activities, Shortcuts, "
                     "notifications tied to real events, or device sensors — and name "
                     "them in the review notes.", self.ev(wv))

    def check_login_wall(self):
        """5.1.1(v): don't force a login when account features aren't core."""
        gate = self.grep(r"isLoggedIn\s*\?|requireAuth|AuthGate|"
                         r"if\s+!?\s*(?:user|session|token|isAuthenticated)\b.{0,40}"
                         r"(?:LoginView|SignInView|navigate\(.{0,20}login)",
                         limit=4, flags=re.IGNORECASE)
        if not gate:
            return
        guest = self.has(r"guest|skipSignIn|continueWithout|browseAsGuest|"
                         r"anonymous(?:Sign|Auth)|Skip for now|maybe ?later",
                         flags=re.IGNORECASE)
        if not guest:
            self.add(WARN, "5.1.1(v)",
                     "App may require an account before any functionality is usable",
                     "If the app does not include significant account-based features, "
                     "people must be able to use it without a login. A hard login wall "
                     "on launch is a frequent rejection and also blocks App Review if "
                     "the demo account fails. Add a guest or skip path, or be ready to "
                     "justify why accounts are core in the review notes.",
                     self.ev(gate))

    def check_ai_consent(self):
        ai = self.grep(r"api\.openai\.com|anthropic\.com|api\.groq|replicate\.com|"
                       r"generativelanguage\.googleapis|mistral\.ai|deepseek|"
                       r"huggingface\.co", limit=6)
        if not ai:
            return
        consent = self.has(r"aiConsent|dataSharingConsent|consentTo(?:AI|Sharing)|"
                           r"hasAcceptedAI|third[- ]party AI|shared with (?:OpenAI|"
                           r"Anthropic|Google)", flags=re.IGNORECASE)
        if not consent:
            self.add(BLOCKER, "5.1.2(i)",
                     "Third-party AI called with no explicit user consent gate found",
                     "Apple requires clear disclosure that personal data is shared "
                     "with third-party AI, and explicit permission before it happens. "
                     "The consent screen must name the provider, state concretely what "
                     "is sent and why, require an affirmative tap, appear before the "
                     "first API call, and be revocable in settings. Burying it in the "
                     "privacy policy or terms does not satisfy this.", self.ev(ai))

    def check_remote_gating(self):
        hits = self.grep(r"remoteConfig|featureFlag|LaunchDarkly|killSwitch|"
                         r"isReviewMode|appStoreReview|reviewerMode|isUnderReview|"
                         r"hideForReview", limit=6, flags=re.IGNORECASE)
        if not hits:
            return
        severe = self.grep(r"isReviewMode|appStoreReview|reviewerMode|isUnderReview|"
                           r"hideForReview|killSwitch", limit=4, flags=re.IGNORECASE)
        if severe:
            self.add(BLOCKER, "2.3.1",
                     "Code appears to detect or special-case App Review",
                     "Showing App Review a different app than users get is treated as "
                     "fraud and risks removal of the app and termination of the "
                     "developer account. Remove this before submitting. There is no "
                     "safe version of this pattern.", self.ev(severe))
        else:
            self.add(WARN, "2.3.1 / 2.5.2",
                     "Remote configuration or feature flags detected",
                     "Flags are fine for rollout, but they must not hide functionality "
                     "from App Review or introduce features after approval. Ensure the "
                     "reviewer sees the same app users do, and document any flagged "
                     "feature in the review notes.", self.ev(hits))

    def check_restore_purchases(self):
        if not self.has(r"StoreKit|SKProduct|Product\.products|RevenueCat"):
            return
        if not self.has(r"restorePurchases|AppStore\.sync|restoreCompletedTransactions|"
                        r"Restore Purchases", flags=re.IGNORECASE):
            self.add(BLOCKER, "3.1.1",
                     "In-app purchases with no restore mechanism found",
                     "Apps must provide a way to restore previously purchased "
                     "restorable in-app purchases. A visible 'Restore Purchases' "
                     "control on the paywall is what reviewers look for.")

    def check_secrets(self):
        hits = self.grep(r"(?:sk-[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_\-]{30,}|"
                         r"AKIA[0-9A-Z]{12,}|xox[baprs]-[0-9A-Za-z-]{10,}|"
                         r"(?:api[_-]?key|secret|password|token)\s*[:=]\s*"
                         r"[\"'][A-Za-z0-9_\-]{16,}[\"'])",
                         limit=6, flags=re.IGNORECASE)
        if hits:
            self.add(BLOCKER, "1.6 / 5.1.1",
                     "Possible hardcoded secret or API key in the app bundle",
                     "Anything in the binary is extractable. Beyond the security "
                     "exposure, a leaked third-party key that enables abuse is a data "
                     "security problem under 1.6. Move secrets server-side and proxy "
                     "the calls.", self.ev(hits))

    def check_collected_data_types(self):
        manifests = {r: d for r, d in self.plists.items() if r.endswith(".xcprivacy")}
        if not manifests:
            return
        collects = self.has(r"Analytics|Amplitude|Mixpanel|Segment|Sentry|"
                            r"Crashlytics|AppsFlyer|Adjust|GoogleMobileAds")
        declared = any((d.get("NSPrivacyCollectedDataTypes") or [])
                       for d in manifests.values())
        if collects and not declared:
            self.add(WARN, "5.1.2 / App Privacy",
                     "Data-collecting SDKs present but NSPrivacyCollectedDataTypes is empty",
                     "Xcode merges bundled manifests into the privacy report you use to "
                     "answer the App Privacy questionnaire. An empty collected-data "
                     "array while analytics or crash SDKs are linked usually means the "
                     "report — and therefore your nutrition label — will be wrong.")

    def check_misc(self):
        if self.has(r"exit\(0\)|abort\(\)|fatalError\(\"[^\"]*quit"):
            self.add(WARN, "2.1",
                     "App may terminate itself programmatically",
                     "Quitting on its own reads as a crash to App Review.")
        hits = self.grep(r"Rate ?(?:us|this app).{0,40}(?:unlock|continue|reward)|"
                         r"(?:unlock|reward).{0,40}rate ?(?:us|this app)",
                         limit=3, flags=re.IGNORECASE)
        if hits:
            self.add(BLOCKER, "3.2.2(x)",
                     "Functionality appears gated behind rating the app",
                     "Apps must not force users to rate or review the app to access "
                     "content or functionality.", self.ev(hits))
        if self.has(r"SKStoreReviewController|requestReview"):
            custom = self.grep(r"(?:custom|own).{0,20}review ?(?:prompt|alert)|"
                               r"UIAlertController.{0,80}(?:rate|review) (?:us|this app)",
                               limit=3, flags=re.IGNORECASE)
            if custom:
                self.add(WARN, "5.6.1", "Possible custom review prompt",
                         "Only the provided review API may be used to prompt for "
                         "ratings; custom prompts are disallowed.", self.ev(custom))
        hits = self.grep(r"\b(?:on |for |get it on )?Android\b|Google Play|Play Store",
                         limit=4)
        if hits:
            self.add(WARN, "2.3.10",
                     "References to another mobile platform found",
                     "Do not include names, icons or imagery of other mobile platforms "
                     "or app marketplaces in the app or its metadata.", self.ev(hits))
        push_gate = self.grep(r"(?:must|require).{0,40}(?:enable|allow) "
                              r"(?:notifications|push)|notifications? (?:are )?required",
                              limit=3, flags=re.IGNORECASE)
        if push_gate:
            self.add(WARN, "4.5.4 / 5.1.2(i)",
                     "App may require push notifications to function",
                     "Push Notifications must not be required for the app to work, and "
                     "you may not gate functionality on enabling system features.",
                     self.ev(push_gate))
        if self.has(r"mining|CryptoNight|randomx|stratum\+tcp"):
            self.add(WARN, "2.4.2 / 3.1.5(ii)",
                     "Possible on-device cryptocurrency mining",
                     "On-device mining is prohibited; processing must happen off "
                     "device.")
        priv = self.has(r"privacy ?policy|privacyPolicy|PrivacyPolicyURL",
                        flags=re.IGNORECASE)
        if not priv:
            self.add(WARN, "5.1.1(i)",
                     "No in-app link to a privacy policy found",
                     "Every app must link to its privacy policy both in App Store "
                     "Connect metadata and inside the app in an easily accessible "
                     "place.")

    def run(self, kids_mode=False, vpn_mode=False):
        self.load()
        if not self.sources and not self.pbxproj:
            print(f"No source files found under {self.root}", file=sys.stderr)
            return 2
        self.detect_project_type()
        self.check_purpose_strings()
        self.check_privacy_manifest()
        self.check_collected_data_types()
        self.check_listed_sdks()
        self.check_bitcode()
        self.check_account_deletion()
        self.check_siwa_revocation()
        self.check_login_equivalency()
        self.check_login_wall()
        self.check_payments()
        self.check_restore_purchases()
        self.check_webview_only()
        self.check_remote_gating()
        self.check_secrets()
        self.check_deprecated_and_private_api()
        self.check_background_modes()
        self.check_placeholders_and_completeness()
        self.check_encryption_declaration()
        self.check_ats()
        self.check_tracking()
        self.check_ugc()
        self.check_ai()
        self.check_ai_consent()
        self.check_kids(kids_mode)
        self.check_vpn(vpn_mode)
        self.check_misc()
        return 0


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("path", nargs="?", default=".")
    ap.add_argument("--json", action="store_true", help="machine-readable output")
    ap.add_argument("--kids", action="store_true",
                    help="apply Kids Category rules (1.3, 5.1.4)")
    ap.add_argument("--vpn", action="store_true", help="apply VPN rules (5.4)")
    args = ap.parse_args()

    root = os.path.abspath(args.path)
    if not os.path.isdir(root):
        print(f"Not a directory: {root}", file=sys.stderr)
        return 2

    audit = Audit(root)
    rc = audit.run(kids_mode=args.kids, vpn_mode=args.vpn)
    if rc == 2:
        return 2

    by_sev = defaultdict(list)
    for f in audit.findings:
        by_sev[f["severity"]].append(f)

    n_block, n_warn = len(by_sev[BLOCKER]), len(by_sev[WARN])
    if n_block:
        verdict = ("NOT READY — resolve every blocker before submitting. "
                   "Submitting now risks a rejection that slows future reviews.")
    elif n_warn:
        verdict = ("CONDITIONAL — no blockers, but each warning must be fixed or "
                   "explicitly justified in writing before you submit.")
    else:
        verdict = ("CLEAR on static checks — necessary, not sufficient. The "
                   "judgment-based guidelines (2.1 completeness, 4.2 minimum "
                   "functionality, 4.3 spam, 2.3 metadata accuracy) cannot be "
                   "detected statically and are where most rejections happen.")

    if args.json:
        print(json.dumps({
            "root": root,
            "project_types": audit.project_types,
            "counts": {"blocker": n_block, "warn": n_warn,
                       "info": len(by_sev[INFO])},
            "verdict": verdict,
            "findings": audit.findings,
        }, indent=2))
    else:
        print(f"App Store preflight audit — {root}")
        kind = " / ".join(audit.project_types) or "unknown"
        print(f"Project type: {kind}")
        print(f"Scanned {len(audit.sources)} source files, "
              f"{len(audit.plists)} plists\n")
        for sev in (BLOCKER, WARN, INFO):
            items = by_sev.get(sev, [])
            if not items:
                continue
            print(f"{'=' * 70}\n{sev} ({len(items)})\n{'=' * 70}")
            for f in items:
                print(f"\n[{f['guideline']}] {f['title']}")
                print(f"  {f['detail']}")
                for e in f["evidence"][:6]:
                    print(f"    - {e}")
            print()
        if not audit.findings:
            print("No mechanically detectable rejection risks found.")
        print(f"Summary: {n_block} blockers, {n_warn} warnings, "
              f"{len(by_sev[INFO])} notes")
        print(f"\nVERDICT: {verdict}")
        print("\nStill required by hand: reviewer-simulation.md (guideline 2.1, "
              "the largest single cause of unresolved issues), the metadata and "
              "App Privacy sections of submission-checklist.md, and — for a first "
              "submission — design-gate.md for 4.2 and 4.3.")

    return 1 if by_sev[BLOCKER] else 0


if __name__ == "__main__":
    sys.exit(main())
