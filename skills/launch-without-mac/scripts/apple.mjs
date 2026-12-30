#!/usr/bin/env node
// Checks the Apple side through the App Store Connect API. Looks only, except "register".
// node apple.mjs check --bundle-id com.me.app      key works? id registered? app record? newest build?
// node apple.mjs register --bundle-id com.me.app --name "My App"    registers the bundle id (ask first)
// node apple.mjs gate --bundle-id com.me.app [--version 1.2.0]     would an upload work now? Exit code 1: no. accounts.mjs uses it
// Key: the AuthKey_XXXX.p8 and issuer_id.txt in ~/app-signing, or --p8 <file> --issuer <id> [--key-id XXXX].
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { appleKey, die, home } from './secrets.mjs';

const [cmd, ...a] = process.argv.slice(2);
const opt = (n) => { const i = a.indexOf('--' + n); return i < 0 ? undefined : a[i + 1]; };
const API = process.env.ASC_API ?? 'https://api.appstoreconnect.apple.com';
const id = opt('bundle-id');
if (!['check', 'register', 'gate'].includes(cmd) || !id) die('Use: check | register, with --bundle-id');
const { p8, issuer, kid } = appleKey(opt);

let key; try { key = crypto.createPrivateKey(fs.readFileSync(p8)); } catch { die('That file is not a readable .p8 key.'); }
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'), now = Math.floor(Date.now() / 1000);
const head = `${b64({ alg: 'ES256', kid, typ: 'JWT' })}.${b64({ iss: issuer, iat: now, exp: now + 600, aud: 'appstoreconnect-v1' })}`;
const token = `${head}.${crypto.sign('sha256', Buffer.from(head), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
async function api(method, url, body) {
  const r = await fetch(API + url, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const why = j.errors?.map((e) => e.detail ?? e.title).join(' ') ?? '';
    die(r.status === 401 ? 'Apple refused the key: check the Issuer ID, the Key ID, and that the key is not revoked.'
      : `Apple said ${r.status}: ${why}${r.status === 403 ? ' (the key\'s role is too low, or an Apple agreement is waiting to be accepted)' : ''}`);
  }
  return j.data;
}
const q = encodeURIComponent(id);
const findId = async () => (await api('GET', `/v1/bundleIds?filter[identifier]=${q}&limit=200`)).find((b) => b.attributes.identifier === id);

if (cmd === 'register') {
  if (await findId()) console.log('Already registered: ' + id);
  else {
    await api('POST', '/v1/bundleIds', { data: { type: 'bundleIds', attributes: { identifier: id, name: (opt('name') ?? id).replace(/[^\w ]/g, ' '), platform: 'IOS' } } });
    console.log('Registered ' + id);
  }
} else if (cmd === 'gate') {
  const app = (await api('GET', `/v1/apps?filter[bundleId]=${q}`)).find((x) => x.attributes.bundleId === id);
  if (!app) die(`There is no app record for ${id} yet, so the upload would be refused. App Store Connect > Apps > + > New App.`);
  // A version that is in the store is closed: Apple refuses more builds of it.
  const v = opt('version'), num = (x) => x.split('.').map((n) => parseInt(n) || 0), less = (x, y) => { for (let i = 0; i < 4; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) < (y[i] ?? 0); return false; };
  const out = (await api('GET', `/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=50`)).map((x) => x.attributes).filter((x) => /READY_FOR_SALE|READY_FOR_DISTRIBUTION|REPLACED_WITH_NEW_VERSION|REMOVED_FROM_SALE|DEVELOPER_REMOVED_FROM_SALE/.test(x.appStoreState ?? x.appVersionState)).map((x) => x.versionString);
  const top = out.sort((x, y) => (less(num(x), num(y)) ? 1 : -1))[0];
  if (v && top && !less(num(top), num(v))) die(`Version ${top} is in the App Store already, and this build is ${v}. Raise the version of the app first.`);
  const b = (await api('GET', `/v1/builds?filter[app]=${app.id}&sort=-uploadedDate&limit=1`))[0]?.attributes;
  const yml = fs.existsSync('.github/workflows/launch.yml') ? fs.readFileSync('.github/workflows/launch.yml', 'utf8') : fs.existsSync('codemagic.yaml') ? fs.readFileSync('codemagic.yaml', 'utf8') : '';
  const offset = Number(yml.match(/\$\(\( (\d+) \+ \(\$\(date/)?.[1] ?? NaN);
  if (!Number.isNaN(offset) && Number(b?.version) >= offset + (Date.now() / 1000 - 1735689600) / 10) die(`Build ${b.version} is at Apple already, and this one would get a lower number. Run prepare.mjs --force --offset ${Math.ceil(Number(b.version))} with the same options as before.`);
  console.log(`the key works, "${app.attributes.name}" exists${v ? `, version ${v} is open` : ''}`);
} else {
  const reg = await findId();
  console.log('Apple key:     works');
  console.log('Bundle id:     ' + (reg ? 'registered' : 'NOT registered yet'));
  // Apple allows only a few distribution certificates. A new key means a new one, so say it before a build runs into that.
  const sum = (k) => crypto.createHash('sha256').update(k.export({ type: 'spki', format: 'der' })).digest('hex');
  const certs = (await api('GET', '/v1/certificates?limit=200')).filter((c) => /DISTRIBUTION/.test(c.attributes.certificateType) && new Date(c.attributes.expirationDate) > new Date());
  const keyFile = path.join(home, 'ios_certificate_key.pem');
  const mine = fs.existsSync(keyFile) ? sum(crypto.createPublicKey(fs.readFileSync(keyFile))) : null;
  const hit = mine && certs.some((c) => c.attributes.certificateContent && sum(new crypto.X509Certificate(Buffer.from(c.attributes.certificateContent, 'base64')).publicKey) === mine);
  console.log('Certificates:  ' + (hit ? `${certs.length}, one belongs to your key: it is used again` : !certs.length ? 'none yet, the build makes one' : `${certs.length} already, but none belongs to ${mine ? 'your key file' : 'a key here (no key file yet)'}`));
  if (certs.length && !hit) console.log(`               The build would make a new one, and Apple allows about 3. Did another app of yours ship before? Then use its key:
               keys.mjs ios --from <that key file>${mine ? '   (move the present ios_certificate_key.pem away first)' : ''}`);
  const app = (await api('GET', `/v1/apps?filter[bundleId]=${q}`)).find((x) => x.attributes.bundleId === id);
  console.log('App record:    ' + (app ? `"${app.attributes.name}"` : 'NOT created yet (only the website can do it: Apps > + > New App)'));
  if (app) {
    const builds = await api('GET', `/v1/builds?filter[app]=${app.id}&sort=-uploadedDate&limit=1`);
    const b = builds[0]?.attributes;
    // An upload shows here at once, long before the build itself does.
    const up = await api('GET', `/v1/apps/${app.id}/buildUploads?limit=20`).catch(() => []);
    const last = up.sort((x, y) => Number(y.attributes.cfBundleVersion) - Number(x.attributes.cfBundleVersion))[0]?.attributes;
    if (last && last.state?.state !== 'COMPLETE') console.log(`Upload:        ${last.cfBundleVersion} arrived at Apple, ${last.state?.state}. Ready in 5 to 30 minutes`);
    for (const w of [...(last?.state?.errors ?? []), ...(last?.state?.warnings ?? [])]) console.log(`  Apple says:  ${w.code} ${w.description}`);
    console.log('Newest build:  ' + (b ? `${b.version}, ${b.processingState}${b.expired ? ', expired' : ''}, uploaded ${b.uploadedDate}` : 'none yet. Just uploaded? Apple shows it after 5 to 30 minutes'));
    // Build numbers count every 10 seconds since 1 January 2025, see prepare.mjs.
    if (Number(b?.version) >= (Date.now() / 1000 - 1735689600) / 10) console.log(`               That is higher than what the build would use. Add: prepare.mjs --force --offset ${Math.ceil(Number(b.version))}`);
  }
}
