// Finds the programs the checks need. Used by check.mjs, ready.mjs, try.mjs, codemagic.mjs and github.mjs.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const win = process.platform === 'win32';

// Flutter is often installed but not on the PATH. The project knows where it is.
export function flutter(dir) {
  const exe = win ? 'flutter.bat' : 'flutter', props = path.join(dir, 'android', 'local.properties');
  const sdk = fs.existsSync(props) ? fs.readFileSync(props, 'utf8').match(/^flutter\.sdk=(.+)$/m)?.[1].trim().replace(/\\(.)/g, '$1') : '';
  const own = [path.join(dir, '.fvm', 'flutter_sdk', 'bin', exe), sdk && path.join(sdk, 'bin', exe)].find((p) => p && fs.existsSync(p));
  if (own) return own;
  if ((process.env.PATH ?? '').split(path.delimiter).some((p) => p && fs.existsSync(path.join(p, exe)))) return exe;
  // The usual places, for a fresh copy of a project.
  const usual = win ? ['C:/flutter', 'D:/flutter', 'C:/src/flutter', 'C:/dev/flutter', 'C:/tools/flutter', path.join(os.homedir(), 'flutter'), path.join(os.homedir(), 'develop', 'flutter')] : ['/opt/flutter', ...['flutter', 'develop/flutter', 'development/flutter'].map((p) => path.join(os.homedir(), p))];
  return usual.map((p) => path.join(p, 'bin', exe)).find((p) => fs.existsSync(p)) ?? null;
}

export const python = () => ['python3', 'python', 'py'].find((p) => spawnSync(p, ['--version']).status === 0) ?? null;

// Where build.mjs ios-try puts the pictures.
export const REVIEW = path.join('.launch', 'review');
export function emptyReview() { fs.rmSync(REVIEW, { recursive: true, force: true }); fs.mkdirSync(REVIEW, { recursive: true }); }

// Xcode 27 builds only open on iOS 27 when the app has Apple's new start-up ("UIScene"). Older projects do not have it, and nothing fails until somebody opens the app.
// true: it has it. false: it has not. null: cannot tell.
export const OLD_XCODE = '26.6'; // the newest one that still opens apps with the old start-up. Apple takes it until April 2027
export function newStart(dir, kind, version) {
  const skip = /^(Pods|build|node_modules|DerivedData|\..*)$/, files = [];
  const walk = (d, deep) => { for (const e of fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }) : []) {
    if (e.isDirectory()) { if (deep && !skip.test(e.name)) walk(path.join(d, e.name), deep - 1); } else files.push(path.join(d, e.name));
  } };
  const own = fs.existsSync(path.join(dir, 'ios')); walk(own ? path.join(dir, 'ios') : dir, kind === 'native' ? 6 : 4);
  const text = (re) => files.filter((f) => re.test(f)).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  if (/UIApplicationSceneManifest/.test(text(/Info\.plist$|project\.pbxproj$/))) return true;
  if (kind === 'expo' && !own) { // Expo makes the iPhone project from its own template
    const tgz = path.join(dir, 'node_modules', 'expo', 'template.tgz'); if (!fs.existsSync(tgz)) return null;
    const r = spawnSync('tar', ['-xzOf', 'template.tgz', 'package/ios/HelloWorld/Info.plist'], { cwd: path.dirname(tgz), encoding: 'utf8' });
    return r.status === 0 ? r.stdout.includes('UIApplicationSceneManifest') : null;
  }
  const code = text(/\.swift$|\.m$/);
  if (/:\s*(SwiftUI\.)?App\s*\{/.test(code) && /@main/.test(code)) return true; // SwiftUI apps always have it
  if (kind === 'flutter') { // Flutter 3.41 and newer add it during the build, but only to an AppDelegate nobody changed
    const [a, b] = String(version ?? '').split('.').map(Number), app = text(/AppDelegate\.swift$/);
    return (a > 3 || (a === 3 && b >= 41)) && (app.match(/\bfunc\b/g) ?? []).length === 1 && !/window|Channel/.test(app);
  }
  return files.length ? false : null;
}

