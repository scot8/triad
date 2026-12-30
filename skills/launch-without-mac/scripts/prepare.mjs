#!/usr/bin/env node
// Writes the build files (Flutter, React Native, Expo, Capacitor, native) and makes the small project fixes it is told to make:
//   codemagic.yaml for Codemagic, .github/workflows/launch.yml for GitHub Actions
// A com.example id in the project is replaced by --bundle-id. Any other id is left alone.
// node prepare.mjs --name "My App" --bundle-id com.me.app [options]
//   --dir <folder>               project folder (default: here)
//   --flutter 3.35.3             Flutter only, and needed there: your exact version
//   --node 22 / --scheme <name>  other apps: Node version, Xcode scheme (both are found by themselves)
//   --api                        all secrets come from variables that codemagic.mjs setup saves (no website form)
//   --service <which>            codemagic, github or both (default both: GitHub takes over when Codemagic's free minutes are used up)
//   --slug <word>                prefix for the names used in Codemagic (default: from --name)
//   --offset <n>                 added to every build number, for an app whose newest one is already higher
//   --mac <name>                 GitHub's Mac for ios-check and ios-testflight: macos-latest or xcode-27
//   --define A,B                 build-time values, saved in Codemagic group <slug>_config and as GitHub secrets
//   --on-push [branch]           build on every push (default: only when you press the button)
//   --android                    add the Android workflow
//   --play <track>               also upload to Google Play as a draft (internal, alpha, beta)
//   --ios-min 15.0               raise the iOS minimum in the project files
//   --android-signing            make Android release builds use android/key.properties
//   --only-standard-encryption   answer Apple's encryption question (ask the person first)
//   --icon <picture.png>         use this 1024x1024 picture as the iPhone and iPad icon (not for Flutter and Expo, they have their own way)
//   --force                      replace build files that are already there
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { javaFor, newStart, nodeFor, OLD_XCODE, plists, png } from './tools.mjs';

const argv = process.argv.slice(2), o = {};
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) die(`Did not understand "${argv[i]}"`);
  const next = argv[i + 1];
  o[argv[i].slice(2)] = next && !next.startsWith('--') ? argv[++i] : true;
}
function die(m) { console.error('STOP: ' + m); process.exit(1); }
const known = ['name', 'bundle-id', 'flutter', 'dir', 'slug', 'offset', 'define', 'on-push', 'android', 'play', 'ios-min', 'android-signing', 'only-standard-encryption', 'force', 'api', 'scheme', 'node', 'service', 'mac', 'icon'];
for (const k in o) if (!known.includes(k)) die(`Unknown option --${k}`);

const dir = path.resolve(o.dir ?? '.'), at = (...p) => path.join(dir, ...p);

// What kind of app is this?
let pkg = {}; try { pkg = JSON.parse(fs.readFileSync(at('package.json'), 'utf8')); } catch {}
const deps = { ...pkg.dependencies, ...pkg.devDependencies };
const kind = fs.existsSync(at('pubspec.yaml')) ? 'flutter' : deps.expo ? 'expo' : deps['react-native'] ? 'react-native' : deps['@capacitor/core'] ? 'capacitor'
  : fs.existsSync(dir) && (fs.readdirSync(dir).some((f) => /\.xc(odeproj|workspace)$/.test(f)) || fs.existsSync(at('ios')) || fs.existsSync(at('gradlew'))) ? 'native' : die('No app found in ' + dir);
const flutter = kind === 'flutter';

