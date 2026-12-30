#!/usr/bin/env node
// Sends a signed .aab to a Google Play test track as a draft. Nothing goes live: you press the last button in Play Console.
// node play.mjs --package com.me.app --aab build/app/outputs/bundle/release/app-release.aab --key <service-account.json> [--track internal]
import fs from 'node:fs';
import crypto from 'node:crypto';
import { report } from './aab.mjs';

const a = process.argv.slice(2);
const opt = (n, d) => { const i = a.indexOf('--' + n); return i < 0 ? d : a[i + 1]; };
const die = (m) => { console.error('STOP: ' + m); process.exit(1); };
const pkg = opt('package') ?? die('--package is needed'), aab = opt('aab') ?? die('--aab is needed'), track = opt('track', 'internal');
if (!['internal', 'alpha', 'beta'].includes(track)) die('Only test tracks: internal, alpha or beta. Going public is done by hand in Play Console.');
if (!fs.existsSync(aab)) die('No file at ' + aab);
if (!process.env.PLAY_API && !report(aab)) die('Google Play would refuse this app. Fix what stands above and build again.');
let sa; try { sa = JSON.parse(fs.readFileSync(opt('key') ?? die('--key is needed'), 'utf8')); } catch { die('The --key file is not a service account JSON file.'); }

const HOST = process.env.PLAY_API ?? 'https://androidpublisher.googleapis.com', TOKEN = process.env.PLAY_TOKEN_URL ?? 'https://oauth2.googleapis.com/token';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'), now = Math.floor(Date.now() / 1000);
const head = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/androidpublisher', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`;
const assertion = `${head}.${crypto.sign('sha256', Buffer.from(head), sa.private_key).toString('base64url')}`;
const t = await (await fetch(TOKEN, { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }) })).json();
if (!t.access_token) die('Google refused the service account key.');

const E = `/androidpublisher/v3/applications/${encodeURIComponent(pkg)}/edits`;
let edit;
async function call(method, url, body, type = 'application/json') {
  const r = await fetch(HOST + url, { method, headers: { Authorization: `Bearer ${t.access_token}`, 'Content-Type': type }, body });
  const text = await r.text(), j = text ? JSON.parse(text) : {};
  if (r.ok) return j;
  if (edit) await fetch(`${HOST}${E}/${edit}`, { method: 'DELETE', headers: { Authorization: `Bearer ${t.access_token}` } });
  die(`Google said ${r.status}: ${j.error?.message ?? text}\nNothing was changed in Play Console.`);
}
edit = (await call('POST', E, '{}')).id;
const { versionCode } = await call('POST', `/upload${E}/${edit}/bundles?uploadType=media`, fs.readFileSync(aab), 'application/octet-stream');
await call('PUT', `${E}/${edit}/tracks/${track}`, JSON.stringify({ track, releases: [{ status: 'draft', versionCodes: [String(versionCode)] }] }));
await call('POST', `${E}/${edit}:commit`);
console.log(`Uploaded version code ${versionCode} to ${track} as a draft. Finish it in Play Console.`);
