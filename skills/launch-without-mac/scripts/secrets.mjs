// Reads the key files once, for both services. Used by codemagic.mjs and github.mjs; nothing in here prints a value.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const home = path.resolve(process.env.APP_SIGNING_DIR ?? path.join(os.homedir(), 'app-signing'));
export const die = (m, code = 1) => { console.error('STOP: ' + m); process.exit(code); };
// Exit code for "this service has no machine for us now". build.mjs then tries the other one.
export const NO_TIME = 4;
export const NO_TIME_TEXT = /spending limit|payments? (have|has) failed|out of (build )?minutes|no free build time|included (usage|minutes)/i;

// The Apple key: from --p8 and --issuer, or what is kept in the key folder, so nobody has to type it twice.
export function appleKey(opt) {
  const kept = fs.existsSync(home) ? fs.readdirSync(home).filter((f) => /^AuthKey_\w+\.p8$/.test(f)) : [];
  const p8 = opt('p8') ?? process.env.ASC_P8 ?? (kept.length === 1 ? path.join(home, kept[0]) : die(kept.length ? `There are ${kept.length} Apple keys in ${home}. Say which one: --p8 <file>` : `No Apple key yet. Put the AuthKey_....p8 file in ${home}, or add --p8 <file>. Only Android? Leave it out and add --android --slug <slug>`));
  // People paste "Issuer ID: ..." or point at a note, so pick the id out of whatever comes in.
  const note = path.join(home, 'issuer_id.txt');
  let issuer = opt('issuer') ?? process.env.ASC_ISSUER_ID ?? (fs.existsSync(note) ? note : die('No Issuer ID yet. It is above the list of keys in App Store Connect. Save it once: keys.mjs issuer <id>'));
  if (fs.existsSync(issuer)) issuer = fs.readFileSync(issuer, 'utf8');
  issuer = issuer.match(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/i)?.[0] ?? die('That is not an Issuer ID.');
  const kid = opt('key-id') ?? process.env.ASC_KEY_ID ?? path.basename(p8).match(/AuthKey_(\w+)\.p8/)?.[1] ?? die('Add --key-id (the .p8 file was renamed).');
  return { p8, issuer, kid };
}

export function collect(opt, has) {
  const read = (f, hint = '') => (f && fs.existsSync(f) ? fs.readFileSync(f) : die(`No file at ${f}. ${hint}`));
  const out = {};
  // Only Android: no Apple key needed.
  const kept = fs.existsSync(home) && fs.readdirSync(home).some((f) => /^AuthKey_\w+\.p8$/.test(f));
  if (opt('p8') || kept || !has('android')) {
    const { p8, issuer, kid } = appleKey(opt), pem = String(read(p8));
    if (!/^-----BEGIN PRIVATE KEY-----[\s\S]+-----END PRIVATE KEY-----\s*$/.test(pem)) die('That file is not the .p8 key Apple gives you.');
    out.signing = {
      CERTIFICATE_PRIVATE_KEY: String(read(path.join(home, 'ios_certificate_key.pem'), 'Run: node keys.mjs ios')),
      APP_STORE_CONNECT_PRIVATE_KEY: pem, APP_STORE_CONNECT_KEY_IDENTIFIER: kid, APP_STORE_CONNECT_ISSUER_ID: issuer };
  }
  if (has('android')) {
    const slug = opt('slug') ?? die('--slug is needed'), hint = `Run: node keys.mjs android --slug ${slug}`;
    const props = String(read(path.join(home, `${slug}-upload-key.properties`), hint)), p = (k) => props.match(new RegExp(`^${k}=(.*)$`, 'm'))?.[1].trim();
    out.android = { ANDROID_KEYSTORE_BASE64: read(path.join(home, `${slug}-upload.jks`), hint).toString('base64'), CM_KEYSTORE_PASSWORD: p('storePassword'), CM_KEY_ALIAS: p('keyAlias'), CM_KEY_PASSWORD: p('keyPassword') };
  }
  if (opt('play')) out.play = { GOOGLE_PLAY_SERVICE_ACCOUNT_CREDENTIALS: String(read(opt('play'))) };
  return out;
}
