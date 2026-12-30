#!/usr/bin/env node
// Looks into a finished Android app (.aab) for what Google Play refuses. Changes nothing, needs no account.
// node aab.mjs app-release.aab
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

export const TARGET = 36; // Google Play, since 31 August 2026. It goes up every year at the end of August
const PAGE_DAY = Date.UTC(2027, 1, 1); // from 1 February 2027 Google stops updates whose libraries do not fit phones with 16 KB memory pages

function unzip(file) {
  const d = fs.readFileSync(file); let e = d.length - 22; while (e >= 0 && d.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('This is not a whole .aab file.');
  const list = new Map(); let p = d.readUInt32LE(e + 16);
  for (let i = d.readUInt16LE(e + 10); i > 0; i--) {
    const n = d.readUInt16LE(p + 28), at = d.readUInt32LE(p + 42), how = d.readUInt16LE(p + 10), size = d.readUInt32LE(p + 20);
    list.set(d.toString('utf8', p + 46, p + 46 + n), () => { const s = at + 30 + d.readUInt16LE(at + 26) + d.readUInt16LE(at + 28), raw = d.subarray(s, s + size); return how ? zlib.inflateRawSync(raw) : raw; });
    p += 46 + n + d.readUInt16LE(p + 30) + d.readUInt16LE(p + 32);
  }
  return list;
}
// The manifest is stored as name, then value. Reads the text value that follows a name.
function value(xml, name) {
  const i = xml.indexOf(Buffer.from(name)); if (i < 0) return undefined;
  const p = i + name.length; return xml[p] === 0x1a ? xml.toString('utf8', p + 2, p + 2 + xml[p + 1]) : undefined;
}
// The smallest memory page a library is made for.
function page(so) {
  if (so.readUInt32BE(0) !== 0x7f454c46 || so[4] !== 2) return Infinity;
  const at = Number(so.readBigUInt64LE(32)), size = so.readUInt16LE(54), n = so.readUInt16LE(56); let min = Infinity;
  for (let i = 0; i < n; i++) if (so.readUInt32LE(at + i * size) === 1) min = Math.min(min, Number(so.readBigUInt64LE(at + i * size + 48)));
  return min;
}

// After a build: say where the file is, and what Google would say about it.
export function report(file) {
  console.log(`The Android app is here: ${file}`);
  let r; try { r = look(file); } catch (e) { console.log('  STOP: ' + e.message); return false; }
  console.log(`Android app: build ${r.code ?? '?'}, aims at API level ${r.target || '?'}`);
  r.ask.forEach((t) => console.log('  look   ' + t)); r.fix.forEach((t) => console.log('  FIX    ' + t));
  if (!r.fix.length) console.log('  ok     Nothing in it that Google Play is known to refuse');
  return !r.fix.length;
}

export function look(file, today = Date.now()) {
  const zip = unzip(file), xml = (zip.get('base/manifest/AndroidManifest.xml') ?? (() => Buffer.alloc(0)))(), fix = [], ask = [];
  const target = Number(value(xml, 'targetSdkVersion')), names = [...zip.keys()], code = value(xml, 'versionCode');
  if (target && target < TARGET) fix.push(`The app aims at Android API level ${target}, and Google Play wants ${TARGET}. Raise targetSdk in the android folder, or update the framework.`);
  if (value(xml, 'debuggable') === 'true') fix.push('This is a test build (debuggable). Google Play refuses it.');
  if (!names.some((n) => /^META-INF\/.*\.(RSA|EC|DSA)$/i.test(n))) fix.push('The app is not signed.');
  const small = names.filter((n) => /\/lib\/(arm64-v8a|x86_64)\/.*\.so$/.test(n)).filter((n) => page(zip.get(n)()) < 16384).map((n) => n.split('/').pop());
  const bits = names.some((n) => /\/lib\/armeabi-v7a\//.test(n)) && !names.some((n) => /\/lib\/arm64-v8a\//.test(n));
  if (bits) fix.push('The app has only 32-bit libraries. Google Play wants 64-bit ones too.');
  if (small.length) (today >= PAGE_DAY ? fix : ask).push(`${[...new Set(small)].join(', ')} ${small.length > 1 ? 'do' : 'does'} not fit phones with 16 KB memory pages. From 1 February 2027 Google Play stops updates because of that. Update the plug-in it comes from.`);
  return { target, code, fix, ask };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const file = process.argv[2]; if (!file || !fs.existsSync(file)) { console.error('STOP: Use: aab.mjs <file.aab>'); process.exit(1); }
  if (!report(file)) process.exitCode = 1;
}
