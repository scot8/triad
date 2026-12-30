#!/usr/bin/env node
// Asks GitHub, Codemagic and Apple whether a build can work, before it starts. Takes seconds, uses no build minutes, changes nothing.
// node accounts.mjs --workflow ios-testflight --on github|codemagic [--branch main] [--app <Codemagic app id>]
// build.mjs runs it before every build. Exit code 1: something is wrong, so the build would fail. 5: only this service is not ready, the other one may be.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { die, home } from './secrets.mjs';

const a = process.argv.slice(2), opt = (n) => { const i = a.indexOf('--' + n); return i < 0 ? undefined : a[i + 1]; };
const workflow = opt('workflow') ?? die('--workflow is needed'), on = opt('on') ?? die('--on is needed');
const run = (c, x) => { const r = spawnSync(c, x, { encoding: 'utf8', maxBuffer: 1 << 26 }); return { ok: r.status === 0, out: (r.stdout ?? '').trim(), err: (r.stderr ?? '').trim() }; };
const here = (f) => fileURLToPath(new URL(f, import.meta.url)), git = (...x) => run('git', x).out;
const bad = [], line = (state, name, text = '') => { console.log(`  ${state.padEnd(6)} ${name}${text ? ': ' + text : ''}`); if (state === 'FIX') bad.push(name); };
console.log('Accounts and code online:');

// 1. The build takes the code that is online, from one branch.
const now = git('branch', '--show-current'), branch = opt('branch') ?? 'main', mine = git('rev-parse', 'HEAD');
const online = run('git', ['ls-remote', 'origin', `refs/heads/${branch}`]);
if (!online.ok) line('?', 'Code online', 'could not ask, no connection to the repository');
else if (!online.out) line('FIX', 'Code online', `there is no branch "${branch}" online.${now ? ` You are on "${now}": add --branch ${now}` : ''}`);
else if (online.out.split(/\s/)[0] !== mine) line('FIX', 'Code online', now && now !== branch ? `you are on "${now}", but the build would take "${branch}". Add --branch ${now}, or merge first` : 'the code online is not the code here. Push (or pull) first');
else line('ok', 'Code online', `the build takes ${branch}, the same code as here`);

// 2. Are the keys saved where the build looks for them?
const signed = ['ios-testflight', 'android-release'].includes(workflow);
if (signed && on === 'github') {
  const file = fs.readFileSync('.github/workflows/launch.yml', 'utf8').replaceAll('\r\n', '\n');
  const job = file.split(/^  (?=[\w-]+:\n)/m).find((j) => j.startsWith(workflow + ':')) ?? '';
  const names = [...new Set([...job.matchAll(/secrets\.(\w+)/g)].map((m) => m[1]))].filter((n) => n !== 'GITHUB_TOKEN');
  const have = run('gh', ['secret', 'list', '--json', 'name', '--jq', '.[].name']);
  const gone = names.filter((n) => !have.out.split(/\s+/).includes(n));
  if (!have.ok) line('?', 'Keys on GitHub', 'could not read the list of names');
  else if (gone.length) line('FIX', 'Keys on GitHub', `missing: ${gone.join(', ')}. Run github.mjs setup${workflow === 'android-release' ? ' --android --slug <app>' : ''}`);
  else line('ok', 'Keys on GitHub', `all ${names.length} are saved`);
}
if (on === 'codemagic') {
  const r = run(process.execPath, [here('codemagic.mjs'), 'keys', '--workflow', workflow, ...(opt('app') ? ['--app', opt('app')] : [])]);
  line(r.ok ? 'ok' : 'FIX', 'Codemagic', (r.ok ? r.out : `${r.out}\n${r.err.replace(/^STOP: /, '')}`).trim().replaceAll('\n', '\n         '));
}

// 3. Will Apple take it?
if (workflow === 'ios-testflight') {
  const key = process.env.ASC_P8 || (fs.existsSync(home) && fs.readdirSync(home).some((f) => /^AuthKey_\w+\.p8$/.test(f)));
  let p = {}; try { p = JSON.parse(run(process.execPath, [here('check.mjs'), '.', '--json']).out); } catch {}
  const id = p.bundleIds?.[0];
  if (!key) line('?', 'Apple', `not asked: the Apple key is not in ${path.basename(home)} on this computer`);
  else if (!id) line('?', 'Apple', 'not asked: the app id was not found in the project');
  else {
    const r = run(process.execPath, [here('apple.mjs'), 'gate', '--bundle-id', id, ...(p.version ? ['--version', p.version.split('+')[0]] : [])]);
    if (r.ok) line('ok', 'Apple', r.out.replaceAll('\n', '\n         ')); else line('FIX', 'Apple', (r.out + '\n' + r.err.replace(/^STOP: /, '')).trim().replaceAll('\n', '\n         '));
  }
}
if (bad.length && bad.every((n) => /^(Keys on GitHub|Codemagic)$/.test(n))) { console.error(`Not ready here: ${bad.join(', ')}. No build minutes were used.`); process.exit(5); }
if (bad.length) { console.error(`STOP: fix this first: ${bad.join(', ')}. Nothing was started and no build minutes were used.`); process.exit(1); }
