#!/usr/bin/env node
// Talks to Codemagic, so nobody has to copy logs out of the browser.
// node codemagic.mjs apps
// node codemagic.mjs add --repo https://github.com/me/app --type flutter
// node codemagic.mjs setup --app <id> --slug myapp [--android] [--play <service-account.json>]
//                          saves every secret the build needs, then checks codemagic.yaml
// node codemagic.mjs keys --workflow ios-testflight            are the build file and its keys fine? Changes nothing
// node codemagic.mjs validate --app <id> [--file codemagic.yaml]
// node codemagic.mjs secret --app <id> --group <name> --name <VAR> --file <path>   (value goes from file to Codemagic, never shown)
// node codemagic.mjs build --app <id> --workflow ios-check [--branch main] [--watch]   (uses build minutes)
// node codemagic.mjs watch --build <id>       waits, then shows the steps and the log of a failed one
// --app can be left out when the app in Codemagic has the name of this repository.
// Token: CODEMAGIC_API_TOKEN, or the file ~/app-signing/codemagic_token
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { explain } from './explain.mjs';
import { report } from './aab.mjs';
import { collect, die, home, NO_TIME, NO_TIME_TEXT } from './secrets.mjs';
import { emptyReview, REVIEW } from './tools.mjs';

const [cmd, ...a] = process.argv.slice(2);
const opt = (n, d) => { const i = a.indexOf('--' + n); return i < 0 ? d : a[i + 1]; };
const need = (n) => opt(n) ?? die(`--${n} is needed`);
const API = (process.env.CODEMAGIC_API ?? 'https://codemagic.io') + '/api/v3';
const file = path.join(home, 'codemagic_token');
const token = (process.env.CODEMAGIC_API_TOKEN ?? (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '')).trim();
if (!['apps', 'add', 'setup', 'keys', 'validate', 'secret', 'build', 'watch'].includes(cmd)) die('Use: apps | add | setup | validate | secret | build | watch');
if (!token) die(`No Codemagic token. Get it in Codemagic (Account settings > API token) and save it as ${file}`);

async function api(method, url, body, type = 'application/json', quiet = false) {
  // Reading may be tried again. Sending may not: a build could start twice.
  let r, text, j, why;
  for (let left = method === 'GET' ? 3 : 1; left && !j; left--) {
    why = ''; r = await fetch(API + url, { method, headers: { 'x-auth-token': token, ...(body && { 'Content-Type': type }) }, body }).catch((e) => { why = e.cause?.code ?? e.message; });
    text = r ? await r.text() : ''; try { j = JSON.parse(text); } catch { if (!text && r?.ok) j = {}; }
    if (!j && left > 1) await new Promise((f) => setTimeout(f, Number(process.env.POLL_MS ?? 3000)));
  }
  if (!r) return quiet ? { status: why } : die(`No connection to Codemagic (${why}). Check the internet and try again.`);
  j ??= {};
  if (r.ok) return j;
  if (quiet) return { status: r.status, text: text.slice(0, 300) };
  die(r.status === 401 || r.status === 403 ? 'Codemagic refused the token (or it has no access to this app).' : `Codemagic said ${r.status}: ${text.slice(0, 500)}`);
}

