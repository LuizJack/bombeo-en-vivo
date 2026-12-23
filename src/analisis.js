// Análisis de una prueba completa: une las lecturas con las fórmulas y redacta resultados y avisos. Sin interfaz.
import { cooperJacob, recuperacion, sospechosas, cambioPendiente, tramo, nivelBomba, estabilizacion, tiempoAlmacenamiento, corregirLibre } from './calculo.js';

export const num = v => parseFloat(String(v ?? '').replace(',', '.'));
export const es = (v, d) => !isFinite(v) ? '' : (d != null ? v.toFixed(d) : v >= 1000 ? String(Math.round(v)) : String(+v.toPrecision(3))).replace('.', ',');
export const dur = m => m < 120 ? `${es(m)} min` : `${es(m / 60)} h`;

export const tb = E => { const v = num(E.p.tb); return v > 0 ? v : Math.max(0, ...E.L.filter(l => l.f === 'b').map(l => num(l.t)).filter(isFinite)); };
export const caudal = E => {
  const Q = E.L.filter(l => l.f === 'b' && !l.off && num(l.q) > 0).map(l => num(l.q));
  return num(E.p.q) > 0 ? num(E.p.q) : Q.length ? Q.reduce((a, b) => a + b, 0) / Q.length : NaN;
};
// x: tiempo (bombeo) o t/t' (recuperación); s: abatimiento
export const puntos = (E, f = E.fase) => E.L.map((l, id) => ({ id, f: l.f, t: num(l.t), s: num(l.n) - num(E.p.n0), off: l.off }))
  .filter(p => p.f === f && p.t > 0 && isFinite(p.s)).map(p => ({ ...p, x: f === 'b' ? p.t : (tb(E) + p.t) / p.t })).sort((a, b) => a.t - b.t);

export function analizar(E, f = E.fase) {
  const P = puntos(E, f), U = P.filter(p => !p.off), malas = sospechosas(U), idm = new Set(malas.map(m => m.id)), B = U.filter(p => !idm.has(p.id));
  const est = f === 'b' ? estabilizacion(B) : null, w = tramo(B.map(p => p.x), f, E.win[f], est);
  const V = w ? B.filter(p => p.x >= w[0] * .999 && p.x <= w[1] * 1.001) : [], q = caudal(E);
  const r = f === 'b' ? cooperJacob(V, { q, r: num(E.p.r) }) : recuperacion(V, { q, tb: tb(E) });
  const b = num(E.p.b), libre = r && f === 'b' && b > 0 ? cooperJacob(V.map(p => ({ ...p, s: corregirLibre(p.s, b) })), { q }) : null;
  return { f, P, U, B, V, w, malas, idm, r, q, est, b, libre };
}

