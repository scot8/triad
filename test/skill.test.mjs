// Every problem this skill ever had, as a test, so none of them can come back.
// node --test test/            takes seconds, needs no account and uses no build minutes
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const S = fileURLToPath(new URL('../skills/launch-without-mac/scripts/', import.meta.url));
const { explain } = await import(new URL('../skills/launch-without-mac/scripts/explain.mjs', import.meta.url));
const { look } = await import(new URL('../skills/launch-without-mac/scripts/aab.mjs', import.meta.url));
const { javaFor, nodeFor, newStart } = await import(new URL('../skills/launch-without-mac/scripts/tools.mjs', import.meta.url));

// A PNG with only the parts the checks read.
const png = (size, alpha) => { const b = Buffer.alloc(33); b.write('\x89PNG\r\n\x1a\n', 0, 'latin1'); b.writeUInt32BE(13, 8); b.write('IHDR', 12); b.writeUInt32BE(size, 16); b.writeUInt32BE(size, 20); b[24] = 8; b[25] = alpha ? 6 : 2; return b; };
const icons = (images) => JSON.stringify({ images, info: { version: 1 } });
const plist = (inner = '') => `<?xml version="1.0"?>\n<plist version="1.0">\n<dict>\n${inner}</dict>\n</plist>\n`;
const SCENE = '\t<key>UIApplicationSceneManifest</key>\n\t<dict/>\n';
const pbx = (more = '') => `PRODUCT_BUNDLE_IDENTIFIER = com.acme.app;\nIPHONEOS_DEPLOYMENT_TARGET = 15.1;\nTARGETED_DEVICE_FAMILY = "1,2";\nASSETCATALOG_COMPILER_APPICON_NAME = AppIcon;\nMARKETING_VERSION = 1.0;\n${more}\n`;

const made = [];
process.on('exit', () => made.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
function project(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'triad-')); made.push(dir);
  for (const [f, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); }
  const git = (...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'core.autocrlf=false', ...a], { cwd: dir, encoding: 'utf8' });
  git('init', '-q', '-b', 'main'); git('remote', 'add', 'origin', 'https://example.invalid/app.git'); git('add', '-A'); git('commit', '-qm', 'x');
  return dir;
}
const node = (dir, script, ...a) => { const r = spawnSync(process.execPath, [path.join(S, script), ...a], { cwd: dir, encoding: 'utf8' }); return { code: r.status, out: r.stdout + r.stderr }; };
const check = (dir) => JSON.parse(spawnSync(process.execPath, [path.join(S, 'check.mjs'), dir, '--json'], { encoding: 'utf8' }).stdout);
const says = (list, re) => assert.ok(list.some((l) => re.test(l)), `expected ${re} in:\n${list.join('\n') || '(nothing)'}`);
const silent = (list, re) => assert.ok(!list.some((l) => re.test(l)), `did not expect ${re} in:\n${list.join('\n')}`);

