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
  // eb: error estándar de la pendiente
  return { a: my - b * mx, b, r2: syy > 0 ? (sxy * sxy) / (sxx * syy) : 1, n, eb: n > 2 ? Math.sqrt(Math.max(0, syy - b * sxy) / ((n - 2) * sxx)) : null };
}

// t de Student al 95 % (dos colas) para gl grados de libertad
const T95 = [12.71, 4.30, 3.18, 2.78, 2.57, 2.45, 2.36, 2.31, 2.26, 2.23, 2.20, 2.18, 2.16, 2.14, 2.13, 2.12, 2.11, 2.10, 2.09, 2.09, 2.08, 2.07, 2.07, 2.06, 2.06, 2.06, 2.05, 2.05, 2.05, 2.04];
export const t95 = gl => gl < 1 ? Infinity : T95[gl - 1] ?? (gl < 60 ? 2.02 : 1.98);
// Rango de T al 95 % por la dispersión de las lecturas alrededor de la recta. null si no se puede acotar.
export function rangoT(L, q) {
  if (!L || L.eb == null || L.n < 4) return null;
  const h = t95(L.n - 2) * L.eb;
  return L.b - h > 0 ? [C * q * M3DIA / (L.b + h), C * q * M3DIA / (L.b - h)] : null;
}

// Cooper-Jacob. lecturas: [{t, s}]. r solo si es pozo de observación.
export function cooperJacob(lecturas, { q, r = null }) {
  const L = recta(lecturas.map(p => ({ x: Math.log10(p.t), y: p.s })));
  if (!L || L.b <= 0 || !(q > 0)) return null;
  const T = C * q * M3DIA / L.b, out = { ...L, ds: L.b, T, rango: rangoT(L, q) };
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
  return { ...L, ds: L.b, T: C * q * M3DIA / L.b, rango: rangoT(L, q) };
}

