/** ICSO Membership - Approved Members & Email Stats */

function _siteUrl() {
  const raw = String(prop_('SITE_URL') || '').trim().replace(/\/+$/, '');
  if (!raw) throw new Error('SITE_URL script property is not set. Set it to the public HTTPS root of the site.');
  if (!/^https:\/\//i.test(raw)) throw new Error('SITE_URL must start with https:// so email clients can load the logos.');
  return raw;
}
function _logoUrl(filename) { return _siteUrl() + '/image/' + encodeURIComponent(filename); }
function _subOrgList(str) { return String(str || '').split(',').map(s => s.trim()).filter(Boolean); }
function _subOrgMeta(subs) { return (!subs || !subs.length) ? DEFAULT_SUBORG : (SUBORG_META[subs[0]] || DEFAULT_SUBORG); }

function buildWelcomeHtml_(name, subOrgsStr) {
  const subs = _subOrgList(subOrgsStr);
  const meta = _subOrgMeta(subs);
  const accent = meta.color;

  let displayName = subs.length === 0 ? `<b style="color:#42b6cd;">ICSO Membership</b>` : (subs.length === 1 ? `<b style="color:${accent};">${subs[0]}</b>` : `<b style="color:#42b6cd;">the ICSO Organization</b>`);

  let logoHtml = '';
  if (subs.length === 0) {
    logoHtml = `<img src="${_logoUrl('favicon.png')}" alt="ICSO" width="72" height="72" style="display:inline-block;width:72px;height:72px;border-radius:50%;background:#fff;padding:4px;box-shadow:0 0 20px rgba(66,182,205,0.4);">`;
  } else if (subs.length === 1) {
    const m = SUBORG_META[subs[0]] || DEFAULT_SUBORG;
    logoHtml = `<img src="${_logoUrl(m.logo)}" alt="${subs[0]}" width="84" height="84" style="display:inline-block;width:84px;height:84px;border-radius:50%;background:#fff;padding:5px;box-shadow:0 0 28px ${m.color}66;">`;
  } else {
    logoHtml = `<div style="text-align:center;margin-bottom:15px;">` + subs.map(s => {
      const m = SUBORG_META[s] || DEFAULT_SUBORG;
      return `<img src="${_logoUrl(m.logo)}" alt="${s}" width="50" height="50" style="display:inline-block;width:50px;height:50px;border-radius:50%;background:#fff;padding:3px;margin:4px;box-shadow:0 0 15px ${m.color}44;">`;
    }).join('') + `</div>`;
  }

  const title = subs.length === 1 ? `WELCOME TO ${subs[0].toUpperCase()}!` : 'WELCOME TO ICSO!';
  const subtitle = subs.length === 0 ? 'ICSO ANTIPOLO CHAPTER' : (subs.length === 1 ? meta.tagline : 'MULTIPLE AFFILIATIONS');

  const badges = subs.length > 1 ? `<div style="margin-top:20px;padding-top:20px;border-top:1px dashed #2b4654;"><p style="color:#6b8a99;font-size:10px;letter-spacing:2px;text-transform:uppercase;font-weight:800;margin:0 0 8px;text-align:center;">AFFILIATED SUB-ORGANIZATIONS</p><div style="text-align:center;">${subs.map(s => {
          const m = SUBORG_META[s] || DEFAULT_SUBORG;
          return `<span style="display:inline-block;padding:5px 12px;margin:3px;border-radius:6px;border:1px solid ${m.color}55;background:${m.color}15;color:${m.color};font-size:11px;font-weight:700;letter-spacing:0.5px;">${s}</span>`;
        }).join('')}</div></div>` : '';

  return `
  <div style="background:#09151e;padding:40px 10px;font-family:'Segoe UI',Arial,sans-serif;color:#edf5f8;">
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:540px;margin:0 auto;background:#10232e;border:1px solid #2b4654;border-radius:14px;overflow:hidden;">
      <tr><td style="background:linear-gradient(135deg,#123b50 0%,#0b1821 100%);padding:40px 20px 32px;text-align:center;border-bottom:3px solid ${accent};">
          ${logoHtml}
          <h1 style="margin:18px 0 6px;color:#ffffff;font-size:22px;letter-spacing:1px;text-transform:uppercase;">${title}</h1>
          <p style="margin:0;color:${accent};font-size:11px;letter-spacing:3px;text-transform:uppercase;font-weight:700;">${subtitle}</p>
      </td></tr>
      <tr><td style="padding:32px 28px;">
          <p style="font-size:18px;margin:0 0 16px;color:#ffffff;">Congratulations, <b>${name}</b>! 🎉</p>
          <p style="color:#a4bbc5;font-size:15px;line-height:1.7;margin:0 0 14px;">You are now <b style="color:#54c6a5;">officially registered as a member</b> of ${displayName}.</p>
          <p style="color:#a4bbc5;font-size:15px;line-height:1.7;margin:0 0 14px;">Thank you for joining us and for supporting the organization with your merch purchase. We are thrilled to have you on board.</p>
          <p style="color:#a4bbc5;font-size:15px;line-height:1.7;margin:0;">See you at our next activity!<br><b style="color:#ffffff;">ICSO Officers</b></p>
          ${badges}
      </td></tr>
      <tr><td style="background:#0b1821;padding:18px;text-align:center;font-size:11px;color:#6b8a99;border-top:1px solid #2b4654;letter-spacing:1px;">© ${new Date().getFullYear()} ICSO ANTIPOLO CHAPTER • ALL RIGHTS RESERVED</td></tr>
    </table>
  </div>`;
}

function getPending(token) {
  admin_(token);
  return rows_(PENDING).filter(r => r[7] === 'Pending').map(r => ({
    id: r[0], name: r[2], year: r[3], section: r[4], course: r[5], email: r[6], subOrgs: r[11] || ''
  }));
}

function getMembers(token) {
  admin_(token);
  // UNCAPPED: Removed .slice(0, 100)
  const rows = rows_(MEMBERS).reverse();
  return rows.map(r => ({
    id: r[9] || '', timestamp: r[0], name: r[1], year: r[2], section: r[3], course: r[4],
    email: r[5], approvedBy: r[6], subOrgs: r[8] || ''
  }));
}

function getEmailStats() {
  const rows = rows_(LOGS);
  const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return rows.filter(r => String(r[0]).startsWith(today) && r[1] === 'EMAIL_SENT').length;
}

function resendEmail(token, id) {
  const who = admin_(token);
  const rows = rows_(MEMBERS);
  const member = rows.find(r => String(r[9]) === String(id));
  if (!member) return { ok: false, message: 'Member not found.' };

  try {
    const senderEmail = prop_('APPROVED_SENDER_EMAIL');
    const senderName  = prop_('APPROVED_SENDER_NAME') || 'ICSO Officers';
    const html = buildWelcomeHtml_(member[1], member[8] || '');
    const sent = sendBrevoEmail_(senderEmail, prop_('BREVO_API_KEY_APPROVED_SENDER'), member[5], senderName, 'Welcome to ICSO!', html);
    log_('RESEND_EMAIL', member[5] + ' by ' + who);
    return { ok: true, sent: sent };
  } catch (err) {
    log_('EMAIL_ERROR', 'Resend failed: ' + err.message);
    return { ok: false, message: err.message };
  }
}

function process_(token, id, status, merch) {
  const who = admin_(token);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const rows = rows_(PENDING);
    const i = rows.findIndex(r => r[0] === id);
    if (i < 0 || rows[i][7] !== 'Pending') return { ok: false, message: 'Already processed or not found.' };
    
    const m = rows[i], t = now_();
    if (status === 'Approved') {
      sheet_(MEMBERS).appendRow([t, m[2], m[3], m[4], m[5], m[6], who, t, m[11] || '', Utilities.getUuid()]);
      sheet_(PENDING).getRange(i + 2, 8, 1, 4).setValues([['Approved', merch, who, t]]);
      log_('APPROVED', m[6] + ' by ' + who);
    } else if (status === 'Rejected') {
      // BUG FIX: Permanently delete the row from the database
      sheet_(PENDING).deleteRow(i + 2);
      log_('REJECTED_DELETED', m[6] + ' by ' + who);
    }
    
    return { ok: true, name: m[2], email: m[6], subOrgs: m[11] || '' };
  } finally {
    lock.releaseLock();
  }
}

