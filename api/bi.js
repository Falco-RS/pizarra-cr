// Datos de Pizarra BI. Solo responde a quien trae la clave de acceso (variable BI_CLAVE en Vercel).
import { createHash, timingSafeEqual } from 'node:crypto';
import { construir } from '../lib/bi-modelo.mjs';

const h = t => createHash('sha256').update(String(t)).digest();
const decodificar = t => { try { return decodeURIComponent(t || ''); } catch { return ''; } };

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  const clave = process.env.BI_CLAVE;
  if (!clave) return res.status(503).json({ error: 'Falta BI_CLAVE en Vercel' });
  if (!timingSafeEqual(h(decodificar(req.headers['x-bi-clave'])), h(clave))) return res.status(401).json({ error: 'Clave incorrecta' });
  try {
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    const proto = req.headers['x-forwarded-proto'] || (String(host).startsWith('localhost') ? 'http' : 'https');
    const leer = async f => {
      const r = await fetch(`${proto}://${host}/data/${f}.json`);
      if (!r.ok) throw new Error(`${r.status} ${f}`);
      return r.json();
    };
    const [season, estad, asist] = await Promise.all(['season', 'estadisticas', 'asistencias'].map(leer));
    res.status(200).json(construir(season, estad, asist));
  } catch (e) {
    console.error(e);
    res.status(502).json({ error: 'No se pudieron leer los datos' });
  }
}
