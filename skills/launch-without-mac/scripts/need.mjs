#!/usr/bin/env node
// "What do I need?" Lists every account, key and file for this app: what is here, what is missing, and where to get it.
// node need.mjs [--android | --ios] [--slug my_app]      run it in the app's folder. Only looks. Never prints a key.
// The clicks for doing it by hand: references/what-you-need.md
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { home } from './secrets.mjs';

const a = process.argv.slice(2), opt = (n) => { const i = a.indexOf('--' + n); return i < 0 ? undefined : a[i + 1]; };
const run = (c, ...x) => { const r = spawnSync(c, x, { encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() : null; };
const yaml = fs.existsSync('codemagic.yaml') ? fs.readFileSync('codemagic.yaml', 'utf8') : '';
let app = {}; try { app = JSON.parse(spawnSync(process.execPath, [fileURLToPath(new URL('check.mjs', import.meta.url)), '.', '--json'], { encoding: 'utf8' }).stdout); } catch {}
const files = fs.existsSync(home) ? fs.readdirSync(home) : [], inHome = (re) => files.filter((f) => re.test(f));
// GitHub only has no codemagic.yaml to read the short name from: then the app's name says it, or the only key file there is.
const made = inHome(/-upload\.jks$/).map((f) => f.slice(0, -11)), launch = fs.existsSync('.github/workflows/launch.yml') ? fs.readFileSync('.github/workflows/launch.yml', 'utf8') : '';
const named = launch.match(/^name: (.+) launch\r?$/m)?.[1].toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const slug = opt('slug') ?? yaml.match(/^\s*- (\w+)_(?:signing|android)\b/m)?.[1] ?? (made.includes(named) ? named : made.length === 1 && !named ? made[0] : named);
const githubOnly = !!launch && !yaml;
const ios = !a.includes('--android'), android = !a.includes('--ios') && !!app.androidId;

const rows = []; // [state, name, note or where it is, number in what-you-need.md]
const add = (ok, name, yes, no, nr) => rows.push([ok === null ? 'ask' : ok ? 'have' : 'MISSING', name, ok ? yes : no, nr]);
const part = (t) => rows.push([t]);

part('For both');
const id = app.bundleIds?.[0] ?? app.androidId, example = /^(com\.example|org\.reactjs\.native\.example)/.test(id ?? '');
add(!!id && !example, 'App id', id, example ? 'still the example one, choose your own' : 'not set in the project', 1);
const repo = app.remote; add(!!repo, 'Code on GitHub', repo, 'no repository yet', 2);
const gh = run('gh', 'auth', 'status') !== null; add(gh, 'GitHub sign-in for the scripts', 'signed in', 'gh auth login', 2);
const token = !!process.env.CODEMAGIC_API_TOKEN || files.includes('codemagic_token'); if (githubOnly && !token) rows.push(['extra', 'Codemagic API token', 'only if you want Codemagic too', 3]);
else add(token, 'Codemagic API token', 'codemagic_token', 'only for Codemagic', 3);

if (ios) {
  part('iPhone');
  const program = rows.push(['ask', 'Apple Developer Program', '99 USD a year. No script can see this', 4]) - 1;
  const p8 = inHome(/^AuthKey_\w+\.p8$/); add(!!p8.length || !!process.env.ASC_P8, 'Apple API key (.p8) with its Key ID', p8.map((f) => `${f}, Key ID ${f.slice(8, -3)}`).join('; ') || 'from ASC_P8', 'made once for all your apps', 5);
  add(files.includes('issuer_id.txt') || !!process.env.ASC_ISSUER_ID, 'Issuer ID', files.includes('issuer_id.txt') ? 'issuer_id.txt' : 'from ASC_ISSUER_ID', 'above the list of keys', 5);
  add(files.includes('ios_certificate_key.pem'), 'Certificate key', 'ios_certificate_key.pem, one for all your apps', 'keys.mjs ios', 6);
  // With the key, ask Apple itself.
  const ask = id && (p8.length === 1 || process.env.ASC_P8) ? spawnSync(process.execPath, [fileURLToPath(new URL('apple.mjs', import.meta.url)), 'check', '--bundle-id', id], { encoding: 'utf8' }) : null;
  if (ask?.status === 0) {
    rows[program] = ['have', 'Apple Developer Program', 'the key works', 4];
    add(!/NOT registered/.test(ask.stdout), 'App id registered at Apple', id, `apple.mjs register --bundle-id ${id} --name "<name>"`, 7);
    add(!/NOT created/.test(ask.stdout), 'App record at Apple', ask.stdout.match(/App record:\s+(.*)/)?.[1], 'App Store Connect > Apps > + > New App', 7);
    if (files.includes('ios_certificate_key.pem') && /none belongs/.test(ask.stdout)) add(null, 'Certificate', '', 'your key fits none of the certificates at Apple: apple.mjs check', 6);
  } else add(null, 'App id registered, app record made', '', ask ? ask.stderr.replace(/^STOP: /, '').trim().split('\n')[0] : `needs the Apple key first`, 7);
}
if (android) {
  part('Android');
  add(null, 'Google Play Console', '', '25 USD once. No script can see this', 8);
  const jks = slug && files.includes(`${slug}-upload.jks`) && files.includes(`${slug}-upload-key.properties`);
  add(!!jks, 'Upload key and its passwords', `${slug}-upload.jks, ${slug}-upload-key.properties`, `keys.mjs android --slug ${slug ?? 'my_app'}`, 9);
  const google = files.filter((f) => f.endsWith('.json')).find((f) => { try { return JSON.parse(fs.readFileSync(path.join(home, f), 'utf8')).type === 'service_account'; } catch { return false; } });
  rows.push([google ? 'have' : 'extra', 'Google service account (.json)', google ?? 'only if scripts should upload to Google Play', 10]);
}

// What the build services already know. Names only, nobody can read the values back.
const want = [...(ios ? ['CERTIFICATE_PRIVATE_KEY', 'APP_STORE_CONNECT_PRIVATE_KEY', 'APP_STORE_CONNECT_KEY_IDENTIFIER', 'APP_STORE_CONNECT_ISSUER_ID'] : []), ...(android ? ['ANDROID_KEYSTORE_BASE64', 'CM_KEYSTORE_PASSWORD', 'CM_KEY_ALIAS', 'CM_KEY_PASSWORD'] : [])];
part('Saved in the build services');
const flags = android ? ` --android --slug ${slug ?? 'my_app'}` : '';
const list = gh && repo ? run('gh', 'secret', 'list', '--json', 'name') : null, there = list === null ? null : JSON.parse(list).map((s) => s.name);
if (there) { const no = want.filter((n) => !there.includes(n)); const apple = no.some((n) => !/^(ANDROID|CM)_/.test(n)); add(!no.length, 'GitHub', `all ${want.length}`, `${no.length} of ${want.length} missing: ${apple && android && no.length < want.length ? 'the Apple ones, which need the Apple key first' : `github.mjs setup${flags}`}`, 11); }
else add(null, 'GitHub', '', 'cannot look yet', 11);
let groups = null;
if (token && repo && slug) {
  const t = (process.env.CODEMAGIC_API_TOKEN ?? fs.readFileSync(path.join(home, 'codemagic_token'), 'utf8')).trim(), API = (process.env.CODEMAGIC_API ?? 'https://codemagic.io') + '/api/v3';
  const get = async (u) => { const r = await fetch(API + u, { headers: { 'x-auth-token': t } }); if (!r.ok) throw new Error(r.status); return (await r.json()).data; };
  try {
    const name = repo.replace(/\.git$/, '').split(/[/:]/).pop(), hit = (await get(`/user/apps?page_size=100&name=${encodeURIComponent(name)}`)).filter((x) => x.name.toLowerCase() === name.toLowerCase() && !x.archived);
    if (hit.length === 1) { groups = []; for (const g of await get(`/apps/${hit[0].id}/variable-groups?page_size=100`)) groups.push(...(await get(`/variable-groups/${g.id}/variables?page_size=100`)).map((v) => v.name)); }
  } catch {}
}
// Set up by hand on Codemagic's website: the Apple key and the Android key are kept in its forms, not as variables.
const forms = /app_store_connect: \w+_asc\b/.test(yaml);
if (githubOnly) {} // Codemagic is not used for this app
else if (groups && forms) add(groups.includes('CERTIFICATE_PRIVATE_KEY') || !ios, 'Codemagic', 'the certificate key; the others are in its Settings (manual.md)', 'the certificate key: manual.md step 7', 11);
else if (groups) { const no = want.filter((n) => !groups.includes(n)); add(!no.length, 'Codemagic', `all ${want.length}`, `${no.length} of ${want.length} missing: codemagic.mjs setup --slug ${slug}${android ? ' --android' : ''}`, 11); }
else add(null, 'Codemagic', '', token ? 'the app is not there yet: codemagic.mjs add' : 'cannot look without the token', 11);

for (const r of rows) console.log(r.length === 1 ? `\n${r[0]}` : `  ${r[0].padEnd(8)}${r[1].padEnd(37)}${r[2]}  [${r[3]}]`);
const miss = rows.filter((r) => r[0] === 'MISSING').length;
console.log(`\nKeys are kept in ${home}. Back that folder up.\n${miss ? `${miss} missing.` : 'Nothing is missing.'} The number in brackets is the step in references/what-you-need.md: what it is for, and the clicks.`);
