import { cooperJacob, recuperacion, sospechosas, cambioPendiente, lecturaPendiente, tramo, nivelBomba, estabilizacion, tiempoAlmacenamiento, corregirLibre } from './calculo.js';
import { ejemplo } from './ejemplo.js';
import { vacia, normalizar } from './estado.js';

const $ = i => document.getElementById(i);
const num = v => parseFloat(String(v ?? '').replace(',', '.'));
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');
const es = (v, d) => !isFinite(v) ? '' : (d != null ? v.toFixed(d) : v >= 1000 ? String(Math.round(v)) : String(+v.toPrecision(3))).replace('.', ',');
const dur = m => m < 120 ? `${es(m)} min` : `${es(m / 60)} h`;
const CLAVE = 'bombeo1', ANTERIOR = 'bombeo1-anterior';
const DATOS = [['nombre', 'Pozo', 1], ['lugar', 'Lugar', 1], ['n0', 'Nivel estático, m'], ['q', 'Caudal, L/s'], ['bomba', 'Profundidad de la bomba, m'], ['tb', 'Duración del bombeo, min'], ['d', 'Diámetro del pozo, m'], ['b', 'Espesor saturado, m (opcional)'], ['r', 'Distancia al pozo de observación, m (vacío si mides en el pozo bombeado)', 0, 1]];

let E, atras = [], dl = null, audio = null, ultimoAviso = null, candado = null;

// ---------- estado ----------
const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(E)); } catch {} };
const marca = () => { atras.push(JSON.stringify(E)); if (atras.length > 60) atras.shift(); $('undo').disabled = false; };
const enCurso = () => E.t0 && !E.listo;
const leer = k => { try { return normalizar(JSON.parse(localStorage.getItem(k))); } catch { return null; } };
// Cambia de prueba sin perder la que estaba: queda en "Recuperar anterior", incluso después de recargar
function reemplazar(nueva) {
  if (enCurso()) { di('Hay una prueba en curso. Apaga la bomba y toca «Terminar prueba» antes de cambiar.'); $('msg').scrollIntoView({ block: 'center' }); return false; }
  if (!E.ej && (E.L.length || Object.keys(E.p).length)) try { localStorage.setItem(ANTERIOR, JSON.stringify(E)); } catch {}
  marca(); E = nueva; todo(); return true;
}
const minutos = () => E.t1 ? (Date.now() - E.t1) / 60000 : (Date.now() - E.t0) / 60000;
const tb = () => { const v = num(E.p.tb); return v > 0 ? v : Math.max(0, ...E.L.filter(l => l.f === 'b').map(l => num(l.t)).filter(isFinite)); };
const caudal = () => {
  const Q = E.L.filter(l => l.f === 'b' && !l.off && num(l.q) > 0).map(l => num(l.q));
  return num(E.p.q) > 0 ? num(E.p.q) : Q.length ? Q.reduce((a, b) => a + b, 0) / Q.length : NaN;
};
// x: tiempo (bombeo) o t/t' (recuperación); s: abatimiento
const puntos = (f = E.fase) => E.L.map((l, id) => ({ id, f: l.f, t: num(l.t), s: num(l.n) - num(E.p.n0), off: l.off }))
  .filter(p => p.f === f && p.t > 0 && isFinite(p.s)).map(p => ({ ...p, x: f === 'b' ? p.t : (tb() + p.t) / p.t })).sort((a, b) => a.t - b.t);

function analizar() {
  const P = puntos(), U = P.filter(p => !p.off), malas = sospechosas(U), idm = new Set(malas.map(m => m.id)), B = U.filter(p => !idm.has(p.id));
  const est = E.fase === 'b' ? estabilizacion(B) : null, w = tramo(B.map(p => p.x), E.fase, E.win[E.fase], est);
  const V = w ? B.filter(p => p.x >= w[0] * .999 && p.x <= w[1] * 1.001) : [], q = caudal();
  const r = E.fase === 'b' ? cooperJacob(V, { q, r: num(E.p.r) }) : recuperacion(V, { q, tb: tb() });
  const b = num(E.p.b), libre = r && E.fase === 'b' && b > 0 ? cooperJacob(V.map(p => ({ ...p, s: corregirLibre(p.s, b) })), { q }) : null;
  return { P, U, B, V, w, malas, idm, r, q, est, b, libre };
}

