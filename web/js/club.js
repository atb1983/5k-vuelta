(async () => {
  // Hide the global page loader even if main.js is slow to start.
  try { document.body.classList.add('vk-loaded'); } catch {}
  const host = document.getElementById('club-content');
  if (!host) return;
  const slug = (location.pathname.split('/').filter(Boolean).pop() || '').toLowerCase();
  const pinIcon = '<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>';
  const badgeIcon = '<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/></svg>';
  const globeIcon = '<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.5 2.5 3.8 5.5 3.8 9S14.5 18.5 12 21c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z"/></svg>';
  const activityIcon = '<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h4l2.5-7 5 14 2.5-7h4"/></svg>';
  const trophyIcon = '<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M7 6H4v1a4 4 0 0 0 4 4"/><path d="M17 6h3v1a4 4 0 0 1-4 4"/></svg>';
  const usersIcon = '<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>';
  const heartIcon = '<svg class="vk-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>';
  const formatCount = (n) => Number(n || 0).toLocaleString('es-ES');
  const renderEmpty = (name) => {
    const label = name || slug.replace(/-/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()) || 'Club';
    const verifyParams = new URLSearchParams({ nombre: label });
    if (slug && slug !== 'club.html') verifyParams.set('club', slug);
    const verifyHref = `/verificar-club?${verifyParams.toString()}`;
    document.title = `${label} · 5K La Vuelta Verde`;
    host.innerHTML = `
      <div class="vk-page-head">
        <p class="vk-eyebrow">Club</p>
        <h1>${escapeHtml(label)}</h1>
      </div>
      <section class="vk-card">
        <p class="vk-help">Este club todavía no tiene página en 5K La Vuelta Verde.</p>
        <div class="vk-actions">
          <a class="vk-btn vk-btn-primary" href="/results/">Ver resultados</a>
          <a class="vk-btn" href="/">Ir al inicio</a>
        </div>
      </section>
      <section class="vk-card vk-club-verify-card">
        <h2 class="vk-section-title"><span class="vk-icon-badge" aria-hidden="true">${badgeIcon}</span>¿Quieres verificar este club?</h2>
        <p class="vk-help">Si eres responsable o representante del club, envía una solicitud desde el formulario. Revisaremos los datos para añadirlo al directorio verificado.</p>
        <div class="vk-actions">
          <a class="vk-btn vk-btn-primary" href="${verifyHref}">Solicitar verificación</a>
          <a class="vk-btn" href="/contact">Página de contacto</a>
        </div>
      </section>`;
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
    const typeLabel = { running: 'Club / grupo de running', athletics: 'Atletismo', trail: 'Trail', other: 'Otro' }[c.type] || c.type || 'Club';
    document.title = `${c.name} · 5K La Vuelta Verde`;
    const logo = c.logoUrl
      ? `<img src="${escapeHtml(c.logoUrl)}" alt="${escapeHtml(c.name)}" class="vk-club-public-logo">`
      : `<div class="vk-club-public-badge">${escapeHtml((c.name || '?').slice(0, 2).toUpperCase())}</div>`;
    const hasResults = Number(c.participantsCount || 0) > 0 || Number(c.volunteersCount || 0) > 0;
    const stravaAction = c.stravaUrl
      ? `<a class="vk-btn vk-club-action" href="${escapeHtml(c.stravaUrl)}" target="_blank" rel="noopener noreferrer">${activityIcon}<span>Strava</span><span class="vk-club-action-state is-on">Disponible</span></a>`
      : `<span class="vk-btn vk-club-action is-off" aria-disabled="true" title="Este club no tiene Strava configurado">${activityIcon}<span>Strava</span><span class="vk-club-action-state">No disponible</span></span>`;
    const resultsAction = hasResults
      ? `<a class="vk-btn vk-club-action" href="/results/">${trophyIcon}<span>Ver resultados</span><span class="vk-club-action-state is-on">Disponible</span></a>`
      : `<span class="vk-btn vk-club-action is-off" aria-disabled="true" title="Este club aún no tiene resultados">${trophyIcon}<span>Ver resultados</span><span class="vk-club-action-state">Sin resultados</span></span>`;
    host.innerHTML = `
      <div class="vk-page-head vk-club-page-head">
        <p class="vk-eyebrow">${badgeIcon}Club verificado</p>
        <div class="vk-club-head">
          <div class="vk-club-head-logo">${logo}</div>
          <div class="vk-club-head-text">
            <h1>${escapeHtml(c.name)}</h1>
            <p class="vk-club-meta">${pinIcon}<span>${escapeHtml(typeLabel)}</span>${c.location ? `<span aria-hidden="true">·</span><span>${escapeHtml(c.location)}</span>` : ''}</p>
          </div>
        </div>
      </div>
      <section class="vk-card vk-club-hero">
        ${c.description ? `<p class="vk-club-description">${escapeHtml(c.description)}</p>` : ''}
        <div class="vk-club-stats" aria-label="Participación del club">
          <div class="vk-club-stat">
            <span class="vk-club-stat-icon" aria-hidden="true">${usersIcon}</span>
            <span class="vk-club-stat-body"><strong>${formatCount(c.participantsCount)}</strong><span>Corredores</span></span>
          </div>
          <div class="vk-club-stat">
            <span class="vk-club-stat-icon" aria-hidden="true">${heartIcon}</span>
            <span class="vk-club-stat-body"><strong>${formatCount(c.volunteersCount)}</strong><span>Voluntarios</span></span>
          </div>
        </div>
        <div class="vk-actions vk-club-actions">
          ${c.website ? `<a class="vk-btn vk-btn-primary" href="${escapeHtml(c.website)}" target="_blank" rel="noopener noreferrer">${globeIcon}Web</a>` : ''}
          ${stravaAction}
          ${resultsAction}
        </div>
        <p class="vk-club-verified-note">${badgeIcon}Club verificado en el directorio de 5K La Vuelta Verde.</p>
      </section>`;
  } catch (e) {
    clearTimeout(timer);
    console.error('club load failed', e);
    host.innerHTML = '<p class="vk-help">No se pudo cargar el club.</p>';
  }
  function escapeHtml(s){ return String(s||'').replace(/[&<>"']/g, (m)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m])); }
})();
