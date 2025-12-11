// Lightweight theme toggle: persists selection in localStorage and applies a data-theme attribute
(function(){
  const KEY = 'crm_theme';
  function applyTheme(t) {
    try {
      if (!t) t = 'dark';
      document.documentElement.setAttribute('data-theme', t);
      try { localStorage.setItem(KEY, t); } catch(e){}
      updateButton();
    } catch(e) { console.warn('applyTheme error', e); }
  }

  function currentTheme() {
    return document.documentElement.getAttribute('data-theme') || (localStorage.getItem(KEY) || 'dark');
  }

  function toggleTheme() {
    const now = currentTheme() === 'light' ? 'dark' : 'light';
    applyTheme(now);
  }

  function updateButton() {
    const btns = Array.from(document.querySelectorAll('#themeToggle'));
    btns.forEach(btn => {
      try {
        const t = currentTheme();
        if (t === 'light') {
          btn.innerHTML = '🌞';
          btn.title = 'Switch to dark theme';
          btn.className = 'btn btn-sm btn-outline-dark';
        } else {
          btn.innerHTML = '🌙';
          btn.title = 'Switch to light theme';
          btn.className = 'btn btn-sm btn-outline-light';
        }
      } catch(e){}
    });
  }

  document.addEventListener('DOMContentLoaded', function(){
    // apply saved theme (default to light per user request)
    const saved = localStorage.getItem(KEY) || 'light';
    applyTheme(saved);

    // wire click handlers for any toggle buttons present
    const btns = Array.from(document.querySelectorAll('#themeToggle'));
    btns.forEach(btn => {
      try {
        btn.addEventListener('click', function(e){
          e.preventDefault(); toggleTheme();
        });
      } catch(e){}
    });
  });

  // expose for debugging
  window.crmTheme = { applyTheme, toggleTheme, currentTheme };
})();
