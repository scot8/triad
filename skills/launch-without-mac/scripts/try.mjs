#!/usr/bin/env node
// Try the app before a build: free, and on this computer. How to test well: references/testing.md
// node try.mjs                          which ways work for this app on this computer
// node try.mjs browser [-- options]     starts the app in the browser, with a page that shows it in phone sizes. Keeps running
// node try.mjs android [-- options]     starts an emulator, installs the app and does a reviewer's round with pictures
//        --avd <name>  which emulator      --apk <file>  use this file, do not build      --window  show the emulator
// node try.mjs do <step>                use the app on the emulator: shot | tap 540 1200 | text "hello" | swipe 540 1800 540 600 | back | open | log
// node try.mjs stop                     stops what this script started
// "-- options" go to the app's own build command, like: -- --dart-define=API_URL=http://localhost:8787
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { explain } from './explain.mjs';
import { flutter } from './tools.mjs';

const argv = process.argv.slice(2), cut = argv.indexOf('--'), pass = cut < 0 ? [] : argv.slice(cut + 1), a = cut < 0 ? argv : argv.slice(0, cut), cmd = a[0] ?? 'list';
const opt = (n) => { const i = a.indexOf('--' + n); return i < 0 ? undefined : a[i + 1] ?? true; };
const die = (m) => { console.error('STOP: ' + m); process.exit(1); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const has = (...p) => fs.existsSync(path.join(...p)), win = process.platform === 'win32';
const json = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };

const pkg = json('package.json'), deps = { ...pkg.dependencies, ...pkg.devDependencies };
const kind = has('pubspec.yaml') ? 'flutter' : deps.expo ? 'expo' : deps['react-native'] ? 'react-native' : deps['@capacitor/core'] ? 'capacitor' : has('gradlew') || has('ios') || fs.readdirSync('.').some((f) => f.endsWith('.xcodeproj')) ? 'native' : die('No app found in this folder.');
const STATE = path.join('.launch', 'try.json'), OUT = path.join('.launch', 'review-android');
const state = json(STATE), save = () => { fs.mkdirSync('.launch', { recursive: true }); fs.writeFileSync(STATE, JSON.stringify(state)); };

// .bat and .cmd files only start through the shell on Windows.
const quote = (s) => (/[\s&()"|<>^]/.test(s) ? `"${s.replaceAll('"', '\\"')}"` : s);
const start = (exe, args, o = {}) => (win && !/\.exe$/i.test(exe) ? spawn([exe, ...args].map(quote).join(' '), { shell: true, ...o }) : spawn(exe, args, o));
// On Windows a virus scanner or editor can hold a build file for a moment. That passes by itself.
const LOCKED = /being used by another process|FileSystemException: .*: Access is denied|Unable to delete (file|directory)/i;
async function build(exe, args, cwd, again = 2) {
  console.log('> ' + [path.basename(exe), ...args].join(' '));
  const p = start(exe, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] }); let out = '';
  p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d));
  const code = await new Promise((r) => { p.on('close', r); p.on('error', (e) => { out += e; r(1); }); });
  if (code !== 0 && LOCKED.test(out) && again) { console.log('Another program held a build file for a moment. Trying again.'); await sleep(5000); return build(exe, args, cwd, again - 1); }
  if (code !== 0) { const why = explain(out); console.log(out.trim().split('\n').slice(-30).join('\n') + (why ? '\n\n' + why : '')); die('The build failed. The reason is above. The emulator stays on: try.mjs stop ends it.'); }
}

// ---------- Android tools ----------
const props = ['android', '.'].map((d) => path.join(d, 'local.properties')).find((f) => fs.existsSync(f));
const sdk = [props && fs.readFileSync(props, 'utf8').match(/^sdk\.dir=(.+)$/m)?.[1].trim().replace(/\\(.)/g, '$1'), process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT,
  path.join(process.env.LOCALAPPDATA ?? '', 'Android', 'Sdk'), path.join(os.homedir(), 'Library/Android/sdk'), path.join(os.homedir(), 'Android/Sdk')].find((d) => d && has(d, 'platform-tools'));
