// Hidráulica de pozos. Unidades internas: metros, minutos, caudal en L/s, T en m²/día.
export const M3DIA = 86.4; // 1 L/s = 86,4 m³/día
const C = Math.LN10 / (4 * Math.PI); // 0,1832

// Función de pozo de Theis, W(u)
export function W(u) {
  if (u <= 0) return Infinity;
  if (u < 1) {
    let suma = -0.5772156649015329 - Math.log(u), term = 1;
    for (let n = 1; n < 40; n++) { term *= -u / n; suma -= term / n; }
    return suma;
  }
  let f = 0; // fracción continua
  for (let n = 60; n > 0; n--) f = n / (1 + n / (u + f));
  return Math.exp(-u) / (u + f);
}

export function abatimientoTheis({ q, T, S, r, t }) {
  if (t <= 0) return 0;
  return (q * M3DIA) / (4 * Math.PI * T) * W((r * r * S) / (4 * T * (t / 1440)));
}

// Recta por mínimos cuadrados: y = a + b·x
export function recta(puntos) {
  const n = puntos.length;
  if (n < 2) return null;
  const mx = puntos.reduce((s, p) => s + p.x, 0) / n, my = puntos.reduce((s, p) => s + p.y, 0) / n;
  let sxx = 0, sxy = 0, syy = 0;
  for (const p of puntos) { sxx += (p.x - mx) ** 2; sxy += (p.x - mx) * (p.y - my); syy += (p.y - my) ** 2; }
  if (sxx < 1e-12) return null;
  const b = sxy / sxx;
  return { a: my - b * mx, b, r2: syy > 0 ? (sxy * sxy) / (sxx * syy) : 1, n };
}

// Cooper-Jacob. lecturas: [{t, s}]. r solo si es pozo de observación.
export function cooperJacob(lecturas, { q, r = null }) {
  const L = recta(lecturas.map(p => ({ x: Math.log10(p.t), y: p.s })));
  if (!L || L.b <= 0 || !(q > 0)) return null;
  const T = C * q * M3DIA / L.b, out = { ...L, ds: L.b, T };
  if (r > 0) {
    const t0 = 10 ** (-L.a / L.b) / 1440; // días
    out.S = 2.2458 * T * t0 / (r * r);
    out.u = (r * r * out.S) / (4 * T * (Math.min(...lecturas.map(p => p.t)) / 1440));
  }
  return out;
}

// Recuperación de Theis. lecturas: [{t: minutos desde el apagado, s: abatimiento residual}]
export function recuperacion(lecturas, { q, tb }) {
  const L = recta(lecturas.map(p => ({ x: Math.log10((tb + p.t) / p.t), y: p.s })));
  if (!L || L.b <= 0 || !(q > 0)) return null;
  return { ...L, ds: L.b, T: C * q * M3DIA / L.b };
}

// Lecturas que se salen de la línea entre sus vecinas (en log t). Devuelve ids.
export function sospechosas(lecturas) {
  const P = [...lecturas].sort((a, b) => a.t - b.t).filter((p, i, A) => !i || p.t > A[i - 1].t), malas = [];
  while (P.length >= 5 && malas.length < 5) {
    const res = P.slice(1, -1).map((p, k) => {
      const a = P[k], b = P[k + 2], w = Math.log(p.t / a.t) / Math.log(b.t / a.t);
      return { p, d: p.s - (a.s + w * (b.s - a.s)) };
    });
    const med = res.map(x => Math.abs(x.d)).sort((a, b) => a - b)[Math.floor(res.length / 2)];
    const peor = res.reduce((m, x) => Math.abs(x.d) > Math.abs(m.d) ? x : m);
    if (Math.abs(peor.d) <= Math.max(0.15, 6 * med)) break;
    malas.push({ id: peor.p.id, t: peor.p.t, d: peor.d });
    P.splice(P.indexOf(peor.p), 1);
  }
  return malas;
}

