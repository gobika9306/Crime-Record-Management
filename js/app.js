// Restored snapshot of app.js (trimmed for brevity). Core app behavior: navigation, CRUD, local fallback.
(function(){
  try {
  const API_BASE = 'http://localhost:8080/api'; // adjust to your Java backend base URL
  let editingId = null;
  const LOCATION_SUGGESTIONS = [
    'Coimbatore','Karur','Dharapuram','Karaiyur, Dharapuram','Near Town Hall','Main St, City Center','Bus Stand','Railway Station','Opposite Hospital'
  ];

  // Role-based permission helpers (only Admin and Officer supported)
  function normalizeRoleString(raw) {
    if (!raw) return 'Officer';
    const r = String(raw || '').replace(/^ROLE_/, '').trim().toLowerCase(); // Normalize role string
    if (r === 'admin' || r === 'administrator') return 'Admin';
    // map any older/legacy 'user' role to 'Officer' and treat unknowns as 'Officer'
    if (r === 'officer' || r === 'user' || r === 'staff') return 'Officer';
    return 'Officer';
  }

  window.getCurrentRole = function() {
    const raw = localStorage.getItem('crm_user_role');
    const norm = normalizeRoleString(raw);
    try { localStorage.setItem('crm_user_role', norm); } catch (e) {}
    return norm;
  };

  window.hasPermission = function(permission) {
    const role = window.getCurrentRole();
    const permissions = {
      'Admin': ['createUser', 'editUser', 'deleteUser', 'createCase', 'editCase', 'deleteCase', 'viewAllRecords', 'viewAudit'],
      'Officer': ['createCase', 'editCase', 'deleteCase', 'viewAllRecords', 'createCrime', 'editCrime']
    };
    return permissions[role] && permissions[role].includes(permission);
  };

  window.isAdmin = function() { return window.getCurrentRole() === 'Admin'; };
  window.isOfficer = function() { return window.getCurrentRole() === 'Officer'; };

  // Helper: safe fetch to server; returns parsed JSON or throws
  async function serverFetch(path, method = 'GET', body) {
    const url = `${API_BASE}${path}`;
    const opts = { method, headers: { 'Content-Type': 'application/json' }, credentials: 'include' }; // Fetch options
    if (body) opts.body = JSON.stringify(body);
    const res = await fetch(url, opts);
    if (!res.ok) throw new Error(`Server returned ${res.status}`);
    if (res.status === 204) return null;
    return await res.json();
  }

  // Global navigation helper exposed to pages: prefer history, then same-origin referrer, then dashboard fallback
  window.goBack = function() {
    try {
      if (window.history && window.history.length > 1) { window.history.back(); return; }
      if (document.referrer) {
        try {
          const r = new URL(document.referrer);
          if (r.origin === location.origin) { window.location.href = document.referrer; return; }
        } catch (e) {
          // if URL parsing fails, still try to navigate to referrer
          window.location.href = document.referrer; return;
        }
      }
    } catch (e) { console.warn('goBack helper error', e); }
    // last resort
    window.location.href = 'dashboard.html';
  };

  // Global forward helper: navigate to the Case Management module (cases list)
  window.goNext = function() {
    try {
      // Direct navigation to case management list
      window.location.href = 'cases.html';
    } catch (e) {
      console.warn('goNext helper failed', e);
      // fallback to dashboard
      window.location.href = 'dashboard.html';
    }
  };

  // Helper to navigate to the cases page with a status filter
  window.goToCasesWithFilter = function(status) {
    try {
      if (!status) { window.location.href = 'cases.html'; return; }
      const url = 'cases.html?status=' + encodeURIComponent(status);
      window.location.href = url;
    } catch (e) {
      console.warn('goToCasesWithFilter failed', e);
      window.location.href = 'cases.html';
    }
  };

  // Guarded navigation: only navigate to cases for a status when there are saved cases
  window.guardedGoToCasesWithFilter = function(status) {
    try {
      if (!status) { window.location.href = 'cases.html'; return; }
      // load counts from local storage (mirror logic used in renderDashboard)
      let cases = JSON.parse(localStorage.getItem('crm_cases') || '[]') || [];
      if ((!cases || !cases.length) && (JSON.parse(localStorage.getItem('crm_crimes') || '[]') || []).length) {
        // when crm_cases is empty, crm_crimes are treated as Open cases
        cases = (JSON.parse(localStorage.getItem('crm_crimes') || '[]') || []).map((c, i) => ({ status: 'Open' }));
      }
      const statusCounts = (cases || []).reduce((acc, c) => { const s = (c.status || 'Open'); acc[s] = (acc[s]||0)+1; return acc; }, {});
      const cnt = statusCounts[status] || statusCounts[(status||'').toLowerCase()] || 0;
      if (cnt > 0) {
        window.goToCasesWithFilter(status);
        return;
      }
      // friendly transient feedback when none exist
      try {
        const msg = `No saved cases with status "${status}"`;
        const container = document.querySelector('main.container') || document.body;
        const alertEl = document.createElement('div');
        alertEl.className = 'alert alert-info alert-dismissible fade show';
        alertEl.style.position = 'fixed';
        alertEl.style.left = '50%';
        alertEl.style.transform = 'translateX(-50%)';
        alertEl.style.top = '84px';
        alertEl.style.zIndex = 1200;
        alertEl.style.minWidth = '240px';
        alertEl.textContent = msg;
        const close = document.createElement('button');
        close.type = 'button'; close.className = 'btn-close'; close.setAttribute('aria-label', 'Close');
        close.style.marginLeft = '8px';
        close.addEventListener('click', () => { try { alertEl.remove(); } catch(e){} });
        alertEl.appendChild(close);
        container.appendChild(alertEl);
        setTimeout(() => { try { alertEl.remove(); } catch(e){} }, 3500);
      } catch (e) {
        alert('No saved cases with status "' + status + '"');
      }
    } catch (e) {
      console.warn('guardedGoToCasesWithFilter failed', e);
      // fallback to direct navigation
      window.goToCasesWithFilter(status);
    }
  };

  // Add a small Back button to the navbar for easier navigation between pages.
  // Shows when there is history or a referrer and not on login/index pages.
  function addBackButton() {
    try {
      const page = (window.location.pathname || '').split('/').pop();
      if (!page) return;
      // don't show on login or landing page
      if (page === 'login.html' || page === 'index.html') return;
      // if there's no back history and no referrer, skip
      if ((window.history.length || 0) <= 1 && !document.referrer) return;
      const nav = document.querySelector('.navbar .container-fluid');
      if (!nav) return;
      if (nav.querySelector('.btn-back')) return; // already injected
      const btn = document.createElement('button');
      btn.type = 'button';
      // mark with .btn-back so we can detect injected buttons and avoid duplicates
      btn.className = 'btn btn-outline-light btn-sm btn-back';
      btn.innerHTML = '&#8592;&nbsp;Back';
      btn.setAttribute('aria-label', 'Go back');
      btn.addEventListener('click', () => {
        // delegate to the global helper when available
        try { if (typeof window.goBack === 'function') { window.goBack(); return; } } catch(e){}
        // Prefer referrer if same-origin and available
        try {
          if (document.referrer) {
            const r = new URL(document.referrer);
            if (r.origin === location.origin) { window.location.href = document.referrer; return; }
          }
        } catch (e) { /* ignore */ }
        // fallback to history.back()
        window.history.back();
      });
      const brand = nav.querySelector('.navbar-brand');
      if (brand) nav.insertBefore(btn, brand);
      else nav.prepend(btn);
    } catch (e) { console.warn('addBackButton error', e); }
  }

  // local fallback storage helpers
  function loadLocal() { return JSON.parse(localStorage.getItem('crm_crimes') || '[]'); }
  function saveLocal(arr) { localStorage.setItem('crm_crimes', JSON.stringify(arr)); }
  function saveToLocal(record) {
    const arr = loadLocal();
    const idx = arr.findIndex(r => r.id == record.id);
    if (idx >= 0) arr[idx] = record; else arr.unshift(record);
    saveLocal(arr);
  }
  function deleteFromLocal(id) { const arr = loadLocal().filter(r => r.id != id); saveLocal(arr); }

  // Validation helpers
  function setInvalid(el, msg) {
    if (!el) return;
    el.classList.add('is-invalid');
    // look for common inline feedback containers
    const fb = el.parentElement.querySelector('.invalid-feedback, .form-text.text-danger, .error-text');
    if (fb) {
      fb.textContent = msg;
      fb.classList.remove('d-none');
    } else {
      // fallback to a browser alert if no inline spot
      console.warn('Validation:', msg);
    }
  }
  function clearValidation(form) {
    Array.from((form || document).querySelectorAll('.is-invalid')).forEach(e => e.classList.remove('is-invalid'));
    Array.from((form || document).querySelectorAll('.invalid-feedback, .form-text.text-danger, .error-text')).forEach(f => {
      f.textContent = '';
      f.classList.add('d-none');
    });
  }

  // Exposed login/logout (kept demo behavior)
  window.loginUser = function loginUser(e) {
    e.preventDefault();
    // clear previous inline validation and add diagnostic logs to help debugging when login fails
    try { clearValidation(document.getElementById('loginForm')); } catch(e){}
    const username = document.getElementById('username')?.value.trim() || '';
    const password = document.getElementById('password')?.value || '';
    const role = document.getElementById('role')?.value || 'Officer';
    console.debug('loginUser invoked', { username: username, pwLength: (password||'').length, role: role });
    // Minimal client-side checks: require username and password (allow any password for dev)
    if (!username) { setInvalid(document.getElementById('username'), 'Enter username'); return; }
    if (!password) { setInvalid(document.getElementById('password'), 'Enter a password'); return; }

    // Attempt server login first
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ username: username, password: password })
        });
        if (res.status === 200) {
          const data = await res.json();
          // Set client-side flags after server confirms login
          localStorage.setItem('crm_loggedIn', 'true');
          localStorage.setItem('crm_user', data.username || username);
          // normalize roles (server returns comma-separated string)
          try {
            const rawRoles = (data.roles || 'ROLE_OFFICER');
            const first = String(rawRoles).replace(/^ROLE_/, '').split(',')[0] || 'Officer';
            const norm = normalizeRoleString(first);
            localStorage.setItem('crm_user_role', norm);
          } catch (e) { localStorage.setItem('crm_user_role', 'Officer'); }
          try { localStorage.setItem('wizard_step', '0'); } catch(e) {}
          window.location.href = 'dashboard.html';
          return;
        }
        if (res.status === 423) {
          const err = await res.json();
          setInvalid(document.getElementById('password'), 'Account locked until ' + (err && err.until ? err.until : 'unknown'));
          return;
        }
        if (res.status === 401) {
          // show server-provided message if available
          try {
            const err = await res.json();
            const msg = err && err.message ? err.message : 'Invalid username or password';
            setInvalid(document.getElementById('password'), msg);
          } catch(e) { setInvalid(document.getElementById('password'), 'Invalid username or password'); }
          return;
        }
        // Treat 5xx as server error and fall through to fallback
        if (res.status >= 500) {
          throw new Error('Server error: ' + res.status);
        }
      } catch (err) {
        // network/server unreachable -> fallback to demo local login
        console.warn('Server login failed (network or server error), falling back to local demo login', err);
        // provide clearer feedback in-page
        const pwEl = document.getElementById('password');
        setInvalid(pwEl, 'Server unreachable — using local demo fallback');
        // Developer/demo shortcuts: allow quick local sign-in for testing
        try {
          // If user used known dev creds, give Admin access
          if ((username === 'admin' && (password === 'Admin1234' || password === 'admin')) || (username === 'dev' && password === 'dev')) {
            localStorage.setItem('crm_loggedIn', 'true');
            localStorage.setItem('crm_user', username);
            localStorage.setItem('crm_user_role', 'Admin');
            window.location.href = 'dashboard.html';
            return;
          }
          // otherwise perform normal local fallback: accept provided username and chosen role
          localStorage.setItem('crm_loggedIn', 'true');
          localStorage.setItem('crm_user', username || 'localuser');
          try { localStorage.setItem('crm_user_role', normalizeRoleString(role)); } catch(e) { localStorage.setItem('crm_user_role', 'Officer'); }
          try { localStorage.setItem('wizard_step', '0'); } catch(e) {}
          window.location.href = 'dashboard.html';
        } catch (e2) {
          console.error('loginUser: failed to set login or redirect', e2);
          alert('Login failed due to a browser error. Check console for details.');
        }
      }
    })();
  };

  window.logout = function logout() {
    (async () => {
      try {
        await fetch(`${API_BASE}/auth/logout`, { method: 'POST', credentials: 'include' });
      } catch (e) { /* ignore network errors */ }
      localStorage.removeItem('crm_loggedIn');
      localStorage.removeItem('crm_user');
      localStorage.removeItem('crm_user_role');
      window.location.href = 'login.html';
    })();
  };

  // Create or update record (tries server, falls back to local)
  async function createRecord(record) {
    try {
      const saved = await serverFetch('/crimes', 'POST', record);
      const toSave = saved || record;
      // ensure local copy mirrors server
      saveToLocal(toSave);
      return toSave;
    } catch (err) {
      // fallback to local
      saveToLocal(record);
      return record;
    }
  }
  async function updateRecord(id, record) {
    try {
      const saved = await serverFetch(`/crimes/${id}`, 'PUT', record);
      const toSave = saved || record;
      saveToLocal(toSave);
      return toSave;
    } catch (err) {
      saveToLocal(record);
      return record;
    }
  }
  async function removeRecord(id) {
    try {
      await serverFetch(`/crimes/${id}`, 'DELETE');
      // if server deleted, also remove local copy if present
      deleteFromLocal(id);
    } catch (err) {
      // fallback to local delete
      deleteFromLocal(id);
    }
  }

  // submit handler (async to allow server calls)
  window.submitCrime = async function submitCrime(e) {
    e.preventDefault();
    const form = document.getElementById('crimeForm');
    clearValidation(form);

    const id = document.getElementById('crimeId').value || null;
    const date = document.getElementById('crimeDate').value;
  const time = document.getElementById('crimeTime').value.trim();
  const crimeType = document.getElementById('crimeType') ? document.getElementById('crimeType').value.trim() : '';
    const location = document.getElementById('crimeLocation').value.trim();
    const desc = document.getElementById('crimeDesc').value.trim();
    // collect victims from dynamic blocks
    const victimBlocks = Array.from(document.querySelectorAll('.victim-block'));
    const victims = victimBlocks.map(block => ({
      name: (block.querySelector('.victim-name')?.value || '').trim(),
      age: block.querySelector('.victim-age')?.value || null,
      gender: block.querySelector('.victim-gender')?.value || null,
      contact: (block.querySelector('.victim-contact')?.value || '').trim()
    })).filter(v => v.name || v.contact || v.age || v.gender);

    // collect witnesses from dynamic blocks (optional)
    const witnessBlocks = Array.from(document.querySelectorAll('.witness-block'));
    const witnesses = witnessBlocks.map(block => ({
      name: (block.querySelector('.witness-name')?.value || '').trim(),
      contact: (block.querySelector('.witness-contact')?.value || '').trim(),
      statement: (block.querySelector('.witness-statement')?.value || '').trim()
    })).filter(w => w.name || w.contact || w.statement);

    let hasError = false;
    if (!date) { setInvalid(document.getElementById('crimeDate'), 'Please select a date'); hasError = true; }
    if (!time) { setInvalid(document.getElementById('crimeTime'), 'Please select a time'); hasError = true; }
    if (!crimeType) { setInvalid(document.getElementById('crimeType'), 'Please select a crime type'); hasError = true; }
    if (!location) { setInvalid(document.getElementById('crimeLocation'), 'Please enter a location'); hasError = true; }
    if (!victims.length) { setInvalid(document.querySelector('.victim-name'), 'At least one victim is required'); hasError = true; }
    if (hasError) return;

    const evidence = window.pendingEvidence || [];

    // Read coordinates from map picker if present
    const lat = document.getElementById('crimeLat')?.value;
    const lon = document.getElementById('crimeLon')?.value;

    const record = {
      id: id || String(Date.now()),
      date, time, type: crimeType || null, location, desc,
      // if exactly one victim, keep older single-object shape for compatibility
      victim: Array.isArray(victims) && victims.length === 1 ? victims[0] : victims,
      // optional witnesses array
      witnesses: witnesses.length ? witnesses : undefined,
      evidence: evidence.slice(),
      createdBy: localStorage.getItem('crm_user') || 'unknown'
    };

    // Add coordinates if set
    if (lat && lon) {
      record.lat = parseFloat(lat);
      record.lon = parseFloat(lon);
    }

    if (id) {
      await updateRecord(id, record);
    } else {
      await createRecord(record);
    }

    // persist recent locations (keep last 10 unique)
    try {
      const loc = (record.location || '').trim();
      if (loc) {
        const key = 'crm_recent_locations';
        const arr = JSON.parse(localStorage.getItem(key) || '[]');
        // remove existing
        const clean = arr.filter(x => String(x).toLowerCase() !== String(loc).toLowerCase());
        clean.unshift(loc);
        const trimmed = clean.slice(0,10);
        localStorage.setItem(key, JSON.stringify(trimmed));
        // update datalist if present
        try { const dl = document.getElementById('locationSuggestions'); if (dl) { if (![...dl.options].some(o => o.value === loc)) { const opt = document.createElement('option'); opt.value = loc; dl.appendChild(opt); } } } catch(e){}
      }
    } catch(e) {}

    // reset form and editing state
    form.reset();
    editingId = null; document.getElementById('crimeId').value = '';
    // if flatpickr instance exists, clear it
    if (window.crimeTimePicker) window.crimeTimePicker.clear();
    // clear evidence staging and preview
    window.pendingEvidence = [];
    const evInput = document.getElementById('crimeEvidence'); if (evInput) evInput.value = '';
    const preview = document.getElementById('evidencePreview'); if (preview) preview.innerHTML = '';
    // reset victims to one empty block
    populateVictims(null);
    populateWitnesses(null);
    updateCrimeSidebar();
    renderCrimes();
    // If user is on the standalone crime page, navigate to the records list so saved record is visible
    try {
      const loc = window.location.pathname || window.location.href;
      if (loc.endsWith('/crime.html') || loc.endsWith('\\crime.html') || loc.indexOf('crime.html') !== -1 && loc.indexOf('wizard.html') === -1) {
        window.location.href = 'records.html';
      }
    } catch(e) {}
  };

  // Edit and delete actions
  window.editCrime = function editCrime(id) {
    const formExists = !!document.getElementById('crimeForm');
    const arr = loadLocal();
    const rec = arr.find(r => String(r.id) === String(id));
    if (!rec) {
      // try fetching from server (best effort)
      serverFetch(`/crimes/${id}`).then(srv => {
        if (formExists) populateForm(srv);
        else window.location.href = 'crime.html?edit=' + encodeURIComponent(id);
      }).catch(() => alert('Record not found locally'));
      return;
    }
    if (formExists) {
      populateForm(rec);
    } else {
      // navigate to crime page with edit param so it can load and populate
      window.location.href = 'crime.html?edit=' + encodeURIComponent(id);
    }
  };

  function populateForm(rec) {
    editingId = rec.id;
    document.getElementById('crimeId').value = rec.id;
    document.getElementById('crimeDate').value = rec.date || '';
    document.getElementById('crimeType').value = rec.type || '';
    document.getElementById('crimeLocation').value = rec.location || '';
  try { if (document.getElementById('crimeLat')) document.getElementById('crimeLat').value = rec.lat || ''; } catch(e){}
  try { if (document.getElementById('crimeLon')) document.getElementById('crimeLon').value = rec.lon || ''; } catch(e){}
    document.getElementById('crimeDesc').value = rec.desc || '';
    // populate dynamic victims (support both single object and array shapes)
    populateVictims(rec.victim);
    // populate dynamic witnesses if present
    try { if (rec.witnesses) populateWitnesses(rec.witnesses); else populateWitnesses(null); } catch(e) {}
    // set time via flatpickr if available, else set value
    if (window.crimeTimePicker) {
      try { window.crimeTimePicker.setDate(rec.time, true, 'h:i K'); } catch (e) { document.getElementById('crimeTime').value = rec.time; }
    } else {
      document.getElementById('crimeTime').value = rec.time || '';
    }
    // load evidence previews/staging so edit preserves attachments
    window.pendingEvidence = Array.isArray(rec.evidence) ? rec.evidence.slice() : [];
    renderEvidencePreviews(window.pendingEvidence || []);
    // show map marker if coordinates present on crime pin map
    try {
      if (rec.lat && rec.lon && window.crimePinMap) {
        const lat = parseFloat(rec.lat);
        const lon = parseFloat(rec.lon);
        window.crimePinMap.setView([lat, lon], 15);
        if (window.crimePinMarker) window.crimePinMap.removeLayer(window.crimePinMarker);
        window.crimePinMarker = L.marker([lat, lon]).addTo(window.crimePinMap);
        document.getElementById('pinCoords').textContent = `Lat: ${lat.toFixed(5)}, Lon: ${lon.toFixed(5)}`;
      }
    } catch (e) { console.warn('Map marker update failed', e); }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  window.deleteCrime = async function deleteCrime(id) {
    if (!confirm('Delete this record?')) return;
    await removeRecord(id);
    renderCrimes();
  };

  // Render list with edit/delete buttons
  window.renderCrimes = function renderCrimes() {
    const container = document.getElementById('crimesList');
      if (!container) return;
      let crimes = loadLocal();
      if (!crimes || !crimes.length) {
        container.innerHTML = '<p class="text-muted">No cases yet.</p>';
        return;
      }
      // support a query param ?q=... to focus/search records when navigating from dashboard
      let q = (document.getElementById('crimeSearch')?.value || '').toLowerCase().trim();
      try { const params = new URLSearchParams(window.location.search); const qp = params.get('q'); if (qp && !q) q = qp.toLowerCase().trim(); } catch(e) {}
      const filteredCrimes = q ? crimes.filter(c => {
        const hay = [c.type, c.location, c.desc, c.date, c.time, c.id].filter(Boolean).join(' ').toLowerCase();
        if (hay.includes(q)) return true;
        if (c.victim) {
          if (Array.isArray(c.victim)) {
            if (c.victim.some(v => (v.name||'').toLowerCase().includes(q))) return true;
          } else if ((c.victim.name||'').toLowerCase().includes(q)) return true;
        }
        return false;
      }) : crimes;
          const html = (filteredCrimes || []).map(c => {
        return `
          <div class="crime-item mb-3 p-3 border rounded bg-white">
            <div class="d-flex justify-content-between align-items-start">
              <div>
                <strong>${escapeHtml(c.type ? c.type + ' — ' + c.location : c.location)}</strong>
                <div class="small text-muted">${escapeHtml(c.date)} · ${escapeHtml(c.time)} ${renderStatusBadge(c.status || '')}</div>
              </div>
              <div>
                <button class="btn btn-sm btn-outline-primary me-2" onclick="editCrime('${c.id}')">Edit</button>
                <button class="btn btn-sm btn-outline-danger" onclick="deleteCrime('${c.id}')">Delete</button>
              </div>
            </div>
            <div class="mt-2">
              ${Array.isArray(c.victim) ? (`<div><strong>Victims:</strong></div>` + c.victim.map(v=>`<div class="small">${escapeHtml(v.name||'')} ${v.age? '('+escapeHtml(v.age)+')':''} ${v.gender? '- '+escapeHtml(v.gender):''} ${v.contact? '<br><span class="small">Contact: '+escapeHtml(v.contact)+'</span>':''}</div>`).join('')) : (`<div><strong>Victim:</strong> ${escapeHtml(c.victim?.name || '')} ${c.victim?.age ? '('+escapeHtml(c.victim.age)+')' : ''} ${c.victim?.gender ? '- '+escapeHtml(c.victim.gender) : ''}</div>${c.victim?.contact ? '<div class="small">Contact: '+escapeHtml(c.victim.contact)+'</div>' : ''}`)}
            </div>
            <div class="crime-meta mt-2">${escapeHtml(c.desc || '')}<br>Reported by: ${escapeHtml(c.createdBy)}</div>
            ${generateEvidenceHtml(c.evidence)}
            ${generateWitnessesHtml(c.witnesses || c.witness || [])}
          </div>
        `;
      }).join('');
      container.innerHTML = html;
  };

  // Simple location autocomplete/typeahead (basic, no external deps)
  function setupLocationAutocomplete() {
    const input = document.getElementById('crimeLocation');
    if (!input) return;
    // create dropdown container
    let container = document.getElementById('loc-suggestions');
    if (!container) {
      container = document.createElement('div');
      container.id = 'loc-suggestions';
      container.style.position = 'absolute';
      container.style.zIndex = 2000;
      container.style.background = '#fff';
      container.style.border = '1px solid rgba(0,0,0,0.08)';
      container.style.borderRadius = '4px';
      container.style.boxShadow = '0 6px 18px rgba(0,0,0,0.06)';
      container.style.maxHeight = '200px';
      container.style.overflow = 'auto';
      container.style.display = 'none';
      document.body.appendChild(container);
    }

    function position() {
      const rect = input.getBoundingClientRect();
      container.style.left = rect.left + 'px';
      container.style.top = rect.bottom + window.scrollY + 'px';
      container.style.width = rect.width + 'px';
    }

    function showMatches() {
      selectedIndex = -1;
      const q = input.value.trim().toLowerCase();
      if (!q) { container.style.display = 'none'; return; }
      const matches = LOCATION_SUGGESTIONS.filter(s => s.toLowerCase().includes(q));
      // include recent locations from localStorage
      try {
        const recent = JSON.parse(localStorage.getItem('crm_recent_locations') || '[]');
        for (const r of recent) if (r && !matches.includes(r)) matches.push(r);
      } catch(e) {}
      if (!matches.length) { container.style.display = 'none'; return; }
      container.innerHTML = matches.map(m => `<div class="loc-item" style="padding:8px 10px;cursor:pointer">${escapeHtml(m)}</div>`).join('');
      Array.from(container.querySelectorAll('.loc-item')).forEach(el => {
        el.addEventListener('click', () => {
          input.value = el.textContent;
          container.style.display = 'none';
          input.focus();
          // when user clicks a suggestion, geocode and pan to it
          try { if (input.value && input.value.trim()) window.geocodeAndPan(input.value.trim()); } catch(e) { console.warn('geocode on click failed', e); }
        });
      });
      position();
      container.style.display = 'block';
    }

    input.addEventListener('input', showMatches);
    input.addEventListener('focus', showMatches);
    // keyboard navigation for suggestions
    let selectedIndex = -1;
    function highlight(idx) {
      const items = Array.from(container.querySelectorAll('.loc-item'));
      items.forEach((it, i) => {
        if (i === idx) {
          it.style.background = '#0d6efd'; it.style.color = '#fff';
        } else { it.style.background = ''; it.style.color = ''; }
      });
      selectedIndex = idx;
    }
    input.addEventListener('keydown', (ev) => {
      const items = Array.from(container.querySelectorAll('.loc-item'));
      if (ev.key === 'Enter') {
        // Always prevent form submit when Enter is pressed in the location input.
        ev.preventDefault();
        // If a suggestion is highlighted, choose it; otherwise geocode the input value.
        if (selectedIndex >= 0 && items[selectedIndex]) {
          input.value = items[selectedIndex].textContent;
          container.style.display = 'none';
          input.focus();
          try { window.geocodeAndPan(input.value.trim()); } catch(e) { console.warn('geocode on suggestion selection failed', e); }
          return;
        }
        const q = input.value.trim();
        if (q) {
          try { window.geocodeAndPan(q); } catch(e) { console.warn('geocodeAndPan not available', e); }
        }
        return;
      }
      if (!items.length) return;
      if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        const next = (selectedIndex + 1) % items.length;
        highlight(next);
        items[next].scrollIntoView({ block: 'nearest' });
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        const prev = (selectedIndex - 1 + items.length) % items.length;
        highlight(prev);
        items[prev].scrollIntoView({ block: 'nearest' });
      } else if (ev.key === 'Enter') {
        // handled above
      } else if (ev.key === 'Escape') {
        container.style.display = 'none';
      }
    });
    window.addEventListener('resize', position);
    document.addEventListener('click', (e) => {
      if (!container.contains(e.target) && e.target !== input) container.style.display = 'none';
    });

    // also populate datalist if present so native suggestions are enhanced
    try {
      const dl = document.getElementById('locationSuggestions');
      if (dl) {
        const existing = new Set(Array.from(dl.options || []).map(o => o.value));
        LOCATION_SUGGESTIONS.forEach(s => { if (!existing.has(s)) { const opt = document.createElement('option'); opt.value = s; dl.appendChild(opt); existing.add(s); } });
      }
    } catch(e) {}

    // try to add a "near me" suggestion using Geolocation (best-effort)
    try {
      if (navigator && navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(pos => {
          const label = `Near me (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`;
          if (!LOCATION_SUGGESTIONS.includes(label)) LOCATION_SUGGESTIONS.unshift(label);
          const dl = document.getElementById('locationSuggestions');
          if (dl && !Array.from(dl.options || []).some(o => o.value === label)) {
            const opt = document.createElement('option'); opt.value = label; dl.appendChild(opt);
          }
        }, () => {/* ignore geolocation errors */}, { timeout: 3000 });
      }
    } catch(e) {}
  }

  // Map helpers were removed during revert; any map-related behavior is intentionally disabled.

  // Lookup a crime by id from local storage and optionally populate case fields
  function lookupCrimeById(id) {
    if (!id) return null;
    const arr = loadLocal();
    const found = arr.find(r => String(r.id) === String(id) || (r.id && r.id.toLowerCase && r.id.toLowerCase() === String(id).toLowerCase()));
    return found || null;
  }

  // Evidence upload handling: read files on selection into a staging array and show previews
  function readFileAsDataURL(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(file);
    });
  }

  function renderEvidencePreviews(evidenceArray) {
    const preview = document.getElementById('evidencePreview');
    if (!preview) return;
    preview.innerHTML = '';
    if (!Array.isArray(evidenceArray) || !evidenceArray.length) return;
    evidenceArray.forEach((ev, idx) => {
      const wrap = document.createElement('div');
      wrap.className = 'evidence-item border p-1 rounded bg-white';
      wrap.style.maxWidth = '140px';
      wrap.style.minWidth = '80px';
      wrap.style.textAlign = 'center';
      wrap.style.overflow = 'hidden';
      if (ev.type && ev.type.startsWith('image/') && ev.dataUrl) {
        const img = document.createElement('img');
        img.src = ev.dataUrl;
        img.style.width = '120px';
        img.style.height = '80px';
        img.style.objectFit = 'cover';
        wrap.appendChild(img);
      } else if (ev.type && ev.type.startsWith('audio/') && ev.dataUrl) {
        const audio = document.createElement('audio');
        audio.controls = true;
        audio.src = ev.dataUrl;
        audio.style.width = '120px';
        wrap.appendChild(audio);
      } else if (ev.dataUrl) {
        const icon = document.createElement('div');
        icon.style.padding = '10px 6px';
        icon.innerHTML = '<svg width="36" height="36" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6z" stroke="#555" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/></svg>';
        wrap.appendChild(icon);
      }
      const name = document.createElement('div');
      name.className = 'small text-truncate';
      name.style.maxWidth = '120px';
      name.textContent = ev.name || ev.filename || 'file';
      wrap.appendChild(name);
      // download link
      if (ev.dataUrl) {
        const a = document.createElement('a');
        a.href = ev.dataUrl;
        a.download = ev.name || ('evidence-' + idx);
        a.className = 'd-block small mt-1 text-primary';
        a.textContent = 'Download';
        wrap.appendChild(a);
      }
      // remove button for staged evidence
      const rem = document.createElement('button');
      rem.type = 'button';
      rem.className = 'btn btn-sm btn-outline-danger mt-1';
      rem.textContent = 'Remove';
      rem.addEventListener('click', () => {
        window.pendingEvidence = (window.pendingEvidence || []).filter((_, i) => i !== idx);
        renderEvidencePreviews(window.pendingEvidence || []);
      });
      wrap.appendChild(rem);
      preview.appendChild(wrap);
    });
  }

  function generateEvidenceHtml(evidenceArray) {
    if (!Array.isArray(evidenceArray) || !evidenceArray.length) return '';
    return '<div class="mt-2"><strong>Evidence:</strong><div class="d-flex flex-wrap gap-2 mt-2">' + evidenceArray.map((ev, i) => {
      if (ev && ev.type && ev.type.startsWith('image/') && ev.dataUrl) {
        return `<div style="max-width:140px"><img src="${ev.dataUrl}" style="width:120px;height:80px;object-fit:cover;border:1px solid #eee;border-radius:4px"><div class="small text-truncate">${escapeHtml(ev.name||'image')}</div><a class="d-block small text-primary" href="${ev.dataUrl}" download="${escapeHtml(ev.name||('evidence-'+i))}">Download</a></div>`;
      }
      if (ev && ev.type && ev.type.startsWith('audio/') && ev.dataUrl) {
        return `<div style="max-width:220px"><audio controls src="${ev.dataUrl}" style="width:200px"></audio><div class="small text-truncate">${escapeHtml(ev.name||'audio')}</div></div>`;
      }
      if (ev && ev.dataUrl) {
        return `<div style="max-width:160px" class="p-2 border rounded"><div class="small text-truncate">${escapeHtml(ev.name||'file')}</div><a class="d-block small text-primary" href="${ev.dataUrl}" download="${escapeHtml(ev.name||('evidence-'+i))}">Download</a></div>`;
      }
      return '';
    }).join('') + '</div></div>';
  }

  // Generate witness HTML for a crime record
  function generateWitnessesHtml(witnesses) {
    try {
      if (!Array.isArray(witnesses) || witnesses.length === 0) return '';
      const items = witnesses.map(w => {
        const name = escapeHtml(w.name || '');
        const contact = w.contact ? ('<div class="small text-truncate">Contact: ' + escapeHtml(w.contact) + '</div>') : '';
        const stmt = w.statement ? ('<div class="small text-truncate">"' + escapeHtml((w.statement || '').slice(0,140)) + '"</div>') : '';
        return `<div class="witness-item p-2 border rounded bg-white mb-2"><strong>${name || 'Witness'}</strong>${contact}${stmt}</div>`;
      }).join('');
      return '<div class="mt-2"><strong>Witnesses:</strong>' + items + '</div>';
    } catch (e) { return ''; }
  }

  // --- Witness helpers: dynamic add/remove of witness blocks ---
  function createWitnessBlock(values = {}) {
    const wrapper = document.createElement('div');
    wrapper.className = 'witness-block mb-3 p-2 border rounded bg-light';
    wrapper.innerHTML = `
      <div class="mb-2">
        <label class="form-label">Witness Name</label>
        <input type="text" name="witnessName" class="form-control witness-name" placeholder="Full name" value="${escapeHtml(values.name||'')}">
      </div>
      <div class="mb-2">
        <label class="form-label">Contact</label>
        <input type="tel" name="witnessContact" class="form-control witness-contact" placeholder="Phone or contact" value="${escapeHtml(values.contact||'')}">
      </div>
      <div class="mb-2">
        <label class="form-label">Statement summary</label>
        <textarea name="witnessStatement" class="form-control witness-statement" rows="2" placeholder="Short summary of witness statement">${escapeHtml(values.statement||'')}</textarea>
      </div>
      <div class="mt-2 text-end">
        <button type="button" class="btn btn-sm btn-outline-danger remove-witness">Remove</button>
      </div>
    `;
    return wrapper;
  }

  function populateWitnesses(v) {
    const container = document.getElementById('witnessesContainer');
    if (!container) return;
    container.innerHTML = '';
    if (!v) {
      container.appendChild(createWitnessBlock({}));
    } else if (Array.isArray(v)) {
      v.forEach(item => container.appendChild(createWitnessBlock(item || {})));
    } else if (typeof v === 'object') {
      container.appendChild(createWitnessBlock(v || {}));
    }
    setupWitnessControls();
  }

  function setupWitnessControls() {
    const addBtn = document.getElementById('addWitnessBtn');
    const container = document.getElementById('witnessesContainer');
    if (!container) return;
    function refreshRemoves() {
      const blocks = container.querySelectorAll('.witness-block');
      blocks.forEach((b, i) => {
        const btn = b.querySelector('.remove-witness');
        if (!btn) return;
        if (blocks.length === 1) btn.classList.add('d-none'); else btn.classList.remove('d-none');
      });
    }
    if (addBtn) {
      if (!addBtn._bound) {
        addBtn.addEventListener('click', () => {
          const block = createWitnessBlock({});
          container.appendChild(block);
          refreshRemoves();
          const nameInput = block.querySelector('.witness-name'); if (nameInput) nameInput.focus();
          updateCrimeSidebar();
        });
        addBtn._bound = true;
      }
    }
    if (!container._removeDelegatedWitness) {
      container.addEventListener('click', (e) => {
        const btn = e.target.closest && e.target.closest('.remove-witness');
        if (!btn) return;
        const block = btn.closest('.witness-block');
        if (block) { block.remove(); refreshRemoves(); updateCrimeSidebar(); }
      });
      container._removeDelegatedWitness = true;
    }
    container.querySelectorAll('.witness-name, .witness-contact, .witness-statement').forEach(inp => {
      if (inp._bound) return;
      inp.addEventListener('input', () => { updateCrimeSidebar(); });
      inp._bound = true;
    });
    refreshRemoves();
  }

  // Update the right-hand sidebar (counts and witness preview) if present
  function updateCrimeSidebar() {
    try {
      const totalEl = document.getElementById('totalCrimesCount');
      const preview = document.getElementById('witnessPreviewSidebar');
      if (totalEl) {
        const crimes = loadLocal() || [];
        totalEl.textContent = (crimes || []).length || 0;
      }
      if (preview) {
        const container = document.getElementById('witnessesContainer');
        if (!container) { preview.innerHTML = '<div class="text-muted">No witness info</div>'; return; }
        const blocks = Array.from(container.querySelectorAll('.witness-block'));
        if (!blocks.length) { preview.innerHTML = '<div class="text-muted">No witness info</div>'; return; }
        preview.innerHTML = blocks.map(b => {
          const name = b.querySelector('.witness-name')?.value || '';
          const contact = b.querySelector('.witness-contact')?.value || '';
          const stmt = b.querySelector('.witness-statement')?.value || '';
          return `<div class="mb-2"><strong>${escapeHtml(name||'Witness')}</strong>${contact?('<div class="small">'+escapeHtml(contact)+'</div>'):''}${stmt?('<div class="small text-truncate">"'+escapeHtml(stmt.slice(0,120))+'"</div>'):''}</div>`;
        }).join('');
      }
      // update suggested case title from current form fields
      try {
        const sugEl = document.getElementById('suggestedCaseTitle');
        if (sugEl) {
          const type = (document.getElementById('crimeType')?.value || '').trim();
          const loc = (document.getElementById('crimeLocation')?.value || '').trim();
          const date = (document.getElementById('crimeDate')?.value || '').trim();
          const pretty = generateCaseTitleFromCrime(type, loc, date);
          sugEl.value = pretty;
        }
      } catch (e) {}
    } catch (e) { /* ignore */ }
  }

  // Generate a short case title from crime type, location and date
  function generateCaseTitleFromCrime(type, location, dateStr) {
    try {
      const t = (type || '').trim();
      // simplify location: take first segment before comma and first two words
      let l = (location || '').trim();
      if (l) {
        l = l.split(',')[0].trim();
        const parts = l.split(/\s+/).slice(0,3);
        l = parts.join(' ');
      }
      // parse date and format as DD Mon (e.g., 22 Nov)
      let d = '';
      if (dateStr) {
        const parsed = new Date(dateStr);
        if (!isNaN(parsed.getTime())) {
          const day = parsed.getDate();
          const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
          d = `${day} ${months[parsed.getMonth()]}`;
        }
      }
      const parts = [];
      if (t) parts.push(t);
      if (l) parts.push(l);
      if (d) parts.push(d);
      if (parts.length) return parts.join(' - ');
      return '';
    } catch (e) { return ''; }
  }

  function setupEvidenceInput() {
    window.pendingEvidence = window.pendingEvidence || [];
    const input = document.getElementById('crimeEvidence');
    if (!input) return;
    input.addEventListener('change', async () => {
      const files = Array.from(input.files || []);
      const allowed = ['image/', 'audio/', 'application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
      const maxPerFileBytes = 5 * 1024 * 1024; // 5 MB default
      const errors = [];
      for (const f of files) {
        // basic type check
        const okType = allowed.some(a => a.endsWith('/') ? f.type.startsWith(a) : f.type === a);
        if (!okType && !f.name.match(/\.pdf$|\.docx$|\.doc$/i)) { errors.push(f.name + ': unsupported type'); continue; }
        if (f.size > maxPerFileBytes) { errors.push(f.name + ': file too large (>5MB)'); continue; }
        try {
          const data = await readFileAsDataURL(f);
          window.pendingEvidence.push({ name: f.name, type: f.type, size: f.size, dataUrl: data });
        } catch (e) {
          errors.push(f.name + ': read failed');
        }
      }
      const errEl = document.getElementById('errorCrimeEvidence');
      if (errors.length) {
        if (errEl) { errEl.textContent = errors.join('; '); errEl.classList.remove('d-none'); }
      } else if (errEl) { errEl.textContent = ''; errEl.classList.add('d-none'); }
      renderEvidencePreviews(window.pendingEvidence || []);
    });
  }

  // Victim block helpers: dynamic add/remove of victim blocks
  function createVictimBlock(values = {}) {
    const wrapper = document.createElement('div');
    wrapper.className = 'victim-block mb-3 p-2 border rounded bg-light';
    wrapper.innerHTML = `
      <div class="mb-2">
        <label class="form-label">Victim Name</label>
        <input type="text" name="victimName" class="form-control victim-name" placeholder="Full name" value="${escapeHtml(values.name||'')}">
      </div>
      <div class="row g-2 mb-0">
        <div class="col-4">
          <label class="form-label">Age</label>
          <input type="number" name="victimAge" class="form-control victim-age" min="0" max="120" placeholder="Age" value="${escapeHtml(values.age||'')}">
        </div>
        <div class="col-4">
          <label class="form-label">Gender</label>
          <select name="victimGender" class="form-select victim-gender">
            <option value="">Prefer not to say</option>
            <option${values.gender === 'Male' ? ' selected' : ''}>Male</option>
            <option${values.gender === 'Female' ? ' selected' : ''}>Female</option>
            <option${values.gender === 'Other' ? ' selected' : ''}>Other</option>
          </select>
        </div>
        <div class="col-4">
          <label class="form-label">Contact</label>
          <input type="tel" name="victimContact" class="form-control victim-contact" placeholder="Phone or contact" value="${escapeHtml(values.contact||'')}">
        </div>
      </div>
      <div class="mt-2 text-end">
        <button type="button" class="btn btn-sm btn-outline-danger remove-victim">Remove</button>
      </div>
    `;
    // hide remove button on first block (it will be adjusted by setup)
    return wrapper;
  }

  function populateVictims(v) {
    const container = document.getElementById('victimsContainer');
    if (!container) return;
    container.innerHTML = '';
    if (!v) {
      // create one empty block
      container.appendChild(createVictimBlock({}));
    } else if (Array.isArray(v)) {
      v.forEach((item, idx) => container.appendChild(createVictimBlock(item || {})));
    } else if (typeof v === 'object') {
      container.appendChild(createVictimBlock(v || {}));
    }
    // ensure controls wired and remove button visibility
    setupVictimControls();
  }

  function setupVictimControls() {
    const addBtn = document.getElementById('addVictimBtn');
    const container = document.getElementById('victimsContainer');
    if (!container) return;
    // show/hide remove buttons based on count
    function refreshRemoves() {
      const blocks = container.querySelectorAll('.victim-block');
      blocks.forEach((b, i) => {
        const btn = b.querySelector('.remove-victim');
        if (!btn) return;
        if (blocks.length === 1) btn.classList.add('d-none'); else btn.classList.remove('d-none');
      });
    }
    // attach add handler
    if (addBtn) {
      // always bind once; use a simple idempotent guard
      if (!addBtn._bound) {
        addBtn.addEventListener('click', () => {
          const block = createVictimBlock({});
          container.appendChild(block);
          refreshRemoves();
          // focus newly added name input
          const nameInput = block.querySelector('.victim-name'); if (nameInput) nameInput.focus();
          // set up contact validation for new block
          const contact = block.querySelector('.victim-contact');
          if (contact) contact.addEventListener('input', () => {
            if (!validateContactValue(contact.value)) setInvalid(contact, 'Contact number too short or invalid'); else clearInvalid(contact);
          });
        });
        addBtn._bound = true;
      }
    }
    // event delegation for remove buttons (works for existing and future buttons)
    if (!container._removeDelegated) {
      container.addEventListener('click', (e) => {
        const btn = e.target.closest && e.target.closest('.remove-victim');
        if (!btn) return;
        const block = btn.closest('.victim-block');
        if (block) { block.remove(); refreshRemoves(); }
      });
      container._removeDelegated = true;
    }
    // ensure existing contact inputs have validation
    container.querySelectorAll('.victim-contact').forEach(inp => {
      if (inp._bound) return;
      inp.addEventListener('input', () => {
        if (!validateContactValue(inp.value)) setInvalid(inp, 'Contact number too short or invalid'); else clearInvalid(inp);
      });
      inp._bound = true;
    });
    refreshRemoves();
  }

  // Backstop: global delegated handler for Add Victim button in case direct binding was missed
  if (!document._addVictimDelegated) {
    document.addEventListener('click', (e) => {
      try {
        const target = e.target;
        if (!target) return;
        // Use closest safely to detect clicks on the button or its children
        const closestAdd = (typeof target.closest === 'function') ? target.closest('#addVictimBtn') : null;
        const isAddBtn = (target.id === 'addVictimBtn') || !!closestAdd;
        if (!isAddBtn) return;
        const container = document.getElementById('victimsContainer');
        if (!container) return;
        const block = createVictimBlock({});
        container.appendChild(block);
        try { setupVictimControls(); } catch (err) {}
        const nameInput = block.querySelector('.victim-name'); if (nameInput) nameInput.focus();
      } catch (err) { /* non-fatal */ }
    }, false);
    document._addVictimDelegated = true;
  }

  // Real-time validation setup
  function clearInvalid(el) {
    if (!el) return;
    el.classList.remove('is-invalid');
    const fb = el.parentElement.querySelector('.invalid-feedback, .form-text.text-danger, .error-text');
    if (fb) {
      fb.textContent = '';
      fb.classList.add('d-none');
    }
  }

  function validateDateValue(val) {
    if (!val) return false;
    const d = new Date(val);
    return d.toString() !== 'Invalid Date';
  }

  function validateTimeValue(val) {
    if (!val) return false;
    // Accept formats like 8:30 PM, 08:30 PM, 8:30PM
    const re = /^(0?[1-9]|1[0-2]):[0-5][0-9]\s?(AM|PM|am|pm|Am|Pm)$/;
    return re.test(val.trim());
  }

  function validateContactValue(val) {
    if (!val) return false;
    const digits = (val.match(/\d/g) || []).join('');
    return digits.length >= 7 && digits.length <= 15;
  }

  function setupRealtimeValidation() {
    const dateEl = document.getElementById('crimeDate');
    const timeEl = document.getElementById('crimeTime');
    if (dateEl) {
      dateEl.addEventListener('input', () => {
        if (!validateDateValue(dateEl.value)) setInvalid(dateEl, 'Invalid date format'); else clearInvalid(dateEl);
      });
    }
    if (timeEl) {
      // flatpickr may update the input; use both input and change
      timeEl.addEventListener('input', () => {
        if (!validateTimeValue(timeEl.value)) setInvalid(timeEl, 'Invalid time (use HH:MM AM/PM)'); else clearInvalid(timeEl);
      });
      timeEl.addEventListener('change', () => {
        if (!validateTimeValue(timeEl.value)) setInvalid(timeEl, 'Invalid time (use HH:MM AM/PM)'); else clearInvalid(timeEl);
      });
    }
    // per-victim contact validation is wired by setupVictimControls when blocks are created
    const typeEl = document.getElementById('crimeType');
    if (typeEl) {
      typeEl.addEventListener('change', () => {
        if (!typeEl.value || !typeEl.value.trim()) setInvalid(typeEl, 'Please select a crime type'); else clearInvalid(typeEl);
      });
    }
  }

  function escapeHtml(str) {
    if (!str && str !== 0) return '';
    return String(str).replace(/[&<>"']/g, function(ch){
      return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch];
    });
  }

  // Render a color-coded status badge for case statuses
  function renderStatusBadge(status) {
    try {
      if (!status) return '';
      const s = String(status).trim();
      const slug = s.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9\-]/g, '');
      return `<span class="status-badge status-${slug}">${escapeHtml(s)}</span>`;
    } catch (e) { return escapeHtml(status || ''); }
  }

  // Small transient notification for case status changes
  window.showCaseStatusNotification = function(caseId, oldStatus, newStatus) {
    try {
      const container = document.querySelector('main.container') || document.body;
      if (!container) return;
      const idTxt = escapeHtml(String(caseId || ''));
      const oldTxt = oldStatus ? escapeHtml(String(oldStatus)) : null;
      const newTxt = newStatus ? escapeHtml(String(newStatus)) : '';
      let msg = '';
      if (!oldTxt) msg = `Case ${idTxt} created with status ${newTxt}.`;
      else if (oldTxt === newTxt) msg = `Case ${idTxt} updated.`;
      else msg = `Case ${idTxt} moved to ${newTxt} (was ${oldTxt}).`;

      const alert = document.createElement('div');
      alert.className = 'alert alert-success alert-dismissible';
      alert.setAttribute('role','status');
      alert.style.position = 'fixed';
      alert.style.top = '72px';
      alert.style.right = '20px';
      alert.style.zIndex = 1200;
      alert.style.minWidth = '220px';
      alert.innerHTML = `<div style="font-size:0.95rem">${msg}</div>`;

      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'btn-close';
      close.setAttribute('aria-label','Close');
      close.style.marginLeft = '8px';
      close.addEventListener('click', () => { try { alert.remove(); } catch(e){} });
      alert.appendChild(close);

      container.appendChild(alert);
      // auto-dismiss after 4 seconds
      setTimeout(() => { try { alert.remove(); } catch(e){} }, 4000);
    } catch (e) { /* ignore */ }
  };

  // Initialize: ensure crimes are loaded from server if possible (best-effort sync)
  (async function init(){
    try {
      const serverList = await serverFetch('/crimes');
      if (Array.isArray(serverList) && serverList.length) {
        // seed local with server list (do not overwrite if local has data)
        const local = loadLocal();
        if (!local.length) { saveLocal(serverList); }
      }
      // try to seed cases as well
      try {
        const serverCases = await serverFetch('/cases');
        if (Array.isArray(serverCases) && serverCases.length) {
          const localCases = JSON.parse(localStorage.getItem('crm_cases') || '[]');
          if (!localCases.length) localStorage.setItem('crm_cases', JSON.stringify(serverCases));
        }
      } catch (e) { /* ignore case sync errors */ }
    } catch (e) {
      // ignore server errors; offline mode continues
    }
    // after init, setup location autocomplete when DOM is ready
    document.addEventListener('DOMContentLoaded', function(){
      setupLocationAutocomplete();
      setupRealtimeValidation();
      setupEvidenceInput();
      setupVictimControls();
      try { setupWitnessControls(); } catch(e) {}
      try { updateCrimeSidebar(); } catch(e) {}
      // Setup new UI: date-range picker and live-search suggestions
      try { if (typeof setupDateRangePicker === 'function') setupDateRangePicker(); } catch(e) {}
      try { if (typeof setupLiveSearchSuggestions === 'function') setupLiveSearchSuggestions(); } catch(e) {}
        try { if (typeof window.migrateCrimesToCases === 'function') window.migrateCrimesToCases(); } catch(e) {}
  // add back button into navbar when appropriate
  try { addBackButton(); } catch(e) {}
      // Initialize flatpickr for 12-hour time input with AM/PM display if available
      try {
        if (typeof flatpickr !== 'undefined' && document.getElementById('crimeTime')) {
          window.crimeTimePicker = flatpickr('#crimeTime', {
            enableTime: true,
            noCalendar: true,
            dateFormat: 'h:i K',
            time_24hr: false,
            minuteIncrement: 5,
            allowInput: true
          });
        }
      } catch(e) { console.warn('flatpickr init failed', e); }
      // disable/hide case create/edit controls for non-officers
      try {
        const role = localStorage.getItem('crm_user_role') || 'Officer';
        const saveCaseInlineBtn = document.getElementById('saveCaseInline');
        if (saveCaseInlineBtn && role !== 'Officer') {
          saveCaseInlineBtn.disabled = true;
          saveCaseInlineBtn.title = 'Only Officers can create or edit cases';
        }
        // hide any top-level "New Case" links/buttons for non-officers
        if (role !== 'Officer') {
          Array.from(document.querySelectorAll('a[href*="case.html"], button[data-target*="case.html"]')).forEach(el => {
            // hide visually but keep in DOM
            el.style.display = 'none';
          });
        }
      } catch(e) {}
      // --- Description templates: provide quick, contextual description suggestions per crime type ---
      try {
        const DESC_TEMPLATES = {
          'Theft': 'A {type} was reported at {location} on {date} at {time}. Reported missing items: [list items]. Victim(s): {victims}.',
          'Burglary': 'A {type} occurred at {location} on {date} at {time}. Suspected entry point: [describe]. Loss/damage: [describe]. Victim(s): {victims}.',
          'Robbery': 'A {type} took place at {location} on {date} at {time}. Suspect description: [describe]. Items taken: [list]. Victim(s): {victims}.',
          'Assault': 'An {type} was reported at {location} on {date} at {time}. Injuries: [describe]. Witnesses: [list]. Victim(s): {victims}.',
          'Sexual Offence': 'A {type} was reported at {location} on {date} at {time}. Support services advised. Victim(s): {victims}.',
          'Other': 'A {type} incident at {location} on {date} at {time}. Details:'
        };

        function getVictimNames() {
          try {
            const container = document.getElementById('victimsContainer');
            if (!container) return 'N/A';
            const names = Array.from(container.querySelectorAll('.victim-name')).map(i => (i.value||'').trim()).filter(Boolean);
            return names.length ? names.join(', ') : 'N/A';
          } catch(e) { return 'N/A'; }
        }

        function generateDescriptionTemplate(type) {
          const t = (type || 'Other');
          const template = DESC_TEMPLATES[t] || DESC_TEMPLATES['Other'];
          const date = document.getElementById('crimeDate')?.value || '[date]';
          const time = document.getElementById('crimeTime')?.value || '[time]';
          const location = document.getElementById('crimeLocation')?.value || '[location]';
          const victims = getVictimNames();
          return template.replace('{type}', t).replace('{date}', date).replace('{time}', time).replace('{location}', location).replace('{victims}', victims);
        }

        const crimeTypeEl = document.getElementById('crimeType');
        const crimeDescEl = document.getElementById('crimeDesc');
        if (crimeTypeEl && crimeDescEl) {
          // only auto-fill if description is empty to avoid overwriting user text
          crimeTypeEl.addEventListener('change', function(){
            try {
              if ((crimeDescEl.value||'').trim()) return; // user already entered description
              const suggested = generateDescriptionTemplate(this.value);
              crimeDescEl.value = suggested;
            } catch(e) { /* ignore */ }
          });
          // If a type is already selected on load and description is empty, prefill once
          try {
            if ((crimeDescEl.value||'').trim() === '' && (crimeTypeEl.value || '').trim()) {
              crimeDescEl.value = generateDescriptionTemplate(crimeTypeEl.value);
            }
          } catch(e) { /* ignore */ }
        }
      } catch(e) { console.warn('description templates init failed', e); }
      // wire related-crime auto-fill when user types a crime id
      try {
        const related = document.getElementById('caseRelatedCrime');
        if (related && !related._bound) {
          related.addEventListener('change', () => {
            const q = (related.value || '').trim();
            if (!q) return;
            const found = lookupCrimeById(q);
            const summary = document.getElementById('relatedCrimeSummary');
            if (found) {
              if (summary) summary.innerHTML = `<strong>Linked crime:</strong> ${escapeHtml(found.type || '')} — ${escapeHtml(found.location || '')} on ${escapeHtml(found.date || '')}`;
              // prefill case title if empty
              const titleEl = document.getElementById('caseTitle');
              if (titleEl && !titleEl.value) titleEl.value = `Case for ${found.type || 'crime'} at ${found.location || ''}`;
              // append crime description into notes if available
              const notesEl = document.getElementById('caseNotes');
              if (notesEl && found.desc) {
                if (!notesEl.value.includes(found.desc)) {
                  notesEl.value = (notesEl.value ? notesEl.value + '\n\n' : '') + `Linked crime (${found.id}): ${found.desc}`;
                }
              }
              // if coordinates available, show map
              if (found.lat || found.lon) {
                try { updateCrimeMap(found.lat, found.lon); } catch (e) {}
              }
            } else {
              if (summary) summary.textContent = 'No matching crime record found locally.';
            }
          });
          related._bound = true;
        }
      } catch (e) { /* ignore */ }
    });
  })();
      // Generic: when a user enters a location in common inputs, geocode and pan any available map
      try {
        const bindLocationInput = (el) => {
          if (!el || el._geoBound) return;
          el.addEventListener('change', () => { if (el.value && el.value.trim()) window.geocodeAndPan(el.value); });
          el.addEventListener('blur', () => { if (el.value && el.value.trim()) window.geocodeAndPan(el.value); });
          el.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); if (el.value && el.value.trim()) window.geocodeAndPan(el.value); } });
          el._geoBound = true;
        };
        bindLocationInput(document.getElementById('crimeLocation'));
        bindLocationInput(document.getElementById('caseLocation'));
        // also bind any input with data-geocode="true"
        Array.from(document.querySelectorAll('input[data-geocode="true"]')).forEach(bindLocationInput);
      } catch(e) { /* non-critical */ }
      // Provide a lightweight geocodeAndPan fallback when a dedicated map script isn't loaded.
      if (typeof window.geocodeAndPan !== 'function') {
        window.geocodeAndPan = async function(query) {
          if (!query || !query.trim()) return;
          const qRaw = String(query).trim();
          // If user provided raw coordinates (e.g. "10.94,78.07" or "Lat: 10.94 Lon: 78.07"), parse and pan immediately
          try {
            const nums = ('' + qRaw).match(/-?\d+(?:\.\d+)?/g);
            if (nums && nums.length >= 2) {
              const lat = parseFloat(nums[0]);
              const lon = parseFloat(nums[1]);
              if (Number.isFinite(lat) && Number.isFinite(lon)) {
                try { if (window.crimePinMap && typeof window.crimePinMap.setView === 'function') {
                    if (window.crimePinMarker) try { window.crimePinMap.removeLayer(window.crimePinMarker); } catch(e){}
                    window.crimePinMarker = L.marker([lat, lon]).addTo(window.crimePinMap);
                    window.crimePinMap.setView([lat, lon], 15);
                    const latEl = document.getElementById('crimeLat'); if (latEl) latEl.value = String(lat);
                    const lonEl = document.getElementById('crimeLon'); if (lonEl) lonEl.value = String(lon);
                    const pinTxt = document.getElementById('pinCoords'); if (pinTxt) pinTxt.textContent = `Lat: ${lat.toFixed(5)}, Lon: ${lon.toFixed(5)}`;
                  }
                } catch(e) { /* ignore */ }
                // also set any generic hidden fields
                try { const latEl = document.getElementById('crimeLat'); if (latEl) latEl.value = String(lat); } catch(e){}
                try { const lonEl = document.getElementById('crimeLon'); if (lonEl) lonEl.value = String(lon); } catch(e){}
                return;
              }
            }
          } catch(e) { /* non-fatal */ }

          const q = encodeURIComponent(qRaw);
          try {
                // prefer a single precise result; request address details and bounding box when available
                const url = 'https://nominatim.openstreetmap.org/search?format=json&limit=1&addressdetails=1&extratags=1&q=' + q;
                const res = await fetch(url, { headers: { 'Accept-Language': 'en' } });
                if (!res.ok) throw new Error('Geocoding service error');
                const data = await res.json();
                if (!Array.isArray(data) || data.length === 0) { alert('Location not found'); return; }
                const item = data[0];
                const lat = parseFloat(item.lat); const lon = parseFloat(item.lon);
                if (!Number.isFinite(lat) || !Number.isFinite(lon)) { alert('Location not found'); return; }
            // If a pin map exists on the page (crimePinMap / crimePinMarker created in crime.html), use that
            try {
              if (window.crimePinMap && typeof window.crimePinMap.setView === 'function') {
                    try { if (window.crimePinMarker && window.crimePinMap) { window.crimePinMap.removeLayer(window.crimePinMarker); } } catch(e){}
                    window.crimePinMarker = L.marker([lat, lon]).addTo(window.crimePinMap);
                    // if bounding box present, fit bounds for better accuracy; otherwise zoom in closely
                    if (item.boundingbox && item.boundingbox.length === 4) {
                      const bb = item.boundingbox.map(v => parseFloat(v));
                      try { window.crimePinMap.fitBounds([[bb[0], bb[2]], [bb[1], bb[3]]], { maxZoom: 18, padding: [20,20] }); } catch(e) { window.crimePinMap.setView([lat, lon], 18); }
                    } else {
                      window.crimePinMap.setView([lat, lon], 18);
                    }
                const latEl = document.getElementById('crimeLat'); if (latEl) latEl.value = String(lat);
                const lonEl = document.getElementById('crimeLon'); if (lonEl) lonEl.value = String(lon);
                const pinTxt = document.getElementById('pinCoords'); if (pinTxt) pinTxt.textContent = `Lat: ${lat.toFixed(5)}, Lon: ${lon.toFixed(5)}`;
                    try { if (window.crimePinMarker) window.crimePinMarker.bindPopup(item.display_name || qRaw).openPopup(); } catch(e){}
                return;
              }
            } catch (e) { /* ignore map errors */ }
            // If no map, still update hidden fields if present
            try { const latEl = document.getElementById('crimeLat'); if (latEl) latEl.value = String(lat); } catch(e){}
            try { const lonEl = document.getElementById('crimeLon'); if (lonEl) lonEl.value = String(lon); } catch(e){}
          } catch (err) {
            console.error('geocodeAndPan fallback error', err);
            alert('Unable to resolve location');
          }
        };
      }

  // Date-range, live-search and analytics features removed.

  // Called by pages (e.g. crime.html) after UI widgets (flatpickr) are initialized
  window.loadEditFromQuery = function loadEditFromQuery() {
    const params = new URLSearchParams(window.location.search);
    const editId = params.get('edit');
    if (!editId) return;
    // try to load from local first, then server
    const arr = loadLocal();
    const rec = arr.find(r => String(r.id) === String(editId));
    if (rec) {
      populateForm(rec);
    } else {
      serverFetch(`/crimes/${editId}`).then(srv => populateForm(srv)).catch(() => console.warn('Edit id not found'));
    }
  };

  // ----- Case management helpers -----
  function loadCasesLocal() { return JSON.parse(localStorage.getItem('crm_cases') || '[]'); }
  function saveCasesLocal(arr) { localStorage.setItem('crm_cases', JSON.stringify(arr)); }
  function saveCaseLocal(record) {
    const arr = loadCasesLocal();
    // detect previous status (if any) so we can notify on change
    const prev = arr.find(r => String(r.id) === String(record.id));
    const prevStatus = prev ? (prev.status || '') : null;
    const idx = arr.findIndex(r => r.id == record.id);
    if (idx >= 0) arr[idx] = record; else arr.unshift(record);
    saveCasesLocal(arr);
    try { if (typeof window.renderCasesList === 'function') window.renderCasesList(); } catch(e){}
    try { if (typeof window.renderDashboard === 'function') window.renderDashboard(); } catch(e){}
    try { if (typeof window.showCaseStatusNotification === 'function') window.showCaseStatusNotification(record.id, prevStatus, (record.status || 'Open')); } catch(e){}
  }
  // ensure dashboard refresh when cases are removed
  function deleteCaseLocal(id) { const arr = loadCasesLocal().filter(r => r.id != id); saveCasesLocal(arr); try { if (typeof window.renderCasesList === 'function') window.renderCasesList(); } catch(e){} try { if (typeof window.renderDashboard === 'function') window.renderDashboard(); } catch(e){} }

  // Completed cases storage (separate key)
  function loadCompletedCasesLocal() { return JSON.parse(localStorage.getItem('crm_completed_cases') || '[]'); }
  function saveCompletedCasesLocal(arr) { localStorage.setItem('crm_completed_cases', JSON.stringify(arr)); }
  function moveCaseToCompleted(id) {
    try {
      const arr = loadCasesLocal();
      const idx = arr.findIndex(r => String(r.id) === String(id));
      if (idx < 0) return false;
      const rec = arr.splice(idx, 1)[0];
      saveCasesLocal(arr);
      const completed = loadCompletedCasesLocal();
      // mark completed metadata
      try { rec.completedAt = new Date().toISOString(); } catch(e){}
      completed.unshift(rec);
      saveCompletedCasesLocal(completed);
      if (typeof window.renderCasesList === 'function') window.renderCasesList();
      try { if (typeof window.renderDashboard === 'function') window.renderDashboard(); } catch(e) {}
      return true;
    } catch (e) { console.warn('moveCaseToCompleted failed', e); return false; }
  }

  // One-time migration: if there are crime records in `crm_crimes` but no `crm_cases`,
  // create basic case records from crimes and back up existing crm_cases.
  window.migrateCrimesToCases = function migrateCrimesToCases() {
    try {
      const existing = JSON.parse(localStorage.getItem('crm_cases') || '[]') || [];
      if (existing && existing.length) return; // nothing to do
      const crimes = JSON.parse(localStorage.getItem('crm_crimes') || '[]') || [];
      if (!crimes || !crimes.length) return;
      // backup any existing (even empty) cases key
      localStorage.setItem('crm_cases_backup_' + Date.now(), JSON.stringify(existing || []));

      const mapped = crimes.map((c, i) => {
        const baseId = c.id || ('CR-' + Date.now() + '-' + i);
        return {
          id: 'CASE-' + baseId,
          title: (c.type ? (c.type + ' — ') : '') + (c.location || 'Case'),
          officer: c.createdBy || localStorage.getItem('crm_user') || '',
          status: 'Open',
          priority: 'Medium',
          related: c.id || '',
          notes: (c.desc || '').slice(0, 2000),
          reportDate: c.date || '',
          investigationStart: '',
          expectedResolution: '',
          createdBy: c.createdBy || (localStorage.getItem('crm_user') || 'unknown'),
          createdAt: c.createdAt || new Date().toISOString(),
          updatedBy: '',
          updatedAt: ''
        };
      });

      localStorage.setItem('crm_cases', JSON.stringify(mapped));
      console.info('migrateCrimesToCases: imported', mapped.length, 'items from crm_crimes into crm_cases (backup created).');

      // Show a small UI notice if possible (non-blocking)
      try {
        const msg = `Imported ${mapped.length} records into Cases.`;
        const alertEl = document.createElement('div');
        alertEl.className = 'alert alert-info alert-dismissible fade show';
        alertEl.role = 'alert';
        alertEl.style.margin = '12px';
        alertEl.innerHTML = `${escapeHtml(msg)} <button type="button" class="btn-close" aria-label="Close"></button>`;
        const container = document.querySelector('main.container') || document.body;
        if (container) container.insertBefore(alertEl, container.firstChild || container.firstChild);
        const btn = alertEl.querySelector('.btn-close'); if (btn) btn.addEventListener('click', () => alertEl.remove());
        setTimeout(() => { try { if (alertEl && alertEl.parentNode) alertEl.remove(); } catch(e){} }, 8000);
      } catch (e) { /* ignore UI errors */ }

      if (typeof window.renderCasesList === 'function') {
        try { window.renderCasesList(); } catch (e) { /* ignore */ }
      }

      return true;
    } catch (e) { console.warn('migrateCrimesToCases failed', e); }
  };

  // CSV Import/Export for cases (Officer-only)
  function casesToCsv(casesArr) {
    const headers = ['id','title','officer','status','priority','related','notes','reportDate','investigationStart','expectedResolution','createdBy','createdAt','updatedBy','updatedAt'];
    const esc = v => typeof v === 'string' ? '"' + v.replace(/"/g, '""') + '"' : (v == null ? '' : String(v));
    const rows = [headers.join(',')];
    for (const c of (casesArr || [])) {
      const vals = headers.map(h => esc(c[h]));
      rows.push(vals.join(','));
    }
    return rows.join('\r\n');
  }

  function parseCsv(text) {
    // Simple CSV parser supporting quoted fields and double-quote escaping
    const lines = text.split(/\r?\n/).filter(l => l.trim() !== '');
    if (!lines.length) return [];
    const headers = lines[0].split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map(h => h.replace(/^\s*"|"\s*$/g, '').trim());
    const out = [];
    for (let i=1;i<lines.length;i++) {
      const row = lines[i];
      const cols = row.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map(v => v.trim().replace(/^"|"$/g, '').replace(/""/g, '"'));
      const obj = {};
      for (let j=0;j<headers.length;j++) {
        obj[headers[j]] = cols[j] !== undefined ? cols[j] : '';
      }
      out.push(obj);
    }
    return out;
  }

  window.exportCasesCSV = function exportCasesCSV() {
    const role = localStorage.getItem('crm_user_role') || 'Officer';
    if (role !== 'Officer') { alert('Only Officers may export cases.'); return; }
    const arr = loadCasesLocal() || [];
    const csv = casesToCsv(arr);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cases_export_' + (new Date().toISOString().slice(0,10)) + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  window.importCasesCSVFromFile = function importCasesCSVFromFile(file) {
    const role = localStorage.getItem('crm_user_role') || 'Officer';
    if (role !== 'Officer') { alert('Only Officers may import cases.'); return; }
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async function(e) {
      try {
        const txt = e.target.result;
        const parsed = parseCsv(txt);
        if (!parsed.length) { alert('No cases found in CSV'); return; }
        const existing = loadCasesLocal();
        for (const r of parsed) {
          // normalize fields and coerce dates where expected
          const rec = {
            id: r.id || ('CASE-' + Date.now() + '-' + Math.floor(Math.random()*1000)),
            title: r.title || '', officer: r.officer || '', status: r.status || 'Open',
            priority: r.priority || 'Medium', related: r.related || '', notes: r.notes || '',
            reportDate: r.reportDate || '', investigationStart: r.investigationStart || '', expectedResolution: r.expectedResolution || '',
            createdBy: r.createdBy || (localStorage.getItem('crm_user') || 'unknown'),
            createdAt: r.createdAt || new Date().toISOString(), updatedBy: r.updatedBy || '', updatedAt: r.updatedAt || ''
          };
          const idx = existing.findIndex(x => String(x.id) === String(rec.id));
          if (idx >= 0) existing[idx] = Object.assign({}, existing[idx], rec); else existing.unshift(rec);
          // best-effort sync to server
          try {
            if (idx >= 0) await updateCase(rec.id, rec); else await createCase(rec);
          } catch(e) { /* ignore sync errors, local already updated */ }
        }
        saveCasesLocal(existing);
        if (typeof window.renderCasesList === 'function') window.renderCasesList();
        alert('Imported ' + parsed.length + ' cases (best-effort sync attempted).');
      } catch (err) {
        console.error('Import failed', err);
        alert('Failed to import CSV: ' + (err && err.message ? err.message : 'Unknown error'));
      }
    };
    reader.readAsText(file, 'UTF-8');
  };

  // PDF export: use html2pdf (loaded dynamically) to generate a printable table report
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('Failed to load ' + src));
      document.head.appendChild(s);
    });
  }

  window.exportCasesPDF = async function exportCasesPDF() {
    const role = localStorage.getItem('crm_user_role') || 'Officer';
    if (role !== 'Officer') { alert('Only Officers may export cases.'); return; }
    try {
      // load html2pdf lib if not already present
      if (typeof window.html2pdf === 'undefined') {
        await loadScript('https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.9.3/html2pdf.bundle.min.js');
      }
    } catch (e) {
      console.error('Failed to load html2pdf', e);
      alert('Unable to generate PDF: missing library.');
      return;
    }
    const cases = loadCasesLocal() || [];
    if (!cases.length) { alert('No cases to export'); return; }

    // Build a simple HTML element with a styled table
    const wrapper = document.createElement('div');
    wrapper.style.padding = '12px';
    const title = document.createElement('h2');
    title.textContent = 'Cases Export — ' + (new Date().toLocaleString());
    wrapper.appendChild(title);

    const table = document.createElement('table');
    table.style.width = '100%';
    table.style.borderCollapse = 'collapse';
    table.style.fontSize = '10pt';
    const thead = document.createElement('thead');
    const headers = ['ID','Title','Officer','Status','Priority','Related','Notes','Report Date','Investigation Start','Expected Resolution','Created By','Created At'];
    const tr = document.createElement('tr');
    headers.forEach(h => { const th = document.createElement('th'); th.textContent = h; th.style.border = '1px solid #ddd'; th.style.padding = '6px'; th.style.textAlign = 'left'; th.style.background = '#f5f5f5'; tr.appendChild(th); });
    thead.appendChild(tr); table.appendChild(thead);
    const tb = document.createElement('tbody');
    for (const c of cases) {
      const r = document.createElement('tr');
      const vals = [c.id, c.title, c.officer, c.status, c.priority, c.related, (c.notes||'').replace(/\n/g, ' '), c.reportDate, c.investigationStart, c.expectedResolution, c.createdBy, c.createdAt];
      vals.forEach(v => { const td = document.createElement('td'); td.textContent = v || ''; td.style.border = '1px solid #eee'; td.style.padding = '6px'; r.appendChild(td); });
      tb.appendChild(r);
    }
    table.appendChild(tb);
    wrapper.appendChild(table);

    // generate PDF; options tuned for portrait A4
    try {
      const opt = { margin: 10, filename: 'cases_export_' + (new Date().toISOString().slice(0,10)) + '.pdf', image: { type: 'jpeg', quality: 0.98 }, html2canvas: { scale: 2 }, jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' } };
      // html2pdf will open download dialog automatically
      window.html2pdf().from(wrapper).set(opt).save();
    } catch (err) {
      console.error('PDF export failed', err);
      alert('PDF export failed: ' + (err && err.message ? err.message : 'Unknown error'));
    }
  };

  async function createCase(record) {
    try {
      // attach audit fields
      try { record.createdBy = localStorage.getItem('crm_user') || record.createdBy || 'unknown'; record.createdAt = new Date().toISOString(); } catch(e){}
      const saved = await serverFetch('/cases', 'POST', record);
      const toSave = saved || record;
      saveCaseLocal(toSave);
      return toSave;
    } catch (e) {
      try { record.createdBy = localStorage.getItem('crm_user') || record.createdBy || 'unknown'; record.createdAt = new Date().toISOString(); } catch(e){}
      saveCaseLocal(record);
      return record;
    }
  }

  async function updateCase(id, record) {
    try {
      // attach update audit
      try { record.updatedBy = localStorage.getItem('crm_user') || record.updatedBy || 'unknown'; record.updatedAt = new Date().toISOString(); } catch(e){}
      const saved = await serverFetch(`/cases/${id}`, 'PUT', record);
      const toSave = saved || record;
      saveCaseLocal(toSave);
      return toSave;
    } catch (e) {
      try { record.updatedBy = localStorage.getItem('crm_user') || record.updatedBy || 'unknown'; record.updatedAt = new Date().toISOString(); } catch(e){}
      saveCaseLocal(record);
      return record;
    }
  }

  async function removeCase(id) {
    try {
      await serverFetch(`/cases/${id}`, 'DELETE');
      deleteCaseLocal(id);
    } catch (e) {
      deleteCaseLocal(id);
    }
  }

  // Global wrapper so inline "Delete" buttons can call a stable function.
  // Shows a confirmation and delegates to removeCase (which tries server, falls back to local).
  window.deleteCase = async function deleteCase(id) {
    if (!id) return;
    if (!confirm('Delete this case?')) return;
    try {
      await removeCase(id);
    } catch (e) {
      console.error('deleteCase failed', e);
      alert('Failed to delete case: ' + (e && e.message ? e.message : 'unknown error'));
    }
  };

  // Simple demo 2FA: generate a code, show it to the user (in a real app send via SMS/email), and prompt for verification
  function request2FA(contextId) {
    try {
      const user = localStorage.getItem('crm_user') || 'unknown';
      // generate 6-digit code
      const code = String(Math.floor(100000 + Math.random() * 900000));
      // store in session for short-lived verification
      try { sessionStorage.setItem(`crm_2fa_${user}`, code); sessionStorage.setItem(`crm_2fa_${user}_at`, new Date().toISOString()); } catch(e){}
      // Demo: show code to user in an alert — in production this would be sent via SMS/Email
      alert('2FA code (demo): ' + code + '\nEnter this code when prompted to access the sensitive case.');
      const entry = prompt('Enter the 2FA code sent to your registered device:');
      if (!entry) return false;
      const stored = sessionStorage.getItem(`crm_2fa_${user}`);
      if (entry.trim() === stored) {
        // optionally clear the code after successful use
        try { sessionStorage.removeItem(`crm_2fa_${user}`); sessionStorage.removeItem(`crm_2fa_${user}_at`); } catch(e){}
        return true;
      }
      return false;
    } catch (e) { console.warn('2FA error', e); return false; }
  }

  // Generate a human-friendly Case ID: CASE-YYYYMMDD-0001 (sequential per day)
  function generateCaseId() {
    const pad = (v, n=2) => String(v).padStart(n, '0');
    const d = new Date();
    const y = d.getFullYear();
    const m = pad(d.getMonth()+1);
    const day = pad(d.getDate());
    const base = `CASE-${y}${m}${day}-`;
    const arr = loadCasesLocal() || [];
    let maxSeq = 0;
    arr.forEach(c => {
      if (!c || !c.id) return;
      if (String(c.id).startsWith(base)) {
        const seq = parseInt(String(c.id).slice(base.length), 10);
        if (!isNaN(seq) && seq > maxSeq) maxSeq = seq;
      }
    });
    const next = String(maxSeq + 1).padStart(4, '0');
    return base + next;
  }

  // Load case id from query string (for editing) or prepare a new generated ID when creating
  window.loadCaseFromQuery = function loadCaseFromQuery() {
    const params = new URLSearchParams(window.location.search);
    const editId = params.get('edit');
    if (editId) {
      const arr = loadCasesLocal();
      const rec = arr.find(r => String(r.id) === String(editId));
      if (rec) populateCaseForm(rec);
      else serverFetch(`/cases/${editId}`).then(srv => populateCaseForm(srv)).catch(() => console.warn('Case id not found'));
      return;
    }
    // if creating a new case and the form exists, pre-fill generated id
    const idEl = document.getElementById('caseId');
    if (idEl && !idEl.value) {
      try { idEl.value = generateCaseId(); } catch (e) { idEl.value = String(Date.now()); }
    }
  };

  window.submitCase = async function submitCase(e) {
    e.preventDefault();
    const form = document.getElementById('caseForm');
    if (!form) return;
    // clear previous validation
    try { clearValidation(form); } catch(e){}
  let id = document.getElementById('caseId').value || null;
    const title = (document.getElementById('caseTitle')?.value || '').trim();
    const officer = (document.getElementById('caseOfficer')?.value || '').trim();
  const status = document.getElementById('caseStatus').value;
  const priority = (document.getElementById('casePriority') && document.getElementById('casePriority').value) ? document.getElementById('casePriority').value : 'Medium';
    // read remaining fields from the form
    const related = (document.getElementById('caseRelatedCrime')?.value || '').trim();
    const notes = (document.getElementById('caseNotes')?.value || '').trim();
    const reportDate = (document.getElementById('caseReportDate')?.value || '').trim();
    const investigationStart = (document.getElementById('caseInvestigationStart')?.value || '').trim();
    const expectedResolution = (document.getElementById('caseExpectedResolution')?.value || '').trim();
    const role = localStorage.getItem('crm_user_role') || 'Officer';
    if (role !== 'Officer') {
      alert('Only Officers can create or edit cases.');
      return;
    }
    // basic required-field validation to avoid accidental Enter-submits from location input
    let hasError = false;
    if (!title) { setInvalid(document.getElementById('caseTitle'), 'Enter a case title'); hasError = true; }
    if (!officer) { setInvalid(document.getElementById('caseOfficer'), 'Enter investigation officer'); hasError = true; }
    if (hasError) {
      // do not proceed or reset form when validation fails
      return;
    }
    const isNew = !id;
    if (isNew) {
      try { id = generateCaseId(); } catch (e) { id = String(Date.now()); }
      // persist generated id back to the form so user sees it
      const idEl = document.getElementById('caseId'); if (idEl) idEl.value = id;
    }
  const record = { id: id, title, officer, status, priority, related, notes, reportDate, investigationStart, expectedResolution };
    // include optional lat/lon if present in hidden inputs
    try {
      const lat = (document.getElementById('caseLat') && document.getElementById('caseLat').value) ? document.getElementById('caseLat').value : null;
      const lon = (document.getElementById('caseLon') && document.getElementById('caseLon').value) ? document.getElementById('caseLon').value : null;
      if (lat) record.lat = lat;
      if (lon) record.lon = lon;
    } catch(e) {}
    // attach audit info
    if (isNew) { record.createdBy = localStorage.getItem('crm_user') || 'unknown'; record.createdAt = new Date().toISOString(); }
    else { record.updatedBy = localStorage.getItem('crm_user') || 'unknown'; record.updatedAt = new Date().toISOString(); }
    let savedRec = null;
    if (isNew) savedRec = await createCase(record); else savedRec = await updateCase(id, record);
    // reset form only after successful save
    form.reset(); document.getElementById('caseId').value = '';
    // If the case is completed, move it into completed-cases store
    try {
      const final = savedRec || record;
      if (final && (final.status === 'Completed' || String((document.getElementById('caseStatus')?.value||'')).toLowerCase() === 'completed')) {
        // move to completed list and remove from active cases
        try { moveCaseToCompleted(final.id || id); } catch(e) { console.warn('move to completed error', e); }
      }
    } catch(e) {}
    // redirect to cases list
    window.location.href = 'cases.html';
  };

  window.editCase = function editCase(id) {
    // only officers may edit cases
    const role = localStorage.getItem('crm_user_role') || 'Officer';
    if (role !== 'Officer') { alert('Only Officers may edit cases.'); return; }
    const arr = loadCasesLocal();
    const rec = arr.find(r => String(r.id) === String(id));
    async function proceed(recObj) {
      // if on case page, populate; else navigate
      if (document.getElementById('caseForm')) populateCaseForm(recObj); else window.location.href = 'case.html?edit=' + encodeURIComponent(id);
    }
    if (rec) {
      // require 2FA for sensitive cases (Critical priority or Investigating status)
      if ((rec.priority === 'Critical' || rec.status === 'Investigating') && !request2FA(rec.id)) {
        alert('2FA verification failed. Access denied.');
        return;
      }
      proceed(rec);
    } else {
      // try server
      serverFetch(`/cases/${id}`).then(srv => {
        if ((srv.priority === 'Critical' || srv.status === 'Investigating') && !request2FA(srv.id)) { alert('2FA verification failed. Access denied.'); return; }
        if (document.getElementById('caseForm')) populateCaseForm(srv); else window.location.href = 'case.html?edit=' + encodeURIComponent(id);
      }).catch(() => alert('Case not found'));
    }
  };

  function populateCaseForm(rec) {
    if (!rec) return;
    const safe = v => (v === undefined || v === null) ? '' : v;
    try {
      document.getElementById('caseId').value = safe(rec.id);
      document.getElementById('caseTitle').value = safe(rec.title || rec.caseTitle);
      document.getElementById('caseOfficer').value = safe(rec.officer || rec.caseOfficer);
      document.getElementById('caseStatus').value = safe(rec.status || rec.caseStatus || 'Open');
      const pEl = document.getElementById('casePriority'); if (pEl) pEl.value = safe(rec.priority || rec.casePriority || 'Medium');
      const rel = document.getElementById('caseRelatedCrime'); if (rel) rel.value = safe(rec.related || '');
      const notes = document.getElementById('caseNotes'); if (notes) notes.value = safe(rec.notes || '');
      const rEl = document.getElementById('caseReportDate'); if (rEl) rEl.value = safe(rec.reportDate || rec.caseReportDate || '');
      const sEl = document.getElementById('caseInvestigationStart'); if (sEl) sEl.value = safe(rec.investigationStart || rec.caseInvestigationStart || '');
      const eEl = document.getElementById('caseExpectedResolution'); if (eEl) eEl.value = safe(rec.expectedResolution || rec.caseExpectedResolution || '');
      // lat/lon support
      try { if (document.getElementById('caseLat')) document.getElementById('caseLat').value = safe(rec.lat || rec.caseLat || ''); } catch(e){}
      try { if (document.getElementById('caseLon')) document.getElementById('caseLon').value = safe(rec.lon || rec.caseLon || ''); } catch(e){}
      // if there is a location string, populate and attempt to pan map
      try { if (document.getElementById('caseLocation')) document.getElementById('caseLocation').value = safe(rec.location || rec.caseLocation || ''); } catch(e){}
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) { console.warn('populateCaseForm failed', e); }
  }

  // Render dashboard: stats, breakdowns and recent lists (no date-range or analytics)
  window.renderDashboard = function renderDashboard() {
    try {
      const crimes = loadLocal() || [];
      // normalize crimes so different stored key names still render
      const normCrime = (c) => {
        if (!c) return {};
        const type = c.type || c.crimeType || c.title || c.caseTitle || '';
        const location = c.location || c.place || c.address || c.locationText || '';
        const desc = c.desc || c.description || c.notes || '';
        const date = c.date || c.reportDate || '';
        const time = c.time || '';
        return Object.assign({}, c, { type, location, desc, date, time });
      };
      const crimesNorm = (crimes || []).map(normCrime);
      let cases = loadCasesLocal() || [];

      // If there are no cases stored but there are crime records, create a lightweight
      // mapped list for dashboard display so Recent Cases and Case Status breakdown
      // are still useful for users who haven't migrated crm_crimes -> crm_cases yet.
      if ((!cases || !cases.length) && (JSON.parse(localStorage.getItem('crm_crimes') || '[]') || []).length) {
        try {
          const crimesArr = JSON.parse(localStorage.getItem('crm_crimes') || '[]') || [];
          cases = crimesArr.map((c, i) => ({
            id: 'CASE-FROM-CRIME-' + (c.id || i),
            title: (c.type ? c.type + ' — ' : '') + (c.location || 'Crime record'),
            officer: c.createdBy || localStorage.getItem('crm_user') || 'unknown',
            status: 'Open',
            priority: 'Medium',
            notes: (c.desc || '').slice(0, 400),
            reportDate: c.date || '',
            createdBy: c.createdBy || localStorage.getItem('crm_user') || 'unknown',
            createdAt: c.createdAt || new Date().toISOString()
          }));
          // show a small console hint so developers know fallback occurred
          console.debug('renderDashboard: using crm_crimes as fallback for cases (count=' + cases.length + ')');
        } catch (e) { console.warn('renderDashboard fallback mapping failed', e); cases = []; }
      }

      // totals
      document.getElementById('statRecords').textContent = (crimes || []).length || 0;
      const victimCount = (crimes || []).reduce((acc, c) => {
        if (!c) return acc;
        if (Array.isArray(c.victim)) return acc + c.victim.length;
        if (c.victim && typeof c.victim === 'object') return acc + 1;
        return acc;
      }, 0);
      document.getElementById('statVictims').textContent = victimCount;
      const evidenceCount = (crimes || []).reduce((acc, c) => acc + (Array.isArray(c.evidence) ? c.evidence.length : 0), 0);
      document.getElementById('statEvidence').textContent = evidenceCount;
      document.getElementById('statCases').textContent = (cases || []).length || 0;

      // breakdown by crime type
      const typeCounts = (crimesNorm || []).reduce((acc, c) => { const t = (c && c.type) ? c.type : 'Unknown'; acc[t] = (acc[t]||0)+1; return acc; }, {});
      const typeEl = document.getElementById('typeBreakdown'); if (typeEl) {
        typeEl.innerHTML = Object.keys(typeCounts).sort((a,b)=>typeCounts[b]-typeCounts[a]).map(k=>
          `<li class="list-group-item d-flex justify-content-between align-items-center">${escapeHtml(k)}<span class="badge bg-primary rounded-pill">${typeCounts[k]}</span></li>`
        ).join('');
      }

      // breakdown by case status
      const statusCounts = (cases || []).reduce((acc, c) => { const s = c.status || 'Open'; acc[s] = (acc[s]||0)+1; return acc; }, {});
      const statusHtml = Object.keys(statusCounts).sort((a,b)=>statusCounts[b]-statusCounts[a]).map(k=>
        `<li class="list-group-item d-flex justify-content-between align-items-center case-status-item" data-status="${escapeHtml(k)}" style="cursor:pointer">${escapeHtml(k)}<span class="badge bg-success rounded-pill">${statusCounts[k]}</span></li>`
      ).join('');
      const statusEl = document.getElementById('caseStatusBreakdown'); if (statusEl) statusEl.innerHTML = statusHtml;
      // Attach click handlers so each status tile opens only when there are saved cases for that status
      try {
        if (statusEl) {
          // build a case-insensitive map of status -> count for quick lookup
          const statusCountsMap = {};
          Object.keys(statusCounts || {}).forEach(k => { statusCountsMap[(k||'').toLowerCase()] = statusCounts[k] || 0; });
          Array.from(statusEl.querySelectorAll('.case-status-item')).forEach(item => {
            item.addEventListener('click', () => {
              const st = (item.getAttribute('data-status') || item.textContent || '').trim();
              if (!st) return;
              const cnt = statusCountsMap[(st||'').toLowerCase()] || 0;
              if (cnt > 0) {
                // Navigate to cases view filtered to exactly this status
                window.location.href = 'cases.html?status=' + encodeURIComponent(st);
              } else {
                // Friendly feedback when no saved cases exist for the chosen status
                try {
                  // Use a non-blocking toast-style element if available
                  const msg = `No saved cases with status "${st}"`;
                  // small inline notification near the dashboard
                  const container = document.querySelector('main.container') || document.body;
                  const alertEl = document.createElement('div');
                  alertEl.className = 'alert alert-info alert-dismissible fade show';
                  alertEl.style.position = 'fixed';
                  alertEl.style.left = '50%';
                  alertEl.style.transform = 'translateX(-50%)';
                  alertEl.style.top = '84px';
                  alertEl.style.zIndex = 1200;
                  alertEl.style.minWidth = '240px';
                  alertEl.textContent = msg;
                  const close = document.createElement('button');
                  close.type = 'button'; close.className = 'btn-close'; close.setAttribute('aria-label', 'Close');
                  close.style.marginLeft = '8px';
                  close.addEventListener('click', () => { try { alertEl.remove(); } catch(e){} });
                  alertEl.appendChild(close);
                  container.appendChild(alertEl);
                  setTimeout(() => { try { alertEl.remove(); } catch(e){} }, 3500);
                } catch (e) {
                  alert('No saved cases with status "' + st + '"');
                }
              }
            });
          });
        }
      } catch (e) { /* ignore */ }

      // recent records with optional search
      const recentRecordsEl = document.getElementById('recentRecords');
      const q = (document.getElementById('recordSearch')?.value || '').toLowerCase().trim();
      const filtered = (crimesNorm || []).filter(c => {
        if (!q) return true;
        const hay = [c.type, c.location, c.desc, c.date, c.time].filter(Boolean).join(' ').toLowerCase();
        if (hay.includes(q)) return true;
        if (c.victim) {
          if (Array.isArray(c.victim)) {
            if (c.victim.some(v => (v.name||'').toLowerCase().includes(q))) return true;
          } else if ((c.victim.name||'').toLowerCase().includes(q)) return true;
        }
        return false;
      }).slice(0,25);
      if (recentRecordsEl) {
        if (!filtered.length) recentRecordsEl.innerHTML = '<div class="text-muted p-2">No recent records</div>';
        else recentRecordsEl.innerHTML = filtered.map(c=> {
          const q = encodeURIComponent(String(c.id || c.type || c.location || ''));
          return `
          <div class="list-group-item d-flex justify-content-between align-items-start">
            <div>
              <div><strong>${escapeHtml(c.type||c.location||'Record')}</strong></div>
              <div class="small text-muted">${escapeHtml(c.date || '')} · ${escapeHtml(c.time || '')} · ${escapeHtml(c.location || '')}</div>
              <div class="small text-truncate">${escapeHtml((c.desc||'').slice(0,120))}</div>
            </div>
            <div class="text-end">
              <button class="btn btn-sm btn-outline-secondary mb-1" onclick="(function(){ window.location.href='records.html?q=${q}'; })()">View</button>
              <button class="btn btn-sm btn-outline-primary mb-1" onclick="editCrime('${c.id}')">Edit</button>
              <button class="btn btn-sm btn-outline-danger" onclick="deleteCrime('${c.id}')">Delete</button>
            </div>
          </div>
        `}).join('');
      }

      // recent cases filtered by status
      const recentCasesEl = document.getElementById('recentCases');
      const statusFilter = (document.getElementById('caseStatusFilter')?.value || '').trim();
      // allow dashboard-level case filtering; if a statusFilter is set on the dashboard UI use it
      const filteredCases = (cases || []).filter(cs => { if (!statusFilter) return true; return (cs.status||'').toLowerCase() === statusFilter.toLowerCase(); }).slice(0,25);
      if (recentCasesEl) {
        if (!filteredCases.length) recentCasesEl.innerHTML = '<div class="text-muted p-2">No recent cases</div>';
        else {
          const role = localStorage.getItem('crm_user_role') || 'Officer';
          recentCasesEl.innerHTML = filteredCases.map(c=>{
            // link to cases view showing only this case's status when navigating from dashboard
            const statusParam = encodeURIComponent(c.status || 'Open');
            return `
          <div class="list-group-item d-flex justify-content-between align-items-start">
            <div>
              <div><strong>${escapeHtml(c.title||'Case')}</strong></div>
              <div class="small text-muted"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" class="me-1" aria-hidden="true"><path d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM4 20c0-3.866 4.03-7 8-7s8 3.134 8 7v1H4v-1z"/></svg>${escapeHtml(c.officer||'')} · <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" class="ms-1 me-1" aria-hidden="true"><path d="M12 2C8 2 5 5 5 8c0 5 7 12 7 12s7-7 7-12c0-3-3-6-7-6zm0 8.5A2.5 2.5 0 1112 5a2.5 2.5 0 010 5.5z"/></svg>${renderStatusBadge(c.status||'')}</div>
              <div class="small text-truncate">${escapeHtml((c.notes||'').slice(0,120))}</div>
            </div>
            <div class="text-end">
              <button class="btn btn-sm btn-outline-secondary mb-1" onclick="(function(){ window.location.href='cases.html?status=${statusParam}'; })()">View</button>
              ${role === 'Officer' ? `<button class="btn btn-sm btn-outline-primary mb-1" onclick="editCase('${c.id}')">Edit</button>
              <button class="btn btn-sm btn-outline-danger" onclick="deleteCase('${c.id}')">Delete</button>` : ''}
            </div>
          </div>
        `}).join('');
        }
      }

      // populate cases grouped by status into dashboard columns
      try {
        const renderList = (list, max=8) => {
          if (!list || !list.length) return '<div class="text-muted p-2">No cases</div>';
          const role = localStorage.getItem('crm_user_role') || 'Officer';
          return list.slice(0,max).map(c=>{
            const qlink = encodeURIComponent(String(c.id || ''));
            return `
              <div class="list-group-item d-flex justify-content-between align-items-start">
                <div>
                  <div><strong>${escapeHtml(c.title||c.id||'Case')}</strong></div>
                  <div class="small text-muted"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" class="me-1" aria-hidden="true"><path d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM4 20c0-3.866 4.03-7 8-7s8 3.134 8 7v1H4v-1z"/></svg>${escapeHtml(c.officer||'')} · <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" class="ms-1 me-1" aria-hidden="true"><path d="M12 2C8 2 5 5 5 8c0 5 7 12 7 12s7-7 7-12c0-3-3-6-7-6zm0 8.5A2.5 2.5 0 1112 5a2.5 2.5 0 010 5.5z"/></svg>${escapeHtml(c.status||'')}</div>
                  <div class="small text-truncate">${escapeHtml((c.notes||'').slice(0,120))}</div>
                </div>
                <div class="text-end">
                  <button class="btn btn-sm btn-outline-secondary mb-1" onclick="(function(){ window.location.href='cases.html?id=${qlink}'; })()">View</button>
                  ${role === 'Officer' ? `<button class="btn btn-sm btn-outline-primary mb-1" onclick="editCase('${c.id}')">Edit</button><button class="btn btn-sm btn-outline-danger" onclick="deleteCase('${c.id}')">Delete</button>` : ''}
                </div>
              </div>
            `;
          }).join('');
        };

        const fillStatus = (statusName, containerId) => {
          const el = document.getElementById(containerId);
          if (!el) return;
          const items = (cases || []).filter(cs => ((cs.status || 'Open') + '').toLowerCase() === (statusName + '').toLowerCase());
          el.innerHTML = renderList(items, 10);
        };

        fillStatus('Open', 'casesOpen');
        fillStatus('Investigating', 'casesInvestigating');
        fillStatus('Ongoing', 'casesOngoing');
        fillStatus('Completed', 'casesCompleted');
      } catch (e) { console.warn('populate per-status cases failed', e); }

    } catch (err) {
      console.error('renderDashboard error', err);
    }
  };

  // Render cases list. Optional statusFilter string will show only cases matching that status.
  window.renderCasesList = function renderCasesList(statusFilter) {
    const container = document.getElementById('casesList');
    if (!container) return;
    // defensive: if crm_cases is empty but crm_crimes exists, attempt migration automatically
    let cases = loadCasesLocal();
    try {
      if ((!cases || !cases.length) && (JSON.parse(localStorage.getItem('crm_crimes') || '[]') || []).length) {
        console.debug('renderCasesList: crm_cases empty but crm_crimes found — attempting migration');
        if (typeof window.migrateCrimesToCases === 'function') {
          try { window.migrateCrimesToCases(); } catch (e) { console.warn('renderCasesList: migrateCrimesToCases threw', e); }
          cases = loadCasesLocal();
          console.debug('renderCasesList: post-migration crm_cases count=', (cases||[]).length);
        }
      }
    } catch (e) { console.warn('renderCasesList: migration check failed', e); }
    // support multi-status filters (comma-separated) and also read ?status=... from URL when not passed
    let effectiveStatusFilter = statusFilter;
    try {
      if (!effectiveStatusFilter) {
        const params = new URLSearchParams(window.location.search);
        effectiveStatusFilter = params.get('status') || '';
      }
    } catch (e) { effectiveStatusFilter = effectiveStatusFilter || ''; }
    if (effectiveStatusFilter) {
      const parts = String(effectiveStatusFilter).split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
      if (parts.length) {
        cases = cases.filter(cs => parts.includes(((cs.status || '') + '').toLowerCase()));
      }
    }
    if (!cases.length) {
      // fallback: if crm_crimes exist, render them as basic case entries so user sees records
      try {
        const rawCr = localStorage.getItem('crm_crimes');
        const crimesArr = rawCr ? JSON.parse(rawCr) : [];
        if (crimesArr && crimesArr.length) {
          console.debug('renderCasesList: fallback - rendering crm_crimes as cases');
          // map crime -> case lightweight view
          const mapped = crimesArr.map((c, i) => ({
            id: 'CASE-FROM-CRIME-' + (c.id || i),
            title: (c.type ? c.type + ' — ' : '') + (c.location || 'Crime record'),
            officer: c.createdBy || localStorage.getItem('crm_user') || 'unknown',
            status: 'Open',
            priority: 'Medium',
            notes: (c.desc || '').slice(0, 400),
            reportDate: c.date || '',
            createdBy: c.createdBy || localStorage.getItem('crm_user') || 'unknown',
            createdAt: c.createdAt || new Date().toISOString()
          }));
          // show mapped entries without overwriting crm_cases unless user wants migration
          const html = mapped.map(c => {
            const pr = (c.priority || 'Medium');
            let badgeClass = 'bg-secondary';
            if (pr === 'Low') badgeClass = 'bg-info'; else if (pr === 'Medium') badgeClass = 'bg-primary'; else if (pr === 'High') badgeClass = 'bg-warning text-dark'; else if (pr === 'Critical') badgeClass = 'bg-danger';
            return `
              <div class="p-3 mb-2 border rounded bg-white d-flex justify-content-between align-items-start">
                <div>
                  <div class="d-flex align-items-baseline gap-2"><strong>${escapeHtml(c.title||'Case')}</strong><small class="text-muted">${escapeHtml(c.id||'')}</small></div>
                  <div class="small text-muted"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" class="me-1" aria-hidden="true"><path d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM4 20c0-3.866 4.03-7 8-7s8 3.134 8 7v1H4v-1z"/></svg>${escapeHtml(c.officer||'')} · <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" class="ms-1 me-1" aria-hidden="true"><path d="M12 2C8 2 5 5 5 8c0 5 7 12 7 12s7-7 7-12c0-3-3-6-7-6zm0 8.5A2.5 2.5 0 1112 5a2.5 2.5 0 010 5.5z"/></svg>${renderStatusBadge(c.status||'')}</div>
                  <div class="mt-2 small">${escapeHtml(c.notes||'')}</div>
                </div>
                <div class="text-end">
                  ${localStorage.getItem('crm_user_role') === 'Officer' ? `<button class="btn btn-sm btn-outline-primary mb-2" onclick="editCase('${c.id}')">Edit</button><button class="btn btn-sm btn-outline-danger" onclick="deleteCase('${c.id}')">Delete</button>` : ''}
                </div>
              </div>
            `;
          }).join('');
          container.innerHTML = html;
          return;
        }
      } catch (e) { console.warn('renderCasesList fallback failed', e); }
      container.innerHTML = '<p class="text-muted">No cases yet.</p>'; return;
    }
  const role = localStorage.getItem('crm_user_role') || 'Officer';
          const html = cases.map(c => {
      // choose badge color by priority
      const pr = (c.priority || c.casePriority || 'Medium');
      let badgeClass = 'bg-secondary';
      if (pr === 'Low') badgeClass = 'bg-info';
      else if (pr === 'Medium') badgeClass = 'bg-primary';
      else if (pr === 'High') badgeClass = 'bg-warning text-dark';
      else if (pr === 'Critical') badgeClass = 'bg-danger';
      return `
        <div class="p-3 mb-2 border rounded bg-white d-flex justify-content-between align-items-start">
          <div>
            <div class="d-flex align-items-baseline gap-2"><strong>${escapeHtml(c.title || c.caseTitle || '')}</strong><small class="text-muted">${escapeHtml(c.id||'')}</small></div>
                  <div class="small text-muted"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" class="me-1" aria-hidden="true"><path d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM4 20c0-3.866 4.03-7 8-7s8 3.134 8 7v1H4v-1z"/></svg>${escapeHtml(c.officer||'')} · <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" class="ms-1 me-1" aria-hidden="true"><path d="M12 2C8 2 5 5 5 8c0 5 7 12 7 12s7-7 7-12c0-3-3-6-7-6zm0 8.5A2.5 2.5 0 1112 5a2.5 2.5 0 010 5.5z"/></svg>${renderStatusBadge(c.status||'')}</div>
            <div class="mt-2 small">${escapeHtml(c.notes||'')}</div>
            <div class="mt-2 small text-muted"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" class="me-1" aria-hidden="true"><path d="M19 4h-1V2h-2v2H8V2H6v2H5c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zM7 10h5v5H7z"/></svg>${c.reportDate ? 'Reported: ' + escapeHtml(c.reportDate) : ''}${c.investigationStart ? ' · Start: ' + escapeHtml(c.investigationStart) : ''}${c.expectedResolution ? ' · Expected: ' + escapeHtml(c.expectedResolution) : ''}</div>
            <div class="mt-2 small text-muted">${c.createdBy ? 'Created by: ' + escapeHtml(c.createdBy) + (c.createdAt ? ' at ' + escapeHtml(new Date(c.createdAt).toLocaleString()) : '') : ''}${c.updatedBy ? ' · Updated by: ' + escapeHtml(c.updatedBy) + (c.updatedAt ? ' at ' + escapeHtml(new Date(c.updatedAt).toLocaleString()) : '') : ''}</div>
            <div class="mt-2"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" class="me-1" aria-hidden="true"><path d="M1 21h22L12 2 1 21z"/></svg><span class="badge ${badgeClass}">${escapeHtml(pr)}</span></div>
          </div>
          <div class="text-end">
            ${role === 'Officer' ? `<button class="btn btn-sm btn-outline-primary mb-2" onclick="editCase('${c.id}')">Edit</button>
            <button class="btn btn-sm btn-outline-danger" onclick="deleteCase('${c.id}')">Delete</button>` : ''}
          </div>
        </div>
        `;
    }).join('');
    container.innerHTML = html;
  };

  // Render completed cases list
  window.renderCompletedCases = function renderCompletedCases() {
    const container = document.getElementById('casesList');
    if (!container) return;
    const cases = loadCompletedCasesLocal();
    if (!cases || !cases.length) { container.innerHTML = '<p class="text-muted">No completed cases.</p>'; return; }
    const role = localStorage.getItem('crm_user_role') || 'Officer';
    const html = cases.map(c => {
      const pr = (c.priority || 'Medium');
      let badgeClass = 'bg-secondary';
      if (pr === 'Low') badgeClass = 'bg-info';
      else if (pr === 'Medium') badgeClass = 'bg-primary';
      else if (pr === 'High') badgeClass = 'bg-warning text-dark';
      else if (pr === 'Critical') badgeClass = 'bg-danger';
      return `
        <div class="p-3 mb-2 border rounded bg-white d-flex justify-content-between align-items-start">
          <div>
            <div class="d-flex align-items-baseline gap-2"><strong>${escapeHtml(c.title || '')}</strong><small class="text-muted">${escapeHtml(c.id||'')}</small></div>
            <div class="small text-muted">Officer: ${escapeHtml(c.officer||'')} · Completed: ${escapeHtml(c.completedAt||'')}</div>
            <div class="mt-2 small">${escapeHtml(c.notes||'')}</div>
            <div class="mt-2"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" class="me-1" aria-hidden="true"><path d="M1 21h22L12 2 1 21z"/></svg><span class="badge ${badgeClass}">${escapeHtml(pr)}</span></div>
          </div>
          <div class="text-end">
            ${role === 'Officer' ? `<button class="btn btn-sm btn-outline-primary mb-2" onclick="editCase('${c.id}')">Edit</button>` : ''}
          </div>
        </div>
        `;
    }).join('');
    container.innerHTML = html;
  };

  // ----- Criminals: local + server-backed CRUD -----
  function loadCriminalsLocal() { return JSON.parse(localStorage.getItem('crm_criminals') || '[]'); }
  function saveCriminalsLocal(arr) { localStorage.setItem('crm_criminals', JSON.stringify(arr)); }
  function saveCriminalLocal(record) {
    const arr = loadCriminalsLocal();
    const idx = arr.findIndex(r => r.id == record.id);
    if (idx >= 0) arr[idx] = record; else arr.unshift(record);
    saveCriminalsLocal(arr);
    try { if (typeof window.renderCriminals === 'function') window.renderCriminals(); } catch(e){}
  }
  function deleteCriminalLocal(id) { const arr = loadCriminalsLocal().filter(r => r.id != id); saveCriminalsLocal(arr); try { if (typeof window.renderCriminals === 'function') window.renderCriminals(); } catch(e){} }

  async function createCriminal(record) {
    try {
      const saved = await serverFetch('/criminals', 'POST', record);
      const toSave = saved || record;
      saveCriminalLocal(toSave);
      return toSave;
    } catch (err) {
      saveCriminalLocal(record);
      return record;
    }
  }

  async function updateCriminal(id, record) {
    try {
      const saved = await serverFetch(`/criminals/${id}`, 'PUT', record);
      const toSave = saved || record;
      saveCriminalLocal(toSave);
      return toSave;
    } catch (err) {
      saveCriminalLocal(record);
      return record;
    }
  }

  async function removeCriminal(id) {
    try {
      await serverFetch(`/criminals/${id}`, 'DELETE');
      deleteCriminalLocal(id);
    } catch (e) {
      deleteCriminalLocal(id);
    }
  }

  window.submitCriminal = async function submitCriminal(e) {
    e.preventDefault();
    const form = document.getElementById('criminalForm'); if (!form) return;
    clearValidation(form);
    const id = document.getElementById('criminalId').value || null;
    const fullName = (document.getElementById('criminalFullName')?.value || '').trim();
    if (!fullName) { setInvalid(document.getElementById('criminalFullName'), 'Enter full name'); return; }
    const aliases = (document.getElementById('criminalAliases')?.value || '').split(',').map(s=>s.trim()).filter(Boolean);
    const dob = document.getElementById('criminalDob')?.value || '';
    const gender = document.getElementById('criminalGender')?.value || '';
    const nationality = document.getElementById('criminalNationality')?.value || '';
    const addresses = (document.getElementById('criminalAddresses')?.value || '').split('\n').map(s=>s.trim()).filter(Boolean);
    const linkedCases = (document.getElementById('criminalLinkedCases')?.value || '').split(',').map(s=>s.trim()).filter(Boolean);
    const identifiers = (document.getElementById('criminalIdentifiers')?.value || '').trim();
    const notes = (document.getElementById('criminalNotes')?.value || '').trim();
    // collect tags (checkboxes named criminalTag)
    const tagNodes = Array.from(document.querySelectorAll('input[name="criminalTag"]:checked'));
    const tags = tagNodes.map(n => n.value).filter(Boolean);
    const riskLevel = (document.getElementById('criminalRiskLevel')?.value || '').trim();
    const photo = window.criminalPhotoDataUrl || null;
    const photoFile = window.criminalPhotoFile || null;
    const record = {
      id: id || String('CRIM-' + Date.now()),
      fullName, aliases, dob, gender, nationality, addresses, linkedCases,
      identifiersJson: identifiers || '', notes: notes || '', photoDataUrl: photo || null,
      tags: tags || [],
      riskLevel: riskLevel || '',
      createdBy: localStorage.getItem('crm_user') || 'unknown'
    };
    let saved = null;
    if (id) saved = await updateCriminal(id, record); else saved = await createCriminal(record);
    // If a file was selected and server is reachable, try to upload it and update the record with server paths
    try {
      if (photoFile && saved && saved.id) {
        const up = await uploadCriminalPhoto(saved.id, photoFile);
        if (up && (up.photoPath || up.thumbnailPath)) {
          // update local record with server paths
          const updated = Object.assign({}, saved, { photoPath: up.photoPath, thumbnailPath: up.thumbnailPath });
          await updateCriminal(updated.id, updated);
          saved = updated;
        }
      }
    } catch (e) {
      console.warn('Photo upload failed, keeping local preview', e);
    }
    form.reset(); window.criminalPhotoDataUrl = null; window.criminalPhotoFile = null; const prev = document.getElementById('criminalPhotoPreview'); if (prev) prev.innerHTML = '';
    document.getElementById('criminalId').value = '';
    if (typeof window.renderCriminals === 'function') window.renderCriminals();
    // if standalone page, stay on page and refresh list
  };

  window.editCriminal = function editCriminal(id) {
    const formExists = !!document.getElementById('criminalForm');
    const arr = loadCriminalsLocal();
    const rec = arr.find(r => String(r.id) === String(id));
    if (!rec) {
      serverFetch(`/criminals/${id}`).then(srv => {
        if (formExists) populateCriminalForm(srv);
        else window.location.href = 'criminal.html?edit=' + encodeURIComponent(id);
      }).catch(() => alert('Record not found locally'));
      return;
    }
    if (formExists) populateCriminalForm(rec); else window.location.href = 'criminal.html?edit=' + encodeURIComponent(id);
  };

  function populateCriminalForm(rec) {
    try {
      document.getElementById('criminalId').value = rec.id || '';
      document.getElementById('criminalFullName').value = rec.fullName || '';
      document.getElementById('criminalAliases').value = Array.isArray(rec.aliases) ? rec.aliases.join(', ') : (rec.aliases || '');
      document.getElementById('criminalDob').value = rec.dob || '';
      document.getElementById('criminalGender').value = rec.gender || '';
      document.getElementById('criminalNationality').value = rec.nationality || '';
      document.getElementById('criminalAddresses').value = Array.isArray(rec.addresses) ? rec.addresses.join('\n') : (rec.addresses || '');
      document.getElementById('criminalLinkedCases').value = Array.isArray(rec.linkedCases) ? rec.linkedCases.join(', ') : (rec.linkedCases || '');
      document.getElementById('criminalIdentifiers').value = rec.identifiersJson || '';
      document.getElementById('criminalNotes').value = rec.notes || '';
      // tags and risk level
      try {
        const allTags = document.querySelectorAll('input[name="criminalTag"]');
        allTags.forEach(n => n.checked = false);
        if (Array.isArray(rec.tags)) {
          rec.tags.forEach(t => {
            const el = document.querySelector('input[name="criminalTag"][value="' + t + '"]'); if (el) el.checked = true;
          });
        }
        if (document.getElementById('criminalRiskLevel')) document.getElementById('criminalRiskLevel').value = rec.riskLevel || '';
      } catch(e) { /* ignore tag wiring errors */ }
      // prefer server thumbnail/photo if present; fall back to base64 preview
      window.criminalPhotoFile = null;
      window.criminalPhotoDataUrl = null;
      const prev = document.getElementById('criminalPhotoPreview'); if (prev) { prev.innerHTML = '';
        const src = rec.thumbnailPath || rec.photoPath || rec.photoDataUrl || null;
        if (src) { const img = document.createElement('img'); img.src = src; img.style.maxWidth = '160px'; img.style.maxHeight = '120px'; img.style.objectFit = 'cover'; prev.appendChild(img); window.criminalPhotoDataUrl = (rec.photoDataUrl || null); }
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) { console.warn('populateCriminalForm failed', e); }
  }

  window.deleteCriminal = async function deleteCriminal(id) {
    if (!confirm('Delete this criminal record?')) return;
    await removeCriminal(id);
    if (typeof window.renderCriminals === 'function') window.renderCriminals();
  };

  window.renderCriminals = function renderCriminals() {
    const container = document.getElementById('criminalsList'); if (!container) return;
    const arr = loadCriminalsLocal() || [];
    const q = (document.getElementById('criminalSearch')?.value || '').toLowerCase().trim();
    const filtered = arr.filter(c => {
      if (!q) return true;
      const hay = [c.fullName, c.id, c.identifiersJson, (c.notes||'')].filter(Boolean).join(' ').toLowerCase();
      if (hay.includes(q)) return true;
      if (Array.isArray(c.aliases) && c.aliases.some(a => a.toLowerCase().includes(q))) return true;
      return false;
    });
    if (!filtered.length) { container.innerHTML = '<p class="text-muted">No criminals found.</p>'; return; }
    container.innerHTML = filtered.map(c => {
      // prefer thumbnailPath or photoPath returned by server; fallback to base64 data URL
      const thumb = c.thumbnailPath || c.photoPath || c.photoDataUrl || null;
      const photoHtml = thumb ? `<img src="${thumb}" style="width:72px;height:56px;object-fit:cover;border-radius:4px;margin-right:10px">` : '';
      // build risk badge
      const risk = (c.riskLevel || '').toLowerCase();
      let riskBadge = '';
      if (risk === 'high') riskBadge = '<span class="badge bg-danger ms-2">High</span>';
      else if (risk === 'medium') riskBadge = '<span class="badge bg-warning text-dark ms-2">Medium</span>';
      else if (risk === 'low') riskBadge = '<span class="badge bg-success ms-2">Low</span>';
      // build tags html
      const tagsArr = Array.isArray(c.tags) ? c.tags : [];
      const tagsHtml = tagsArr.length ? ('<div class="mt-2">' + tagsArr.map(t => `<span class="badge bg-secondary me-1">${escapeHtml(t)}</span>`).join('') + '</div>') : '';

      return `
        <div class="p-2 mb-2 border rounded bg-white d-flex align-items-start">
          ${photoHtml}
          <div style="flex:1">
            <div class="d-flex justify-content-between align-items-start">
              <div><strong>${escapeHtml(c.fullName || '')}</strong>${riskBadge}<div class="small text-muted">${escapeHtml(c.id || '')}</div></div>
              <div class="text-end">
                <button class="btn btn-sm btn-outline-primary mb-1" onclick="editCriminal('${c.id}')">Edit</button>
                <button class="btn btn-sm btn-outline-danger" onclick="deleteCriminal('${c.id}')">Delete</button>
              </div>
            </div>
            <div class="mt-2 small text-truncate">${escapeHtml((c.notes||'').slice(0,200))}</div>
            <div class="mt-2 small text-muted">Aliases: ${escapeHtml((c.aliases || []).join(', '))}</div>
            ${tagsHtml}
          </div>
        </div>
      `;
    }).join('');
  };

  window.loadCriminalFromQuery = function loadCriminalFromQuery() {
    const params = new URLSearchParams(window.location.search);
    const editId = params.get('edit');
    if (!editId) return;
    const arr = loadCriminalsLocal();
    const rec = arr.find(r => String(r.id) === String(editId));
    if (rec) populateCriminalForm(rec);
    else serverFetch(`/criminals/${editId}`).then(srv => populateCriminalForm(srv)).catch(() => console.warn('criminal id not found'));
  };

  function setupCriminalPhotoInput() {
    const input = document.getElementById('criminalPhoto'); if (!input) return;
    input.addEventListener('change', async () => {
      const f = input.files && input.files[0]; if (!f) return;
      // keep the File object for later server upload attempts
      window.criminalPhotoFile = f;
      try {
        const data = await readFileAsDataURL(f);
        window.criminalPhotoDataUrl = data;
        const prev = document.getElementById('criminalPhotoPreview'); if (prev) { prev.innerHTML = ''; const img = document.createElement('img'); img.src = data; img.style.maxWidth = '160px'; img.style.maxHeight = '120px'; img.style.objectFit = 'cover'; prev.appendChild(img); }
      } catch (e) { console.warn('Failed to read photo', e); }
    });
  }

  // Upload a criminal photo file to the server. Returns JSON { photoPath, thumbnailPath }
  async function uploadCriminalPhoto(id, file) {
    const url = `${API_BASE}/criminals/${encodeURIComponent(id)}/photo`;
    const form = new FormData();
    form.append('file', file, file.name);
    const res = await fetch(url, { method: 'POST', body: form, credentials: 'include' });
    if (!res.ok) throw new Error('Upload failed: ' + res.status);
    return await res.json();
  }

  } catch (e) {
    console.error('app.js top-level error', e);
  }
})();

