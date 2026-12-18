const SENSITIVE_5K_KEY = /(runner|user|email|token|secret|password|passwd|hash|pin|cookie|authorization|api.?key|reset|url|body|lat(?:itude)?|lon(?:gitude)?|lng|coord)/i;
const MAX_DEPTH = 4;
const MAX_STRING = 500;
const REDACT_PATTERNS = [
  { pattern: /([?&](?:api_?key|key|token|secret|apikey)=)[^&\s'"<>]+/gi, replacement: '$1[REDACTED]' },
  { pattern: /\beyJ[a-zA-Z0-9_-]{20,}\.[a-zA-Z0-9_-]{20,}\.[a-zA-Z0-9_-]{20,}\b/g, replacement: '[JWT]' },
  { pattern: /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g, replacement: '[EMAIL]' },
  { pattern: /\b((?:lat|lon|lng|latitude|longitude)\s*[:=]\s*)-?\d{1,3}(?:\.\d+)?/gi, replacement: '$1[LOCATION]' },
  { pattern: /\b-?\d{1,3}\.\d{3,}\s*,\s*-?\d{1,3}\.\d{3,}\b/g, replacement: '[LOCATION]' },
];

function redactString(value) {
  let result = value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…` : value;
  for (const { pattern, replacement } of REDACT_PATTERNS) result = result.replace(pattern, replacement);
  return result;
}

function clean(value, depth = 0, key = '') {
  if (depth > MAX_DEPTH) return '[MAX_DEPTH]';
  if (SENSITIVE_5K_KEY.test(key)) return '[REDACTED]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return redactString(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'bigint') return String(value);
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => clean(item, depth + 1, 'item'));
  if (typeof value === 'object') {
    const output = {};
    for (const [childKey, childValue] of Object.entries(value).slice(0, 20)) {
      output[childKey] = clean(childValue, depth + 1, childKey);
    }
    return output;
  }
  return String(value);
}

export function logFiveKEvent(event, data = {}, sink = console.error) {
  const entry = {
    ts: new Date().toISOString(),
    event: `5kverde.${String(event || 'unknown').slice(0, 120)}`,
    requestId: null,
    code: null,
    data: clean(data, 0, 'data'),
  };
  const line = `[OPERATIONAL] ${JSON.stringify(entry)}`;
  sink(line);
  return line;
}
