// Tracks who tries the AI receptionist demos and the EPOCH Proposal Desk. Each prospect gets a link with a code (…/colliers-heyn.html?r=matt).
// Every step (page opened, call started, call ended, call completed) becomes a row on the "Demo activity" tab of the
// audit leads Google Sheet (AUDIT_LEADS_SHEET_ID; the tab is created on first use). If the sheet isn't configured or
// the write fails, the row goes to the server log instead. The first open of a tracked link on a device also emails
// Social Gear, so a prospect who opens the demo but never calls is still visible.
// Never throws: tracking must not break the visitor's call.
const { notifyLead } = require('./lead-mail');

const TAB = 'Demo activity';
const COLUMNS = ['Timestamp', 'Demo', 'Receptionist', 'Link code', 'Event', 'Device', 'Call length (s)', 'Caller', 'Referrer'];
const EVENTS = { open: 'page opened', call_start: 'call started', call_end: 'call ended', completed: 'call completed', cut_off: 'call cut off',
  guide_open: 'guide opened', question: 'typed a question' }; // the last two: the EPOCH Proposal Desk guide
// Link codes Riz uses for his own tests: never logged or emailed.
const INTERNAL = new Set(['riz', 'test', 'internal', 'socialgear', 'social-gear']);

const cell = (v, n = 200) => String(v ?? '').replace(/^[=+\-@]/, "'$&").slice(0, n); // block spreadsheet formula injection
const cleanRef = ref => { const r = String(ref || '').trim().toLowerCase(); return /^[a-z0-9][a-z0-9-]{0,39}$/.test(r) ? r : ''; };
const isInternal = ref => INTERNAL.has(cleanRef(ref));

function toRow(e) {
  const secs = Number(e.seconds);
  return [new Date().toISOString(), cell(e.business, 100), cell(e.receptionist, 40), cell(cleanRef(e.ref) || '(no code)'), cell(EVENTS[e.event] || e.event, 30),
    cell(e.device === 'phone' ? 'phone' : e.device ? 'computer' : '', 10), Number.isFinite(secs) && secs > 0 ? Math.round(Math.min(secs, 3600)) : '', cell(e.caller, 120), cell(e.referrer, 200)];
}

let sheetsClient, tabReady;
function sheets() {
  if (sheetsClient) return sheetsClient;
  const { google } = require('googleapis');
  const auth = new google.auth.GoogleAuth({ credentials: JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_KEY), scopes: ['https://www.googleapis.com/auth/spreadsheets'] });
  return (sheetsClient = google.sheets({ version: 'v4', auth }));
}

async function ensureTab(api, spreadsheetId) {
  if (tabReady) return;
  const meta = await api.spreadsheets.get({ spreadsheetId, fields: 'sheets.properties.title' });
  if (!meta.data.sheets.some(s => s.properties.title === TAB)) {
    await api.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests: [{ addSheet: { properties: { title: TAB } } }] } });
    await api.spreadsheets.values.update({ spreadsheetId, range: `'${TAB}'!A1`, valueInputOption: 'RAW', requestBody: { values: [COLUMNS] } });
  }
  tabReady = true;
}

async function writeRow(row) {
  const logIt = () => console.log('DEMO_ACTIVITY', JSON.stringify(Object.fromEntries(COLUMNS.map((c, i) => [c, row[i]]))));
  if (!process.env.AUDIT_LEADS_SHEET_ID || !process.env.GOOGLE_SERVICE_ACCOUNT_KEY) { logIt(); return false; }
  try {
    const api = sheets(), spreadsheetId = process.env.AUDIT_LEADS_SHEET_ID;
    await ensureTab(api, spreadsheetId);
    await api.spreadsheets.values.append({ spreadsheetId, range: `'${TAB}'!A1`, valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS', requestBody: { values: [row] } });
    return true;
  } catch (err) {
    console.error('Demo activity sheet write failed:', err.code || err.message);
    logIt(); return false;
  }
}

// e: { business, receptionist, ref, event, device, seconds, caller, referrer, first }
async function trackDemo(e) {
  if (!EVENTS[e.event] || isInternal(e.ref)) return { logged: false };
  const ref = cleanRef(e.ref);
  const jobs = [writeRow(toRow(e))];
  if (e.event === 'open' && ref && e.first) {
    jobs.push(notifyLead({
      subject: `Demo opened: ${e.receptionist} (${e.business}) via link "${ref}"`,
      heading: `Someone opened the ${e.receptionist} demo for ${e.business} from the link coded "${ref}".`,
      fields: [['Link code', ref], ['Device', e.device === 'phone' ? 'phone' : 'computer'], ['Came from', e.referrer || 'direct (typed, email or text link)']],
      sections: [['What this means', 'This is the first open of this link on this device. You get a separate email with the transcript if they finish a call, and every step is on the "Demo activity" tab of the leads sheet.']]
    }));
  }
  await Promise.all(jobs);
  return { logged: true };
}

module.exports = { trackDemo, toRow, cleanRef, isInternal, COLUMNS, TAB };