// The steps that differ between app types. Everything about signing and uploading is the same for all.
function pieces() {
  const step = (name, script) => `- name: ${name}\n  script: ${script}`;
  const js = step('Install packages', fs.existsSync(at('pnpm-lock.yaml')) ? 'npx -y pnpm install --frozen-lockfile' : fs.existsSync(at('yarn.lock')) ? 'yarn install'
    : ['bun.lock', 'bun.lockb'].some((f) => fs.existsSync(at(f))) ? 'npx -y bun install' : fs.existsSync(at('package-lock.json')) ? 'npm ci' : 'npm install');
  const pods = (d) => step('Install pods', `if [ -f ${d}/Podfile ]; then cd ${d} && pod install; else echo "No Podfile"; fi`);
  const env = `node: ${typeof o.node === 'string' ? o.node : nodeFor(dir).node}`;
  const web = step('Build the web part', 'npm run build --if-present');
  const aab = 'android/app/build/outputs/bundle/release/*.aab', root = fs.existsSync(at('ios')) ? 'ios' : '.', droid = fs.existsSync(at('gradlew')) ? '.' : 'android';
  return {
    'react-native': { env, ios: 'ios', android: 'android', aab, setupIos: [js, pods('ios')], setupAndroid: [js] },
    expo: { env, ios: 'ios', android: 'android', aab, setupIos: [js, step('Make the iPhone project', 'CI=1 npx expo prebuild --platform ios --no-install'), pods('ios')], setupAndroid: [js, step('Make the Android project', 'CI=1 npx expo prebuild --platform android --no-install')] },
    capacitor: { env, ios: 'ios/App', android: 'android', aab, setupIos: [js, web, step('Copy the web part in', 'npx cap sync ios')], setupAndroid: [js, web, step('Copy the web part in', 'npx cap sync android')] },
    native: { env: '', ios: root, android: droid, aab: droid === '.' ? 'app/build/outputs/bundle/release/*.aab' : aab, setupIos: [pods(root)], setupAndroid: [] },
  }[kind];
}
const FIND = `- name: Find the Xcode project
  script: |
    P=$(find __IOS__ -maxdepth 1 -name '*.xcworkspace' | head -1); KIND=workspace
    if [ -z "$P" ]; then P=$(find __IOS__ -maxdepth 1 -name '*.xcodeproj' ! -name 'Pods.xcodeproj' | head -1); KIND=project; fi
    [ -n "$P" ] || { echo "No Xcode project in __IOS__"; exit 1; }
    SCHEME="__SCHEME__"; [ -n "$SCHEME" ] || { SCHEME=$(basename "$P"); SCHEME="\${SCHEME%.*}"; }
    echo "XCODE_KIND=$KIND" >> $CM_ENV
    echo "XCODE_PATH=$P" >> $CM_ENV
    echo "XCODE_SCHEME=$SCHEME" >> $CM_ENV
    echo "Using $KIND $P, scheme $SCHEME"`;

// Keeps a file's own line endings, so the change stays small.
function edit(file, change) {
  if (!fs.existsSync(at(file))) return false;
  const old = fs.readFileSync(at(file), 'utf8'), crlf = old.includes('\r\n');
  let s = change(old.replaceAll('\r\n', '\n'));
  if (crlf) s = s.replaceAll('\n', '\r\n');
  if (s === old) return false;
  fs.writeFileSync(at(file), s); console.log('changed ' + file); return true;
}

