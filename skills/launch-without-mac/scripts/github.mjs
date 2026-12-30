#!/usr/bin/env node
// Talks to GitHub Actions through the GitHub program "gh", which must be signed in (gh auth login).
// node github.mjs setup [--android --slug myapp] [--play <service-account.json>] [--replace]
//                      saves every secret the build needs in this repository
// node github.mjs secret --name <VAR> --file <path>                    (value goes from file to GitHub, never shown)
// node github.mjs build --workflow ios-check [--branch main] [--watch] (uses build minutes)
// node github.mjs watch --build <id>       waits, then shows the steps and the errors of a failed one
// Repository: the one this folder belongs to, or --repo owner/name
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { explain } from './explain.mjs';
import { report } from './aab.mjs';
import { collect, die, NO_TIME, NO_TIME_TEXT } from './secrets.mjs';
import { emptyReview, REVIEW } from './tools.mjs';

const [cmd, ...a] = process.argv.slice(2);
const has = (n) => a.includes('--' + n), opt = (n, d) => (has(n) ? a[a.indexOf('--' + n) + 1] : d), need = (n) => opt(n) ?? die(`--${n} is needed`);
if (!['setup', 'secret', 'build', 'watch'].includes(cmd)) die('Use: setup | secret | build | watch');
const FILE = 'launch.yml', wait = Number(process.env.POLL_MS ?? 20000), pause = () => new Promise((f) => setTimeout(f, wait));

