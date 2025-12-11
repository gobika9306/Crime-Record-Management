// Map visualization for crime records using Leaflet + MarkerCluster
(function(){
  const API_BASE = 'http://localhost:8080/api';
  let map, markers;
  let allCrimes = [];

  function escapeHtml(str) {
    if (!str && str !== 0) return '';
    return String(str).replace(/[&<>"']/g, function(ch){
      return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch];
    });
  }

  async function fetchCrimes() {
    try {
      const res = await fetch(`${API_BASE}/crimes/geo`, { credentials: 'include' });
      if (!res.ok) throw new Error('Failed to fetch crimes');
      return await res.json();
    } catch (e) {
      console.error('fetchCrimes error:', e);
      // Fallback: try to read from localStorage (crm_crimes) so map works offline or when API unavailable
      try {
        const raw = localStorage.getItem('crm_crimes');
        if (!raw) return [];
        const arr = JSON.parse(raw || '[]');
        // normalize lat/lon fields if coordinates stored under other keys
        return arr.map(c => {
          const out = Object.assign({}, c);
          if (out.lat === undefined && out.latitude !== undefined) out.lat = parseFloat(out.latitude);
          if (out.lon === undefined && out.longitude !== undefined) out.lon = parseFloat(out.longitude);
          if (out.lat !== undefined) out.lat = out.lat === '' ? null : Number(out.lat);
          if (out.lon !== undefined) out.lon = out.lon === '' ? null : Number(out.lon);
          return out;
        });
      } catch (err) {
        console.error('fetchCrimes fallback localStorage parse failed', err);
        return [];
      }
    }
  }

  function initMap() {
    // Initialize map centered on default location (adjust as needed)
    map = L.map('map').setView([11.0168, 76.9558], 12); // Coimbatore, India

    // Add OpenStreetMap tile layer
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19
    }).addTo(map);

    // Initialize marker cluster group
    markers = L.markerClusterGroup({
      maxClusterRadius: 50,
      spiderfyOnMaxZoom: true,
      showCoverageOnHover: false,
      zoomToBoundsOnClick: true
    });

    map.addLayer(markers);
  }

  function createPopupContent(crime) {
    const type = escapeHtml(crime.type || 'Unknown');
    const location = escapeHtml(crime.location || '');
    const date = escapeHtml(crime.date || '');
    const time = escapeHtml(crime.time || '');
    const desc = escapeHtml((crime.desc || '').slice(0, 100));
    
    return `
      <div style="min-width: 200px;">
        <strong>${type}</strong><br>
        <small class="text-muted">${date} ${time}</small><br>
        <div class="mt-1"><strong>Location:</strong> ${location}</div>
        ${desc ? `<div class="mt-1 small">${desc}${crime.desc.length > 100 ? '...' : ''}</div>` : ''}
        <div class="mt-2">
          <a href="crime.html?edit=${encodeURIComponent(crime.id)}" class="btn btn-sm btn-primary">View Details</a>
        </div>
      </div>
    `;
  }

  function renderMarkers(crimes) {
    markers.clearLayers();
    
    const filtered = crimes.filter(c => {
      const typeFilter = document.getElementById('filterType').value;
      if (typeFilter && c.type !== typeFilter) return false;
      return c.lat != null && c.lon != null;
    });

    filtered.forEach(crime => {
      const marker = L.marker([crime.lat, crime.lon]);
      marker.bindPopup(createPopupContent(crime));
      markers.addLayer(marker);
    });

    // Update count badge
    document.getElementById('crimeCount').textContent = `${filtered.length} crime${filtered.length !== 1 ? 's' : ''} on map`;

    // Auto-fit bounds if markers exist
    if (filtered.length > 0) {
      try {
        map.fitBounds(markers.getBounds(), { padding: [50, 50] });
      } catch(e) {
        // fallback if bounds calculation fails
      }
    }
  }

  async function loadAndRenderCrimes() {
    allCrimes = await fetchCrimes();
    renderMarkers(allCrimes);
  }

  function centerOnMyLocation() {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lon = position.coords.longitude;
        map.setView([lat, lon], 14);
        
        // Add a temporary marker for "you are here"
        const userMarker = L.marker([lat, lon], {
          icon: L.icon({
            iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-blue.png',
            shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
            iconSize: [25, 41],
            iconAnchor: [12, 41],
            popupAnchor: [1, -34],
            shadowSize: [41, 41]
          })
        });
        userMarker.bindPopup('<strong>You are here</strong>').openPopup();
        userMarker.addTo(map);
      },
      (error) => {
        console.error('Geolocation error:', error);
        alert('Unable to retrieve your location');
      },
      { timeout: 5000 }
    );
  }

  // Geocode a free-text location and pan the map to the result.
  // Exposed as `window.geocodeAndPan` so other scripts can call it.
  window.geocodeAndPan = async function(query) {
    if (!query || !query.trim()) return;
    const q = String(query).trim();
    try {
      // Use Nominatim OpenStreetMap search (no API key required).
      const url = 'https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + encodeURIComponent(q);
      const res = await fetch(url, { headers: { 'Accept-Language': 'en' } });
      if (!res.ok) throw new Error('Geocoding service error');
      const data = await res.json();
      if (!Array.isArray(data) || data.length === 0) {
        alert('Location not found');
        return;
      }
      const item = data[0];
      const lat = parseFloat(item.lat);
      const lon = parseFloat(item.lon);
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        try {
          if (!map) initMap();
          map.setView([lat, lon], 15);
          // maintain a dedicated pin for the geocoded location so forms can read coords
          try {
            if (window.crimePinMarker && window.crimePinMap && window.crimePinMap === map) {
              map.removeLayer(window.crimePinMarker);
            }
          } catch (e) {}
          const pinIcon = L.icon({
            iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-red.png',
            shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
            iconSize: [25,41], iconAnchor: [12,41], popupAnchor: [1,-34], shadowSize: [41,41]
          });
          window.crimePinMarker = L.marker([lat, lon], { icon: pinIcon }).addTo(map);
          window.crimePinMap = map;
          // update any form hidden fields if present
          try { const latEl = document.getElementById('crimeLat'); if (latEl) latEl.value = String(lat); } catch(e) {}
          try { const lonEl = document.getElementById('crimeLon'); if (lonEl) lonEl.value = String(lon); } catch(e) {}
          try { const latEl2 = document.getElementById('caseLat'); if (latEl2) latEl2.value = String(lat); } catch(e) {}
          try { const lonEl2 = document.getElementById('caseLon'); if (lonEl2) lonEl2.value = String(lon); } catch(e) {}
          try { const pinTxt = document.getElementById('pinCoords'); if (pinTxt) pinTxt.textContent = `Lat: ${lat.toFixed(5)}, Lon: ${lon.toFixed(5)}`; } catch(e) {}
          // open a small popup on the pin with the display name
          try { if (window.crimePinMarker) window.crimePinMarker.bindPopup(item.display_name || q).openPopup(); } catch(e) {}
        } catch (err) {
          console.warn('geocodeAndPan: failed to pan or add marker', err);
        }
      } else {
        alert('Location not found');
      }
    } catch (err) {
      console.error('geocodeAndPan error', err);
      alert('Unable to resolve location');
    }
  };

  // Initialize on DOM ready
  document.addEventListener('DOMContentLoaded', async function() {
    // Check login (basic client-side check)
    try {
      const logged = localStorage.getItem('crm_loggedIn');
      if (!logged) {
        window.location.href = 'login.html';
        return;
      }
    } catch(e) {}

    initMap();
    await loadAndRenderCrimes();

    // Wire up controls
    document.getElementById('filterType').addEventListener('change', () => {
      renderMarkers(allCrimes);
    });

    document.getElementById('centerMapBtn').addEventListener('click', centerOnMyLocation);
    
    document.getElementById('refreshMapBtn').addEventListener('click', async () => {
      await loadAndRenderCrimes();
    });
  });
})();
