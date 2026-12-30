#!/usr/bin/env node
// The checks before a build goes out, so one build is enough. build.mjs asks this script and sends nothing while a chosen check is open.
// node ready.mjs choose setup,testing,security,store   what the person picked. Only that is asked for later
// node ready.mjs                                  runs the automatic checks and shows what is still open
// node ready.mjs done <check> --note "result"     you did this check on the code as it is now and nothing is open
// node ready.mjs skip <check> --reason "why"      only when the person decides so
// node ready.mjs status                           what was checked, when, and what never was. Tell the person before every build
// node ready.mjs next changed|all|none            a later build: what the person wants checked again
// node ready.mjs gate ios|android                 exit code 0 when the app may go out (build.mjs calls this)
// Checks: security, store, tryout-ios, tryout-android. How to do them: references/checks.md, testing.md
// First build: every chosen check, on the whole app. A check counts until the app's files change.
// Then the person says how the next build goes: check what changed, check everything again, or check nothing.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { flutter, python } from './tools.mjs';

const [cmd = 'show', what, ...a] = process.argv.slice(2);
const opt = (n) => { const i = a.indexOf('--' + n); return i < 0 ? undefined : a[i + 1]; };
const die = (m) => { console.error('STOP: ' + m); process.exit(1); };
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const git = (...x) => { const r = spawnSync('git', x, { encoding: 'utf8', maxBuffer: 1 << 28 }); return r.status === 0 ? r.stdout.trim() : null; };

// The person's choice decides which checks count. The automatic ones always run: they are quick and cost nothing.
const PARTS = ['security', 'testing', 'store', 'setup'], partOf = (check) => (check.startsWith('tryout') ? 'testing' : check);
const CHECKS = { security: 'Security audit', store: 'Store rules', 'tryout-ios': 'App tried on iPhone', 'tryout-android': 'App tried on Android' };
if (!['show', 'status', 'choose', 'done', 'skip', 'next', 'gate', 'sent', 'auto'].includes(cmd)) die('Use: ready.mjs [choose <parts> | done <check> | skip <check> | next changed|all|none | gate ios|android]');
// The parts are asked before anything else, so saving them must work in an app that is not in git yet.
const HEAD = git('rev-parse', 'HEAD') ?? (cmd === 'choose' ? '' : die('Not a git repository, or nothing is committed yet. prepare.mjs starts one; then commit.'));
process.chdir(git('rev-parse', '--show-toplevel') ?? '.');
// Real changes only: Flutter rewrites some files with other line endings, and that is no change.
const open = (git('diff', 'HEAD', '--name-only') ?? '').split('\n').filter(Boolean), dirty = open.length > 0;
const COMMIT = `Changes that are not committed: ${open.slice(0, 8).join(', ')}${open.length > 8 ? ' and more' : ''}. `;

const FILE = path.join('.launch', 'ready.json');
const state = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {};
const save = () => { fs.mkdirSync('.launch', { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(state, null, 2) + '\n'); };

// Files that cannot change how the app behaves.
const QUIET = /^(docs|\.github|\.launch|\.claude|\.agents)\/|\.md$|^(codemagic\.yaml|\.gitignore|\.gitattributes)$/i;
function changed(name) {
  if (!state[name]) return null;
  const since = (c) => { const list = git('diff', '--name-only', c, HEAD); return list === null ? ['(the history was rewritten: check everything)'] : list.split('\n').filter((f) => f && !QUIET.test(f)); };
  const now = since(state[name].commit);
  // Skipped last time? Then what changed before that still counts as not checked.
  return now.length && state[name].checked ? since(state[name].checked) : now;
}
// checked = the last code that was really looked at. A skip keeps the old one.
const note = (name, result, text) => {
  const checked = result === 'ok' ? HEAD : state[name]?.checked;
  state[name] = { commit: HEAD, ...(checked && { checked }), date: new Date().toISOString().slice(0, 10), result, note: text };
};

const has = (f) => fs.existsSync(f);
function run(name, exe, args, { cwd, ok = (c) => c === 0 } = {}) {
  return new Promise((done) => {
    const bat = process.platform === 'win32' && !/\.exe$/i.test(exe), quote = (s) => (/[\s&()]/.test(s) ? `"${s}"` : s);
    const p = bat ? spawn([exe, ...args].map(quote).join(' '), { cwd, shell: true, env: { ...process.env, CI: '1' } }) : spawn(exe, args, { cwd, env: { ...process.env, CI: '1' } });
    let out = ''; p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d));
    const t = setTimeout(() => { out += '\nStopped after 15 minutes.'; p.kill(); }, 15 * 60000);
    p.on('error', (e) => { clearTimeout(t); done({ name, ok: false, out: String(e) }); });
    p.on('close', (c) => { clearTimeout(t); done({ name, ok: ok(c, out), out }); });
  });
}

