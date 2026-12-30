# Tests

- `skill.test.mjs`: one test for every problem this skill ever had. Seconds, no account, no build minutes: `node --test test/skill.test.mjs`. Changed something in the skill? Run it.
- `demo`: a small app to try the skill on.

# Try the skill on a demo app

`demo` is a small Flutter app that already went through the skill. Use it to see how everything works before you do it with your own app. It costs nothing and needs no Apple account.

## Try it
GitHub only runs builds from the top folder of a repository, so give the demo its own one:

```
cp -r test/demo my-demo && cd my-demo
git init -b main && git add -A && git commit -m "Demo"
gh repo create my-demo --private --source . --push
```

Then open Claude Code in that folder and say: **"Test this app and build it for iPhone and Android."**

Or run the steps yourself (`S` is the skill's `scripts` folder):

| Step | Command | Time |
|---|---|---|
| Is the project ready? | `node S/check.mjs` | Seconds |
| Try it in the browser | `node S/try.mjs browser` | 1 minute |
| Try it on an Android emulator | `node S/try.mjs android` | 2 to 4 minutes |
| Does it compile for iPhone? | `node S/build.mjs ios-check` | 3 minutes |
| Pictures from an iPhone and an iPad | `node S/build.mjs ios-try` | 9 minutes |
| Does it open on iOS 18, 26 and 27? | `node S/build.mjs ios-versions` | 5 to 10 minutes |
| Signed Android app | `node S/keys.mjs android --slug triad_demo`, `node S/github.mjs setup --android --slug triad_demo`, then `node S/build.mjs android-release` | 5 minutes |

The last one asks for the checks first. That is on purpose: only a checked app goes out.

For TestFlight or Google Play, use your own app with your own app id. The id `dev.triad.demo` is only for trying.

## What the test found in this demo
- The word "Demo" in the app name: Apple refuses that. Fixed.
- With the largest letters the text stuck to the edge of the screen. Fixed.
- Flutter's own icon, and no privacy policy link. Left as they are: they only matter before a real review.