// ---------- gráfica ----------
let G;
function dibujar(A) {
  const sv = $('fig'), W = sv.clientWidth, H = sv.clientHeight; if (!W) return;
  const L = 50, R = 14, T = 14, B = 44, xs = A.P.map(p => p.x), ss = A.P.map(p => p.s);
  const x0 = Math.log10(xs.length ? Math.min(...xs) * .85 : 1), x1 = Math.log10(xs.length ? Math.max(Math.max(...xs) * 1.3, 10 ** x0 * 10) : 1440);
  const smin = Math.min(0, ...ss), smax = (ss.length ? Math.max(.1, ...ss) : 1) * 1.12;
  const X = x => L + (Math.log10(x) - x0) / (x1 - x0) * (W - L - R), Y = s => T + (s - smin) / (smax - smin) * (H - T - B);
  G = { L, R, W, x0, x1 };
  let o = `<rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" style="fill:color-mix(in srgb,var(--agua) 40%,var(--bg))"/>`;
  if (A.w) o += `<rect x="${X(A.w[0])}" y="${T}" width="${Math.max(0, X(A.w[1]) - X(A.w[0]))}" height="${H - T - B}" fill="var(--agua)"/>`;
  for (let e = Math.floor(x0); e <= x1; e++) for (const m of [1, 3]) { const t = m * 10 ** e, k = Math.log10(t); if (k >= x0 && k <= x1) o += `<line x1="${X(t)}" x2="${X(t)}" y1="${T}" y2="${H - B}" stroke="var(--ink)" opacity=".15"/><text x="${X(t)}" y="${H - B + 18}" text-anchor="middle" fill="var(--ink)" font-size="13">${es(t)}</text>`; }
  const paso = [.01, .02, .05, .1, .2, .5, 1, 2, 5, 10, 20, 50].find(p => (smax - smin) / p <= 7) || 100;
  for (let s = Math.ceil(smin / paso) * paso; s <= smax; s += paso) o += `<line x1="${L}" x2="${W - R}" y1="${Y(s)}" y2="${Y(s)}" stroke="var(--ink)" opacity=".15"/><text x="${L - 6}" y="${Y(s) + 4}" text-anchor="end" fill="var(--ink)" font-size="13">${es(Math.abs(s) < 1e-9 ? 0 : s, paso < 1 ? (paso < .1 ? 2 : 1) : 0)}</text>`;
  o += `<text x="${(L + W) / 2}" y="${H - 6}" text-anchor="middle" fill="var(--ink)" font-size="13">${E.fase === 'b' ? 'Minutos de bombeo' : "Tiempo total / tiempo desde el apagado"}</text><text x="${W - R - 8}" y="${T + 18}" text-anchor="end" fill="var(--ink)" font-size="13">Abatimiento (m)</text>`;
  if (A.r) { const f = k => A.r.a + A.r.b * k; o += `<svg x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" viewBox="${L} ${T} ${W - L - R} ${H - T - B}"><line x1="${L}" x2="${W - R}" y1="${Y(f(x0))}" y2="${Y(f(x1))}" stroke="var(--ink)" stroke-width="2.5"/></svg>`; }
  for (const p of A.P) { const m = A.idm.has(p.id); o += `<circle cx="${X(p.x)}" cy="${Y(p.s)}" r="${m ? 7 : 4.5}" style="fill:${m ? 'var(--bad)' : p.off ? 'none' : 'var(--bg)'};stroke:${m ? 'var(--bad)' : 'var(--ink)'};stroke-width:2" opacity="${p.off ? .45 : 1}"/>`; }
  if (!A.P.length) o += `<text x="${(L + W) / 2}" y="${H / 2}" text-anchor="middle" fill="var(--ink)" font-size="16">Aún no hay lecturas en esta fase</text>`;
  $('g').innerHTML = o;
  const hs = $('hs');
  if (!hs.children.length) hs.innerHTML = [0, 1].map(i => `<g data-i="${i}"><rect x="-20" width="40" fill="transparent"/><line stroke="var(--act)" stroke-width="2"/><circle r="11" fill="var(--act)" stroke="var(--bg)" stroke-width="2"/><path d="M-2-3L-5 0L-2 3M2-3L5 0L2 3" fill="none" stroke="var(--on)" stroke-width="1.7"/></g>`).join('');
  [...hs.children].forEach((g, i) => {
    g.style.display = A.w ? '' : 'none'; if (!A.w) return;
    g.setAttribute('transform', `translate(${X(A.w[i])} 0)`); g.children[0].setAttribute('y', T); g.children[0].setAttribute('height', H - T - B);
    g.children[1].setAttribute('y1', T); g.children[1].setAttribute('y2', H - B); const cy = H - B - 22;
    g.children[2].setAttribute('cy', cy); g.children[3].setAttribute('transform', `translate(0 ${cy})`);
  });
}

