// Wizard controller: single-page steps, autosave to localStorage, quick-skip links and summary/save handlers.
(function(){
  // Wizard steps (login handled on separate page)
  const steps = [
    { id: 'step-dashboard', title: 'Dashboard' },
    { id: 'step-crime', title: 'Crime Record' },
    { id: 'step-case', title: 'Case Management' }
  ];

  // Ensure user is authenticated; if not, send to the login page
  try {
    if (!localStorage.getItem('crm_loggedIn')) {
      window.location.href = 'login.html';
      return;
    }
  } catch (e) {
    window.location.href = 'login.html';
    return;
  }

  // start index: respect saved wizard_step; if none, start at dashboard (0)
  let idx = Number(localStorage.getItem('wizard_step'));
  if (isNaN(idx) || idx < 0 || idx >= steps.length) idx = 0;
  const quickLinks = document.getElementById('quickLinks');
  const currentRole = (localStorage.getItem('crm_user_role') || '').trim();

  function renderQuickLinks(){
    if (!quickLinks) return;
    quickLinks.innerHTML = '';
    steps.forEach((s,i)=>{
      const a = document.createElement('button');
      a.className = 'btn btn-sm btn-outline-secondary';
      a.textContent = (i+1) + '. ' + s.title;
      a.addEventListener('click', ()=> goTo(i));
      quickLinks.appendChild(a);
    });
  }

  function updateUI(){
    steps.forEach((s,i)=>{
      const el = document.getElementById(s.id);
      if (!el) return;
      if (i === idx) el.classList.remove('d-none'); else el.classList.add('d-none');
    });
    // persist current step
    localStorage.setItem('wizard_step', String(idx));
    // update quick links active state
    Array.from(quickLinks.children).forEach((c,i)=>{
      c.classList.toggle('btn-primary', i===idx);
      c.classList.toggle('text-white', i===idx);
      c.classList.toggle('btn-outline-secondary', i!==idx);
    });
    // update step indicator and prev/next buttons if present
    const stepIndicator = document.getElementById('stepIndicator');
    if (stepIndicator) stepIndicator.textContent = `Step ${idx+1} / ${steps.length}`;
    const prevBtn = document.getElementById('prevStepBtn');
    const nextBtn = document.getElementById('nextStepBtn');
    if (prevBtn) prevBtn.disabled = (idx === 0);
    if (nextBtn) nextBtn.disabled = (idx === steps.length - 1);
    // when reaching dashboard, refresh counters from app.js
    if (steps[idx].id === 'step-dashboard' && typeof window.renderDashboard === 'function') {
      try { syncDashboardToInline(); } catch(e){ console.warn(e); }
    }
    // when reaching crimes list, refresh crime list
    if (steps[idx].id === 'step-crime' && typeof window.renderCrimes === 'function') window.renderCrimes();
    if (steps[idx].id === 'step-case' && typeof window.renderCasesList === 'function') window.renderCasesList();
    // no inline login in the wizard; authentication is required before viewing
  }

  function goTo(i){ idx = Math.max(0, Math.min(steps.length-1, i)); updateUI(); }
  function next(){ if(idx < steps.length-1){ goTo(idx+1); } }
  function prev(){ if(idx > 0) goTo(idx-1); }

  // navigation is done via quick-links and inline buttons (gotoCrime/gotoCase)

  // login moved to separate page; wizard expects user to be authenticated

  // logout button
  document.getElementById('logoutBtn').addEventListener('click', ()=>{ localStorage.removeItem('crm_loggedIn'); localStorage.removeItem('crm_user'); localStorage.removeItem('wizard_progress'); window.location.href = 'login.html'; });

  // quick navigation shortcuts from dashboard (adjusted indexes: dashboard=0, crime=1, case=2)
  const gotoCrimeBtn = document.getElementById('gotoCrime'); if (gotoCrimeBtn) gotoCrimeBtn.addEventListener('click', ()=> goTo(1));
  const gotoCaseBtn = document.getElementById('gotoCase'); if (gotoCaseBtn) gotoCaseBtn.addEventListener('click', ()=> goTo(2));

  // Autosave / restore helpers
  function saveProgress(){
    try{
      const crimeForm = document.getElementById('crimeForm');
      const caseForm = document.getElementById('caseForm');
      const data = { crime: {}, case: {} };
      if (crimeForm){
        data.crime.crimeDate = document.getElementById('crimeDate').value || '';
        data.crime.crimeTime = document.getElementById('crimeTime').value || '';
        data.crime.crimeType = document.getElementById('crimeType').value || '';
        data.crime.crimeLocation = document.getElementById('crimeLocation').value || '';
        data.crime.crimeDesc = document.getElementById('crimeDesc').value || '';
        data.crime.victims = Array.from(document.querySelectorAll('.victim-block')).map(b=>({ name: b.querySelector('.victim-name')?.value||'', age: b.querySelector('.victim-age')?.value||'', gender: b.querySelector('.victim-gender')?.value||'', contact: b.querySelector('.victim-contact')?.value||'' }));
      }
      if (caseForm){
        data.case.caseId = document.getElementById('caseId').value || '';
        data.case.caseTitle = document.getElementById('caseTitle').value || '';
        data.case.caseOfficer = document.getElementById('caseOfficer').value || '';
        data.case.caseStatus = document.getElementById('caseStatus').value || '';
        data.case.casePriority = document.getElementById('casePriority').value || '';
        data.case.caseReportDate = document.getElementById('caseReportDate').value || '';
        data.case.caseInvestigationStart = document.getElementById('caseInvestigationStart').value || '';
        data.case.caseExpectedResolution = document.getElementById('caseExpectedResolution').value || '';
        data.case.caseRelatedCrime = document.getElementById('caseRelatedCrime').value || '';
        data.case.caseNotes = document.getElementById('caseNotes').value || '';
      }
      localStorage.setItem('wizard_progress', JSON.stringify(data));
    }catch(e){ console.warn('saveProgress', e); }
  }

  function restoreProgress(){
    try{
      const raw = localStorage.getItem('wizard_progress'); if (!raw) return;
      const data = JSON.parse(raw);
      if (data.crime){
        if (document.getElementById('crimeDate')) document.getElementById('crimeDate').value = data.crime.crimeDate || '';
        if (document.getElementById('crimeTime')) document.getElementById('crimeTime').value = data.crime.crimeTime || '';
        if (document.getElementById('crimeType')) document.getElementById('crimeType').value = data.crime.crimeType || '';
        if (document.getElementById('crimeLocation')) document.getElementById('crimeLocation').value = data.crime.crimeLocation || '';
        if (document.getElementById('crimeDesc')) document.getElementById('crimeDesc').value = data.crime.crimeDesc || '';
        if (Array.isArray(data.crime.victims) && data.crime.victims.length){
          const container = document.getElementById('victimsContainer'); container.innerHTML = '';
          data.crime.victims.forEach(v => {
            const block = createVictimBlockInline(v); container.appendChild(block);
          });
        }
      }
      if (data.case){
        if (document.getElementById('caseId')) document.getElementById('caseId').value = data.case.caseId || '';
        if (document.getElementById('caseTitle')) document.getElementById('caseTitle').value = data.case.caseTitle || '';
        if (document.getElementById('caseOfficer')) document.getElementById('caseOfficer').value = data.case.caseOfficer || '';
        if (document.getElementById('caseStatus')) document.getElementById('caseStatus').value = data.case.caseStatus || '';
        if (document.getElementById('casePriority')) document.getElementById('casePriority').value = data.case.casePriority || '';
        if (document.getElementById('caseReportDate')) document.getElementById('caseReportDate').value = data.case.caseReportDate || '';
        if (document.getElementById('caseInvestigationStart')) document.getElementById('caseInvestigationStart').value = data.case.caseInvestigationStart || '';
        if (document.getElementById('caseExpectedResolution')) document.getElementById('caseExpectedResolution').value = data.case.caseExpectedResolution || '';
        if (document.getElementById('caseRelatedCrime')) document.getElementById('caseRelatedCrime').value = data.case.caseRelatedCrime || '';
        if (document.getElementById('caseNotes')) document.getElementById('caseNotes').value = data.case.caseNotes || '';
      }
    }catch(e){ console.warn('restoreProgress', e); }
  }

  // create a victim block for restore (simple version, similar to app.js createVictimBlock)
  function createVictimBlockInline(values){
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
    // bind remove
    wrapper.querySelector('.remove-victim').addEventListener('click', ()=>{ wrapper.remove(); });
    return wrapper;
  }

  // Escape helper
  function escapeHtml(str){ if (!str && str !== 0) return ''; return String(str).replace(/[&<>"]+/g, ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]||ch)); }

  // Mirror of app.js local saves for crimes/cases (simple local-only save)
  function loadLocalCrimes(){ return JSON.parse(localStorage.getItem('crm_crimes') || '[]'); }
  function saveLocalCrimes(arr){ localStorage.setItem('crm_crimes', JSON.stringify(arr)); }
  function saveCrimeLocal(record){ const arr = loadLocalCrimes(); const idx = arr.findIndex(r=>r.id==record.id); if (idx>=0) arr[idx]=record; else arr.unshift(record); saveLocalCrimes(arr); }

  function loadLocalCases(){ return JSON.parse(localStorage.getItem('crm_cases') || '[]'); }
  function saveLocalCases(arr){ localStorage.setItem('crm_cases', JSON.stringify(arr)); }
  function saveCaseLocal(record){ const arr = loadLocalCases(); const idx = arr.findIndex(r=>r.id==record.id); if (idx>=0) arr[idx]=record; else arr.unshift(record); saveLocalCases(arr); }

  // Summary step removed — saving is handled from Crime/Case forms and Records/Cases pages

  // Save handlers for summary buttons
  document.addEventListener('DOMContentLoaded', function(){
    // wire optional save buttons if present (some pages include summary/save controls, others don't)
    const saveBothBtn = document.getElementById('saveBothBtn');
    if (saveBothBtn) {
      // If the user is not an Officer, we only allow saving the crime part here.
      if (currentRole !== 'Officer') {
        saveBothBtn.addEventListener('click', async ()=>{
          await doSaveCrime(); alert('Saved crime locally. You do not have permission to save cases.'); if (typeof window.renderDashboard === 'function') window.renderDashboard(); saveProgress();
        });
      } else {
        saveBothBtn.addEventListener('click', async ()=>{
          await doSaveCrime(); await doSaveCase(); alert('Saved crime and case locally.'); if (typeof window.renderDashboard === 'function') window.renderDashboard(); saveProgress();
        });
      }
    }
    const saveCrimeBtn = document.getElementById('saveCrimeBtn');
    if (saveCrimeBtn) {
      saveCrimeBtn.addEventListener('click', async ()=>{ await doSaveCrime(); alert('Saved crime locally.'); if (typeof window.renderCrimes === 'function') window.renderCrimes(); saveProgress(); });
    }
    // Case save buttons: hide/disable for non-Officers (defense in depth)
    const saveCaseBtn = document.getElementById('saveCaseBtn');
    if (saveCaseBtn) {
      if (currentRole !== 'Officer') {
        // hide the button for non-officers
        saveCaseBtn.classList.add('d-none');
      } else {
        saveCaseBtn.addEventListener('click', async ()=>{ await doSaveCase(); alert('Saved case locally.'); if (typeof window.renderCasesList === 'function') window.renderCasesList(); saveProgress(); });
      }
    }

    // Save case inline button
    const saveCaseInline = document.getElementById('saveCaseInline');
    if (saveCaseInline) {
      if (currentRole !== 'Officer') {
        saveCaseInline.classList.add('d-none');
      } else {
        saveCaseInline.addEventListener('click', async ()=>{ await doSaveCase(); alert('Case saved locally'); if (typeof window.renderCasesList === 'function') window.renderCasesList(); });
      }
    }

    // Wire add victim if not already present (use app.js helpers where possible)
    if (typeof window.setupVictimControls === 'function') {
      try { window.setupVictimControls(); } catch(e){}
    } else {
      // ensure at least one victim block exists
      const vc = document.getElementById('victimsContainer'); if (vc && vc.children.length === 0) { vc.appendChild(createVictimBlockInline({})); }
    }

    // restore progress if present
    restoreProgress();
    renderQuickLinks();
    updateUI();
    // wire prev/next buttons
    const prevBtn = document.getElementById('prevStepBtn'); if (prevBtn) prevBtn.addEventListener('click', prev);
    const nextBtn = document.getElementById('nextStepBtn'); if (nextBtn) nextBtn.addEventListener('click', next);
  });

  // doSaveCrime: collect values and save to localStorage (mimic app.submitCrime but without server calls)
  async function doSaveCrime(){
    const date = document.getElementById('crimeDate')?.value || '';
    const time = document.getElementById('crimeTime')?.value || '';
    const crimeType = document.getElementById('crimeType')?.value || '';
    const location = document.getElementById('crimeLocation')?.value || '';
    const desc = document.getElementById('crimeDesc')?.value || '';
    const victimBlocks = Array.from(document.querySelectorAll('.victim-block'));
    const victims = victimBlocks.map(block => ({ name: (block.querySelector('.victim-name')?.value || '').trim(), age: block.querySelector('.victim-age')?.value || null, gender: block.querySelector('.victim-gender')?.value || null, contact: (block.querySelector('.victim-contact')?.value || '').trim() })).filter(v=>v.name||v.contact||v.age||v.gender);
    const evidence = window.pendingEvidence || [];
    const id = document.getElementById('crimeId').value || String(Date.now());
    const record = { id, date, time, type: crimeType || null, location, desc, victim: Array.isArray(victims) && victims.length===1 ? victims[0] : victims, evidence: evidence.slice(), createdBy: localStorage.getItem('crm_user') || 'unknown' };
    saveCrimeLocal(record);
    // refresh lists and reset forms optionally
    return record;
  }

  // doSaveCase: collect values and save
  async function doSaveCase(){
    // defensive role check: only Officers may save cases
    const role = (localStorage.getItem('crm_user_role') || '').trim();
    if (role !== 'Officer') {
      alert('You do not have permission to create or modify cases. Only Officers may perform this action.');
      return null;
    }
    let id = document.getElementById('caseId')?.value || '';
    const title = document.getElementById('caseTitle')?.value.trim() || '';
    const officer = document.getElementById('caseOfficer')?.value.trim() || '';
    const status = document.getElementById('caseStatus')?.value || 'Open';
    const priority = document.getElementById('casePriority')?.value || 'Medium';
    const related = document.getElementById('caseRelatedCrime')?.value.trim() || '';
    const notes = document.getElementById('caseNotes')?.value.trim() || '';
    const reportDate = document.getElementById('caseReportDate')?.value || '';
    const investigationStart = document.getElementById('caseInvestigationStart')?.value || '';
    const expectedResolution = document.getElementById('caseExpectedResolution')?.value || '';
    const isNew = !id;
    if (isNew) {
      // generate CASE-YYYYMMDD-0001 id similar to app.js
      const pad = (v,n=2)=>String(v).padStart(n,'0'); const d=new Date(); const y=d.getFullYear(); const m=pad(d.getMonth()+1); const day=pad(d.getDate()); const base = `CASE-${y}${m}${day}-`;
      const arr = loadLocalCases(); let maxSeq=0; arr.forEach(c=>{ if(c&&c.id&&String(c.id).startsWith(base)){ const seq=parseInt(String(c.id).slice(base.length),10); if(!isNaN(seq)&&seq>maxSeq) maxSeq=seq; }});
      const next = String(maxSeq+1).padStart(4,'0'); id = base + next; if (document.getElementById('caseId')) document.getElementById('caseId').value = id;
    }
    const record = { id, title, officer, status, priority, related, notes, reportDate, investigationStart, expectedResolution, createdBy: localStorage.getItem('crm_user') || 'unknown' };
    saveCaseLocal(record);
    return record;
  }

  // copy dashboard rendering into the inline dashboard (small adapter)
  function syncDashboardToInline(){
    try{
      const crimes = JSON.parse(localStorage.getItem('crm_crimes')||'[]');
      const cases = JSON.parse(localStorage.getItem('crm_cases')||'[]');
      document.getElementById('statRecords_w').textContent = crimes.length || 0;
      const victimCount = crimes.reduce((acc,c)=>{ if (!c) return acc; if (Array.isArray(c.victim)) return acc + c.victim.length; if (c.victim && typeof c.victim === 'object') return acc + 1; return acc; },0);
      document.getElementById('statVictims_w').textContent = victimCount;
      const evidenceCount = crimes.reduce((acc,c)=>acc + (Array.isArray(c.evidence)? c.evidence.length:0),0);
      document.getElementById('statEvidence_w').textContent = evidenceCount;
      document.getElementById('statCases_w').textContent = cases.length || 0;
      // type breakdown
      const typeCounts = crimes.reduce((acc,c)=>{ const t = (c&&c.type)? c.type: 'Unknown'; acc[t]=(acc[t]||0)+1; return acc; },{});
      const typeEl = document.getElementById('typeBreakdown_w'); typeEl.innerHTML = Object.keys(typeCounts).map(k=>`<li class="list-group-item d-flex justify-content-between align-items-center">${escapeHtml(k)}<span class="badge bg-primary rounded-pill">${typeCounts[k]}</span></li>`).join('')|| '<li class="list-group-item text-muted">No data</li>';
      // case status
      const statusCounts = cases.reduce((acc,c)=>{ const s = c.status || 'Open'; acc[s] = (acc[s]||0)+1; return acc; },{});
      const statusEl = document.getElementById('caseStatusBreakdown_w'); statusEl.innerHTML = Object.keys(statusCounts).map(k=>`<li class="list-group-item d-flex justify-content-between align-items-center">${escapeHtml(k)}<span class="badge bg-success rounded-pill">${statusCounts[k]}</span></li>`).join('') || '<li class="list-group-item text-muted">No cases</li>';
      // recent records
      const recentRecordsEl = document.getElementById('recentRecords_w'); recentRecordsEl.innerHTML = (crimes.slice(0,25).map(c=> `
        <div class="list-group-item d-flex justify-content-between align-items-start">
          <div>
            <div><strong>${escapeHtml(c.type||c.location||'Record')}</strong></div>
            <div class="small text-muted">${escapeHtml(c.date||'')} · ${escapeHtml(c.time||'')} · ${escapeHtml(c.location||'')}</div>
          </div>
          <div class="text-end">
            <button class="btn btn-sm btn-outline-secondary mb-1" onclick="downloadCrimeJSON('${c.id}')">Download</button>
            <button class="btn btn-sm btn-outline-secondary mb-1" onclick="printCrime('${c.id}')">Print</button>
            <button class="btn btn-sm btn-outline-primary mb-1" onclick="editCrime('${c.id}')">Edit</button>
            <button class="btn btn-sm btn-outline-danger" onclick="deleteCrime('${c.id}')">Delete</button>
          </div>
        </div>`).join('')) || '<div class="text-muted p-2">No recent records</div>';
      const recentCasesEl = document.getElementById('recentCases_w'); recentCasesEl.innerHTML = (cases.slice(0,25).map(c=> `<div class="list-group-item d-flex justify-content-between align-items-start"><div><div><strong>${escapeHtml(c.title||'Case')}</strong></div><div class="small text-muted">Officer: ${escapeHtml(c.officer||'')} · ${escapeHtml(c.status||'')}</div></div><div class="text-end"><button class="btn btn-sm btn-outline-primary mb-1" onclick="editCase('${c.id}')">Edit</button></div></div>`).join('')) || '<div class="text-muted p-2">No recent cases</div>';
    }catch(e){ console.warn('syncDashboardToInline error', e); }
  }

})();
