import test from 'node:test';
import assert from 'node:assert/strict';
import { lecturaPendiente, tramo, nivelBomba } from '../src/calculo.js';
import { normalizar } from '../src/estado.js';

test('La alarma sigue el horario y se pone al día si se saltaron lecturas', () => {
  assert.equal(lecturaPendiente(0, 0.2), 2);
  assert.equal(lecturaPendiente(5, 5.5), 10);
  assert.equal(lecturaPendiente(5.3, 6), 10);
  assert.equal(lecturaPendiente(118, 118.5), 140);
  assert.equal(lecturaPendiente(778, 778), 900);
  assert.equal(lecturaPendiente(0, 1, 'r'), 5);
  assert.equal(lecturaPendiente(10, 15, 'r'), 14);
  assert.equal(lecturaPendiente(5, 31), 30);
});
test('Mover una barra no congela la otra', () => {
  assert.deepEqual(tramo([1, 5, 12], 'b', [3, null]), [3, 12]);
  assert.deepEqual(tramo([1, 5, 12, 18], 'b', [3, null]), [3, 18]);
  assert.deepEqual(tramo([1, 5, 12, 18], 'b', [3, 12]), [3, 12]);
  assert.deepEqual(tramo([100, 10, 2], 'r', [null, 50]), [2, 50]);
});
test('El tramo automático termina en la estabilización y nunca se invierte', () => {
  assert.deepEqual(tramo([2, 10, 75, 720], 'b', null, 75), [10, 75]);
  assert.deepEqual(tramo([2, 10, 75, 720], 'b', [90, null], 75), [90, 720]);
});
test('Avisa del nivel cerca de la bomba', () => {
  assert.equal(nivelBomba(14.9, 15.5), 'peligro');
  assert.equal(nivelBomba(12, 15.5), null);
  assert.equal(nivelBomba(12, NaN), null);
});
test('Una copia dañada no bloquea la app', () => {
  assert.equal(normalizar(null), null); assert.equal(normalizar({ L: 3 }), null);
  const E = normalizar({ p: { n0: '3,77', x: 1 }, L: [null, 5, { f: 'b', t: 2, n: 3.9 }], win: { b: ['a', 5] }, fase: 'z' });
  assert.equal(E.L.length, 1); assert.equal(E.fase, 'b'); assert.deepEqual(E.win.b, [null, 5]); assert.deepEqual(E.p, { n0: '3,77' });
});
test('El minuto 0 de una copia pasa a ser el nivel estático', () => {
  const E = normalizar({ p: {}, L: [{ f: 'b', t: 0, n: 3.77 }, { f: 'b', t: 2, n: 3.9 }] });
  assert.equal(E.p.n0, '3.77'); assert.deepEqual(E.L.map(l => l.t), [2]);
});

// ---------- análisis completo, historial ----------
import { analizar, evaluar, analizarEscalonada } from '../src/analisis.js';
import { ejemplo } from '../src/ejemplo.js';
import { resumen } from '../src/historial.js';
import { vacia } from '../src/estado.js';
import { abatimientoTheis } from '../src/calculo.js';

test('El tramo automático sigue a la derivada y respeta las barras fijas', () => {
  assert.deepEqual(tramo([2, 10, 75, 720], 'b', null, null, [10, 75]), [10, 75]);
  assert.deepEqual(tramo([2, 10, 75, 720], 'b', [null, 300], null, [10, 75]), [10, 300]);
  assert.deepEqual(tramo([2, 10, 75, 720], 'b', null, 40, [10, 75]), [10, 40]);
  const A = analizar(ejemplo(), 'b');
  assert.deepEqual(A.w, [5, 1440]); assert.ok(Math.abs(A.r.T / 180 - 1) < 0.04); assert.ok(A.r.rango[0] < A.r.T && A.r.T < A.r.rango[1]);
});
test('Si el caudal varía, el abatimiento se corrige al caudal medio', () => {
  // Bombeo a 8 L/s que baja a 6 L/s desde el minuto 100; el nivel responde en proporción
  const E = { ...vacia(), p: { n0: '10' }, L: [5, 10, 20, 40, 80, 160, 320, 640].map(t => ({ f: 'b', t, n: 10 + abatimientoTheis({ q: t > 100 ? 6 : 8, T: 200, S: 1e-3, r: 0.1, t }), q: t > 100 ? 6 : 8, off: false })) };
  const A = analizar(E, 'b'), v = evaluar(E, A);
  assert.ok(A.norm); assert.ok(Math.abs(A.r.T / 200 - 1) < 0.03, String(A.r.T));
  assert.ok(A.P.at(-1).s > A.P.at(-1).sr); assert.ok(v.informe.some(t => t.includes('normalizó')));
  assert.equal(analizar(ejemplo(), 'b').norm, false);
});
test('En un aljibe avisa del agua guardada y dibuja Papadopulos-Cooper', () => {
  const E = ejemplo(); E.p.d = '1.5';
  const A = analizar(E, 'b'), v = evaluar(E, A);
  assert.equal(A.modelo.nombre, 'Papadopulos-Cooper'); assert.ok(A.modelo.s(5) < A.r.a + A.r.b * Math.log10(5));
  assert.ok(v.alertas.some(t => t.includes('agua guardada'))); assert.ok(v.cifras.some(c => c[1].includes('propio pozo')));
  E.p.d = ''; E.p.r = '30'; assert.equal(analizar(E, 'b').modelo.nombre, 'Theis');
});
test('La prueba escalonada se lee del texto y explica el resultado', () => {
  const E = { ...vacia(), p: { n0: '12,4', esc: '4 13,2\n8;14,4\n12\t16,0\n16 18,1' } }, X = analizarEscalonada(E);
  assert.equal(X.pasos.length, 4); assert.ok(X.r.valida); assert.ok(X.cifras.some(c => c[1].includes('Eficiencia'))); assert.ok(X.informe[0].includes('Hantush'));
  assert.equal(analizarEscalonada({ ...E, p: { n0: '12,4', esc: '4 13,2' } }).r, null);
  assert.deepEqual(analizarEscalonada(vacia()).pasos, []);
});
test('Cada prueba tiene su id y el historial guarda una copia suelta', () => {
  const a = vacia(), b = vacia();
  assert.notEqual(a.id, b.id); assert.equal(normalizar({ id: 'abc-1', p: {}, L: [] }).id, 'abc-1'); assert.notEqual(normalizar({ id: '<x>', p: {}, L: [] }).id, '<x>');
  a.p.nombre = 'Pozo 1'; a.L.push({ f: 'b', t: 2, n: 3, q: '', off: false });
  const r = resumen(a, 5); a.L[0].n = 9;
  assert.deepEqual([r.id, r.nombre, r.n, r.act, r.E.L[0].n], [a.id, 'Pozo 1', 1, 5, 3]);
  assert.equal(normalizar({ p: { esc: '4 13' }, L: [] }).p.esc, '4 13');
});