if (o['bundle-id']) {
  for (const k of ['name', 'bundle-id']) if (typeof o[k] !== 'string') die(`--${k} is needed`);
  if (!/^[A-Za-z][\w-]*(\.[A-Za-z0-9][\w-]*)+$/.test(o['bundle-id'])) die('That bundle id does not look right. Example: com.mycompany.myapp');
  if (/^com\.example\b/.test(o['bundle-id'])) die('com.example cannot be published. Choose your own bundle id.');
  if (/[\n"#:]/.test(o.name)) die('Leave quotes, # and : out of --name (it is only a label in Codemagic).');
  if (flutter && (typeof o.flutter !== 'string' || !/^\d+\.\d+\.\d+/.test(o.flutter))) die('--flutter needs the exact version, like 3.35.3 (flutter --version). "stable" changes under you.');
  // Set up before? Keep its secret names and build numbers, also when the app was renamed: the saved keys and Apple expect them.
  const old = ['codemagic.yaml', '.github/workflows/launch.yml'].map((f) => fs.existsSync(at(f)) ? fs.readFileSync(at(f), 'utf8') : '').join('\n');
  const oldSlug = old.match(/^\s*- ([a-z][a-z0-9_]*)_signing\b/m)?.[1], oldOffset = old.match(/\$\(\( (\d+) \+ \(\$\(date/)?.[1];
  if (!o.slug && oldSlug) console.log(`Kept the names from before: ${oldSlug}_... (--slug changes them)`);
  if (!o.offset && +oldOffset) console.log(`Kept the build number offset from before: ${oldOffset} (--offset changes it)`);
  const slug = o.slug ?? oldSlug ?? o.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  if (!/^[a-z][a-z0-9_]*$/.test(slug)) die('--slug must be small letters, numbers and _');
  const offset = String(o.offset ?? oldOffset ?? 0); if (!/^\d+$/.test(offset)) die('--offset must be a number');
  if (o.play && !['internal', 'alpha', 'beta'].includes(o.play)) die('--play must be internal, alpha or beta. Going public is done by hand in Play Console.');
  const defines = typeof o.define === 'string' ? o.define.split(',').map((s) => s.trim()) : [];
  if (defines.some((d) => !/^[A-Za-z_]\w*$/.test(d))) die('--define takes names only, never values');
  const service = o.service ?? 'both'; if (!['codemagic', 'github', 'both'].includes(service)) die('--service must be codemagic, github or both');
  const LAUNCH = '.github/workflows/launch.yml', files = { codemagic: 'codemagic.yaml', github: LAUNCH };
  const make = Object.keys(files).filter((k) => service === k || service === 'both');
  for (const k of make) if (fs.existsSync(at(files[k])) && !o.force) die(`${files[k]} is already there. Read it first; --force replaces it.`);

  const on = { api: !!o.api, website: !o.api, push: !!o['on-push'], android: !!(o.android || o.play), play: !!o.play, define: defines.length > 0 };
  on.androidgroups = on.play || on.define || on.api;
  const asset = (f) => fs.readFileSync(fileURLToPath(new URL('../assets/' + f, import.meta.url)), 'utf8').replaceAll('\r\n', '\n');
  // Minutes since 1 January 2025: always higher than before, whichever service builds. A counter would start again on the other one.
  const BUILD = `$(( ${offset} + ($(date +%s) - 1735689600) / 10 ))`;
  // From April 2027 Apple only takes apps built with Xcode 27. GitHub's xcode-27 Macs are still scarce, so change over in March.
  // An app with the old start-up does not open on iOS 27 when Xcode 27 built it. Xcode 26 is right for those, on both services.
  const fresh = newStart(dir, kind, o.flutter) === true, oldMac = old.match(/runs-on: (\S+)/)?.[1].match(/^xcode-\d+/)?.[0]; // the first job's Mac: a later one always uses xcode-27
  if (!fresh) console.log(`This app has Apple's old start-up, so it is built with Xcode ${OLD_XCODE}. Apple takes that until April 2027: "The app closes at once" in references/errors.md.`);
  if (!fresh && /^xcode-/.test(o.mac ?? '')) die('--mac xcode-27 would make an app that does not open on iOS 27.');
  const mac = o.mac ?? (fresh ? oldMac ?? (Date.now() < Date.UTC(2027, 2, 1) ? 'macos-latest' : 'xcode-27') : 'macos-26');
  if (!/^(macos|xcode)-[a-z0-9-]+$/.test(mac)) die('--mac must be macos-latest or xcode-27');
  const fill = { NAME: o.name, JAVA: javaFor(dir), MAC: mac, TRY_MAC: fresh ? 'macos-latest' : 'macos-26', RELEASE_MAC: fresh ? 'xcode-27' : 'macos-26', XCODE: fresh ? 'latest' : `${OLD_XCODE} # not newer: this app has the old start-up and would not open on iOS 27`, BUNDLE_ID: o['bundle-id'], FLUTTER: o.flutter ?? '', TRACK: o.play || '', BUILD,
    BRANCH: typeof o['on-push'] === 'string' ? o['on-push'] : 'main', DEFINES: defines.map((d) => ` --dart-define=${d}="$${d}"`).join('') };
  const p = flutter ? { aab: 'build/app/outputs/bundle/release/*.aab' } : pieces();

  for (const target of make) {
    const github = target === 'github', use = { ...on, push: on.push && target === make[0] }; // only one of the two may build a push
    let t = asset(`${target}.${flutter ? 'flutter' : 'other'}.${github ? 'yml' : 'yaml'}`);
    // Put a block where its marker stands, at the marker's indentation. An empty block takes its line away.
    const block = (mark, text) => { t = t.replace(new RegExp(`^( *)__${mark}__\\n`, 'gm'), (_, pad) => text ? text.split('\n').map((l) => l && pad + l).join('\n') + '\n' : ''); };
    const steps = (l) => github ? l.join('\n').replace(/^( *)script: /gm, '$1run: ').replaceAll('$CM_ENV', '$GITHUB_ENV') : l.join('\n');
    if (github) {
      const shared = asset('github.steps.yml');
      for (const k of ['SIGN', 'UPLOAD', 'AFTER_ANDROID']) block(k, shared.match(new RegExp(`^#<${k}>\\n([\\s\\S]*?)\\n#</${k}>`, 'm'))[1]);
      block('DEFINE_ENV', defines.map((d) => `${d}: \${{ secrets.${d} }}`).join('\n'));
      block('NODE', p.env && `- uses: actions/setup-node@v7\n  with:\n    node-version: ${p.env.replace('node: ', '')}`);
    }
    for (const k of ['androidgroups', 'android', 'push', 'play', 'define', 'api', 'website'])
      t = t.replace(new RegExp(`^ *#<${k}>\\n([\\s\\S]*?)^ *#</${k}>\\n`, 'gm'), use[k] ? '$1' : '');
    if (!flutter) {
      block('ENV', p.env); block('SETUP_IOS', steps(p.setupIos)); block('SETUP_ANDROID', steps(p.setupAndroid)); block('FIND', steps([FIND]));
      t = t.replaceAll('__IOS__', p.ios).replaceAll('__ANDROID__', p.android).replaceAll('__SCHEME__', typeof o.scheme === 'string' ? o.scheme : '');
    }
    t = t.replaceAll('__AAB__', p.aab).replaceAll('__SLUG___', slug + '_').replace(/__([A-Z_]+?)__/g, (_, k) => fill[k] ?? die('template: ' + k));
    fs.mkdirSync(path.dirname(at(files[target])), { recursive: true });
    fs.writeFileSync(at(files[target]), t); console.log('wrote ' + files[target]);
  }

  // ios-try runs this on the cloud Mac, so it has to be in the project.
  fs.mkdirSync(at('.launch'), { recursive: true });
  const never = '../checks/never-reject/';
  for (const [from, to] of [['../assets/try-ios.sh', 'try-ios.sh'], ['../assets/open-ios.sh', 'open-ios.sh'], [never + 'scripts/simulator_review.py', 'simulator_review.py'], [never + 'LICENSE', 'simulator_review.LICENSE']])
    fs.writeFileSync(at('.launch', to), fs.readFileSync(fileURLToPath(new URL(from, import.meta.url)), 'utf8').replaceAll('\r\n', '\n')); // a Mac cannot run Windows line endings
  console.log('wrote .launch/try-ios.sh, open-ios.sh and simulator_review.py');
  if (on.push) console.log('Note: a build on every push goes out without asking ready.mjs. Run ready.mjs before you push.');

  const script = (f) => fileURLToPath(new URL(f, import.meta.url)).replaceAll('\\', '/');
  const keyArgs = `${on.android ? ` --android --slug ${slug}` : ''}${on.play ? ' --play <service-account.json>' : ''}`;
  if (make.includes('github')) console.log(`\nNext, for GitHub:\n  node "${script('github.mjs')}" setup${keyArgs}`);
  if (make.includes('codemagic') && on.api) {
    console.log(`\nNext, for Codemagic:\n  node "${script('codemagic.mjs')}" setup --slug ${slug}${keyArgs.replace(` --slug ${slug}`, '')}`);
  } else if (make.includes('codemagic')) {
    console.log('\nNames to use in Codemagic, exactly like this:');
    console.log(`  Apple key name:        ${slug}_asc`);
    console.log(`  Variable group:        ${slug}_signing   with secret CERTIFICATE_PRIVATE_KEY`);
    if (on.android) console.log(`  Android keystore name: ${slug}_keystore`);
    if (on.play) console.log(`  Variable group:        ${slug}_play      with secret GOOGLE_PLAY_SERVICE_ACCOUNT_CREDENTIALS`);
  }
  if (on.define) console.log(`\nAlso save ${defines.join(', ')}:${make.includes('codemagic') ? `\n  Codemagic group ${slug}_config (codemagic.mjs secret, or the website)` : ''}${make.includes('github') ? '\n  GitHub (github.mjs secret)' : ''}`);
}

// Where the iPhone project and its Info.plist are. Expo makes both during the build.
const iosDir = flutter ? 'ios' : pieces().ios;
const xcode = fs.existsSync(at(iosDir)) && fs.readdirSync(at(iosDir)).find((f) => f.endsWith('.xcodeproj') && f !== 'Pods.xcodeproj');
const pbx = xcode && path.posix.join(iosDir, xcode, 'project.pbxproj');

if (o['bundle-id'] && kind !== 'expo') {
  const id = o['bundle-id'], droid = id.replaceAll('-', '_').toLowerCase();
  if (pbx) edit(pbx, (s) => s.replace(/(PRODUCT_BUNDLE_IDENTIFIER = )(?:"?com\.example\.[\w.-]*?(\.RunnerTests)?"?|"org\.reactjs\.native\.example\.[^"]*");/g, (_, a, t) => `${a}"${id}${t ?? ''}";`));
  for (const f of ['android/app/build.gradle.kts', 'android/app/build.gradle', 'app/build.gradle.kts', 'app/build.gradle'])
    if (edit(f, (s) => s.replace(/(applicationId\s*=?\s*["'])com\.example\.[\w.]+/, `$1${droid}`)) && droid !== id) console.log(`Android does not allow "-", so there the id is ${droid}`);
}

if (o['ios-min']) {
  const min = String(o['ios-min']); if (!/^\d+\.\d+$/.test(min)) die('--ios-min looks like 15.0');
  const up = (v) => (parseFloat(v) < parseFloat(min) ? min : v);
  if (pbx) edit(pbx, (s) => s.replace(/(IPHONEOS_DEPLOYMENT_TARGET = )([\d.]+);/g, (_, a, v) => `${a}${up(v)};`));
  edit('ios/Flutter/AppFrameworkInfo.plist', (s) => s.replace(/(<key>MinimumOSVersion<\/key>\s*<string>)([\d.]+)/, (_, a, v) => a + up(v)));
  // Without a Podfile, plug-ins keep their own old minimum and the newest Xcode refuses them.
  if (flutter && fs.existsSync(at('ios')) && !fs.existsSync(at('ios/Podfile'))) {
    fs.copyFileSync(fileURLToPath(new URL('../assets/Podfile.flutter', import.meta.url)), at('ios/Podfile')); console.log('added ios/Podfile');
  }
  edit('ios/Podfile', (s) => s.replace(/^#?\s*platform :ios, '([\d.]+)'/m, (_, v) => `platform :ios, '${up(v)}'`));
}

if (o['android-signing'] && !flutter) console.log('No Android signing change needed: the build passes the key in by itself.');
else if (o['android-signing']) {
  const once = (s, re, to) => { if ((s.match(new RegExp(re, 'gm')) ?? []).length !== 1) die('This build.gradle is not the usual one. Do it by hand: references/android.md, "Signing".'); return s.replace(new RegExp(re, 'm'), to); };
  const note = '// The Play upload key, if android/key.properties is there (never committed).\n';
  const kts = edit('android/app/build.gradle.kts', (s) => {
    if (s.includes('key.properties')) return s;
    s = once(s, '^( *)signingConfig = signingConfigs\\.getByName\\("debug"\\)', '$1signingConfig = signingConfigs.getByName(if (keys.isEmpty) "debug" else "release")');
    s = once(s, '^    buildTypes \\{', `    signingConfigs {
        if (!keys.isEmpty) {
            create("release") {
                storeFile = rootProject.file(keys.getProperty("storeFile"))
                storePassword = keys.getProperty("storePassword")
                keyAlias = keys.getProperty("keyAlias")
                keyPassword = keys.getProperty("keyPassword")
            }
        }
    }

    buildTypes {`);
    return `import java.util.Properties\n\n${note}val keys = Properties().apply {
    val file = rootProject.file("key.properties")
    if (file.exists()) file.inputStream().use { load(it) }
}\n\n${s}`;
  });
  if (!kts) edit('android/app/build.gradle', (s) => {
    if (s.includes('key.properties')) return s;
    s = once(s, '^( *)signingConfig( =)? signingConfigs\\.debug', '$1signingConfig$2 keys.isEmpty() ? signingConfigs.debug : signingConfigs.release');
    s = once(s, '^    buildTypes \\{', `    signingConfigs {
        if (!keys.isEmpty()) {
            release {
                storeFile rootProject.file(keys['storeFile'])
                storePassword keys['storePassword']
                keyAlias keys['keyAlias']
                keyPassword keys['keyPassword']
            }
        }
    }

    buildTypes {`);
    return once(s, '^android \\{', `${note}def keys = new Properties()
def keysFile = rootProject.file('key.properties')
if (keysFile.exists()) keysFile.withInputStream { keys.load(it) }\n\nandroid {`);
  });
}

// Expo makes the iPhone and Android projects itself and takes the app id from app.json. An id that is there stays.
if (o['bundle-id'] && kind === 'expo') edit('app.json', (s) => {
  const j = JSON.parse(s), e = j.expo ?? j, had = JSON.stringify([e.ios, e.android]);
  e.ios = { ...e.ios, bundleIdentifier: e.ios?.bundleIdentifier ?? o['bundle-id'] };
  e.android = { ...e.android, package: e.android?.package ?? o['bundle-id'].replaceAll('-', '_') }; // Android allows no hyphen
  return had === JSON.stringify([e.ios, e.android]) ? s : JSON.stringify(j, null, 2) + '\n';
});

if (o['only-standard-encryption'] && kind === 'expo') {
  if (!edit('app.json', (s) => { const j = JSON.parse(s), e = j.expo ?? j; e.ios = { ...e.ios, config: { ...e.ios?.config, usesNonExemptEncryption: false } }; return JSON.stringify(j, null, 2) + '\n'; }))
    console.log('No change in app.json. If you use app.config.js, set ios.config.usesNonExemptEncryption to false there.');
} else if (o['only-standard-encryption'] && xcode) {
  const proj = fs.readFileSync(at(pbx), 'utf8'), files = plists(dir, iosDir, proj);
  for (const f of files) edit(f, (s) => s.includes('ITSAppUsesNonExemptEncryption') ? s : s.replace(/<\/dict>\s*<\/plist>\s*$/, '\t<key>ITSAppUsesNonExemptEncryption</key>\n\t<false/>\n</dict>\n</plist>\n'));
  // No Info.plist: Xcode writes it from the project settings, so the answer goes there.
  if (!files.length && !proj.includes('ITSAppUsesNonExemptEncryption') && !edit(pbx, (s) => s.replaceAll('GENERATE_INFOPLIST_FILE = YES;', 'GENERATE_INFOPLIST_FILE = YES; INFOPLIST_KEY_ITSAppUsesNonExemptEncryption = NO;')))
    console.log('Found no Info.plist, so the encryption answer is not saved. Add ITSAppUsesNonExemptEncryption = NO in the app\'s Info.plist.');
}

if (o.icon) {
  if (flutter) die('For Flutter use the flutter_launcher_icons package: it makes the iPhone and the Android icons.');
  if (kind === 'expo') die('For Expo set "icon" in app.json.');
  const p = fs.existsSync(String(o.icon)) ? png(String(o.icon)) : die('There is no picture ' + o.icon);
  if (!p || p.w !== 1024 || p.h !== 1024) die('The icon must be a PNG of exactly 1024x1024.');
  if (p.alpha) die('The icon has a see-through layer, which Apple refuses. Save it without transparency.');
  const find = (d, deep) => fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory() && !/^(Pods|build|node_modules|\..*)$/.test(e.name)).flatMap((e) => (e.name.endsWith('.appiconset') ? [path.join(d, e.name)] : deep ? find(path.join(d, e.name), deep - 1) : []));
  const sets = find(at(iosDir), 5); if (sets.length !== 1) die(`Found ${sets.length} places for an icon in ${iosDir}, not one. Put it in with Xcode, or by hand.`);
  fs.copyFileSync(String(o.icon), path.join(sets[0], 'icon-1024.png'));
  fs.writeFileSync(path.join(sets[0], 'Contents.json'), JSON.stringify({ images: [{ filename: 'icon-1024.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }], info: { author: 'xcode', version: 1 } }, null, 2) + '\n');
  console.log('changed the iPhone and iPad icon. Android has its own: Android Studio > res > New > Image Asset.');
}

// A new app is often not in git yet, and the build services, the key checks and the records all need it.
if (spawnSync('git', ['-C', at('.'), 'rev-parse', '--git-dir']).status !== 0 && spawnSync('git', ['-C', at('.'), 'init', '-q', '-b', 'main']).status === 0) console.log('started a git repository (branch main). Nothing is committed or online yet');

// Keys must never reach GitHub. Results of the checks stay on this computer too.
const want = ['*.p8', '*.p12', '*.jks', '*.keystore', '*.mobileprovision', 'key.properties', '.launch/*', '!.launch/simulator_review.*', '!.launch/try-ios.sh', '!.launch/open-ios.sh'];
// This skill, installed inside the app, is not part of the app: left out of git.
want.push(...['.agents', '.claude'].map((d) => `${d}/skills/launch-without-mac`).filter((d) => fs.existsSync(at(d))));
const gi = fs.existsSync(at('.gitignore')) ? fs.readFileSync(at('.gitignore'), 'utf8') : '';
const add = want.filter((w) => !gi.split(/\r?\n/).includes(w));
if (add.length) {
  const nl = gi.includes('\r\n') ? '\r\n' : '\n';
  fs.writeFileSync(at('.gitignore'), gi + (gi && !gi.endsWith('\n') ? nl : '') + [gi ? nl + '# signing keys and check results' : '# signing keys and check results', ...add, ''].join(nl));
  console.log('added signing keys and check results to .gitignore');
}
