# Everything you need, and where to get it

`node S/need.mjs` shows which of these are here and which are missing. This page says what each one is for and how to get it by hand. All key files live in `~/app-signing/`, never in the project.

| | What | For | Secret? | One per | Lost it? |
|---|---|---|---|---|---|
| 1 | App id, like `com.you.app` | Both | No | App, permanent | It is in the project |
| 2 | GitHub account, code online | Both | | | |
| 3 | Codemagic account and API token | Both, only for Codemagic | Yes | Account | Look it up or make a new one there |
| 4 | Apple Developer Program | iPhone | | Person or company | |
| 5 | Apple API key: `.p8` file, Key ID, Issuer ID | iPhone | The file: yes | Account | Revoke it, make a new one, save it again on both services |
| 6 | Certificate key `ios_certificate_key.pem` | iPhone | Yes | Account | A new key means a new certificate, and Apple allows only about 3. Apps in the store go on working |
| 7 | App id registered and app record | iPhone | No | App | |
| 8 | Google Play Console | Android | | Person or company | |
| 9 | Upload key `.jks` and its passwords | Android | Yes | App | Ask Google for a reset in Play Console. Takes days |
| 10 | Google service account `.json` | Android, optional | Yes | Account | Make a new one |
| 11 | The same keys saved in the build services | Both | Yes | App | Save them again |
| 12 | App icon: PNG, 1024x1024, nothing see-through | Both | No | App | |

The certificate and the provisioning profile are not in this list on purpose: the build makes them itself with 5 and 6.

## 1. App id
Small letters with dots, usually your website backwards: `com.yourname.app`. It can never change after release. `node S/prepare.mjs --bundle-id ...` writes it into the project.

## 2. GitHub
github.com > sign up > **+** > **New repository** > **Private**. Then push your code. For the scripts: install cli.github.com, run `gh auth login`, choose GitHub.com, HTTPS, browser.

## 3. Codemagic token
1. codemagic.io > sign in with GitHub.
2. Let it see your app: github.com/settings/installations > **Codemagic CI/CD** > **Configure** > Only select repositories > add yours > **Save**.
3. Codemagic > your account at the bottom left > **Account settings** > **API token** > copy.
4. `node S/keys.mjs token`. It reads the clipboard. Do not paste it anywhere.

Without the token everything still works by hand on their website: `manual.md`.

## 4. Apple Developer Program
developer.apple.com/programs > **Enroll**. Apple checks who you are; that can take a few days. After that, sign in once at appstoreconnect.apple.com and accept what is waiting there.

## 5. Apple API key
appstoreconnect.apple.com > **Users and Access** > **Integrations** > App Store Connect API > **Team Keys** > **+**
1. Name `builds`, access **Admin**, **Generate**.
2. **Download**. Apple offers it only once. Move the `AuthKey_....p8` file to `~/app-signing/` and keep its name: the Key ID is in it.
3. The **Issuer ID** is above the list. Save it: `node S/keys.mjs issuer <id>`.

You have one from another app? Use that one: it works for all your apps.

## 6. Certificate key
- **You have shipped an iPhone app before?** Use the key of that certificate: `node S/keys.mjs ios --from <file>`. Look for a file that starts with `BEGIN RSA PRIVATE KEY` or `BEGIN PRIVATE KEY` and that you gave to your build service as `CERTIFICATE_PRIVATE_KEY`. `apple.mjs check` says whether it fits.
- **First app:** `node S/keys.mjs ios`.
- **Too many certificates already, and no key fits?** developer.apple.com/account > Certificates shows them. Revoking one stops every build setup that uses it, so only revoke one you are sure about. Apps in the store are not affected.

## 7. App id at Apple, and the app record
1. developer.apple.com/account > **Identifiers** > **+** > App IDs > App > your app id as **Explicit** > **Register**. Or `apple.mjs register`.
2. appstoreconnect.apple.com > **Apps** > **+** > **New App**: iOS, name, language, the app id, SKU like `myapp-001`, Full Access > **Create**.

## 8. Google Play Console
play.google.com/console > sign up. Google checks who you are; that can take some days. Then **Create app**. A personal account needs 12 testers for 14 days before the app can go public: `android.md`.

## 9. Upload key
`node S/keys.mjs android --slug my_app`. It makes the `.jks` file and a `.properties` file with the passwords. By hand:
```
keytool -genkeypair -keystore my_app-upload.jks -storetype PKCS12 -keyalg RSA -keysize 2048 -validity 10000 -alias upload
```
You have one already? Put it there as `my_app-upload.jks`, with `my_app-upload-key.properties` next to it: `storeFile`, `storePassword`, `keyAlias`, `keyPassword`.

## 10. Google service account
Only when a script should upload to Google Play. The clicks are in `android.md`, step 4.

## 11. Save them in the build services
| Name | What goes in |
|---|---|
| `APP_STORE_CONNECT_PRIVATE_KEY` | All text of the `.p8` file (5) |
| `APP_STORE_CONNECT_KEY_IDENTIFIER` | Key ID (5) |
| `APP_STORE_CONNECT_ISSUER_ID` | Issuer ID (5) |
| `CERTIFICATE_PRIVATE_KEY` | All text of `ios_certificate_key.pem` (6) |
| `ANDROID_KEYSTORE_BASE64` | The `.jks` file as base64 text (9) |
| `CM_KEYSTORE_PASSWORD`, `CM_KEY_ALIAS`, `CM_KEY_PASSWORD` | From the `.properties` file (9) |
| `GOOGLE_PLAY_SERVICE_ACCOUNT_CREDENTIALS` | All text of the `.json` file (10), optional |

- **By script:** `node S/github.mjs setup` and `node S/codemagic.mjs setup --slug my_app`. Android too: add `--android`, and for GitHub `--slug my_app`.
- **GitHub by hand:** repository > Settings > Secrets and variables > Actions > New repository secret, one for each name.
- **Codemagic by hand:** the app > Environment variables. iPhone names in the group `my_app_signing`, Android names in `my_app_android`, Google in `my_app_play`. **Secret** stays ticked.
