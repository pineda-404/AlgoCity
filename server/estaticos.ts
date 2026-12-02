import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';
import { brotliCompressSync, gzipSync, constants } from 'node:zlib';
import type { RequestHandler } from 'express';

/**
 * Archivos de la PWA compilada con compresión (Brotli o gzip) y caché larga para los
 * archivos con hash en el nombre. Sale de la recomendación 1 del Lab 13: la primera carga en
 * móvil (FCP 8,6 s) se iba en bajar el JavaScript sin comprimir. Se usa node:zlib, sin
 * dependencias nuevas; cada archivo se comprime una sola vez y queda en memoria.
 */
const COMPRIMIBLE = new Set(['.js', '.css', '.html', '.svg', '.json', '.webmanifest', '.txt', '.map']);
const TIPOS: Record<string, string> = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

interface Entrada {
  mtime: number;
  br: Buffer;
  gz: Buffer;
  crudo: Buffer;
}

export function estaticosComprimidos(dir: string): RequestHandler {
  const cache = new Map<string, Entrada>();
  const base = normalize(dir + sep);

  return (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    let ruta: string;
    try {
      ruta = decodeURIComponent(req.path);
    } catch {
      return next();
    }
    const ext = extname(ruta).toLowerCase();
    if (!COMPRIMIBLE.has(ext)) return next(); // imágenes y fuentes: express.static
    const archivo = normalize(join(dir, ruta));
    if (!archivo.startsWith(base) || !existsSync(archivo)) return next();
    const st = statSync(archivo);
    if (!st.isFile()) return next();

    let e = cache.get(archivo);
    if (!e || e.mtime !== st.mtimeMs) {
      const crudo = readFileSync(archivo);
      e = {
        mtime: st.mtimeMs,
        crudo,
        br: brotliCompressSync(crudo, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: crudo.length } }),
        gz: gzipSync(crudo, { level: 9 }),
      };
      cache.set(archivo, e);
    }

    const acepta = String(req.headers['accept-encoding'] ?? '');
    const [cuerpo, cod] = /\bbr\b/.test(acepta) ? [e.br, 'br'] : /\bgzip\b/.test(acepta) ? [e.gz, 'gzip'] : [e.crudo, null];
    res.setHeader('Content-Type', TIPOS[ext] ?? 'application/octet-stream');
    res.setHeader('Vary', 'Accept-Encoding');
    // Los archivos de assets/ llevan hash: nunca cambian. sw.js e index.html siempre se revisan.
    res.setHeader('Cache-Control', ruta.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
    if (cod) res.setHeader('Content-Encoding', cod);
    res.setHeader('Content-Length', String(cuerpo.length));
    if (req.method === 'HEAD') return res.end();
    res.end(cuerpo);
  };
}