const x = (n) => n + (win ? '.exe' : ''), ADB = sdk && path.join(sdk, 'platform-tools', x('adb')), EMU = sdk && path.join(sdk, 'emulator', x('emulator'));
const avds = () => (EMU && fs.existsSync(EMU) ? spawnSync(EMU, ['-list-avds'], { encoding: 'utf8' }).stdout.split(/\r?\n/).filter((l) => /^[\w.-]+$/.test(l)) : []);
const raw = (...c) => spawnSync(ADB, c, { encoding: 'utf8', maxBuffer: 1 << 28, timeout: c.includes('install') ? 180000 : 40000 });
const adb = (...c) => { const r = raw('-s', state.serial, ...c); return (r.stdout ?? '') + (r.stderr ?? ''); };
const sh = (...c) => adb('shell', ...c).trim();
function shot(name) {
  fs.mkdirSync(OUT, { recursive: true });
  const png = spawnSync(ADB, ['-s', state.serial, 'exec-out', 'screencap', '-p'], { maxBuffer: 1 << 28 }).stdout, f = path.join(OUT, name + '.png');
  if (!png?.length) die('No picture came back, so the emulator stopped. Run try.mjs android again, with another --avd if it happens twice.');
  fs.writeFileSync(f, png); return f;
}
const running = () => state.serial && raw('-s', state.serial, 'get-state').stdout.trim() === 'device' && raw('-s', state.serial, 'emu', 'avd', 'name').stdout.split('\n')[0].trim() === state.avd;

// ---------- which ways are there ----------
function browserWay() {
  if (kind === 'flutter') return has('web') ? '' : 'the project has no web part. After a yes: flutter create --platforms=web .';
  if (kind === 'expo') return deps['react-native-web'] ? '' : 'the web part is missing. After a yes: npx expo install react-dom react-native-web';
  if (kind === 'capacitor') return pkg.scripts?.dev || pkg.scripts?.start ? '' : 'package.json has no "dev" or "start"';
  return 'this kind of app has no browser version. Use the emulator';
}
function list() {
  const line = (ok, name, text) => console.log(`  ${ok ? 'ready' : 'no   '}  ${name.padEnd(22)}${text}`);
  const web = browserWay(), list = avds();
  console.log(`Ways to try this ${kind} app:`);
  line(!web, 'Browser', web || 'node try.mjs browser');
  line(list.length, 'Android emulator', list.length ? `node try.mjs android   (${list.join(', ')})` : sdk ? 'Android Studio is here, but no emulator yet: Device Manager > +' : 'needs Android Studio');
  const file = ['codemagic.yaml', '.github/workflows/launch.yml'].some((f) => has(f) && /ios-try/.test(fs.readFileSync(f, 'utf8')));
  line(file, 'iPhone simulator', `(only runs on a Mac, so on a cloud Mac) ${file ? 'node build.mjs ios-try, uses free build minutes' : 'first prepare.mjs, then build.mjs ios-try'}`);
  line(true, 'Real phone', 'Android: by cable or internal test track. iPhone: TestFlight');
  const servers = fs.readdirSync('.', { withFileTypes: true }).filter((d) => d.isDirectory() && !/^(\.|node_modules|build|ios|android|web)/.test(d.name))
    .filter((d) => ['wrangler.toml', 'wrangler.jsonc', 'wrangler.json', 'config.toml', 'docker-compose.yml', 'requirements.txt', 'go.mod', 'package.json'].some((f) => has(d.name, f))).map((d) => d.name);
  if (servers.length) console.log(`  The app may have its own server here: ${servers.join(', ')}. Run it on this computer with test data (testing.md).`);
}