// Map helpers: initialize map, pan to lat/lon, geocode locations (Nominatim)
try {
  window.initCaseMap = function initCaseMap() {
    if (typeof L === 'undefined') return; // Leaflet not loaded
    const el = document.getElementById('caseMap');
    if (!el) return;
    // show container
    el.style.display = 'block';
    // avoid re-init
    if (window._caseMapInited) return;
    window._caseMapInited = true;
    // default center (regional fallback)
    const defaultCenter = [11.0, 78.0];
    const map = L.map(el).setView(defaultCenter, 7);
    window.caseMap = map;
    console.debug('initCaseMap: created caseMap on #caseMap element');
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }).addTo(map);
    window.caseMarker = null;
    // Ensure Leaflet measures the container correctly after being shown
    try { setTimeout(()=> { try { map.invalidateSize(); console.debug('initCaseMap: invalidateSize called'); } catch(e) { console.warn('invalidateSize failed', e); } }, 200); } catch(e) {}

    // if lat/lon present, pan to it
    try {
      const lat = parseFloat(document.getElementById('caseLat')?.value || '');
      const lon = parseFloat(document.getElementById('caseLon')?.value || '');
      if (!isNaN(lat) && !isNaN(lon)) {
        panToLatLon(lat, lon);
      }
    } catch(e){}

    // listen for input changes
    const locInput = document.getElementById('caseLocation');
    if (locInput) {
      locInput.addEventListener('change', () => { const q = locInput.value.trim(); if (q) geocodeAndPan(q); });
      locInput.addEventListener('blur', () => { const q = locInput.value.trim(); if (q) geocodeAndPan(q); });
      // Prevent Enter from submitting the whole form when user is trying to geocode a location.
      locInput.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          const q = locInput.value.trim();
          if (q) geocodeAndPan(q);
        }
      });
    }
    const latIn = document.getElementById('caseLat');
    const lonIn = document.getElementById('caseLon');
    if (latIn && lonIn) {
      latIn.addEventListener('change', () => { const la = parseFloat(latIn.value||''); const lo = parseFloat(lonIn.value||''); if (!isNaN(la) && !isNaN(lo)) panToLatLon(la, lo); });
      lonIn.addEventListener('change', () => { const la = parseFloat(latIn.value||''); const lo = parseFloat(lonIn.value||''); if (!isNaN(la) && !isNaN(lo)) panToLatLon(la, lo); });
    }

    // map click to set lat/lon
    map.on('click', function(e){
      try {
        const {lat, lng} = e.latlng;
        if (document.getElementById('caseLat')) document.getElementById('caseLat').value = lat;
        if (document.getElementById('caseLon')) document.getElementById('caseLon').value = lng;
        panToLatLon(lat, lng);
      } catch(e) {}
    });
  };

  window.panToLatLon = function panToLatLon(lat, lon) {
    try {
      if (!window.caseMap) { console.warn('panToLatLon: caseMap not initialized'); return; }
      try { window.caseMap.invalidateSize(); } catch(e) {}
      console.debug('panToLatLon: panning to', lat, lon);
      // prefer smooth fly when available
      try { if (typeof window.caseMap.flyTo === 'function') window.caseMap.flyTo([lat, lon], 14); else window.caseMap.setView([lat, lon], 14); } catch(e) { window.caseMap.setView([lat, lon], 14); }
      if (window.caseMarker) { try { window.caseMarker.setLatLng([lat, lon]); } catch(e) { window.caseMarker = L.marker([lat, lon]).addTo(window.caseMap); } }
      else { window.caseMarker = L.marker([lat, lon]).addTo(window.caseMap); }
    } catch(e) { console.warn('panToLatLon error', e); }
  };

  window.geocodeAndPan = async function geocodeAndPan(query) {
    try {
      if (!query || !query.trim()) return;
      const raw = String(query).trim();
      // If the input contains coordinates (e.g. "lat, lon"), parse and pan directly
      try {
        const nums = raw.match(/-?\d+(?:\.\d+)?/g);
        if (nums && nums.length >= 2) {
          const lat = parseFloat(nums[0]);
          const lon = parseFloat(nums[1]);
          if (Number.isFinite(lat) && Number.isFinite(lon)) {
            try { if (document.getElementById('caseLat')) document.getElementById('caseLat').value = lat; } catch(e){}
            try { if (document.getElementById('caseLon')) document.getElementById('caseLon').value = lon; } catch(e){}
            try { panToLatLon(lat, lon); } catch(e){}
            // also update crime pin map if present
            try {
              if (window.crimePinMap) {
                if (window.crimePinMarker) window.crimePinMap.removeLayer(window.crimePinMarker);
                window.crimePinMarker = L.marker([lat, lon]).addTo(window.crimePinMap);
                window.crimePinMap.setView([lat, lon], 15);
                if (document.getElementById('crimeLat')) document.getElementById('crimeLat').value = lat;
                if (document.getElementById('crimeLon')) document.getElementById('crimeLon').value = lon;
              }
            } catch(e) { /* ignore */ }
            return;
          }
        }
      } catch(e) { /* non-fatal */ }

      const q = encodeURIComponent(raw);
      const url = 'https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + q;
      const resp = await fetch(url, { headers: { 'Accept': 'application/json' } });
      const data = await resp.json();
      if (data && data.length) {
        const r = data[0];
        const lat = parseFloat(r.lat); const lon = parseFloat(r.lon);
        if (!isNaN(lat) && !isNaN(lon)) {
          console.debug('geocodeAndPan: geocoder returned', r.display_name || r);
          // update any case lat/lon inputs and pan case map if present
          try { if (document.getElementById('caseLat')) document.getElementById('caseLat').value = lat; } catch(e){}
          try { if (document.getElementById('caseLon')) document.getElementById('caseLon').value = lon; } catch(e){}
          // If Nominatim returned a boundingbox, prefer fitBounds for a tighter view
          try {
            if (r.boundingbox && Array.isArray(r.boundingbox) && r.boundingbox.length === 4 && window.caseMap) {
              const minLat = parseFloat(r.boundingbox[0]); const maxLat = parseFloat(r.boundingbox[1]);
              const minLon = parseFloat(r.boundingbox[2]); const maxLon = parseFloat(r.boundingbox[3]);
              // boundingbox from Nominatim is [south, north, west, east] sometimes; attempt to build bounds
              const sw = [minLat, minLon]; const ne = [maxLat, maxLon];
              try { window.caseMap.fitBounds([sw, ne]); console.debug('geocodeAndPan: used fitBounds from boundingbox'); } catch(e) { panToLatLon(lat, lon); }
            } else {
              try { panToLatLon(lat, lon); } catch(e) { /* ignore */ }
            }
          } catch(e) { try { panToLatLon(lat, lon); } catch(e){} }
          // also support crime pin map if present (crime page)
          try {
            if (window.crimePinMap) {
              window.crimePinMap.setView([lat, lon], 15);
              if (window.crimePinMarker) window.crimePinMap.removeLayer(window.crimePinMarker);
              window.crimePinMarker = L.marker([lat, lon]).addTo(window.crimePinMap);
              if (document.getElementById('crimeLat')) document.getElementById('crimeLat').value = lat;
              if (document.getElementById('crimeLon')) document.getElementById('crimeLon').value = lon;
            }
          } catch(e) { /* ignore crime map errors */ }
        }
      }
    } catch(e) { console.warn('geocodeAndPan error', e); }
  };
} catch(e) { console.warn('map helpers not installed', e); }

