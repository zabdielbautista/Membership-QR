/* ===== Config ===== */
const API_URL = 'https://script.google.com/macros/s/AKfycbxtjotfJCsCOmZL3AYBrpl-Fz_pYRsB17ZNzHQg3IPI1lvTw-QCPUJOlkerPK9fa7VCvg/exec';

let pollInterval = null;

async function api(action, data = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000); // 30s

  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...data, action }),
      signal: controller.signal,
      redirect: 'follow'
    });
    clearTimeout(timeoutId);
    return await res.json();
  } catch (error) {
    clearTimeout(timeoutId);
    throw error;
  }
}

/* ===== Public registration page ===== */
function initRegistration() {
  const f = document.getElementById('f');
  const msg = document.getElementById('msg');
  const go  = document.getElementById('go');
  const vf  = document.getElementById('vf');
  const vmsg = document.getElementById('vmsg');
  const vgo  = document.getElementById('vgo');
  const course = document.getElementById('course');
  const courseOther = document.getElementById('course-other');
  let savedFormData = {};

  course.addEventListener('change', () => {
    const isOther = course.value === 'Other';
    courseOther.hidden = !isOther;
    courseOther.disabled = !isOther;
    courseOther.required = isOther;
    if (!isOther) courseOther.value = '';
  });

  function fail(text, isVerify = false) {
    if (isVerify) {
      vmsg.textContent = text;
      vgo.disabled = false;
      vgo.textContent = 'Verify & Register';
    } else {
      msg.textContent = text;
      go.disabled = false;
      go.textContent = 'Submit registration';
    }
  }

  const fill = (id, items) =>
    items.forEach(v => document.getElementById(id).add(new Option(v, v)));

  fetch(API_URL + '?action=config')
    .then(r => r.json())
    .then(c => {
      fill('year', c.years);
      fill('course', c.courses);
      course.add(new Option('Other', 'Other'));
    })
    .catch(() => fail('Could not load the form. Refresh the page.'));

  f.addEventListener('submit', async e => {
    e.preventDefault();
    msg.textContent = '';
    
    if (!f.checkValidity()) { 
        const invalidField = f.querySelector(':invalid');
        if (invalidField) {
            const fieldName = invalidField.name || 'required field';
            msg.textContent = `Please fill out the ${fieldName} field correctly.`;
            invalidField.focus();
        } else {
            f.reportValidity(); 
        }
        return; 
    }

    go.disabled = true;
    go.textContent = 'Sending code...';

    savedFormData = Object.fromEntries(new FormData(f));
    if (savedFormData.course === 'Other') {
      savedFormData.course = String(savedFormData.courseOther || '').trim();
    }
    delete savedFormData.courseOther;

    try {
      const r = await api('register', savedFormData);
      if (r.ok && r.needVerify) {
        document.getElementById('formwrap').hidden = true;
        document.getElementById('verifywrap').hidden = false;
        document.getElementById('v-email').textContent = r.email;
      } else {
        fail(r.message || 'Something went wrong. Please refresh the page and try again.');
      }
    } catch (x) {
      console.error('Submission Error:', x);
      if (x.name === 'TypeError' || x.message.includes('Failed to fetch') || x.message.includes('NetworkError')) {
        fail('⚠️ Connection blocked. Please turn off your Ad-Blocker or use an Incognito window.');
      } else {
        fail('Network error or server timed out. Please check your internet connection.');
      }
    }
  });

  vf.addEventListener('submit', async e => {
    e.preventDefault();
    vmsg.textContent = '';
    vgo.disabled = true;
    vgo.textContent = 'Verifying...';

    const verifyData = { ...savedFormData, otp: vf.querySelector('[name="otp"]').value };

    try {
      const r = await api('verify', verifyData);
      if (r.ok) {
        document.getElementById('verifywrap').hidden = true;
        document.getElementById('done').hidden = false;
      } else {
        fail(r.message || 'Something went wrong. Please try again.', true);
      }
    } catch (x) {
      console.error('Verification Error:', x);
      fail('Could not verify. Check your connection and try again.', true);
    }
  });
}

