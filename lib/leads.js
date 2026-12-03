// Saves audit leads: emails each one to Social Gear (lib/lead-mail.js) and adds a row to a Google Sheet
// (AUDIT_LEADS_SHEET_ID, same service account as the booking calendar) when configured. If the sheet isn't configured or
// the write fails, the lead is also written to the server log so it is never lost.
const { notifyLead } = require('./lead-mail');

const COLUMNS = ['Timestamp', 'Session', 'Status', 'Mode', 'Website', 'Name', 'Business', 'Email', 'Score', 'Hours/week', 'Recommended start', 'Headline', 'Top opportunities', 'Transcript', 'Mobile'];
const cell = (v, n = 1000) => String(v ?? '').replace(/^[=+\-@]/, "'$&").slice(0, n); // block spreadsheet formula injection

function toRow(lead) {
  return [
    new Date().toISOString(), cell(lead.session, 64), cell(lead.status, 20), cell(lead.mode, 10), cell(lead.website, 200),
    cell(lead.name, 120), cell(lead.business, 200), cell(lead.email, 254), cell(lead.score, 5), cell(lead.hours_per_week, 30),
    cell(lead.recommended_start, 80), cell(lead.headline, 300), cell(lead.opportunities, 1000), cell(lead.transcript, 45000), cell(lead.phone, 30)
  ];
}

let sheetsClient;
function sheets() {
  if (sheetsClient) return sheetsClient;
  const { google } = require('googleapis');
  const auth = new google.auth.GoogleAuth({ credentials: JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_KEY), scopes: ['https://www.googleapis.com/auth/spreadsheets'] });
  return (sheetsClient = google.sheets({ version: 'v4', auth }));
}

const STATUS_LABEL = { started: 'started', abandoned: 'left before finishing', completed: 'completed' };

function emailLead(lead) {
  const who = lead.business || lead.website || 'no website given';
  const subject = `AI audit ${STATUS_LABEL[lead.status] || lead.status}: ${who}${lead.name ? ` (${lead.name})` : ''}`;
  return notifyLead({
    subject, replyTo: lead.email,
    heading: lead.status === 'started' ? 'Someone just started a free AI audit on social-gear.com.' : lead.status === 'completed' ? 'A free AI audit was completed on social-gear.com.' : 'Someone left a free AI audit before finishing. Here is what they shared.',
    fields: [['Name', lead.name], ['Business', lead.business], ['Website', lead.website], ['Email', lead.email], ['Mobile', lead.phone], ['Mode', lead.mode], ['Website fixes we showed them', lead.site_fixes], ['AI opportunity score', lead.score], ['Hours/week AI could save', lead.hours_per_week], ['Recommended start', lead.recommended_start], ['Headline', lead.headline], ['Top opportunities', lead.opportunities], ['Session', lead.session]],
    sections: [['Conversation', lead.transcript]]
  });
}

async function saveLead(lead) {
  const [, saved] = await Promise.all([emailLead(lead), writeRow(lead)]);
  return saved;
}

async function writeRow(lead) {
  const row = toRow(lead);
  if (!process.env.AUDIT_LEADS_SHEET_ID || !process.env.GOOGLE_SERVICE_ACCOUNT_KEY) {
    console.log('AUDIT_LEAD', JSON.stringify(Object.fromEntries(COLUMNS.map((c, i) => [c, row[i]]))));
    return false;
  }
  try {
    const api = sheets(), spreadsheetId = process.env.AUDIT_LEADS_SHEET_ID;
    const head = await api.spreadsheets.values.get({ spreadsheetId, range: '1:1' });
    if ((head.data.values?.[0]?.length || 0) < COLUMNS.length) await api.spreadsheets.values.update({ spreadsheetId, range: 'A1', valueInputOption: 'RAW', requestBody: { values: [COLUMNS] } });
    await api.spreadsheets.values.append({ spreadsheetId, range: 'A1', valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS', requestBody: { values: [row] } });
    return true;
  } catch (err) {
    console.error('Lead sheet write failed:', err.code || err.message);
    console.log('AUDIT_LEAD', JSON.stringify(Object.fromEntries(COLUMNS.map((c, i) => [c, row[i]]))));
    return false;
  }
}

module.exports = { saveLead, toRow, COLUMNS, emailLead };
