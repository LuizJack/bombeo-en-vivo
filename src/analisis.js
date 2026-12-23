// Análisis de una prueba completa: une las lecturas con las fórmulas y redacta resultados y avisos. Sin interfaz.
import { cooperJacob, recuperacion, sospechosas, cambioPendiente, tramo, nivelBomba, estabilizacion, tiempoAlmacenamiento, corregirLibre, derivada, tramoRadial, regimen, finAlmacenamiento, fraccionAlmacenada, abatimientoTheis, abatimientoPozo, escalonada, radioInfluencia } from './calculo.js';

export const num = v => parseFloat(String(v ?? '').replace(',', '.'));
export const es = (v, d) => !isFinite(v) ? '' : (d != null ? v.toFixed(d) : v >= 1000 ? String(Math.round(v)) : String(+v.toPrecision(3))).replace('.', ',');
export const dur = m => m < 120 ? `${es(m)} min` : `${es(m / 60)} h`;

export const tb = E => { const v = num(E.p.tb); return v > 0 ? v : Math.max(0, ...E.L.filter(l => l.f === 'b').map(l => num(l.t)).filter(isFinite)); };
// Un pozo de observación visto como si fuera la prueba: su distancia, nivel estático y lecturas, con el caudal y la duración del bombeo.
// L y win son los originales, así que lo que se edite en la vista queda en la prueba. k < 0 es el pozo bombeado.
export function vistaPozo(E, k) {
  const o = E.pozos?.[k];
  return o ? { ...E, esObs: true, Lq: E.L, L: o.L, win: o.win, p: { ...E.p, nombre: o.nombre, n0: o.n0, r: o.r, tb: String(tb(E)), d: '', bomba: '' } } : E;
}
export const caudal = E => {
  const Q = (E.Lq ?? E.L).filter(l => l.f === 'b' && !l.off && num(l.q) > 0).map(l => num(l.q));
  return num(E.p.q) > 0 ? num(E.p.q) : Q.length ? Q.reduce((a, b) => a + b, 0) / Q.length : NaN;
};
// x: tiempo (bombeo) o t/t' (recuperación); s: abatimiento
export const puntos = (E, f = E.fase) => E.L.map((l, id) => ({ id, f: l.f, t: num(l.t), s: num(l.n) - num(E.p.n0), off: l.off }))
  .filter(p => p.f === f && p.t > 0 && isFinite(p.s)).map(p => ({ ...p, x: f === 'b' ? p.t : (tb(E) + p.t) / p.t })).sort((a, b) => a.t - b.t);

// Caudal de cada momento del bombeo: el de la última lectura que lo trae. null si el caudal fue constante (dentro de 5 %).
export function caudalEn(E, q) {
  const Q = (E.Lq ?? E.L).filter(l => l.f === 'b' && !l.off && num(l.q) > 0 && num(l.t) > 0).map(l => ({ t: num(l.t), q: num(l.q) })).sort((a, b) => a.t - b.t);
  if (Q.length < 2 || !(q > 0) || !Q.some(x => Math.abs(x.q / q - 1) > .05)) return null;
  return t => (Q.findLast(x => x.t <= t) ?? Q[0]).q;
}

