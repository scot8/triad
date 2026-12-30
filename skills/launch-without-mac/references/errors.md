# When something goes wrong

`scripts/explain.mjs` reads this file: it looks for each **Match** in a build log and prints the entry.
"Seen" means it happened while shipping a real app with this setup. "Expected" means it comes from the docs or common experience.

## The name of the Apple key does not match
Match: `App Store Connect integration ".*" does not exist`
Seen. The build stops at once and uses no minutes.
Fix: in Codemagic open Settings > Integrations > Developer Portal. The key name there must be exactly the `app_store_connect:` name in codemagic.yaml, like `myapp_asc`. Or skip that form: `prepare.mjs --api --force`, then `codemagic.mjs setup`.

## Codemagic has no private key for the certificate
Match: `Cannot save Signing Certificates without certificate private key`
Seen. The signing step looks green, then "Build ipa" fails because there is no certificate.
Fix: save the key as secret `CERTIFICATE_PRIVATE_KEY` in the group `<app>_signing`: `codemagic.mjs setup`, or on the website with `keys.mjs copy ios`. Check that codemagic.yaml lists that group and has `--certificate-key @env:CERTIFICATE_PRIVATE_KEY`.

## No signing certificate found
Match: `No (valid )?(code signing|signing) certificate|No signing certificate|requires a provisioning profile|No profiles for`
Seen. The signing step before it did not deliver.
Fix: open the log of "Set up code signing", not only this one. Usually `CERTIFICATE_PRIVATE_KEY` is missing, or it was pasted without its BEGIN and END lines.

## Variable groups are in the wrong place
Match: `groups.*(extra fields|not permitted|unexpected|Additional properties)|(extra fields|not permitted|unexpected).*groups`
Seen. Codemagic refuses the whole file.
Fix: `groups:` goes inside `environment:`, not next to it.

## The iOS minimum is too old
Match: `deployment target.*(is set to|supported deployment target)|IPHONEOS_DEPLOYMENT_TARGET.*(range|supported)|higher minimum deployment target`
Seen. Codemagic's newest Xcode refused iOS 13 and accepted 15.
Fix: `node scripts/prepare.mjs --ios-min 15.0`. If plug-ins still complain and there is no ios/Podfile, copy `assets/Podfile.flutter` to `ios/Podfile`. Commit, push, build again.

## Flutter notices stop the build
Match: `deprecated_member_use|issues? found\. \(ran in`
Seen. A newer Flutter on the build machine brought new notices.
Fix: pin the exact Flutter version you use on your computer in codemagic.yaml, and keep `--no-fatal-infos`.

## Outside testers need extra details
Match: `beta (app )?(review|localization|feedback)|Beta App Review|betaAppReviewDetail`
Seen. The upload itself worked. Only the step for outside testers failed.
Fix: keep `submit_to_testflight: false`. Your own team can install without that review. For outside testers, fill in TestFlight > Test Information first.

## The build number was used before
Match: `bundle version must be higher|previously uploaded version|ENTITY_ERROR\.ATTRIBUTE\.INVALID\.DUPLICATE|state of the relationship 'buildUpload'|Version code \d+ has already been used`
Seen when two builds of one app started within the same minute and got the same number. Apple and Google want a higher number each time.
Fix: build once more, one at a time. Still refused? `node scripts/apple.mjs check --bundle-id <id>` shows the newest one. Then `prepare.mjs --force --offset <that number>`, with the same options as before.

## Too many Apple certificates
Match: `already have a current .*[Dd]istribution certificate|Choose a certificate to revoke|maximum number of certificates|pending certificate request`
Seen, on GitHub Actions with Xcode's automatic signing: every build got a new Mac and made a new certificate, until Apple's limit was reached.
Fix: use the build files from this skill. They reuse one certificate, made from one `ios_certificate_key.pem`, for every app and on both services. If it is lost, the person removes an old certificate at developer.apple.com > Certificates. Apps in the store keep working, but anything still using that certificate to build stops, so ask first.

## The Apple key may not do this
Match: `FORBIDDEN_ERROR|This request is forbidden for security reasons|does not allow this request`
Expected.
Fix: the key's role is too low. The setup this is based on uses an Admin key. A key's role cannot be changed, so make a new key.

## Apple is waiting for a yes to an agreement
Match: `required agreement is missing or has expired|agreement.*(missing|expired|accept)`
Expected.
Fix: the account holder signs in to developer.apple.com and App Store Connect > Business, and accepts what is waiting.

## The app has no icon, or a see-through one
Match: `Missing required icon file|ITMS-90022|ITMS-90023|ITMS-90704|ITMS-90717|icon.*(alpha channel|transparent)`
Seen with a new React Native app: its template has no icon. The app builds, and Apple refuses the upload.
Fix: a PNG of 1024x1024 without see-through parts, then `prepare.mjs --icon <picture>`. Flutter: the flutter_launcher_icons package. Expo: `icon` in app.json. `check.mjs` finds this before a build.

