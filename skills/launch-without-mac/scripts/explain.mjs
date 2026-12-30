#!/usr/bin/env node
// Finds known problems in a build log and says how to fix them.
// node explain.mjs build.log     or     paste the log into:  node explain.mjs -
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const entries = fs.readFileSync(new URL('../references/errors.md', import.meta.url), 'utf8').replaceAll('\r\n', '\n').split(/^## /m).slice(1).map((s) => {
  const [title, ...rest] = s.trim().split('\n');
  const m = rest.join('\n').match(/^Match: `(.+)`$/m);
  return { title, re: new RegExp(m[1], 'im'), text: rest.filter((l) => !l.startsWith('Match: ')).join('\n').trim() };
});
// A warning is not the reason for a failure, so it only shows when nothing else was found.
export const explain = (log) => entries.filter((e) => e.re.test(log)).filter((e, i, all) => !/^Only a warning/.test(e.title) || all.length === 1).map((e) => `>> ${e.title}\n${e.text}`).join('\n\n');

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const f = process.argv[2]; if (!f) { console.error('Use: explain.mjs <log file> (or - to read what you paste)'); process.exit(1); }
  if (f !== '-' && !fs.existsSync(f)) { console.error('STOP: there is no file ' + f); process.exit(1); }
  console.log(explain(fs.readFileSync(f === '-' ? 0 : f, 'utf8')) || 'Not a known problem. Read the first red line in the log, and the step before the one that failed.');
}
