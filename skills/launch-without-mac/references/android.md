# Android

Android needs no Mac. There are three ways. All use the same upload key.

| | On this computer | On Codemagic | On GitHub Actions |
|---|---|---|---|
| Good when | Android Studio or the Android SDK is here | Nothing is installed here | Nothing is installed here |
| Costs | Nothing | Mac minutes | Little: Linux costs a tenth of a Mac |
| State | Shipped a real app this way | Built and signed the demo app, about 10 minutes | Built and signed the demo app, 6 minutes |

## 1. Signing
```
node S/prepare.mjs --android-signing              (Flutter; other app types need no change)
node S/keys.mjs android --slug my_app
```
The first bundle decides which key Google expects from then on. Back up `~/app-signing/`.

`--android-signing` says the file is not the usual one? Do it by hand in `android/app/build.gradle(.kts)`: load `android/key.properties` if it exists, make a `release` signing config from `storeFile`, `storePassword`, `keyAlias`, `keyPassword`, and use it in `buildTypes.release` when the file is there.

## 2. Create the app in Play Console (person, or Chrome)
play.google.com/console > **Create app**: name, language, app or game, free or paid. The declarations are the person's to accept.

Before the first real build: `node S/ready.mjs`, and the checks in `checks.md`.

## 3a. Build on this computer
```
flutter build appbundle --release --build-number=<a number>
```
Result: `build/app/outputs/bundle/release/app-release.aab`. The number must be higher each time. The build services count every 10 seconds since 1 January 2025 (over six million), so once they built one, take a higher number here. Use the same `--dart-define` values as for iPhone.

## 3b. Build on Codemagic or GitHub
Run `prepare.mjs` with `--android` added (and `--force`), commit, push.
- Auto: `codemagic.mjs setup ... --android` and `github.mjs setup ... --android --slug my_app`, then `build.mjs android-release`.
- Manual, GitHub: `github.md`.
- Manual, Codemagic: Codemagic > Settings > **Code signing identities** > **Android keystores** > choose `my_app-upload.jks`. Passwords and alias are in `my_app-upload-key.properties`. Reference name: `my_app_keystore`.

The finished app is downloaded to `.launch/android/`, and `aab.mjs` looks into it for what Google Play refuses. Building by hand? `node S/aab.mjs <file.aab>` does the same.

An `.aab` is only for Google Play: it cannot be opened on a phone. To hold the app before that, use Play's Internal testing (below), or build an APK on a computer with Android Studio ("Good to know"). Tell the person. `.launch/android/` holds the latest build only.

## 4. Upload
**First time, by hand.** Play Console > the app > Test and release > Testing > **Internal testing** > Create new release > upload the `.aab` > save. Accept Play App Signing. Then Testers: add an email list, open the link on an Android phone.

**After that, by script (optional).** This needs a Google service account:
1. console.cloud.google.com: make a project > switch on **Google Play Android Developer API**.
2. IAM & Admin > Service Accounts > create one > Keys > Add key > JSON. Keep the file in `~/app-signing/`.
3. Play Console > **Users and permissions** > Invite new users > the service account's email > this app only > the release permissions for testing tracks. No admin.
```
node S/play.mjs --package com.yourname.app --aab <file> --key <service-account.json> --track internal
```
It uploads a draft. The person presses the last button in Play Console. From a build service: `prepare.mjs --play internal`, and `setup ... --play <json>` with `codemagic.mjs` and `github.mjs`.

## 5. The 12 testers rule
Personal Play accounts made after 13 November 2023 need a **closed test with at least 12 testers who stay in for 14 days in a row** before the app can go public. Internal testing does not count. Start it early: it is usually the longest wait. Closed testing is the track called `alpha`.

## Good to know
- **Google sign-in** works in your own build but fails in the store version until you add Google's signing key: Play Console > App integrity > App signing > SHA-1, then a second Android client in Google Cloud.
- New apps and updates must target API level 36 (since 31 August 2026).
- A phone test without the store: `flutter build apk --release` and open the file on the phone.