// En cada punto, s es el abatimiento que entra al cálculo y sr el medido. Solo difieren si el caudal varió:
// entonces s = sr·Q/Qi, el abatimiento que habría con el caudal medio (norm = true).
export function analizar(E, f = E.fase) {
  const q = caudal(E), qt = f === 'b' ? caudalEn(E, q) : null;
  const P = puntos(E, f).map(p => ({ ...p, sr: p.s, s: qt ? p.s * q / qt(p.t) : p.s }));
  const U = P.filter(p => !p.off), malas = sospechosas(U), idm = new Set(malas.map(m => m.id)), B = U.filter(p => !idm.has(p.id));
  // La derivada marca el tramo de flujo radial; si llega hasta la última derivada, sigue hasta la última lectura
  const est = f === 'b' ? estabilizacion(B) : null, D = derivada(B), rad = f === 'b' ? tramoRadial(D) : null;
  const radial = rad ? [rad.x0, rad.j === D.length - 1 ? B.at(-1).x : rad.x1] : null, reg = rad ? regimen(D, rad) : null;
  const w = tramo(B.map(p => p.x), f, E.win[f], est, radial);
  const V = w ? B.filter(p => p.x >= w[0] * .999 && p.x <= w[1] * 1.001) : [];
  const r = f === 'b' ? cooperJacob(V, { q, r: num(E.p.r) }) : recuperacion(V, { q, tb: tb(E) });
  const b = num(E.p.b), libre = r && f === 'b' && b > 0 ? cooperJacob(V.map(p => ({ ...p, s: corregirLibre(p.s, b) })), { q }) : null;
  // Como en la planilla de Excel: la línea de tendencia de todas las lecturas usadas, sin escoger tramo ni corregir caudal
  const planilla = f === 'b' && U.length > 2 ? cooperJacob(U.map(p => ({ t: p.t, s: p.sr })), { q }) : null;
  return { planilla, f, P, U, B, V, w, malas, idm, r, q, est, b, libre, D, rad, radial, reg, norm: !!qt, modelo: f === 'b' ? modelo(E, r, q) : null };
}

// Curva teórica para comparar con las lecturas de bombeo: Theis en un pozo de observación,
// Papadopulos-Cooper en el pozo bombeado si se conoce su diámetro. Devuelve { nombre, s(t) } o null.
function modelo(E, r, q) {
  if (!r) return null;
  const d = num(E.p.r), rc = num(E.p.d) / 2;
  if (d > 0) return r.S > 0 ? { nombre: 'Theis', s: t => abatimientoTheis({ q, T: r.T, S: r.S, r: d, t }) } : null;
  if (!(rc > 0) || !isFinite(abatimientoPozo({ q, T: r.T, a: r.a, b: r.b, rc, t: 1 }))) return null;
  return { nombre: 'Papadopulos-Cooper', s: t => abatimientoPozo({ q, T: r.T, a: r.a, b: r.b, rc, t }) };
}