// ---------- resultados y avisos ----------
function resultados(A) {
  const { r, q, B } = A, c = [], obs = num(E.p.r) > 0, ult = B.at(-1);
  if (r) {
    c.push([es(r.T) + ' m²/día', 'Transmisividad'], [es(r.ds, 2) + ' m', 'Cambio por ciclo logarítmico'], [es(r.r2, 3), `Ajuste R², ${r.n} lecturas`]);
    if (E.fase === 'b' && !obs && ult?.s > 0) c.push([es(q / ult.s) + ' L/s/m', `Capacidad específica a ${dur(ult.t)}`]);
    if (A.b > 0) c.push([es(r.T / A.b) + ' m/día', 'Conductividad hidráulica']);
    if (r.S) c.push([r.S.toExponential(1).replace('.', ','), 'Almacenamiento']);
  }
  $('cifras').innerHTML = c.map(x => `<div><b>${x[0]}</b><span>${x[1]}</span></div>`).join('');
  const m = [], i = [];
  if (!isFinite(num(E.p.n0))) i.push('Escribe el nivel estático en los datos de la prueba para calcular el abatimiento.');
  if (!(q > 0)) i.push('Escribe el caudal para calcular la transmisividad.');
  for (const x of A.malas) m.push(`Minuto ${es(x.t)}: el nivel está ${es(Math.abs(x.d), 2)} m ${x.d > 0 ? 'más profundo' : 'más arriba'} que sus vecinos. Repite la medida o corrígela. No la usé en el cálculo.`);
  if (E.fase === 'b') {
    const Q = E.L.map(l => ({ t: num(l.t), q: num(l.q), l })).filter(x => x.l.f === 'b' && !x.l.off && x.q > 0), var_ = Q.filter(x => Math.abs(x.q / q - 1) > .05);
    if (var_.length) m.push(`El caudal se apartó más de 5 % en ${var_.length === 1 ? 'el minuto' : 'los minutos'} ${var_.slice(0, 4).map(x => es(x.t)).join(', ')}. Ajusta la válvula: el cálculo supone caudal constante.`);
    if (A.est) i.push(`El nivel se estabilizó desde el minuto ${es(A.est)}. Suele indicar recarga o goteo, y ${A.w[1] > A.est * 1.001 ? 'conviene no incluir ese tramo' : 'por eso el cálculo usa solo el tramo anterior'}.`);
    const rad = num(E.p.d) / 2, tc = r && rad > 0 && !obs ? tiempoAlmacenamiento(rad, r.T) : 0;
    if (tc > 5 && A.w[0] < tc) m.push(`En un pozo de ${es(rad * 2)} m de diámetro, el agua guardada en el pozo influye hasta cerca de ${dur(Math.round(tc))}. El tramo elegido empieza antes, así que toma esta transmisividad solo como orientativa. La recuperación ayuda a verificarla.`);
    const sm = Math.max(0, ...B.map(p => p.s));
    if (A.libre && sm > A.b * .1) i.push(`El abatimiento es ${es(100 * sm / A.b)} % del espesor saturado. Si el acuífero es libre, con la corrección de Jacob la transmisividad sería ${es(A.libre.T)} m²/día.`);
    const k = A.est ? null : cambioPendiente(A.V);
    if (k) i.push(k.tipo === 'barrera' ? `La pendiente aumentó ${es(k.k)} veces. Puede ser una barrera, un acuífero limitado o un cambio de caudal.` : 'La curva se está aplanando. Puede ser recarga, goteo desde otra capa o una baja de caudal.');
    if (r?.u > .05) i.push('El tramo elegido es muy temprano para Cooper-Jacob (u mayor que 0,05). Mueve la barra izquierda hacia la derecha.');
    const zb = num(E.p.bomba), n0 = num(E.p.n0);
    if (!obs && ult && nivelBomba(n0 + ult.s, zb)) m.unshift(n0 + ult.s >= zb ? 'El nivel ya está a la altura de la bomba. Apágala: puede estar trabajando en seco.' : `El nivel está a ${es(zb - n0 - ult.s, 1)} m de la bomba. Riesgo de que trabaje en seco.`);
    else if (!obs && r && !A.est && zb > n0) {
      const s24 = r.a + r.b * Math.log10(1440), tl = 10 ** ((zb - n0 - 2 - r.a) / r.b);
      if (tl < 4320) m.push(`A este ritmo, el nivel llega a 2 m de la bomba hacia ${dur(tl)} de bombeo.`);
      else if (ult.t < 1440) i.push(`A este ritmo, a las 24 h el nivel estaría en ${es(n0 + s24, 2)} m, a ${es(zb - n0 - s24, 1)} m de la bomba.`);
    }
    if (!obs && r) i.push('Mides en el pozo bombeado: el almacenamiento no se puede calcular de forma confiable.');
  } else {
    if (!(tb() > 0)) i.push('Escribe la duración del bombeo para analizar la recuperación.');
    const sm = Math.max(0, ...puntos('b').filter(p => !p.off).slice(-3).map(p => p.s)); if (ult && sm > 0) i.push(`Se ha recuperado ${es(100 * (1 - ult.s / sm))} % del abatimiento.`);
  }
  $('avisos').innerHTML = m.map(t => `<p class="m">${t}</p>`).join('') + i.map(t => `<p>${t}</p>`).join('');
}

