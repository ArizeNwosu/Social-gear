// Saves audit leads as rows in a Google Sheet (AUDIT_LEADS_SHEET_ID), using the same service account as the booking calendar.
// If the sheet isn't configured or the write fails, the lead is written to the server log so it is never lost.
const COLUMNS = ['Timestamp', 'Session', 'Status', 'Mode', 'Website', 'Name', 'Business', 'Email', 'Score', 'Hours/week', 'Recommended start', 'Headline', 'Top opportunities', 'Transcript'];
const cell = (v, n = 1000) => String(v ?? '').replace(/^[=+\-@]/, "'$&").slice(0, n); // block spreadsheet formula injection

function toRow(lead) {
  return [
    new Date().toISOString(), cell(lead.session, 64), cell(lead.status, 20), cell(lead.mode, 10), cell(lead.website, 200),
    cell(lead.name, 120), cell(lead.business, 200), cell(lead.email, 254), cell(lead.score, 5), cell(lead.hours_per_week, 30),
    cell(lead.recommended_start, 80), cell(lead.headline, 300), cell(lead.opportunities, 1000), cell(lead.transcript, 45000)
  ];
}

let sheetsClient;
function sheets() {
  if (sheetsClient) return sheetsClient;
  const { google } = require('googleapis');
  const auth = new google.auth.GoogleAuth({ credentials: JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_KEY), scopes: ['https://www.googleapis.com/auth/spreadsheets'] });
  return (sheetsClient = google.sheets({ version: 'v4', auth }));
}

async function saveLead(lead) {
  const row = toRow(lead);
  if (!process.env.AUDIT_LEADS_SHEET_ID || !process.env.GOOGLE_SERVICE_ACCOUNT_KEY) {
    console.log('AUDIT_LEAD', JSON.stringify(Object.fromEntries(COLUMNS.map((c, i) => [c, row[i]]))));
    return false;
  }
  try {
    const api = sheets(), spreadsheetId = process.env.AUDIT_LEADS_SHEET_ID;
    const head = await api.spreadsheets.values.get({ spreadsheetId, range: 'A1:A1' });
    if (!head.data.values) await api.spreadsheets.values.update({ spreadsheetId, range: 'A1', valueInputOption: 'RAW', requestBody: { values: [COLUMNS] } });
    await api.spreadsheets.values.append({ spreadsheetId, range: 'A1', valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS', requestBody: { values: [row] } });
    return true;
  } catch (err) {
    console.error('Lead sheet write failed:', err.code || err.message);
    console.log('AUDIT_LEAD', JSON.stringify(Object.fromEntries(COLUMNS.map((c, i) => [c, row[i]]))));
    return false;
  }
}

module.exports = { saveLead, toRow, COLUMNS };