## The wrong Java for Android
Match: `invalid source release: ?\d+|Unsupported class file major version|requires Java \d+`
Seen with Capacitor 9: it needs Java 21, and the build used 17.
Fix: run `prepare.mjs` again with `--force`. It reads the right Java from the android folder.

## The app's packages want a newer Node
Match: `requires NodeJS|EBADENGINE|The engine "node" is incompatible`
Seen with Capacitor 9, which needs Node 24.
Fix: install the newest Node on this computer (nodejs.org), `npm install`, then `prepare.mjs` again with `--force`. It puts the right Node in the build files.

## A permission text is missing
Match: `ITMS-90683|Missing [Pp]urpose [Ss]tring`
Expected. Apple mails this after the upload.
Fix: add the named key to ios/Runner/Info.plist with a sentence saying why the app needs it.

## A capability is not switched on
Match: `doesn't (include|support) the .*(entitlement|capability)|does not (include|support) the .*(entitlement|capability)`
Expected. The app asks for something, such as Sign in with Apple, that is off for its App ID.
Fix: developer.apple.com > Identifiers > the app > tick it > Save. Then build again: `--create` makes a new profile.

## Only a warning: built with Xcode 26
Match: `ITMS-90725|SDK version issue|must be built with the iOS`
Seen, as a mail from Apple after a build on GitHub: "must be built with the iOS 27 SDK starting April 2027". Until then it is only a warning and the build works in TestFlight.
Fix: Codemagic already uses the newest Xcode (`xcode: latest`). For GitHub run `prepare.mjs` again with `--force --mac xcode-27` and the same options as before. From March 2027 on it chooses that by itself. Until GitHub has more of those Macs, a build there may find none; `build.mjs` then goes on with Codemagic.

## Pods do not fit together
Match: `CocoaPods could not find compatible versions|out-of-date source repos`
Expected.
Fix: raise the iOS minimum if the log names one. Otherwise delete ios/Podfile.lock, commit, push, build again.

## A file is missing on the build machine
Match: `No file or variants found for asset|google-services\.json is missing|GoogleService-Info\.plist|Error when reading '.*firebase_options\.dart'`
Expected. The file is on this computer but git leaves it out.
Fix: Firebase's app files are not secret passwords, so they can be committed to a private repository. For a real secret such as `.env`: save it as a secret variable in Codemagic and write the file in a script step before "Get packages". Anything packed inside an app can be read by whoever installs it, so real server keys do not belong there.

## Android is signed with the wrong key
Match: `signed in debug mode|signed with the wrong key|not signed with the upload certificate`
Expected.
Fix: see references/android.md, "Signing". The first bundle decides which key Google expects from then on.

## Google Play wants a draft
Match: `Only releases with status draft may be created on draft app`
Expected. The app has not been through its first review.
Fix: keep `submit_as_draft: true` and finish the release in Play Console.

## Google Play does not know this app
Match: `Package not found: |applicationNotFound`
Expected.
Fix: create the app in Play Console first. If it still fails, upload the very first .aab by hand: Codemagic's docs ask for that.

## The Google key has no access
Match: `The caller does not have permission|Google Play Android Developer API has not been used|androidpublisher.*disabled`
Expected.
Fix: invite the service account's email in Play Console > Users and permissions, for this app, with release rights. Switch on "Google Play Android Developer API" in Google Cloud.

## Google Play refuses an old billing library
Match: `Google Play Billing Library|Billing Library version`
Seen. A payment plug-in brought an old version.
Fix: update the payment plug-in. If nothing is sold on Android yet, leave the plug-in out of the Android build.

## The app aims at an old Android
Match: `must target at least API level|targets? API level \d+`
Expected. Since 31 August 2026 Google wants API level 36. `check.mjs` and `aab.mjs` say it before the upload.
Fix: set `targetSdk` in android/app/build.gradle(.kts), or update Flutter.

## Libraries do not fit phones with 16 KB memory pages
Match: `16 ?KB (memory )?page|16 KB native library alignment`
Expected. From 1 February 2027 Google Play stops updates because of this. `aab.mjs` names the library.
Fix: update the plug-in that brings it, or the framework. Your own C or C++ code: build it with a newer NDK.

## The build takes too long
Match: `exceeded maximum build duration|[Bb]uild timed out`
Expected.
Fix: raise `max_build_duration`. Check first that no step is waiting for an answer.

## This version is already in the store
Match: `Invalid Pre-Release Train|train version .* is closed|CFBundleShortVersionString.*must contain a higher version`
Seen. The app was built and signed well. Apple only refuses more builds of a version that is already approved.
Fix: raise the version people see (Flutter: `version:` in pubspec.yaml, 1.1.0 to 1.1.1). Commit, push, build again.

## The Apple key was damaged on the way
Match: `invalidPEMDocument|Invalid authentication key credential|Could not (deserialize|parse) .*key`
Seen, after pasting the key into a website by hand.
Fix: let the script save it from the file: `github.mjs setup ... --replace`. In Codemagic, delete the variable on the website, then `codemagic.mjs setup`.

## GitHub refuses the build file
Match: `refusing to allow an? .*(OAuth App|Personal Access Token|integration).*workflow`
Seen, on the first push of `.github/workflows/launch.yml`.
Fix: **person** runs `gh auth refresh -h github.com -s workflow` and approves in the browser. Then push again.