function ver() {
  const A = analizar(); dibujar(A); resultados(A);
  E.L.forEach((l, i) => { const f = $('f' + i); if (!f) return; f.classList.toggle('mal', A.idm.has(i)); f.classList.toggle('no', !!l.off); $('s' + i).textContent = es(num(l.n) - num(E.p.n0), 2); });
}
function lista() {
  const I = E.L.map((l, i) => [l, i]).filter(([l]) => l.f === E.fase).sort((a, b) => (num(b[0].t) || 0) - (num(a[0].t) || 0));
  $('tl').textContent = E.fase === 'b' ? 'Lecturas de bombeo' : 'Lecturas de recuperación'; $('ejn').hidden = !E.ej;
  $('fb').setAttribute('aria-pressed', E.fase === 'b'); $('fr').setAttribute('aria-pressed', E.fase === 'r');
  $('lista').innerHTML = I.length ? '<div class="l h"><span>Minuto</span><span>Nivel m</span><span>L/s</span><span>Abat. m</span><span>Usar</span></div>' + I.map(([l, i]) => `<div class="l" id="f${i}">${['t', 'n', 'q'].map(k => `<input id="c-${k}-${i}" data-k="${k}" data-i="${i}" inputmode="decimal" aria-label="${{ t: 'Minuto', n: 'Nivel', q: 'Caudal' }[k]}" value="${esc(String(l[k]).replace('.', ','))}">`).join('')}<b id="s${i}"></b><button data-u="${i}" aria-pressed="${!l.off}" aria-label="Usar lectura del minuto ${esc(l.t)}">${l.off ? 'No' : 'Sí'}</button></div>`).join('') : '';
}
const sub = () => $('sub').textContent = [E.p.nombre, E.p.lugar].filter(Boolean).join(', ') || 'Pozo sin nombre';
const datos = () => { $('datos').innerHTML = DATOS.map(([k, n, txt, ancho]) => `<label for="d-${k}"${ancho ? ' style="grid-column:1/-1"' : ''}>${n}<input id="d-${k}" data-d="${k}" ${txt ? '' : 'inputmode="decimal"'} value="${esc(E.p[k])}"></label>`).join(''); sub(); };
const todo = () => { lista(); datos(); ver(); reloj(); guardar(); $('ant').hidden = !leer(ANTERIOR); };
const di = t => $('msg').textContent = t;