// Compara la pendiente de la primera y la segunda mitad (en log t) del tramo.
export function cambioPendiente(lecturas) {
  if (lecturas.length < 8) return null;
  const x = p => Math.log10(p.t), P = [...lecturas].sort((a, b) => a.t - b.t);
  const medio = (x(P[0]) + x(P.at(-1))) / 2;
  const [A, B] = [P.filter(p => x(p) <= medio), P.filter(p => x(p) > medio)];
  if (A.length < 4 || B.length < 4 || x(P.at(-1)) - x(P[0]) < 0.8) return null;
  const f = Q => recta(Q.map(p => ({ x: x(p), y: p.s })));
  const a = f(A), b = f(B);
  if (!a || !b || a.b <= 0) return null;
  const k = b.b / a.b;
  return k > 1.5 ? { tipo: 'barrera', k } : k < 0.6 ? { tipo: 'recarga', k } : null;
}

// Minutos de lectura de la planilla de campo, contados desde el encendido o el apagado. Después de 720, cada hora.
export const HORARIO = [2, 5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 90, 105, 120, 140, 160, 180, 210, 240, 270, 300, 330, 360, 420, 480, 540, 600, 660, 720];
export function siguienteLectura(min) {
  const fin = HORARIO.at(-1);
  return min + 1e-9 < fin ? HORARIO.find(t => t > min + 1e-9) : fin + 60 * (Math.floor((min - fin) / 60 + 1e-9) + 1);
}

// Minuto desde el que el nivel ya no baja (tolerancia en m, al menos medio ciclo logarítmico)
export function estabilizacion(lecturas, tol = 0.01) {
  const P = [...lecturas].sort((a, b) => a.t - b.t);
  if (P.length < 6) return null;
  let i = P.length - 1, mn = P[i].s, mx = mn;
  while (i > 0) { const s = P[i - 1].s; if (Math.max(mx, s) - Math.min(mn, s) > tol / 2 + 1e-9) break; i--; mn = Math.min(mn, s); mx = Math.max(mx, s); }
  return P.length - i >= 5 && Math.log10(P.at(-1).t / P[i].t) >= 0.5 ? P[i].t : null;
}

// Papadopulos-Cooper: minutos en que domina el agua guardada dentro del pozo (radio en m)
export const tiempoAlmacenamiento = (radio, T) => 25 * radio * radio / T * 1440;

// Corrección de Jacob para acuífero libre de espesor saturado b
export const corregirLibre = (s, b) => s - s * s / (2 * b);

// Lectura que toca ahora: la siguiente a la última hecha o, si se saltaron varias, la más reciente ya vencida
export function lecturaPendiente(ultima, ahora) {
  let p = siguienteLectura(ultima);
  const previa = HORARIO.findLast(t => t <= ultima) ?? 0;
  if (p - ultima < 0.2 * (p - (p > 720 ? p - 60 : previa))) p = siguienteLectura(p); // se tomó un poco antes de la hora
  for (let n = siguienteLectura(p); n <= ahora; n = siguienteLectura(n)) p = n;
  return p;
}

// Tramo de cálculo. fijo: [izq, der], donde null significa automático y sigue a las lecturas nuevas.
export function tramo(xs, fase, fijo, est = null) {
  if (!xs.length) return null;
  const mn = Math.min(...xs), mx = Math.max(...xs), fin = est ?? mx;
  const auto = fase === 'b' ? [fin > 30 ? Math.max(mn, Math.min(10, fin / 3)) : mn, fin] : [mn, Math.min(mx, mn * 30)];
  const w = [fijo?.[0] ?? auto[0], fijo?.[1] ?? auto[1]];
  if (w[0] >= w[1]) { if (fijo?.[1] == null) w[1] = mx; else if (fijo?.[0] == null) w[0] = mn; }
  return w;
}

// 'peligro' si el agua está a menos del margen (m) sobre la bomba
export const nivelBomba = (nivel, bomba, margen = 2) => bomba > 0 && nivel >= bomba - margen ? 'peligro' : null;
