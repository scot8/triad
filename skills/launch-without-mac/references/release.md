# Going public

TestFlight works? This is what is left. `node S/ready.mjs` must say that no chosen check is open (`checks.md`), also after your last change. Do the filling in, but the person decides on every answer about privacy, age and content, and presses Submit or says yes to it.

## Both stores
- [ ] A public **privacy policy** page and a **support** page with a way to reach you
- [ ] Description, short text and search words that only promise what the app does
- [ ] Pictures that show the real app
- [ ] If people can make an account: a way to **delete it inside the app**. Google also wants a web page for it
- [ ] A **test account** for the reviewers, if the app has a login
- [ ] No buttons that do nothing, no "coming soon", no test texts
- [ ] The app was tried on a real phone from TestFlight or the test track: sign-in, permissions, delete account

## Apple (App Store Connect)
1. **App Privacy:** what you collect and why. Website only, there is no API.
2. **Age rating**, category, price, countries.
3. **iPhone pictures:** one set at 1320 x 2868 was enough for the app this skill comes from (December 2026). Up to 10, JPEG or PNG, no transparency. Apple changes the sizes, so check its screenshot page. Marked for iPad? Then iPad pictures too.
4. **App Review information:** contact, test account, and a short note on how to try the main thing.
5. The version page > Build > **+** > choose the build from TestFlight.
6. Choose: release by itself after approval, or by hand.
7. **Add for Review**, then **Submit**. Only after a clear yes.

Often refused for: a login without "Sign in with Apple" next to Google, a permission without a clear reason, sending data to an AI company without asking first, something for sale that cannot be bought, a crash.

### Already sent, and something is wrong
Done for real once, it took about 40 minutes, most of it waiting for Apple.
1. Ask first. Then App Store Connect > App Review > the submission > **Remove from review**. The version then says "Developer Rejected". That is normal: it means you took it back. Texts, pictures and review information stay.
2. Fix it, build, wait until `apple.mjs check` says VALID.
3. **The version still points to the old build.** Take it off, choose the new one, and look at the number again before you submit.
4. Submit, after a clear yes. A mail with ITMS-90725 (SDK version) is only a warning until April 2027.

## Google (Play Console)
1. **App content:** privacy policy, ads, app access (test account), content rating, target age, data safety. Website only.
2. **Store listing:** icon 512 x 512, banner 1024 x 500 without transparency, 2 to 8 phone pictures. 1080 x 1920 is a safe size.
3. Closed test with 12 testers for 14 days, if the rule in `android.md` applies. Then **Apply for production**.
4. Publishing overview > **Send for review**. Only after a clear yes.

## Every next version
1. Raise the version (Flutter: `version:` in `pubspec.yaml`, like 1.0.1). The build number goes up by itself.
2. `node S/ready.mjs`: check what changed (`checks.md`). Push, build, try it in TestFlight.
3. App Store Connect: **+** next to iOS App, new version, "What's new", choose the build, submit.
