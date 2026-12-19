import zlib from 'node:zlib';

const COMPRESSIBLE = /^(?:text\/|application\/(?:json|javascript|xml|manifest\+json)|image\/svg\+xml)/i;

function appendVary(current, value) {
  const parts = String(current || '').split(',').map((v) => v.trim()).filter(Boolean);
  if (!parts.some((v) => v.toLowerCase() === value.toLowerCase())) parts.push(value);
  return parts.join(', ');
}

// Minimal gzip/brotli/deflate compression for text assets and JSON (no dependency).
export function createCompression({ threshold = 1024 } = {}) {
  return (req, res, next) => {
    if (req.method === 'HEAD') return next();
    const accept = String(req.headers['accept-encoding'] || '').toLowerCase();
    const encoding = accept.includes('br') ? 'br' : accept.includes('gzip') ? 'gzip' : accept.includes('deflate') ? 'deflate' : '';
    if (!encoding) return next();

    const rawWrite = res.write.bind(res);
    const rawEnd = res.end.bind(res);
    let stream = null;
    let decided = false;
    let passthrough = false;
    let buffered = [];
    let bufferedBytes = 0;

    const makeStream = () => {
      if (encoding === 'br') return zlib.createBrotliCompress({ params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } });
      if (encoding === 'deflate') return zlib.createDeflate({ level: 6 });
      return zlib.createGzip({ level: 6 });
    };

    const shouldCompress = () => {
      if (res.getHeader('Content-Encoding')) return false;
      if (res.statusCode === 204 || res.statusCode === 206 || res.statusCode === 304) return false;
      if (res.getHeader('Content-Range')) return false;
      const type = String(res.getHeader('Content-Type') || '');
      return COMPRESSIBLE.test(type);
    };

    const flushRaw = () => {
      for (const chunk of buffered) rawWrite(chunk);
      buffered = [];
      bufferedBytes = 0;
    };

    const startStream = () => {
      stream = makeStream();
      res.setHeader('Content-Encoding', encoding);
      res.removeHeader('Content-Length');
      res.setHeader('Vary', appendVary(res.getHeader('Vary'), 'Accept-Encoding'));
      stream.on('data', (chunk) => rawWrite(chunk));
      stream.on('drain', () => res.emit('drain'));
      stream.on('error', () => { try { rawEnd(); } catch {} });
      res.once('close', () => { try { stream?.destroy(); } catch {} });
      for (const chunk of buffered) stream.write(chunk);
      buffered = [];
      bufferedBytes = 0;
    };

    const decide = () => {
      if (decided) return;
      decided = true;
      if (shouldCompress()) startStream();
      else {
        passthrough = true;
        flushRaw();
      }
    };

    const toBuffer = (chunk, enc) => (
      Buffer.isBuffer(chunk) ? chunk
        : chunk instanceof Uint8Array ? Buffer.from(chunk)
        : Buffer.from(String(chunk), typeof enc === 'string' ? enc : 'utf8')
    );

    res.write = function write(chunk, enc, cb) {
      if (typeof enc === 'function') { cb = enc; enc = undefined; }
      if (!decided) {
        const isBuf = Buffer.isBuffer(chunk) || typeof chunk === 'string' || chunk instanceof Uint8Array;
        if (isBuf) {
          const buf = toBuffer(chunk, enc);
          buffered.push(buf);
          bufferedBytes += buf.length;
          if (bufferedBytes < threshold) {
            if (typeof cb === 'function') cb();
            return true;
          }
          decide();
          if (typeof cb === 'function') cb();
          return true;
        }
        decide();
      }
      if (stream) return stream.write(chunk, enc, cb);
      return rawWrite(chunk, enc, cb);
    };

    res.end = function end(chunk, enc, cb) {
      if (typeof chunk === 'function') { cb = chunk; chunk = undefined; }
      if (typeof enc === 'function') { cb = enc; enc = undefined; }
      if (!decided && chunk !== undefined && chunk !== null) {
        const buf = toBuffer(chunk, enc);
        buffered.push(buf);
        bufferedBytes += buf.length;
        chunk = undefined;
        enc = undefined;
      }
      decide();
      if (stream) {
        if (chunk !== undefined && chunk !== null) stream.write(chunk, enc);
        stream.end();
        stream.once('end', () => rawEnd(cb));
        return res;
      }
      if (passthrough) return rawEnd(chunk, enc, cb);
      return rawEnd(cb);
    };

    next();
  };
}
