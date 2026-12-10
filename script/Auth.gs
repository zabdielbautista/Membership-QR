/** ICSO Membership - Auth, Config & Setup */

const ORG_NAME  = 'ICSO';
const YEARS     = ['1st Year', '2nd Year', '3rd Year', '4th Year'];
const COURSES   = ['BSIT', 'BSCS', 'BSIS', 'BSEMC'];
const SUB_ORGS  = ['Algorithm Knights', 'Cybernet Rangers', 'Gigahurtz Builders', 'AI Mentors'];
const SESSION_SECONDS = 6 * 60 * 60;
const ALREADY   = 'You are already registered.';
const EXPIRED   = 'Session expired. Sign in again.';

const PENDING = 'Pending Registrations';
const MEMBERS = 'Official Members';
const LOGS    = 'Admin Logs';

const SUBORG_META = {
  'Algorithm Knights':  { logo: 'algorithm_knights.png',  color: '#a78bfa', tagline: 'DECODING EXCELLENCE' },
  'Cybernet Rangers':   { logo: 'cybernet_rangers.png',   color: '#42b6cd', tagline: 'DEFENDING THE DIGITAL FRONTIER' },
  'Gigahurtz Builders': { logo: 'gigahurtz_builders.png', color: '#e33b2c', tagline: 'BUILDING THE FUTURE' },
  'AI Mentors':         { logo: 'ai_mentors.png',         color: '#f59e0b', tagline: 'MENTORING TOMORROW' }
};
const DEFAULT_SUBORG = { logo: 'favicon.png', color: '#42b6cd', tagline: 'ICSO ANTIPOLO CHAPTER' };

const HEADERS = {
  [PENDING]: ['ID','Timestamp','Full Name','Year Level','Section','Course','Email','Status','Merch Purchase Confirmed','Approved By','Approved At','Sub-Orgs'],
  [MEMBERS]: ['Timestamp','Full Name','Year Level','Section','Course','Email','Approved By','Approved At','Sub-Orgs', 'Member ID'],
  [LOGS]:    ['Timestamp','Action','Details']
};

const prop_  = k => PropertiesService.getScriptProperties().getProperty(k);
const sheet_ = n => SpreadsheetApp.getActive().getSheetByName(n);
const now_   = () => Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
const up_    = s => String(s || '').replace(/\s+/g, ' ').trim().toUpperCase();
const json_  = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);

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

function addSubOrgColumn() {
  [PENDING, MEMBERS].forEach(n => {
    const s = sheet_(n);
    if (!s) return;
    const col = n === PENDING ? 12 : 9;
    if (s.getMaxColumns() < col) s.insertColumnsAfter(s.getMaxColumns(), col - s.getMaxColumns());
    s.getRange(1, col).setValue('Sub-Orgs').setFontWeight('bold');
    s.getRange(1, col, s.getMaxRows(), 1).setNumberFormat('@');
  });
}

/** RUN THIS ONCE to add the Member ID (UUID) column to Official Members */
function addMemberIdColumn() {
  const s = sheet_(MEMBERS);
  if (!s) return;
  const col = HEADERS[MEMBERS].length; // 10
  if (s.getMaxColumns() < col) s.insertColumnsAfter(s.getMaxColumns(), col - s.getMaxColumns());
  s.getRange(1, col).setValue('Member ID').setFontWeight('bold');
  s.getRange(1, col, s.getMaxRows(), 1).setNumberFormat('@');
  
  const lastRow = s.getLastRow();
  if (lastRow > 1) {
    const range = s.getRange(2, col, lastRow - 1, 1);
    const vals = range.getValues();
    let changed = false;
    for (let i = 0; i < vals.length; i++) {
      if (!vals[i][0]) {
        vals[i][0] = Utilities.getUuid();
        changed = true;
      }
    }
    if (changed) range.setValues(vals);
  }
}

function doOptions(e) {
  return ContentService.createTextOutput('').setMimeType(ContentService.MimeType.TEXT);
}

