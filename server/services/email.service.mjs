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

function fmtTime(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function genderPlaceLabel(genderSnapshot, genderPosition, genderTotal) {
  const pos = Number(genderPosition);
  const total = Number(genderTotal);
  if (!Number.isFinite(pos) || pos < 1) return '';
  const g = String(genderSnapshot || '').toUpperCase();
  const noun = g === 'F' ? 'mujer' : g === 'M' ? 'hombre' : 'participante';
  const ord = g === 'F' ? `${pos}ª` : `${pos}º`;
  const totalTxt = (Number.isFinite(total) && total > 0) ? ` de ${total}` : '';
  return `${ord} ${noun}${totalTxt}`;
}

export function buildResultsReadyEmail({
  runnerId = '', displayName = '', editionNumber = 0, date = '', resultsUrl = '',
  subject: customSubject = '', text: customText = '',
  // Personalization (optional)
  isFinisher = false,
  isVolunteerOnly = false,
  position = null,
  totalFinishers = null,
  timeSeconds = null,
  genderSnapshot = '',
  genderPosition = null,
  genderTotal = null,
  ageGroupSnapshot = '',
  ageGrade = null,
  isPB = false,
  isFirstTimer = false,
  userCurrentPBSeconds = null,
  userTotalRunsAtEvent = 0,
  courseName = '',
  volunteerUrl = '',
} = {}) {
  const name = clean(displayName || runnerId || 'corredor/a');
  const safeName = escapeHtml(name);
  const safeEdition = escapeHtml(editionNumber);
  const safeDate = escapeHtml(date);
  const safeUrl = escapeHtml(resultsUrl);
  const textUrl = clean(resultsUrl);
  const safeVolunteerUrl = escapeHtml(volunteerUrl || '/volunteer');
  const textVolunteerUrl = clean(volunteerUrl || '/volunteer');
  const safeCourse = escapeHtml(courseName || '5K La Vuelta Verde');
  const textCourse = clean(courseName || '5K La Vuelta Verde');

  const defaultSubject = `Tus resultados de la edición #${clean(editionNumber)} — 5K La Vuelta Verde`;
  if (String(customText || '').trim()) {
    const subject = clean(customSubject).trim() || defaultSubject;
    const text = String(customText);
    const html = text.split(/\n{2,}/).map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br>').replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>')}</p>`).join('');
    return { subject, html, text };
  }

  const lines = [];
  const htmlParts = [];
  const push = (plain, html) => { lines.push(plain); htmlParts.push(`<p>${html}</p>`); };

  push(`Hola ${name},`, `Hola ${safeName},`);

  if (isFinisher) {
    const time = (timeSeconds != null && Number(timeSeconds) > 0) ? fmtTime(timeSeconds) : '';
    const pos = Number(position);
    const total = Number(totalFinishers);
    const posTxt = (Number.isFinite(pos) && pos > 0 && Number.isFinite(total) && total > 0)
      ? `Terminaste en la posición ${pos} de ${total} participantes.`
      : (Number.isFinite(pos) && pos > 0 ? `Terminaste en la posición ${pos}.` : '');
    const gp = genderPlaceLabel(genderSnapshot, genderPosition, genderTotal);
    const ag = String(ageGroupSnapshot || '').trim();
    const agTxt = ag ? `En tu categoría ${ag}${Number.isFinite(Number(ageGrade)) ? `, tu índice de edad fue ${Number(ageGrade).toFixed(2).replace('.', ',')}%` : ''}.` : (Number.isFinite(Number(ageGrade)) ? `Tu índice de edad fue ${Number(ageGrade).toFixed(2).replace('.', ',')}%.` : '');
    const runs = Number(userTotalRunsAtEvent);
    const runsTxt = (Number.isFinite(runs) && runs > 0)
      ? (runs === 1 || isFirstTimer ? 'Era tu primera vez en 5K La Vuelta Verde. ¡Bienvenido/a!' : `Ya llevas ${runs} participaciones en 5K La Vuelta Verde.`)
      : '';
    let pbTxt = '';
    if (isPB && time) pbTxt = '¡Enhorabuena por tu mejor marca personal en 5K La Vuelta Verde!';
    else if (Number.isFinite(Number(userCurrentPBSeconds)) && Number(userCurrentPBSeconds) > 0) pbTxt = `Tu mejor marca personal sigue siendo ${fmtTime(userCurrentPBSeconds)}.`;

    const intro = `Gracias por venir a la edición #${clean(editionNumber)} de ${textCourse} (${clean(date)}).${time ? ` Tu tiempo fue ${time}.` : ''}`;
    const introHtml = `Gracias por venir a la edición #${safeEdition} de ${safeCourse} (${safeDate}).${time ? ` Tu tiempo fue <strong>${escapeHtml(time)}</strong>.` : ''}`;
    push(intro, introHtml);
    const detail = [posTxt, gp ? `Fuiste ${gp}.` : '', agTxt, runsTxt, pbTxt].filter(Boolean).join(' ');
    if (detail) push(detail, escapeHtml(detail));
  } else if (isVolunteerOnly) {
    push(
      `Gracias por ayudar como voluntario/a en la edición #${clean(editionNumber)} de ${textCourse} (${clean(date)}). Ya están disponibles los resultados de la quedada.`,
      `Gracias por ayudar como voluntario/a en la edición #${safeEdition} de ${safeCourse} (${safeDate}). Ya están disponibles los resultados de la quedada.`
    );
  } else {
    push(
      `Ya están disponibles los resultados de la edición #${clean(editionNumber)} de ${textCourse} (${clean(date)}).`,
      `Ya están disponibles los resultados de la edición #${safeEdition} de ${safeCourse} (${safeDate}).`
    );
  }

  push(`Ver resultados: ${textUrl}`, `<a href="${safeUrl}">Ver resultados</a>`);
  push(
    `En 5K La Vuelta Verde contamos con el Club Cirineos como club amigo.`,
    `En 5K La Vuelta Verde contamos con el <strong>Club Cirineos</strong> como club amigo.`
  );
  push(
    `Si te apetece vivir la quedada desde dentro, puedes apuntarte como voluntario: ${textVolunteerUrl}`,
    `Si te apetece vivir la quedada desde dentro, puedes <a href="${safeVolunteerUrl}">apuntarte como voluntario</a>.`
  );
  push('Un saludo,\n5K La Vuelta Verde', 'Un saludo,<br>5K La Vuelta Verde');

  return { subject: clean(customSubject).trim() || defaultSubject, html: htmlParts.join(''), text: lines.join('\n\n') + '\n' };
}
