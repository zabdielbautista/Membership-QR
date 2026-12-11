const API_URL = 'https://script.google.com/macros/s/AKfycbxtjotfJCsCOmZL3AYBrpl-Fz_pYRsB17ZNzHQg3IPI1lvTw-QCPUJOlkerPK9fa7VCvg/exec';

let pollInterval = null;

async function api(action, data = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);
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
    if (isVerify) { vmsg.textContent = text; vgo.disabled = false; vgo.textContent = 'Verify & Register'; }
    else { msg.textContent = text; go.disabled = false; go.textContent = 'Submit registration'; }
  }

  const fill = (id, items) => items.forEach(v => document.getElementById(id).add(new Option(v, v)));

  fetch(API_URL + '?action=config').then(r => r.json()).then(c => {
    fill('year', c.years); fill('course', c.courses); course.add(new Option('Other', 'Other'));
  }).catch(() => fail('Could not load the form. Refresh the page.'));

  f.addEventListener('submit', async e => {
    e.preventDefault();
    msg.textContent = '';

    if (!f.checkValidity()) {
        const invalidField = f.querySelector(':invalid');
        if (invalidField) {
            const fieldName = invalidField.name || 'required field';
            msg.textContent = `Please fill out the ${fieldName} field correctly.`;
            invalidField.focus();
        } else { f.reportValidity(); }
        return;
    }

    const checkedSubOrgs = f.querySelectorAll('input[name="subOrgs"]:checked');
    if (checkedSubOrgs.length === 0) {
      msg.textContent = 'Select at least 1 or more sub-organization.';
      return;
    }

    go.disabled = true;
    go.textContent = 'Sending code...';
    const hp = f.querySelector('[name="hp_7f3k"]');
    if (hp) hp.value = '';

    savedFormData = Object.fromEntries(new FormData(f));
    if (savedFormData.course === 'Other') savedFormData.course = String(savedFormData.courseOther || '').trim();
    delete savedFormData.courseOther;
    savedFormData.subOrgs = Array.from(checkedSubOrgs).map(c => c.value);

    try {
      const r = await api('register', savedFormData);
      if (r.ok && r.needVerify) {
        document.getElementById('formwrap').hidden = true;
        document.getElementById('verifywrap').hidden = false;
        document.getElementById('v-email').textContent = r.email;
      } else { fail(r.message || 'Something went wrong.'); }
    } catch (x) {
      if (x.name === 'TypeError' || x.message.includes('Failed to fetch')) fail('⚠️ Connection blocked. Turn off Ad-Blocker.');
      else fail('Network error. Check your internet.');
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
      if (r.ok) { document.getElementById('verifywrap').hidden = true; document.getElementById('done').hidden = false; }
      else { fail(r.message || 'Something went wrong.', true); }
    } catch (x) { fail('Could not verify. Check connection.', true); }
  });
}

