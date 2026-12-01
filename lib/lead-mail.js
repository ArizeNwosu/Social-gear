// Emails every lead (AI audit and receptionist demo calls) to Social Gear, using the existing mailbox SMTP setup
// (lib/sign-mail.js). Recipient: LEADS_EMAIL, else the sending mailbox (riz@social-gear.com).
// Never throws: a mail failure must not break the visitor's experience, so it is logged instead.
const mail = require('./sign-mail');

const line = (label, value) => (value === undefined || value === null || value === '' ? null : `${label}: ${value}`);

function formatLead({ heading, fields = [], sections = [] }) {
  const body = [heading, '', ...fields.map(([l, v]) => line(l, v)).filter(Boolean)];
  for (const [title, text] of sections) if (text) body.push('', `── ${title} ──`, String(text));
  body.push('', `Received ${new Date().toLocaleString('en-US', { timeZone: 'America/Los_Angeles' })} (Pacific)`);
  return body.join('\n');
}

async function notifyLead({ subject, heading, fields, sections, replyTo }) {
  const to = process.env.LEADS_EMAIL || mail.sender();
  try {
    await mail.sendMail({ to: [to], subject, replyTo: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(replyTo || '') ? replyTo : undefined, text: formatLead({ heading, fields, sections }) });
    return true;
  } catch (err) {
    console.error('Lead email failed:', err.message);
    return false;
  }
}

module.exports = { notifyLead, formatLead };