## GitHub does not know the workflow
Match: `could not find any workflows named|does not have 'workflow_dispatch' trigger|HTTP 404.*workflows/launch\.yml`
Expected.
Fix: `.github/workflows/launch.yml` must be on the main branch on GitHub. Push it there once.

## GitHub had no free Mac
Match: `not acquired by Runner`
Seen: the build waited about 15 minutes and ended without running one step. It says nothing about your app.
Fix: `build.mjs` goes on with Codemagic by itself. With GitHub only: start it again later.

## The free time on GitHub is used up
Match: `spending limit needs to be increased|recent account payments have failed`
Expected.
Fix: `build.mjs` goes on with Codemagic by itself. The date the free time comes back is under GitHub Settings > Billing. Paying for more is the person's decision.

## The free file space on GitHub is full
Match: `Artifact storage quota has been hit`
Expected. Free accounts have 500 MB for the files of all repositories together. The app itself still goes to the store.
Fix: delete old files on the repository's Actions page (open a run, bin icon next to the file).

## The app did not pass the try-out on the simulator
Match: `^\[FAIL\] (?!environment|iOS \d)`
Expected. The build itself is fine: `ios-try` found what Apple's reviewer would find.
It was tried twice, so it is not a one-time problem of the simulator.
Fix: read the line after `[FAIL]` and look at the pictures in `.launch/review`; `app-output.txt` and `simulator-log.txt` there show what the app wrote before it stopped. A crash at the start is usually a missing permission text, a missing build-time value (`--define`), or a plug-in that is not set up. "purpose strings": write in Info.plist, in one full sentence, why the app needs that permission.

## The app closes on one iOS version only
Match: `^\[FAIL\] iOS (?!27)\d+`
Expected. It opens on the others, so the app uses something this version does not have, or handles in another way.
Fix: read the lines after "why". An older iOS: a function that came later needs a check around it (`if #available`), or raise the iOS minimum of the app after asking the person. Then run `ios-versions` again.

## The simulator did not start
Match: `^\[FAIL\] environment|CoreSimulatorService connection became invalid|Unable to boot device`
Expected. The cloud Mac had a problem, not the app.
Fix: start `ios-try` again, or on the other service with `--on`.

## A library has no part for the simulator
Match: `building for 'iOS-simulator', but linking in|building for iOS Simulator, but linking in`
Expected. An older library only works on real phones, so the try-out cannot be built. The build for TestFlight can still be fine.
Fix: update that library. No newer one? Try the app on a real phone from TestFlight before review, and let the person decide about `ready.mjs skip tryout-ios`.

## Windows held a build file
Match: `being used by another process|FileSystemException: .*: Access is denied|Unable to delete (file|directory)`
Seen on Windows, in a build on this computer. A virus scanner, an editor or a second build had the file open. The app is fine.
Fix: build again. `try.mjs` does that by itself. It keeps coming back: stop other builds of this app, then delete the project's `build` folder.

## Codemagic has a long queue
Match: `Codemagic had no free Mac for`
Seen: many people share the free Macs, so a build can stand in line. It uses no minutes there and says nothing about your app.
Fix: `build.mjs` goes on with GitHub after 20 minutes, if that is set up. With Codemagic only: wait, or set up GitHub too.

## Xcode 27 and an older Flutter, on the simulator
Match: `does not contain architectures "?arm64 x86_64`
Seen on Codemagic with Flutter 3.35. The app is fine. Xcode 27 no longer lets Flutter check two kinds of Mac at once; Flutter 3.44.8 and newer can handle it.
Fix: run `prepare.mjs` again with `--force` and the same options: the build file then builds for one kind only (`FLUTTER_XCODE_ARCHS=arm64`). Commit, push, build again.

## Apple's upload tool did not start
Match: `altool executable is not present on system|Defaults\.properties.*couldn.t be opened`
Seen once on GitHub's Xcode 27 Mac. The app was built and signed well; the same tool worked minutes later on the same kind of Mac.
Fix: start the build again. An older build file? Run `prepare.mjs` again with `--force` and the same options first: the newer one waits until the tool answers.

## The app closes at once on iOS 27
Match: `cold launch \(fresh install\): app exited|UIScene.*(required|life ?cycle)|NoSceneLifecycleAdoption|^\[FAIL\] iOS 27`
Seen with Flutter 3.35 on Codemagic. The build and the upload are green, and it opens on older iPhones. On iOS 27 it closes at the start. Apple's Xcode 27 only opens apps with the new start-up ("UIScene").
Fix now: run `prepare.mjs` again with `--force` and the same options. It sees the old start-up and uses Xcode 26.6 on both services. Apple takes that until April 2027.
Fix for good: Flutter 3.41 or newer adds the new start-up by itself when `AppDelegate.swift` was never changed; otherwise follow docs.flutter.dev, "UIScene adoption". React Native, Expo and Capacitor: update, and take over the new `SceneDelegate` of their template. Then test push messages, links into the app and sign-in, because they arrive in another place.