// ---------- cronómetro ----------
const hms = m => { const s = Math.max(0, Math.floor(m * 60)), h = Math.floor(s / 3600); return (h ? h + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') : Math.floor(s / 60)) + ':' + String(s % 60).padStart(2, '0'); };
function pitar() { try { const o = audio.createOscillator(), g = audio.createGain(); o.connect(g).connect(audio.destination); o.frequency.value = 880; g.gain.value = .3; o.start(); o.stop(audio.currentTime + .6); } catch {} navigator.vibrate?.([200, 100, 200]); }
function proxima(m) { // ignora minutos futuros mal digitados para no silenciar la alarma
  const f = E.t1 ? 'r' : 'b';
  return lecturaPendiente(Math.max(0, ...E.L.filter(l => l.f === f).map(l => num(l.t)).filter(t => t <= m + 1)), m);
}
function reloj() {
  $('on').hidden = !!E.t0 || !!E.ej || E.listo; $('off').hidden = !enCurso() || !!E.t1; $('fin').hidden = !enCurso() || !E.t1;
  if (!enCurso()) { $('reloj').textContent = hms(tb()); $('estado').textContent = E.ej ? 'Prueba de ejemplo, terminada' : E.listo ? 'Prueba terminada' : 'Lista para empezar'; $('falta').textContent = $('faltaT').textContent = ''; $('falta').className = ''; return; }
  const m = minutos(), p = proxima(m), d = p - m;
  $('reloj').textContent = hms(m); $('estado').textContent = E.t1 ? 'desde el apagado' : 'bombeando';
  $('falta').textContent = d > 0 ? hms(d) : 'Mide ya'; $('falta').className = d > 0 ? '' : 'ya'; $('faltaT').textContent = `lectura del minuto ${es(p)}`;
  const k = (E.t1 ? 'r' : 'b') + p; if (d <= 0 && ultimoAviso !== k) { ultimoAviso = k; pitar(); }
}
async function despierto() { try { candado = await navigator.wakeLock?.request('screen'); } catch {} }
document.addEventListener('visibilitychange', () => { if (!document.hidden && enCurso()) { despierto(); reloj(); } });
const prepararAudio = () => { try { audio ??= new AudioContext(); audio.resume(); } catch {} };
document.addEventListener('pointerdown', prepararAudio, { once: true });
$('on').onclick = () => { marca(); prepararAudio(); despierto(); E.t0 = Date.now(); E.fase = 'b'; lista(); ver(); reloj(); guardar(); di('Bomba encendida. Deja la pantalla prendida para oír los avisos.'); $('xn').focus(); };
$('off').onclick = () => { marca(); E.t1 = Date.now(); E.p.tb = ((E.t1 - E.t0) / 60000).toFixed(1); E.fase = 'r'; todo(); di('Bomba apagada. Sigue con las lecturas de recuperación.'); };
$('fin').onclick = () => { marca(); E.listo = true; candado?.release?.(); reloj(); guardar(); di('Prueba terminada. Descarga una copia.'); };

// ---------- eventos ----------
$('nl').onsubmit = e => {
  e.preventDefault(); const n = num($('xn').value), vivo = enCurso() && E.fase === (E.t1 ? 'r' : 'b'); let t = num($('xt').value);
  if (!isFinite(t) && vivo) t = +minutos().toFixed(2);
  if (vivo && t > minutos() + 1) return di(`El minuto ${es(t)} todavía no ha pasado. Revisa el número o déjalo vacío para usar la hora actual.`);
  if (!(t > 0)) return di('Escribe el minuto de la lectura.'); if (!isFinite(n)) return di('Escribe el nivel del agua en metros.');
  marca(); E.L.push({ f: E.fase, t, n, q: num($('xq').value) > 0 ? num($('xq').value) : '', off: false }); E.ej = false;
  $('xt').value = $('xn').value = $('xq').value = ''; lista(); ver(); reloj(); guardar(); di(`Guardada: minuto ${es(t)}, nivel ${es(n, 2)} m.`); $('xn').focus();
};
for (const [b, f] of [['fb', 'b'], ['fr', 'r']]) $(b).onclick = () => { E.fase = f; lista(); ver(); guardar(); };
$('lista').addEventListener('focusin', e => { if (e.target.dataset.k) marca(); });
$('lista').addEventListener('input', e => { const { k, i } = e.target.dataset; if (!k) return; E.L[i][k] = e.target.value.trim(); E.ej = false; $('ejn').hidden = true; ver(); reloj(); guardar(); });
$('lista').addEventListener('click', e => { const i = e.target.dataset.u; if (i == null) return; marca(); const l = E.L[i]; l.off = !l.off; e.target.textContent = l.off ? 'No' : 'Sí'; e.target.setAttribute('aria-pressed', !l.off); ver(); guardar(); });
$('datos').addEventListener('focusin', () => marca());
$('datos').addEventListener('input', e => { E.p[e.target.dataset.d] = e.target.value; sub(); ver(); reloj(); guardar(); });
$('undo').onclick = () => {
  const actual = JSON.stringify(E); while (atras.length && atras.at(-1) === actual) atras.pop();
  if (atras.length) {
    const q = JSON.parse(atras.at(-1));
    if (enCurso() && q.t0 !== E.t0 && E.L.some(l => !q.L.some(x => x.f === l.f && x.t === l.t && x.n === l.n))) return di('No deshago el encendido porque la prueba en curso ya tiene lecturas.');
    atras.pop(); E = q; todo();
  }
  $('undo').disabled = !atras.length;
};
$('nueva').onclick = () => { if (reemplazar(vacia())) di('Prueba nueva. Escribe el nivel estático y el caudal antes de encender. La anterior queda en «Recuperar anterior».'); };
$('ej').onclick = () => reemplazar(ejemplo());
$('ant').onclick = () => { const q = leer(ANTERIOR); if (q && !enCurso()) { try { localStorage.removeItem(ANTERIOR); } catch {} } if (q && reemplazar(q)) di('Recuperé la prueba anterior.'); };
$('pbt').onclick = () => {
  const F = $('pst').value.split('\n').map(l => l.trim().split(l.includes('\t') ? /\t/ : /[;\s]+/).map(num)).filter(c => c[0] > 0 && isFinite(c[1]));
  if (!F.length) return di('No encontré lecturas. Pega al menos dos columnas: minuto y nivel.');
  marca(); E.L = E.L.filter(l => l.f !== E.fase).concat(F.map(c => ({ f: E.fase, t: c[0], n: c[1], q: c[2] > 0 ? c[2] : '', off: false }))); E.ej = false; delete E.win[E.fase]; $('pst').value = ''; todo(); di(`Cargué ${F.length} lecturas.`);
};
let arr = null; const fig = $('fig');
$('hs').addEventListener('pointerdown', e => { const g = e.target.closest('g[data-i]'); if (!g) return; e.preventDefault(); marca(); arr = { i: +g.dataset.i, w: [...analizar().w], fijo: [...(E.win[E.fase] ?? [null, null])] }; fig.setPointerCapture(e.pointerId); });
fig.addEventListener('pointermove', e => { if (!arr) return; const x = e.clientX - fig.getBoundingClientRect().left, v = 10 ** (G.x0 + Math.max(0, Math.min(1, (x - G.L) / (G.W - G.L - G.R))) * (G.x1 - G.x0)); const { i, w, fijo } = arr; w[i] = i ? Math.max(v, w[0] * 1.5) : Math.min(v, w[1] / 1.5);
  // Si la barra llega al extremo donde entran lecturas nuevas, vuelve a seguirlas
  const X = puntos().filter(p => !p.off).map(p => p.x), sigue = E.fase === 'b' ? i === 1 && w[1] >= Math.max(...X) * .97 : i === 0 && w[0] <= Math.min(...X) * 1.03;
  fijo[i] = sigue ? null : w[i]; E.win[E.fase] = [...fijo]; ver(); });
for (const t of ['pointerup', 'pointercancel']) fig.addEventListener(t, () => { if (arr) { arr = null; guardar(); } });

// ---------- archivos ----------
async function bajar(nombre, texto, tipo) {
  const data = new Blob([texto], { type: tipo }), filename = (E.p.nombre || 'prueba').replace(/[^\p{L}\d _-]/gu, '') + nombre;
  try { if (dl) await dl.save({ filename, data }); else { const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } $('gmsg').textContent = 'Archivo listo.'; } catch { $('gmsg').textContent = 'No se guardó el archivo.'; }
}
$('csv').onclick = () => bajar('.csv', '\ufefffase;minuto;nivel_m;caudal_ls;abatimiento_m;usada\n' + E.L.map(l => [l.f === 'b' ? 'bombeo' : 'recuperacion', l.t, l.n, l.q, es(num(l.n) - num(E.p.n0), 2), l.off ? 'no' : 'si'].map(v => String(v).replace('.', ',')).join(';')).join('\n'), 'text/csv');
$('json').onclick = () => bajar('.json', JSON.stringify(E, null, 1), 'application/json');
$('abrir').onchange = async e => { try { const q = normalizar(JSON.parse(await e.target.files[0].text())); if (!q) throw 0; $('gmsg').textContent = reemplazar(q) ? 'Copia abierta.' : 'Termina la prueba en curso antes de abrir una copia.'; } catch { $('gmsg').textContent = 'Ese archivo no es una copia de Bombeo en vivo.'; } e.target.value = ''; };

// ---------- arranque ----------
function arrancar(d) { E = normalizar(d?.E) ?? leer(CLAVE) ?? ejemplo(); todo(); if (enCurso()) despierto(); setInterval(reloj, 500); new ResizeObserver(() => dibujar(analizar())).observe(fig); }
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ E })); hot?.ready ? hot.ready(arrancar) : arrancar(hot?.data);
window.claude?.use?.('downloads').then(x => dl = x).catch(() => {});
// En localhost no se guarda la app, para que al recargar se vean los cambios del código
if (!window.claude && 'serviceWorker' in navigator) {
  if (['localhost', '127.0.0.1'].includes(location.hostname)) {
    navigator.serviceWorker.getRegistrations().then(R => R.forEach(r => r.unregister())).catch(() => {});
    window.caches?.keys().then(K => K.filter(k => k.startsWith('bombeo-')).forEach(k => caches.delete(k))).catch(() => {});
  } else navigator.serviceWorker.register('sw.js').catch(() => {});
}
