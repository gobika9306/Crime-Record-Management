// Improved frontend logic: inline validation, 12-hour time picker integration, edit/delete and backend persistence with local fallback.
(function(){
  try {
  const API_BASE = 'http://localhost:8080/api'; // adjust to your Java backend base URL
  let editingId = null;
  const LOCATION_SUGGESTIONS = [
    'Coimbatore','Karur','Dharapuram','Karaiyur, Dharapuram','Near Town Hall','Main St, City Center','Bus Stand','Railway Station','Opposite Hospital'
  ];

  // Helper: safe fetch to server; returns parsed JSON or throws
  async function serverFetch(path, method = 'GET', body) {
    const url = `${API_BASE}${path}`;
    const opts = { method, headers: { 'Content-Type': 'application/json' }, credentials: 'include' };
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
    // Minimal client-side checks: require username and password only (dev-friendly)
    if (!username) { setInvalid(document.getElementById('username'), 'Enter username'); return; }
    if (!password) { setInvalid(document.getElementById('password'), 'Enter a password'); return; }

    // Proceed with local/demo login behavior (this copy is a restored build; server-first logic exists in other served copies)
    try {
      localStorage.setItem('crm_loggedIn', 'true');
      localStorage.setItem('crm_user', username);
      try { localStorage.setItem('crm_user_role', role); } catch(e) { localStorage.setItem('crm_user_role','Officer'); }
      try { localStorage.setItem('wizard_step', '0'); } catch(e) {}
      window.location.href = 'dashboard.html';
    } catch (err) {
      console.error('loginUser: failed to set login or redirect', err);
      alert('Login failed due to a browser error. Check console for details.');
    }
  };

  window.logout = function logout() {
    localStorage.removeItem('crm_loggedIn');
    localStorage.removeItem('crm_user');
    localStorage.removeItem('crm_user_role');
    window.location.href = 'login.html';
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

    let hasError = false;
    if (!date) { setInvalid(document.getElementById('crimeDate'), 'Please select a date'); hasError = true; }
    if (!time) { setInvalid(document.getElementById('crimeTime'), 'Please select a time'); hasError = true; }
    if (!crimeType) { setInvalid(document.getElementById('crimeType'), 'Please select a crime type'); hasError = true; }
    if (!location) { setInvalid(document.getElementById('crimeLocation'), 'Please enter a location'); hasError = true; }
    if (!victims.length) { setInvalid(document.querySelector('.victim-name'), 'At least one victim is required'); hasError = true; }
    if (hasError) return;

    const evidence = window.pendingEvidence || [];

    const record = {
      id: id || String(Date.now()),
      date, time, type: crimeType || null, location, desc,
      // if exactly one victim, keep older single-object shape for compatibility
      victim: Array.isArray(victims) && victims.length === 1 ? victims[0] : victims,
      evidence: evidence.slice(),
      createdBy: localStorage.getItem('crm_user') || 'unknown'
    };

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
    // set time via flatpickr if available, else set value
    if (window.crimeTimePicker) {
      try { window.crimeTimePicker.setDate(rec.time, true, 'h:i K'); } catch (e) { document.getElementById('crimeTime').value = rec.time; }
    } else {
      document.getElementById('crimeTime').value = rec.time || '';
    }
    // load evidence previews/staging so edit preserves attachments
    window.pendingEvidence = Array.isArray(rec.evidence) ? rec.evidence.slice() : [];
    renderEvidencePreviews(window.pendingEvidence || []);
    // show map marker if coordinates present
    try { if (rec.lat && rec.lon) updateCrimeMap(rec.lat, rec.lon); } catch (e) {}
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
    const crimes = loadLocal();
    if (!crimes.length) {
      container.innerHTML = '<p class="text-muted">No records yet.</p>';
      return;
    }
    const html = crimes.map(c => `
      <div class="crime-item mb-3 p-3 border rounded bg-white">
        <div class="d-flex justify-content-between align-items-start">
          <div>
            <strong>${escapeHtml(c.type ? c.type + ' — ' + c.location : c.location)}</strong>
            <div class="small text-muted">${escapeHtml(c.date)} · ${escapeHtml(c.time)}</div>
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
      </div>
    `).join('');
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
        if (selectedIndex >= 0 && items[selectedIndex]) {
          ev.preventDefault();
          input.value = items[selectedIndex].textContent;
          container.style.display = 'none';
        }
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

  // Map helpers: initialize a Leaflet map for case location, pan & geocode support
  (function(){
    // Keep map instance and marker on window so pages can interact
    window._caseMap = null;
    window._caseMapMarker = null;

    window.initCaseMap = function initCaseMap() {
      try {
        const el = document.getElementById('caseMap');
        if (!el) return;
        // avoid re-initializing
        if (window._caseMap) return;
        // create map centered at a modest default (India center) and add OpenStreetMap tiles
        window._caseMap = L.map(el).setView([11.0, 77.0], 10);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap contributors'
        }).addTo(window._caseMap);

        // add click handler to set lat/lon inputs and place marker
        window._caseMap.on('click', function(ev){
          try { const lat = ev.latlng.lat; const lon = ev.latlng.lng; window.panToLatLon(lat, lon); } catch(e){}
        });

        // if form has existing lat/lon values, show marker
        try {
          const lat = document.getElementById('caseLat')?.value;
          const lon = document.getElementById('caseLon')?.value;
          if (lat && lon) window.panToLatLon(parseFloat(lat), parseFloat(lon));
        } catch(e){}
      } catch (e) { console.warn('initCaseMap failed', e); }
    };

    window.panToLatLon = function panToLatLon(lat, lon) {
      try {
        if (!lat || !lon) return;
        if (!window._caseMap) {
          // if map not initialized yet, try to init
          try { window.initCaseMap(); } catch(e){}
          if (!window._caseMap) return;
        }
        const ll = [parseFloat(lat), parseFloat(lon)];
        window._caseMap.setView(ll, 15);
        if (window._caseMapMarker) {
          window._caseMapMarker.setLatLng(ll);
        } else {
          window._caseMapMarker = L.marker(ll).addTo(window._caseMap);
        }
        // write back to hidden inputs if present
        try { if (document.getElementById('caseLat')) document.getElementById('caseLat').value = String(lat); } catch(e){}
        try { if (document.getElementById('caseLon')) document.getElementById('caseLon').value = String(lon); } catch(e){}
      } catch (e) { console.warn('panToLatLon failed', e); }
    };

    window.geocodeAndPan = async function geocodeAndPan(query) {
      try {
        if (!query || !String(query).trim()) return false;
        const q = encodeURIComponent(String(query).trim());
        const url = `https://nominatim.openstreetmap.org/search?format=json&q=${q}&limit=5`;
        const resp = await fetch(url, { headers: { 'Accept': 'application/json' } });
        if (!resp.ok) return false;
        const results = await resp.json();
        if (!results || !results.length) return false;
        const r = results[0];
        const lat = parseFloat(r.lat); const lon = parseFloat(r.lon);
        window.panToLatLon(lat, lon);
        return true;
      } catch (e) { console.warn('geocodeAndPan failed', e); return false; }
    };

    // alias used by crime form to update map when editing
    window.updateCrimeMap = function updateCrimeMap(lat, lon) { try { window.panToLatLon(lat, lon); } catch(e){} };
  })();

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
        try {
          // normalize any legacy role strings stored in localStorage (map 'User' -> 'Officer')
          try {
            const raw = localStorage.getItem('crm_user_role');
            console.debug('role before normalization:', raw);
            const norm = (function(r){ if (!r) return 'Officer'; const s = String(r).replace(/^ROLE_/, '').trim().toLowerCase(); if (s === 'admin' || s === 'administrator') return 'Admin'; return 'Officer'; })(raw);
            localStorage.setItem('crm_user_role', norm);
            console.debug('role after normalization:', localStorage.getItem('crm_user_role'));
          } catch (e) { console.warn('role normalization failed', e); }
          // run migration from crm_crimes -> crm_cases if applicable and then render the list
          try {
            if (typeof window.migrateCrimesToCases === 'function') {
              console.debug('Running migrateCrimesToCases()');
              window.migrateCrimesToCases();
            }
          } catch (e) { console.warn('migrateCrimesToCases() threw', e); }
          try {
            if (typeof window.renderCasesList === 'function') {
              console.debug('Calling renderCasesList() after migration');
              window.renderCasesList();
            }
          } catch (e) { console.warn('renderCasesList() threw', e); }
        } catch(e) {}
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
    const idx = arr.findIndex(r => r.id == record.id);
    if (idx >= 0) arr[idx] = record; else arr.unshift(record);
    saveCasesLocal(arr);
    try { if (typeof window.renderCasesList === 'function') window.renderCasesList(); } catch(e){}
  }
  function deleteCaseLocal(id) { const arr = loadCasesLocal().filter(r => r.id != id); saveCasesLocal(arr); try { if (typeof window.renderCasesList === 'function') window.renderCasesList(); } catch(e){} }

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
      try { rec.completedAt = new Date().toISOString(); } catch(e){}
      completed.unshift(rec);
      saveCompletedCasesLocal(completed);
      if (typeof window.renderCasesList === 'function') window.renderCasesList();
      return true;
    } catch (e) { console.warn('moveCaseToCompleted failed', e); return false; }
  }

  // One-time migration: if there are crime records in `crm_crimes` but no `crm_cases`,
  // create basic case records from crimes and back up existing crm_cases.
  window.migrateCrimesToCases = function migrateCrimesToCases() {
    try {
      const existing = JSON.parse(localStorage.getItem('crm_cases') || '[]');
      if (existing && existing.length) return; // nothing to do
      const crimes = JSON.parse(localStorage.getItem('crm_crimes') || '[]');
      if (!crimes || !crimes.length) return;
      // backup any existing (even empty) cases key
      localStorage.setItem('crm_cases_backup_' + Date.now(), localStorage.getItem('crm_cases') || '[]');
      const mapped = crimes.map((c, i) => {
        const baseId = c.id || ('CR-' + Date.now() + '-' + i);
        return {
          id: 'CASE-' + baseId,
          title: (c.type ? (c.type + ' — ') : '') + (c.location || 'Case'),
          officer: localStorage.getItem('crm_user') || '',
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
    const headers = lines[0].split(/,(?=(?:[^"]*"[^\"]*")*[^\"]*$)/).map(h => h.replace(/^\s*"|"\s*$/g, '').trim());
    const out = [];
    for (let i=1;i<lines.length;i++) {
      const row = lines[i];
      const cols = row.split(/,(?=(?:[^"]*"[^\"]*")*[^\"]*$)/).map(v => v.trim().replace(/^"|"$/g, '').replace(/""/g, '"'));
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
          try { if (idx >= 0) await updateCase(rec.id, rec); else await createCase(rec); } catch(e) {}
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
    // Build a styled HTML wrapper which html2pdf will render
    const wrapper = document.createElement('div');
    wrapper.style.padding = '8mm 6mm';
    wrapper.style.fontFamily = 'Arial, Helvetica, sans-serif';
    wrapper.style.color = '#222';

    // Header: inline SVG logo + title/meta
    const header = document.createElement('div');
    header.style.display = 'flex';
    header.style.alignItems = 'center';
    header.style.justifyContent = 'space-between';
    header.style.marginBottom = '6mm';

    // Inline SVG logo (keeps PDF self-contained)
    const logo = document.createElement('div');
    logo.innerHTML = `
      <svg width="120" height="40" viewBox="0 0 120 40" xmlns="http://www.w3.org/2000/svg">
        <rect rx="6" width="120" height="40" fill="#0d6efd" />
        <text x="14" y="26" font-family="Arial, Helvetica, sans-serif" font-size="14" fill="#fff">CRM</text>
        <text x="56" y="26" font-family="Arial, Helvetica, sans-serif" font-size="10" fill="#fff">Police Records</text>
      </svg>
    `;
    logo.style.flex = '0 0 auto';
    header.appendChild(logo);

    const meta = document.createElement('div');
    meta.style.textAlign = 'right';
    meta.innerHTML = `<div style="font-size:14pt;font-weight:700;">Cases Export</div><div style="font-size:9pt;color:#555;">Generated: ${escapeHtml(new Date().toLocaleString())}</div><div style="font-size:8pt;color:#666;margin-top:2px;">Generated by: ${escapeHtml(localStorage.getItem('crm_user') || 'unknown')} (${escapeHtml(localStorage.getItem('crm_user_role') || 'Officer')})</div>`;
    header.appendChild(meta);
    wrapper.appendChild(header);

    // Table with light styling, optimized for PDF width
    const table = document.createElement('table');
    table.style.width = '100%';
    table.style.borderCollapse = 'collapse';
    table.style.fontSize = '9pt';
    table.style.pageBreakInside = 'auto';

    const thead = document.createElement('thead');
    const headers = ['ID','Title','Officer','Status','Priority','Related','Notes','Report Date','Investigation Start','Expected Resolution','Created By','Created At'];
    const tr = document.createElement('tr');
    headers.forEach(h => {
      const th = document.createElement('th');
      th.textContent = h;
      th.style.borderBottom = '1px solid #bbb';
      th.style.padding = '4px 6px';
      th.style.textAlign = 'left';
      th.style.background = '#f7f7f7';
      th.style.fontSize = '9pt';
      tr.appendChild(th);
    });
    thead.appendChild(tr);
    table.appendChild(thead);

    const tb = document.createElement('tbody');
    for (const c of cases) {
      const r = document.createElement('tr');
      const vals = [c.id, c.title, c.officer, c.status, c.priority, c.related, (c.notes||'').replace(/\n/g, ' '), c.reportDate, c.investigationStart, c.expectedResolution, c.createdBy, c.createdAt];
      vals.forEach(v => {
        const td = document.createElement('td');
        td.textContent = v || '';
        td.style.borderBottom = '1px solid #eee';
        td.style.padding = '4px 6px';
        td.style.verticalAlign = 'top';
        td.style.wordBreak = 'break-word';
        r.appendChild(td);
      });
      tb.appendChild(r);
    }
    table.appendChild(tb);
    wrapper.appendChild(table);

    // PDF options
    try {
      const filename = 'cases_export_' + (new Date().toISOString().slice(0,10)) + '.pdf';
      const opt = { margin: [10, 8, 12, 8], filename: filename, image: { type: 'jpeg', quality: 0.95 }, html2canvas: { scale: 2, useCORS: true }, jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' } };

      // Use html2pdf's toPdf() hook so we can add footer page numbers before saving
      const worker = window.html2pdf().from(wrapper).set(opt).toPdf();
      worker.get('pdf').then(function (pdf) {
        try {
          const total = pdf.internal.getNumberOfPages();
          const pageHeight = pdf.internal.pageSize.getHeight();
          for (let i = 1; i <= total; i++) {
            pdf.setPage(i);
            pdf.setFontSize(9);
            pdf.setTextColor(100);
            const leftText = `Generated by: ${localStorage.getItem('crm_user') || 'unknown'}`;
            const rightText = `Page ${i} / ${total}`;
            // left footer
            pdf.text(leftText, 10, pageHeight - 8);
            // right footer (aligned to right)
            const textWidth = pdf.getTextWidth(rightText);
            pdf.text(rightText, pdf.internal.pageSize.getWidth() - 10 - textWidth, pageHeight - 8);
          }
        } catch (e) {
          console.warn('Failed to add footers to PDF', e);
        }
      }).save();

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
  let id = document.getElementById('caseId').value || null;
    const title = document.getElementById('caseTitle').value.trim();
    const officer = document.getElementById('caseOfficer').value.trim();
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
    const isNew = !id;
    if (isNew) {
      try { id = generateCaseId(); } catch (e) { id = String(Date.now()); }
      // persist generated id back to the form so user sees it
      const idEl = document.getElementById('caseId'); if (idEl) idEl.value = id;
    }
  const record = { id: id, title, officer, status, priority, related, notes, reportDate, investigationStart, expectedResolution };
    // attach audit info
    if (isNew) { record.createdBy = localStorage.getItem('crm_user') || 'unknown'; record.createdAt = new Date().toISOString(); }
    else { record.updatedBy = localStorage.getItem('crm_user') || 'unknown'; record.updatedAt = new Date().toISOString(); }
    // include optional lat/lon if present in hidden inputs
    try {
      const lat = (document.getElementById('caseLat') && document.getElementById('caseLat').value) ? document.getElementById('caseLat').value : null;
      const lon = (document.getElementById('caseLon') && document.getElementById('caseLon').value) ? document.getElementById('caseLon').value : null;
      if (lat) record.lat = lat;
      if (lon) record.lon = lon;
    } catch(e) {}
    let savedRec = null;
    if (isNew) savedRec = await createCase(record); else savedRec = await updateCase(id, record);
    // reset form
    form.reset(); document.getElementById('caseId').value = '';
    // If the case is completed, move it into completed-cases store
    try {
      const final = savedRec || record;
      if (final && (final.status === 'Completed' || String((document.getElementById('caseStatus')?.value||'')).toLowerCase() === 'completed')) {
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
      serverFetch(`/cases/${id}`).then(srv => { if ((srv.priority === 'Critical' || srv.status === 'Investigating') && !request2FA(srv.id)) { alert('2FA verification failed. Access denied.'); return; } if (document.getElementById('caseForm')) populateCaseForm(srv); else window.location.href = 'case.html?edit=' + encodeURIComponent(id); }).catch(() => alert('Case not found'));
    }
  };

  function populateCaseForm(rec) {
    if (!rec) return;
    document.getElementById('caseId').value = rec.id || '';
    document.getElementById('caseTitle').value = rec.title || rec.caseTitle || '';
    document.getElementById('caseOfficer').value = rec.officer || rec.caseOfficer || '';
    document.getElementById('caseStatus').value = rec.status || rec.caseStatus || 'Open';
    // populate priority if present, else default to Medium
    const pEl = document.getElementById('casePriority'); if (pEl) pEl.value = rec.priority || rec.casePriority || 'Medium';
    document.getElementById('caseRelatedCrime').value = rec.related || '';
    document.getElementById('caseNotes').value = rec.notes || '';
    // milestone dates (optional)
    const rEl = document.getElementById('caseReportDate'); if (rEl) rEl.value = rec.reportDate || rec.caseReportDate || '';
    const sEl = document.getElementById('caseInvestigationStart'); if (sEl) sEl.value = rec.investigationStart || rec.caseInvestigationStart || '';
    const eEl = document.getElementById('caseExpectedResolution'); if (eEl) eEl.value = rec.expectedResolution || rec.caseExpectedResolution || '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  window.deleteCase = async function deleteCase(id) {
    const role = localStorage.getItem('crm_user_role') || 'Officer';
    if (role !== 'Officer') { alert('Only Officers may delete cases.'); return; }
    if (!confirm('Delete this case?')) return;
    await removeCase(id);
    if (typeof window.renderCasesList === 'function') window.renderCasesList();
  };

  // Render dashboard: stats, breakdowns and recent lists with filters
  window.renderDashboard = function renderDashboard() {
    try {
      const crimes = loadLocal();
      const cases = loadCasesLocal();

      // totals
      document.getElementById('statRecords').textContent = crimes.length || 0;
      // victims total (count entries in victims arrays or single objects)
      const victimCount = crimes.reduce((acc, c) => {
        if (!c) return acc;
        if (Array.isArray(c.victim)) return acc + c.victim.length;
        if (c.victim && typeof c.victim === 'object') return acc + 1;
        return acc;
      }, 0);
      document.getElementById('statVictims').textContent = victimCount;
      // evidence total
      const evidenceCount = crimes.reduce((acc, c) => acc + (Array.isArray(c.evidence) ? c.evidence.length : 0), 0);
      document.getElementById('statEvidence').textContent = evidenceCount;
      document.getElementById('statCases').textContent = cases.length || 0;

      // breakdown by crime type
      const typeCounts = crimes.reduce((acc, c) => {
        const t = (c && c.type) ? c.type : 'Unknown';
        acc[t] = (acc[t] || 0) + 1; return acc;
      }, {});
      const typeEl = document.getElementById('typeBreakdown'); if (typeEl) {
        typeEl.innerHTML = Object.keys(typeCounts).sort((a,b)=>typeCounts[b]-typeCounts[a]).map(k=>
          `<li class="list-group-item d-flex justify-content-between align-items-center">${escapeHtml(k)}<span class="badge bg-primary rounded-pill">${typeCounts[k]}</span></li>`
        ).join('');
      }

      // breakdown by case status
      const statusCounts = cases.reduce((acc, c) => { const s = c.status || 'Open'; acc[s] = (acc[s]||0)+1; return acc; }, {});
      const statusHtml = Object.keys(statusCounts).sort((a,b)=>statusCounts[b]-statusCounts[a]).map(k=>
        `<li class="list-group-item d-flex justify-content-between align-items-center case-status-item" data-status="${escapeHtml(k)}" style="cursor:pointer">${escapeHtml(k)}<span class="badge bg-success rounded-pill">${statusCounts[k]}</span></li>`
      ).join('');
      // populate standard dashboard element
      const statusEl = document.getElementById('caseStatusBreakdown'); if (statusEl) { statusEl.innerHTML = statusHtml; }
      // populate wizard/dashboard widget if present (ids with _w)
      const statusElW = document.getElementById('caseStatusBreakdown_w'); if (statusElW) { statusElW.innerHTML = statusHtml; }
      // attach click handlers to each status item (works for both dashboard and wizard)
      Array.from(document.querySelectorAll('.case-status-item')).forEach(li => {
        // avoid binding multiple times
        if (li._boundCaseStatus) return;
        li.addEventListener('click', (ev) => {
          const st = li.getAttribute('data-status');
          if (!st) return;
          // If we're already on the cases page, just re-render with the filter
          try {
            const current = (window.location.pathname || '').split('/').pop();
            if (current && (current === 'cases.html' || current === 'case.html')) {
              // call renderCasesList with filter if available
              try { window.renderCasesList(st); } catch(e) {}
              return;
            }
          } catch(e) {}
          // otherwise navigate to cases page with status query param
          window.goToCasesWithFilter(st);
        });
        li._boundCaseStatus = true;
      });

      // recent records with optional search
      const recentRecordsEl = document.getElementById('recentRecords');
      const q = (document.getElementById('recordSearch')?.value || '').toLowerCase().trim();
      const filtered = crimes.filter(c => {
        if (!q) return true;
        const hay = [c.type, c.location, c.desc, c.date, c.time].filter(Boolean).join(' ').toLowerCase();
        if (hay.includes(q)) return true;
        // check victims
        if (c.victim) {
          if (Array.isArray(c.victim)) {
            if (c.victim.some(v => (v.name||'').toLowerCase().includes(q))) return true;
          } else if ((c.victim.name||'').toLowerCase().includes(q)) return true;
        }
        return false;
      }).slice(0, 25);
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
      const filteredCases = cases.filter(cs => { if (!statusFilter) return true; return (cs.status||'').toLowerCase() === statusFilter.toLowerCase(); }).slice(0,25);
      if (recentCasesEl) {
        if (!filteredCases.length) recentCasesEl.innerHTML = '<div class="text-muted p-2">No recent cases</div>';
        else {
          const role = localStorage.getItem('crm_user_role') || 'Officer';
          recentCasesEl.innerHTML = filteredCases.map(c=>{
            const statusParam = encodeURIComponent('open,investigating');
            return `
          <div class="list-group-item d-flex justify-content-between align-items-start">
            <div>
              <div><strong>${escapeHtml(c.title||'Case')}</strong></div>
              <div class="small text-muted">Officer: ${escapeHtml(c.officer||'')} · ${escapeHtml(c.status||'')}</div>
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

      // wire simple events once
      const search = document.getElementById('recordSearch'); if (search && !search._boundDashboard) { search.addEventListener('input', () => renderDashboard()); search._boundDashboard = true; }
      const csf = document.getElementById('caseStatusFilter'); if (csf && !csf._boundDashboard) { csf.addEventListener('change', () => renderDashboard()); csf._boundDashboard = true; }
      const clear = document.getElementById('clearDashboardFilters'); if (clear && !clear._boundDashboard) { clear.addEventListener('click', () => { if (search) search.value=''; if (csf) csf.value=''; renderDashboard(); }); clear._boundDashboard = true; }

    } catch (err) {
      console.error('renderDashboard error', err);
    }
  };

  } catch (e) {
    console.error('app.js top-level error', e);
  }
})();
