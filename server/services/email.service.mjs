function clean(value) {
  return String(value === undefined || value === null ? '' : value).replace(/\r\n?/g, '\n');
}

export function escapeHtml(value) {
  return clean(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildVerificationEmail({ runnerId = '', verifyUrl = '' } = {}) {
  const safeId = escapeHtml(runnerId);
  const safeUrl = escapeHtml(verifyUrl);
  const textId = clean(runnerId);
  const textUrl = clean(verifyUrl);
  return {
    subject: 'Verifica tu email de 5K La Vuelta Verde',
    html: `<p>Hola ${safeId},</p><p>Confirma tu email (caduca en 24 horas):</p><p><a href="${safeUrl}">${safeUrl}</a></p><p>Si no creaste la cuenta, ignora este mensaje.</p>`,
    text: `Hola ${textId},\n\nConfirma tu email (caduca en 24 horas): ${textUrl}\n\nSi no creaste la cuenta, ignora este mensaje.`,
  };
}

export function buildPasswordResetEmail({ runnerId = '', resetUrl = '' } = {}) {
  const safeId = escapeHtml(runnerId);
  const safeUrl = escapeHtml(resetUrl);
  const textId = clean(runnerId);
  const textUrl = clean(resetUrl);
  return {
    subject: 'Restablece tu contraseña de 5K La Vuelta Verde',
    html: `<p>Hola ${safeId},</p><p>Usa este enlace para restablecer tu contraseña (caduca en 1 hora):</p><p><a href="${safeUrl}">${safeUrl}</a></p><p>Si no lo solicitaste, ignora este mensaje.</p>`,
    text: `Hola ${textId},\n\nRestablece tu contraseña (caduca en 1 hora): ${textUrl}\n\nSi no lo solicitaste, ignora este mensaje.`,
  };
}

export function buildVolunteerEmail({ name = '', email = '', message = '', appInfo = '' } = {}) {
  const safeName = escapeHtml(name);
  const safeEmail = escapeHtml(email);
  const safeMessage = escapeHtml(message).replace(/\n/g, '<br>');
  const safeAppInfo = escapeHtml(appInfo).replace(/\n/g, '<br>');
  const infoHtml = safeAppInfo ? `<p><strong>Datos técnicos:</strong></p><p>${safeAppInfo}</p>` : '';
  const infoText = clean(appInfo).trim() ? `\n\nDatos técnicos:\n${clean(appInfo)}` : '';
  return {
    subject: 'Nuevo voluntario 5K La Vuelta Verde',
    html: `<p><strong>Nombre:</strong> ${safeName}</p><p><strong>Email:</strong> ${safeEmail}</p><p><strong>Mensaje:</strong></p><p>${safeMessage}</p>${infoHtml}`,
    text: `Nombre: ${clean(name)}\nEmail: ${clean(email)}\n\n${clean(message)}${infoText}`,
  };
}

export function buildPendingApprovalEmail({ editionNumber = 0, date = '', locationName = '', submitterName = '', submitterRunnerId = '', finishersCount = 0, volunteersCount = 0, adminUrl = '' } = {}) {
  const safeEdition = escapeHtml(editionNumber);
  const safeDate = escapeHtml(date);
  const safeLocation = escapeHtml(locationName || '5K La Vuelta Verde');
  const safeSubmitter = escapeHtml(submitterName || 'Un voluntario');
  const safeSubmitterId = escapeHtml(submitterRunnerId || '');
  const safeAdminUrl = escapeHtml(adminUrl || '/admin');
  const textAdminUrl = clean(adminUrl || '/admin');
  const subject = `Quedada pendiente de aprobación — Edición #${clean(editionNumber)}`;
  const html = `<p>Hola,</p><p><strong>${safeSubmitter}</strong>${safeSubmitterId ? ` (${safeSubmitterId})` : ''} ha enviado la quedada de <strong>5K La Vuelta Verde edición #${safeEdition}</strong> para su revisión.</p><p><strong>Recorrido:</strong> ${safeLocation}<br><strong>Fecha:</strong> ${safeDate}<br><strong>Llegadas:</strong> ${escapeHtml(finishersCount)} · <strong>Voluntarios:</strong> ${escapeHtml(volunteersCount)}</p><p>La quedada no se ha publicado. Entra en el panel para revisarla y aprobarla:</p><p><a href="${safeAdminUrl}">Abrir panel de administración</a></p>`;
  const text = `Hola,\n\n${clean(submitterName || 'Un voluntario')}${submitterRunnerId ? ` (${clean(submitterRunnerId)})` : ''} ha enviado la quedada de 5K La Vuelta Verde edición #${clean(editionNumber)} para su revisión.\n\nRecorrido: ${clean(locationName || '5K La Vuelta Verde')}\nFecha: ${clean(date)}\nLlegadas: ${clean(finishersCount)} · Voluntarios: ${clean(volunteersCount)}\n\nLa quedada no se ha publicado. Revísala y apruébala en: ${textAdminUrl}\n`;
  return { subject, html, text };
}

export function buildResultsReadyEmail({ runnerId = '', displayName = '', editionNumber = 0, date = '', resultsUrl = '', subject: customSubject = '', text: customText = '' } = {}) {
  const safeName = escapeHtml(displayName || runnerId || 'corredor/a');
  const safeEdition = escapeHtml(editionNumber);
  const safeDate = escapeHtml(date);
  const safeUrl = escapeHtml(resultsUrl);
  const textUrl = clean(resultsUrl);
  const defaultSubject = `Resultados listos — 5K La Vuelta Verde edición #${clean(editionNumber)}`;
  const defaultText = `Hola ${clean(displayName || runnerId || 'corredor/a')},\n\nLos resultados de 5K La Vuelta Verde edición #${clean(editionNumber)} (${clean(date)}) ya están disponibles.\n\nVer resultados: ${textUrl}\n`;
  const defaultHtml = `<p>Hola ${safeName},</p><p>Los resultados de <strong>5K La Vuelta Verde edición #${safeEdition}</strong> (${safeDate}) ya están disponibles.</p><p><a href="${safeUrl}">Ver resultados</a></p><p>Si no esperabas este mensaje, puedes ignorarlo.</p>`;
  const subject = clean(customSubject).trim() || defaultSubject;
  const text = String(customText || '').trim() ? String(customText) : defaultText;
  const html = String(customText || '').trim()
    ? text.split(/\n{2,}/).map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br>').replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>')}</p>`).join('')
    : defaultHtml;
  return { subject, html, text };
}
