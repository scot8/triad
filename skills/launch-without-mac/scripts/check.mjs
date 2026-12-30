#!/usr/bin/env node
// Reads a project and says what stands between it and the stores. Changes nothing.
// Usage: node check.mjs [project folder] [--json]
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { TARGET } from './aab.mjs';
import { flutter, iconProblem, javaFor, newStart, nodeFor, OLD_XCODE, plists } from './tools.mjs';

const args = process.argv.slice(2);
const dir = path.resolve(args.find((a) => !a.startsWith('--')) ?? '.');
const at = (...p) => path.join(dir, ...p);
const read = (...p) => { try { return fs.readFileSync(at(...p), 'utf8'); } catch { return ''; } };
const has = (...p) => fs.existsSync(at(...p));
const git = (...a) => { try { return execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };
const uniq = (l) => [...new Set(l)];
const all = (text, re) => uniq([...text.matchAll(re)].map((m) => m[1].trim().replace(/^"|"$/g, '')));

const info = {}, fix = [], ask = [];
// The checklist. Everything found since the last line belongs to this one.
const items = []; let seen = [0, 0];
const item = (name) => { items.push({ name, state: fix.length > seen[0] ? 'fix' : ask.length > seen[1] ? 'ask' : 'ok' }); seen = [fix.length, ask.length]; };

const pubspec = read('pubspec.yaml');
let pkg = {}; try { pkg = JSON.parse(read('package.json') || '{}'); } catch {}
const deps = { ...pkg.dependencies, ...pkg.devDependencies };
info.kind = pubspec ? 'flutter' : deps.expo ? 'expo' : deps['react-native'] ? 'react-native'
  : deps['@capacitor/core'] ? 'capacitor' : has('ios') || has('gradlew') || fs.readdirSync(dir).some((f) => f.endsWith('.xcodeproj')) ? 'native' : 'unknown';
if (info.kind === 'unknown') fix.push('No app found in this folder.');
item('App type');

// Packages that must be the same version, and the Node they need.
if (pkg.name || Object.keys(deps).length) {
  const cap = ['cli', 'core', 'ios', 'android'].filter((n) => deps['@capacitor/' + n]).map((n) => [n, (String(deps['@capacitor/' + n]).match(/\d+/) ?? [])[0]]).filter(([, v]) => v), top = Math.max(...cap.map(([, v]) => +v));
  const old = cap.filter(([, v]) => +v < top).map(([n]) => '@capacitor/' + n);
  if (old.length) fix.push(`${old.join(', ')} is older than the other Capacitor packages (version ${top}). npm does that when Node is too old. Use the newest Node, then: npm i ${old.map((n) => `${n}@${top}`).join(' ')}`);
  const n = nodeFor(dir);
  // The cloud installs exactly what the lock file says, and stops when it does not fit package.json.
  let lock; try { lock = JSON.parse(read('package-lock.json')).packages?.['']; } catch {}
  const off = lock ? Object.entries(deps).filter(([k, v]) => ({ ...lock.dependencies, ...lock.devDependencies })[k] !== v).map(([k]) => k) : [];
  if (off.length) fix.push(`package-lock.json does not fit package.json (${off.slice(0, 5).join(', ')}). The cloud build would stop. Run npm install and commit both files.`);
  if (['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'bun.lock', 'bun.lockb'].some((f) => has(f) && git('check-ignore', f))) fix.push('The lock file is left out of git, so the cloud may take other package versions. Take it out of .gitignore and commit it.');
  if (!n.ok) ask.push(`This computer has Node ${process.versions.node}, but ${n.needs.join(', ')} needs ${n.node}. The cloud build uses ${n.node} by itself. Update Node here too (nodejs.org)?`);
}

if (pkg.name) item('Packages, lock file and Node');

// Git: the build services build what is on GitHub, not what is on this computer.
info.remote = git('remote', 'get-url', 'origin').replace(/\/\/[^@/]*@/, '//');
info.branch = git('branch', '--show-current');
if (!git('rev-parse', '--git-dir')) fix.push('Not a git repository. The build services build from there: GitHub (both), GitLab or Bitbucket (Codemagic only).');
else if (!info.remote) fix.push('No git remote called "origin". Create a repository online and push to it.');
else {
  if (git('status', '--porcelain')) info.uncommitted = true;
  const ahead = git('rev-list', '--count', '@{u}..HEAD');
  if (ahead && ahead !== '0') info.unpushedCommits = Number(ahead);
}
item('Code is online');

// iPhone. The project file sits in ios/ for cross-platform apps and at the top for native ones.
const iosDir = info.kind === 'capacitor' ? 'ios/App' : has('ios') ? 'ios' : '.';
const xc = fs.existsSync(at(iosDir)) ? fs.readdirSync(at(iosDir)).find((f) => f.endsWith('.xcodeproj') && f !== 'Pods.xcodeproj') : null;
if (xc) {
  const proj = read(iosDir, xc, 'project.pbxproj');
  info.bundleIds = all(proj, /PRODUCT_BUNDLE_IDENTIFIER = ([^;]+);/g).filter((b) => !/tests$/i.test(b));
  info.iosMinimum = all(proj, /IPHONEOS_DEPLOYMENT_TARGET = ([^;]+);/g);
  if (info.bundleIds.some((b) => /^com\.example\b|^org\.reactjs\.native\.example/.test(b))) fix.push('The iPhone bundle id is still the example one. Choose a real one (it can never change after release): prepare.mjs --bundle-id');
  item('App id, iPhone');
  if (info.iosMinimum.some((v) => parseFloat(v) < 15)) fix.push(`iOS minimum is ${info.iosMinimum.join(', ')}. Codemagic's newest Xcode refused anything under 15.0: use prepare.mjs --ios-min 15.0`);
  const plist = plists(dir, iosDir, proj).map((f) => read(f)).join('');
  item('Oldest iPhone version');
  const icon = iconProblem(dir, iosDir, proj);
  if (icon) fix.push(`${icon} Apple refuses the upload without a good one. ${info.kind === 'flutter' ? 'Use the flutter_launcher_icons package' : 'Run prepare.mjs --icon <picture>'} (PNG, 1024x1024, no see-through parts).`);
  item('App icon');
  // Apple refuses a permission without a reason, and `ios-try` would only find it after some minutes in the cloud.
  const empty = [...plist.matchAll(/<key>(NS\w+UsageDescription)<\/key>\s*(?:<string\s*\/>|<string>([^<]*)<\/string>)/g)].filter((m) => (m[2] ?? '').trim().length < 10 || /^(todo|test|lorem|description|\$\()/i.test(m[2].trim())).map((m) => m[1]);
  if (empty.length) fix.push(`Info.plist asks for a permission without a real reason: ${empty.join(', ')}. Apple refuses that. The app does not use it? Remove the two lines. Otherwise write in one sentence what it is for.`);
  item('Permission texts');
  info.version ??= proj.match(/MARKETING_VERSION = "?([\d.]+)/)?.[1];
  info.encryptionAnswered = (plist + proj).includes('ITSAppUsesNonExemptEncryption');
  if (!info.encryptionAnswered) ask.push('Does the app use encryption beyond HTTPS and what iOS itself provides? If not: prepare.mjs --only-standard-encryption stops Apple asking on every build.');
  item('Encryption answer');
  if (info.kind === 'flutter' && !has('ios', 'Podfile') && pubspec.match(/^dependencies:/m)) fix.push('No ios/Podfile, so plug-ins keep their own old iOS minimum: prepare.mjs --ios-min 15.0 adds one.');
  if (info.kind === 'flutter') item('Podfile');
  if (/TARGETED_DEVICE_FAMILY = "1,2"/.test(proj)) ask.push('The app says it runs on iPad too, so Apple will want iPad pictures and will test it there. Keep iPad, or make it iPhone only?');
} else if (info.kind === 'expo') {
  let e; try { e = JSON.parse(read('app.json')); e = e.expo ?? e; } catch {}
  if (!e || ['app.config.js', 'app.config.ts'].some((f) => has(f))) ask.push('The Expo settings are in code. Check that ios.bundleIdentifier and android.package are set there.');
  else {
    info.bundleIds = [e.ios?.bundleIdentifier].filter(Boolean); info.androidId = e.android?.package; info.version = e.version;
    if (!info.bundleIds.length) fix.push('app.json has no ios.bundleIdentifier. The build cannot ask for it. prepare.mjs --bundle-id writes it there.');
    const pic = e.ios?.icon ?? e.icon;
    if (!pic || (typeof pic === 'string' && !has(pic))) fix.push('app.json has no app icon ("icon"), or the file is missing. Apple refuses the upload without one: PNG, 1024x1024.');
    if (!info.androidId) fix.push('app.json has no android.package. prepare.mjs --bundle-id writes it there.');
    info.encryptionAnswered = e.ios?.config?.usesNonExemptEncryption !== undefined || e.ios?.infoPlist?.ITSAppUsesNonExemptEncryption !== undefined;
    if (!info.encryptionAnswered) ask.push('Does the app use encryption beyond HTTPS and what iOS itself provides? If not: prepare.mjs --only-standard-encryption stops Apple asking on every build.');
  }
} else if (info.kind !== 'unknown') fix.push(`No iPhone project found in ${iosDir}. ${{ flutter: 'Run "flutter create --platforms=ios ."', capacitor: 'Run "npx cap add ios"' }[info.kind] ?? ''}`);
item(xc ? 'iPad or iPhone only' : info.kind === 'expo' ? 'Expo settings: app id, icon, encryption' : 'iPhone project');

// Android.
const gradle = read('android', 'app', 'build.gradle.kts') || read('android', 'app', 'build.gradle') || read('app', 'build.gradle.kts') || read('app', 'build.gradle');
if (gradle) {
  info.androidId = (gradle.match(/applicationId\s*=?\s*["']([^"']+)/) ?? [])[1];
  if (/^com\.example\b/.test(info.androidId ?? '')) fix.push('The Android application id is still com.example, which Google Play refuses: prepare.mjs --bundle-id');
  if (info.kind === 'flutter') info.androidSigning = /key\.properties|CM_KEYSTORE/.test(gradle) ? 'reads an upload key' : 'debug key only';
  if (info.androidSigning === 'debug key only') fix.push('Android release builds use the debug key, which Google Play refuses: prepare.mjs --android-signing');
}
if (gradle) {
  // Google Play refuses an upload that aims at an older Android. A name instead of a number comes from the framework, and aab.mjs looks at the finished app.
  const aim = Number([gradle, read('android', 'variables.gradle'), read('android', 'build.gradle'), read('android', 'build.gradle.kts')].join('\n').match(/targetSdk(?:Version)?\s*=?\s*(\d+)/)?.[1]);
  if (aim && aim < TARGET) fix.push(`The Android app aims at API level ${aim}, and Google Play wants ${TARGET}. Raise targetSdk in the android folder.`);
}
if (gradle) item('App id, signing and Android version');

if (info.kind === 'flutter') {
  info.version = (pubspec.match(/^version:\s*(\S+)/m) ?? [])[1];
  try {
    const cmd = flutter(dir), out = execFileSync(cmd.includes(' ') ? `"${cmd}"` : cmd, ['--version', '--machine'], { encoding: 'utf8', shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'ignore'] });
    info.flutter = JSON.parse(out.slice(out.indexOf('{'))).frameworkVersion;
  } catch { ask.push('Flutter was not found on this computer. Which Flutter version do you build with? Pin exactly that one.'); }

  // Values the app only gets at build time: missing on the build machine unless passed on.
  const names = new Set(); let online = false;
  const walk = (d) => { for (const e of fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }) : []) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith('.dart')) {
      const code = fs.readFileSync(p, 'utf8'); online ||= /package:(http|dio|web_socket_channel|graphql|chopper)\/|\bHttpClient\(|\bImage\.network\(|\bNetworkImage\(/.test(code);
      for (const m of code.matchAll(/fromEnvironment\(\s*['"]([A-Za-z_]\w*)['"]/g)) names.add(m[1]);
    }
  } };
  walk(at('lib'));
  if (names.size) { info.buildValues = [...names]; ask.push(`The code reads build-time values: ${[...names].join(', ')}. Any without a good default must be saved in the build service: prepare.mjs --define NAME,NAME`); }

  // Flutter gives this permission to test builds only, so it works here and fails in the store version.
  if (online && gradle && !read('android', 'app', 'src', 'main', 'AndroidManifest.xml').includes('android.permission.INTERNET')) ask.push('The app uses the internet, but android/app/src/main/AndroidManifest.xml has no INTERNET permission. Add <uses-permission android:name="android.permission.INTERNET"/>: without it the store version may not get online.');
}
if (info.kind === 'flutter') item('Flutter version, build values, internet permission');

// Built with Xcode 27 and without Apple's new start-up, an app builds, uploads and then closes at once on iOS 27.
if (xc || info.kind === 'expo') {
  info.newStart = newStart(dir, info.kind, info.flutter);
  const xcode27 = [/^\s*xcode:\s*(latest|edge|27)/m.test(read('codemagic.yaml')) && 'codemagic.yaml', /runs-on: xcode-/.test(read('.github', 'workflows', 'launch.yml')) && 'launch.yml'].filter(Boolean);
  const how = info.kind === 'flutter' ? 'Update to Flutter 3.41 or newer' : info.kind === 'native' ? 'Add a scene manifest' : 'Update the framework and take over its new SceneDelegate';
  if (info.newStart === false && xcode27.length) fix.push(`THE APP WOULD NOT OPEN on iOS 27: ${xcode27.join(' and ')} uses Xcode 27, and this app still has Apple's old start-up. Run prepare.mjs again with --force: it then uses Xcode ${OLD_XCODE}. See "The app closes at once" in references/errors.md.`);
  if (info.newStart === false && Date.now() >= Date.UTC(2027, 2, 15)) fix.push(`Apple's old start-up is not accepted any more: from April 2027 every app needs Xcode 27. ${how}, then run prepare.mjs again with --force.`);
  else if (info.newStart === false) ask.push(`The app has Apple's old start-up, so it must be built with Xcode ${OLD_XCODE}. Apple takes that until April 2027. ${how} before then, and test it well.`);
  if (info.newStart === null) ask.push('Could not see whether this app has Apple\'s new start-up (UIScene). Install the packages (npm install) and check again.');
}
if (xc || info.kind === 'expo') item('Opens on the newest iOS');

// Files the app needs that git leaves out, so the build machine will not have them.
const needed = ['.env', 'android/app/google-services.json', 'ios/Runner/GoogleService-Info.plist', 'lib/firebase_options.dart'];
const left = needed.filter((f) => has(f) && git('check-ignore', f));
if (left.length) ask.push(`On this computer but not on GitHub: ${left.join(', ')}. If the app needs them to build, see "missing file" in references/errors.md.`);
item('Files the build needs are in git');

// Secrets that are on GitHub already.
const leaked = git('ls-files').split('\n').filter((f) => /\.(p8|p12|jks|keystore|mobileprovision)$|(^|\/)key\.properties$/i.test(f) && !/(^|\/)debug\.keystore$/i.test(f)); // React Native ships its debug key on purpose: it is public and signs nothing for the store
if (leaked.length) fix.unshift(`SECRET FILES ARE IN GIT: ${leaked.join(', ')}. Stop using these keys and make new ones: deleting the file does not remove it from the history.`);
item('No keys in git');

// The icon that came with the template. Fine for a first test build, but not for the store.
const PLAIN = ['a7b7b6229e6b73866ff6de90569182789e9ab743', 'fbe0fbf086ad85f6c4de44f643cd26669dbc2834']; // Capacitor 9, Expo 58
if (['ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', 'assets/icon.png'].some((f) => has(f) && PLAIN.includes(createHash('sha1').update(fs.readFileSync(at(f))).digest('hex')))) ask.push(`The app still has the ${info.kind === 'expo' ? 'Expo' : 'Capacitor'} template's icon. Fine for a first test build, but Apple refuses it in the review: replace it before.`);

if (info.kind === 'flutter') {
  const icon = (sum, ...f) => has(...f) && createHash('sha1').update(fs.readFileSync(at(...f))).digest('hex') === sum;
  if (icon('7b0546f328068d8701df0cb849f6f1106edab1e8', 'ios', 'Runner', 'Assets.xcassets', 'AppIcon.appiconset', 'Icon-App-1024x1024@1x.png') || icon('dd0452802ca0cd6c81b9b5982aeb56b051b73829', 'android', 'app', 'src', 'main', 'res', 'mipmap-xxxhdpi', 'ic_launcher.png')) ask.push("The app still has Flutter's own icon. Fine for a first test build, but Apple refuses it: replace it before review.");
}

info.codemagicFile = has('codemagic.yaml');
info.githubFile = has('.github', 'workflows', 'launch.yml');
item('Icon is your own');

// The build files were right for the project when they were written. Is that still so?
const files = [['codemagic.yaml', read('codemagic.yaml')], ['launch.yml', read('.github', 'workflows', 'launch.yml')]].filter(([, t]) => t.includes('ios-testflight'));
for (const [name, t] of files) {
  const old = [], java = Number(t.match(/java(?:-version)?: (\d+)/)?.[1]), node = t.match(/node(?:-version)?: (\d[\d.]*)/)?.[1], fl = t.match(/flutter(?:-version)?: (\d[\d.]*)/)?.[1];
  if (java && java < javaFor(dir)) old.push(`Java ${java}, the app needs ${javaFor(dir)}`);
  if (node && !nodeFor(dir, node).ok) old.push(`Node ${node}, the app needs ${nodeFor(dir, node).node}`);
  if (fl && info.flutter && fl !== info.flutter) old.push(`Flutter ${fl}, this computer has ${info.flutter}`);
  const ids = info.bundleIds ?? [];
  if (ids.length && !ids.some((i) => t.includes(i))) old.push('another app id');
  if (old.length) fix.push(`${name} does not fit the app any more: ${old.join('; ')}. Run prepare.mjs again with --force and the same options.`);
}
if (files.length) item('Build files fit the app');

if (args.includes('--json')) console.log(JSON.stringify({ dir, ...info, items, fix, ask }, null, 2));
else {
  console.log(`Project: ${dir}`);
  for (const [k, v] of Object.entries(info)) console.log(`  ${k}: ${Array.isArray(v) ? v.join(', ') : v}`);
  console.log('\nChecklist:'); items.forEach((i) => console.log(`  ${{ ok: 'ok ', ask: 'ask', fix: 'FIX' }[i.state]} ${i.name}`));
  console.log(fix.length ? '\nFix first:' : '\nNothing blocks a build.'); fix.forEach((f) => console.log('  - ' + f));
  if (ask.length) { console.log('\nAsk or decide:'); ask.forEach((f) => console.log('  - ' + f)); }
}