function initAdmin() {
  let T = '';
  let savedName = '';
  let seenIds = new Set();
  let currentMembers = [];
  let pendingRows = [];
  let currentFilter = 'all';
  let currentScope = 'all';
  let currentSearch = '';
  const PAGE_SIZE = 20;
  let currentPage = 1;
  let unreadCount = 0;

  const $ = id => document.getElementById(id);
  const notificationSound = new Audio('../sound/notification-sound-effect.mp3');
  
  document.body.addEventListener('click', function unlockAudio() {
      notificationSound.play().then(() => { notificationSound.pause(); notificationSound.currentTime = 0; document.body.removeEventListener('click', unlockAudio); }).catch(() => {});
  });

  const SUBORG_META = {
    'Algorithm Knights': { init: 'AK', color: '#a78bfa' },
    'Cybernet Rangers': { init: 'CR', color: '#42b6cd' },
    'Gigahurtz Builders': { init: 'GB', color: '#e33b2c' },
    'AI Mentors': { init: 'AM', color: '#f59e0b' }
  };

  const note = (t, good) => { $('dm').textContent = t; $('dm').style.color = good ? 'var(--ok)' : 'var(--bad)'; };

  function showToast(title, message) {
    const container = $('toast-container');
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerHTML = `<div class="toast-icon">🔔</div><div class="toast-content"><h4>${title}</h4><p>${message}</p></div>`;
    container.appendChild(toast);
    
    setTimeout(() => toast.classList.add('show'), 10);
    
    notificationSound.currentTime = 0;
    notificationSound.play().catch(e => console.log('Audio play prevented', e));
    
    setTimeout(() => { 
      toast.classList.remove('show'); 
      toast.classList.add('hide'); 
      setTimeout(() => toast.remove(), 400); 
    }, 5000);

    if (document.hidden) {
      unreadCount++;
      document.title = `(${unreadCount}) New Registration!`;
    }
  }

  function stopPolling() { if (pollInterval) clearInterval(pollInterval); pollInterval = null; }
  
  function startPolling() {
    stopPolling();
    pollInterval = setInterval(async () => { if (!$('dash').hidden) await loadPending(true); }, 10000);
    
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        document.title = 'Admin | ICSO Membership';
        unreadCount = 0;
        if (!$('dash').hidden) loadPending(true);
      }
    });
  }

  function signedOut(text) {
    T = ''; seenIds.clear(); stopPolling(); $('dash').hidden = true; $('login').hidden = false; $('login-wrap').hidden = false; $('2fa-wrap').hidden = true; $('lm').textContent = text || '';
  }
  function expired(r) { if (r.expired) { signedOut(r.message); return true; } return false; }

  // FILTER LOGIC
  function subOrgMatch(subOrgsStr, filter) {
    if (filter === 'all') return true;
    const parts = String(subOrgsStr || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
    if (filter === 'none') return parts.length === 0 || subOrgsStr.trim().toUpperCase() === 'N/A';
    return parts.includes(filter.toLowerCase());
  }

  function searchMatch(row, term, scope) {
    if (!term) return true;
    const t = term.toLowerCase();
    if (scope === 'all') {
      return ['name', 'email', 'section', 'course', 'subOrgs'].some(k => String(row[k] || '').toLowerCase().includes(t));
    } else if (scope === 'year') {
      return String(row.year || '').toLowerCase().includes(t);
    } else if (scope === 'section') {
      return String(row.section || '').toLowerCase().includes(t);
    } else if (scope === 'course') {
      return String(row.course || '').toLowerCase().includes(t);
    } else if (scope === 'date') {
      return String(row.timestamp || '').toLowerCase().includes(t);
    }
    return true;
  }

  function applyFilter(rows) {
    return rows.filter(r => subOrgMatch(r.subOrgs, currentFilter) && searchMatch(r, currentSearch, currentScope));
  }

  function formatSubOrgs(subOrgsStr) {
    const subs = String(subOrgsStr || '').split(',').map(s => s.trim()).filter(Boolean);
    if (subs.length === 0) return '<span style="color:var(--mute);">N/A</span>';
    return subs.map(s => {
      const meta = SUBORG_META[s] || { init: s.substring(0, 2).toUpperCase(), color: '#a4bbc5' };
      if (subs.length === 1) return `<span style="color: ${meta.color}; font-weight: 700; text-shadow: 0 0 8px ${meta.color}44;">${s}</span>`;
      else return `<span class="init-badge" style="background: ${meta.color}15; border: 1px solid ${meta.color}44; color: ${meta.color}; text-shadow: 0 0 8px ${meta.color}66;">${meta.init}</span>`;
    }).join(subs.length === 1 ? '' : ' ');
  }

  function updateFilterStats(shown, total) {
    const el = $('filter-stats'); 
    if(!el) return;
    if (currentFilter === 'all' && !currentSearch) el.hidden = true;
    else { el.hidden = false; el.innerHTML = `Showing <b>${shown}</b> of ${total}`; }
  }

  function updateDownloadLabel() {
    const btn = $('dl-csv');
    if (!btn) return;
    let label = currentFilter === 'none' ? 'No Sub-Org' : currentFilter;
    if(currentScope !== 'all' && currentSearch) label += ` & ${currentScope}`;
    btn.textContent = (currentFilter === 'all' && currentScope === 'all' && !currentSearch) ? 'Download All CSV' : `Download Filtered CSV`;
  }

  // LOGIN & AUTH
  $('lf').onsubmit = async e => {
    e.preventDefault(); $('lm').textContent = ''; $('si').disabled = true; $('si').textContent = 'Signing in...'; savedName = $('n').value.trim();
    try {
      const r = await api('login', { name: savedName, password: $('p').value });
      if (!r.ok) { $('lm').textContent = r.message; return; }
      if (r.need2FA) { $('login-wrap').hidden = true; $('2fa-wrap').hidden = false; }
    } catch (x) {
      if (x.name === 'TypeError' || x.message.includes('Failed to fetch')) $('lm').textContent = '⚠️ Connection blocked.';
      else $('lm').textContent = 'Could not sign in. Try again.';
    } finally { $('si').disabled = false; $('si').textContent = 'Sign in'; }
  };

  $('v2faf').onsubmit = async e => {
    e.preventDefault(); $('2fam').textContent = ''; $('v2fabtn').disabled = true; $('v2fabtn').textContent = 'Verifying...';
    try {
      const r = await api('verify2FA', { name: savedName, otp: $('otp').value });
      if (!r.ok) { $('2fam').textContent = r.message; return; }
      T = r.token; $('who').textContent = savedName; $('p').value = ''; $('login').hidden = true; $('dash').hidden = false; note('', true);
      switchTab('pending'); startPolling();
    } catch (x) { $('2fam').textContent = 'Could not verify. Try again.'; } finally { $('v2fabtn').disabled = false; $('v2fabtn').textContent = 'Verify & Enter'; }
  };

  $('backbtn').onclick = () => { $('2fa-wrap').hidden = true; $('login-wrap').hidden = false; $('otp').value = ''; $('2fam').textContent = ''; };
  $('tg').onclick = () => { const show = $('p').type === 'password'; $('p').type = show ? 'text' : 'password'; $('tg').textContent = show ? 'Hide' : 'Show'; $('tg').setAttribute('aria-pressed', show); };
  $('lo').onclick = () => { api('logout', { token: T }).catch(() => {}); signedOut(); };

  // TABS
  const VIEWS = ['walkin', 'pending', 'members'];
  VIEWS.forEach(n => { $('tab-' + n).onclick = () => switchTab(n); });
  $('rf').onclick = () => switchTab($('view-pending').hidden ? 'members' : 'pending');

  function switchTab(type) {
    note('', true);
    VIEWS.forEach(n => {
      $('tab-' + n).className = n === type ? 'sm primary' : 'sm ghost';
      $('view-' + n).hidden = n !== type;
    });
    $('filter-bar').hidden = $('rf').hidden = type === 'walkin';
    $('edit-popover').hidden = true;
    $('walkin-settings-pop').hidden = true;
    $('edit-settings-pop').hidden = true;
    if (type === 'pending') loadPending(false);
    else if (type === 'members') { currentPage = 1; loadMembers(); }
    updateDownloadLabel();
  }

  // FILTER DROPDOWNS
  document.querySelectorAll('#filter-pills .filter-pill').forEach(pill => {
    pill.onclick = () => {
      document.querySelectorAll('#filter-pills .filter-pill').forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      currentFilter = pill.dataset.filter;
      currentPage = 1;
      if (!$('view-pending').hidden) renderPending(); else renderMembers();
      updateDownloadLabel();
    };
  });

  const btnSubM = $('btn-suborg-mobile');
  const menuSub = $('menu-suborg');
  if(btnSubM && menuSub) {
    btnSubM.onclick = (e) => { e.stopPropagation(); menuSub.hidden = !menuSub.hidden; };
    document.querySelectorAll('#menu-suborg .menu-item').forEach(item => {
      item.onclick = () => {
        currentFilter = item.dataset.filter;
        $('suborg-mobile-label').textContent = item.textContent;
        $('suborg-mobile-dot').style.background = item.style.color || '#a4bbc5';
        menuSub.hidden = true;
        currentPage = 1;
        
        // HIGHLIGHT ACTIVE
        document.querySelectorAll('#menu-suborg .menu-item').forEach(i => i.classList.remove('active'));
        item.classList.add('active');

        if (!$('view-pending').hidden) renderPending(); else renderMembers();
        updateDownloadLabel();
      };
    });
  }

  const btnScope = $('btn-scope');
  const menuScope = $('menu-scope');
  if(btnScope && menuScope) {
    btnScope.onclick = (e) => { e.stopPropagation(); menuScope.hidden = !menuScope.hidden; };
    document.querySelectorAll('#menu-scope .menu-item').forEach(item => {
      item.onclick = () => {
        currentScope = item.dataset.scope;
        $('lbl-scope').textContent = item.textContent;
        menuScope.hidden = true;
        currentPage = 1;
        const placeholders = { all: 'Search by name, email, section, course…', year: 'Search year...', section: 'Search section...', course: 'Search course...', date: 'Search date (YYYY-MM-DD)...' };
        $('search-input').placeholder = placeholders[currentScope];
        
        // HIGHLIGHT ACTIVE
        document.querySelectorAll('#menu-scope .menu-item').forEach(i => i.classList.remove('active'));
        item.classList.add('active');

        if (!$('view-pending').hidden) renderPending(); else renderMembers();
        updateDownloadLabel();
      };
    });
  }

  // SETTINGS POPOVERS TOGGLE
  const btnWalkinSettings = $('walkin-settings-btn');
  const popWalkinSettings = $('walkin-settings-pop');
  const btnEditSettings = $('edit-settings-btn');
  const popEditSettings = $('edit-settings-pop');

  btnWalkinSettings.onclick = (e) => {
    e.stopPropagation();
    popWalkinSettings.hidden = !popWalkinSettings.hidden;
    popEditSettings.hidden = true;
  };

  btnEditSettings.onclick = (e) => {
    e.stopPropagation();
    popEditSettings.hidden = !popEditSettings.hidden;
    popWalkinSettings.hidden = true;
  };

  document.addEventListener('click', (e) => {
    if(menuSub && !menuSub.contains(e.target) && !btnSubM.contains(e.target)) menuSub.hidden = true;
    if(menuScope && !menuScope.contains(e.target) && !btnScope.contains(e.target)) menuScope.hidden = true;
    
    if(popWalkinSettings && !popWalkinSettings.contains(e.target) && !btnWalkinSettings.contains(e.target)) popWalkinSettings.hidden = true;
    if(popEditSettings && !popEditSettings.contains(e.target) && !btnEditSettings.contains(e.target)) popEditSettings.hidden = true;
    
    $('edit-popover').hidden = true;
  });

  $('search-input').oninput = e => {
    currentSearch = e.target.value.trim().toLowerCase();
    currentPage = 1;
    if (!$('view-pending').hidden) renderPending(); else renderMembers();
    updateDownloadLabel();
  };

  // WALK-IN TOGGLES
  $('walkin-req-email').onchange = e => {
    const req = e.target.checked;
    const emailInput = document.querySelector('#walkin-f input[name="email"]');
    const emailTag = emailInput.previousElementSibling;
    if (req) {
      emailInput.setAttribute('required', '');
      emailInput.placeholder = "name@gmail.com";
      emailTag.className = 'tag req';
      emailTag.textContent = 'Required';
    } else {
      emailInput.removeAttribute('required');
      emailInput.placeholder = "Optional";
      emailTag.className = 'tag';
      emailTag.textContent = 'Optional';
    }
  };

  $('walkin-req-suborg').onchange = e => {
    const req = e.target.checked;
    const legendTag = document.querySelector('#walkin-f .walkin-set:last-of-type legend .tag');
    if (req) {
      legendTag.className = 'tag req';
      legendTag.textContent = 'Required';
    } else {
      legendTag.className = 'tag';
      legendTag.textContent = 'Optional';
    }
  };

  // PENDING
  async function loadPending(silent = false) {
    if (!silent) { $('rows-pending').replaceChildren(); $('cnt-pending').textContent = 'Loading...'; }
    try {
      const r = await api('pending', { token: T });
      if (expired(r)) return;
      if (!r.ok) { if (!silent) note(r.message, false); return; }
      
      if (silent) {
        let hasNew = false;
        r.rows.forEach(row => { 
            if (!seenIds.has(row.id)) { 
                hasNew = true; 
                showToast('New Registration!', `${row.name} just submitted a form.`); 
            } 
        });
        if (!hasNew && $('rows-pending').children.length === applyFilter(r.rows).length) { 
            pendingRows = r.rows; 
            return; 
        }
      }
      
      r.rows.forEach(row => seenIds.add(row.id));
      pendingRows = r.rows;
      if (!$('view-pending').hidden) renderPending();
    } catch (x) { if (!silent) note('Could not load registrations.', false); }
  }

  $('walkin-f').onsubmit = async e => {
    e.preventDefault();
    const btn = $('wl-btn'); const msg = $('wl-msg');
    msg.textContent = ''; btn.disabled = true; btn.textContent = 'Adding...';

    const f = e.target;
    const subOrgs = Array.from(f.querySelectorAll('input[name="subOrgs"]:checked')).map(c => c.value);
    
    const reqEmail = $('walkin-req-email').checked;
    const reqSubOrg = $('walkin-req-suborg').checked;

    if (reqSubOrg && subOrgs.length === 0) {
      msg.textContent = 'Select at least 1 sub-org.'; 
      btn.disabled = false; btn.textContent = 'Add walk-in'; return;
    }

    const data = Object.fromEntries(new FormData(f));
    data.subOrgs = subOrgs;
    data.requireEmail = reqEmail;
    data.requireSubOrg = reqSubOrg;

    try {
      const r = await api('addWalkin', { token: T, ...data });
      if (expired(r)) return;
      
      if (r.ok) { 
        const keepEmailState = $('walkin-req-email').checked;
        const keepSubOrgState = $('walkin-req-suborg').checked;

        f.reset(); 

        $('walkin-req-email').checked = keepEmailState;
        $('walkin-req-email').dispatchEvent(new Event('change'));
        
        $('walkin-req-suborg').checked = keepSubOrgState;
        $('walkin-req-suborg').dispatchEvent(new Event('change'));

        note(`${data.firstName} ${data.lastName} added to Pending.`, true); 
        
        showToast('Walk-in Added', `${data.firstName} ${data.lastName} was added to Pending.`);

        loadPending(false); 
      }
      else msg.textContent = r.message;
    } catch (e) { msg.textContent = 'Connection error.'; }
    finally { btn.disabled = false; btn.textContent = 'Add walk-in'; }
  };

  function renderPending() {
    const filtered = applyFilter(pendingRows);
    $('cnt-pending').textContent = filtered.length ? filtered.length + ' waiting' : (pendingRows.length ? '0 match' : 'All caught up');
    $('empty-pending').hidden = filtered.length > 0;
    $('rows-pending').replaceChildren();

    filtered.forEach(row => {
      const tr = document.createElement('tr'); tr.dataset.id = row.id;
      const displaySubOrgs = formatSubOrgs(row.subOrgs); const fullSubOrgs = row.subOrgs || 'No Sub-Org';
      [row.name, row.year, row.section, row.course, displaySubOrgs, row.email || 'N/A'].forEach((v, i) => {
        const td = document.createElement('td');
        if (i === 4) { td.innerHTML = v; td.title = fullSubOrgs; } else { td.textContent = v; }
        tr.append(td);
      });
      const chk = document.createElement('input'); chk.type = 'checkbox';
      const ok = document.createElement('button'); ok.textContent = 'Approve'; ok.className = 'sm ok'; ok.disabled = true;
      const no = document.createElement('button'); no.textContent = 'Reject'; no.className = 'sm bad';
      chk.onchange = () => { ok.disabled = !chk.checked; };
      ok.onclick = () => actPending(tr, 'approve', row, chk.checked);
      no.onclick = () => { if (confirm('Reject ' + row.name + '?')) actPending(tr, 'reject', row, false); };
      const c1 = document.createElement('td'); const c2 = document.createElement('td');
      c1.append(chk); c2.append(ok, no); tr.append(c1, c2); $('rows-pending').append(tr);
    });
    updateFilterStats(filtered.length, pendingRows.length);
  }

  async function actPending(tr, action, row, merch) {
    tr.querySelectorAll('button,input').forEach(el => el.disabled = true);
    try {
      const res = await api(action, { token: T, id: row.id, merch });
      if (expired(res)) return;
      if (!res.ok) note(res.message, false);
      else if (action === 'reject') note(row.name + ' permanently deleted.', true);
      else if (res.emailSent) note(row.name + ' approved. Email sent.', true);
      else note(row.name + ' approved, but email failed.', false);
    } catch (x) { note('Connection error.', false); }
    loadPending(false);
  }

  // MEMBERS
  async function loadMembers() {
    $('rows-members').replaceChildren(); $('cnt-members').textContent = 'Loading...';
    try {
      const r = await api('members', { token: T });
      if (expired(r)) return;
      if (!r.ok) { note(r.message, false); return; }
      currentMembers = r.rows; renderMembers();
    } catch (x) { note('Could not load members.', false); }
  }

  function renderMembers() {
    const filtered = applyFilter(currentMembers);
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;
    const startIdx = (currentPage - 1) * PAGE_SIZE;
    const endIdx = Math.min(startIdx + PAGE_SIZE, filtered.length);
    const pageRows = filtered.slice(startIdx, endIdx);

    if (filtered.length === 0) $('cnt-members').textContent = '0 matching';
    else $('cnt-members').textContent = `${startIdx + 1}–${endIdx} of ${filtered.length}`;

    $('empty-members').hidden = filtered.length > 0;
    $('rows-members').replaceChildren();

    pageRows.forEach(row => {
      const tr = document.createElement('tr');
      const displaySubOrgs = formatSubOrgs(row.subOrgs); const fullSubOrgs = row.subOrgs || 'No Sub-Org';
      
      // Extract just the date from the timestamp for a cleaner look
      const dateStr = row.timestamp ? row.timestamp.split(' ')[0] : 'N/A';

      [row.name, row.year, row.section, row.course, displaySubOrgs, row.email || 'N/A', dateStr, row.approvedBy].forEach((v, i) => {
        const td = document.createElement('td');
        if (i === 4) { td.innerHTML = v; td.title = fullSubOrgs; } else { td.textContent = v; }
        tr.append(td);
      });
      const btnEdit = document.createElement('button');
      btnEdit.innerHTML = `Edit <svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2" style="margin-left:4px;"><path d="M6 9l6 6 6-6"/></svg>`;
      btnEdit.className = 'sm ghost';
      btnEdit.onclick = (e) => {
        e.stopPropagation();
        const pop = $('edit-popover');
        const rect = e.target.getBoundingClientRect();
        pop.style.top = (rect.bottom + 4) + 'px';
        pop.style.left = (rect.left - 100) + 'px'; 
        pop.hidden = false;

        $('pop-resend').onclick = () => { pop.hidden = true; actResend(btnEdit, row); };
        $('pop-change').onclick = () => { pop.hidden = true; openEditModal(row); };
      };
      const c = document.createElement('td'); c.append(btnEdit); tr.append(c); $('rows-members').append(tr);
    });

    renderPager(filtered.length, totalPages);
    updateFilterStats(filtered.length, currentMembers.length);
  }

  async function actResend(btn, row) {
    btn.disabled = true; btn.innerHTML = 'Sending...';
    try {
      const res = await api('resend', { token: T, id: row.id });
      if (expired(res)) return;
      if (res.ok && res.sent) note('Email resent to ' + row.name, true);
      else note('Failed to resend email. Email might be blank.', false);
    } catch (x) { note('Connection error.', false); }
    finally { btn.disabled = false; btn.innerHTML = `Edit <svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2" style="margin-left:4px;"><path d="M6 9l6 6 6-6"/></svg>`; }
  }

  // EDIT MODAL TOGGLES
  $('edit-req-email').onchange = e => {
    const req = e.target.checked;
    const emailInput = $('edit-email');
    const emailTag = emailInput.previousElementSibling;
    if (req) {
      emailInput.setAttribute('required', '');
      emailTag.className = 'tag req';
      emailTag.textContent = 'Required';
    } else {
      emailInput.removeAttribute('required');
      emailTag.className = 'tag';
      emailTag.textContent = 'Optional';
    }
  };

  $('edit-req-suborg').onchange = e => {
    const req = e.target.checked;
    const legendTag = document.querySelector('#edit-form .walkin-set legend .tag');
    if (req) {
      legendTag.className = 'tag req';
      legendTag.textContent = 'Required';
    } else {
      legendTag.className = 'tag';
      legendTag.textContent = 'Optional';
    }
  };

  function openEditModal(row) {
    $('edit-id').value = row.id;
    $('edit-name').value = row.name;
    $('edit-email').value = row.email || '';
    $('edit-year').value = row.year; 
    $('edit-section').value = row.section;
    $('edit-course').value = row.course;
    
    document.querySelectorAll('input[name="edit-suborg"]').forEach(cb => {
      cb.checked = String(row.subOrgs || '').toLowerCase().includes(cb.value.toLowerCase());
    });

    $('edit-req-email').checked = true;
    $('edit-req-email').dispatchEvent(new Event('change'));
    $('edit-req-suborg').checked = true;
    $('edit-req-suborg').dispatchEvent(new Event('change'));
    
    $('edit-modal').hidden = false;
  }

  $('edit-cancel').onclick = () => $('edit-modal').hidden = true;

  $('edit-form').onsubmit = async e => {
    e.preventDefault();
    const btn = $('edit-save'); btn.disabled = true; btn.textContent = 'Saving...';
    
    const subOrgs = Array.from(document.querySelectorAll('input[name="edit-suborg"]:checked')).map(cb => cb.value);
    const reqEmail = $('edit-req-email').checked;
    const reqSubOrg = $('edit-req-suborg').checked;

    if (reqSubOrg && subOrgs.length === 0) {
      alert('Select at least 1 sub-org.'); 
      btn.disabled = false; btn.textContent = 'Save Changes'; return;
    }

    const data = {
      id: $('edit-id').value,
      firstName: $('edit-name').value.split(' ')[0],
      lastName: $('edit-name').value.split(' ').slice(1).join(' '),
      email: $('edit-email').value,
      yearLevel: $('edit-year').value,
      section: $('edit-section').value,
      course: $('edit-course').value,
      subOrgs: subOrgs,
      requireEmail: reqEmail,
      requireSubOrg: reqSubOrg
    };

    try {
      const res = await api('editMember', { token: T, ...data });
      if (res.ok) { $('edit-modal').hidden = true; note('Member updated successfully.', true); loadMembers(); }
      else alert(res.message);
    } catch (x) { alert('Connection error.'); }
    finally { btn.disabled = false; btn.textContent = 'Save Changes'; }
  };

  // PAGINATION
  function buildPageList(cur, total) {
    if (total <= 7) { const out = []; for (let i = 1; i <= total; i++) out.push(i); return out; }
    const set = new Set([1, total]);
    for (let i = cur - 2; i <= cur + 2; i++) { if (i >= 1 && i <= total) set.add(i); }
    const sorted = Array.from(set).sort((a, b) => a - b); const out = []; let prev = 0;
    for (const p of sorted) { if (prev && p - prev > 1) out.push('…'); out.push(p); prev = p; }
    return out;
  }

  function renderPager(totalFiltered, totalPages) {
    const pager = $('pager-members');
    if (!pager) return;
    if (totalFiltered === 0) { pager.hidden = true; pager.replaceChildren(); return; }
    pager.hidden = false; pager.replaceChildren();

    const prev = document.createElement('button');
    prev.type = 'button'; prev.className = 'pager-arrow'; prev.setAttribute('aria-label', 'Previous page'); prev.disabled = currentPage <= 1;
    prev.innerHTML = '<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4L6 10l6 6"/><path d="M16 4L10 10l6 6" opacity=".5"/></svg>';
    prev.onclick = () => { if (currentPage > 1) { currentPage--; renderMembers(); } };
    pager.appendChild(prev);

    const pages = buildPageList(currentPage, totalPages);
    pages.forEach(p => {
      if (p === '…') { const ell = document.createElement('span'); ell.className = 'pager-ellipsis'; ell.textContent = '···'; pager.appendChild(ell); }
      else {
        const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'pager-btn' + (p === currentPage ? ' active' : ''); btn.textContent = String(p).padStart(2, '0'); btn.setAttribute('aria-label', 'Go to page ' + p); if (p === currentPage) btn.setAttribute('aria-current', 'page');
        btn.onclick = () => { currentPage = p; renderMembers(); }; pager.appendChild(btn);
      }
    });

    const next = document.createElement('button');
    next.type = 'button'; next.className = 'pager-arrow'; next.setAttribute('aria-label', 'Next page'); next.disabled = currentPage >= totalPages;
    next.innerHTML = '<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4l6 6-6 6"/><path d="M4 4l6 6-6 6" opacity=".5"/></svg>';
    next.onclick = () => { if (currentPage < totalPages) { currentPage++; renderMembers(); } };
    pager.appendChild(next);

    const jumpWrap = document.createElement('div'); jumpWrap.className = 'pager-jump';
    const jumpLabel = document.createElement('span'); jumpLabel.className = 'pager-jump-label'; jumpLabel.textContent = 'PAGE';
    const jumpInput = document.createElement('input'); jumpInput.type = 'text'; jumpInput.inputMode = 'numeric'; jumpInput.className = 'pager-jump-input'; jumpInput.placeholder = String(currentPage).padStart(2, '0'); jumpInput.maxLength = 5;
    jumpInput.addEventListener('input', () => { jumpInput.value = jumpInput.value.replace(/[^0-9]/g, ''); });
    const doJump = () => { const n = parseInt(jumpInput.value, 10); if (!isNaN(n)) { currentPage = Math.min(Math.max(1, n), totalPages); renderMembers(); } };
    jumpInput.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); doJump(); } });
    const goBtn = document.createElement('button'); goBtn.type = 'button'; goBtn.className = 'pager-jump-go'; goBtn.textContent = 'GO'; goBtn.onclick = doJump;
    jumpWrap.append(jumpLabel, jumpInput, goBtn); pager.appendChild(jumpWrap);

    const rail = document.createElement('div'); rail.className = 'pager-rail';
    const fill = document.createElement('div'); fill.className = 'pager-rail-fill'; fill.style.width = (totalPages <= 1 ? 100 : (currentPage / totalPages) * 100) + '%'; rail.appendChild(fill); pager.appendChild(rail);
  }

  // CSV
  $('dl-csv').onclick = () => {
    const rows = applyFilter(currentMembers);
    if (rows.length === 0) { note('No members to download for this filter.', false); return; }
    const headers = ['Timestamp', 'Full Name', 'Year Level', 'Section', 'Course', 'Sub-Orgs', 'Email', 'Approved By'];
    const csvRows = ['\uFEFF' + headers.join(',')];
    rows.forEach(m => {
      const esc = (val) => `"${String(val || '').replace(/"/g, '""')}"`;
      csvRows.push([esc(m.timestamp), esc(m.name), esc(m.year), esc(m.section), esc(m.course), esc(m.subOrgs || 'N/A'), esc(m.email), esc(m.approvedBy)].join(','));
    });
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob); const link = document.createElement('a');
    
    let suffix = currentFilter === 'none' ? 'No_SubOrg' : (currentFilter === 'all' ? 'All' : currentFilter.replace(/\s+/g, '_'));
    if (currentScope !== 'all' && currentSearch) suffix += `_${currentScope}_${currentSearch}`;
    else if (currentSearch) suffix += `_Search_${currentSearch}`;
    
    link.href = url; link.download = `ICSO_${suffix}_${new Date().toISOString().split('T')[0]}.csv`;
    link.style.visibility = 'hidden'; document.body.appendChild(link); link.click(); document.body.removeChild(link);
    note(`CSV downloaded (${rows.length} rows).`, true);
  };
}

if (document.getElementById('f')) initRegistration();
if (document.getElementById('lf')) initAdmin();