const rn = (over = {}) => ({
  'package.json': JSON.stringify({ name: 'app', dependencies: { 'react-native': '0.89.1' } }),
  'ios/App.xcodeproj/project.pbxproj': pbx('INFOPLIST_FILE = App/Info.plist;'),
  'ios/App/Info.plist': plist(SCENE),
  'ios/App/Images.xcassets/AppIcon.appiconset/Contents.json': icons([{ filename: 'i.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }]),
  'ios/App/Images.xcassets/AppIcon.appiconset/i.png': png(1024),
  'android/app/build.gradle': 'applicationId "com.acme.app"\n', ...over,
});
const ICON = 'ios/App/Images.xcassets/AppIcon.appiconset/';

test('a healthy project has nothing to fix', () => assert.deepEqual(check(project(rn())).fix, []));

test('no icon: the React Native template has only empty places', () => says(check(project(rn({ [ICON + 'Contents.json']: icons([{ idiom: 'iphone', scale: '2x', size: '60x60' }]) }))).fix, /no icon/));
test('icon file named but missing', () => { const p = rn(); delete p[ICON + 'i.png']; says(check(project(p)).fix, /missing: i\.png/); });
test('see-through icon', () => says(check(project(rn({ [ICON + 'i.png']: png(1024, true) }))).fix, /see-through/));
test('iPad app without an iPad icon', () => says(check(project(rn({ [ICON + 'Contents.json']: icons([{ filename: 'i.png', idiom: 'ios-marketing', size: '1024x1024' }]) }))).fix, /iPad icon/));
test('prepare --icon refuses a bad picture and puts a good one in', () => {
  const dir = project(rn({ [ICON + 'Contents.json']: icons([]), 'bad.png': png(1024, true), 'small.png': png(512), 'good.png': png(1024) }));
  assert.notEqual(node(dir, 'prepare.mjs', '--icon', 'bad.png').code, 0);
  assert.notEqual(node(dir, 'prepare.mjs', '--icon', 'small.png').code, 0);
  assert.equal(node(dir, 'prepare.mjs', '--icon', 'good.png').code, 0);
  silent(check(dir).fix, /icon/);
});

test('empty permission text', () => says(check(project(rn({ 'ios/App/Info.plist': plist(SCENE + '<key>NSLocationWhenInUseUsageDescription</key>\n<string></string>\n') }))).fix, /NSLocationWhenInUse/));
test('a real permission text is fine', () => silent(check(project(rn({ 'ios/App/Info.plist': plist(SCENE + '<key>NSCameraUsageDescription</key>\n<string>To photograph the things you want to find again.</string>\n') }))).fix, /permission/));
test("React Native's public debug key is not a leaked secret, a real one is", () => {
  silent(check(project(rn({ 'android/app/debug.keystore': 'x' }))).fix, /SECRET/);
  says(check(project(rn({ 'AuthKey_ABC.p8': 'x' }))).fix, /SECRET/);
});

test('the lock file does not fit package.json', () => says(check(project(rn({ 'package-lock.json': JSON.stringify({ packages: { '': { dependencies: { 'react-native': '0.80.0' } } } }) }))).fix, /lock/));
const cap = (cli, extra = {}) => ({
  'package.json': JSON.stringify({ name: 'app', dependencies: { '@capacitor/core': '^9.2.1', '@capacitor/ios': '^9.2.1' }, devDependencies: { '@capacitor/cli': cli } }),
  'ios/App/App.xcodeproj/project.pbxproj': pbx('INFOPLIST_FILE = App/Info.plist;'), 'ios/App/App/Info.plist': plist(SCENE), ...extra,
});
test('npm put an older Capacitor tool next to newer packages', () => {
  says(check(project(cap('^8.7.2'))).fix, /capacitor\/cli is older/);
  silent(check(project(cap('^9.2.1'))).fix, /older/);
});
test('the Node a package needs', () => {
  const dir = project({ 'package.json': JSON.stringify({ dependencies: { x: '1' } }), 'node_modules/x/package.json': JSON.stringify({ engines: { node: '>=24.0.0' } }) });
  assert.deepEqual(nodeFor(dir, '22.1.0'), { ok: false, node: '24', needs: ['x'] });
  assert.equal(nodeFor(dir, '24.3.0').ok, true);
  const many = project({ 'package.json': JSON.stringify({ dependencies: { x: '1' } }), 'node_modules/x/package.json': JSON.stringify({ engines: { node: '^20.19.0 || ^22.13.0 || >=24' } }) });
  assert.deepEqual(['20.18.0', '20.19.0', '22.13.1', '23.0.0', '25.0.0'].map((v) => nodeFor(many, v).ok), [false, true, true, false, true]);
});
test('the Java the Android part needs, also with a .gradle folder there', () => {
  const dir = project({ 'android/app/capacitor.build.gradle': 'sourceCompatibility JavaVersion.VERSION_21', 'android/.gradle/x': '1', 'android/app/build.gradle': 'JavaVersion.VERSION_11' });
  assert.equal(javaFor(dir), 21); assert.equal(javaFor(project({ a: '1' })), 17);
});

const PREP = ['prepare.mjs', '--name', 'My App', '--bundle-id', 'com.acme.app', '--api', '--android'];
test('build files get the right Java and Node', () => {
  const dir = project(cap('^9.2.1', { 'android/app/capacitor.build.gradle': 'JavaVersion.VERSION_21', 'node_modules/@capacitor/cli/package.json': JSON.stringify({ engines: { node: '>=24.0.0' } }) }));
  assert.equal(node(dir, ...PREP).code, 0);
  const yml = fs.readFileSync(path.join(dir, '.github/workflows/launch.yml'), 'utf8');
  assert.match(yml, /java-version: 21/); if (+process.versions.node.split('.')[0] < 24) assert.match(yml, /node-version: 24/);
  assert.doesNotMatch(yml, /__[A-Z_]+__/);
});
test('build files that no longer fit the app are found', () => {
  const dir = project(rn()); node(dir, ...PREP); silent(check(dir).fix, /does not fit the app/);
  fs.writeFileSync(path.join(dir, 'android/app/build.gradle'), 'applicationId "com.acme.app"\nJavaVersion.VERSION_21');
  says(check(dir).fix, /Java 17, the app needs 21/);
});
test('preparing again keeps the Mac and the names', () => {
  const dir = project(rn()), yml = () => fs.readFileSync(path.join(dir, '.github/workflows/launch.yml'), 'utf8');
  node(dir, ...PREP); const first = yml(); node(dir, ...PREP, '--force'); assert.equal(yml(), first);
  node(dir, 'prepare.mjs', '--name', 'New Name', '--bundle-id', 'com.acme.app', '--api', '--android', '--force');
  assert.match(fs.readFileSync(path.join(dir, 'codemagic.yaml'), 'utf8'), /my_app_signing/);
});
test('old start-up: never built with Xcode 27', () => {
  const dir = project(rn({ 'ios/App/Info.plist': plist(), 'ios/App/AppDelegate.swift': 'class AppDelegate {}' }));
  assert.equal(newStart(dir, 'react-native'), false); assert.equal(node(dir, ...PREP).code, 0);
  assert.doesNotMatch(fs.readFileSync(path.join(dir, '.github/workflows/launch.yml'), 'utf8'), /runs-on: (xcode-27|macos-latest)/);
  assert.match(fs.readFileSync(path.join(dir, 'codemagic.yaml'), 'utf8'), /xcode: 26\.6/);
  assert.notEqual(node(dir, ...PREP, '--force', '--mac', 'xcode-27').code, 0);
  const f = path.join(dir, 'codemagic.yaml'); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/xcode: 26\.6/g, 'xcode: latest')); says(check(dir).fix, /WOULD NOT OPEN on iOS 27/);
});
test('the encryption answer, also without an Info.plist', () => {
  const dir = project({ 'App.xcodeproj/project.pbxproj': pbx('GENERATE_INFOPLIST_FILE = YES;'), 'App/A.swift': '@main struct A: App { }' });
  assert.equal(check(dir).encryptionAnswered, false); node(dir, 'prepare.mjs', '--only-standard-encryption'); assert.equal(check(dir).encryptionAnswered, true);
});
test('files the build needs, but git leaves out', () => says(check(project(rn({ '.env': 'A=1', '.gitignore': '.env\n' }))).ask, /\.env/));

test('a project with links in it is still scanned, and a scan that did not run is not saved as done', () => {
  const dir = project(rn({ 'node_modules/x': '1', '.gitignore': 'node_modules\n.launch/*\n' }));
  const git = (...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd: dir, encoding: 'utf8', input: '../../../nowhere/x' });
  const sum = git('hash-object', '-w', '--stdin').stdout.trim(); git('update-index', '--add', '--cacheinfo', `120000,${sum},ios/links/x`); git('commit', '-qm', 'link'); git('checkout', '-q', '--', '.');
  const r = node(dir, 'ready.mjs', 'auto'); assert.doesNotMatch(r.out, /could not unpack/);
  const kept = JSON.parse(fs.readFileSync(path.join(dir, '.launch/ready.json'), 'utf8')).auto?.result;
  assert.equal(kept === 'ok', /Store scan: \d+ possible/.test(r.out));
});