// Which Node do the app's own packages ask for? npm says nothing when this computer's Node is too old: it installs an older package instead.
// Gives { ok, node, needs }: ok = this computer is fine, node = the version the cloud should use, needs = the packages that want more.
export function nodeFor(dir, here = process.versions.node) {
  const json = (f) => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { return {}; } };
  const pkg = json('package.json'), lock = json('package-lock.json').packages ?? {}, num = (v) => v.split('.').map((n) => parseInt(n) || 0);
  const less = (a, b) => { for (let i = 0; i < 3; i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) < (b[i] ?? 0); return false; };
  const fits = (v, range) => range.split('||').some((r) => { const m = r.match(/(\^|~|>=)?\s*v?(\d+(?:\.\d+)*)/); if (!m) return true; const low = num(m[2]); return !less(v, low) && (m[1] === '>=' || v[0] === low[0]); });
  const list = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).map((n) => [n, json(path.join('node_modules', n, 'package.json')).engines?.node ?? lock[`node_modules/${n}`]?.engines?.node]).filter(([, r]) => typeof r === 'string');
  const needs = list.filter(([, r]) => !fits(num(here), r)).map(([n]) => n);
  const node = needs.length ? ['22', '24', '26'].find((v) => list.every(([, r]) => fits([+v, 99, 99], r))) ?? here : here;
  return { ok: !needs.length, node, needs };
}

// The Info.plist files of the app itself (not of its tests). Newer native projects have none: Xcode writes it from the project settings.
export function plists(dir, iosDir, proj) {
  const named = [...proj.matchAll(/INFOPLIST_FILE = "?([^";]+)"?;/g)].map((m) => path.posix.join(iosDir, m[1].replace(/\$\((SRCROOT|PROJECT_DIR)\)\/?/, '')));
  return [...new Set(named)].filter((f) => !/tests?\//i.test(f) && fs.existsSync(path.join(dir, f)));
}

// Apple refuses an upload without an icon, or with a see-through one, only after the whole build. Gives a sentence, or null when all is well.
export function iconProblem(dir, iosDir, proj) {
  const sets = [], walk = (d, deep) => { for (const e of fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }) : []) {
    if (!e.isDirectory() || /^(Pods|build|node_modules|DerivedData|\..*)$/.test(e.name)) continue;
    if (/\.(appiconset|icon)$/.test(e.name)) sets.push(path.join(d, e.name)); else if (deep) walk(path.join(d, e.name), deep - 1);
  } }; walk(path.join(dir, iosDir), 5);
  const names = [...proj.matchAll(/ASSETCATALOG_COMPILER_APPICON_NAME = "?([^";]+)"?;/g)].map((m) => m[1]), mine = sets.filter((s) => names.includes(path.basename(s).replace(/\.\w+$/, '')));
  if (!mine.length) return 'The iPhone app has no icon.';
  if (mine.some((s) => s.endsWith('.icon'))) return null; // Apple's newer kind of icon file
  const list = mine.flatMap((s) => { try { return JSON.parse(fs.readFileSync(path.join(s, 'Contents.json'), 'utf8')).images.map((i) => ({ ...i, file: i.filename && path.join(s, i.filename) })); } catch { return []; } }).filter((i) => i.file && !i.appearances);
  if (!list.length) return 'The iPhone app has no icon: the place for it is there, but it is empty.';
  const gone = list.filter((i) => !fs.existsSync(i.file)); if (gone.length) return `Icon files are missing: ${gone.map((i) => i.filename).join(', ')}.`;
  if (!list.some((i) => String(i.size).startsWith('1024'))) return 'The iPhone app has no 1024x1024 icon.';
  if (/TARGETED_DEVICE_FAMILY = "1,2"/.test(proj) && !list.some((i) => i.idiom === 'universal' || i.idiom === 'ipad')) return 'The app runs on iPad too, but has no iPad icon.';
  const clear = list.filter((i) => /^1024/.test(i.size) && png(i.file)?.alpha); if (clear.length) return `The icon ${clear[0].filename} has a see-through layer.`;
  return null;
}
export function png(file) {
  const d = fs.readFileSync(file); if (d.length < 33 || d.toString('latin1', 1, 4) !== 'PNG') return null;
  return { w: d.readUInt32BE(16), h: d.readUInt32BE(20), alpha: d[25] === 4 || d[25] === 6 };
}

// The Java the Android project asks for. 17 is right for most, Capacitor 8 and newer want 21.
export function javaFor(dir) {
  const files = ['android', 'app', '.'].flatMap((d) => { const f = path.join(dir, d); return fs.existsSync(f) ? [f, path.join(f, 'app')] : []; })
    .flatMap((d) => (fs.existsSync(d) ? fs.readdirSync(d).filter((n) => /^\w.*\.gradle(\.kts)?$/.test(n)).map((n) => path.join(d, n)) : []));
  const asked = files.flatMap((f) => [...fs.readFileSync(f, 'utf8').matchAll(/VERSION_(\d\d)\b|jvmToolchain\((\d\d)\)|JavaLanguageVersion\.of\((\d\d)\)/g)].map((m) => +(m[1] ?? m[2] ?? m[3])));
  return Math.max(17, ...asked);
}
