# Launch without a Mac

A [Claude Code](https://claude.com/claude-code) skill that gets your app onto **TestFlight, the App Store and Google Play** from any computer. No Mac and no iPhone needed.

## Install

In your app's folder:

```
npx skills add scot8/triad
```

## Usage

Open Claude Code in the same folder and say:

> Launch my app without a Mac

Other things you can say:

- "What do I need?"
- "Test my app"
- "Will Apple refuse my app?"
- "Why did my build fail?"

## What it does

Before every build, you pick the parts you want:

| | Part | What you get |
|---|---|---|
| 1 | **Security audit** | Weak spots found and fixed |
| 2 | **Testing** | Your app tried in a browser, on Android and on a cloud iPhone |
| 3 | **Store check** | Reasons Apple or Google might refuse it, found and fixed |
| 4 | **Setup and launch** | Keys made, app built on a cloud Mac and sent to the stores |

Claude does the work and asks "May I?" before the important steps. You sign in, pay for the store accounts, and press the final button that makes your app public.

## Works with

Flutter, Expo, React Native, Capacitor and native iPhone apps (Swift).

Not tested yet: native Android apps, and the automatic upload to Google Play. You can upload that file by hand.

## Requirements

| | Price |
|---|---|
| Claude Code, and [Node](https://nodejs.org) 18 or newer | Node is free |
| [GitHub](https://github.com) account | Free, with about 14 iPhone builds a month |
| [Codemagic](https://codemagic.io) account (optional) | Free, with 25 to 40 more iPhone builds a month |
| Apple Developer Program, for iPhone | 99 USD a year |
| Google Play Console, for Android | 25 USD once |

## Good to know

- Your app is checked on your computer first, so you don't waste cloud builds.
- Your keys are kept outside your project and never shown in the chat.
- The checks find common problems, but Apple and Google decide.

## More

- [All the details](docs/details.md)
- [Every key and account, step by step](skills/launch-without-mac/references/what-you-need.md)
- [Problems we already solved](skills/launch-without-mac/references/lessons.md)
- [Example build files](examples)

## Credits

Built by [@im_rohan_scott](https://x.com/im_rohan_scott).

The checks use skills by [Cloudflare](https://github.com/cloudflare/security-audit-skill), [never-reject](https://github.com/AryanAliPro/never-reject), [app-store-preflight-skills](https://github.com/truongduy2611/app-store-preflight-skills) and [apple-appstore-reviewer](https://github.com/github/awesome-copilot).

## License

[MIT](LICENSE)
