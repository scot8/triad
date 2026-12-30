# GitHub Actions by hand

Next to Codemagic as a second supply of free minutes, or instead of it. You need no new account. `S` is this skill's `scripts` folder.

Do steps 1, 4 and 5 of `manual.md` first (project, app id, app record), and make the Apple key as in the first half of its step 6. Only GitHub? Add `--service github` in step 1.

## 1. Push the build file
`.github/workflows/launch.yml` must be on your **main** branch on GitHub.
"refusing to allow an OAuth App to create or update workflow"? Run `gh auth refresh -h github.com -s workflow`, approve in the browser, push again.

## 2. Save the secrets

**The short way**, if the GitHub program `gh` is installed and signed in:
```
node S/keys.mjs issuer <Issuer ID>          (once; the .p8 file goes into ~/app-signing)
node S/github.mjs setup                     (Android too: --android --slug my_app)
```

**On the website:** your repository > **Settings** > **Secrets and variables** > **Actions** > **New repository secret**, one for each line:

| Name | Value |
|---|---|
| `APP_STORE_CONNECT_KEY_IDENTIFIER` | The Key ID |
| `APP_STORE_CONNECT_ISSUER_ID` | The Issuer ID |
| `APP_STORE_CONNECT_PRIVATE_KEY` | All text of the `.p8` file, with its BEGIN and END lines |
| `CERTIFICATE_PRIVATE_KEY` | `node S/keys.mjs copy ios` puts it on your clipboard |

Android has four more: `ANDROID_KEYSTORE_BASE64`, `CM_KEYSTORE_PASSWORD`, `CM_KEY_ALIAS`, `CM_KEY_PASSWORD`. Use the short way for those.

GitHub never shows a secret again after saving. That is normal.

## 3. Build
Repository > **Actions** > **My App launch** (left) > **Run workflow** > choose:
1. `ios-check` first: does it compile?
2. `ios-try`: opens the app on a simulator. The pictures are under **Artifacts** on the page of that build, for 3 days. Do the other checks too: step 8 of `manual.md`.
3. `ios-testflight`: signs it and sends it to TestFlight, about 10 to 15 minutes.
4. `android-release`: the `.aab` is under **Artifacts** on the page of that build, for 5 days.

Or from your computer: `node S/build.mjs ios-testflight`. It also switches between Codemagic and GitHub by itself.

Red? Open the red step. Known problems: `node S/github.mjs watch --build <number in the address>` explains them.

Then go on with step 10 of `manual.md`.

## Free time
- Private repository: 12 USD of machine time a month on GitHub Free. A Mac costs 0.062 a minute, so about 190 minutes. Linux, used for Android, costs a tenth.
- Public repository: free without a limit. Your code is then visible to everyone, your secrets are not.
- What is left: your picture > Settings > **Billing and licensing**. Without a saved card, GitHub stops when it is used up. With one, look at **Budgets and alerts** first.
- Sometimes GitHub has no free Mac. The build waits and then ends without starting. That costs nothing: start it again, or use Codemagic.
