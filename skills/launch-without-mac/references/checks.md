# Checks before a build goes out

The goal: one build is enough. An app that crashes or gets refused costs a day; these checks cost minutes. Before the first build, ask which of the four parts they want and wait (`SKILL.md`, "The first question"), then save it with `ready.mjs choose`. Before every later build, `ready.mjs status` says what was checked, when, and what never was. `build.mjs ios-testflight` and `android-release` do not start until those are done for the code as it is now.

Picked testing too? Do that first (`testing.md`). Then start with `node S/ready.mjs`. It runs the automatic checks and lists what is open. `C` below is this skill's `checks` folder.

| Check | How | Record it |
|---|---|---|
| Always, automatic: project, code analysis, tests, store scan | `ready.mjs` does it | by itself |
| `security` (part 1) | `C/security-audit` | `ready.mjs done security --note "..."` |
| `store` (part 3) | The three store skills | `ready.mjs done store --note "..."` |
| `tryout-ios` (part 2) | `build.mjs ios-try`, then look at the pictures | `ready.mjs done tryout-ios --note "..."` |
| `tryout-android` (part 2) | `try.mjs android`, look at the pictures, use the app | `ready.mjs done tryout-android --note "..."` |

**The loop:** check, fix, commit, check the fix, until nothing is open. Then record it. Record only what you really did, and write in the note what was not covered. Do not record a check to get past the gate: the person relies on it.

**First build:** the whole app. **Later builds:** show all four parts again (`SKILL.md`, "Before every later build"), `ready.mjs choose` what they pick, then `ready.mjs next changed` (or `all`). With `changed`, `ready.mjs` lists the files that changed since the last check, also the ones from a build without checks. Check those and what uses them. A big change (sign-in, payments, a new server, a new kind of data) needs the whole check again: say so when you ask.

**The person wants to skip one?** Say in one line what could go wrong. Their decision: `ready.mjs skip <check> --reason "..."`. It counts for this code only. Do not suggest it yourself.

Talk to them in short lines: "Checking the app before it goes out. Security: 2 problems, both fixed." Not the whole report.

## Tests
`ready.mjs` says there are none? Write a few for the main things the app does, plus: no internet, empty lists, wrong input. These run again before every build, so what works now cannot break without anybody seeing it.

## Security
Read `C/security-audit/GUIDE.md` and follow it.
- First release: full audit. It covers the app **and its server**, if that code is here: that is where the serious problems usually are.
- **Match the size to the app.** No sign-in, no server, no stored personal data and nothing sent over the internet? Then use guidance mode: read all of the app's code, its permissions, its links into the app, its packages and its build files, and stop there. A full audit of such an app burns tokens and finds nothing. Anything with accounts, a server or payments gets the full audit.
- Later: guidance mode, on the changed files.
- It wants a closed sandbox before it runs any of the app's code. None here? Then only read the code. Do not run it outside one.
- No sub-agents? Do the areas one after another yourself.
- Its reports list weak spots. Keep them outside the project (its default folder is), and never commit or publish them.
- Nothing confirmed of medium or higher may stay open. Tell the person about the low ones.

## Store rules
Three skills, because each finds other things. Read them in this order and make **one** list without doubles:
1. `C/never-reject/GUIDE.md`: first `python C/never-reject/scripts/fetch_latest_policies.py`, for Apple's rules of today. Then go through `.launch/store-scan.txt`. For each line: a real problem, or a false alarm and why.
2. `C/app-store-preflight-skills/GUIDE.md`: `all_apps.md`, plus the list for this kind of app. It mentions a program called `asc`; without it, read the texts in App Store Connect.
3. `C/apple-appstore-reviewer/GUIDE.md`: read the app once more like Apple's reviewer.

Fix what is in the code. What only the person can do (privacy answers, test account, pictures) goes on a short list for `release.md`. Keep the list in `.launch/store-review.md`; git leaves that out.

Android only? The security, privacy, permission and account-deletion parts count for Google too. Skip what is only about Apple, and check Google's current policy pages for the rest.

## Try-out on iPhone
```
node S/build.mjs ios-try
```
A cloud Mac opens the app on an iPhone and an iPad simulator: fresh install, every permission refused, dark mode, largest text, second start, crash reports. It needs no Apple key. The result lands in `.launch/review/`.

- Read `report.txt`, and **look at every picture**. A white screen, cut-off text or a test text counts as failed, even if the report says pass. The template's own demo screen or icon is the exception on a first trial: tell the person it is refused by the store, and name it in the note.
- Warnings about `PrivacyInfo.xcprivacy` or a package's privacy manifest belong to the store check. Not picked? Say in one line that Apple may write about them, and offer it.
- **Old and new iPhones:** `node S/build.mjs ios-versions` opens the app on iOS 18, 26 and 27. `[FAIL] iOS 27` with `NoSceneLifecycleAdoption` under "why": see "The app closes at once" in `errors.md`.
- **Which iOS was it?** The last line of the report says it. In December 2026 GitHub tries iOS 26 and Codemagic with Xcode 27 tries iOS 27. Say it to the person: "Tested on iOS 26, not on 27." An app can open on one and close at once on the other.
- A red DEBUG corner is normal here: a simulator only runs test builds. TestFlight builds do not have it.
- Do it for the first release, and again when the start screen, permissions, plug-ins or iPhone files changed. For other changes, trying it on Android, in a browser or with tests is enough: write in the note what you did.
- The simulator shows the first screen only. It cannot test: signing in, camera, purchases, notifications, no internet, deleting an account. Go through these on a real phone from TestFlight, before the app goes to review.

## Try-out on Android
`node S/try.mjs android` builds a release version where it can, starts an emulator and takes pictures; then use the app with `try.mjs do ...` (`testing.md`). Nothing here to run it on? The person does it from Google's internal test track. Then record `skip` with that reason, and go through the list there before going public.

## What this cannot promise
Apple's reviewers are people, and a simulator is not a phone. Say "nothing we can check is open", never "it will be approved" or "it has no bugs".
