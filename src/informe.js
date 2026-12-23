// Informe en PDF. Recibe el constructor de jsPDF para poder probarlo en Node.
import { num, es, dur, tb, analizar, evaluar, analizarEscalonada, vistaPozo } from './analisis.js';

const AZUL = [7, 80, 105], AGUA = [211, 235, 242], TINTA = [12, 36, 48], GRIS = [74, 98, 109], LINEA = [195, 210, 216], ROJO = [198, 42, 18];
const M = 18, ANCHO = 215.9 - 2 * M, FONDO = 258;
// Las fuentes estándar del PDF solo traen el alfabeto latino
const limpio = t => String(t ?? '').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014\u2212]/g, '-').replace(/\u0394/g, 'd').replace(/[^\n\x20-\x7e\xa0-\xff]/g, '');

export function crearInforme(jsPDF, E) {
  const d = new jsPDF({ unit: 'mm', format: 'letter' }), p = E.p;
  let y = 0;
  const letra = (z, negrita, color = TINTA) => { d.setFont('helvetica', negrita ? 'bold' : 'normal'); d.setFontSize(z); d.setTextColor(...color); };
  const pagina = () => { d.addPage(); y = 22; };
  const cabe = h => { if (y + h > FONDO) pagina(); };
  const titulo = (t, h = 20) => { cabe(h); letra(14, true, AZUL); d.text(t, M, y); y += 7; };
  const parrafo = (t, z = 10.5) => { letra(z); for (const l of d.splitTextToSize(limpio(t), ANCHO)) { cabe(5); letra(z); d.text(l, M, y); y += 5; } y += 2; };
  const punto = t => { letra(10.5); const L = d.splitTextToSize(limpio(t), ANCHO - 5); cabe(L.length * 5); letra(10.5); d.setFillColor(...AZUL); d.circle(M + 1.2, y - 1.3, .8, 'F'); d.text(L, M + 5, y, { lineHeightFactor: 1.35 }); y += L.length * 5 + 1.5; };
  const tarjetas = C => {
    const w = ANCHO / 3;
    for (let i = 0; i < C.length; i += 3) { cabe(15); C.slice(i, i + 3).forEach(([v, n], k) => { letra(15, true); d.text(limpio(v), M + k * w, y + 4); letra(9, false, GRIS); d.text(limpio(n), M + k * w, y + 9); }); y += 15; }
    y += 1;
  };

  // Encabezado
  d.setFillColor(...AZUL); d.rect(0, 0, 216, 34, 'F');
  letra(20, true, [255, 255, 255]); d.text('Informe de prueba de bombeo', M, 16);
  letra(12, false, [255, 255, 255]); d.text(d.splitTextToSize(limpio([p.nombre, p.lugar].filter(Boolean).join(', ') || 'Pozo sin nombre'), ANCHO)[0], M, 25);
  y = 44;
  if (E.ej) { letra(10.5, true, ROJO); d.text('Datos de ejemplo inventados. No corresponden a un pozo real.', M, y); y += 9; }

  // Datos generales
  const b = analizar(E, 'b'), r = analizar(E, 'r'), rb = evaluar(E, b), rr = evaluar(E, r), obs = num(p.r) > 0, ult = b.B.at(-1);
  const u = (v, x) => isFinite(num(v)) ? `${String(v).replace('.', ',')} ${x}` : '', fecha = /^(\d{4})-(\d\d)-(\d\d)$/.exec(p.fecha || '');
  const ficha = [['Cliente', p.cliente], ['Fecha', fecha ? `${fecha[3]}/${fecha[2]}/${fecha[1]}` : p.fecha], ['Coordenadas', p.coord], ['Profundidad del pozo', u(p.prof, 'm')], ['Diámetro del pozo', u(p.d, 'm')], ['Bomba', p.equipo], ['Profundidad de la bomba', u(p.bomba, 'm')], ['Espesor saturado', u(p.b, 'm')], ['Caudal', b.q > 0 ? es(b.q) + ' L/s' : ''], ['Aforo', num(p.afv) > 0 && p.aft ? `Recipiente de ${es(num(p.afv))} L` : ''], ['Duración del bombeo', tb(E) > 0 ? dur(tb(E)) : ''], ['Nivel estático', u(p.n0, 'm')], [obs ? 'Nivel final en el pozo de observación' : 'Nivel dinámico final', ult ? es(num(p.n0) + ult.sr, 2) + ' m' : ''], ['Abatimiento final', ult ? es(ult.sr, 2) + ' m' : ''], ['Niveles medidos en', obs ? `Pozo de observación a ${u(p.r, 'm')}` : E.pozos?.length ? `Pozo bombeado y ${E.pozos.length} de observación` : 'Pozo bombeado']].filter(x => x[1]);
  titulo('Datos de la prueba');
  for (let i = 0; i < ficha.length; i += 2) {
    const F = ficha.slice(i, i + 2).map(([n, v]) => { letra(10.5, true); return [n, d.splitTextToSize(limpio(v), ANCHO / 2 - 6)]; }), h = 5.5 + Math.max(...F.map(f => f[1].length)) * 4.8;
    cabe(h); F.forEach(([n, v], k) => { letra(9, false, GRIS); d.text(n, M + k * ANCHO / 2, y); letra(10.5, true); d.text(v, M + k * ANCHO / 2, y + 4.8); }); y += h + 1.5;
  }
  y += 4;

  const seccion = (nombre, A, V, metodo) => {
    titulo(nombre, 100); grafica(d, A, y, letra); y += 84;
    if (A.r) { parrafo(metodo + (A.norm ? ' La gráfica muestra los abatimientos normalizados al caudal medio.' : ''), 9.5); tarjetas(V.cifras); } else parrafo('No hay datos suficientes para calcular la transmisividad en esta fase.');
    y += 2;
  };
  seccion('Bombeo', b, rb, b.r && `Método de Cooper-Jacob, con las lecturas entre los minutos ${es(b.w[0])} y ${es(b.w[1])} (franja sombreada).`);
  if (r.P.length) seccion('Recuperación', r, rr, r.r && `Método de recuperación de Theis, con las lecturas entre t/t' = ${es(r.w[0])} y ${es(r.w[1])} (franja sombreada).`);

  // Pozos de observación
  const Ob = (E.pozos ?? []).map((_, k) => { const z = vistaPozo(E, k), b = analizar(z, 'b'), r = analizar(z, 'r'); return { z, b, r, vb: evaluar(z, b), vr: evaluar(z, r), n: limpio(z.p.nombre) || `Observación ${k + 1}` }; }).filter(o => o.b.P.length || o.r.P.length);
  for (const o of Ob) {
    if (o.b.P.length) seccion(`${o.n}${num(o.z.p.r) > 0 ? `, a ${es(num(o.z.p.r))} m` : ''}`, o.b, o.vb, o.b.r && `Pozo de observación, método de Cooper-Jacob, con las lecturas entre los minutos ${es(o.b.w[0])} y ${es(o.b.w[1])} (franja sombreada).`);
    if (o.r.P.length) seccion(`${o.n}, recuperación`, o.r, o.vr, o.r.r && `Método de recuperación de Theis, con las lecturas entre t/t' = ${es(o.r.w[0])} y ${es(o.r.w[1])} (franja sombreada).`);
  }

  // Prueba escalonada
  const esc = analizarEscalonada(E);
  if (esc.r?.valida) {
    titulo('Prueba escalonada', 60); tarjetas(esc.cifras);
    const C = [0, 34, 68, 102, 140].map(x => M + x);
    cabe(8 + esc.pasos.length * 5.2); d.setFillColor(...AZUL); d.rect(M, y - 4.6, ANCHO, 7, 'F'); letra(9.5, true, [255, 255, 255]);
    ['Caudal (L/s)', 'Nivel (m)', 'Abatimiento (m)', 'Abat. por L/s (m)', 'Eficiencia'].forEach((t, i) => d.text(t, C[i] + 2, y)); y += 7;
    for (const s of esc.pasos) { letra(9.5); [es(s.q), es(s.n, 2), es(s.s, 2), es(s.s / s.q), es(s.ef) + ' %'].forEach((t, i) => d.text(t, C[i] + 2, y)); d.setDrawColor(...LINEA); d.setLineWidth(.1); d.line(M, y + 1.5, M + ANCHO, y + 1.5); y += 5.2; }
    y += 6;
  }

  // Interpretación
  const I = [...rb.informe, ...(esc.r?.valida ? esc.informe : []), ...(r.P.length ? rr.informe : ['No se registraron lecturas de recuperación, que ayudarían a verificar la transmisividad.'])];
  if (b.r && r.r) { const k = Math.max(b.r.T, r.r.T) / Math.min(b.r.T, r.r.T); I.unshift(`La transmisividad del bombeo (${es(b.r.T)} m²/día) y la de la recuperación (${es(r.r.T)} m²/día) ${k < 1.25 ? 'son consistentes entre sí' : `difieren ${es(k)} veces, así que conviene revisar los tramos elegidos y las condiciones de la prueba`}.`); }
  for (const o of Ob) for (const t of [...o.vb.informe, ...(o.r.P.length ? o.vr.informe : [])]) I.push(`${o.n}: ${t}`);
  titulo('Interpretación', 26); I.forEach(punto); y += 4;
  if (String(p.obs || '').trim()) { titulo('Observaciones', 24); parrafo(p.obs); y += 4; }

  titulo('Alcance', 55);
  parrafo('Los métodos usados suponen un acuífero confinado, homogéneo y extenso, con caudal constante. Los resultados son preliminares. El caudal de explotación y las conclusiones deben ser definidos por un profesional que conozca la geología del sitio.');
  y += 18; cabe(12); d.setDrawColor(...TINTA); d.setLineWidth(.3); d.line(M, y, M + 75, y); letra(10.5, true); d.text(limpio(p.resp) || 'Responsable', M, y + 5.5); y += 18;

  // Tabla de campo
  const X = [0, 38, 66, 94, 126].map(x => M + x);
  const cab = () => { d.setFillColor(...AZUL); d.rect(M, y - 4.6, ANCHO, 7, 'F'); letra(9.5, true, [255, 255, 255]); ['Fase', 'Minuto', 'Nivel (m)', 'Caudal (L/s)', 'Abatimiento (m)'].forEach((t, i) => d.text(t, X[i] + 2, y)); d.text('Usada', M + ANCHO - 2, y, { align: 'right' }); y += 7; };
  const tabla = (nombre, z, B, R) => {
    titulo(nombre, 40); cab();
    const fila = (V, no, negrita) => { if (y + 5 > FONDO) { pagina(); cab(); } letra(9.5, negrita, no ? ROJO : TINTA); V.forEach((t, i) => d.text(t, X[i] + 2, y)); d.text(no ? 'No' : 'Sí', M + ANCHO - 2, y, { align: 'right' }); d.setDrawColor(...LINEA); d.setLineWidth(.1); d.line(M, y + 1.5, M + ANCHO, y + 1.5); y += 5.2; };
    const n0 = num(z.p.n0); if (isFinite(n0)) fila(['Estático', '0', es(n0, 2), '-', '0,00'], false, true);
    for (const A of [B, R]) {
      const cero = A.f === 'r' && z.L.find(l => l.f === 'r' && num(l.t) === 0); if (cero) fila(['Recuperación', '0', es(num(cero.n), 2), '-', es(num(cero.n) - n0, 2)], false);
      for (const q of A.P) { const l = z.L[q.id]; fila([A.f === 'b' ? 'Bombeo' : 'Recuperación', es(q.t), es(num(l.n), 2), es(num(l.q), 2) || '-', es(q.sr, 2)], q.off || A.idm.has(q.id)); }
    }
    y += 6;
  };
  tabla(Ob.length ? 'Tabla de campo, pozo bombeado' : 'Tabla de campo', E, b, r);
  for (const o of Ob) tabla(`Tabla de campo, ${o.n}`, o.z, o.b, o.r);

  const n = d.getNumberOfPages();
  for (let i = 1; i <= n; i++) { d.setPage(i); letra(9, false, GRIS); d.text(limpio(p.nombre || 'Prueba de bombeo').slice(0, 70), M, 270); d.text(`Página ${i} de ${n}`, M + ANCHO, 270, { align: 'right' }); }
  d.setProperties({ title: limpio(`Prueba de bombeo ${p.nombre || ''}`).trim() });
  return d;
}