// Apple's common reasons, on exactly what is in git: build leftovers on this computer give false alarms.
async function storeScan() {
  const py = python(); if (!py) return console.log('  -      Store scan: needs Python. Without it, do the store check by reading only.');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'launch-'));
  try {
    const tar = path.join(tmp, 'app.tar'), app = path.join(tmp, 'app'); fs.mkdirSync(app);
    // Links (Capacitor 9 has some) stop tar on Windows, and the scan does not need them.
    const links = (git('ls-tree', '-r', '-z', 'HEAD') ?? '').split('\0').filter((l) => l.startsWith('120000')).map((l) => ':(exclude,literal)' + l.split('\t')[1]);
    if (git('archive', '--format=tar', '-o', tar, 'HEAD', ...(links.length ? ['--', '.', ...links] : [])) === null || spawnSync('tar', ['-xf', 'app.tar', '-C', 'app'], { cwd: tmp }).status !== 0) return console.log('  -      Store scan: could not unpack the code.');
    const r = spawnSync(py, [here('../checks/never-reject/scripts/preflight_audit.py'), app], { encoding: 'utf8', env: { ...process.env, PYTHONUTF8: '1' }, maxBuffer: 1 << 28 });
    const text = (r.stdout ?? '').replaceAll('\r\n', '\n').replaceAll(app, '.');
    if (!/^Scanned \d+/m.test(text)) return console.log('  -      Store scan did not work, so nothing was scanned:\n' + String(r.stderr || r.error || text).trim().slice(-600));
    fs.mkdirSync('.launch', { recursive: true }); fs.writeFileSync(path.join('.launch', 'store-scan.txt'), text);
    const parts = text.split(/^=+\n/m), part = (n) => (parts[parts.findIndex((x) => x.startsWith(n + ' (')) + 1 || parts.length] ?? '').match(/^\[.*$/gm) ?? [];
    const bad = part('BLOCKER');
    console.log(`  look   Store scan: ${bad.length} possible blockers, ${part('WARN').length} warnings, in .launch/store-scan.txt. Some are false alarms: judge each one in the store check.`);
    bad.forEach((l) => console.log('           ' + l));
    return true;
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

let autoOk = false; // the result without the question whether everything is committed
async function auto() {
  console.log('Automatic checks:');
  const jobs = [run('Project ready to build', process.execPath, [here('check.mjs'), '.', '--json'], { ok: (c, out) => { try { return !JSON.parse(out).fix.length; } catch { return false; } } })];
  let pkg = {}; try { pkg = JSON.parse(fs.readFileSync('package.json', 'utf8')); } catch {}
  let tests = false;
  if (has('pubspec.yaml')) {
    const f = flutter(process.cwd()) ?? die('Flutter was not found on this computer, so the code could not be checked.');
    jobs.push(run('Code analysis', f, ['analyze', '--no-fatal-infos', '--no-fatal-warnings']));
    if ((tests = has('test'))) jobs.push(run('Tests', f, ['test']));
  } else if (pkg.name || pkg.scripts) {
    if (!has('node_modules')) die('The packages are not installed here (npm install), so the code could not be checked.');
    if (has('tsconfig.json')) jobs.push(run('Type check', 'npx', ['--no-install', 'tsc', '--noEmit']));
    if ((tests = pkg.scripts?.test && !/no test specified/.test(pkg.scripts.test))) jobs.push(run('Tests', 'npm', ['test']));
  }
  const res = await Promise.all(jobs);
  for (const r of res) {
    // The project check is a list of its own: show every line of it.
    if (r.name === 'Project ready to build') { try { const p = JSON.parse(r.out); p.items.forEach((i) => console.log(`  ${{ ok: 'ok    ', ask: 'look  ', fix: 'FAILED' }[i.state]} ${i.name}`)); [...p.fix, ...p.ask].forEach((t) => console.log('         - ' + t)); if (r.ok || p.fix.length) continue; } catch {} }
    console.log(`  ${r.ok ? 'ok    ' : 'FAILED'} ${r.name}`);
    if (r.ok) continue;
    let text = r.out.trim().split('\n').slice(-25).join('\n'); try { text = JSON.parse(r.out).fix.join('\n'); } catch {}
    console.log(text.replace(/^/gm, '         '));
  }
  if (!tests) console.log('  -      Tests: there are none. Write some for the main things the app does.');
  const scanned = await storeScan();
  const ok = autoOk = res.every((r) => r.ok);
  if (dirty) console.log('  Not saved. ' + COMMIT + 'Commit them, then run this again.');
  else { state.auto = { commit: HEAD, date: new Date().toISOString().slice(0, 10), result: !ok ? 'failed' : scanned ? 'ok' : 'ok without the store scan' }; save(); }
  return ok && !dirty;
}

// Same code as last time: the slow checks need no second run. The project check does, because it also reads the build files and takes a second.
function again() {
  if (state.auto?.result !== 'ok' || changed('auto').length || dirty) return null;
  let p; try { p = JSON.parse(spawnSync(process.execPath, [here('check.mjs'), '.', '--json'], { encoding: 'utf8' }).stdout); } catch { return null; }
  if (p.fix.length) { console.log('Automatic checks: FAILED\n' + p.fix.map((t) => '         - ' + t).join('\n')); return false; }
  console.log(`Automatic checks: ok (${p.items.length} things in the project, and the tests and the store scan of this same code)`); return true;
}

function show(all) {
  let left = 0;
  const names = all.filter((n) => state.chosen?.includes(partOf(n))), not = all.filter((n) => !names.includes(n));
  if (names.length) console.log('Chosen checks:');
  if (not.length) console.log(`  Not chosen: ${not.map((n) => `${CHECKS[n]} (${state[n]?.checked ? 'last done ' + state[n].date : 'NEVER done'})`).join(', ')}`);
  for (const n of names) {
    const s = state[n], c = changed(n);
    if (s && !c.length) { console.log(`  ${s.result.padEnd(8)}${CHECKS[n]} (${s.date}): ${s.note}`); continue; }
    left++;
    const whole = !s?.checked || s.next === 'all';
    console.log(`  OPEN    ${CHECKS[n]} [${n}]${!s ? ': not done yet' : whole ? s.checked ? `: again, the whole app (last time ${s.date})` : ': skipped last time, so never done yet' : `: ${c.length} changed files since ${s.date}${s.next ? ', check these:' : ':'}`}`);
    if (!whole) c.slice(0, 30).forEach((f) => console.log('           ' + f)), c.length > 30 && console.log(`           and ${c.length - 30} more`);
  }
  return left;
}

// Checks from an earlier build, where the app changed since and nobody said yet how to go on.
// Not sent yet? Then the changes are fixes from this same round, and they simply need a look.
const undecided = (names) => names.filter((n) => state.chosen?.includes(partOf(n)) && state[n]?.sent && !state[n].next && changed(n).length);
const ASK = `This app was checked before and has changed since. Show the person all four parts and save what they pick: ready.mjs choose <parts>. Then for the picked checks:
  Only what changed                             ready.mjs next changed
  Everything again (most tokens)                ready.mjs next all
  No checks, just build (they picked none)      ready.mjs next none
The automatic checks run every time: they are quick and cost no tokens.`;

if (cmd === 'status') {
  const sent = Object.keys(CHECKS).some((n) => state[n]?.sent), names = Object.keys(CHECKS).filter((n) => n !== 'tryout-android' || has('android') || has('app'));
  for (const n of names) {
    const s = state[n], c = changed(n);
    console.log(`  ${CHECKS[n].padEnd(22)}${!s?.checked ? 'NEVER done' : `done ${s.date}${!c.length ? ', nothing changed since' : `, ${c.length} changed files since`}`}${s?.result === 'skipped' ? (s.sent ? ' (skipped for the last build)' : ' (skipped)') : ''}`);
  }
  console.log(sent ? '\nShow the person all four parts, with when each was last done, and wait. Then: ready.mjs choose <what they picked>, and ready.mjs next changed|all for picked checks that have changed files.'
    : `\nNothing went out yet. ${state.chosen ? `Chosen: ${state.chosen.join(', ')}. You did not ask them in this round? ` : 'Asked which of the four parts they want? '}Ask and wait, showing all four, then: ready.mjs choose <what they picked>`);
} else if (cmd === 'choose') {
  const list = (what ?? '').split(',').map((s) => s.trim()).filter(Boolean), odd = list.filter((s) => !PARTS.includes(s));
  if (!list.length || odd.length) die(`Use: ready.mjs choose ${PARTS.join(',')}   (one or more of these)`);
  state.chosen = list; save(); console.log('Saved: ' + list.join(', ') + '.');
} else if (cmd === 'done' || cmd === 'skip') {
  if (!CHECKS[what]) die('Which check? ' + Object.keys(CHECKS).join(', '));
  if (dirty) die(COMMIT + 'Commit them first: a check counts for one exact state of the code.');
  const plain = process.argv.slice(4).join(' ');
  const text = opt(cmd === 'done' ? 'note' : 'reason') || (plain.startsWith('--') ? '' : plain); if (!text || text.startsWith('--')) die(cmd === 'done' ? '--note is needed: what was checked and what came out.' : '--reason is needed: why the person skips it.');
  note(what, cmd === 'done' ? 'ok' : 'skipped', text); save();
  console.log(`Saved: ${CHECKS[what]} ${cmd === 'done' ? 'done' : 'skipped'}.`);
} else if (cmd === 'next') {
  if (!['changed', 'all', 'none'].includes(what)) die('Use: ready.mjs next changed|all|none');
  if (what === 'none' && dirty) die(COMMIT + 'Commit them first: this counts for one exact state of the code.');
  const names = Object.keys(CHECKS).filter((n) => state[n] && changed(n).length);
  if (!names.length) die('Nothing changed since the last checks, or there were none yet. Nothing to decide.');
  for (const n of names) {
    if (what === 'none') note(n, 'skipped', 'the person chose to build without checking again');
    else state[n].next = what;
  }
  save(); console.log({ changed: 'Saved: check what changed.', all: 'Saved: check everything again.', none: 'Saved: build without checking again.' }[what]);
} else if (cmd === 'gate') {
  const names = { ios: ['security', 'store', 'tryout-ios'], android: ['security', 'store', 'tryout-android'] }[what] ?? die('Use: gate ios|android');
  // First build: everything, unless the person left parts out.
  if (!state.chosen) { state.chosen = [...PARTS]; save(); console.log('No choice saved yet, so all checks count: testing, security, store. Not asked yet? Ask the person which of the four parts they want, then: ready.mjs choose <parts>'); }
  const ok = again() ?? await auto();
  const left = show(names);
  if (ok && undecided(names).length) die(ASK);
  if (!ok || left) die('The chosen checks are not done yet, so nothing is sent. Do what is open above (references/checks.md), then build again.');
} else if (cmd === 'auto') {
  // Before every cloud build: what this computer can find costs no build minutes. Same code as last time? Then nothing to do.
  const same = again();
  if (same === false) die('Fix this first. It would fail in the cloud too, and cost build minutes.');
  if (same === null) { const ok = await auto(); if (!ok && !(dirty && autoOk)) die('Fix this first. It would fail in the cloud too, and cost build minutes.'); }
} else if (cmd === 'sent') {
  // build.mjs says so when a build is finished: the next one is a new round.
  Object.keys(CHECKS).forEach((n) => state[n] && !changed(n).length && (state[n].sent = true)); save();
} else {
  const ok = await auto();
  state.chosen ??= [...PARTS]; // first build: everything. Only shown here, saved by the gate
  const left = show(Object.keys(CHECKS).filter((n) => n !== 'tryout-android' || has('android') || has('app')).filter((n) => n !== 'tryout-ios' || !has('gradlew')));
  if (undecided(Object.keys(CHECKS)).length) console.log('\n' + ASK);
  else console.log(ok && !left ? '\nReady to send.' : '\nNot ready yet. How to do the open checks: references/checks.md');
}
