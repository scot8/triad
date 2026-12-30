# How it fits together

```
                                   /--> Codemagic's Mac --\
your computer --push--> GitHub ---<                        >--signed app--> App Store Connect --> TestFlight / App Store
                                   \--> GitHub's Mac -----/ \--signed app--> Google Play Console --> test track / Play Store
```

You start a build with `build.mjs`, with the button on the website, or by pushing if you chose that. The service lends you a Mac for some minutes, follows the build file from your repository, signs the app and uploads it.

| | Codemagic | GitHub Actions |
|---|---|---|
| Build file | `codemagic.yaml` | `.github/workflows/launch.yml` |
| Secrets live in | Variable groups `<slug>_...` | Repository Settings > Secrets and variables > Actions |
| Free each month | 250 Mac minutes, personal account | 12 USD of machine time (about 190 Mac minutes) in private repositories, no limit in public ones |
| When it is used up | The API answers 402, "no free build time left" | The build ends before its first step |
| Known weakness | One more account | Sometimes no free Mac: seen three times in one hour |

Numbers from December 2026.

## The keys
All of them, with what they are for: `what-you-need.md`. What is here and what is missing: `node S/need.mjs`. The certificate and the profile are made by the build itself; you never touch them.

## Two ways to give Codemagic the keys

| | `prepare.mjs --api` (auto) | `prepare.mjs` (manual) |
|---|---|---|
| Apple key | secrets in group `<slug>_signing` | Settings > Integrations > Developer Portal, name `<slug>_asc` |
| Certificate key | same group | group `<slug>_signing`, pasted once |
| Android key | secrets in group `<slug>_android` | Settings > Code signing identities > Android keystores, name `<slug>_keystore` |
| Google key | group `<slug>_play` | group `<slug>_play` |
| Saved by | `codemagic.mjs setup` | you, on the website |

GitHub has only one way: `github.mjs setup`, or the same names typed in on its website (`github.md`).

`codemagic.yaml` must match the way you chose. To switch: `prepare.mjs` with `--force`, with or without `--api`.

## Why the build file looks like this

- **A compile check of its own.** `ios-check` needs no Apple key. If it fails, the code is the problem. If only `ios-testflight` fails, it is signing.
- **A try-out on a simulator.** `ios-try` opens the app like Apple's reviewer does and takes pictures. It finds a crash at the start before Apple does, and needs no key.
- **A check before every release build.** `build.mjs` asks `ready.mjs`, which only looks at the parts the person chose. A check belongs to one state of the code (saved in `.launch/ready.json`, not in git), so a change opens it again. The buttons on the websites and builds on every push do not ask.
- **Flutter version pinned.** "stable" changes under you, and a build that worked yesterday stops.
- **`xcode: latest`.** Apple refuses uploads from old versions.
- **Build number = one more every 10 seconds since 1 January 2025.** Apple and Google want a higher one every time. A service's own counter starts again on the other service, the clock does not. The version people see is separate and stays yours.
- **One certificate for both services.** Xcode's automatic signing makes a new certificate on every new Mac. That works until Apple's limit is reached, and then every build fails; it happened to an app this is based on. So GitHub uses Codemagic's open-source tools (`pipx install codemagic-cli-tools`) with your one certificate key.
- **Pushes build on one service only.** Otherwise every push would use minutes twice.
- **`submit_to_testflight: false`.** The upload still reaches TestFlight. This setting is only about review for outside testers.
- **Android on a Mac at Codemagic, on Linux at GitHub.** Codemagic's free minutes only cover the M2 Mac. GitHub's Linux costs a tenth of its Mac.
- **React Native, Expo, Capacitor, native:** only the first steps differ. The Xcode project and scheme are found during the build; `--scheme` sets another one.

## Codemagic API

Address `https://codemagic.io/api/v3`, header `x-auth-token`, 5,000 calls an hour. Full list: https://codemagic.io/api/v3/schema

| Script | Call |
|---|---|
| `apps` | `GET /user/apps` |
| `add` | `GET /user/teams`, `POST /teams/{id}/apps` |
| `setup`, `secret` | `POST /apps/{id}/variable-groups`, `POST /variable-groups/{id}/variables` |
| `validate` | `POST /apps/{id}/codemagic-yaml/validate` |
| `build` | `POST /apps/{id}/builds` with `workflow_id` and `branch`. 402 means no free time left |
| `watch` | `GET /builds/{id}`, `/actions`, `/actions/{id}/log` |

## Building on every push

`--on-push` adds the trigger. Codemagic also needs a webhook: app page > **Webhooks** tab, press the button there. By hand it is GitHub > repository Settings > Webhooks > Add webhook, with the address from that tab, type `application/json`, event "pushes". Put `[skip ci]` in a commit message to skip one build.
