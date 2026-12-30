# Manual guide

This is the Codemagic way. Prefer GitHub Actions, or want both? See `github.md`.

About an hour the first time. After that, one click per release. `S` is this skill's `scripts` folder.

**You need**
- [ ] Your app's code on GitHub (private is fine)
- [ ] Apple Developer Program, 99 USD a year: developer.apple.com/programs
- [ ] For Android: Google Play Console, 25 USD once: play.google.com/console
- [ ] Node 18 or newer on your computer

Every key and account in detail, and what to do when one is lost: `what-you-need.md`. `node S/need.mjs` shows what you already have.

**What you collect on the way**

| From | What | Used in |
|---|---|---|
| You | App name, and an app id like `com.yourname.app` (permanent) | Steps 1, 4, 5 |
| Your computer | `ios_certificate_key.pem` | Step 7 |
| App Store Connect | `.p8` file, **Key ID**, **Issuer ID** | Step 6 |

## 1. Prepare the project
In the project folder:
```
node S/check.mjs
node S/prepare.mjs --name "My App" --bundle-id com.yourname.app --flutter 3.35.3 --ios-min 15.0
node S/keys.mjs ios
```
Use your own Flutter version (`flutter --version`). Not Flutter? Leave that part out. It writes a build file for Codemagic and one for GitHub (only Codemagic: `--service codemagic`). The second command prints the names you need later, like `my_app_asc`.

If your app only uses HTTPS and what the phone has built in, add `--only-standard-encryption`. Apple then stops asking about it.

Commit and push.

## 2. Connect Codemagic
1. codemagic.io > **Sign up with GitHub**.
2. **Add application** > GitHub > choose your repository. Not in the list? Press the link about integration settings and allow this repository.
3. Choose your project type > finish. Codemagic finds `codemagic.yaml` by itself.

## 3. First build: does it compile?
**Start new build** > branch `main` > **iOS compile check (unsigned)** > start. No Apple key needed.
Red? Copy the log into a file and run `node S/explain.mjs file.txt`.

## 4. Register the app id
developer.apple.com/account > Certificates, Identifiers & Profiles > **Identifiers** > **+**
1. **App IDs** > Continue > **App** > Continue.
2. Description: your app name. Bundle ID: **Explicit**, your app id.
3. Tick only what your app really uses, such as Sign in with Apple. Continue > **Register**.

"Not available" means somebody else has that id. Choose another and run step 1 again with `--force`.

## 5. Create the app in App Store Connect
appstoreconnect.apple.com > **Apps** > **+** > **New App**

| Field | Fill in |
|---|---|
| Platforms | iOS |
| Name | The store name. Must be unique, can change later |
| Primary language | Yours |
| Bundle ID | The one from step 4 |
| SKU | Anything, like `myapp-001` |
| User access | Full Access |

## 6. Make the Apple key and give it to Codemagic
**In App Store Connect:** Users and Access > **Integrations** > App Store Connect API > Team Keys > **+**
1. Name `builds`, access **Admin**. Generate.
2. **Download** the `.p8` file. You get one chance. Keep it in `~/app-signing/`.
3. Note the **Key ID** (in the row) and the **Issuer ID** (above the list).

**In Codemagic:** **Settings** (left) > **Integrations** > **Developer Portal** > **Connect**

| Field | Fill in |
|---|---|
| App Store Connect API key name | `my_app_asc`, exactly as step 1 printed it |
| Issuer ID, Key ID | From above |
| API key | Choose the `.p8` file |

Save. One key works for all your apps, so next time use **Manage keys** and the same name in `codemagic.yaml`.

## 7. Give Codemagic the certificate key
1. `node S/keys.mjs copy ios` puts the key on your clipboard.
2. Codemagic > your app > **Environment variables**.
3. Name `CERTIFICATE_PRIVATE_KEY`. Value: paste. Group: type `my_app_signing` and create it. **Secret** stays ticked. **Add**.
4. Copy some other text, to clear the clipboard.

## 8. Check the app
Before it goes out, so that one build is enough. Try it yourself first: `node S/try.mjs` lists the ways, and `node S/try.mjs browser` opens it in phone sizes.
1. `node S/ready.mjs choose setup,testing,security,store` (only what you want). Then `node S/ready.mjs` runs the tests and a scan for common reasons why Apple refuses an app.
2. **Start new build** > **iOS try-out on a simulator**. Download `ios-try.zip` from the build page and look at every picture.
3. Picked security or store? Ask Claude: "Do the security and store checks from this skill". Without Claude: `checks.md` says what to go through.

## 9. Send it to TestFlight
**Start new build** > `main` > **iOS TestFlight**. It takes 5 to 10 minutes. Apple then needs 5 to 30 more.

## 10. Put it on your iPhone
1. App Store Connect > your app > **TestFlight** > Internal Testing > **+**. Name the group, leave automatic distribution on, **Create**.
2. Select the group > invite yourself.
3. On the iPhone: install **TestFlight** from the App Store and accept the invitation.

"Missing Compliance" next to the build? Press Manage and answer the encryption question. `--only-standard-encryption` in step 1 prevents it.

**From now on:** push your changes, check what changed (step 8), press **Start new build**, update in TestFlight.

Free minutes used up? Set up GitHub as well: `github.md`.
Android: `android.md`. Going public: `release.md`.