// ---------- browser ----------
const SIZES = { 'iPhone SE': [375, 667], 'iPhone 17': [402, 874], 'Pixel 10': [412, 915], 'iPad': [820, 1180] };
const page = (url) => `<!doctype html><meta charset="utf-8"><title>Try the app</title><style>body{font:14px sans-serif;margin:12px;background:#ddd;overflow:hidden}button{padding:6px 10px;margin:0 6px 10px 0}iframe{display:block;border:8px solid #222;border-radius:28px;background:#fff}</style>
${Object.entries(SIZES).map(([n, [w, h]]) => `<button onclick="size(${w},${h})">${n}</button>`).join('')}<button onclick="size(+f.height,+f.width)">Turn</button><button onclick="f.src=f.src">Start again</button> Grey or empty at first? The first start can take half a minute.
<iframe id="f" width="402" height="874" src="${url}" allow="camera;microphone;geolocation;clipboard-write"></iframe><script>const f=document.getElementById('f');function size(w,h){f.width=w;f.height=h;f.style.transformOrigin='0 0';f.style.transform='scale('+Math.min(1,(innerHeight-70)/(h+16),(innerWidth-30)/(w+16))+')'}size(402,874);onresize=()=>size(+f.width,+f.height)</script>`;
async function browser() {
  const no = browserWay(); if (no) die('No browser version: ' + no + '.');
  const free = () => new Promise((r) => { const s = http.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });
  const port = await free(), env = { ...process.env, BROWSER: 'none', CI: '1' };
  const [exe, args] = kind === 'flutter' ? [flutter(process.cwd()) ?? die('Flutter was not found on this computer.'), ['run', '-d', 'web-server', '--web-hostname', 'localhost', '--web-port', String(port), ...pass]]
    : kind === 'expo' ? ['npx', ['expo', 'start', '--web', '--port', String(port), ...pass]] : ['npm', ['run', pkg.scripts.dev ? 'dev' : 'start', ...(pass.length ? ['--', ...pass] : [])]];
  const child = start(exe, args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
  const end = (code) => { if (win) spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F']); else child.kill(); process.exit(code); };
  let out = '', url = kind === 'capacitor' ? '' : `http://localhost:${port}`;
  const log = (d) => { out += d; process.stdout.write(d); if (!url) url = out.replace(/\x1b\[[0-9;]*m/g, '').match(/http:\/\/(?:localhost|127\.0\.0\.1):\d+/)?.[0] ?? ''; };
  child.stdout.on('data', log); child.stderr.on('data', log);
  child.on('close', (c) => { console.log(`The app stopped (${c}).`); process.exit(c ?? 1); });
  process.on('SIGINT', () => end(0)); process.on('SIGTERM', () => end(0));
  const t0 = Date.now();
  for (;;) {
    if (Date.now() - t0 > 5 * 60000) { console.error('STOP: The app did not start in 5 minutes.'); end(1); }
    // Flutter answers before the app is compiled, so also wait for its own words.
    if (url && (kind !== 'flutter' || /is being served at/.test(out)) && await fetch(url).then((r) => r.ok, () => false)) break;
    await sleep(500);
  }
  const s = http.createServer((q, r) => { if (q.method === 'POST' && q.url === '/stop') { r.end('ok'); return setTimeout(() => end(0), 100); } r.writeHead(200, { 'content-type': 'text/html' }); r.end(page(url)); });
  s.listen(0, '127.0.0.1', () => { state.page = `http://localhost:${s.address().port}`; save(); console.log(`\nReady.\n  In phone sizes:  ${state.page}\n  The app alone:   ${url}\nEnd it with: node try.mjs stop`); });
}

// ---------- Android ----------
async function emulator() {
  if (running()) return console.log(`Using ${state.avd}, already started.`);
  const names = avds(); if (!names.length) die(sdk ? 'There is no emulator yet. Android Studio > Device Manager > + makes one.' : 'Android Studio is not on this computer. Other ways: node try.mjs');
  const wish = opt('avd'); if (wish && !names.includes(wish)) die(`No emulator called ${wish}. There are: ${names.join(', ')}`);
  for (const avd of wish ? [wish] : names.reverse()) if (await boot(avd)) return;
  die('No emulator started. Is one open already, or is the disk full? Start it once in Android Studio > Device Manager to see why.');
}
async function boot(avd) {
  const before = new Set(raw('devices').stdout.match(/^emulator-\d+/gm) ?? []);
  // Read-only: nothing that happens in the test stays on the person's emulator.
  const p = spawn(EMU, ['-avd', avd, '-read-only', '-no-snapshot-save', '-no-boot-anim', '-no-audio', ...(a.includes('--window') ? [] : ['-no-window'])], { detached: true, stdio: 'ignore' });
  let gone = false; p.on('exit', () => (gone = true)); p.unref();
  console.log(`Starting ${avd}. This can take a minute or two.`);
  for (let i = 0; i < 120; i++) {
    await sleep(2000);
    const serial = (raw('devices').stdout.match(/^emulator-\d+/gm) ?? []).find((s) => !before.has(s));
    if (serial) { state.serial = serial; state.avd = avd; save(); if (sh('getprop', 'sys.boot_completed') === '1') { await sleep(2000); return true; } }
    if (gone) { console.log(`${avd} did not start.`); return false; }
  }
  die(`${avd} did not finish starting in 4 minutes. End it with: node try.mjs stop`);
}

async function makeApk() {
  if (opt('apk')) return opt('apk');
  const arm = process.arch === 'arm64', dir = has('gradlew') ? '.' : 'android', gradle = path.resolve(dir, win ? 'gradlew.bat' : 'gradlew');
  if (kind === 'flutter') {
    await build(flutter(process.cwd()) ?? die('Flutter was not found on this computer.'), ['build', 'apk', '--release', '--target-platform', arm ? 'android-arm64' : 'android-x64', ...pass]);
    return 'build/app/outputs/flutter-apk/app-release.apk';
  }
  if (!fs.existsSync(gradle)) die(kind === 'expo' ? 'There is no Android project yet. After a yes: npx expo prebuild --platform android' : 'There is no Android project here.');
  if (kind === 'capacitor') { if (pkg.scripts?.build) await build('npm', ['run', 'build']); await build('npx', ['cap', 'sync', 'android']); }
  // A React Native release is signed with the test key. Others would come out unsigned, and an emulator refuses that.
  const type = kind === 'expo' || kind === 'react-native' ? 'Release' : 'Debug', out = path.join(dir, 'app/build/outputs/apk', type.toLowerCase());
  await build(gradle, ['assemble' + type, ...(type === 'Release' ? [`-PreactNativeArchitectures=${arm ? 'arm64-v8a' : 'x86_64'}`] : []), ...pass], dir);
  return path.join(out, fs.readdirSync(out).find((f) => f.endsWith('.apk')) ?? die('No .apk in ' + out));
}

async function android() {
  const [apk] = await Promise.all([makeApk(), emulator()]);
  const tools = path.join(sdk, 'build-tools'), v = fs.readdirSync(tools).sort((p, q) => p.localeCompare(q, 'en', { numeric: true })).at(-1);
  const info = spawnSync(path.join(tools, v, x('aapt')), ['dump', 'badging', apk], { encoding: 'utf8', maxBuffer: 1 << 28 }).stdout;
  const id = info.match(/^package: name='([^']+)'/m)?.[1] ?? die('Could not read ' + apk); state.app = id; state.activity = info.match(/^launchable-activity: name='([^']+)'/m)?.[1]; save();
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
  adb('uninstall', id); const put = adb('install', '-t', apk); if (!/Success/.test(put)) die('The app could not be installed: ' + put.trim().slice(-400));
  adb('logcat', '-b', 'all', '-c');

  const report = [], open = () => { sh('am', 'force-stop', id); return sh('am', 'start', '-W', '-n', `${id}/${state.activity}`); };
  async function round(name, file, prepare) {
    prepare?.(); await sleep(500); open(); await sleep(4000);
    const alive = !!sh('pidof', id), front = sh('dumpsys', 'window').match(/mCurrentFocus=.*/)?.[0] ?? '';
    const ok = alive && !/Application Not Responding|Application Error/.test(front);
    shot(ok ? file : file + '-FAILED'); report.push(`[${ok ? 'PASS' : 'FAIL'}] ${name}${ok ? '' : ': the app stopped or did not answer'}${ok && !front.includes(id) ? ' (something else is in front: look at the picture)' : ''}`); console.log(report.at(-1));
  }
  const asks = [...sh('dumpsys', 'package', id).matchAll(/^\s+(android\.permission\.[A-Z_]+): granted=\w+, flags/gm)].map((m) => m[1]);
  await round('first start after installing', '01-first-start');
  await round(`all permissions refused (${new Set(asks).size})`, '02-permissions-refused', () => { for (const p of new Set(asks)) { sh('pm', 'revoke', id, p); sh('pm', 'set-permission-flags', id, p, 'user-set', 'user-fixed'); } });
  await round('dark mode', '03-dark', () => sh('cmd', 'uimode', 'night', 'yes')); sh('cmd', 'uimode', 'night', 'no');
  await round('largest text', '04-large-text', () => sh('settings', 'put', 'system', 'font_scale', '2.0')); sh('settings', 'put', 'system', 'font_scale', '1.0');
  await round('no internet', '05-no-internet', () => sh('cmd', 'connectivity', 'airplane-mode', 'enable')); sh('cmd', 'connectivity', 'airplane-mode', 'disable');
  const [w] = sh('wm', 'size').match(/\d+(?=x)/) ?? [1080]; // only smaller than the real screen: a larger one can crash the emulator
  await round('tablet size', '06-tablet', () => { sh('wm', 'size', `${w}x${Math.round(w * 1.6)}`); sh('wm', 'density', String(Math.round(w / 5))); }); sh('wm', 'size', 'reset'); sh('wm', 'density', 'reset');
  await round('second start', '07-second-start');
  const crash = adb('logcat', '-d', '-b', 'crash').split('\n').filter((l) => /^\d/.test(l)), mine = crash.join('\n').includes(id);
  report.push(mine ? '[FAIL] crash log: the app crashed, see crash.txt' : '[PASS] crash log: empty'); console.log(report.at(-1));
  if (mine) fs.writeFileSync(path.join(OUT, 'crash.txt'), crash.join('\n'));
  fs.writeFileSync(path.join(OUT, 'report.txt'), report.join('\n') + '\n');
  console.log(`\nLook at every picture in ${OUT}. Then use the app: node try.mjs do shot | tap <x> <y> | text "..." | back. End it with: node try.mjs stop`);
  if (report.some((r) => r.startsWith('[FAIL]'))) process.exitCode = 1;
}

async function act() {
  if (!running()) die('No emulator is running from this script. Start with: node try.mjs android');
  const [, what, ...v] = a, num = v.map(Number), nums = (n) => (num.length === n && num.every(Number.isFinite) ? num.map(String) : die(`${what} needs ${n} numbers`));
  if (what === 'tap') sh('input', 'tap', ...nums(2));
  else if (what === 'swipe') sh('input', 'swipe', ...nums(4), '300');
  else if (what === 'text') sh(`input text '${(v[0] ?? die('What text?')).replaceAll("'", `'\\''`).replaceAll(' ', '%s')}'`);
  else if (what === 'back') sh('input', 'keyevent', '4');
  else if (what === 'open') sh('am', 'start', '-n', `${state.app}/${state.activity}`);
  else if (what === 'log') return console.log(adb('logcat', '-d', '-t', '400', '*:W').split('\n').filter((l) => /flutter|ReactNative|AndroidRuntime|chromium|Capacitor/i.test(l) || l.includes(state.app)).slice(-40).join('\n') || 'Nothing.');
  else if (what !== 'shot') die('Use: do shot | tap x y | swipe x1 y1 x2 y2 | text "..." | back | open | log');
  if (what !== 'shot') await sleep(1500);
  console.log(shot('now') + '   (' + sh('wm', 'size').split(':').pop().trim() + ')');
}

async function stop() {
  if (state.page) { const ok = await fetch(state.page + '/stop', { method: 'POST' }).then(() => true, () => false); console.log(ok ? 'Stopped the browser version.' : 'The browser version was not running.'); delete state.page; }
  if (state.serial) { const ok = running(); if (ok) adb('emu', 'kill'); console.log(ok ? `Stopped ${state.avd}.` : 'The emulator was not running.'); delete state.serial; }
  save();
}

await ({ list, browser, android, do: act, stop }[cmd] ?? (() => die('Use: try.mjs [browser | android | do <step> | stop]')))();
