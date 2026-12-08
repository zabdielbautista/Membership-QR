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

    // HONEYPOT: force clear in case browser auto-filled it
    const hp = f.querySelector('[name="hp_7f3k"]');
    if (hp) hp.value = '';

    savedFormData = Object.fromEntries(new FormData(f));
    if (savedFormData.course === 'Other') {
      savedFormData.course = String(savedFormData.courseOther || '').trim();
    }
    delete savedFormData.courseOther;
    savedFormData.subOrgs = Array.from(f.querySelectorAll('input[name="subOrgs"]:checked')).map(c => c.value);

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
  let pendingRows = [];
  let currentFilter = 'all';
  let currentSearch = '';
  const $ = id => document.getElementById(id);

  const notificationSound = new Audio('../sound/notification-sound-effect.mp3');
  
  // Audio Unlocker for Browser Autoplay Policies
  document.body.addEventListener('click', function unlockAudio() {
      notificationSound.play().then(() => {
          notificationSound.pause();
          notificationSound.currentTime = 0;
          document.body.removeEventListener('click', unlockAudio);
      }).catch(() => {});
  });

  // Color and Initials mapping for the Admin Table
  const SUBORG_META = {
    'Algorithm Knights': { init: 'AK', color: '#a78bfa' },
    'Cybernet Rangers': { init: 'CR', color: '#42b6cd' },
    'Gigahurtz Builders': { init: 'GB', color: '#e33b2c' },
    'AI Mentors': { init: 'AM', color: '#f59e0b' }
  };

  const note = (t, good) => {
    $('dm').textContent = t;
    $('dm').style.color = good ? 'var(--ok)' : 'var(--bad)';
  };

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

    notificationSound.currentTime = 0;
    notificationSound.play().catch(e => console.log('Audio play prevented by browser', e));

    setTimeout(() => {
      toast.classList.remove('show');
      toast.classList.add('hide');
      setTimeout(() => toast.remove(), 400);
    }, 5000);
  }

  function stopPolling() {
    if (pollInterval) clearInterval(pollInterval);
    pollInterval = null;
  }

  function startPolling() {
    stopPolling();
    pollInterval = setInterval(async () => {
      // UPDATED: Now it checks for new registrations regardless of which tab you are on
      if (!$('dash').hidden) {
        await loadPending(true);
      }
    }, 10000); // Checks every 10 seconds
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

  /* ===== Filter / search helpers ===== */
  function subOrgMatch(subOrgsStr, filter) {
    if (filter === 'all') return true;
    
    const parts = String(subOrgsStr || '')
      .toLowerCase()
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);

    if (filter === 'none') {
      return parts.length === 0 || subOrgsStr.trim().toUpperCase() === 'N/A';
    }
    
    return parts.includes(filter.toLowerCase());
  }

  function searchMatch(row, term) {
    if (!term) return true;
    const t = term.toLowerCase();
    return ['name', 'email', 'section', 'course', 'subOrgs']
      .some(k => String(row[k] || '').toLowerCase().includes(t));
  }

  function applyFilter(rows) {
    return rows.filter(r => subOrgMatch(r.subOrgs, currentFilter) && searchMatch(r, currentSearch));
  }

  // Format Table Display (N/A, Colored Full Name, or Colored Initial Badges)
  function formatSubOrgs(subOrgsStr) {
    const subs = String(subOrgsStr || '').split(',').map(s => s.trim()).filter(Boolean);
    
    if (subs.length === 0) return '<span style="color:var(--mute);">N/A</span>';
    
    return subs.map(s => {
      const meta = SUBORG_META[s] || { init: s.substring(0, 2).toUpperCase(), color: '#a4bbc5' };
      
      if (subs.length === 1) {
        // Single Sub-Org: Full text with color
        return `<span style="color: ${meta.color}; font-weight: 700; text-shadow: 0 0 8px ${meta.color}44;">${s}</span>`;
      } else {
        // Multiple Sub-Orgs: Initials with techy badge design
        return `<span class="init-badge" style="background: ${meta.color}15; border: 1px solid ${meta.color}44; color: ${meta.color}; text-shadow: 0 0 8px ${meta.color}66;">${meta.init}</span>`;
      }
    }).join(subs.length === 1 ? '' : ' ');
  }

  function updateFilterStats(shown, total) {
    const el = $('filter-stats');
    if (currentFilter === 'all' && !currentSearch) {
      el.hidden = true;
    } else {
      el.hidden = false;
      el.innerHTML = `Showing <b>${shown}</b> of ${total}`;
    }
  }

  function updateDownloadLabel() {
    const btn = $('dl-csv');
    if (!btn) return;
    const label = currentFilter === 'none' ? 'No Sub-Org' : currentFilter;
    btn.textContent = currentFilter === 'all'
      ? 'Download All CSV'
      : `Download ${label} CSV`;
  }

  /* ===== Login / 2FA ===== */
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

  /* ===== Tabs ===== */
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
    updateDownloadLabel();
  }

  /* ===== Filter pills & search wiring ===== */
  document.querySelectorAll('#filter-pills .filter-pill').forEach(pill => {
    pill.onclick = () => {
      document.querySelectorAll('#filter-pills .filter-pill').forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      currentFilter = pill.dataset.filter;
      if (!$('view-pending').hidden) renderPending();
      else renderMembers();
      updateDownloadLabel();

      // Close mobile menu when a filter is clicked
      if (window.innerWidth <= 820) {
        document.getElementById('filter-content').classList.remove('active');
      }
    };
  });

  $('search-input').oninput = e => {
    currentSearch = e.target.value.trim().toLowerCase();
    if (!$('view-pending').hidden) renderPending();
    else renderMembers();
  };

  /* ===== Mobile Filter Dropdown Toggle ===== */
  const filterToggle = $('filter-toggle');
  const filterContent = $('filter-content');
  
  if (filterToggle && filterContent) {
    filterToggle.onclick = (e) => {
      e.stopPropagation();
      filterContent.classList.toggle('active');
    };

    // Close dropdown if clicking anywhere outside
    document.addEventListener('click', (e) => {
      if (!filterContent.contains(e.target) && !filterToggle.contains(e.target)) {
        filterContent.classList.remove('active');
      }
    });
  }

  /* ===== Pending list ===== */
  async function loadPending(silent = false) {
    if (!silent) {
      $('rows-pending').replaceChildren();
      $('cnt-pending').textContent = 'Loading...';
    }

    try {
      const r = await api('pending', { token: T });
      if (expired(r)) return;
      if (!r.ok) { if (!silent) note(r.message, false); return; }

      if (silent) {
        let hasNew = false;
        r.rows.forEach(row => {
          if (!seenIds.has(row.id)) {
            hasNew = true;
            showToast('New Registration!', `${row.name} has just submitted a form.`);
          }
        });
        // If there are no new registrations and the row count matches, don't re-render
        if (!hasNew && $('rows-pending').children.length === applyFilter(r.rows).length) {
          pendingRows = r.rows;
          return;
        }
      }

      r.rows.forEach(row => seenIds.add(row.id));
      pendingRows = r.rows;
      
      // Only re-render if we are on the pending tab
      if (!$('view-pending').hidden) {
        renderPending();
      }
    } catch (x) {
      if (!silent) note('Could not load registrations.', false);
    }
  }

  function renderPending() {
    const filtered = applyFilter(pendingRows);

    $('cnt-pending').textContent = filtered.length
      ? filtered.length + ' waiting'
      : (pendingRows.length ? '0 match' : 'All caught up');
    $('empty-pending').hidden = filtered.length > 0;
    $('rows-pending').replaceChildren();

    filtered.forEach(row => {
      const tr = document.createElement('tr');
      tr.dataset.id = row.id;
      
      const displaySubOrgs = formatSubOrgs(row.subOrgs);
      const fullSubOrgs = row.subOrgs || 'No Sub-Org';

      [row.name, row.year, row.section, row.course, displaySubOrgs, row.email].forEach((v, i) => {
        const td = document.createElement('td');
        if (i === 4) {
          td.innerHTML = v;
          td.title = fullSubOrgs;
        } else {
          td.textContent = v;
        }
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

    updateFilterStats(filtered.length, pendingRows.length);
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

  /* ===== Members list ===== */
  async function loadMembers() {
    $('rows-members').replaceChildren();
    $('cnt-members').textContent = 'Loading...';
    try {
      const r = await api('members', { token: T });
      if (expired(r)) return;
      if (!r.ok) { note(r.message, false); return; }

      currentMembers = r.rows;
      renderMembers();
    } catch (x) {
      note('Could not load members.', false);
    }
  }

  function renderMembers() {
    const filtered = applyFilter(currentMembers);

    $('cnt-members').textContent = filtered.length + (filtered.length === 1 ? ' member' : ' members');
    $('empty-members').hidden = filtered.length > 0;
    $('rows-members').replaceChildren();

    filtered.forEach(row => {
      const tr = document.createElement('tr');
      
      const displaySubOrgs = formatSubOrgs(row.subOrgs);
      const fullSubOrgs = row.subOrgs || 'No Sub-Org';

      [row.name, row.year, row.section, row.course, displaySubOrgs, row.email, row.approvedBy].forEach((v, i) => {
        const td = document.createElement('td');
        if (i === 4) {
          td.innerHTML = v;
          td.title = fullSubOrgs;
        } else {
          td.textContent = v;
        }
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

    updateFilterStats(filtered.length, currentMembers.length);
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

  /* ===== CSV download (respects current filter) ===== */
  $('dl-csv').onclick = () => {
    const rows = applyFilter(currentMembers);
    if (rows.length === 0) {
      note('No members to download for this filter.', false);
      return;
    }

    const headers = ['Timestamp', 'Full Name', 'Year Level', 'Section', 'Course', 'Sub-Orgs', 'Email', 'Approved By'];
    const csvRows = ['\uFEFF' + headers.join(',')];

    rows.forEach(m => {
      const esc = (val) => `"${String(val || '').replace(/"/g, '""')}"`;
      csvRows.push([
        esc(m.timestamp),
        esc(m.name),
        esc(m.year),
        esc(m.section),
        esc(m.course),
        esc(m.subOrgs || 'N/A'),
        esc(m.email),
        esc(m.approvedBy)
      ].join(','));
    });

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    let suffix = 'All_Members';
    if (currentFilter === 'none') suffix = 'No_SubOrg';
    else if (currentFilter !== 'all') suffix = currentFilter.replace(/\s+/g, '_');

    link.href = url;
    link.download = `ICSO_${suffix}_${new Date().toISOString().split('T')[0]}.csv`;
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    note(`CSV downloaded (${rows.length} row${rows.length === 1 ? '' : 's'}).`, true);
  };
}

if (document.getElementById('f')) initRegistration();
if (document.getElementById('lf')) initAdmin();