// cifras: [valor, nombre]. alertas y notas: para el campo. informe: las mismas observaciones, redactadas para el PDF.
export function evaluar(E, A) {
  const { f, r, q, B } = A, cifras = [], alertas = [], notas = [], informe = [];
  const obs = num(E.p.r) > 0 || !!E.esObs, ult = B.at(-1), n0 = num(E.p.n0), zb = num(E.p.bomba);
  if (E.esObs && f === 'b' && B.length >= 5 && Math.max(...B.map(p => p.sr)) < .02) { // el bombeo no llegó a este pozo
    const t = `El nivel de este pozo no bajó en ${dur(ult.t)} de bombeo${num(E.p.r) > 0 ? `, a ${es(num(E.p.r))} m del pozo bombeado` : ''}. No se puede calcular la transmisividad con él.`;
    return { cifras, alertas, notas: [t], informe: [t] };
  }
  if (E.esObs && !(num(E.p.r) > 0)) notas.push('Escribe la distancia al pozo bombeado para calcular el almacenamiento.');
  if (r) {
    cifras.push([es(r.T) + ' m²/día', 'Transmisividad'], [es(r.ds, 2) + ' m', 'Cambio por ciclo logarítmico'], [es(r.r2, 3), `Ajuste R², ${r.n} lecturas`]);
    if (r.rango) cifras.push([`${es(r.rango[0])} a ${es(r.rango[1])}`, 'Rango de T al 95 %, m²/día']);
    if (f === 'b' && !obs && ult?.s > 0) cifras.push([es(q / ult.s) + ' L/s/m', `Capacidad específica a ${dur(ult.t)}`]);
    if (f === 'b' && A.b > 0) cifras.push([es(r.T / A.b) + ' m/día', 'Conductividad hidráulica']);
    if (r.S) cifras.push([r.S.toExponential(1).replace('.', ','), 'Almacenamiento']);
    if (r.S && tb(E) > 0) cifras.push([es(radioInfluencia(r.T, r.S, tb(E))) + ' m', `Radio de influencia a ${dur(tb(E))}`]);
    if (A.planilla && Math.abs(A.planilla.T / r.T - 1) > .02) {
      cifras.push([es(A.planilla.T) + ' m²/día', 'T con todas las lecturas']);
      informe.push(`Con la línea de tendencia de todas las lecturas (Δs = ${es(A.planilla.ds, 2)} m), la transmisividad sería ${es(A.planilla.T)} m²/día.`);
    }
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
      if (A.norm) { alertas.push(t + ' Ajusta la válvula. Corregí cada abatimiento por su caudal, pero el resultado es mejor con caudal constante.'); informe.push(t + ' Cada abatimiento se normalizó al caudal medio (s·Q/Qi) antes del cálculo.'); }
      else { alertas.push(t + ' Ajusta la válvula: el cálculo supone caudal constante.'); informe.push(t + ' El cálculo supone caudal constante.'); }
    }
    if (A.est) ambos(notas, `El nivel se estabilizó desde el minuto ${es(A.est)}. Suele indicar recarga o goteo, y ${A.w[1] > A.est * 1.001 ? 'conviene no incluir ese tramo' : 'por eso el cálculo usa solo el tramo anterior'}.`);
    // Agua guardada en el pozo: por teoría (25·rc²/T) y por volúmenes (lo que salió del pozo contra lo bombeado)
    const rad = num(E.p.d) / 2, pozo = rad > 0 && !obs && q > 0, tc = r && pozo ? tiempoAlmacenamiento(rad, r.T) : 0;
    const t5 = pozo ? finAlmacenamiento(B.map(p => ({ t: p.t, s: p.sr })), rad, q) : null, fr = pozo && ult ? fraccionAlmacenada(rad, ult.sr, q, ult.t) : 0;
    if (fr >= .01) cifras.push([es(100 * fr) + ' %', 'Del agua bombeada salió del propio pozo']);
    if (t5 === Infinity) {
      const t = `El ${es(100 * fr)} % del agua bombeada ha salido de la que estaba guardada en el pozo, de ${es(rad * 2)} m de diámetro. Mientras pase de 5 %, la curva muestra el pozo y no el acuífero, `;
      alertas.push(t + 'así que toma esta transmisividad solo como orientativa. La recuperación ayuda a verificarla.'); informe.push(t + 'así que esta transmisividad es solo orientativa.');
    } else if (r && A.w && Math.max(tc, t5 ?? 0) > 5 && A.w[0] < Math.max(tc, t5 ?? 0)) {
      const t = `En un pozo de ${es(rad * 2)} m de diámetro, el agua guardada en el pozo influye hasta cerca de ${dur(Math.round(Math.max(tc, t5 ?? 0)))}. El tramo elegido empieza antes, `;
      alertas.push(t + 'así que toma esta transmisividad solo como orientativa. La recuperación ayuda a verificarla.'); informe.push(t + 'así que esta transmisividad es solo orientativa.');
    }
    const sm = Math.max(0, ...B.map(p => p.s));
    if (A.libre && sm > A.b * .1) ambos(notas, `El abatimiento es ${es(100 * sm / A.b)} % del espesor saturado. Si el acuífero es libre, con la corrección de Jacob la transmisividad sería ${es(A.libre.T)} m²/día.`);
    if (A.rad) { // diagnóstico con la derivada
      ambos(notas, `La derivada es plana entre los minutos ${es(A.radial[0])} y ${es(A.radial[1])}: es el tramo de flujo radial, donde vale Cooper-Jacob.`);
      if (A.reg.antes && !obs) ambos(notas, `Antes del minuto ${es(A.radial[0])} la derivada es más alta: es la señal del agua guardada en el pozo.`);
      if (A.reg.despues === 'barrera') ambos(notas, `Después del minuto ${es(A.radial[1])} la derivada sube ${es(A.reg.k)} veces. Puede ser una barrera, un acuífero limitado o un cambio de caudal.`);
      else if (A.reg.despues === 'recarga' && !A.est) ambos(notas, `Después del minuto ${es(A.radial[1])} la derivada cae y la curva se aplana. Puede ser recarga, goteo desde otra capa o una baja de caudal.`);
      if (E.win.b?.some(v => v != null) && A.w && (A.w[0] < A.radial[0] * .99 || A.w[1] > A.radial[1] * 1.01)) notas.push('El tramo que elegiste se sale de donde la derivada es plana. Mira la gráfica de derivada para ajustarlo.');
    } else { // sin tramo plano todavía: compara las dos mitades del tramo
      const k = A.est ? null : cambioPendiente(A.V);
      if (k) ambos(notas, k.tipo === 'barrera' ? `La pendiente aumentó ${es(k.k)} veces. Puede ser una barrera, un acuífero limitado o un cambio de caudal.` : 'La curva se está aplanando. Puede ser recarga, goteo desde otra capa o una baja de caudal.');
    }
    if (A.modelo) informe.push(`La curva punteada de las gráficas es el modelo de ${A.modelo.nombre} con esta transmisividad${obs ? ' y este almacenamiento' : ` y un pozo de ${es(rad * 2)} m de diámetro`}.`);
    if (r?.u > .05) { notas.push('El tramo elegido es muy temprano para Cooper-Jacob (u mayor que 0,05). Mueve la barra izquierda hacia la derecha.'); informe.push('El tramo elegido es temprano para Cooper-Jacob (u mayor que 0,05).'); }
    if (!obs && ult && nivelBomba(n0 + ult.sr, zb)) {
      const d = zb - n0 - ult.sr;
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

// Prueba escalonada. E.p.esc: un escalón por línea, con caudal (L/s) y nivel al final del escalón (m).
export function analizarEscalonada(E) {
  const n0 = num(E.p.n0), cifras = [], notas = [], informe = [];
  const pasos = String(E.p.esc ?? '').split('\n').map(l => l.trim().split(l.includes('\t') ? /\t/ : /[;\s]+/).map(num)).filter(c => c[0] > 0 && isFinite(c[1])).map(c => ({ q: c[0], n: c[1], s: c[1] - n0 }));
  if (!pasos.length) return { pasos, r: null, cifras, notas, informe };
  const r = isFinite(n0) ? escalonada(pasos) : null, q = caudal(E) > 0 ? caudal(E) : Math.max(...pasos.map(p => p.q));
  if (!isFinite(n0)) notas.push('Falta el nivel estático (minuto 0) para calcular el abatimiento de cada escalón.');
  else if (!r) notas.push('Hacen falta al menos 3 escalones con caudales distintos y niveles por debajo del estático.');
  else if (!r.valida) notas.push('Con estos escalones las pérdidas no crecen con el caudal (B o C salen negativos). Revisa los niveles y que todos los escalones duren lo mismo.');
  else {
    cifras.push([es(r.B), 'B, pérdida en el acuífero, m por L/s'], [es(r.C), 'C, pérdida en el pozo, m por (L/s)²'], [es(r.ef(q)) + ' %', `Eficiencia del pozo a ${es(q)} L/s`], [es(r.r2, 3), `Ajuste R², ${r.n} escalones`]);
    for (const p of pasos) p.ef = r.ef(p.q);
    const t = `Con ${es(q)} L/s, ${es(100 - r.ef(q))} % del abatimiento se pierde en el propio pozo (rejilla, filtro y entrada a la bomba).`;
    notas.push(t); informe.push(`Abatimiento = ${es(r.B)}·Q + ${es(r.C)}·Q², con Q en L/s (Hantush-Bierschenk).`, t);
    if (r.ef(q) < 60) { const x = 'Una eficiencia menor de 60 % suele indicar un pozo mal desarrollado, colmatado o con un caudal alto para su diseño.'; notas.push(x); informe.push(x); }
  }
  return { pasos, r, cifras, notas, informe };
}
