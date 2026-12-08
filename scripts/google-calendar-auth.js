#!/usr/bin/env node
// One-time Google sign-in for the booking calendar, so social-gear.com can send real calendar invites with Meet links.
//
// Run it yourself from the main checkout (the folder linked to Vercel):
//   node scripts/google-calendar-auth.js
//
// It asks for the OAuth client ID and secret (Google Cloud > Credentials > OAuth client, type "Desktop app"),
// opens Google's sign-in in your browser, then saves GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET and
// GOOGLE_OAUTH_REFRESH_TOKEN to the Vercel project's Production environment. No value is printed or written to disk.
// Sign in with the Google account that owns the booking calendar.
const http = require('node:http');
const crypto = require('node:crypto');
const readline = require('node:readline');
const { spawnSync, spawn } = require('node:child_process');

const PORT = 53682, REDIRECT = `http://localhost:${PORT}/callback`;
const SCOPE = 'https://www.googleapis.com/auth/calendar';

function ask(question, hidden = false) {
  return new Promise(resolve => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) rl._writeToOutput = s => { if (s.includes(question)) process.stdout.write(s); };
    rl.question(question, answer => { rl.close(); if (hidden) process.stdout.write('\n'); resolve(answer.trim()); });
  });
}

function waitForCode(state) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, REDIRECT);
      if (url.pathname !== '/callback') { res.writeHead(404).end(); return; }
      const ok = url.searchParams.get('state') === state && url.searchParams.get('code');
      res.writeHead(ok ? 200 : 400, { 'Content-Type': 'text/plain' })
        .end(ok ? 'Signed in. You can close this tab and go back to the terminal.' : 'Sign-in failed. Go back to the terminal.');
      server.close();
      ok ? resolve(url.searchParams.get('code')) : reject(new Error(url.searchParams.get('error') || 'state mismatch'));
    });
    server.listen(PORT, '127.0.0.1');
    setTimeout(() => { server.close(); reject(new Error('Timed out waiting for sign-in (5 minutes).')); }, 300000).unref();
  });
}

function saveToVercel(name, value) {
  spawnSync('vercel', ['env', 'rm', name, 'production', '--yes'], { stdio: 'ignore' });
  const r = spawnSync('vercel', ['env', 'add', name, 'production'], { input: value, stdio: ['pipe', 'ignore', 'pipe'] });
  if (r.status !== 0) throw new Error(`Could not save ${name} to Vercel: ${String(r.stderr).split('\n').find(Boolean) || 'unknown error'}`);
  console.log(`  saved ${name}`);
}

(async () => {
  const clientId = await ask('OAuth client ID: ');
  const clientSecret = await ask('OAuth client secret (hidden): ', true);
  if (!clientId || !clientSecret) throw new Error('Both the client ID and secret are needed.');

  const state = crypto.randomBytes(16).toString('hex');
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const authUrl = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
    client_id: clientId, redirect_uri: REDIRECT, response_type: 'code', scope: SCOPE,
    access_type: 'offline', prompt: 'consent', state, code_challenge: challenge, code_challenge_method: 'S256',
  });
  console.log('\nOpening Google sign-in in your browser. Sign in with the account that owns the booking calendar.');
  console.log('If it does not open, paste this into your browser:\n' + authUrl + '\n');
  spawn('open', [authUrl], { stdio: 'ignore', detached: true }).unref();

  const code = await waitForCode(state);
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: REDIRECT, grant_type: 'authorization_code', code_verifier: verifier }),
  });
  const tokens = await tokenRes.json();
  if (!tokenRes.ok) throw new Error(`Google refused the sign-in: ${tokens.error_description || tokens.error}`);
  if (!tokens.refresh_token) throw new Error('Google sent no refresh token. Remove the app at myaccount.google.com/permissions and run this again.');

  const who = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary', { headers: { Authorization: `Bearer ${tokens.access_token}` } }).then(r => r.json());
  console.log(`Signed in as ${who.id || 'unknown account'}.`);

  console.log('Saving to Vercel (Production):');
  saveToVercel('GOOGLE_OAUTH_CLIENT_ID', clientId);
  saveToVercel('GOOGLE_OAUTH_CLIENT_SECRET', clientSecret);
  saveToVercel('GOOGLE_OAUTH_REFRESH_TOKEN', tokens.refresh_token);
  console.log('\nDone. Redeploy production so the site picks up the new sign-in.');
})().catch(err => { console.error('\n' + err.message); process.exit(1); });
