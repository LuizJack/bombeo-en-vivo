// Estado de una prueba. Limpia lo que venga de un archivo o del navegador para que nunca bloquee la app.
export const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
// id: identifica la prueba en el historial del teléfono
export const vacia = () => ({ id: nuevoId(), p: {}, L: [], fase: 'b', win: {}, t0: null, t1: null, listo: false });

const texto = v => typeof v === 'string' || (typeof v === 'number' && isFinite(v)) ? v : '';
const positivo = v => typeof v === 'number' && isFinite(v) && v > 0 ? v : null;

export function normalizar(q) {
  if (!q || typeof q !== 'object' || !Array.isArray(q.L) || !q.p || typeof q.p !== 'object') return null;
  const E = vacia();
  if (typeof q.id === 'string' && /^[\w-]{1,40}$/.test(q.id)) E.id = q.id;
  for (const k of ['nombre', 'lugar', 'n0', 'q', 'bomba', 'tb', 'd', 'b', 'r', 'cliente', 'fecha', 'coord', 'prof', 'equipo', 'resp', 'obs', 'esc']) if (texto(q.p[k]) !== '') E.p[k] = String(q.p[k]);
  E.L = q.L.filter(l => l && typeof l === 'object' && ['b', 'r'].includes(l.f)).map(l => ({ f: l.f, t: texto(l.t), n: texto(l.n), q: texto(l.q), off: !!l.off }));
  // El minuto 0 de una copia es el nivel estático
  const cero = E.L.find(l => l.f === 'b' && l.t !== '' && Number(String(l.t).replace(',', '.')) === 0);
  if (cero) { E.p.n0 ??= String(cero.n); E.L = E.L.filter(l => l !== cero); }
  if (q.fase === 'r') E.fase = 'r';
  for (const f of ['b', 'r']) if (Array.isArray(q.win?.[f])) E.win[f] = [positivo(q.win[f][0]), positivo(q.win[f][1])];
  E.t0 = positivo(q.t0); E.t1 = E.t0 ? positivo(q.t1) : null; E.listo = !!q.listo;
  if (q.ej) E.ej = true;
  return E;
}
