# Trying the app

Before a build, because it is free and shows problems in minutes. `node S/try.mjs` lists which ways work for this app on this computer. Show the person only those, in plain words, and let them choose. Offer it at any time, not only before a release.

**What to ask:** "How should I test your app?" More than one answer is fine.

| Choice | What happens | Good for | Costs |
|---|---|---|---|
| **Browser** (recommended first) | The app runs on this computer. You use it in Chrome, in the size of a phone | Screens, buttons, texts, forms, the server | Free |
| **Android emulator** | You start a phone on this computer, install the app and use it | How it behaves as a real app | Free |
| **iPhone simulator** (only runs on a Mac, so on a cloud Mac) | It opens the app on an iPhone and an iPad and sends pictures. Nobody can click around in it | Does it start on an iPhone? | About 10 build minutes |
| **Real phone** | The person tries it, you give them a short list | Camera, sign-in, purchases, notifications | Free |
| **All of them** | In this order | First release | |

Always say the part in brackets when you offer it: many people do not know that the iPhone simulator is a part of Xcode and only runs on a Mac. On a Mac of their own they can open it themselves.

## What to test
First make a short list from the code: every screen and the main things a person does with the app. Then go through it: the normal way, empty, wrong input, very long text, pressing twice, going back halfway, no internet, start again. Look after every step. Write down what is wrong, fix it, and try that part again. End with one line per thing: works, fixed, or could not be tested here.

## Browser
```
node S/try.mjs browser          (in the background; it keeps running)
```
It prints two addresses when it is ready. Open the first one in Chrome with the Claude in Chrome tools: it shows the app as an iPhone, Android phone or iPad, and can turn it.
- Grey or empty at first: wait up to half a minute, it is still loading. Only after that it is a problem.
- Take a picture, click by position, type, look again. Flutter draws its own screen, so the page text is empty: go by the pictures.
- Look at the console for errors after each part.
- Chrome not connected? Give the person the address and the list, and ask what they see.
- Some plug-ins do nothing in a browser (camera, purchases, notifications, files). That is not a mistake in the app: test those on the emulator or a phone.
- Does the app use a server that refuses `localhost`? Then calls fail only in the browser (CORS). Run the server here too, see below. Do not open the live server for everybody because of a test.

## The app's own server
`try.mjs` names folders that look like one. Run it on this computer, never test against the live one with real users' data:

| Found | Start it |
|---|---|
| `wrangler.toml` / `.jsonc` | `npx wrangler dev` |
| `supabase/` | `npx supabase start` (needs Docker) |
| `package.json` with `dev` | `npm run dev` |
| `docker-compose.yml` | `docker compose up` |

Then point the app at it, like `node S/try.mjs browser -- --dart-define=API_URL=http://localhost:8787`. On the Android emulator this computer is called `10.0.2.2`, not `localhost`. Test the server by itself too: right answer, wrong input, not signed in, and somebody else's data.

## Android emulator
```
node S/try.mjs android          (in the background: a few minutes the first time)
```
Builds the app, starts an emulator without a window, and does a reviewer's round: first start, all permissions refused, dark mode, largest text, no internet, tablet, second start, crashes. Pictures and `report.txt` are in `.launch/review-android/`. Look at every picture: "pass" only says that the app kept running.

Then use it like a person would. Each command answers with a new picture:
```
node S/try.mjs do tap 540 1200        do text "hello"        do swipe 540 1800 540 600        do back        do log
```
- The person wants to watch? Add `--window`.
- No emulator: Android Studio > **Device Manager** > **+**. It is a large download, so ask first.
- Nothing stays behind: the emulator forgets everything when it stops. End with `node S/try.mjs stop`.

## iPhone simulator
`node S/build.mjs ios-try`, then look at the pictures in `.launch/review/`. More in `checks.md`.

## Real phone
- **Android by cable:** Settings > About phone > press Build number seven times > Developer options > USB debugging. Then `flutter run --release`, `npx expo run:android --variant release` or `npx react-native run-android --mode release`.
- **Expo:** `npx expo start`, and scan the code with the Expo Go app. No build needed, also on an iPhone.
- **iPhone:** TestFlight, step 9 of the skill.

Give the person this list, only with what the app has, and wait for the answer: sign in and out, camera or photos, buy and restore, notifications, sound, flight mode, delete the account.

## Write it down
The next build waits until the try-out of each system is recorded, after the last fix is committed:
```
node S/ready.mjs done tryout-ios --note "what was tried, which iOS, what came out"
node S/ready.mjs done tryout-android --note "..."
```
Nothing to try it on (no emulator, no phone)? Say so in one line. The person says go on without it: `node S/ready.mjs skip tryout-android --reason "no emulator or phone"`. Never record a try-out that did not happen.

## Rules
- Test accounts and test data only. The person types real passwords. Purchases only in the store's test mode.
- Do not change the app to make a test pass.
- Adding a web part (`flutter create --platforms=web .`) or an Android project (`npx expo prebuild`) puts new files in the project: ask first.
- Say what was not tested, with the iOS and Android versions that were. A person tested on their own phone? Ask which version it has (Settings > General > About). "It works on my phone" with an older iOS says nothing about the newest one, and Apple's reviewers may well use that.
