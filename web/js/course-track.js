// Pure helpers for course map tracks (browser + tests).
const EARTH_RADIUS_M = 6371000;
const toRad = (deg) => (deg * Math.PI) / 180;

export function haversineMeters(a, b) {
  const lat1 = toRad(Number(a[0]));
  const lat2 = toRad(Number(b[0]));
  const dLat = lat2 - lat1;
  const dLng = toRad(Number(b[1]) - Number(a[1]));
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function cumulativeDistances(points) {
  if (!Array.isArray(points) || !points.length) return [];
  const out = [0];
  for (let i = 1; i < points.length; i++) out.push(out[i - 1] + haversineMeters(points[i - 1], points[i]));
  return out;
}

export function bearingDegrees(a, b) {
  const lat1 = toRad(Number(a[0]));
  const lat2 = toRad(Number(b[0]));
  const dLng = toRad(Number(b[1]) - Number(a[1]));
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}

export function pointAtDistance(points, cumulative, targetMeters) {
  if (!Array.isArray(points) || !points.length) return null;
  const cum = Array.isArray(cumulative) && cumulative.length === points.length ? cumulative : cumulativeDistances(points);
  const total = cum[cum.length - 1] || 0;
  if (points.length === 1 || total === 0) return { point: points[0].slice(), bearing: 0 };
  const target = Math.max(0, Math.min(Number(targetMeters) || 0, total));
  if (target <= 0) return { point: points[0].slice(), bearing: bearingDegrees(points[0], points[1]) };
  if (target >= total) return { point: points[points.length - 1].slice(), bearing: bearingDegrees(points[points.length - 2], points[points.length - 1]) };
  let i = 0;
  while (i < points.length - 2 && cum[i + 1] < target) i++;
  const segment = cum[i + 1] - cum[i];
  const fraction = segment > 0 ? (target - cum[i]) / segment : 0;
  const p0 = points[i];
  const p1 = points[i + 1];
  return {
    point: [p0[0] + (p1[0] - p0[0]) * fraction, p0[1] + (p1[1] - p0[1]) * fraction],
    bearing: bearingDegrees(p0, p1),
  };
}

export function geojsonToLatLngs(data) {
  if (!data || typeof data !== 'object') return [];
  const geometry = data.type === 'Feature' ? data.geometry : data;
  if (!geometry || !Array.isArray(geometry.coordinates)) return [];
  if (geometry.type === 'LineString') {
    return geometry.coordinates
      .filter((c) => Array.isArray(c) && c.length >= 2)
      .map((c) => [Number(c[1]), Number(c[0])])
      .filter(([lat, lng]) => Number.isFinite(lat) && Number.isFinite(lng));
  }
  if (geometry.type === 'MultiLineString') {
    return geometry.coordinates.flatMap((line) =>
      (Array.isArray(line) ? line : [])
        .filter((c) => Array.isArray(c) && c.length >= 2)
        .map((c) => [Number(c[1]), Number(c[0])])
        .filter(([lat, lng]) => Number.isFinite(lat) && Number.isFinite(lng))
    );
  }
  return [];
}

export function parseGpxTrack(gpx) {
  const text = String(gpx || '');
  const out = [];
  const tagRe = /<trkpt\b([^>]*)>/g;
  let match;
  while ((match = tagRe.exec(text))) {
    const attrs = match[1];
    const latMatch = /\blat="([^"]+)"/.exec(attrs);
    const lonMatch = /\blon="([^"]+)"/.exec(attrs);
    if (!latMatch || !lonMatch) continue;
    const lat = Number(latMatch[1]);
    const lng = Number(lonMatch[1]);
    if (Number.isFinite(lat) && Number.isFinite(lng)) out.push([lat, lng]);
  }
  return out;
}

export function decodePolyline(encoded, precision = 5) {
  const text = String(encoded || '');
  const factor = 10 ** precision;
  const out = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  const readDelta = () => {
    let result = 0;
    let shift = 0;
    let byte;
    do {
      if (index >= text.length) throw new Error('INVALID_POLYLINE');
      byte = text.charCodeAt(index++) - 63;
      if (byte < 0) throw new Error('INVALID_POLYLINE');
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    return (result & 1) ? ~(result >> 1) : (result >> 1);
  };
  while (index < text.length) {
    lat += readDelta();
    lng += readDelta();
    out.push([lat / factor, lng / factor]);
  }
  return out;
}