test('a build file that went wrong is found, also when the app itself did not change', () => {
  const dir = project(rn({ 'node_modules/x': '1', '.gitignore': 'node_modules\n.launch/*\n' })), git = (...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd: dir });
  node(dir, ...PREP); git('add', '-A'); git('commit', '-qm', 'files'); const first = node(dir, 'ready.mjs', 'auto'); assert.equal(first.code, 0, first.out);
  const f = path.join(dir, 'codemagic.yaml'); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replaceAll('com.acme.app', 'com.other.app')); git('commit', '-qam', 'oops');
  const r = node(dir, 'ready.mjs', 'auto'); assert.equal(r.code, 1, r.out); assert.match(r.out, /another app id/);
});

test('Android aims at a version Google Play still takes', () => {
  says(check(project(rn({ 'android/build.gradle': 'targetSdkVersion = 34' }))).fix, /API level 34/); silent(check(project(rn({ 'android/build.gradle': 'targetSdkVersion = 37' }))).fix, /API level/);
});
test('a finished Android app is checked for what Google Play refuses', () => {
  const attr = (k, v) => Buffer.concat([Buffer.from([0x12, k.length]), Buffer.from(k), Buffer.from([0x1a, v.length]), Buffer.from(v)]);
  const so = (align) => { const b = Buffer.alloc(120); b.writeUInt32BE(0x7f454c46, 0); b[4] = 2; b.writeBigUInt64LE(64n, 32); b.writeUInt16LE(56, 54); b.writeUInt16LE(1, 56); b.writeUInt32LE(1, 64); b.writeBigUInt64LE(BigInt(align), 112); return b; };
  const zip = (files) => { const parts = [], dirs = []; let at = 0; for (const [n, d] of Object.entries(files)) {
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt32LE(d.length, 18); l.writeUInt16LE(n.length, 26); const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt32LE(d.length, 20); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    parts.push(l, Buffer.from(n), d); dirs.push(c, Buffer.from(n)); at += 30 + n.length + d.length; }
    const cd = Buffer.concat(dirs), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(Object.keys(files).length, 10); e.writeUInt32LE(at, 16); return Buffer.concat([...parts, cd, e]); };
  const make = (target, align, sign = true) => { const f = path.join(project({ a: '1' }), 'a.aab'); fs.writeFileSync(f, zip({ 'base/manifest/AndroidManifest.xml': attr('targetSdkVersion', target), 'base/lib/arm64-v8a/libx.so': so(align), ...(sign && { 'META-INF/A.RSA': Buffer.from('x') }) })); return f; };
  assert.deepEqual(look(make('36', 16384)).fix, []); says(look(make('34', 16384)).fix, /34/); says(look(make('36', 16384, false)).fix, /not signed/);
  says(look(make('36', 4096), Date.UTC(2026, 11, 30)).ask, /libx\.so/); says(look(make('36', 4096), Date.UTC(2027, 1, 2)).fix, /libx\.so/);
});