function doGet(e) {
  const cfg = e && e.parameter && e.parameter.action === 'config';
  return json_(cfg ? { ok: true, years: YEARS, courses: COURSES } : { ok: true, service: ORG_NAME + ' membership API' });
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
      case 'resend':    r = resendEmail(b.token, b.id); break;
      case 'addWalkin': r = addWalkinRegistration(b.token, b); break;
      case 'editMember':r = editMemberData(b.token, b); break;
      case 'approve':   r = approveRegistration(b.token, b.id, b.merch === true); break;
      case 'reject':    r = rejectRegistration(b.token, b.id); break;
      case 'emailStats':r = { ok: true, count: getEmailStats() }; break;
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

function admin_(token) {
  const who = token && CacheService.getScriptCache().get('t_' + token);
  if (!who) throw new Error(EXPIRED);
  return who;
}

function otpEmailHtml_(name, otp) {
  return `
  <div style="background:#09151e;padding:40px 10px;font-family:'Segoe UI',Arial,sans-serif;color:#edf5f8;">
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;margin:0 auto;background:#10232e;border:1px solid #2b4654;border-radius:14px;overflow:hidden;">
      <tr><td style="background:linear-gradient(135deg,#123b50 0%,#0b1821 100%);padding:36px 20px 28px;text-align:center;border-bottom:3px solid #42b6cd;">
          <div style="font-size:10px;letter-spacing:4px;color:#42b6cd;font-weight:800;margin-bottom:10px;">ICSO // SECURE ACCESS</div>
          <h1 style="margin:0;color:#ffffff;font-size:22px;letter-spacing:1px;text-transform:uppercase;">Membership Verification</h1>
      </td></tr>
      <tr><td style="padding:32px 28px;">
          <p style="font-size:16px;margin:0 0 12px;">Hi <b>${name}</b>,</p>
          <p style="color:#a4bbc5;font-size:14px;line-height:1.7;margin:0 0 20px;">Welcome to the ICSO ORGANIZATION! To complete your registration, enter the 6-digit verification code below.</p>
          <div style="background:#09151e;border:1px dashed #e33b2c;border-radius:10px;padding:22px;text-align:center;margin:0 0 20px;">
            <div style="font-size:10px;letter-spacing:3px;color:#e33b2c;font-weight:800;margin-bottom:8px;">YOUR CODE</div>
            <span style="font-size:38px;font-weight:800;letter-spacing:10px;color:#ffffff;">${otp}</span>
          </div>
          <p style="color:#6b8a99;font-size:12px;text-align:center;margin:0;line-height:1.5;">This code expires in <b style="color:#ff7770;">15 minutes</b>.<br>If you didn't request this, you can safely ignore this email.</p>
      </td></tr>
      <tr><td style="background:#0b1821;padding:16px;text-align:center;font-size:11px;color:#6b8a99;border-top:1px solid #2b4654;letter-spacing:1px;">© ${new Date().getFullYear()} ICSO ANTIPOLO CHAPTER • ALL RIGHTS RESERVED</td></tr>
    </table>
  </div>`;
}

function admin2FAEmailHtml_(who, otp) {
  return `
  <div style="background:#09151e;padding:40px 10px;font-family:'Segoe UI',Arial,sans-serif;color:#edf5f8;">
    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;margin:0 auto;background:#10232e;border:1px solid #2b4654;border-radius:14px;overflow:hidden;">
      <tr><td style="background:linear-gradient(135deg,#123b50 0%,#0b1821 100%);padding:36px 20px 28px;text-align:center;border-bottom:3px solid #e33b2c;">
          <div style="font-size:10px;letter-spacing:4px;color:#e33b2c;font-weight:800;margin-bottom:10px;">ICSO // ADMIN PORTAL</div>
          <h1 style="margin:0;color:#ffffff;font-size:22px;letter-spacing:1px;text-transform:uppercase;">Admin Authorization</h1>
      </td></tr>
      <tr><td style="padding:32px 28px;">
          <p style="font-size:16px;margin:0 0 12px;">Hello <b>${who}</b>,</p>
          <p style="color:#a4bbc5;font-size:14px;line-height:1.7;margin:0 0 20px;">A secure login was requested for your account. Use the authorization code below to access the dashboard.</p>
          <div style="background:#09151e;border:1px dashed #42b6cd;border-radius:10px;padding:22px;text-align:center;margin:0 0 20px;">
            <div style="font-size:10px;letter-spacing:3px;color:#42b6cd;font-weight:800;margin-bottom:8px;">AUTHORIZATION CODE</div>
            <span style="font-size:38px;font-weight:800;letter-spacing:10px;color:#ffffff;">${otp}</span>
          </div>
          <p style="color:#ff7770;font-size:12px;text-align:center;margin:0;line-height:1.5;">If you did not request this, please secure your account immediately.<br>This code expires in <b>5 minutes</b>.</p>
      </td></tr>
      <tr><td style="background:#0b1821;padding:16px;text-align:center;font-size:11px;color:#6b8a99;border-top:1px solid #2b4654;letter-spacing:1px;">© ${new Date().getFullYear()} ICSO ANTIPOLO CHAPTER • ALL RIGHTS RESERVED</td></tr>
    </table>
  </div>`;
}

function adminLogin(name, password) {
  const c = CacheService.getScriptCache();
  const fails = Number(c.get('fails') || 0);
  if (fails >= 5) return { ok: false, message: 'Too many attempts. Try again in 15 minutes.' };

  const who = String(name).toLowerCase().trim().slice(0, 50);
  const pw  = prop_('ADMIN_PASSWORD');
  const allowedOfficers = String(prop_('OFFICERS') || '').toLowerCase().split(',').map(s => s.trim());

  if (!pw || !who || String(password) !== pw || !allowedOfficers.includes(who)) {
    c.put('fails', String(fails + 1), 900);
    log_('LOGIN_FAILED', who);
    return { ok: false, message: 'Wrong name or password.' };
  }

  c.remove('fails');
  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  c.put('admin_otp', otp, 300);
  c.put('admin_otp_name', who, 300);

  const sent = sendBrevoEmail_(prop_('CODE_SENDER_EMAIL'), prop_('BREVO_API_KEY_CODE_SENDER'), who, prop_('CODE_SENDER_NAME') || 'ICSO First Officer', 'ICSO Admin Login Code', admin2FAEmailHtml_(who, otp));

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
  const who = String(name).toLowerCase().trim().slice(0, 50);

  if (!savedOtp || savedOtp !== String(otp).trim() || savedName !== who) {
    return { ok: false, message: 'Invalid or expired 2FA code.' };
  }

  c.remove('admin_otp'); c.remove('admin_otp_name');
  const token = Utilities.getUuid() + Utilities.getUuid();
  c.put('t_' + token, who, SESSION_SECONDS);
  log_('LOGIN_2FA_SUCCESS', who);
  return { ok: true, token: token };
}

function logout(token) {
  CacheService.getScriptCache().remove('t_' + token);
}

function validate_(f, opts) {
  const first  = up_(f.firstName);
  const middle = up_(f.middleName || '');
  const last   = up_(f.lastName);

  if (!/^\p{L}[\p{L} .,'’-]{1,39}$/u.test(first)) throw new Error('Enter a valid first name.');
  if (!/^\p{L}[\p{L} .,'’-]{1,39}$/u.test(last))  throw new Error('Enter a valid last name.');
  if (middle && !/^\p{L}[\p{L} .,'’-]{0,39}$/u.test(middle)) throw new Error('Enter a valid middle name.');

  const fullName = [first, middle, last].filter(Boolean).join(' ');
  const submittedCourse = up_(f.course) === 'OTHER' ? f.courseOther : f.course;

  const d = {
    name: fullName, year: up_(f.yearLevel), section: up_(f.section),
    course: up_(submittedCourse), email: String(f.email || '').trim().toLowerCase()
  };

  const rawSubs = Array.isArray(f.subOrgs) ? f.subOrgs : (f.subOrgs ? [f.subOrgs] : []);
  const pickedSubs = rawSubs.map(up_);
  d.subOrgs = SUB_ORGS.filter(s => pickedSubs.includes(up_(s))).join(', ');

  if (!YEARS.map(up_).includes(d.year)) throw new Error('Select your year level.');
  if (!d.course || d.course === 'OTHER') throw new Error('Enter your course name.');
  
  const reqEmail = !opts || opts.requireEmail !== false;
  const reqSub = !opts || opts.requireSubOrg !== false;

  if (reqEmail && !/^[a-zA-Z0-9._%+-]+@gmail\.com$/.test(d.email)) {
    throw new Error('Please enter a valid @gmail.com address.');
  }
  
  if (reqSub && !d.subOrgs) {
    throw new Error('Select at least 1 or more sub-organization.');
  }

  return d;
}

function isDuplicate_(d) {
  const hit = (rows, n, e, st) => rows.some(r =>
    (up_(r[n]) === d.name || (d.email && String(r[e]).toLowerCase() === d.email)) &&
    (st < 0 || r[st] !== 'Rejected'));
  return hit(rows_(PENDING), 2, 6, 7) || hit(rows_(MEMBERS), 1, 5, -1);
}

function submitRegistration(f) {
  if (f.hp_7f3k) return { ok: false, message: 'Something went wrong. Please refresh the page and try again.' };
  let d; try { d = validate_(f); } catch (err) { return { ok: false, message: err.message }; }

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (isDuplicate_(d)) return { ok: false, message: ALREADY };
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    CacheService.getScriptCache().put('otp_' + d.email, otp, 900);
    const sent = sendBrevoEmail_(prop_('CODE_SENDER_EMAIL'), prop_('BREVO_API_KEY_CODE_SENDER'), d.email, prop_('CODE_SENDER_NAME') || 'ICSO First Officer', 'ICSO Verification Code', otpEmailHtml_(d.name, otp));
    if (!sent) return { ok: false, message: 'Could not send verification email. Check API Keys.' };
    return { ok: true, needVerify: true, email: d.email };
  } finally {
    lock.releaseLock();
  }
}

function verifyRegistration(f) {
  const d = validate_(f);
  const cache = CacheService.getScriptCache();
  const savedOtp = cache.get('otp_' + d.email);

  if (!savedOtp || savedOtp !== String(f.otp).trim()) return { ok: false, message: 'Invalid or expired verification code.' };

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (isDuplicate_(d)) return { ok: false, message: ALREADY };
    sheet_(PENDING).appendRow([Utilities.getUuid(), now_(), d.name, d.year, d.section, d.course, d.email, 'Pending', 'NO', '', '', d.subOrgs]);
    log_('REGISTER_VERIFIED', d.email);
    cache.remove('otp_' + d.email);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}