// --- Server-backed Search and Reporting helpers ---
// Navigate to search page with query
window.gotoSearch = function gotoSearch(q) {
  if (!q) { window.location.href = 'search.html'; return; }
  const url = 'search.html?q=' + encodeURIComponent(String(q));
  window.location.href = url;
};

window.performSearchFromQuery = async function performSearchFromQuery() {
  try {
    const params = new URLSearchParams(window.location.search);
    const q = params.get('q') || '';
    const type = params.get('type') || 'both';
    // populate input if present
    const inp = document.getElementById('globalSearchInput'); if (inp) inp.value = q;
    // Use full query string so all filters (dateFrom/dateTo/location/crimeType/status/priority/officer) are passed
    const qs = window.location.search || ('?q=' + encodeURIComponent(q) + '&type=' + encodeURIComponent(type));
    const res = await fetch('/api/search' + qs, { credentials: 'include' });
    if (!res.ok) throw new Error('Search failed: ' + res.status);
    const data = await res.json();
    window.renderSearchResults(data);
  } catch (e) {
    console.error('performSearchFromQuery failed', e);
    const out = document.getElementById('searchResults'); if (out) out.innerHTML = '<div class="alert alert-danger">Search failed: ' + escapeHtml(e.message || 'unknown') + '</div>';
  }
};

