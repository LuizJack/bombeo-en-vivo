import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { abatimientoTheis, aforo, radioInfluencia, sospechosas } from '../src/calculo.js';
import { analizar, evaluar, vistaPozo } from '../src/analisis.js';
import { crearInforme } from '../src/informe.js';
import { normalizar, vacia, pozoNuevo } from '../src/estado.js';
const m = { exports: {} };
new Function('module', 'exports', 'require', readFileSync(new URL('../vendor/jspdf.umd.min.js', import.meta.url), 'utf8'))(m, m.exports, () => ({}));
const cerca = (a, b, tol) => assert.ok(Math.abs(a / b - 1) < tol, `${a} vs ${b}`);
const T = 400, S = 5e-4, q = 12, ts = [2, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 360, 480, 720];
const lec = (r, n0, extra = 0) => ts.map(t => ({ f: 'b', t, n: n0 + extra + abatimientoTheis({ q, T, S, r, t }), q: '', off: false }));
const prueba = () => ({ ...vacia(), p: { n0: '5', q: '12', tb: '720', d: '0,2', bomba: '30' }, L: lec(0.1, 5, 1), pozos: [{ ...pozoNuevo(1), r: '25', n0: '4,2', L: lec(25, 4.2) }] });

test('El pozo de observación da T, S y radio de influencia con el caudal del bombeado', () => {
  const E = prueba(), z = vistaPozo(E, 0), A = analizar(z, 'b'), v = evaluar(z, A);
  cerca(A.r.T, T, 0.03); cerca(A.r.S, S, 0.1);
  assert.ok(v.cifras.some(c => c[1].includes('Radio de influencia'))); assert.ok(!v.cifras.some(c => c[1].includes('Capacidad')));
  cerca(radioInfluencia(400, 5e-4, 720), Math.sqrt(2.2458 * 400 * 0.5 / 5e-4), 1e-9);
  assert.equal(z.L, E.pozos[0].L); assert.equal(vistaPozo(E, -1), E);
});
test('Avisa si el bombeo no llegó al pozo de observación o falta la distancia', () => {
  const E = prueba(); E.pozos[0].L.forEach(l => l.n = 4.2);
  const v = z => evaluar(z, analizar(z, 'b'));
  assert.match(v(vistaPozo(E, 0)).informe[0], /no bajó/); assert.deepEqual(v(vistaPozo(E, 0)).cifras, []);
  const F = prueba(); F.pozos[0].r = ''; const w = v(vistaPozo(F, 0));
  assert.ok(w.notas.some(n => n.includes('distancia'))); assert.ok(!w.cifras.some(c => /Capacidad|Almacenamiento/.test(c[1])));
});
test('La T con todas las lecturas usa la línea de tendencia completa, como la planilla', () => {
  const E = { ...vacia(), p: { n0: '0', q: '10' }, L: [2, 5, 10, 20, 40, 80, 160, 320, 640, 700, 720].map(t => ({ f: 'b', t, n: 3 + Math.min(Math.log10(t), 2.2), q: '', off: false })) };
  const A = analizar(E, 'b'); assert.ok(A.planilla.T > A.r.T * 1.05); assert.equal(A.planilla.n, 11);
  assert.ok(evaluar(E, A).cifras.some(c => c[1] === 'T con todas las lecturas'));
});
test('Una curva que arranca despacio no se marca como mal digitada', () => {
  const s = [5.7, 5.8, 6.2, 6.4, 6.55, 6.75, 6.98, 7.15, 7.3, 7.45, 7.55, 7.62, 7.66], t = [2, 5, 10, 15, 20, 30, 50, 80, 120, 180, 270, 360, 720];
  assert.deepEqual(sospechosas(t.map((x, id) => ({ id, t: x, s: s[id] }))), []);
  s[6] += 0.6; assert.deepEqual(sospechosas(t.map((x, id) => ({ id, t: x, s: s[id] }))).map(x => x.t), [50]);
});
test('Aforo con recipiente', () => {
  const a = aforo(70, [2.3, 2.19, 2.26, 2.17, 2.34, 2.35, NaN]);
  cerca(a.q, 30.8886, 1e-5); assert.equal(a.n, 6); assert.equal(aforo(NaN, [2]), null); assert.equal(aforo(70, []), null);
});
test('Los pozos se guardan, se limpian y salen en el informe', () => {
  const E = normalizar(JSON.parse(JSON.stringify(prueba()))); assert.equal(E.pozos.length, 1); assert.equal(E.pozos[0].L.length, ts.length); assert.equal(E.pozos[0].n0, '4,2');
  const X = normalizar({ p: {}, L: [], pozos: [null, { L: [null, { f: 'b', t: 0, n: 2 }] }] }); assert.equal(X.pozos.length, 1); assert.equal(X.pozos[0].n0, '2'); assert.deepEqual(X.pozos[0].L, []);
  assert.deepEqual(normalizar({ p: {}, L: [] }).pozos, []);
  E.L.push({ f: 'r', t: 0, n: 7, q: '', off: false }, { f: 'r', t: 5, n: 6, q: '', off: false });
  const t = Buffer.from(crearInforme(m.exports.jsPDF, E).output('arraybuffer')).toString('latin1');
  assert.ok(t.includes('Tabla de campo, Observaci')); assert.doesNotMatch(t, /NaN|undefined|Infinity/);
});
