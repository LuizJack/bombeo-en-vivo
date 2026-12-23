import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { crearInforme } from '../src/informe.js';
import { analizar, evaluar } from '../src/analisis.js';
import { ejemplo } from '../src/ejemplo.js';
import { vacia } from '../src/estado.js';
// La librería es un script de navegador: se carga con un "module" simulado
const m = { exports: {} };
new Function('module', 'exports', 'require', readFileSync(new URL('../vendor/jspdf.umd.min.js', import.meta.url), 'utf8'))(m, m.exports, () => ({}));
const { jsPDF } = m.exports;
const texto = d => Buffer.from(d.output('arraybuffer')).toString('latin1');

test('El informe del ejemplo trae resultados, recuperación y marca de ejemplo', () => {
  const t = texto(crearInforme(jsPDF, ejemplo()));
  for (const x of ['Datos de ejemplo', 'Transmisividad', 'Tabla de campo', 'Alcance']) assert.ok(t.includes(x), x);
  assert.doesNotMatch(t, /NaN|undefined|Infinity/);
});
test('El informe aguanta datos mínimos, textos largos y emojis', () => {
  const E = { ...vacia(), p: { n0: '3', nombre: 'Pozo 😀 ' + 'x'.repeat(200), obs: 'línea\n'.repeat(120) }, L: [{ f: 'b', t: 1, n: 3.1, q: '', off: false }] };
  assert.doesNotMatch(texto(crearInforme(jsPDF, E)), /NaN|undefined|Infinity/);
});
test('Los avisos del informe no traen órdenes de campo', () => {
  const E = ejemplo(), v = evaluar(E, analizar(E, 'b'));
  assert.ok(v.alertas.some(a => a.includes('Repite'))); assert.ok(!v.informe.some(a => /Repite|Ajusta|Apágala/.test(a)));
});
test('Todo lo que se guarda sin señal existe', () => {
  const L = /ARCHIVOS = \[(.*?)\]/s.exec(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'))[1].match(/'([^']+)'/g).map(x => x.slice(1, -1));
  for (const f of L) assert.ok(existsSync(new URL('../' + f, import.meta.url)), f);
});

test('El informe incluye la prueba escalonada y el modelo del aljibe', () => {
  const E = ejemplo(); E.p.d = '1.5'; E.p.esc = '4 13,2\n8 14,4\n12 16,0\n16 18,1';
  const t = texto(crearInforme(jsPDF, E));
  for (const x of ['Prueba escalonada', 'Eficiencia', 'Papadopulos-Cooper', 'Rango de T']) assert.ok(t.includes(x), x);
  assert.doesNotMatch(t, /NaN|undefined|Infinity/);
});
test('El manifiesto y la página apuntan a íconos que existen', () => {
  const m = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
  for (const i of m.icons) assert.ok(existsSync(new URL('../' + i.src, import.meta.url)), i.src);
  assert.ok(existsSync(new URL('../iconos/icono-180.png', import.meta.url)));
});
