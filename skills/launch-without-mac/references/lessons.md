# Problems we already had, so you do not

Everything that went wrong or took long while this skill was tested from start to end. **Solved** means the scripts handle it and there is nothing to do. **Know it** means nobody can automate it away.

Errors that show up in a build log are in `errors.md`; `explain.mjs` finds them there. Something new? Add it here or there, without names, keys or paths of the person.

## Setup and accounts
| What happened | Now |
|---|---|
| Codemagic did not see the new repository, because GitHub only gave it access to an older one | **Know it.** Every new app needs a yes on GitHub once. `codemagic.mjs` prints the clicks |
| It was unclear where to paste the copied Codemagic token | **Solved.** Nowhere: `keys.mjs token` reads it from the clipboard |
| "gh is not signed in", but it was: the app was only not online yet | **Solved.** `build.mjs` now says the real reason |
| "Secret files are in git", but it was React Native's public debug key | **Solved** |
| Android only, but the setup asked for an Apple key | **Solved** |
| Three Apple certificates already, and Apple allows about three | **Solved.** `apple.mjs check` says whether one fits your key. `keys.mjs ios --from <file>` uses it again |
| App Store Connect's lists ignored a value that a script filled in | **Know it.** Click, type, press Enter (`chrome.md`) |
| The app was renamed, and a new build file then asked for secrets with other names | **Solved.** `prepare.mjs` keeps the old names and build numbers |

## The app
| What happened | Now |
|---|---|
| Expo: the app id had to be typed into app.json by hand | **Solved.** `prepare.mjs` writes it there |
| "Demo" in the app name. Apple refuses that | **Solved.** Part of the store check |
| React Native's own template asks for the location with an empty reason. Apple refuses that | **Solved.** `check.mjs` finds it before any build. Remove the lines in Info.plist, or write why |
| React Native's template has no app icon. It builds, and Apple refuses the upload at the very end | **Solved.** `check.mjs` finds it first: no icon, no iPad icon, or a see-through one. `prepare.mjs --icon` puts one in |
| Capacitor and Node 22: npm quietly installed the Capacitor 8 tool next to the version 9 packages. That makes an older kind of iPhone project | **Solved.** `check.mjs` sees packages that do not fit, and says which Node is needed. The cloud build picks the right Node by itself |
| Capacitor 9 needs Java 21, and the Android build used 17 | **Solved.** `prepare.mjs` reads the Java version from the project |
| A native app without an Info.plist: the encryption answer was not saved, and nobody was told | **Solved.** It goes into the project settings |
| With the largest letters the text stuck to the edge | **Know it.** Look at the large-text picture of every try-out |
| Flutter's own icon was still there | **Solved.** `check.mjs` says so |
| Android had no internet in the release build, only in the test build | **Solved.** `check.mjs` looks for the INTERNET permission |

## Testing on this computer
| What happened | Now |
|---|---|
| Grey page at the start in the browser | **Know it.** It is loading; the first time takes up to a minute |
| Turning the phone sideways made the app disappear | **Solved** |
| A red DEBUG corner on the pictures | **Know it.** Normal in test builds, not in the real app |
| Windows: "file is being used by another process" | **Solved.** `try.mjs` tries again by itself |

## Cloud builds
| What happened | Now |
|---|---|
| A cloud build failed over something this computer could have found | **Solved.** `build.mjs` runs all free checks here first: project, code analysis, tests, permission texts, Xcode. Not good? Then nothing starts, and no minutes are used |
| Apple's upload tool did not start on a new GitHub Mac | **Solved.** The build waits until it answers |
| The upload log showed a timeout, and nobody knew whether the app had arrived | **Solved.** `apple.mjs check` shows an upload as soon as Apple has it, with Apple's warnings |
| Two builds started 18 seconds apart got the same build number, and Apple refused the second | **Solved.** The number now goes up every 10 seconds, not every minute. Still best: one build of an app at a time |
| The log blamed Apple's Xcode warning for a failure that had another reason | **Solved.** A warning only shows when nothing else is wrong |
| A build took the wrong branch, or keys were missing on the service, or Apple had no app record, and that showed only at the end | **Solved.** `accounts.mjs` asks Apple, GitHub and Codemagic first. It takes seconds |
| Codemagic's free Macs had a queue of up to 25 minutes | **Solved** when GitHub is set up too: it takes over after 20 minutes |
| Two Codemagic builds at once: the second only waited | **Know it.** One at a time on a free account |
| The waiting script stopped after one strange answer, or never stopped | **Solved.** It is patient, and gives up in the end |
| Xcode 27 with an older Flutter could not build for the simulator | **Solved.** The build file builds for one kind of Mac |
| **The app built, uploaded and opened on an older iPhone, but closed at once on iOS 27.** Xcode 27 needs Apple's new start-up, and Flutter before 3.41 and older projects do not have it | **Solved.** `check.mjs` sees it and stops; `prepare.mjs` uses Xcode 26.6 for such apps. Before April 2027 the app must be updated |
| We first blamed the simulator for that. It was the app | **Know it.** Believe a failed try-out until its log says otherwise. "It works on my phone" says nothing about a newer iOS |
| iPhone simulators overload GitHub's Xcode 27 Macs (December 2026) | **Solved.** `ios-try` uses the older Mac there |
| Mail from Apple after the upload: "must be built with the iOS 27 SDK starting April 2027" | **Solved.** Only a warning. `prepare.mjs` changes over in March 2027, or now with `--mac xcode-27` |
| Uploaded, but App Store Connect showed no build | **Know it.** Apple needs 5 to 30 minutes. `apple.mjs check` shows VALID when it is ready |

## Checks before a build
| What happened | Now |
|---|---|
| A build was refused although the check was done: the note was missing | **Solved.** `ready.mjs done <check> "what came out"` |
| Windows could not unpack a project with links in it (Capacitor), so the store scan did not run, and it still counted as done | **Solved.** It leaves the links out. A scan that did not run is never saved as done |
| Checks done, then the app changed | **Solved.** The next build stops and asks: only what changed, everything, or just build |
| `build.mjs` stopped at the open checks, and that was read as "the build passed" | **Know it.** A build passed only when the last line says `finished`. Behind a pipe (`\| tail`) the exit code is lost, so read the lines |
| A problem was found when the app was already waiting for Apple's review | **Know it.** Take it back, build, send again: "Already sent, and something is wrong" in `release.md`. The listing stays |

## Dates to watch
Rules change. Look these up again when the date is near, and change the number in the script.

| When | What | Where in the skill |
|---|---|---|
| 1 February 2027 | Google Play stops updates whose libraries do not fit 16 KB memory pages | `aab.mjs`, by itself |
| March 2027 | GitHub builds go over to Xcode 27 | `prepare.mjs`, by itself |
| April 2027 | Apple only takes apps built with Xcode 27. Apps with the old start-up must be updated before | `check.mjs` says it, and blocks from 15 March |
| End of August, every year | Google Play wants a newer Android version (API 36 since August 2026) | `TARGET` in `aab.mjs` |
| September, every year | A new iOS and a new Xcode | `ios-versions` in the `github.*.yml` files, `OLD_XCODE` in `tools.mjs` |
