import { abatimientoTheis, siguienteLectura } from './calculo.js';
// Prueba inventada: T = 180 m²/día, 8 L/s durante 24 horas, con una lectura mal digitada (min 60).
export function ejemplo() {
  const base = { q: 8, T: 180, S: 1e-3, r: 0.1 }, L = [];
  const ruido = k => 0.012 * Math.sin(k * 12.9898) , n0 = 12.4, perd = 1.2;
  let k = 0;
  for (let t = siguienteLectura(0); t <= 1440; t = siguienteLectura(t)) {
    const s = abatimientoTheis({ ...base, t }) + perd + ruido(++k);
    L.push({ f: 'b', t, n: +(n0 + s + (t === 60 ? 0.9 : 0)).toFixed(2), q: t % 60 ? '' : +(8 + ruido(k) * 6).toFixed(2), off: false });
  }
  for (let t = siguienteLectura(0, 'r'); t <= 480; t = siguienteLectura(t, 'r')) {
    const s = abatimientoTheis({ ...base, t: t + 1440 }) - abatimientoTheis({ ...base, t }) + ruido(++k);
    L.push({ f: 'r', t, n: +(n0 + s).toFixed(2), q: '', off: false });
  }
  return { ej: true, p: { nombre: 'Pozo de ejemplo', lugar: '', n0: '12.4', q: '8', bomba: '45', tb: '1440', r: '' }, L, fase: 'b', win: {}, pozos: [], t0: null, t1: null };
}
