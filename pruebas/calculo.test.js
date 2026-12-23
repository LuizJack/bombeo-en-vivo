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
  assert.deepEqual(L, [2, 5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 90, 105, 120, 140, 160, 180, 210, 240, 270, 300, 330, 360, 420, 480, 540, 600, 660, 720, 780, 840, 900]);
  assert.equal(siguienteLectura(725.5), 780);
});
test('Encuentra la estabilización y calla si el nivel sigue bajando', () => {
  const f = g => [...ts, 2000, 3000].map(t => ({ t, s: g(Math.log10(t)) }));
  assert.equal(estabilizacion(f(x => Math.min(x, Math.log10(90)))), 90);
  assert.equal(estabilizacion(f(x => x)), null);
});
test('Almacenamiento en el pozo', () => cerca(tiempoAlmacenamiento(1, 500), 72, 1e-6));
