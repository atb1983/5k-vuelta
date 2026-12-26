import { escapeHtml } from './email.service.mjs';

export const MESSAGE_TEMPLATE_DEFS = [
  {
    key: 'auth.verify_email',
    channel: 'email',
    name: 'Verificación de email',
    description: 'Se envía al registrarse para confirmar el email.',
    vars: ['runnerId', 'verifyUrl'],
    defaults: {
      subject: 'Confirma tu email de 5K La Vuelta Verde',
      body: 'Hola {{runnerId}},\n\nPara confirmar tu email, abre este enlace (caduca en 24 horas):\n{{verifyUrl}}\n\nSi no has creado tú la cuenta, puedes ignorar este mensaje.',
    },
  },
  {
    key: 'auth.reset_password',
    channel: 'email',
    name: 'Restablecer contraseña',
    description: 'Se envía cuando el usuario pide recuperar la contraseña.',
    vars: ['runnerId', 'resetUrl'],
    defaults: {
      subject: 'Restablece tu contraseña de 5K La Vuelta Verde',
      body: 'Hola {{runnerId}},\n\nPara cambiar tu contraseña, usa este enlace (caduca en 1 hora):\n{{resetUrl}}\n\nSi no lo has pedido tú, puedes ignorar este mensaje.',
    },
  },
  {
    key: 'admin.new_volunteer',
    channel: 'email',
    name: 'Nuevo voluntario (aviso a admin)',
    description: 'Aviso interno cuando alguien envía el formulario de voluntariado.',
    vars: ['name', 'email', 'message', 'appInfo'],
    defaults: {
      subject: 'Nuevo voluntario 5K La Vuelta Verde',
      body: 'Nombre: {{name}}\nEmail: {{email}}\n\n{{message}}\n\nDatos técnicos:\n{{appInfo}}',
    },
  },
  {
    key: 'event.pending_approval_email',
    channel: 'email',
    name: 'Quedada pendiente de aprobación (email)',
    description: 'Email a admins/directores cuando se envía una quedada para revisar.',
    vars: ['editionNumber', 'date', 'locationName', 'submitterName', 'submitterRunnerId', 'finishersCount', 'volunteersCount', 'adminUrl'],
    defaults: {
      subject: 'Quedada pendiente de aprobación — Edición #{{editionNumber}}',
      body: 'Hola,\n\n{{submitterName}} ({{submitterRunnerId}}) ha enviado la edición #{{editionNumber}} de 5K La Vuelta Verde para revisarla.\n\nRecorrido: {{locationName}}\nFecha: {{date}}\nLlegadas: {{finishersCount}} · Voluntarios: {{volunteersCount}}\n\nTodavía no está publicada. Puedes revisarla aquí:\n{{adminUrl}}',
    },
  },
  {
    key: 'event.pending_approval_push',
    channel: 'push',
    name: 'Quedada pendiente de aprobación (push)',
    description: 'Push a admins/directores cuando se envía una quedada para revisar.',
    vars: ['editionNumber', 'dateLabel', 'submitterName'],
    defaults: {
      title: 'Quedada pendiente de revisión (#{{editionNumber}})',
      body: '{{submitterName}} ha enviado la quedada{{dateLabelSuffix}}. Échale un vistazo cuando puedas.',
    },
  },
  {
    key: 'event.results_ready_email',
    channel: 'email',
    name: 'Resultados listos (email)',
    description: 'Email personalizado a participantes/voluntarios cuando se publican resultados. El cuerpo se genera automáticamente con el tiempo, posición y marca de cada persona.',
    vars: ['displayName', 'runnerId', 'editionNumber', 'date', 'resultsUrl'],
    defaults: {
      subject: 'Tus resultados de la edición #{{editionNumber}} — 5K La Vuelta Verde',
      body: 'Hola {{displayName}},\n\nYa puedes ver los resultados de la edición #{{editionNumber}} ({{date}}).\n\nVer resultados: {{resultsUrl}}\n',
    },
  },
  {
    key: 'event.results_published_push',
    category: 'results',
    channel: 'push',
    name: 'Resultados publicados (push)',
    description: 'Push a participantes/voluntarios cuando se publican resultados.',
    vars: ['editionNumber', 'dateLabel', 'resultsUrl'],
    defaults: {
      title: 'Resultados de la quedada #{{editionNumber}}',
      body: 'Ya están disponibles los resultados de la quedada del {{dateLabel}}.',
    },
  },
  {
    key: 'event.date_status_push',
    category: 'news',
    channel: 'push',
    name: 'Estado de quedada por fecha (push)',
    description: 'Push a apuntados/voluntarios cuando cambia el estado de una quedada. Usa {{stateLabel}} y {{message}}.',
    vars: ['dateLabel', 'state', 'stateLabel', 'message'],
    defaults: {
      title: 'Quedada del {{dateLabel}}: {{stateLabel}}',
      body: '{{message}}',
    },
  },
  {
    key: 'course.status_push',
    category: 'news',
    channel: 'push',
    name: 'Estado del recorrido (push)',
    description: 'Push masivo cuando cambia el estado del recorrido.',
    vars: ['stateLabel', 'message'],
    defaults: {
      title: 'Estado del recorrido: {{stateLabel}}',
      body: '{{message}}',
    },
  },
  {
    key: 'volunteer.request_push',
    category: 'volunteer',
    channel: 'push',
    name: 'Solicitud de voluntariado resuelta (push)',
    description: 'Push al solicitante cuando se acepta/rechaza su solicitud.',
    vars: ['dateLabel', 'status', 'statusLabel', 'reviewNote', 'message'],
    defaults: {
      title: 'Solicitud de voluntariado {{statusLabel}}',
      body: '{{message}}',
    },
  },
  {
    key: 'club.verification_push',
    category: 'news',
    channel: 'push',
    name: 'Verificación de club resuelta (push)',
    description: 'Push al solicitante cuando se acepta/rechaza la verificación del club.',
    vars: ['clubName', 'status', 'statusLabel', 'reviewNote', 'message'],
    defaults: {
      title: 'Solicitud de verificación {{statusLabel}}',
      body: '{{message}}',
    },
  },
  {
    key: 'milestone.run_push',
    category: 'results',
    channel: 'push',
    name: 'Hito de quedadas (push)',
    description: 'Push al usuario cuando alcanza un hito de participaciones.',
    vars: ['milestone'],
    defaults: {
      title: '¡Ya llevas {{milestone}} quedadas!',
      body: 'Has llegado a {{milestone}} quedadas completadas. ¡Enhorabuena!',
    },
  },
  {
    key: 'milestone.volunteer_push',
    category: 'volunteer',
    channel: 'push',
    name: 'Hito de voluntariado (push)',
    description: 'Push al usuario cuando alcanza un hito de voluntariados.',
    vars: ['milestone'],
    defaults: {
      title: '¡Ya llevas {{milestone}} voluntariados!',
      body: 'Has llegado a {{milestone}} voluntariados. Gracias por echar una mano.',
    },
  },
  {
    key: 'auth.welcome_email',
    category: 'news',
    channel: 'email',
    name: 'Bienvenida (nuevo usuario)',
    description: 'Email de bienvenida cuando un usuario se registra por primera vez.',
    trigger: 'Al registrarse un usuario nuevo',
    audience: 'Usuario nuevo (1)',
    defaultEnabled: false,
    vars: ['runnerId', 'displayName', 'profileUrl'],
    defaults: {
      subject: 'Bienvenido/a a 5K La Vuelta Verde',
      body: 'Hola {{displayName}},\n\nTu cuenta ya está lista. Tu ID de corredor es {{runnerId}}.\n\nPuedes entrar a tu perfil aquí:\n{{profileUrl}}\n\nNos vemos en la próxima quedada.',
    },
  },
  {
    key: 'auth.welcome_push',
    category: 'news',
    channel: 'push',
    name: 'Bienvenida (nuevo usuario, push)',
    description: 'Notificación push de bienvenida cuando un usuario se registra.',
    trigger: 'Al registrarse un usuario nuevo',
    audience: 'Usuario nuevo (1)',
    defaultEnabled: false,
    vars: ['runnerId', 'displayName'],
    defaults: {
      title: 'Bienvenido/a a 5K La Vuelta Verde',
      body: 'Hola {{displayName}}, tu cuenta ya está lista ({{runnerId}}). Nos vemos en la próxima quedada.',
    },
  },
  {
    key: 'event.first_registration_push',
    category: 'reminders',
    channel: 'push',
    name: 'Primera inscripción a quedada (push)',
    description: 'Push cuando un usuario se apunta por primera vez a una quedada.',
    trigger: 'Al apuntarse a una quedada por primera vez',
    audience: 'Usuario que se apunta (1)',
    defaultEnabled: false,
    vars: ['displayName', 'dateLabel', 'eventUrl'],
    defaults: {
      title: 'Ya estás apuntado/a',
      body: 'Hola {{displayName}}, te hemos guardado el sitio para la quedada del {{dateLabel}}. Si hay algún cambio, te avisamos.',
    },
  },
  {
    key: 'volunteer.reminder_2d_email',
    category: 'volunteer',
    channel: 'email',
    name: 'Recordatorio a voluntarios (2 días antes)',
    description: 'Email a voluntarios asignados 2 días antes de la quedada con información práctica.',
    trigger: '2 días antes de la quedada (automático)',
    audience: 'Voluntarios asignados a la quedada',
    defaultEnabled: false,
    vars: ['displayName', 'dateLabel', 'locationName', 'roles', 'contactEmail', 'infoUrl'],
    defaults: {
      subject: 'Recordatorio de voluntariado — {{dateLabel}}',
      body: 'Hola {{displayName}},\n\nFaltan 2 días para la quedada.\n\nFecha: {{dateLabel}}\nLugar: {{locationName}}\nTu rol: {{roles}}\n\nUn par de cosas útiles:\n- Intenta llegar con un poco de margen para preparar la salida.\n- Si vas a cronometrar o escanear, lleva el móvil con batería.\n- Échale un vistazo a la info del evento antes de salir.\n\nSi te surge cualquier duda o problema, responde a este correo o escribe a {{contactEmail}}.\n\nMás información: {{infoUrl}}',
    },
  },
  {
    key: 'volunteer.reminder_2d_push',
    category: 'volunteer',
    channel: 'push',
    name: 'Recordatorio a voluntarios (2 días antes, push)',
    description: 'Push a voluntarios asignados 2 días antes de la quedada.',
    trigger: '2 días antes de la quedada (automático)',
    audience: 'Voluntarios asignados a la quedada',
    defaultEnabled: false,
    vars: ['dateLabel', 'locationName', 'roles'],
    defaults: {
      title: 'Recordatorio: voluntariado {{dateLabel}}',
      body: 'Faltan 2 días para la quedada en {{locationName}}. Tu rol: {{roles}}. Si surge algo, avísanos.',
    },
  },
  {
    key: 'event.attendance_confirm_push',
    category: 'reminders',
    channel: 'push',
    name: 'Confirmación de inscripción a quedada (push)',
    description: 'Push cuando un usuario se apunta a una quedada.',
    trigger: 'Al apuntarse a una quedada',
    audience: 'Usuario que se apunta (1)',
    defaultEnabled: false,
    vars: ['displayName', 'dateLabel', 'eventUrl'],
    defaults: { title: 'Apuntado/a para la quedada', body: 'Hola {{displayName}}, ya estás apuntado/a para la quedada del {{dateLabel}}.' },
  },
  {
    key: 'event.participant_reminder_1d_push',
    category: 'reminders',
    channel: 'push',
    name: 'Recordatorio a participantes (1 día antes)',
    description: 'Push a apuntados 1 día antes de la quedada.',
    trigger: '1 día antes de la quedada (automático)',
    audience: 'Participantes apuntados a la quedada',
    defaultEnabled: false,
    vars: ['dateLabel', 'locationName'],
    defaults: { title: 'Mañana nos vemos ({{dateLabel}})', body: 'Mañana tenemos quedada en {{locationName}}. ¡Te esperamos!' },
  },
  {
    key: 'event.participant_reminder_21d_push',
    category: 'reminders',
    channel: 'push',
    name: 'Recordatorio a participantes (21 días sin participar)',
    description: 'Push de reenganche a usuarios que llevan 21 días sin participar.',
    trigger: '21 días sin participación (automático)',
    audience: 'Usuarios inactivos (1)',
    defaultEnabled: false,
    vars: ['displayName', 'days'],
    defaults: { title: '¿Te vienes a la próxima?', body: 'Hola {{displayName}}, hace {{days}} días que no te vemos por la quedada. Si te apetece, la próxima es buen momento para volver.' },
  },
  {
    key: 'volunteer.request_received_push',
    category: 'volunteer',
    channel: 'push',
    name: 'Solicitud de voluntariado recibida (push)',
    description: 'Confirmación al usuario cuando envía una solicitud de voluntariado.',
    trigger: 'Al enviar solicitud de voluntariado',
    audience: 'Usuario solicitante (1)',
    defaultEnabled: false,
    vars: ['dateLabel'],
    defaults: { title: 'Solicitud de voluntariado recibida', body: 'Ya tenemos tu solicitud para ayudar en la quedada del {{dateLabel}}. Cuando la revisemos, te avisamos.' },
  },
  {
    key: 'volunteer.thanks_push',
    category: 'volunteer',
    channel: 'push',
    name: 'Gracias post-quedada al voluntario (push)',
    description: 'Agradecimiento a voluntarios asignados tras publicar resultados.',
    trigger: 'Al publicar resultados',
    audience: 'Voluntarios asignados a la quedada',
    defaultEnabled: false,
    vars: ['editionNumber', 'dateLabel'],
    defaults: { title: 'Gracias por ayudar en la quedada #{{editionNumber}}', body: 'Gracias por echar una mano en la quedada del {{dateLabel}}. Ya puedes ver los resultados.' },
  },
  {
    key: 'news.published_push',
    category: 'news',
    channel: 'push',
    name: 'Nueva noticia publicada (push)',
    description: 'Push cuando se publica una noticia/informe.',
    trigger: 'Manual (el aviso al publicar ya se configura en el diálogo de publicar)',
    audience: 'Todos los dispositivos',
    defaultEnabled: false,
    vars: ['title'],
    defaults: { title: 'Nueva noticia en 5K La Vuelta Verde', body: '{{title}}' },
  },
  {
    key: 'auth.verify_reminder_email',
    category: 'reminders',
    channel: 'email',
    name: 'Recordatorio de verificación de email',
    description: 'Email a usuarios que no han verificado su email.',
    trigger: '24h después del registro si no verifica (automático)',
    audience: 'Usuario no verificado (1)',
    defaultEnabled: false,
    vars: ['runnerId', 'verifyUrl'],
    defaults: { subject: 'Confirma tu email de 5K La Vuelta Verde', body: 'Hola {{runnerId}},\n\nTodavía no has confirmado tu email. Puedes hacerlo aquí:\n{{verifyUrl}}\n\nSi no has creado tú la cuenta, puedes ignorar este mensaje.' },
  },
  {
    key: 'event.changed_push',
    category: 'news',
    channel: 'push',
    name: 'Cambio importante de quedada (push)',
    description: 'Push a apuntados cuando hay cambio de hora/lugar u otro cambio importante.',
    trigger: 'Manual (admin, desde comunicaciones)',
    audience: 'Participantes apuntados a la quedada',
    defaultEnabled: false,
    vars: ['dateLabel', 'message'],
    defaults: { title: 'Cambio en la quedada del {{dateLabel}}', body: '{{message}}' },
  },
  {
    key: 'volunteer.missing_tomorrow_push',
    category: 'volunteer',
    channel: 'push',
    name: 'Faltan voluntarios para mañana (admin)',
    description: 'Recordatorio a admins cuando mañana hay quedada y hay pocos voluntarios asignados.',
    trigger: '1 día antes (automático, si faltan voluntarios)',
    audience: 'Admins/directores de carrera',
    defaultEnabled: false,
    vars: ['dateLabel', 'assignedCount', 'neededCount'],
    defaults: { title: 'Faltan voluntarios para mañana ({{dateLabel}})', body: 'Mañana hay quedada y de momento solo hay {{assignedCount}} voluntario(s) apuntado(s) (lo ideal serían {{neededCount}}). Conviene revisar el roster.' },
  },
  {
    key: 'home.event_status_banner',
    channel: 'banner',
    name: 'Banner en Inicio: estado de quedada',
    description: 'Banner visible en Inicio cuando una quedada está en aviso o cancelada.',
    trigger: 'Al cambiar estado de quedada (aviso/cancelada)',
    audience: 'Todos (Inicio)',
    defaultEnabled: true,
    category: 'news',
    vars: ['dateLabel', 'stateLabel', 'message'],
    defaults: { title: 'Quedada {{stateLabel}}', body: '{{message}}' },
  },
  {
    key: 'home.volunteer_request_banner',
    channel: 'banner',
    name: 'Banner en Inicio: solicitud de voluntariado resuelta',
    description: 'Aviso al usuario cuando su solicitud de voluntariado se acepta o rechaza.',
    trigger: 'Al resolver solicitud de voluntariado',
    audience: 'Usuario solicitante (1)',
    defaultEnabled: true,
    category: 'volunteer',
    vars: ['stateLabel', 'dateLabel', 'message'],
    defaults: { title: 'Solicitud de voluntariado {{stateLabel}}', body: '{{message}}' },
  },
  {
    key: 'home.club_verification_banner',
    channel: 'banner',
    name: 'Banner en Inicio: verificación de club',
    description: 'Aviso al usuario cuando se valida o rechaza la verificación de club.',
    trigger: 'Al resolver verificación de club',
    audience: 'Usuario solicitante (1)',
    defaultEnabled: true,
    category: 'news',
    vars: ['stateLabel', 'clubName'],
    defaults: { title: 'Verificación de club {{stateLabel}}', body: 'La verificación del club {{clubName}} ha quedado {{stateLabel}}.' },
  },
  {
    key: 'home.profile_complete_banner',
    channel: 'banner',
    name: 'Banner en Inicio: perfil incompleto',
    description: 'Aviso en Inicio cuando al usuario le faltan datos del perfil.',
    trigger: 'Al entrar en Inicio con sesión iniciada y perfil incompleto',
    audience: 'Usuario con perfil incompleto (1)',
    defaultEnabled: true,
    category: 'reminders',
    vars: ['missingFields'],
    defaults: { title: 'Completa tu perfil', body: 'Te falta completar: {{missingFields}}. Así podremos mostrar bien tu nombre y tu categoría en los resultados.' },
  },
];