test('known errors are explained', () => {
  for (const [log, title] of [['Missing required icon file. The bundle', /icon/], ['error: invalid source release: 21', /Java/], ['npm warn EBADENGINE', /Node/], ['altool executable is not present on system', /upload tool/], ['UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption', /iOS 27/]]) assert.match(explain(log), title, log);
});

test("Apple's Xcode warning is not blamed for another failure", () => {
  const warn = 'ITMS-90725: SDK version issue.'; assert.match(explain(warn), /Only a warning/);
  const both = explain(`${warn}\nThe request cannot be fulfilled because of the state of the relationship 'buildUpload'.`); assert.match(both, /build number/); assert.doesNotMatch(both, /Only a warning/);
});
test('two builds within a minute get different numbers', () => {
  const dir = project(rn()); node(dir, ...PREP); const yml = fs.readFileSync(path.join(dir, '.github/workflows/launch.yml'), 'utf8');
  assert.match(yml, /1735689600\) \/ 10 \)\)/); assert.doesNotMatch(yml, /1735689600\) \/ 60/);
});

test('one build is not started from the wrong branch, or from code that is not online', () => {
  const up = fs.mkdtempSync(path.join(os.tmpdir(), 'triad-')); made.push(up); spawnSync('git', ['init', '-q', '--bare', '-b', 'main', up]);
  const dir = project(rn()), git = (...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd: dir });
  git('remote', 'set-url', 'origin', up); git('push', '-q', 'origin', 'main');
  const ask = (...a) => node(dir, 'accounts.mjs', '--workflow', 'ios-try', '--on', 'github', ...a);
  assert.equal(ask().code, 0);
  git('commit', '--allow-empty', '-qm', 'new'); assert.match(ask().out, /not the code here/); assert.equal(ask().code, 1);
  git('checkout', '-qb', 'work'); assert.match(ask().out, /Add --branch work/); assert.match(ask('--branch', 'work').out, /no branch "work" online/);
});

// Apple's answers, played by a small server here.
async function apple(data, version) {
  const srv = http.createServer((q, r) => { const u = q.url.split('?')[0]; r.setHeader('Content-Type', 'application/json'); r.end(JSON.stringify({ data: data[u] ?? [] })); });
  await new Promise((f) => srv.listen(0, '127.0.0.1', f));
  const dir = project(rn()); node(dir, ...PREP);
  const key = path.join(dir, 'AuthKey_ABCDEFGHIJ.p8'); fs.writeFileSync(key, crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'pem' }));
  const p = spawn(process.execPath, [path.join(S, 'apple.mjs'), 'gate', '--bundle-id', 'com.acme.app', '--version', version], { cwd: dir, env: { ...process.env, ASC_API: `http://127.0.0.1:${srv.address().port}`, ASC_P8: key, ASC_ISSUER_ID: '00000000-0000-0000-0000-000000000000' } });
  let out = ''; p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d));
  const code = await new Promise((f) => p.on('close', f)); srv.close(); return { code, out };
}
const APP = [{ id: '1', attributes: { bundleId: 'com.acme.app', name: 'Acme' } }], store = (v) => [{ attributes: { versionString: v, appStoreState: 'READY_FOR_SALE' } }];
test('Apple: no app record', async () => { const r = await apple({}, '1.0'); assert.equal(r.code, 1); assert.match(r.out, /no app record/); });
test('Apple: this version is in the store already', async () => {
  const r = await apple({ '/v1/apps': APP, '/v1/apps/1/appStoreVersions': store('1.10.0') }, '1.9.0'); assert.equal(r.code, 1); assert.match(r.out, /Raise the version/);
  assert.equal((await apple({ '/v1/apps': APP, '/v1/apps/1/appStoreVersions': store('1.9.0') }, '1.10')).code, 0);
});
test('Apple: the build number would be too low', async () => { const r = await apple({ '/v1/apps': APP, '/v1/builds': [{ attributes: { version: '99000000' } }] }, '1.0'); assert.equal(r.code, 1); assert.match(r.out, /--offset 99000000/); });
