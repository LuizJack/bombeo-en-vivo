import test from 'node:test';
import assert from 'node:assert/strict';
import { lecturaPendiente, tramo, nivelBomba } from '../src/calculo.js';
import { normalizar } from '../src/estado.js';

test('La alarma sigue el horario y se pone al día si se saltaron lecturas', () => {
  assert.equal(lecturaPendiente(0, 0.2), 2);
  assert.equal(lecturaPendiente(5, 5.5), 10);
  assert.equal(lecturaPendiente(5.3, 6), 10);
  assert.equal(lecturaPendiente(118, 118.5), 140);
  assert.equal(lecturaPendiente(778, 778), 840);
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