export const MESSAGE_TEMPLATE_DEFS_BY_KEY = new Map(MESSAGE_TEMPLATE_DEFS.map((d) => [d.key, d]));

export function renderTemplateString(template, vars = {}) {
  return String(template || '').replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_m, key) => {
    const v = vars[key];
    return v === undefined || v === null ? '' : String(v);
  });
}

export function resolveTemplate(def, override = null) {
  const o = override && typeof override === 'object' ? override : {};
  const hasOverride = Boolean(o && (o.key || o.updatedAt || o.subject || o.title || o.body || o.enabled === false || o.enabled === true));
  const defaultEnabled = def.defaultEnabled !== false;
  return {
    key: def.key,
    channel: def.channel,
    category: def.category || 'news',
    name: def.name,
    description: def.description,
    trigger: def.trigger || '',
    audience: def.audience || '',
    vars: def.vars || [],
    subject: (o.subject != null && String(o.subject).trim() !== '') ? String(o.subject) : def.defaults.subject || '',
    title: (o.title != null && String(o.title).trim() !== '') ? String(o.title) : def.defaults.title || '',
    body: (o.body != null && String(o.body).trim() !== '') ? String(o.body) : def.defaults.body || '',
    enabled: typeof o.enabled === 'boolean' ? o.enabled : defaultEnabled,
    fallbackEmail: typeof o.fallbackEmail === 'boolean' ? o.fallbackEmail : false,
    isCustomized: Boolean(o && ((o.subject && String(o.subject).trim()) || (o.title && String(o.title).trim()) || (o.body && String(o.body).trim()) || typeof o.fallbackEmail === 'boolean')),
    updatedAt: o.updatedAt || null,
    updatedByRunnerId: o.updatedByRunnerId || '',
  };
}

export function renderResolvedTemplate(def, override, vars = {}) {
  const tpl = resolveTemplate(def, override);
  return {
    ...tpl,
    subject: renderTemplateString(tpl.subject, vars).trim(),
    title: renderTemplateString(tpl.title, vars).trim(),
    body: renderTemplateString(tpl.body, vars).trim(),
  };
}

export function renderEmailFromTemplate(def, override, vars = {}) {
  const rendered = renderResolvedTemplate(def, override, vars);
  const subject = rendered.subject || rendered.title || '5K La Vuelta Verde';
  const text = rendered.body;
  const html = text.split(/\n{2,}/).map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br>').replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>')}</p>`).join('')
    || `<p></p>`;
  return { subject, text, html, templateKey: def.key };
}

export function renderPushFromTemplate(def, override, vars = {}) {
  const rendered = renderResolvedTemplate(def, override, vars);
  return {
    title: (rendered.title || rendered.subject || '5K La Vuelta Verde').slice(0, 120),
    body: (rendered.body || '').slice(0, 500),
    templateKey: def.key,
  };
}

export function isCommTemplateEnabled(def, override = null) {
  return resolveTemplate(def, override).enabled !== false;
}
