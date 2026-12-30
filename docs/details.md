# More about Launch without a Mac

The short version is in the [README](../README.md). This page is for when you want to know more.

## Two ways

- **Auto.** Claude does the setup and clicks through the websites in Chrome. It asks "May I?" first. You only sign in and say yes.
- **Manual.** Claude tells you each click. The same guides work without Claude: [Codemagic](../skills/launch-without-mac/references/manual.md), [GitHub Actions](../skills/launch-without-mac/references/github.md).

## What you need

| | Cost |
|---|---|
| Apple Developer Program | 99 USD a year |
| Google Play Console | 25 USD once |
| Codemagic | Free: 250 Mac minutes a month on a personal account, about 25 to 40 iPhone builds |
| GitHub Actions | Free: 12 USD of machine time a month in private repositories, about 14 iPhone builds. No limit in public ones |
| Your code on GitHub, and Node 18 or newer | Free |

Free amounts as of December 2026. Claude in Chrome is needed only for Auto.

Not sure which keys and certificates you need? Ask Claude **"What do I need?"**, or run `node need.mjs`. It lists every one, shows what you already have, and says where to get the rest. The full list with all the clicks: [what you need](../skills/launch-without-mac/references/what-you-need.md).

## What you do yourself

Nobody can automate these for you, and nobody should: typing passwords, paying, accepting terms, and pressing the button that makes your app public.

## Codemagic, GitHub, or both

```
node build.mjs ios-testflight
```

This one command builds on Codemagic. No free time left there? It goes on with GitHub, and the other way round. If the build fails because of your app, it stops and says why, so no minutes are wasted twice. You can also choose one: `--on codemagic` or `--on github`.

Both use the same Apple key, the same certificate and build numbers that always rise, so you can switch at any time.

**Have a Mac?** Apple's own [Xcode Cloud](https://developer.apple.com/xcode-cloud/) is worth a look too: 25 free hours a month with your Apple membership. It must be set up once in Xcode for each app, which only works on a Mac, so this skill does not use it.

## Test it without a phone

Claude asks how you want to test, and does it:

| | |
|---|---|
| **Browser** | Your app runs on your computer in phone size, and Claude clicks through it in Chrome |
| **Android emulator** | Installs it, tries it with permissions refused, dark mode, large text and no internet, takes pictures, then uses it |
| **iPhone simulator** (only runs on a Mac) | You need no Mac: a cloud Mac opens your app and sends pictures back. You cannot click around in it |
| **Your own phone** | Claude gives you a short list of what only a real phone can show, like the camera and purchases |

## Problems are caught before the build

Cloud builds cost time, so everything that can be checked first is checked first. Something wrong? Nothing starts, and it says what to fix.

1. **On your computer, in seconds:** app id, icon, permission texts, encryption answer, packages, Node, Java, Flutter, Xcode and Android versions, leaked keys, your tests, a store scan
2. **Online, in seconds:** Apple, GitHub and Codemagic are asked if your keys, app record, version and code are right
3. **A trial build without keys:** your app is compiled and opened on an iPhone simulator
4. **The finished Android app** is opened and checked for what Google Play refuses

Every problem we ever had is one of these checks now, with [a test](../test/skill.test.mjs) that it stays one. Your own code can still have a surprise in it; then the trial build shows it, not the store.

## Checked before it goes out

A build for TestFlight or Google Play starts only when the parts you picked are done, so that one build is enough:

- **Security audit**, with Cloudflare's security-audit skill
- **Store rules**, with three skills that know why Apple refuses apps, and Apple's rules of today
- **iOS and Xcode versions:** will it open on the newest iPhones? An app can build, upload and work on your phone, and still close at once on iOS 27. The skill sees that before the build and picks the right Xcode. It can also open your app on iOS 18, 26 and 27 and send you a picture of each
- **Tests, code analysis and a scan**, by script
- **A try-out** on an iPhone and an iPad simulator: fresh install, permissions refused, dark mode, large text. You get the pictures, and it says which iOS version it used

No check can promise that Apple says yes, and some things need a real phone; the skill tells you which.

## Which apps

Tested for real in December 2026, each with a small app: built in the cloud, signed, and uploaded to TestFlight.

| App type | Opens on iOS 18, 26 and 27 | TestFlight | Signed Android app |
|---|---|---|---|
| Flutter | Yes | Yes, through both services | Yes, through both services |
| Expo | Yes | Yes, through both services | Yes |
| React Native | Yes | Yes | Yes |
| Capacitor | Yes | Yes | Yes |
| Native iPhone app (Swift) | Yes | Yes | |

**Not tested yet:** the automatic upload to Google Play (`play.mjs`), and native Android apps. For Google Play, upload the `.aab` by hand in Play Console; the guide shows the clicks. Tried one of these? Please open an issue and say how it went.

Ready build files to copy: [examples](../examples).

## Problems we already had

The skill was tested from start to end on a [demo app](../test). Every problem on the way is written down, with what the scripts now do about it: [the list](../skills/launch-without-mac/references/lessons.md). Got a new one? Please open an issue.

## Your keys

They stay in `app-signing` in your home folder, outside your project. The scripts pass them straight to Codemagic and GitHub as secrets. They are never printed, put in the chat, or committed. Back that folder up.

## Scripts without Claude

```
cd skills/launch-without-mac/scripts
node check.mjs ~/my-app        what blocks this app?
node need.mjs                  which keys do I need, and which do I have? (run it in your app's folder)
node try.mjs                   how can I test it here? (browser, emulator; run it in your app's folder)
node ready.mjs                 is it ready to go out? (run it in your app's folder)
node aab.mjs app.aab           will Google Play take this Android app?
node explain.mjs build.log     why did my build fail?
node build.mjs ios-versions    does it open on iOS 18, 26 and 27? (run it in your app's folder)
node build.mjs ios-check       build, on whichever service has free time (run it in your app's folder)
```
