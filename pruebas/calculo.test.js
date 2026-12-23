import test from 'node:test';
import assert from 'node:assert/strict';
import { W, abatimientoTheis as s, cooperJacob, recuperacion, sospechosas, cambioPendiente, siguienteLectura, estabilizacion, tiempoAlmacenamiento } from '../src/calculo.js';
import { ejemplo } from '../src/ejemplo.js';
const cerca = (a, b, tol) => assert.ok(Math.abs(a / b - 1) < tol, `${a} vs ${b}`);
const T = 250, S = 2e-4, q = 10, r = 30, ts = [10, 15, 20, 30, 45, 60, 90, 120, 240, 480, 960, 1440];

test('W(u) coincide con valores de tabla', () => {
  cerca(W(1), 0.2194, 1e-3); cerca(W(0.1), 1.8229, 1e-3); cerca(W(1e-4), 8.6332, 1e-3); cerca(W(2), 0.0489, 2e-3);
});
test('Cooper-Jacob recupera T y S', () => {
  const x = cooperJacob(ts.map(t => ({ t, s: s({ q, T, S, r, t }) })), { q, r });
  cerca(x.T, T, 0.02); cerca(x.S, S, 0.05); assert.ok(x.u < 0.05);
});
test('La recuperación recupera T', () => {
  const x = recuperacion(ts.map(t => ({ t, s: s({ q, T, S, r, t: t + 1440 }) - s({ q, T, S, r, t }) })), { q, tb: 1440 });
  cerca(x.T, T, 0.03);
});
test('Detecta solo la lectura mal digitada', () => {
  const L = ejemplo().L.filter(l => l.f === 'b').map((l, id) => ({ id, t: l.t, s: l.n - 12.4 }));
  assert.deepEqual(sospechosas(L).map(m => m.t), [60]);
  const x = cooperJacob(L.filter(l => l.t !== 60), { q: 8 }); cerca(x.T, 180, 0.04);
});
test('Detecta barrera y recarga, y calla en acuífero ideal', () => {
  const f = g => ts.map(t => ({ t, s: g(Math.log10(t)) }));
  assert.equal(cambioPendiente(f(x => x)), null);
  assert.equal(cambioPendiente(f(x => x < 2.1 ? x : 2 * x - 2.1)).tipo, 'barrera');
  assert.equal(cambioPendiente(f(x => Math.min(x, 2.1))).tipo, 'recarga');
});
test('Horario de la planilla de campo', () => {
  const L = []; for (let t = siguienteLectura(0); t <= 900; t = siguienteLectura(t)) L.push(t);
  assert.deepEqual(L, [2, 5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 90, 105, 120, 140, 160, 180, 210, 240, 270, 300, 330, 360, 420, 480, 540, 600, 660, 720, 780, 900]);
  assert.equal(siguienteLectura(725.5), 780); assert.equal(siguienteLectura(1300), 1440); assert.equal(siguienteLectura(1440), 1620);
  assert.equal(siguienteLectura(0, 'r'), 5); assert.equal(siguienteLectura(10, 'r'), 12); assert.equal(siguienteLectura(220, 'r'), 310); assert.equal(siguienteLectura(400, 'r'), 490);
});
test('Encuentra la estabilización y calla si el nivel sigue bajando', () => {
  const f = g => [...ts, 2000, 3000].map(t => ({ t, s: g(Math.log10(t)) }));
  assert.equal(estabilizacion(f(x => Math.min(x, Math.log10(90)))), 90);
  assert.equal(estabilizacion(f(x => x)), null);
});
test('Almacenamiento en el pozo', () => cerca(tiempoAlmacenamiento(1, 500), 72, 1e-6));