window.renderSearchResults = function renderSearchResults(data) {
  const container = document.getElementById('searchResults'); if (!container) return;
  const parts = [];
  try {
    if (data.cases && Array.isArray(data.cases)) {
      parts.push('<h3>Cases (' + data.cases.length + ')</h3>');
      if (!data.cases.length) parts.push('<div class="text-muted">No cases found</div>');
      else parts.push(data.cases.map(c => `<div class="p-2 mb-2 border rounded bg-white"><div class="d-flex justify-content-between"><div><strong>${escapeHtml(c.title||c.id||'')}</strong><div class="small text-muted">${escapeHtml(c.id||'')}</div></div><div><button class="btn btn-sm btn-outline-primary" onclick="(function(){ window.location.href='case.html?edit=${encodeURIComponent(c.id)}'; })()">Open</button></div></div><div class="mt-2 small text-truncate">${escapeHtml(c.notes||'')}</div></div>`).join(''));
    }
    if (data.crimes && Array.isArray(data.crimes)) {
      parts.push('<h3>Crimes (' + data.crimes.length + ')</h3>');
      if (!data.crimes.length) parts.push('<div class="text-muted">No crimes found</div>');
      else parts.push(data.crimes.map(c => `<div class="p-2 mb-2 border rounded bg-white"><div class="d-flex justify-content-between"><div><strong>${escapeHtml(c.type||c.location||c.id||'')}</strong><div class="small text-muted">${escapeHtml(c.id||'')}</div></div><div><button class="btn btn-sm btn-outline-primary" onclick="(function(){ window.location.href='crime.html?edit=${encodeURIComponent(c.id)}'; })()">Open</button></div></div><div class="mt-2 small text-truncate">${escapeHtml(c.desc||'')}</div></div>`).join(''));
    }
  } catch(e) { parts.push('<div class="text-danger">Rendering error</div>'); }
  container.innerHTML = parts.join('');
};

// Export current search to CSV by delegating to server report endpoints
window.exportSearchCsv = async function exportSearchCsv(kind, params) {
  try {
    if (!kind) kind = 'cases';
    // params may be a querystring without leading '?', or empty — prefer explicit params, otherwise use current location.search
    let qs = '';
    if (params && typeof params === 'string' && params.length) qs = params.startsWith('?') ? params : ('?' + params);
    else qs = window.location.search || '';
    const url = '/api/report/' + (kind === 'crimes' ? 'crimes/csv' : 'cases/csv') + qs;
    // create a link to download
    const a = document.createElement('a');
    a.href = url;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch (e) { console.error('exportSearchCsv failed', e); alert('Export failed'); }
};
