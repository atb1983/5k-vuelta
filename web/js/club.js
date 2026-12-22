(async () => {
  const host = document.getElementById('club-content');
  if (!host) return;
  const slug = (location.pathname.split('/').filter(Boolean).pop() || '').toLowerCase();
  const renderEmpty = (name) => {
    const label = name || slug.replace(/-/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()) || 'Club';
    document.title = `${label} · 5K La Vuelta Verde`;
    host.innerHTML = `
      <div class="vk-club-public vk-club-public--empty">
        <div class="vk-club-public-badge" aria-hidden="true">?</div>
        <h1>${escapeHtml(label)}</h1>
        <p class="vk-help">Este club todavía no tiene página en 5K La Vuelta Verde.</p>
        <div class="vk-actions">
          <a class="vk-btn" href="/results/">Ver resultados</a>
          <a class="vk-btn" href="/">Ir al inicio</a>
        </div>
      </div>`;
  };
  if (!slug || slug === 'club.html') { renderEmpty('Club'); return; }
  const timer = setTimeout(() => { if (host.textContent.includes('Cargando')) host.innerHTML = '<p class="vk-help">Tiempo de espera agotado.</p>'; }, 8000);
  try {
    let c = null;
    const dataEl = document.getElementById('club-data');
    if (dataEl && dataEl.textContent && dataEl.textContent.trim()) {
      try { c = JSON.parse(dataEl.textContent); } catch { c = null; }
    }
    if (!c) {
      const metaEl = document.querySelector('meta[name="club-data"]');
      if (metaEl && metaEl.content) {
        try { c = JSON.parse(metaEl.content); } catch { c = null; }
      }
    }
    if (!c) {
      const res = await fetch(`/api/5k-verde/clubs/${encodeURIComponent(slug)}`, { credentials: 'same-origin', cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      clearTimeout(timer);
      if (!res.ok || !data.club) { renderEmpty(); return; }
      c = data.club;
    }
    clearTimeout(timer);
    if (!c) { renderEmpty(); return; }
    const typeLabel = { running: 'Club / grupo de running', athletics: 'Atletismo', trail: 'Trail', other: 'Otro' }[c.type] || c.type;
    document.title = `${c.name} · 5K La Vuelta Verde`;
    host.innerHTML = `
      <div class="vk-club-public">
        ${c.logoUrl ? `<img src="${escapeHtml(c.logoUrl)}" alt="${escapeHtml(c.name)}" class="vk-club-public-logo">` : `<div class="vk-club-public-badge">${escapeHtml((c.name || '?').slice(0,2).toUpperCase())}</div>`}
        <h1>${escapeHtml(c.name)}</h1>
        <p class="vk-help">${escapeHtml(typeLabel)}${c.location ? ' · ' + escapeHtml(c.location) : ''}</p>
        <div class="vk-actions">
          ${c.website ? `<a class="vk-btn" href="${escapeHtml(c.website)}" target="_blank" rel="noopener noreferrer">Web</a>` : ''}
          ${c.stravaUrl ? `<a class="vk-btn" href="${escapeHtml(c.stravaUrl)}" target="_blank" rel="noopener noreferrer">Strava</a>` : ''}
        </div>
      </div>`;
  } catch (e) {
    clearTimeout(timer);
    console.error('club load failed', e);
    host.innerHTML = '<p class="vk-help">No se pudo cargar el club.</p>';
  }
  function escapeHtml(s){ return String(s||'').replace(/[&<>"']/g, (m)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m])); }
})();