// Lecturas que se salen de la línea entre sus vecinas (en log t). Devuelve ids.
// El umbral mínimo es el 10 % del abatimiento total, entre 3 y 50 cm: en pozos que abaten poco, un error pequeño también cuenta.
export function sospechosas(lecturas) {
  const P = [...lecturas].sort((a, b) => a.t - b.t).filter((p, i, A) => !i || p.t > A[i - 1].t), malas = [];
  const S = P.map(p => p.s), piso = Math.min(0.5, Math.max(0.03, 0.1 * (Math.max(...S) - Math.min(...S))));
  while (P.length >= 5 && malas.length < 5) {
    const res = P.slice(1, -1).map((p, k) => {
      const a = P[k], b = P[k + 2], w = Math.log(p.t / a.t) / Math.log(b.t / a.t);
      return { p, d: p.s - (a.s + w * (b.s - a.s)) };
    });
    const med = res.map(x => Math.abs(x.d)).sort((a, b) => a - b)[Math.floor(res.length / 2)];
    const peor = res.reduce((m, x) => Math.abs(x.d) > Math.abs(m.d) ? x : m);
    if (Math.abs(peor.d) <= Math.max(piso, 6 * med)) break;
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

// Minutos de lectura de la planilla de campo. b: desde el encendido. r: desde el apagado.
export const HORARIO = [2, 5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 90, 105, 120, 140, 160, 180, 210, 240, 270, 300, 330, 360, 420, 480, 540, 600, 660, 720, 780, 900, 1080, 1260, 1440];
export const HORARIO_R = [5, 10, 12, 14, 16, 18, 20, 25, 30, 35, 40, 45, 50, 55, 60, 70, 80, 90, 100, 110, 120, 140, 160, 180, 200, 220, 310, 400];
// Al acabarse la lista sigue con el último intervalo: cada 180 min en bombeo y cada 90 en recuperación
export function siguienteLectura(min, fase = 'b') {
  const H = fase === 'r' ? HORARIO_R : HORARIO, fin = H.at(-1), paso = fin - H.at(-2);
  return min + 1e-9 < fin ? H.find(t => t > min + 1e-9) : fin + paso * (Math.floor((min - fin) / paso + 1e-9) + 1);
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
export function lecturaPendiente(ultima, ahora, fase = 'b') {
  const sig = m => siguienteLectura(m, fase);
  let previa = 0, p = sig(0);
  while (p <= ultima) { previa = p; p = sig(p); }
  if (p - ultima < 0.2 * (p - previa)) p = sig(p); // se tomó un poco antes de la hora
  for (let n = sig(p); n <= ahora; n = sig(n)) p = n;
  return p;
}

// Aforo con recipiente: volumen en litros y tiempos de llenado en segundos. Promedia los caudales de cada llenado, en L/s.
export function aforo(volumen, tiempos) {
  const Q = tiempos.filter(t => t > 0).map(t => volumen / t);
  return volumen > 0 && Q.length ? { q: Q.reduce((a, b) => a + b, 0) / Q.length, n: Q.length, min: Math.min(...Q), max: Math.max(...Q) } : null;
}

// Radio de influencia (Cooper-Jacob), en m. t en minutos: se pasa a días porque T está en m²/día.
export const radioInfluencia = (T, S, t) => Math.sqrt(2.2458 * T * (t / 1440) / S);

// Tramo de cálculo. fijo: [izq, der], donde null significa automático y sigue a las lecturas nuevas.
// radial: [izq, der] del tramo de flujo radial que marca la derivada; si falta, se usa una regla fija.
export function tramo(xs, fase, fijo, est = null, radial = null) {
  if (!xs.length) return null;
  const mn = Math.min(...xs), mx = Math.max(...xs), fin = est ?? mx;
  const auto = radial && radial[0] < Math.min(radial[1], fin) ? [radial[0], Math.min(radial[1], fin)] : fase === 'b' ? [fin > 30 ? Math.max(mn, Math.min(10, fin / 3)) : mn, fin] : [mn, Math.min(mx, mn * 30)];
  const w = [fijo?.[0] ?? auto[0], fijo?.[1] ?? auto[1]];
  if (w[0] >= w[1]) { if (fijo?.[1] == null) w[1] = mx; else if (fijo?.[0] == null) w[0] = mn; }
  return w;
}

// 'peligro' si el agua está a menos del margen (m) sobre la bomba
export const nivelBomba = (nivel, bomba, margen = 2) => bomba > 0 && nivel >= bomba - margen ? 'peligro' : null;

// ---------- Derivada de Bourdet ----------
// Derivada del abatimiento respecto a ln(x). P: [{x, s}]; x es el minuto (bombeo) o t/t' (recuperación).
// L: separación mínima, en ln, entre cada punto y los dos vecinos con que se calcula; suaviza el ruido de las lecturas a mano.
export function derivada(P, L = 0.5) {
  const Q = P.filter(p => p.x > 0 && isFinite(p.s)).sort((a, b) => a.x - b.x).filter((p, i, A) => !i || p.x > A[i - 1].x), out = [];
  for (let i = 1; i < Q.length - 1; i++) {
    const li = Math.log(Q[i].x); let j = i - 1, k = i + 1;
    while (j > 0 && li - Math.log(Q[j].x) < L) j--;
    while (k < Q.length - 1 && Math.log(Q[k].x) - li < L) k++;
    const x1 = li - Math.log(Q[j].x), x2 = Math.log(Q[k].x) - li;
    out.push({ ...Q[i], d: ((Q[i].s - Q[j].s) / x1 * x2 + (Q[k].s - Q[i].s) / x2 * x1) / (x1 + x2) });
  }
  return out;
}
const mediana = V => { const S = [...V].sort((a, b) => a - b), m = S.length >> 1; return S.length % 2 ? S[m] : (S[m - 1] + S[m]) / 2; };

// Tramo de flujo radial: el más largo (en log x) donde la derivada es plana, es decir, se mantiene a ±tol de su mediana.
// D: salida de derivada(). Devuelve { i, j, x0, x1, d } o null si no hay al menos 4 puntos en medio ciclo logarítmico.
export function tramoRadial(D, tol = 0.3) {
  let mejor = null;
  for (let i = 0; i < D.length; i++) for (let j = i + 3; j < D.length; j++) {
    const V = D.slice(i, j + 1).map(p => p.d);
    if (V.some(d => !(d > 0))) break;
    const med = mediana(V), largo = Math.log10(D[j].x / D[i].x);
    if (largo >= 0.5 && V.every(d => Math.abs(d / med - 1) <= tol) && (!mejor || largo >= mejor.largo)) mejor = { i, j, x0: D[i].x, x1: D[j].x, d: med, largo };
  }
  return mejor;
}

// Qué pasa antes y después del tramo radial R. antes: 'almacenamiento' si la derivada hace joroba.
// despues: 'barrera' si la derivada sube más de 1,5 veces, 'recarga' si cae a menos de 0,6. k: cuánto cambia.
export function regimen(D, R) {
  const A = D.slice(0, R.i).map(p => p.d), B = D.slice(R.j + 1).map(p => p.d), out = { antes: null, despues: null, k: null };
  if (A.length >= 2 && mediana(A) > 1.3 * R.d) out.antes = 'almacenamiento';
  if (B.length >= 3) { const k = mediana(B) / R.d; out.k = k; out.despues = k > 1.5 ? 'barrera' : k < 0.6 ? 'recarga' : null; }
  return out;
}

// ---------- Pozos anchos ----------
// Parte del agua bombeada hasta el minuto t que salió de la que estaba guardada dentro del pozo (radio en m, s en m, q en L/s).
export const fraccionAlmacenada = (radio, s, q, t) => Math.PI * radio * radio * s / (q * 0.06 * t);
// Minuto desde el que esa parte se queda por debajo del límite (5 %). Infinity si todavía no pasa; null sin lecturas.
export function finAlmacenamiento(P, radio, q, limite = 0.05) {
  const Q = [...P].sort((a, b) => a.t - b.t); let i = Q.length;
  while (i > 0 && fraccionAlmacenada(radio, Q[i - 1].s, q, Q[i - 1].t) < limite) i--;
  return i < Q.length ? Q[i].t : Q.length ? Infinity : null;
}

// Funciones de Bessel modificadas K0 y K1, por la regla del trapecio sobre K(x) = ∫ exp(-x·cosh u)·cosh(nu·u) du
export function besselK(nu, x) {
  const h = Math.min(0.1, 0.4 / Math.sqrt(x)); let suma = 0.5 * Math.exp(-x);
  for (let u = h; ; u += h) { const e = x * Math.cosh(u); if (e > 745) break; const v = Math.exp(-e) * Math.cosh(nu * u); suma += v; if (v < suma * 1e-17) break; }
  return suma * h;
}
// Inversión numérica de Laplace (Stehfest, 10 términos)
const STEHFEST = (() => {
  const N = 10, f = n => { let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; }, V = [];
  for (let i = 1; i <= N; i++) {
    let s = 0;
    for (let k = Math.floor((i + 1) / 2); k <= Math.min(i, N / 2); k++) s += k ** (N / 2) * f(2 * k) / (f(N / 2 - k) * f(k) * f(k - 1) * f(i - k) * f(2 * k - i));
    V.push((-1) ** (i + N / 2) * s);
  }
  return V;
})();
const invertir = (F, t) => Math.LN2 / t * STEHFEST.reduce((s, v, i) => s + v * F((i + 1) * Math.LN2 / t), 0);

// Papadopulos-Cooper: abatimiento dentro de un pozo que guarda agua (radio del revestimiento rc, en m).
// a y b son la recta de Cooper-Jacob del tramo radial (s = a + b·log10 t): la curva llega a esa recta cuando se agota el efecto del pozo.
// Así no hace falta conocer S ni el radio efectivo, que en el pozo bombeado no se pueden separar de las pérdidas de carga.
export function abatimientoPozo({ q, T, a, b, rc, t }) {
  const t0 = 10 ** (-a / b); // minuto en que la recta cruza s = 0
  if (!(t > 0) || !(t0 > 0) || !isFinite(t0)) return NaN;
  const tD = t / (2.2458 * t0), CD = rc * rc / (2 * 2.2458 * T * t0 / 1440);
  const sD = invertir(p => { const z = Math.sqrt(p), k0 = besselK(0, z); return k0 / (p * (z * besselK(1, z) + CD * p * k0)); }, tD);
  return q * M3DIA / (2 * Math.PI * T) * sD;
}

// ---------- Prueba escalonada (Hantush-Bierschenk) ----------
// pasos: [{q en L/s, s abatimiento al final del escalón en m}]. Ajusta s/Q = B + C·Q.
// B: pérdida en el acuífero, m por L/s. C: pérdida en el pozo, m por (L/s)². ef(q): eficiencia del pozo, %.
export function escalonada(pasos) {
  const V = pasos.filter(p => p.q > 0 && p.s > 0);
  if (V.length < 3) return null;
  const L = recta(V.map(p => ({ x: p.q, y: p.s / p.q })));
  if (!L) return null;
  return { B: L.a, C: L.b, r2: L.r2, n: L.n, valida: L.a > 0 && L.b >= 0, ef: q => 100 * L.a / (L.a + L.b * q) };
}