// ---------- incertidumbre, derivada, pozos anchos y escalonada ----------
import { rangoT, recta, derivada, tramoRadial, regimen, besselK, abatimientoPozo, fraccionAlmacenada, finAlmacenamiento, escalonada, M3DIA } from '../src/calculo.js';
test('El rango de T contiene el valor real y se abre con el ruido', () => {
  // recta exacta para T = 250 más un ruido conocido
  const b = q * M3DIA * Math.LN10 / (4 * Math.PI * T), f = ruido => cooperJacob(ts.map((t, i) => ({ t, s: 1 + b * Math.log10(t) + ruido * Math.sin(i * 3.3) })), { q });
  const fino = f(0.005), grueso = f(0.05);
  assert.ok(fino.rango[0] < T && T < fino.rango[1]);
  assert.ok(grueso.rango[1] - grueso.rango[0] > 3 * (fino.rango[1] - fino.rango[0]));
  assert.equal(rangoT(recta([{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 2.1 }]), q), null);
});
test('Detecta un error pequeño en un pozo que abate poco', () => {
  const L = ts.map((t, id) => ({ id, t, s: 0.1 * Math.log10(t) + (t === 60 ? 0.06 : 0) }));
  assert.deepEqual(sospechosas(L).map(m => m.t), [60]);
  assert.deepEqual(sospechosas(L.map(p => ({ ...p, s: 10 * p.s - (p.t === 60 ? 0.54 : 0) }))), []);
});
test('La derivada de una recta semilogarítmica es su pendiente entre 2,303', () => {
  const D = derivada(ts.map(t => ({ x: t, s: 1 + 0.7 * Math.log10(t) })));
  assert.equal(D.length, ts.length - 2);
  for (const p of D) cerca(p.d, 0.7 / Math.LN10, 1e-9);
});
test('La derivada encuentra el tramo radial, la barrera y la recarga', () => {
  const tt = [1, 2, 3, 5, 7, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 360, 480, 720, 960, 1440];
  const f = g => derivada(tt.map(t => ({ x: t, s: g(Math.log10(t)) })));
  const ideal = f(x => 1 + x), R = tramoRadial(ideal);
  assert.equal(R.x0, 2); assert.equal(R.x1, 960); assert.equal(regimen(ideal, R).despues, null);
  const barrera = f(x => x < 2 ? 1 + x : 2 * x - 1), Rb = tramoRadial(barrera);
  assert.ok(Rb.x1 <= 120); assert.equal(regimen(barrera, Rb).despues, 'barrera');
  const recarga = f(x => 1 + Math.min(x, 2)), Rr = tramoRadial(recarga);
  assert.ok(Rr.x1 <= 120); assert.equal(regimen(recarga, Rr).despues, 'recarga');
  assert.equal(tramoRadial(f(x => 1 + x).slice(0, 3)), null);
});
test('K0 y K1 coinciden con valores de tabla', () => {
  cerca(besselK(0, 1), 0.4210244382, 1e-9); cerca(besselK(1, 1), 0.6019072302, 1e-9);
  cerca(besselK(0, 0.1), 2.4270690247, 1e-9); cerca(besselK(1, 5), 0.0040446134, 1e-7);
});
test('Papadopulos-Cooper: al principio el agua sale del pozo y al final llega a la recta', () => {
  const p = { q: 5, T: 50, a: 1, b: 5 * M3DIA * Math.LN10 / (4 * Math.PI * 50), rc: 0.75 };
  cerca(abatimientoPozo({ ...p, t: 0.2 }), 5 * 0.06 * 0.2 / (Math.PI * 0.75 ** 2), 0.05);
  cerca(abatimientoPozo({ ...p, t: 5000 }), p.a + p.b * Math.log10(5000), 0.005);
  assert.ok(abatimientoPozo({ ...p, t: 50 }) < p.a + p.b * Math.log10(50));
  // en un pozo angosto la curva llega a la recta mucho antes
  cerca(abatimientoPozo({ ...p, rc: 0.05, t: 300 }), p.a + p.b * Math.log10(300), 0.005);
  assert.ok(abatimientoPozo({ ...p, rc: 0.05, t: 50 }) > abatimientoPozo({ ...p, t: 50 }));
});
test('Agua que sale del propio pozo', () => {
  cerca(fraccionAlmacenada(1, 2, 10, 60), Math.PI * 2 / 36, 1e-9);
  const P = [10, 30, 100, 300, 1000].map(t => ({ t, s: 2 }));
  assert.equal(finAlmacenamiento(P, 1, 10), 300); assert.equal(finAlmacenamiento(P.slice(0, 2), 1, 10), Infinity); assert.equal(finAlmacenamiento([], 1, 10), null);
});
test('La prueba escalonada recupera B, C y la eficiencia', () => {
  const x = escalonada([4, 8, 12, 16].map(q => ({ q, s: 0.15 * q + 0.012 * q * q })));
  cerca(x.B, 0.15, 1e-6); cerca(x.C, 0.012, 1e-6); cerca(x.ef(10), 100 * 0.15 / 0.27, 1e-6); assert.ok(x.valida);
  assert.equal(escalonada([{ q: 4, s: 1 }, { q: 8, s: 2 }]), null);
  assert.equal(escalonada([4, 8, 12].map(q => ({ q, s: 3 - 0.1 * q }))).valida, false);
});