/* ===== Admin panel ===== */
function initAdmin() {
  let T = '';
  let savedName = '';
  let seenIds = new Set(); 
  let currentMembers = []; 
  const $ = id => document.getElementById(id);

  // Initialize Audio
  const notificationSound = new Audio('../sound/notification-sound-effect.mp3');

  const note = (t, good) => {
    $('dm').textContent = t;
    $('dm').style.color = good ? 'var(--ok)' : 'var(--bad)';
  };

  // TOAST NOTIFICATION SYSTEM
  function showToast(title, message) {
    const container = $('toast-container');
    const toast = document.createElement('div');
    toast.className = 'toast';
    
    toast.innerHTML = `
      <div class="toast-icon">🔔</div>
      <div class="toast-content">
        <h4>${title}</h4>
        <p>${message}</p>
      </div>
    `;
    
    container.appendChild(toast);

    // Trigger animation
    setTimeout(() => toast.classList.add('show'), 10);

    // Play Sound
    notificationSound.currentTime = 0;
    notificationSound.play().catch(e => console.log('Audio play prevented by browser', e));

    // Remove after 5 seconds
    setTimeout(() => {
      toast.classList.remove('show');
      toast.classList.add('hide');
      setTimeout(() => toast.remove(), 400); // wait for exit animation
    }, 5000);
  }

  function stopPolling() {
    if (pollInterval) clearInterval(pollInterval);
    pollInterval = null;
  }

  function startPolling() {
    stopPolling();
    pollInterval = setInterval(async () => {
      if (!$('dash').hidden && !$('view-pending').hidden) {
        await loadPending(true); // true = silent update
      }
    }, 10000); // Check every 10 seconds
  }

  function signedOut(text) {
    T = '';
    seenIds.clear();
    stopPolling();
    $('dash').hidden = true;
    $('login').hidden = false;
    $('login-wrap').hidden = false;
    $('2fa-wrap').hidden = true;
    $('lm').textContent = text || '';
  }

  function expired(r) {
    if (r.expired) { signedOut(r.message); return true; }
    return false;
  }

  $('lf').onsubmit = async e => {
    e.preventDefault();
    $('lm').textContent = '';
    $('si').disabled = true;
    $('si').textContent = 'Signing in...';
    savedName = $('n').value.trim();

    try {
      const r = await api('login', { name: savedName, password: $('p').value });
      if (!r.ok) { $('lm').textContent = r.message; return; }
      if (r.need2FA) {
        $('login-wrap').hidden = true;
        $('2fa-wrap').hidden = false;
      }
    } catch (x) {
      if (x.name === 'TypeError' || x.message.includes('Failed to fetch')) {
        $('lm').textContent = '⚠️ Connection blocked. Disable Ad-Blockers or use Incognito.';
      } else {
        $('lm').textContent = 'Could not sign in. Try again.';
      }
    } finally {
      $('si').disabled = false;
      $('si').textContent = 'Sign in';
    }
  };

  $('v2faf').onsubmit = async e => {
    e.preventDefault();
    $('2fam').textContent = '';
    $('v2fabtn').disabled = true;
    $('v2fabtn').textContent = 'Verifying...';

    try {
      const r = await api('verify2FA', { name: savedName, otp: $('otp').value });
      if (!r.ok) { $('2fam').textContent = r.message; return; }
      T = r.token;
      $('who').textContent = savedName;
      $('p').value = '';
      $('login').hidden = true;
      $('dash').hidden = false;
      note('', true);
      switchTab('pending');
      startPolling();
    } catch (x) {
      $('2fam').textContent = 'Could not verify. Try again.';
    } finally {
      $('v2fabtn').disabled = false;
      $('v2fabtn').textContent = 'Verify & Enter';
    }
  };

  $('backbtn').onclick = () => {
    $('2fa-wrap').hidden = true;
    $('login-wrap').hidden = false;
    $('otp').value = '';
    $('2fam').textContent = '';
  };
  $('tg').onclick = () => {
    const show = $('p').type === 'password';
    $('p').type = show ? 'text' : 'password';
    $('tg').textContent = show ? 'Hide' : 'Show';
    $('tg').setAttribute('aria-pressed', show);
  };
  $('lo').onclick = () => { api('logout', { token: T }).catch(() => {}); signedOut(); };

  $('tab-pending').onclick = () => switchTab('pending');
  $('tab-members').onclick = () => switchTab('members');
  $('rf').onclick = () => switchTab($('view-pending').hidden ? 'members' : 'pending');

  function switchTab(type) {
    note('', true);
    if (type === 'pending') {
      $('tab-pending').className = 'sm primary';
      $('tab-members').className = 'sm ghost';
      $('view-pending').hidden = false;
      $('view-members').hidden = true;
      loadPending(false);
    } else {
      $('tab-members').className = 'sm primary';
      $('tab-pending').className = 'sm ghost';
      $('view-members').hidden = false;
      $('view-pending').hidden = true;
      loadMembers();
    }
  }

  async function loadPending(silent = false) {
    if (!silent) {
      $('rows-pending').replaceChildren();
      $('cnt-pending').textContent = 'Loading...';
    }
    
    try {
      const r = await api('pending', { token: T });
      if (expired(r)) return;
      if (!r.ok) { if(!silent) note(r.message, false); return; }

      // Check for new registrations to trigger notifications
      if (silent) {
        let hasNew = false;
        r.rows.forEach(row => {
          if (!seenIds.has(row.id)) {
            hasNew = true;
            showToast('New Registration!', `${row.name} has just submitted a form.`);
          }
        });
        // If nothing new, don't re-render to prevent checkbox flickering
        if (!hasNew && $('rows-pending').children.length === r.rows.length) return;
      }

      // Add all new IDs to seen set
      r.rows.forEach(row => seenIds.add(row.id));

      $('cnt-pending').textContent = r.rows.length ? r.rows.length + ' waiting' : 'All caught up';
      $('empty-pending').hidden = r.rows.length > 0;
      $('rows-pending').replaceChildren();

      r.rows.forEach(row => {
        const tr = document.createElement('tr');
        tr.dataset.id = row.id;
        [row.name, row.year, row.section, row.course, row.email].forEach(v => {
          const td = document.createElement('td');
          td.textContent = v;
          tr.append(td);
        });

        const chk = document.createElement('input');
        chk.type = 'checkbox';
        const ok = document.createElement('button');
        ok.textContent = 'Approve';
        ok.className = 'sm ok';
        ok.disabled = true;
        const no = document.createElement('button');
        no.textContent = 'Reject';
        no.className = 'sm bad';

        chk.onchange = () => { ok.disabled = !chk.checked; };
        ok.onclick = () => actPending(tr, 'approve', row, chk.checked);
        no.onclick = () => {
          if (confirm('Reject ' + row.name + '?')) actPending(tr, 'reject', row, false);
        };

        const c1 = document.createElement('td');
        const c2 = document.createElement('td');
        c1.append(chk);
        c2.append(ok, no);
        tr.append(c1, c2);
        $('rows-pending').append(tr);
      });
    } catch (x) {
      if(!silent) note('Could not load registrations.', false);
    }
  }

  async function actPending(tr, action, row, merch) {
    tr.querySelectorAll('button,input').forEach(el => el.disabled = true);
    try {
      const res = await api(action, { token: T, id: row.id, merch });
      if (expired(res)) return;
      if (!res.ok) note(res.message, false);
      else if (action === 'reject') note(row.name + ' rejected.', true);
      else if (res.emailSent) note(row.name + ' approved. Email sent.', true);
      else note(row.name + ' approved, but email failed.', false);
    } catch (x) {
      note('Connection error.', false);
    }
    loadPending(false);
  }

  async function loadMembers() {
    $('rows-members').replaceChildren();
    $('cnt-members').textContent = 'Loading...';
    try {
      const r = await api('members', { token: T });
      if (expired(r)) return;
      if (!r.ok) { note(r.message, false); return; }

      currentMembers = r.rows; // Save data for CSV Download

      $('cnt-members').textContent = r.rows.length + ' members';
      $('empty-members').hidden = r.rows.length > 0;

      r.rows.forEach(row => {
        const tr = document.createElement('tr');
        [row.name, row.year, row.section, row.course, row.email, row.approvedBy].forEach(v => {
          const td = document.createElement('td');
          td.textContent = v;
          tr.append(td);
        });

        const btnResend = document.createElement('button');
        btnResend.textContent = 'Resend Email';
        btnResend.className = 'sm ghost';
        btnResend.onclick = () => actResend(btnResend, row);

        const c = document.createElement('td');
        c.append(btnResend);
        tr.append(c);
        $('rows-members').append(tr);
      });
    } catch (x) {
      note('Could not load members.', false);
    }
  }

  async function actResend(btn, row) {
    btn.disabled = true;
    btn.textContent = 'Sending...';
    try {
      const res = await api('resend', { token: T, email: row.email });
      if (expired(res)) return;
      if (res.ok && res.sent) { note('Email resent to ' + row.name, true); }
      else note('Failed to resend email.', false);
    } catch (x) {
      note('Connection error.', false);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Resend Email';
    }
  }

  // Download CSV Logic
  $('dl-csv').onclick = () => {
    if (currentMembers.length === 0) {
      note('No members to download.', false);
      return;
    }

    const headers = ['Timestamp', 'Full Name', 'Year Level', 'Section', 'Course', 'Email', 'Approved By'];
    const csvRows = [];
    
    // Add BOM for Excel UTF-8 compatibility
    csvRows.push('\uFEFF' + headers.join(','));

    currentMembers.forEach(m => {
      const esc = (val) => `"${String(val || '').replace(/"/g, '""')}"`;
      
      const row = [
        esc(m.timestamp), 
        esc(m.name), 
        esc(m.year), 
        esc(m.section), 
        esc(m.course), 
        esc(m.email), 
        esc(m.approvedBy)
      ];
      csvRows.push(row.join(','));
    });

    const csvString = csvRows.join('\n');
    const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    
    link.setAttribute('href', url);
    link.setAttribute('download', `ICSO_Official_Members_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    note('CSV Downloaded successfully!', true);
  };
}

if (document.getElementById('f')) initRegistration();
if (document.getElementById('lf')) initAdmin();