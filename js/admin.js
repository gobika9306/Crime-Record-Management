// Admin frontend helpers: stats, user management, audit viewer
(function(){
  const ADMIN_API = '/api'; // relative API base; backend should expose /api/admin endpoints

  // Helper: safe JSON fetch with credentials
  async function fetchJson(path, opts) {
    try {
      const res = await fetch(path, Object.assign({ credentials: 'include' }, opts || {}));
      if (!res.ok) throw new Error('Server error ' + res.status);
      return await res.json();
    } catch (e) {
      throw e;
    }
  }

  // Update totals: try server /api/admin/stats then fallback to localStorage
  window.adminUpdateTotals = async function adminUpdateTotals() {
    try {
      // try server-first
      try {
        const data = await fetchJson(ADMIN_API + '/admin/stats', { method: 'GET' });
        if (data) {
          document.getElementById('totalUsers').textContent = data.totalUsers || 0;
          document.getElementById('activeUsers').textContent = data.activeUsers || 0;
          document.getElementById('totalCrimes').textContent = data.totalCrimes || 0;
          document.getElementById('totalCases').textContent = data.totalCases || 0;
          return;
        }
      } catch (e) {
        // ignore server error and fall back
      }
      // fallback to localStorage-derived stats
      const users = JSON.parse(localStorage.getItem('crm_users') || '[]') || [];
      const crimes = JSON.parse(localStorage.getItem('crm_crimes') || '[]') || [];
      const cases = JSON.parse(localStorage.getItem('crm_cases') || '[]') || [];
      const activeUsers = users.filter(u => u.enabled !== false).length || (users.length ? users.length : 1);
      document.getElementById('totalUsers').textContent = users.length ? users.length : '1+';
      document.getElementById('activeUsers').textContent = activeUsers || 1;
      document.getElementById('totalCrimes').textContent = crimes.length || 0;
      document.getElementById('totalCases').textContent = cases.length || 0;
    } catch (err) {
      console.warn('adminUpdateTotals failed', err);
    }
  };

  // User Manager
  window.openUserManager = function openUserManager() {
    try {
      const modalEl = document.getElementById('userManagerModal');
      const modal = new bootstrap.Modal(modalEl);
      modal.show();
      loadUserList();
    } catch (e) { console.warn('openUserManager failed', e); }
  };

  async function loadUserList() {
    const tbody = document.getElementById('userListBody');
    if (!tbody) return;
    tbody.innerHTML = '<tr><td colspan="4" class="text-muted">Loading...</td></tr>';
    try {
      // try server first
      try {
        const users = await fetchJson(ADMIN_API + '/admin/users', { method: 'GET' });
        if (Array.isArray(users)) { renderUsers(users); return; }
      } catch (e) { /* server not available */ }
      // fallback: localStorage 'crm_users'
      const usersLocal = JSON.parse(localStorage.getItem('crm_users') || '[]') || [];
      renderUsers(usersLocal);
    } catch (err) {
      tbody.innerHTML = '<tr><td colspan="4" class="text-danger">Failed to load users</td></tr>';
      console.warn('loadUserList error', err);
    }
  }

  function renderUsers(users) {
    const tbody = document.getElementById('userListBody');
    if (!tbody) return;
    if (!users || !users.length) {
      tbody.innerHTML = '<tr><td colspan="4" class="text-muted">No users found</td></tr>'; return;
    }
    tbody.innerHTML = users.map(u => {
      const id = encodeURIComponent(u.id || u.username || ('u-' + (Math.random()*1e6|0)));
      const roles = (u.roles || u.authorities || u.rolesString || '').toString();
      const enabled = (u.enabled === false) ? 'No' : 'Yes';
      return `<tr>
        <td>${escapeHtml(u.id || '')}</td>
        <td>${escapeHtml(u.username || u.name || '')}</td>
        <td>${escapeHtml(roles)}</td>
        <td class="text-end">
          <button class="btn btn-sm btn-outline-primary me-1" onclick="adminEditUser('${id}')">Edit</button>
          <button class="btn btn-sm btn-outline-danger" onclick="adminDeleteUser('${id}')">Delete</button>
        </td>
      </tr>`;
    }).join('');
  }

  // Basic helpers for escaping and ids
  function escapeHtml(str) { if (str === undefined || str === null) return ''; return String(str).replace(/[&<>'\"]/g, s => ({'&':'&amp;','<':'&lt;','>':'&gt;','\'':'&#39;','"':'&quot;'}[s] || s)); }

  // Edit user: populate form with selected user's data (from localStorage or server)
  window.adminEditUser = function adminEditUser(encodedId) {
    try {
      const id = decodeURIComponent(encodedId);
      // find in localStorage first
      const usersLocal = JSON.parse(localStorage.getItem('crm_users') || '[]') || [];
      const found = usersLocal.find(u => String(u.id) === String(id) || String(u.username) === String(id));
      if (found) {
        populateUserForm(found);
        // switch to edit tab
        document.querySelector('#tab-edit-btn').click();
        return;
      }
      // otherwise try server
      fetchJson(ADMIN_API + '/admin/users/' + encodeURIComponent(id), { method: 'GET' }).then(u => {
        populateUserForm(u || {});
        document.querySelector('#tab-edit-btn').click();
      }).catch(() => {
        document.getElementById('userManagerError').classList.remove('d-none');
        document.getElementById('userManagerError').textContent = 'User not found.';
      });
    } catch (e) { console.warn('adminEditUser', e); }
  };

  function populateUserForm(u) {
    try {
      document.getElementById('userForm').dataset.editId = u.id || '';
      document.getElementById('userUsername').value = u.username || '';
      document.getElementById('userRoles').value = (u.roles || u.authorities || u.rolesString || '').toString();
      document.getElementById('userPassword').value = '';
      document.getElementById('userEnabled').checked = (u.enabled !== false);
    } catch (e) {}
  }

  // Delete user (best-effort): server then local
  window.adminDeleteUser = async function adminDeleteUser(encodedId) {
    try {
      if (!confirm('Delete this user?')) return;
      const id = decodeURIComponent(encodedId);
      try { await fetchJson(ADMIN_API + '/admin/users/' + encodeURIComponent(id), { method: 'DELETE' }); } catch (e) { /* ignore */ }
      // remove from localStorage
      try {
        const arr = JSON.parse(localStorage.getItem('crm_users') || '[]') || [];
        const filtered = arr.filter(u => String(u.id) !== String(id) && String(u.username) !== String(id));
        localStorage.setItem('crm_users', JSON.stringify(filtered));
      } catch (e) {}
      loadUserList();
      adminUpdateTotals();
    } catch (e) { console.warn('adminDeleteUser', e); }
  };

  // Create new user button
  document.addEventListener('DOMContentLoaded', function(){
    try {
      const createBtn = document.getElementById('userCreateBtn');
      if (createBtn) createBtn.addEventListener('click', function(){
        document.getElementById('userForm').dataset.editId = '';
        // Prefill example values as requested: display name, role and password
        document.getElementById('userUsername').value = 'Kumaran';
        document.getElementById('userPassword').value = 'password';
        // show a human-friendly role value
        document.getElementById('userRoles').value = 'Officer';
        document.getElementById('userEnabled').checked = true;
        document.querySelector('#tab-edit-btn').click();
      });

      const form = document.getElementById('userForm');
      if (form) form.addEventListener('submit', async function(ev){
        ev.preventDefault();
        const editId = form.dataset.editId || '';
        const username = document.getElementById('userUsername').value.trim();
        const password = document.getElementById('userPassword').value;
        const roles = document.getElementById('userRoles').value.trim();
        const enabled = document.getElementById('userEnabled').checked;
        if (!username) { alert('Enter username'); return; }
        const payload = { username, roles, enabled };
        if (password) payload.password = password;
        try {
          if (editId) {
            // try server update
            try { await fetchJson(ADMIN_API + '/admin/users/' + encodeURIComponent(editId), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }); } catch (e) { /* ignore */ }
            // update local copy
            const arr = JSON.parse(localStorage.getItem('crm_users') || '[]') || [];
            const idx = arr.findIndex(u => String(u.id) === String(editId) || String(u.username) === String(editId));
            const rec = Object.assign({}, arr[idx] || {}, payload, { id: editId });
            if (idx >= 0) arr[idx] = rec; else arr.unshift(rec);
            localStorage.setItem('crm_users', JSON.stringify(arr));
          } else {
            // create new
            try { await fetchJson(ADMIN_API + '/admin/users', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }); } catch (e) { /* ignore */ }
            const arr = JSON.parse(localStorage.getItem('crm_users') || '[]') || [];
            const id = 'u-' + Date.now();
            arr.unshift(Object.assign({}, payload, { id }));
            localStorage.setItem('crm_users', JSON.stringify(arr));
          }
          loadUserList();
          document.querySelector('#tab-list-btn').click();
          adminUpdateTotals();
        } catch (err) {
          console.warn('user save failed', err);
          document.getElementById('userManagerError').classList.remove('d-none');
          document.getElementById('userManagerError').textContent = 'Save failed';
        }
      });
    } catch (e) { console.warn('user manager init failed', e); }
  });

  // Audit viewer
  window.openAuditManager = function openAuditManager() {
    try {
      const modalEl = document.getElementById('auditModal');
      const modal = new bootstrap.Modal(modalEl);
      modal.show();
      loadAuditEntries();
    } catch (e) { console.warn('openAuditManager failed', e); }
  };

  async function loadAuditEntries() {
    const tbody = document.getElementById('auditTableBody');
    if (!tbody) return;
    tbody.innerHTML = '<tr><td colspan="5" class="text-muted">Loading...</td></tr>';
    try {
      try {
        const entries = await fetchJson(ADMIN_API + '/admin/audit', { method: 'GET' });
        if (Array.isArray(entries)) { renderAudit(entries); return; }
      } catch (e) { /* server unavailable */ }
      const local = JSON.parse(localStorage.getItem('crm_audit') || '[]') || [];
      renderAudit(local.slice().reverse());
    } catch (err) {
      tbody.innerHTML = '<tr><td colspan="5" class="text-danger">Failed to load audit logs</td></tr>';
    }
  }

  function renderAudit(entries) {
    const tbody = document.getElementById('auditTableBody');
    if (!tbody) return;
    if (!entries || !entries.length) { tbody.innerHTML = '<tr><td colspan="5" class="text-muted">No audit entries</td></tr>'; return; }
    tbody.innerHTML = entries.map(e => `
      <tr>
        <td>${escapeHtml(e.when || e.timestamp || '')}</td>
        <td>${escapeHtml(e.actor || e.user || '')}</td>
        <td>${escapeHtml(e.action || '')}</td>
        <td>${escapeHtml(e.target || '')}</td>
        <td class="small text-truncate" style="max-width:320px">${escapeHtml(e.details || e.message || '')}</td>
      </tr>
    `).join('');
  }

  // reload audit button
  document.addEventListener('DOMContentLoaded', function(){
    try {
      const rbtn = document.getElementById('reloadAuditBtn');
      if (rbtn) rbtn.addEventListener('click', loadAuditEntries);
    } catch (e) {}
  });

})();
// Admin UI: User Management frontend
(function(){
  // backend base URL (can be overridden from the page):
  // Set window.ADMIN_BACKEND_BASE = 'http://localhost:8080' in dev pages if needed.
  const BACKEND_BASE = (window.ADMIN_BACKEND_BASE && String(window.ADMIN_BACKEND_BASE).trim()) || 'http://localhost:8080';
  // API prefix for admin users
  const API_PREFIX = BACKEND_BASE + '/api/admin/users';

  async function apiFetch(path = '', method = 'GET', body) {
    const url = (path.startsWith('http') ? path : (API_PREFIX + path));
    const opts = { method, headers: { 'Content-Type': 'application/json' }, credentials: 'include' };
    if (body) opts.body = JSON.stringify(body);
    const res = await fetch(url, opts);
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    const text = await res.text().catch(()=>null);
    if (!res.ok) {
      // If server returned an HTML page (e.g., static 404), surface a clear message
      if (ct.includes('text/html') || (text && text.trim().startsWith('<')) ) {
        const e = new Error('Server returned an HTML error page');
        e.kind = 'html_error';
        e.status = res.status;
        e.html = text;
        e.backend = BACKEND_BASE;
        throw e;
      }
      // try parse JSON error body
      try {
        const j = text ? JSON.parse(text) : null;
        const msg = j && (j.error || j.message) ? (j.error || j.message) : ('HTTP ' + res.status + (text ? ': ' + text : ''));
        const e = new Error(msg);
        e.status = res.status;
        throw e;
      } catch (parseErr) {
        const e = new Error('HTTP ' + res.status + (text ? ': ' + text : ''));
        e.status = res.status;
        throw e;
      }
    }
    if (res.status === 204) return null;
    // Try parse JSON, otherwise return raw text
    try { return JSON.parse(text); } catch(e) { return text; }
  }

  // Check current session and role before showing admin UI
  async function checkAdminSession() {
    try {
      const res = await fetch('/api/auth/me', { method: 'GET', credentials: 'include' });
      if (!res.ok) {
        // not authenticated
        const t = await res.text().catch(()=>null);
        const msg = (t && t.includes('not_authenticated')) ? 'Not authenticated. Please login as an admin.' : ('HTTP ' + res.status);
        throw new Error(msg);
      }
      const j = await res.json().catch(()=>null);
      const roles = (j && j.roles) ? String(j.roles) : '';
      if (!roles.includes('ROLE_ADMIN')) throw new Error('You are not an admin. Please login with an admin account.');
      return true;
    } catch (e) {
      throw e;
    }
  }

  // Show the bootstrap modal (but only after verifying admin session)
  window.openUserManager = function openUserManager(){
    try {
      const el = document.getElementById('userManagerModal');
      if (!el) return alert('User manager not available');
      const mb = new bootstrap.Modal(el);
      // Verify session & role before loading users
      checkAdminSession().then(() => {
        mb.show();
        loadUsers().catch(err => { showUserError(err); });
      }).catch(err => {
        // show modal so user sees the helpful message area
        mb.show();
        showUserError(err || 'Not authorized');
      });
    } catch(e) { console.error('openUserManager', e); alert('Unable to open User Manager'); }
  };

  function showUserError(err) {
    try {
      const dst = document.getElementById('userManagerError');
      if (!dst) return;
      // If it's an HTML error we offer actionable buttons
      if (err && err.kind === 'html_error') {
        dst.innerHTML = `<div>Server responded with an HTML error (status ${err.status}). Ensure the backend is running at <strong>${escapeHtml(err.backend)}</strong>.</div>
          <div class="mt-2">
            <button class="btn btn-sm btn-outline-primary me-2" id="retryUsersBtn">Retry</button>
            <button class="btn btn-sm btn-outline-secondary me-2" id="openBackendBtn">Open Backend</button>
            <button class="btn btn-sm btn-outline-danger" id="showRawErrBtn">Show Raw Error</button>
          </div>
          <pre id="userManagerErrorRaw" class="mt-2 d-none" style="max-height:240px;overflow:auto;background:#f8f9fa;padding:8px;border-radius:4px;border:1px solid #e9ecef;"></pre>`;
        dst.classList.remove('d-none');
        document.getElementById('retryUsersBtn').addEventListener('click', () => { loadUsers().catch(showUserError); });
        document.getElementById('openBackendBtn').addEventListener('click', () => { try { window.open(err.backend + '/admin.html', '_blank'); } catch(e){ window.location.href = err.backend + '/admin.html'; } });
        document.getElementById('showRawErrBtn').addEventListener('click', () => { const p = document.getElementById('userManagerErrorRaw'); p.textContent = err.html || '(no body)'; p.classList.toggle('d-none'); });
        return;
      }
      const msg = String(err && err.message ? err.message : err);
      dst.textContent = msg;
      // If authentication/authorization issue, offer quick actions
      if (msg.toLowerCase().includes('not authenticated') || msg.toLowerCase().includes('not an admin') || msg.toLowerCase().includes('forbidden')) {
        dst.innerHTML = `<div>${escapeHtml(msg)}</div>
          <div class="mt-2">
            <button class="btn btn-sm btn-outline-primary me-2" id="openLoginBtn">Open Login</button>
            <button class="btn btn-sm btn-outline-secondary" id="retryAsAdminBtn">Retry</button>
          </div>`;
        dst.classList.remove('d-none');
        document.getElementById('openLoginBtn').addEventListener('click', () => { window.location.href = '/login.html'; });
        document.getElementById('retryAsAdminBtn').addEventListener('click', () => { clearUserError(); checkAdminSession().then(() => { loadUsers().catch(showUserError); }).catch(showUserError); });
        return;
      }
      dst.classList.remove('d-none');
    } catch(e){}
  }

  async function loadUsers(){
    clearUserError();
    const list = await apiFetch('','GET');
    renderUserList(list || []);
  }

  function clearUserError(){ const dst = document.getElementById('userManagerError'); if (dst) { dst.textContent = ''; dst.classList.add('d-none'); } }

  function renderUserList(users){
    const body = document.getElementById('userListBody');
    if (!body) return;
    if (!users || !users.length) { body.innerHTML = '<tr><td colspan="4" class="text-muted">No users found</td></tr>'; return; }
    body.innerHTML = users.map(u => `
      <tr>
        <td>${escapeHtml(String(u.id||''))}</td>
        <td>${escapeHtml(u.username||'')}</td>
        <td>${escapeHtml(u.roles||'')}</td>
        <td class="text-end">
          <button class="btn btn-sm btn-outline-primary me-1" onclick="window.adminEditUser('${escapeHtml(String(u.id||''))}')">Edit</button>
          <button class="btn btn-sm btn-outline-danger" onclick="window.adminDeleteUser('${escapeHtml(String(u.id||''))}')">Delete</button>
        </td>
      </tr>
    `).join('');
  }

  function escapeHtml(s){ if (s === null || s === undefined) return ''; return String(s).replace(/[&<>'"]/g, function(c){ return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]; }); }

  // open create user form
  window.adminCreateUser = function adminCreateUser(){
    const form = document.getElementById('userForm'); if (!form) return;
    form.reset(); form.dataset.editId = '';
    document.getElementById('userModalTitle').textContent = 'Create User';
    // ensure password placeholder/require
    document.getElementById('userPassword').required = true;
    const tab = new bootstrap.Tab(document.querySelector('#userManagerTabs a[href="#tab-edit"]')); tab.show();
  };

  window.adminEditUser = async function adminEditUser(id){
    try {
      clearUserError();
      const data = await apiFetch('/' + id, 'GET');
      const form = document.getElementById('userForm'); if (!form) return;
      form.dataset.editId = String(id);
      document.getElementById('userModalTitle').textContent = 'Edit User';
      document.getElementById('userUsername').value = data.username || '';
      document.getElementById('userPassword').value = '';
      document.getElementById('userRoles').value = data.roles || '';
      document.getElementById('userEnabled').checked = !!data.enabled;
      document.getElementById('userPassword').required = false;
      const tab = new bootstrap.Tab(document.querySelector('#userManagerTabs a[href="#tab-edit"]')); tab.show();
    } catch (e) { showUserError(e); }
  };

  window.adminSaveUser = async function adminSaveUser(e){
    if (e && e.preventDefault) e.preventDefault();
    try {
      clearUserError();
      const form = document.getElementById('userForm'); if (!form) return;
      const id = form.dataset.editId || '';
      const username = document.getElementById('userUsername').value.trim();
      const password = document.getElementById('userPassword').value;
      const roles = document.getElementById('userRoles').value.trim() || 'ROLE_OFFICER';
      const enabled = !!document.getElementById('userEnabled').checked;
      if (!username) return showUserError('Username is required');
      const payload = { username, roles, enabled };
      if (password) payload.password = password;
      if (id) {
        const updated = await apiFetch('/' + id, 'PUT', payload);
      } else {
        const created = await apiFetch('', 'POST', payload);
      }
      await loadUsers();
      // switch back to list tab
      const tab = new bootstrap.Tab(document.querySelector('#userManagerTabs a[href="#tab-list"]')); tab.show();
      // update dashboard totals if available
      try { if (typeof window.adminUpdateTotals === 'function') window.adminUpdateTotals(); } catch(e){}
    } catch (e) { showUserError(e); }
  };

  window.adminDeleteUser = async function adminDeleteUser(id){
    try {
      if (!confirm('Delete user id ' + id + '?')) return;
      await apiFetch('/' + id, 'DELETE');
      await loadUsers();
      try { if (typeof window.adminUpdateTotals === 'function') window.adminUpdateTotals(); } catch(e){}
    } catch (e) { showUserError(e); }
  };

  // Exposed for admin.html to trigger totals update
  window.adminUpdateTotals = async function adminUpdateTotals(){
    try {
      const users = await apiFetch('','GET');
      const total = (users && users.length) ? users.length : 0;
      const active = (users && users.filter && users.filter(u=>u.enabled).length) || 0;
      const elTotal = document.getElementById('totalUsers'); if (elTotal) elTotal.textContent = total || '0';
      const elActive = document.getElementById('activeUsers'); if (elActive) elActive.textContent = active || '0';
    } catch (e) {
      // keep existing local values if network fails
      console.warn('adminUpdateTotals failed', e);
    }
  };

  // wire form submit handlers when modal exists
  document.addEventListener('DOMContentLoaded', function(){
    const form = document.getElementById('userForm'); if (form) form.addEventListener('submit', window.adminSaveUser);
    const createBtn = document.getElementById('userCreateBtn'); if (createBtn) createBtn.addEventListener('click', window.adminCreateUser);
    // audit viewer wiring
    const reloadAuditBtn = document.getElementById('reloadAuditBtn'); if (reloadAuditBtn) reloadAuditBtn.addEventListener('click', () => { loadAuditLogs().catch(showAuditError); });
  });

  // --- Audit viewer functions ---
  async function loadAuditLogs() {
    clearAuditError();
    try {
      const url = BACKEND_BASE + '/api/admin/audit?limit=200';
      const res = await fetch(url, { method: 'GET', credentials: 'include' });
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      const text = await res.text().catch(()=>null);
      if (!res.ok) {
        if (ct.includes('text/html') || (text && text.trim().startsWith('<'))) {
          const e = new Error('Server returned an HTML error page'); e.kind='html_error'; e.status = res.status; e.html = text; e.backend = BACKEND_BASE; throw e;
        }
        try { const j = text ? JSON.parse(text) : null; throw new Error(j && (j.error || j.message) ? (j.error || j.message) : ('HTTP ' + res.status + (text?': '+text:''))); } catch(parseErr) { throw new Error('HTTP ' + res.status + (text?': '+text:'')); }
      }
      const data = (function(){ try{ return JSON.parse(text); }catch(e){ return []; } })();
      renderAuditTable(data || []);
    } catch (e) { showAuditError(e); throw e; }
  }

  function showAuditError(err) {
    const el = document.getElementById('auditError'); if (!el) return;
    if (err && err.kind === 'html_error') {
      el.innerHTML = `Server returned HTML error (status ${err.status}). Backend: <strong>${escapeHtml(err.backend)}</strong>
        <div class="mt-2"><button id="openBackendFromAudit" class="btn btn-sm btn-outline-secondary">Open Backend</button>
        <button id="retryAuditBtn" class="btn btn-sm btn-outline-primary ms-2">Retry</button></div>`;
      el.classList.remove('d-none');
      document.getElementById('openBackendFromAudit').addEventListener('click', () => { try { window.open(err.backend + '/admin.html', '_blank'); } catch(e){ window.location.href = err.backend + '/admin.html'; } });
      document.getElementById('retryAuditBtn').addEventListener('click', () => { loadAuditLogs().catch(showAuditError); });
      return;
    }
    el.textContent = String(err && err.message ? err.message : err); el.classList.remove('d-none');
  }
  function clearAuditError(){ const el = document.getElementById('auditError'); if (!el) return; el.textContent = ''; el.classList.add('d-none'); }

  function renderAuditTable(entries) {
    const body = document.getElementById('auditTableBody'); if (!body) return;
    if (!entries || !entries.length) { body.innerHTML = '<tr><td colspan="5" class="text-muted">No audit entries</td></tr>'; return; }
    body.innerHTML = (entries || []).map(e => `
      <tr>
        <td>${escapeHtml(e.timestamp ? new Date(e.timestamp).toLocaleString() : '')}</td>
        <td>${escapeHtml(e.actor || '')}</td>
        <td>${escapeHtml(e.action || '')}</td>
        <td>${escapeHtml((e.targetType || '') + (e.targetId ? ' ('+e.targetId+')' : ''))}</td>
        <td style="max-width:420px">${escapeHtml(e.details || '')}</td>
      </tr>
    `).join('');
  }

  window.openAuditManager = function openAuditManager(){
    try {
      clearAuditError();
      loadAuditLogs().catch(err=>{});
      const el = document.getElementById('auditModal');
      if (!el) return alert('Audit manager not available');
      const mb = new bootstrap.Modal(el); mb.show();
    } catch (e) { console.error('openAuditManager', e); alert('Unable to open Audit Manager'); }
  };

})();
