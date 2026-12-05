/** Algorithm Knights — Membership API (JSON backend for the web app). */

const ORG_NAME  = 'Algorithm Knights';
const YEARS     = ['1st Year', '2nd Year', '3rd Year', '4th Year'];
const COURSES   = ['BSIT', 'BSCS', 'BSIS', 'BSEMC'];
const SESSION_SECONDS = 6 * 60 * 60;
const ALREADY   = 'You are already registered.';
const EXPIRED   = 'Session expired. Sign in again.';

const PENDING = 'Pending Registrations';
const MEMBERS = 'Official Members';
const LOGS    = 'Admin Logs';

const HEADERS = {
  [PENDING]: ['ID','Timestamp','Full Name','Year Level','Section','Course','Email','Status','Merch Purchase Confirmed','Approved By','Approved At'],
  [MEMBERS]: ['Timestamp','Full Name','Year Level','Section','Course','Email','Approved By','Approved At'],
  [LOGS]:    ['Timestamp','Action','Details']
};

/* ---------- helpers ---------- */
const prop_  = k => PropertiesService.getScriptProperties().getProperty(k);
const sheet_ = n => SpreadsheetApp.getActive().getSheetByName(n);
const now_   = () => Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
const up_    = s => String(s || '').replace(/\s+/g, ' ').trim().toUpperCase();
const log_   = (action, detail) => {
  try { const s = sheet_(LOGS); if (s) s.appendRow([now_(), action, String(detail)]); } catch (e) {}
};

function rows_(name) {
  const s = sheet_(name);
  if (!s) throw new Error('Sheet not found: ' + name);
  return s.getLastRow() > 1
    ? s.getRange(2, 1, s.getLastRow() - 1, s.getLastColumn()).getValues()
    : [];
}

function setup() {
  const ss = SpreadsheetApp.getActive();
  Object.keys(HEADERS).forEach(n => {
    const h = HEADERS[n];
    const s = ss.getSheetByName(n) || ss.insertSheet(n);
    if (s.getLastRow() === 0) s.appendRow(h);
    s.getRange(1, 1, s.getMaxRows(), h.length).setNumberFormat('@');
    s.getRange(1, 1, 1, h.length).setFontWeight('bold');
    s.setFrozenRows(1);
  });
}

const json_ = o =>
  ContentService.createTextOutput(JSON.stringify(o))
    .setMimeType(ContentService.MimeType.JSON);

// Handle CORS preflight (Crucial for direct browser calls)
function doOptions(e) {
  return ContentService.createTextOutput('')
    .setMimeType(ContentService.MimeType.TEXT);
}

function doGet(e) {
  const cfg = e && e.parameter && e.parameter.action === 'config';
  return json_(cfg
    ? { ok: true, years: YEARS, courses: COURSES }
    : { ok: true, service: ORG_NAME + ' membership API' });
}

function doPost(e) {
  let r;
  try {
    const b = JSON.parse(e.postData.contents);
    switch (b.action) {
      case 'register':  r = submitRegistration(b); break;
      case 'verify':    r = verifyRegistration(b); break;
      case 'login':     r = adminLogin(b.name, b.password); break;
      case 'verify2FA': r = adminVerify2FA(b.name, b.otp); break;
      case 'logout':    logout(b.token); r = { ok: true }; break;
      case 'pending':   r = { ok: true, rows: getPending(b.token) }; break;
      case 'members':   r = { ok: true, rows: getMembers(b.token) }; break;
      case 'resend':    r = resendEmail(b.token, b.email); break;
      case 'approve':   r = approveRegistration(b.token, b.id, b.merch === true); break;
      case 'reject':    r = rejectRegistration(b.token, b.id); break;
      default:          r = { ok: false, message: 'Unknown action.' };
    }
  } catch (err) {
    if (err && err.message === EXPIRED) {
      r = { ok: false, expired: true, message: EXPIRED };
    } else {
      log_('ERROR', err);
      r = { ok: false, message: 'Server Error: ' + (err && err.message ? err.message : err) };
    }
  }
  return json_(r);
}