async function appId() {
  if (opt('app')) return opt('app');
  let url = ''; try { url = execFileSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch {}
  const name = url.replace(/\.git$/, '').split(/[/:]/).pop();
  const hits = name ? (await api('GET', `/user/apps?page_size=100&name=${encodeURIComponent(name)}`)).data.filter((x) => !x.archived && x.name.toLowerCase() === name.toLowerCase()) : [];
  return hits.length === 1 ? hits[0].id : die(`Found ${hits.length} apps called "${name}" in Codemagic. Add --app <id>; the ids are in: node codemagic.mjs apps`);
}

async function store(app, group, vars, skip = false) {
  const find = async () => (await api('GET', `/apps/${app}/variable-groups?page_size=100`)).data.find((x) => x.name === group);
  let g = await find();
  if (!g) { await api('POST', `/apps/${app}/variable-groups`, JSON.stringify({ name: group })); g = (await find()) ?? die('The group was not created.'); }
  const there = (await api('GET', `/variable-groups/${g.id}/variables?page_size=100`)).data.map((v) => v.name);
  const old = Object.keys(vars).filter((k) => there.includes(k)), fresh = Object.keys(vars).filter((k) => !there.includes(k));
  if (old.length) (skip ? console.log : die)(`${group}: ${old.join(', ')} already there, left alone. To replace: delete it on the website, then run this again.`);
  if (!fresh.length) return;
  await api('POST', `/variable-groups/${g.id}/variables`, JSON.stringify({ secure: true, variables: fresh.map((name) => ({ name, value: vars[name] })) }));
  console.log(`${group}: saved ${fresh.join(', ')} as secrets.`);
}

async function validate(app) {
  const { data } = await api('POST', `/apps/${app}/codemagic-yaml/validate`, fs.readFileSync(opt('file', 'codemagic.yaml')), 'application/yaml');
  data.errors.forEach((e) => console.log(`PROBLEM ${e.workflow ? `[${e.workflow}] ` : ''}${e.message}`));
  console.log(data.valid ? 'Codemagic accepts codemagic.yaml. Workflows: ' + data.workflows.map((w) => w.id).join(', ') : 'Codemagic would refuse this file.');
  if (!data.valid) { console.log(explain(data.errors.map((e) => e.message).join('\n'))); process.exitCode = 1; }
}

if (cmd === 'apps') {
  const { data } = await api('GET', '/user/apps?page_size=100');
  data.forEach((x) => console.log(`${x.id}  ${x.name}`));
  if (!data.length) console.log('No apps yet. Add the repository on the website: Applications > Add application');
} else if (cmd === 'add') {
  const project_type = { flutter: 'flutter-app', 'react-native': 'react-native', expo: 'react-native', capacitor: 'ionic', native: 'ios-app' }[opt('type', 'flutter')] ?? 'other';
  const me = (await api('GET', '/user/teams?page_size=100')).data.find((t) => t.personal) ?? die('No personal account found. Add the app on the website.');
  const repository_url = need('repo').replace(/^git@github\.com:/, 'https://github.com/').replace(/\.git$/, '');
  const provider = /github\.com/.test(repository_url) ? 'github' : /gitlab\.com/.test(repository_url) ? 'gitlab' : /bitbucket\.org/.test(repository_url) ? 'bitbucket' : 'generic';
  const r = await api('POST', `/teams/${me.id}/apps`, JSON.stringify({ provider, repository_url, project_type }), undefined, true);
  if (/has no access to it|does not exist/.test(r.text ?? '') && provider === 'github') die(`Codemagic may not see this repository yet. Every new repository needs this once. Ask "May I give Codemagic access to this app?", then do it in Chrome:
  1. Open https://github.com/settings/installations and press Configure next to "Codemagic CI/CD". GitHub may ask for the password again.
  2. Repository access > Only select repositories > Select repositories > ${repository_url.split('/').pop()}
  3. Press Save. Then run this again.
Codemagic is not in that list? In Codemagic: Applications > Add application > GitHub, and follow it.`);
  if (!r.data?.id) die(`Codemagic did not add it (${r.status}${r.text ? ': ' + r.text : ''}).\nDo it on the website: Applications > Add application. If the repository is not in the list, give Codemagic access to it there.`);
  console.log(`Added. App id: ${r.data.id}`);
} else if (cmd === 'setup') {
  const slug = need('slug'), all = Object.entries(collect(opt, (n) => a.includes('--' + n))).map(([k, vars]) => [`${slug}_${k}`, vars]), app = await appId();
  for (const [group, vars] of all) await store(app, group, vars, true);
  await validate(app);
} else if (cmd === 'keys') {
  const app = await appId(), text = fs.readFileSync(opt('file', 'codemagic.yaml'), 'utf8').replaceAll('\r\n', '\n');
  const { data } = await api('POST', `/apps/${app}/codemagic-yaml/validate`, text, 'application/yaml');
  if (!data.valid) die('Codemagic would refuse codemagic.yaml: ' + data.errors.map((e) => e.message).join('; '));
  const part = text.split(/^  (?=[\w-]+:\n)/m).find((p) => p.startsWith(need('workflow') + ':')) ?? die(`codemagic.yaml has no workflow ${need('workflow')}`);
  const groups = [...(part.match(/^ +groups:.*\n((?: +- .*\n)+)/m)?.[1] ?? '').matchAll(/- (\S+)/g)].map((m) => m[1]);
  const all = groups.length ? (await api('GET', `/apps/${app}/variable-groups?page_size=100`)).data : [];
  const need4 = { signing: ['CERTIFICATE_PRIVATE_KEY', 'APP_STORE_CONNECT_PRIVATE_KEY', 'APP_STORE_CONNECT_KEY_IDENTIFIER', 'APP_STORE_CONNECT_ISSUER_ID'], android: ['CM_KEYSTORE_PASSWORD', 'CM_KEY_ALIAS', 'CM_KEY_PASSWORD'] };
  for (const name of groups) {
    const g = all.find((x) => x.name === name); if (!g) die(`The keys are not saved there: no group ${name}. Run codemagic.mjs setup --slug ${name.replace(/_(signing|android|play|config)$/, '')}`);
    const there = (await api('GET', `/variable-groups/${g.id}/variables?page_size=100`)).data.map((v) => v.name);
    const gone = Object.entries(need4).flatMap(([k, l]) => (name.endsWith('_' + k) ? l : [])).filter((k) => part.includes(k) && !there.includes(k));
    if (gone.length) die(`The group ${name} misses ${gone.join(', ')}. Run codemagic.mjs setup again.`);
  }
  console.log(`accepts codemagic.yaml${groups.length ? `, the keys are saved (${groups.join(', ')})` : ''}`);
} else if (cmd === 'validate') await validate(await appId());
else if (cmd === 'secret') await store(await appId(), need('group'), { [need('name')]: fs.readFileSync(need('file'), 'utf8').replace(/\r?\n$/, '') });
else if (cmd === 'build') {
  const r = await api('POST', `/apps/${await appId()}/builds`, JSON.stringify({ workflow_id: need('workflow'), branch: opt('branch', 'main') }), undefined, true);
  if (r.status === 402) die('Codemagic has no free build time left this month.', NO_TIME);
  if (!r.data) { const why = explain(r.text); die(`Codemagic did not start the build (${r.status}): ${r.text}${why ? '\n' + why : ''}`); }
  console.log(`Started build ${r.data.id} on Codemagic`);
  if (a.includes('--watch')) await watch(r.data.id); else console.log(`Next: node codemagic.mjs watch --build ${r.data.id}`);
} else await watch(need('build'));

async function watch(id) {
  const done = ['finished', 'failed', 'canceled', 'timeout', 'skipped'], wait = Number(process.env.POLL_MS ?? 20000);
  const start = Date.now(), patience = Number(opt('max-wait', Infinity)) * 60000;
  let last = '', b, missing = 0;
  for (;;) {
    const r = await api('GET', `/builds/${id}`, undefined, undefined, true);
    // A new build can be unreadable for a moment, and the internet can drop. The build goes on by itself meanwhile.
    if (!r.data) { if (++missing > 15) die(`Could not read the build for a while (${r.status ?? 'an odd answer'}). It is still running. Go on with: node codemagic.mjs watch --build ${id}`); }
    else { missing = 0; b = r.data; if (b.status !== last) console.log((last = b.status)); if (done.includes(b.status)) break;
      // A long queue, and the other service is ready: take this one back. It used no minutes.
      if (['initializing', 'queued', 'waiting'].includes(b.status) && Date.now() - start > patience) {
        const c = await api('POST', `/builds/${id}/cancel`, undefined, undefined, true);
        if (!c.status || c.status === 404) die(`Codemagic had no free Mac for ${opt('max-wait')} minutes, so this build was taken back.`, NO_TIME);
      }
    }
    await new Promise((f) => setTimeout(f, wait));
  }
  const steps = (await api('GET', `/builds/${id}/actions?page_size=100`)).data;
  steps.forEach((s) => console.log(`  ${(s.status ?? '-').padEnd(8)} ${s.name}`));
  b.artifacts?.forEach((f) => console.log(`  file     ${f.name}${f.size_in_bytes ? `, ${Math.max(1, Math.round(f.size_in_bytes / 1e6))} MB` : ''}${f.version_code ? `, build number ${f.version_code}` : ''}`));
  const zip = b.artifacts?.find((f) => f.name === 'ios-try.zip');
  if (zip) {
    emptyReview();
    const url = new URL(zip.short_lived_download_url); // the token is for Codemagic only, not for the place where files are kept
    const r = await fetch(url, { headers: url.origin === new URL(API).origin ? { 'x-auth-token': token } : {} });
    if (!r.ok) console.log(`The pictures could not be downloaded (${r.status}). Get ios-try.zip from the build page.`);
    if (r.ok) {
      fs.writeFileSync(path.join(REVIEW, zip.name), Buffer.from(await r.arrayBuffer()));
      const open = [['tar', '-xf', zip.name], ['unzip', '-oq', zip.name]].some(([c, ...x]) => spawnSync(c, x, { cwd: REVIEW }).status === 0);
      console.log(open ? `The pictures are in ${REVIEW}. Look at every one.` : `Saved ${path.join(REVIEW, zip.name)}. Unpack it and look at every picture.`);
    }
  }
  const app = b.status === 'finished' && b.artifacts?.find((f) => f.name.endsWith('.aab'));
  if (app) {
    const url = new URL(app.short_lived_download_url), r = await fetch(url, { headers: url.origin === new URL(API).origin ? { 'x-auth-token': token } : {} }), to = path.join('.launch', 'android');
    if (!r.ok) console.log(`The app could not be downloaded (${r.status}). Get it from the build page.`);
    else { fs.mkdirSync(to, { recursive: true }); fs.writeFileSync(path.join(to, 'app-release.aab'), Buffer.from(await r.arrayBuffer())); if (!report(path.join(to, 'app-release.aab'))) process.exitCode = 1; }
  }
  if (b.failure_message) console.log(b.failure_message);
  if (b.status !== 'finished' && NO_TIME_TEXT.test(b.failure_message ?? '')) process.exit(NO_TIME);
  if (b.status !== 'finished') {
    // The signing step can look fine and still be the cause, so its log is searched too.
    let logs = '';
    for (const s of steps.filter((x) => x.status === 'failed' || /sign/i.test(x.name))) {
      const l = (await api('GET', `/builds/${id}/actions/${s.id}/log?max_bytes=20000`)).data;
      logs += (l.text ?? '') + '\n';
      if (s.status === 'failed') console.log(`\n--- end of the log: ${s.name} ---\n${l.text?.slice(-4000) ?? `(log ${l.state})`}`);
    }
    const why = explain(logs);
    if (why) console.log('\n' + why);
  }
  if (b.status !== 'finished') process.exitCode = 1;
}
