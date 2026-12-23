// Estado de una prueba. Limpia lo que venga de un archivo o del navegador para que nunca bloquee la app.
export const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
// id: identifica la prueba en el historial del teléfono
export const vacia = () => ({ id: nuevoId(), p: {}, L: [], fase: 'b', win: {}, pozos: [], t0: null, t1: null, listo: false });
// Pozo de observación: tiene su distancia al bombeado, su nivel estático y sus lecturas
export const pozoNuevo = n => ({ nombre: `Observación ${n}`, r: '', n0: '', L: [], win: {} });

const texto = v => typeof v === 'string' || (typeof v === 'number' && isFinite(v)) ? v : '';
const positivo = v => typeof v === 'number' && isFinite(v) && v > 0 ? v : null;

const lecturas = L => L.filter(l => l && typeof l === 'object' && ['b', 'r'].includes(l.f)).map(l => ({ f: l.f, t: texto(l.t), n: texto(l.n), q: texto(l.q), off: !!l.off }));
const ventanas = w => { const o = {}; for (const f of ['b', 'r']) if (Array.isArray(w?.[f])) o[f] = [positivo(w[f][0]), positivo(w[f][1])]; return o; };
// El minuto 0 del bombeo es el nivel estático: sale de la lista y queda en d.n0
function minutoCero(L, d) {
  const i = L.findIndex(l => l.f === 'b' && l.t !== '' && Number(String(l.t).replace(',', '.')) === 0);
  if (i >= 0) { d.n0 ??= String(L[i].n); L.splice(i, 1); }
}

export function normalizar(q) {
  if (!q || typeof q !== 'object' || !Array.isArray(q.L) || !q.p || typeof q.p !== 'object') return null;
  const E = vacia();
  if (typeof q.id === 'string' && /^[\w-]{1,40}$/.test(q.id)) E.id = q.id;
  for (const k of ['nombre', 'lugar', 'n0', 'q', 'bomba', 'tb', 'd', 'b', 'r', 'cliente', 'fecha', 'coord', 'prof', 'equipo', 'resp', 'obs', 'esc', 'afv', 'aft']) if (texto(q.p[k]) !== '') E.p[k] = String(q.p[k]);
  E.L = lecturas(q.L); minutoCero(E.L, E.p);
  if (Array.isArray(q.pozos)) E.pozos = q.pozos.filter(o => o && typeof o === 'object').slice(0, 10).map(o => {
    const z = { nombre: String(texto(o.nombre)), r: String(texto(o.r)), L: lecturas(Array.isArray(o.L) ? o.L : []), win: ventanas(o.win) };
    if (texto(o.n0) !== '') z.n0 = String(o.n0);
    minutoCero(z.L, z); z.n0 ??= ''; return z;
  });
  if (q.fase === 'r') E.fase = 'r';
  E.win = ventanas(q.win);
  E.t0 = positivo(q.t0); E.t1 = E.t0 ? positivo(q.t1) : null; E.listo = !!q.listo;
  if (q.ej) E.ej = true;
  return E;
}