// cifras: [valor, nombre]. alertas y notas: para el campo. informe: las mismas observaciones, redactadas para el PDF.
export function evaluar(E, A) {
  const { f, r, q, B } = A, cifras = [], alertas = [], notas = [], informe = [];
  const obs = num(E.p.r) > 0, ult = B.at(-1), n0 = num(E.p.n0), zb = num(E.p.bomba);
  if (r) {
    cifras.push([es(r.T) + ' m²/día', 'Transmisividad'], [es(r.ds, 2) + ' m', 'Cambio por ciclo logarítmico'], [es(r.r2, 3), `Ajuste R², ${r.n} lecturas`]);
    if (f === 'b' && !obs && ult?.s > 0) cifras.push([es(q / ult.s) + ' L/s/m', `Capacidad específica a ${dur(ult.t)}`]);
    if (f === 'b' && A.b > 0) cifras.push([es(r.T / A.b) + ' m/día', 'Conductividad hidráulica']);
    if (r.S) cifras.push([r.S.toExponential(1).replace('.', ','), 'Almacenamiento']);
  }
  if (!isFinite(n0)) notas.push('Falta el minuto 0, el nivel estático. Sin él no se puede calcular el abatimiento.');
  if (!(q > 0)) notas.push('Escribe el caudal para calcular la transmisividad.');
  for (const x of A.malas) {
    const t = `Minuto ${es(x.t)}: el nivel está ${es(Math.abs(x.d), 2)} m ${x.d > 0 ? 'más profundo' : 'más arriba'} que sus vecinos.`;
    alertas.push(t + ' Repite la medida o corrígela. No la usé en el cálculo.'); informe.push(t + ' No se usó en el cálculo.');
  }
  const ambos = (L, t) => { L.push(t); informe.push(t); };
  if (f === 'b') {
    const Q = E.L.filter(l => l.f === 'b' && !l.off && num(l.q) > 0 && Math.abs(num(l.q) / q - 1) > .05).map(l => es(num(l.t)));
    if (Q.length) {
      const t = `El caudal se apartó más de 5 % en ${Q.length === 1 ? 'el minuto' : 'los minutos'} ${Q.slice(0, 4).join(', ')}${Q.length > 4 ? ' y otros' : ''}.`;
      alertas.push(t + ' Ajusta la válvula: el cálculo supone caudal constante.'); informe.push(t + ' El cálculo supone caudal constante.');
    }
    if (A.est) ambos(notas, `El nivel se estabilizó desde el minuto ${es(A.est)}. Suele indicar recarga o goteo, y ${A.w[1] > A.est * 1.001 ? 'conviene no incluir ese tramo' : 'por eso el cálculo usa solo el tramo anterior'}.`);
    const rad = num(E.p.d) / 2, tc = r && rad > 0 && !obs ? tiempoAlmacenamiento(rad, r.T) : 0;
    if (tc > 5 && A.w[0] < tc) {
      const t = `En un pozo de ${es(rad * 2)} m de diámetro, el agua guardada en el pozo influye hasta cerca de ${dur(Math.round(tc))}. El tramo elegido empieza antes, `;
      alertas.push(t + 'así que toma esta transmisividad solo como orientativa. La recuperación ayuda a verificarla.'); informe.push(t + 'así que esta transmisividad es solo orientativa.');
    }
    const sm = Math.max(0, ...B.map(p => p.s));
    if (A.libre && sm > A.b * .1) ambos(notas, `El abatimiento es ${es(100 * sm / A.b)} % del espesor saturado. Si el acuífero es libre, con la corrección de Jacob la transmisividad sería ${es(A.libre.T)} m²/día.`);
    const k = A.est ? null : cambioPendiente(A.V);
    if (k) ambos(notas, k.tipo === 'barrera' ? `La pendiente aumentó ${es(k.k)} veces. Puede ser una barrera, un acuífero limitado o un cambio de caudal.` : 'La curva se está aplanando. Puede ser recarga, goteo desde otra capa o una baja de caudal.');
    if (r?.u > .05) { notas.push('El tramo elegido es muy temprano para Cooper-Jacob (u mayor que 0,05). Mueve la barra izquierda hacia la derecha.'); informe.push('El tramo elegido es temprano para Cooper-Jacob (u mayor que 0,05).'); }
    if (!obs && ult && nivelBomba(n0 + ult.s, zb)) {
      const d = zb - n0 - ult.s;
      alertas.unshift(d <= 0 ? 'El nivel ya está a la altura de la bomba. Apágala: puede estar trabajando en seco.' : `El nivel está a ${es(d, 1)} m de la bomba. Riesgo de que trabaje en seco.`);
      informe.push(d <= 0 ? 'El nivel llegó a la altura de la bomba.' : `Al final del bombeo el nivel quedó a ${es(d, 1)} m de la bomba.`);
    } else if (!obs && r && !A.est && zb > n0) {
      const s24 = r.a + r.b * Math.log10(1440), tl = 10 ** ((zb - n0 - 2 - r.a) / r.b);
      if (tl < 4320) alertas.push(`A este ritmo, el nivel llega a 2 m de la bomba hacia ${dur(tl)} de bombeo.`);
      else if (ult.t < 1440) notas.push(`A este ritmo, a las 24 h el nivel estaría en ${es(n0 + s24, 2)} m, a ${es(zb - n0 - s24, 1)} m de la bomba.`);
    }
    if (!obs && r) { notas.push('Mides en el pozo bombeado: el almacenamiento no se puede calcular de forma confiable.'); informe.push('Los niveles se midieron en el pozo bombeado, por lo que no se calcula el coeficiente de almacenamiento.'); }
  } else {
    if (!(tb(E) > 0)) notas.push('Escribe la duración del bombeo para analizar la recuperación.');
    const sm = Math.max(0, ...puntos(E, 'b').filter(p => !p.off).slice(-3).map(p => p.s));
    if (ult && sm > 0) { notas.push(`Se ha recuperado ${es(100 * (1 - ult.s / sm))} % del abatimiento.`); informe.push(`A los ${dur(ult.t)} del apagado se había recuperado ${es(100 * (1 - ult.s / sm))} % del abatimiento.`); }
  }
  return { cifras, alertas, notas, informe };
}
