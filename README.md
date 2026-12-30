# Launch without a Mac

**Get your iPhone and Android app into the stores from any computer. No Mac, no iPhone.**

**About 40 to 55 iPhone builds a month for free**, using GitHub and Codemagic together. [How that adds up](#free-builds-every-month)

![License: MIT](https://img.shields.io/badge/license-MIT-green) ![For Claude Code](https://img.shields.io/badge/for-Claude%20Code-orange) ![iOS and Android](https://img.shields.io/badge/iOS%20%2B%20Android-supported-blue)

A [Claude Code](https://claude.com/claude-code) skill. You say what you want, Claude does the work.

```
Your app  →  checked on your computer  →  built on a cloud Mac  →  TestFlight  →  App Store
                                                                →  Google Play
```

## Install

In your app's folder:

```
npx skills add scot8/triad
```

Then open Claude Code there and say:

> Launch my app without a Mac

## What you get

- **Your iPhone app on TestFlight**, ready to send to the App Store
- **A signed Android app**, ready for Google Play
- **Signing keys** made for you and stored safely
- **Build files** for GitHub and Codemagic, ready to use
- **Pictures of your app** on iPhone and iPad, without owning either
- **Security and store problems** found and fixed before Apple or Google see them
- **The reason in plain words** when a build fails, and what to do

## Free builds every month

| Where it builds | Free iPhone builds a month |
|---|---|
| GitHub | about 14 |
| Codemagic | about 25 to 40 |
| **Both together** | **about 40 to 55** |
| GitHub, if your code is public | no limit |

When one runs out, the other takes over by itself. A first launch uses about 3: a check, a try-out and the real one. Android builds on GitHub use very little of the free time. These are the free amounts in December 2026, for small apps; a big app takes longer.

## You choose what runs

Before every build, pick any of the four:

| | Part | What it does |
|---|---|---|
| 1 | **Security audit** | Looks for weak spots in your app and server, and fixes them |
| 2 | **Testing** | Tries your app in a browser, on Android and on a cloud iPhone |
| 3 | **Store check** | Finds why Apple or Google might refuse it |
| 4 | **Setup and launch** | Makes the keys, builds the app and sends it out |

## Who does what

| Claude | You |
|---|---|
| Sets everything up | Sign in and type passwords |
| Builds, tests and fixes | Pay for the store accounts |
| Asks "May I?" before big steps | Press the button that makes your app public |

## More things to ask

- "What do I need?"
- "Test my app"
- "Will Apple refuse my app?"
- "Why did my build fail?"

## Works with

**Flutter · Expo · React Native · Capacitor · native iPhone (Swift)**

Not tested yet: native Android apps, and the automatic upload to Google Play. You can upload that file by hand.

## What you need

| | Price |
|---|---|
| Claude Code, and [Node](https://nodejs.org) 18 or newer | Node is free |
| [GitHub](https://github.com) account | Free |
| [Codemagic](https://codemagic.io) account, for more free builds | Free |
| Apple Developer Program, for iPhone | 99 USD a year |
| Google Play Console, for Android | 25 USD once |

## Good to know

- Your app is checked on your computer first, so you don't waste cloud builds.
- Your keys are kept outside your project and never shown in the chat.
- The checks find common problems, but Apple and Google decide.

## Read more

- [All the details](docs/details.md)
- [Every key and account, step by step](skills/launch-without-mac/references/what-you-need.md)
- [Problems we already solved](skills/launch-without-mac/references/lessons.md)
- [Example build files](examples)

---

Built by [@im_rohan_scott](https://x.com/im_rohan_scott) · [MIT License](LICENSE)
