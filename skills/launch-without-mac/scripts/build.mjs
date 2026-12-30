#!/usr/bin/env node
// One command for a build. Uses Codemagic, and goes on with GitHub Actions by itself when Codemagic's free time is used up (or the other way round).
// node build.mjs ios-check | ios-try | ios-versions | ios-testflight | android-release   [--branch main] [--on codemagic|github] [--app <Codemagic app id>]
// ios-testflight and android-release only start when the checks are done: ready.mjs.
// Order: Codemagic first (more free minutes). A public repository starts on GitHub, which is free there without a limit.
// A build that fails because of the app is not tried again on the other service: it would fail there too and cost minutes.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { die, home, NO_TIME } from './secrets.mjs';

const [workflow, ...a] = process.argv.slice(2);
const opt = (n) => { const i = a.indexOf('--' + n); return i < 0 ? undefined : a[i + 1]; };
if (!['ios-check', 'ios-try', 'ios-versions', 'ios-testflight', 'android-release'].includes(workflow)) die('Use: build.mjs ios-check | ios-try | ios-versions | ios-testflight | android-release');
const run = (c, ...x) => { const r = spawnSync(c, x, { encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() : null; };

// A build uses what is online, not what is on this computer.
if (Number(run('git', 'rev-list', '--count', '@{u}..HEAD') ?? 0)) die('There are commits that are not pushed yet. Push first, or the build uses the old code.');
if (run('git', 'status', '--porcelain')) console.log('Note: some changes here are not committed, so they are not in this build.');

const token = process.env.CODEMAGIC_API_TOKEN || fs.existsSync(path.join(home, 'codemagic_token'));
const visibility = process.env.GH_TEST ? process.env.GH_TEST_VISIBILITY ?? 'PRIVATE' : run('gh', 'repo', 'view', '--json', 'visibility', '--jq', '.visibility');
const noGithub = () => run('gh', '--version') === null ? 'the program "gh" is not installed (cli.github.com)'
  : run('gh', 'auth', 'status') === null ? '"gh" is not signed in (gh auth login)'
  : !run('git', 'remote') ? 'this app is not online yet (gh repo create <name> --private --source . --push, after a yes)'
  : 'GitHub does not find the repository of this folder (git remote -v)';
const missing = {
  codemagic: !fs.existsSync('codemagic.yaml') ? 'no codemagic.yaml' : !token ? 'no Codemagic token (keys.mjs token)' : null,
  github: !fs.existsSync('.github/workflows/launch.yml') ? 'no .github/workflows/launch.yml' : !visibility ? noGithub() : null,
};
const only = workflow === 'ios-versions' ? 'github' : opt('on'); // only GitHub has Macs with old and new iPhones
if (workflow === 'ios-versions' && !missing.github && !fs.readFileSync('.github/workflows/launch.yml', 'utf8').includes('ios-versions')) die('Your build file is older than this check. Run prepare.mjs again with --force and the same options, then push.');
if (only && !(only in missing)) die('--on must be codemagic or github');
const order = only ? [only] : visibility === 'PUBLIC' ? ['github', 'codemagic'] : ['codemagic', 'github'];
const ready = order.filter((s) => !missing[s]);
if (!ready.length) die('No build service is ready:\n' + order.map((s) => `  ${s}: ${missing[s]}`).join('\n') + '\nOne of them is enough. All keys and accounts: need.mjs');

// Only a checked app goes to testers.
const goesOut = { 'ios-testflight': 'ios', 'android-release': 'android' }[workflow];
const checks = (...x) => spawnSync(process.execPath, [fileURLToPath(new URL('ready.mjs', import.meta.url)), ...x], { stdio: 'inherit' }).status;
if (checks(...(goesOut ? ['gate', goesOut] : ['auto'])) !== 0) process.exit(1);

for (const [i, s] of ready.entries()) {
  console.log(`\n== ${workflow} on ${s === 'github' ? 'GitHub Actions' : 'Codemagic'} ==`);
  // Seconds now instead of a failed build later.
  const fit = spawnSync(process.execPath, [fileURLToPath(new URL('accounts.mjs', import.meta.url)), '--workflow', workflow, '--on', s, ...(opt('branch') ? ['--branch', opt('branch')] : []), ...(opt('app') ? ['--app', opt('app')] : [])], { stdio: 'inherit' }).status;
  if (fit === 5 && i + 1 < ready.length) { console.log('Going on with the other service. Fix this one later.'); continue; }
  if (fit !== 0) process.exit(1);
  const extra = [...(opt('branch') ? ['--branch', opt('branch')] : []), ...(s === 'codemagic' && opt('app') ? ['--app', opt('app')] : []),
    ...(s === 'codemagic' && i + 1 < ready.length ? ['--max-wait', process.env.MAX_WAIT ?? '20'] : [])]; // only when there is another service to go to
  const { status } = spawnSync(process.execPath, [fileURLToPath(new URL(`${s}.mjs`, import.meta.url)), 'build', '--workflow', workflow, '--watch', ...extra], { stdio: 'inherit' });
  if (status === 0 && goesOut) checks('sent');
  if (status !== NO_TIME) process.exit(status ?? 1);
  if (i + 1 < ready.length) console.log('No machine there now. Going on with the other service.');
}
const other = order.find((s) => missing[s]);
die(`No machine for this build now, so nothing was built.${other ? ` The other service is not ready: ${missing[other]}.` : ''}\nFree time used up? It comes back every month: Codemagic on the 1st, GitHub on the date under Settings > Billing. Paying for more is the person's decision.`);