function approveRegistration(token, id, merchConfirmed) {
  if (merchConfirmed !== true) return { ok: false, message: 'Confirm at least 1 merch purchase first.' };
  const r = process_(token, id, 'Approved', 'YES');
  if (!r.ok) return r;
  try {
    const senderEmail = prop_('APPROVED_SENDER_EMAIL');
    const senderName  = prop_('APPROVED_SENDER_NAME') || 'ICSO Officers';
    const html = buildWelcomeHtml_(r.name, r.subOrgs || '');
    r.emailSent = sendBrevoEmail_(senderEmail, prop_('BREVO_API_KEY_APPROVED_SENDER'), r.email, senderName, 'Welcome to ICSO!', html);
  } catch (err) {
    log_('EMAIL_ERROR', 'Welcome email skipped: ' + err.message);
    r.emailSent = false;
    r.message = err.message;
  }
  return r;
}

function rejectRegistration(token, id) {
  return process_(token, id, 'Rejected', 'NO');
}

function addWalkinRegistration(token, f) {
  const who = admin_(token);
  let d; try { d = validate_(f, { requireEmail: f.requireEmail, requireSubOrg: f.requireSubOrg }); } catch (err) { return { ok: false, message: err.message }; }
  
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (isDuplicate_(d)) return { ok: false, message: ALREADY };
    sheet_(PENDING).appendRow([Utilities.getUuid(), now_(), d.name, d.year, d.section, d.course, d.email, 'Pending', 'NO', '', '', d.subOrgs]);
    log_('WALKIN_ADDED', d.email + ' by ' + who);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function editMemberData(token, f) {
  const who = admin_(token);
  let d; try { d = validate_(f, { requireEmail: f.requireEmail, requireSubOrg: f.requireSubOrg }); } catch (err) { return { ok: false, message: err.message }; }
  
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const rows = rows_(MEMBERS);
    const i = rows.findIndex(r => String(r[9]) === String(f.id));
    if (i < 0) return { ok: false, message: 'Member not found.' };
    
    const isDup = rows.some((r, idx) => idx !== i && (up_(r[1]) === d.name || (d.email && String(r[5]).toLowerCase() === d.email)));
    if (isDup) return { ok: false, message: ALREADY };
    
    sheet_(MEMBERS).getRange(i + 2, 2, 1, 5).setValues([[d.name, d.year, d.section, d.course, d.email]]);
    sheet_(MEMBERS).getRange(i + 2, 9).setValue(d.subOrgs);
    
    log_('MEMBER_EDITED', d.email + ' by ' + who);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function sendBrevoEmail_(senderEmail, apiKey, email, name, subject, htmlContent) {
  const key  = apiKey;
  const from = senderEmail;
  
  // SAFETY NET: Do not call Brevo if the email is blank (Saves Brevo Limit!)
  if (!email || !String(email).trim()) {
    log_('EMAIL_SKIPPED', 'No email address provided for ' + name);
    return false;
  }

  if (!key || !from) { log_('EMAIL_ERROR', 'API Key or Sender Email missing'); return false; }
  
  try {
    const res = UrlFetchApp.fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'post',
      contentType: 'application/json',
      headers: { 'api-key': key, accept: 'application/json' },
      payload: JSON.stringify({ sender: { name: name, email: from }, to: [{ email: email, name: email }], subject: subject, htmlContent: htmlContent }),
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