const [exe, ...pre] = process.env.GH_TEST ? [process.execPath, process.env.GH_TEST] : ['gh'];
function gh(args, { input, quiet } = {}) {
  const r = spawnSync(exe, [...pre, ...args], { input, encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.error) die('The GitHub program "gh" is not installed: https://cli.github.com, then: gh auth login');
  if (r.status === 0) return r.stdout;
  if (quiet) return null;
  const why = explain(r.stderr);
  die(`GitHub said: ${r.stderr.trim().slice(0, 500)}${why ? '\n' + why : ''}`);
}
const json = (args, o) => { const t = gh(args, o); return t === null ? null : JSON.parse(t); };
const info = json(['repo', 'view', ...(opt('repo') ? [opt('repo')] : []), '--json', 'nameWithOwner,visibility,defaultBranchRef']);
const R = info.nameWithOwner, main = info.defaultBranchRef?.name || 'main';

const save = (name, value) => gh(['secret', 'set', name, '-R', R], { input: value });
async function watch(id) {
  let r, last = '', queued = 0, missing = 0;
  for (;;) {
    r = json(['run', 'view', String(id), '-R', R, '--json', 'status,conclusion,jobs,url'], { quiet: true }) ?? r;
    if (!r && ++missing > 15) die(`Build ${id} could not be read in ${R}. Is the number right? See https://github.com/${R}/actions`);
    if (r && r.status !== last) console.log((last = r.status));
    if (r?.status === 'completed') break;
    // GitHub sometimes has no free Mac. Waiting costs nothing, but it can take very long.
    if (r && r.status !== 'in_progress' && !r.jobs?.some((j) => j.steps?.length) && ++queued * wait > 20 * 60000) {
      gh(['run', 'cancel', String(id), '-R', R], { quiet: true });
      die('No GitHub machine was free for 20 minutes, so this build was taken back. It used no minutes.', NO_TIME);
    }
    await pause();
  }
  const jobs = r.jobs.filter((j) => j.conclusion !== 'skipped');
  jobs.flatMap((j) => j.steps).filter((s) => !/^(Post |Set up job|Complete job)/.test(s.name)).forEach((s) => console.log(`  ${(s.conclusion || '-').padEnd(9)} ${s.name}`));
  if (jobs.some((j) => /try-out/.test(j.name) && j.steps.length)) {
    emptyReview();
    if (gh(['run', 'download', String(id), '-R', R, '-n', 'ios-try', '-D', REVIEW], { quiet: true }) !== null) console.log(`The pictures are in ${REVIEW}. Look at every one.`);
  }
  if (jobs.some((j) => /^Opens on iOS/.test(j.name))) {
    emptyReview(); gh(['run', 'download', String(id), '-R', R, '-p', 'ios-versions-*', '-D', REVIEW], { quiet: true });
    for (const j of jobs.filter((x) => /^Opens on iOS/.test(x.name))) {
      const f = path.join(REVIEW, `ios-versions-${j.name.match(/\d+/)[0]}`, 'result.txt');
      console.log(fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim() : `[SKIP] ${j.name.replace('Opens on ', '')}: ${j.steps.length ? 'the check itself failed' : 'GitHub had no free Mac'}, so it was NOT tested`);
    }
    console.log(`The pictures are in ${REVIEW}. Look at every one.`);
  }
  if (r.conclusion === 'success' && jobs.some((j) => j.name === 'Android release')) {
    const to = path.join('.launch', 'android'); fs.rmSync(to, { recursive: true, force: true });
    const got = gh(['run', 'download', String(id), '-R', R, '-n', 'android-app-bundle', '-D', to], { quiet: true }) !== null && fs.readdirSync(to).find((f) => f.endsWith('.aab'));
    if (!got) console.log('The app could not be downloaded. Get it from the build page, under Artifacts: ' + r.url);
    else if (!report(path.join(to, got))) process.exitCode = 1;
  }
  if (r.conclusion === 'success') return console.log('finished');
  console.log(r.conclusion + '  ' + r.url);
  const notes = jobs.flatMap((j) => json(['api', `repos/${R}/check-runs/${j.databaseId}/annotations`], { quiet: true }) ?? []).map((n) => n.message).join('\n');
  // Not one step ran: the machine never started.
  if (!jobs.some((j) => j.steps.length)) {
    console.log(notes || 'The build never got a machine.');
    process.exit(NO_TIME_TEXT.test(notes) || /not acquired by Runner/i.test(notes) ? NO_TIME : 1);
  }
  const log = (gh(['run', 'view', String(id), '-R', R, '--log-failed'], { quiet: true }) ?? '').split('\n').map((l) => l.split('\t').slice(2).join('\t').replace(/^\uFEFF?[\dT:.Z-]+ /, ''));
  const bad = [...new Set(log.filter((l) => /(^|[\s:])error( •)?:|##\[error\]|\*\* .*FAILED|^FAILURE:|^\[FAIL\]|What went wrong|^e: |Exception:|not present on system|failed to publish|^\s*"message" : "(?!A server error)/i.test(l) && !/^\s*(export |echo |(\x1b|\^\[)\[36)/.test(l)))];
  // Some tools (flutter analyze, npm) never say "error:". Then the lines before the end of the step tell more.
  const told = bad.some((l) => !/^##\[error\]Process completed/.test(l)), end = log.findIndex((l) => /^##\[error\]/.test(l));
  console.log('\n--- what went wrong ---\n' + (told ? bad.slice(0, 15) : log.slice(Math.max(0, end - 40), end + 1)).map((l) => l.slice(0, 600)).join('\n'));
  const why = explain((told ? bad : log).join('\n') + '\n' + notes);
  if (why) console.log('\n' + why);
  process.exitCode = 1;
}

if (cmd === 'setup') {
  const vars = Object.assign({}, ...Object.values(collect(opt, has)));
  const there = json(['secret', 'list', '-R', R, '--json', 'name']).map((s) => s.name);
  const old = has('replace') ? [] : Object.keys(vars).filter((k) => there.includes(k));
  if (old.length) console.log(`${old.join(', ')} already there, left alone. To replace them: --replace`);
  const fresh = Object.keys(vars).filter((k) => !old.includes(k));
  fresh.forEach((k) => save(k, vars[k]));
  if (fresh.length) console.log(`${R}: saved ${fresh.join(', ')} as secrets.`);
} else if (cmd === 'secret') {
  save(need('name'), fs.readFileSync(need('file'), 'utf8').replace(/\r?\n$/, '')); console.log(`${R}: saved ${opt('name')} as a secret.`);
} else if (cmd === 'build') {
  if (gh(['api', `repos/${R}/contents/.github/workflows/${FILE}?ref=${main}`], { quiet: true }) === null) die(`.github/workflows/${FILE} is not on GitHub's "${main}" branch yet. Commit and push it first.`);
  const newest = () => (json(['run', 'list', '-R', R, '--workflow', FILE, '--event', 'workflow_dispatch', '--limit', '1', '--json', 'databaseId'], { quiet: true }) ?? [])[0]?.databaseId;
  const before = newest();
  gh(['workflow', 'run', FILE, '-R', R, '--ref', opt('branch', main), '-f', `build=${need('workflow')}`]);
  let id; for (let i = 0; i < 20 && (!id || id === before); i++) { await new Promise((f) => setTimeout(f, Math.min(wait, 3000))); id = newest(); }
  if (!id || id === before) die(`Started, but the build does not show up yet. Look at https://github.com/${R}/actions`);
  console.log(`Started build ${id} on GitHub`);
  if (has('watch')) await watch(id); else console.log(`Next: node github.mjs watch --build ${id}`);
} else await watch(need('build'));
