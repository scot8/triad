#!/usr/bin/env node
// Makes signing keys in a private folder outside the project. Prints file names, never contents.
// node keys.mjs ios [--from <file>]              one certificate key, shared by all your iPhone apps. --from: use the key of a certificate you have already
// node keys.mjs android --slug myapp [--dir .]   one upload key for this Android app
// node keys.mjs copy ios                         puts the certificate key on the clipboard, to paste in Codemagic
// node keys.mjs issuer <id>                      remembers Apple's Issuer ID (not a secret), so no script asks for it again
// node keys.mjs token                            saves the Codemagic API token you just copied (it is not shown)
// Folder: ~/app-signing, or set APP_SIGNING_DIR.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';

const home = path.resolve(process.env.APP_SIGNING_DIR ?? path.join(os.homedir(), 'app-signing'));
const [cmd, ...rest] = process.argv.slice(2);
const opt = (n, d) => { const i = rest.indexOf('--' + n); return i < 0 ? d : rest[i + 1]; };
const die = (m) => { console.error('STOP: ' + m); process.exit(1); };
const save = (f, text) => fs.writeFileSync(f, text, { mode: 0o600, flag: 'wx' });
const iosKey = path.join(home, 'ios_certificate_key.pem');

if (['ios', 'android', 'token', 'issuer'].includes(cmd)) {
  fs.mkdirSync(home, { recursive: true, mode: 0o700 });
  for (let d = home; path.dirname(d) !== d; d = path.dirname(d))
    if (fs.existsSync(path.join(d, '.git'))) die(`${home} is inside a git repository. Keys must live somewhere else.`);
}

if (cmd === 'ios') {
  // Apple allows only a few distribution certificates, so every app shares this one key.
  const from = opt('from');
  if (fs.existsSync(iosKey)) console.log('Already there, reusing it: ' + iosKey);
  else if (from) {
    let key; try { key = crypto.createPrivateKey(fs.readFileSync(from)); } catch { die('That file is not a readable private key: ' + from); }
    if (key.asymmetricKeyType !== 'rsa') die('That is another kind of key (an API key?). The certificate key is an RSA key.');
    save(iosKey, key.export({ type: 'pkcs1', format: 'pem' })); console.log('Copied it to ' + iosKey);
  } else {
    const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs1', format: 'pem' }, publicKeyEncoding: { type: 'pkcs1', format: 'pem' } });
    save(iosKey, privateKey); console.log('Made ' + iosKey);
  }
  console.log('Back this folder up. It never goes into git or a chat.');
} else if (cmd === 'issuer') {
  const id = (rest[0] ?? '').match(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/i)?.[0] ?? die('Use: keys.mjs issuer <id>. It is above the list of keys: App Store Connect > Users and Access > Integrations.');
  fs.writeFileSync(path.join(home, 'issuer_id.txt'), id + '\n'); console.log('Saved the Issuer ID in ' + path.join(home, 'issuer_id.txt'));
} else if (cmd === 'copy' && rest[0] === 'ios') {
  if (!fs.existsSync(iosKey)) die('No key yet. Run: node keys.mjs ios');
  const input = fs.readFileSync(iosKey);
  const tools = process.platform === 'win32' ? [['clip']] : process.platform === 'darwin' ? [['pbcopy']] : [['wl-copy'], ['xclip', '-selection', 'clipboard']];
  if (!tools.some(([c, ...a]) => spawnSync(c, a, { input, stdio: ['pipe', 'ignore', 'ignore'] }).status === 0)) die('No clipboard tool here. Open the file and copy all of it: ' + iosKey);
  console.log('The certificate key is on your clipboard. Paste it into the Value box, then copy something else to clear it.');
} else if (cmd === 'token') {
  const tools = process.platform === 'win32' ? [['powershell', '-NoProfile', '-Command', 'Get-Clipboard -Raw']] : process.platform === 'darwin' ? [['pbpaste']] : [['wl-paste', '-n'], ['xclip', '-selection', 'clipboard', '-o']];
  let text = ''; for (const [c, ...a] of tools) { const r = spawnSync(c, a, { encoding: 'utf8' }); if (r.status === 0) { text = r.stdout.trim(); break; } }
  if (!/^[\w.-]{20,200}$/.test(text)) die('The clipboard does not hold a token. In Codemagic: Account settings > API token > copy it, then run this again.');
  fs.mkdirSync(home, { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(home, 'codemagic_token'), text, { mode: 0o600 });
  console.log('Saved the token in ' + path.join(home, 'codemagic_token'));
} else if (cmd === 'android') {
  const slug = opt('slug'), dir = path.resolve(opt('dir', '.'));
  if (!/^[a-z][a-z0-9_]*$/.test(slug ?? '')) die('--slug is needed: small letters, numbers and _');
  if (!fs.existsSync(path.join(dir, 'android'))) die('No android folder in ' + dir);
  const store = path.join(home, `${slug}-upload.jks`), props = path.join(home, `${slug}-upload-key.properties`);
  if (fs.existsSync(store) || fs.existsSync(props)) console.log('Already there, reusing it: ' + store);
  else {
    const exe = process.platform === 'win32' ? 'keytool.exe' : 'keytool';
    const places = [process.env.JAVA_HOME && path.join(process.env.JAVA_HOME, 'bin', exe), 'C:/Program Files/Android/Android Studio/jbr/bin/keytool.exe',
      '/Applications/Android Studio.app/Contents/jbr/Contents/Home/bin/keytool', '/opt/android-studio/jbr/bin/keytool'].filter((p) => p && fs.existsSync(p));
    const keytool = places[0] ?? exe, KEY_PASS = crypto.randomBytes(24).toString('base64url');
    try {
      execFileSync(keytool, ['-genkeypair', '-keystore', store, '-storetype', 'PKCS12', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000',
        '-alias', 'upload', '-dname', `CN=${slug}`, '-storepass:env', 'KEY_PASS', '-keypass:env', 'KEY_PASS'], { env: { ...process.env, KEY_PASS }, stdio: ['ignore', 'ignore', 'pipe'] });
    } catch (e) { die(e.code === 'ENOENT' ? 'keytool not found. It comes with Android Studio or any Java JDK.' : 'keytool failed: ' + e.stderr); }
    save(props, `storeFile=${store.replaceAll('\\', '/')}\nstorePassword=${KEY_PASS}\nkeyAlias=upload\nkeyPassword=${KEY_PASS}\n`);
    console.log(`Made ${store}\nMade ${props} (the passwords are in here)`);
  }
  const local = path.join(dir, 'android', 'key.properties');
  if (!fs.existsSync(local)) {
    let ignored = false; try { execFileSync('git', ['-C', dir, 'check-ignore', '-q', 'android/key.properties'], { stdio: 'ignore' }); ignored = true; } catch {}
    let repo = true; try { execFileSync('git', ['-C', dir, 'rev-parse', '--git-dir'], { stdio: 'ignore' }); } catch { repo = false; }
    if (!repo) die('This app is not in git yet. The key is made and saved. Run prepare.mjs (it starts git), then this again.');
    if (!ignored) die('android/key.properties is not ignored by git. Run prepare.mjs first, then this again.');
    fs.copyFileSync(props, local); console.log('Wrote android/key.properties for builds on this computer (git ignores it)');
  }
  console.log('Back this folder up. Losing the upload key means asking Google for a reset.');
} else die('Use: ios | android --slug <name> | copy ios | issuer <id> | token');
