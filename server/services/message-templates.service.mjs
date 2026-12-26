import { escapeHtml } from './email.service.mjs';

export const MESSAGE_TEMPLATE_DEFS = [
  {
    key: 'auth.verify_email',
    channel: 'email',
    name: 'Verificación de email',
    description: 'Se envía al registrarse para confirmar el email.',
    vars: ['runnerId', 'verifyUrl'],
    defaults: {
      subject: 'Verifica tu email de 5K La Vuelta Verde',
      body: 'Hola {{runnerId}},\n\nConfirma tu email (caduca en 24 horas):\n{{verifyUrl}}\n\nSi no creaste la cuenta, ignora este mensaje.',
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
      body: 'Hola {{runnerId}},\n\nUsa este enlace para restablecer tu contraseña (caduca en 1 hora):\n{{resetUrl}}\n\nSi no lo solicitaste, ignora este mensaje.',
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
      body: 'Hola,\n\n{{submitterName}} ({{submitterRunnerId}}) ha enviado la quedada de 5K La Vuelta Verde edición #{{editionNumber}} para su revisión.\n\nRecorrido: {{locationName}}\nFecha: {{date}}\nLlegadas: {{finishersCount}} · Voluntarios: {{volunteersCount}}\n\nLa quedada no se ha publicado. Revísala y apruébala en:\n{{adminUrl}}',
    },
  },
  {
    key: 'event.pending_approval_push',
    channel: 'push',
    name: 'Quedada pendiente de aprobación (push)',
    description: 'Push a admins/directores cuando se envía una quedada para revisar.',
    vars: ['editionNumber', 'dateLabel', 'submitterName'],
    defaults: {
      title: 'Quedada pendiente de aprobación (#{{editionNumber}})',
      body: '{{submitterName}} ha enviado la quedada{{dateLabelSuffix}}. Revísala y apruébala.',
    },
  },
  {
    key: 'event.results_ready_email',
    channel: 'email',
    name: 'Resultados listos (email)',
    description: 'Email a participantes/voluntarios cuando se publican resultados.',
    vars: ['displayName', 'runnerId', 'editionNumber', 'date', 'resultsUrl'],
    defaults: {
      subject: 'Resultados listos — 5K La Vuelta Verde edición #{{editionNumber}}',
      body: 'Hola {{displayName}},\n\nLos resultados de 5K La Vuelta Verde edición #{{editionNumber}} ({{date}}) ya están disponibles.\n\nVer resultados: {{resultsUrl}}\n',
    },
  },
  {
    key: 'event.results_published_push',
    channel: 'push',
    name: 'Resultados publicados (push)',
    description: 'Push a participantes/voluntarios cuando se publican resultados.',
    vars: ['editionNumber', 'dateLabel', 'resultsUrl'],
    defaults: {
      title: 'Resultados publicados · Quedada #{{editionNumber}}',
      body: 'Ya puedes consultar los resultados de la quedada del {{dateLabel}}.',
    },
  },
  {
    key: 'event.date_status_push',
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
    channel: 'push',
    name: 'Hito de quedadas (push)',
    description: 'Push al usuario cuando alcanza un hito de participaciones.',
    vars: ['milestone'],
    defaults: {
      title: '¡Nuevo hito: {{milestone}} quedadas!',
      body: 'Has completado {{milestone}} quedadas. ¡Sigue así!',
    },
  },
  {
    key: 'milestone.volunteer_push',
    channel: 'push',
    name: 'Hito de voluntariado (push)',
    description: 'Push al usuario cuando alcanza un hito de voluntariados.',
    vars: ['milestone'],
    defaults: {
      title: '¡Nuevo hito de voluntariado: {{milestone}}!',
      body: 'Has completado {{milestone}} voluntariados. ¡Gracias!',
    },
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
  return {
    key: def.key,
    channel: def.channel,
    name: def.name,
    description: def.description,
    vars: def.vars,
    subject: (o.subject != null && String(o.subject).trim() !== '') ? String(o.subject) : def.defaults.subject || '',
    title: (o.title != null && String(o.title).trim() !== '') ? String(o.title) : def.defaults.title || '',
    body: (o.body != null && String(o.body).trim() !== '') ? String(o.body) : def.defaults.body || '',
    enabled: o.enabled !== false,
    isCustomized: Boolean(o && (o.subject || o.title || o.body) && o.key),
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