/* ---------- public: registration & verification ---------- */
function validate_(f) {
  const first  = up_(f.firstName);
  const middle = up_(f.middleName || '');
  const last   = up_(f.lastName);

  if (!/^\p{L}[\p{L} .,'’-]{1,39}$/u.test(first)) throw new Error('Enter a valid first name.');
  if (!/^\p{L}[\p{L} .,'’-]{1,39}$/u.test(last))  throw new Error('Enter a valid last name.');
  if (middle && !/^\p{L}[\p{L} .,'’-]{0,39}$/u.test(middle)) throw new Error('Enter a valid middle name.');

  const fullName = [first, middle, last].filter(Boolean).join(' ');
  const submittedCourse = up_(f.course) === 'OTHER' ? f.courseOther : f.course;

  const d = {
    name:    fullName,
    year:    up_(f.yearLevel),
    section: up_(f.section),
    course:  up_(submittedCourse),
    email:   String(f.email || '').trim().toLowerCase()
  };

  if (!YEARS.map(up_).includes(d.year))       throw new Error('Select your year level.');
  if (!/^[A-Z0-9][A-Z0-9 -]{0,12}$/.test(d.section)) throw new Error('Enter a valid section (max 13 chars).');
  if (!d.course || d.course === 'OTHER') throw new Error('Enter your course name.');
  if (!COURSES.map(up_).includes(d.course) &&
      !/^[\p{L}\p{N}][\p{L}\p{N} .,&'’()/+-]{0,59}$/u.test(d.course))
    throw new Error('Enter a valid course.');
  if (d.email.length > 100 ||
      !/^[a-z0-9][a-z0-9._%+-]*@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(d.email))
    throw new Error('Enter a valid email address.');

  return d;
}

function isDuplicate_(d) {
  const hit = (rows, n, e, st) => rows.some(r =>
    (up_(r[n]) === d.name || String(r[e]).toLowerCase() === d.email) &&
    (st < 0 || r[st] !== 'Rejected'));
  return hit(rows_(PENDING), 2, 6, 7) || hit(rows_(MEMBERS), 1, 5, -1);
}

function submitRegistration(f) {
  // Honeypot: hidden field "hp_7f3k" must stay empty. Bots fill it; real people do not.
  // Returns a visible message so a real person whose browser filled it is never left guessing.
  if (f.hp_7f3k) {
    return { ok: false, message: 'Something went wrong. Please refresh the page and try again.' };
  }

  let d;
  try { d = validate_(f); } catch (err) { return { ok: false, message: err.message }; }

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (isDuplicate_(d)) return { ok: false, message: ALREADY };

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    CacheService.getScriptCache().put('otp_' + d.email, otp, 900);

    const sent = sendBrevoEmail_(
      d.email, d.name,
      'Verify your Email - ' + ORG_NAME,
      '<p>Hi <b>' + d.name + '</b>,</p>' +
      '<p>Your verification code is:</p>' +
      '<h2 style="font-size:24px; letter-spacing:5px;">' + otp + '</h2>' +
      '<p>Enter this code on the registration page to complete your registration.</p>'
    );

    if (!sent) return { ok: false, message: 'Could not send verification email. Check Brevo API Key or Sender Email.' };
    return { ok: true, needVerify: true, email: d.email };
  } finally {
    lock.releaseLock();
  }
}

function verifyRegistration(f) {
  const d = validate_(f);
  const cache = CacheService.getScriptCache();
  const savedOtp = cache.get('otp_' + d.email);

  if (!savedOtp || savedOtp !== String(f.otp).trim()) {
    return { ok: false, message: 'Invalid or expired verification code.' };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (isDuplicate_(d)) return { ok: false, message: ALREADY };

    sheet_(PENDING).appendRow([
      Utilities.getUuid(), now_(), d.name, d.year, d.section, d.course, d.email,
      'Pending', 'NO', '', ''
    ]);
    log_('REGISTER_VERIFIED', d.email);
    cache.remove('otp_' + d.email);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

/* ---------- admin: auth with 2FA ---------- */
function adminLogin(name, password) {
  const c = CacheService.getScriptCache();
  const fails = Number(c.get('fails') || 0);
  if (fails >= 5) return { ok: false, message: 'Too many attempts. Try again in 15 minutes.' };

  const who = up_(name).slice(0, 50);
  const pw  = prop_('ADMIN_PASSWORD');

  if (!pw || !who || String(password) !== pw) {
    c.put('fails', String(fails + 1), 900);
    log_('LOGIN_FAILED', who);
    return { ok: false, message: 'Wrong name or password.' };
  }

  c.remove('fails');
  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  c.put('admin_otp', otp, 300);
  c.put('admin_otp_name', who, 300);

  const senderEmail = prop_('SENDER_EMAIL');
  const sent = sendBrevoEmail_(
    senderEmail, who,
    'Admin Login Code - ' + ORG_NAME,
    '<h2>Admin Login</h2>' +
    '<p>Hello <b>' + who + '</b>,</p>' +
    '<p>Your 2FA code is:</p>' +
    '<h1 style="font-size:32px; letter-spacing:5px;">' + otp + '</h1>' +
    '<p>If you did not request this, please change your password immediately.</p>'
  );

  if (!sent) {
    log_('EMAIL_ERROR', 'Failed to send Admin 2FA');
    return { ok: false, message: 'Failed to send verification code. Check SENDER_EMAIL in Script Properties.' };
  }
  return { ok: true, need2FA: true };
}

function adminVerify2FA(name, otp) {
  const c = CacheService.getScriptCache();
  const savedOtp  = c.get('admin_otp');
  const savedName = c.get('admin_otp_name');
  const who = up_(name).slice(0, 50);

  if (!savedOtp || savedOtp !== String(otp).trim() || savedName !== who) {
    return { ok: false, message: 'Invalid or expired 2FA code.' };
  }

  c.remove('admin_otp');
  c.remove('admin_otp_name');

  const token = Utilities.getUuid() + Utilities.getUuid();
  c.put('t_' + token, who, SESSION_SECONDS);
  log_('LOGIN_2FA_SUCCESS', who);
  return { ok: true, token: token };
}

function logout(token) {
  CacheService.getScriptCache().remove('t_' + token);
}
function admin_(token) {
  const who = token && CacheService.getScriptCache().get('t_' + token);
  if (!who) throw new Error(EXPIRED);
  return who;
}

/* ---------- admin: actions ---------- */
function getPending(token) {
  admin_(token);
  return rows_(PENDING)
    .filter(r => r[7] === 'Pending')
    .map(r => ({
      id: r[0], name: r[2], year: r[3], section: r[4], course: r[5], email: r[6]
    }));
}

function getMembers(token) {
  admin_(token);
  const rows = rows_(MEMBERS).reverse().slice(0, 100);
  return rows.map(r => ({
    timestamp: r[0], name: r[1], year: r[2], section: r[3], course: r[4],
    email: r[5], approvedBy: r[6]
  }));
}

function resendEmail(token, email) {
  const who = admin_(token);
  const rows = rows_(MEMBERS);
  const member = rows.find(r => String(r[5]).toLowerCase() === String(email).toLowerCase());
  if (!member) return { ok: false, message: 'Member not found.' };

  const html = '<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;line-height:1.55;color:#161a3d">' +
    '<h2>Welcome to ' + ORG_NAME + '!</h2>' +
    '<p>Hi <b>' + member[1] + '</b>,</p>' +
    '<p>You are now <b>officially registered as a member</b> of ' + ORG_NAME + '. Thank you for joining and for supporting us with your merch purchase.</p>' +
    '<p>See you at our next activity!<br>' + ORG_NAME + ' Officers</p></div>';

  const sent = sendBrevoEmail_(member[5], member[1], 'You are officially a member of ' + ORG_NAME, html);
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
      sheet_(MEMBERS).appendRow([t, m[2], m[3], m[4], m[5], m[6], who, t]);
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
    const html = '<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;line-height:1.55;color:#161a3d">' +
      '<h2>Welcome to ' + ORG_NAME + '!</h2>' +
      '<p>Hi <b>' + r.name + '</b>,</p>' +
      '<p>You are now <b>officially registered as a member</b> of ' + ORG_NAME + '. Thank you for joining and for supporting us with your merch purchase.</p>' +
      '<p>See you at our next activity!<br>' + ORG_NAME + ' Officers</p></div>';
    r.emailSent = sendBrevoEmail_(r.email, r.name, 'You are officially a member of ' + ORG_NAME, html);
  }
  return r;
}
function rejectRegistration(token, id) {
  return process_(token, id, 'Rejected', 'NO');
}

function sendBrevoEmail_(email, name, subject, htmlContent) {
  const key  = prop_('BREVO_API_KEY');
  const from = prop_('SENDER_EMAIL');
  if (!key || !from) { log_('EMAIL_ERROR', 'BREVO_API_KEY or SENDER_EMAIL missing'); return false; }
  try {
    const res = UrlFetchApp.fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'post',
      contentType: 'application/json',
      headers: { 'api-key': key, accept: 'application/json' },
      payload: JSON.stringify({
        sender: { name: ORG_NAME, email: from },
        to: [{ email: email, name: name }],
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