function grafica(d, A, y, letra) {
  const x0 = M + 14, w = ANCHO - 14, h = 68, xs = A.P.map(p => p.x), ss = A.P.map(p => p.s);
  if (!xs.length) return;
  const a = Math.log10(Math.min(...xs) * .85), b = Math.log10(Math.max(Math.max(...xs) * 1.2, Math.min(...xs) * 10)), mn = Math.min(0, ...ss), mx = Math.max(.1, ...ss) * 1.12;
  const X = v => x0 + (Math.log10(v) - a) / (b - a) * w, Y = s => y + (s - mn) / (mx - mn) * h;
  if (A.w) { d.setFillColor(...AGUA); d.rect(X(A.w[0]), y, Math.max(.3, X(A.w[1]) - X(A.w[0])), h, 'F'); }
  d.setDrawColor(...LINEA); d.setLineWidth(.15); letra(9, false, GRIS);
  for (let e = Math.floor(a); e <= b; e++) for (const m of [1, 3]) { const v = m * 10 ** e, k = Math.log10(v); if (k >= a && k <= b) { d.line(X(v), y, X(v), y + h); d.text(es(v), X(v), y + h + 4.5, { align: 'center' }); } }
  const paso = [.01, .02, .05, .1, .2, .5, 1, 2, 5, 10, 20, 50].find(p => (mx - mn) / p <= 7) || 100;
  for (let s = Math.ceil(mn / paso) * paso; s <= mx; s += paso) { d.line(x0, Y(s), x0 + w, Y(s)); d.text(es(Math.abs(s) < 1e-9 ? 0 : s, paso < .1 ? 2 : paso < 1 ? 1 : 0), x0 - 1.5, Y(s) + 1.2, { align: 'right' }); }
  d.rect(x0, y, w, h);
  d.text(A.f === 'b' ? 'Minutos de bombeo' : "Tiempo total / tiempo desde el apagado (t/t')", x0 + w / 2, y + h + 9.5, { align: 'center' });
  d.text('Abatimiento (m)', x0 + w - 2, y + 4.5, { align: 'right' });
  if (A.r) { // recorta la recta al marco
    let [k0, k1] = [a, b]; for (const s of [mn, mx]) { const k = (s - A.r.a) / A.r.b; if (s === mn) k0 = Math.max(k0, k); else k1 = Math.min(k1, k); }
    if (k1 > k0) { d.setDrawColor(...TINTA); d.setLineWidth(.6); d.line(X(10 ** k0), Y(A.r.a + A.r.b * k0), X(10 ** k1), Y(A.r.a + A.r.b * k1)); }
  }
  if (A.modelo) { // curva del modelo, en trazos cortos y solo dentro del marco
    d.setDrawColor(...AZUL); d.setLineWidth(.5); let ant = null;
    for (let i = 0; i <= 120; i++) { const k = a + (b - a) * i / 120, s = A.modelo.s(10 ** k), q = isFinite(s) && s >= mn && s <= mx ? [X(10 ** k), Y(s)] : null; if (q && ant && i % 3) d.line(...ant, ...q); ant = q; }
  }
  d.setLineWidth(.35);
  for (const p of A.P) { const m = A.idm.has(p.id) || p.off; d.setDrawColor(...(m ? ROJO : TINTA)); d.setFillColor(...(m ? ROJO : [255, 255, 255])); d.circle(X(p.x), Y(p.s), m ? 1.2 : 1, 'FD'); }
}
