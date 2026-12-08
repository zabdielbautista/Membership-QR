/** ICSO Membership - Approved Members & Email Stats */

function getPending(token) {
  admin_(token);
  return rows_(PENDING)
    .filter(r => r[7] === 'Pending')
    .map(r => ({
      id: r[0], name: r[2], year: r[3], section: r[4], course: r[5], email: r[6], subOrgs: r[11] || ''
    }));
}

function getMembers(token) {
  admin_(token);
  const rows = rows_(MEMBERS).reverse().slice(0, 100);
  return rows.map(r => ({
    timestamp: r[0], name: r[1], year: r[2], section: r[3], course: r[4],
    email: r[5], approvedBy: r[6], subOrgs: r[8] || ''
  }));
}

function getEmailStats() {
  const rows = rows_(LOGS);
  const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return rows.filter(r => String(r[0]).startsWith(today) && r[1] === 'EMAIL_SENT').length;
}

function resendEmail(token, email) {
  const who = admin_(token);
  const rows = rows_(MEMBERS);
  const member = rows.find(r => String(r[5]).toLowerCase() === String(email).toLowerCase());
  if (!member) return { ok: false, message: 'Member not found.' };

  const senderEmail = prop_('APPROVED_SENDER_EMAIL');
  const senderName = prop_('APPROVED_SENDER_NAME') || 'ICSO Second Officer';

  const html = `
  <div style="background-color: #09151e; padding: 40px 10px; font-family: 'Segoe UI', Arial, sans-serif; color: #edf5f8;">
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 500px; margin: 0 auto; background-color: #10232e; border: 1px solid #2b4654; border-radius: 12px; overflow: hidden;">
      <tr>
        <td style="background: linear-gradient(135deg, #123b50 0%, #0b1821 100%); padding: 40px 20px; text-align: center; border-bottom: 3px solid #54c6a5;">
          <h1 style="margin: 0; color: #54c6a5; font-size: 24px; letter-spacing: 1px; text-transform: uppercase;">Welcome to ICSO!</h1>
        </td>
      </tr>
      <tr>
        <td style="padding: 30px 25px;">
          <p style="font-size: 18px; margin-top: 0;">Congratulations, <b>${member[1]}</b>! 🎉</p>
          <p style="color: #a4bbc5; font-size: 15px; line-height: 1.6;">You are now <b>officially registered as a member</b> of the ICSO ORGANIZATION.</p>
          <p style="color: #a4bbc5; font-size: 15px; line-height: 1.6;">Thank you for joining us and for supporting the organization with your merch purchase. We are thrilled to have you on board.</p>
          <p style="color: #a4bbc5; font-size: 15px; line-height: 1.6;">See you at our next activity!<br><b>ICSO Officers</b></p>
        </td>
      </tr>
      <tr>
        <td style="background-color: #0b1821; padding: 15px; text-align: center; font-size: 12px; color: #a4bbc5; border-top: 1px solid #2b4654;">
          &copy; ${new Date().getFullYear()} ICSO Antipolo Chapter. All rights reserved.
        </td>
      </tr>
    </table>
  </div>`;

  const sent = sendBrevoEmail_(senderEmail, prop_('BREVO_API_KEY_APPROVED_SENDER'), member[5], senderName, 'Welcome to ICSO!', html);
  log_('RESEND_EMAIL', email + ' by ' + who);
  return { ok: true, sent: sent };
}

function process_(token, id, status, merch) {
  const who = admin_(token);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const rows = rows_(PENDING);
    const i = rows.findIndex(r => r[0] === id);
    if (i < 0 || rows[i][7] !== 'Pending') {
      return { ok: false, message: 'Already processed or not found.' };
    }
    const m = rows[i], t = now_();
    if (status === 'Approved') {
      sheet_(MEMBERS).appendRow([t, m[2], m[3], m[4], m[5], m[6], who, t, m[11] || '']);
    }
    sheet_(PENDING).getRange(i + 2, 8, 1, 4).setValues([[status, merch, who, t]]);
    log_(status.toUpperCase(), m[6] + ' by ' + who);
    return { ok: true, name: m[2], email: m[6] };
  } finally {
    lock.releaseLock();
  }
}

function approveRegistration(token, id, merchConfirmed) {
  if (merchConfirmed !== true) {
    return { ok: false, message: 'Confirm at least 1 merch purchase first.' };
  }
  const r = process_(token, id, 'Approved', 'YES');
  
  if (r.ok) {
    const senderEmail = prop_('APPROVED_SENDER_EMAIL');
    const senderName = prop_('APPROVED_SENDER_NAME') || 'ICSO Second Officer';

    const html = `
    <div style="background-color: #09151e; padding: 40px 10px; font-family: 'Segoe UI', Arial, sans-serif; color: #edf5f8;">
      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 500px; margin: 0 auto; background-color: #10232e; border: 1px solid #2b4654; border-radius: 12px; overflow: hidden;">
        <tr>
          <td style="background: linear-gradient(135deg, #123b50 0%, #0b1821 100%); padding: 40px 20px; text-align: center; border-bottom: 3px solid #54c6a5;">
            <h1 style="margin: 0; color: #54c6a5; font-size: 24px; letter-spacing: 1px; text-transform: uppercase;">Welcome to ICSO!</h1>
          </td>
        </tr>
        <tr>
          <td style="padding: 30px 25px;">
            <p style="font-size: 18px; margin-top: 0;">Congratulations, <b>${r.name}</b>! 🎉</p>
            <p style="color: #a4bbc5; font-size: 15px; line-height: 1.6;">You are now <b>officially registered as a member</b> of the ICSO ORGANIZATION.</p>
            <p style="color: #a4bbc5; font-size: 15px; line-height: 1.6;">Thank you for joining us and for supporting the organization with your merch purchase. We are thrilled to have you on board.</p>
            <p style="color: #a4bbc5; font-size: 15px; line-height: 1.6;">See you at our next activity!<br><b>ICSO Officers</b></p>
          </td>
        </tr>
        <tr>
          <td style="background-color: #0b1821; padding: 15px; text-align: center; font-size: 12px; color: #a4bbc5; border-top: 1px solid #2b4654;">
            &copy; ${new Date().getFullYear()} ICSO Antipolo Chapter. All rights reserved.
          </td>
        </tr>
      </table>
    </div>`;

    r.emailSent = sendBrevoEmail_(senderEmail, prop_('BREVO_API_KEY_APPROVED_SENDER'), r.email, senderName, 'Welcome to ICSO!', html);
  }
  return r;
}

function rejectRegistration(token, id) {
  return process_(token, id, 'Rejected', 'NO');
}

function sendBrevoEmail_(senderEmail, apiKey, email, name, subject, htmlContent) {
  const key  = apiKey;
  const from = senderEmail;
  if (!key || !from) { 
    log_('EMAIL_ERROR', 'API Key or Sender Email missing'); 
    return false; 
  }
  
  try {
    const res = UrlFetchApp.fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'post',
      contentType: 'application/json',
      headers: { 'api-key': key, accept: 'application/json' },
      payload: JSON.stringify({
        sender: { name: name, email: from },
        to: [{ email: email, name: email }],
        subject: subject,
        htmlContent: htmlContent
      }),
      muteHttpExceptions: true
    });
    const code = res.getResponseCode();
    log_(code < 300 ? 'EMAIL_SENT' : 'EMAIL_ERROR', email + ' | ' + code + ' | ' + res.getContentText());
    return code < 300;
  } catch (err) {
    log_('EMAIL_ERROR', email + ' | ' + err);
    return false;
  }
}