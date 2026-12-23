import { lecturaPendiente, siguienteLectura, aforo } from './calculo.js';
import { num, es, tb, puntos, analizar, evaluar, analizarEscalonada, vistaPozo } from './analisis.js';
import { crearInforme } from './informe.js';
import { ejemplo } from './ejemplo.js';
import { vacia, normalizar, nuevoId, pozoNuevo } from './estado.js';
import { guardarPrueba, listarPruebas, borrarPrueba } from './historial.js';

const $ = i => document.getElementById(i);
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');
const CLAVE = 'bombeo1', ANTERIOR = 'bombeo1-anterior';
const DATOS = [['nombre', 'Pozo', 1], ['lugar', 'Lugar', 1], ['n0', 'Nivel estático (minuto 0), m'], ['q', 'Caudal, L/s'], ['bomba', 'Profundidad de la bomba, m'], ['tb', 'Duración del bombeo, min'], ['d', 'Diámetro del pozo, m'], ['b', 'Espesor saturado, m (opcional)'], ['r', 'Distancia, m (solo si todos los niveles de arriba son de un pozo de observación)', 0, 1]];

let E, atras = [], dl = null, audio = null, ultimoAviso = null, candado = null, vista = 's', pendiente = null, pz = -1;
// pz: pozo que se está viendo. -1 es el bombeado; los demás son posiciones de E.pozos.
const Z = () => vistaPozo(E, pz), lec = () => pz < 0 ? E.L : E.pozos[pz].L;
const ponerN0 = v => { if (pz < 0) E.p.n0 = v; else E.pozos[pz].n0 = v; };

// ---------- estado ----------
// Guarda la prueba abierta en localStorage y, con un momento de espera, en el historial. Si falla, lo dice.
const conDatos = () => !E.ej && (E.L.length > 0 || Object.keys(E.p).length > 0 || E.pozos.length > 0);
const alHistorial = () => { clearTimeout(pendiente); pendiente = null; if (conDatos()) guardarPrueba(E).then(historial, () => {}); };
function guardar() {
  let ok = true; if (conDatos()) E.id ??= nuevoId();
  try { localStorage.setItem(CLAVE, JSON.stringify(E)); } catch { ok = false; }
  $('alm').hidden = ok || !!window.claude;
  clearTimeout(pendiente); pendiente = setTimeout(alHistorial, 700);
}
const marca = () => { atras.push(JSON.stringify(E)); if (atras.length > 60) atras.shift(); $('undo').disabled = false; };
const enCurso = () => E.t0 && !E.listo;
const hayN0 = (z = E) => isFinite(num(z.p.n0));
const leer = k => { try { return normalizar(JSON.parse(localStorage.getItem(k))); } catch { return null; } };
// Cambia de prueba sin perder la que estaba: queda en "Recuperar anterior", incluso después de recargar
function reemplazar(nueva) {
  if (enCurso()) { di('Hay una prueba en curso. Apaga la bomba y toca «Terminar prueba» antes de cambiar.'); $('msg').scrollIntoView({ block: 'center' }); return false; }
  if (conDatos()) try { localStorage.setItem(ANTERIOR, JSON.stringify(E)); } catch {}
  marca(); E = nueva; pz = -1; todo(); return true;
}
const minutos = () => E.t1 ? (Date.now() - E.t1) / 60000 : (Date.now() - E.t0) / 60000;
// ---------- gráfica ----------
let G;
function dibujar(A) {
  const sv = $('fig'), W = sv.clientWidth, H = sv.clientHeight; if (!W) return;
  const L = 50, R = 14, T = 14, B = 44, xs = A.P.map(p => p.x), ss = A.P.map(p => p.s), der = vista === 'd';
  // Junto al pozo bombeado se ven, en cuadros, los de observación
  const otros = der || pz >= 0 ? [] : E.pozos.flatMap((_, k) => puntos(vistaPozo(E, k), E.fase)).filter(p => !p.off);
  xs.push(...otros.map(p => p.x)); ss.push(...otros.map(p => p.s));
  const x0 = Math.log10(xs.length ? Math.min(...xs) * .85 : 1), x1 = Math.log10(xs.length ? Math.max(Math.max(...xs) * 1.3, 10 ** x0 * 10) : 1440);
  const smin = Math.min(0, ...ss), smax = (ss.length ? Math.max(.1, ...ss) : 1) * 1.12;
  // En la vista de derivada el eje vertical también es logarítmico y crece hacia arriba
  const pos = [...ss, ...A.D.map(p => p.d)].filter(v => v > 0), y1 = Math.log10(pos.length ? Math.max(...pos) * 3 : 10), y0 = Math.min(y1 - 1, Math.log10(pos.length ? Math.min(...pos) * .7 : .01));
  const X = x => L + (Math.log10(x) - x0) / (x1 - x0) * (W - L - R), Y = der ? v => H - B - (Math.log10(v) - y0) / (y1 - y0) * (H - T - B) : s => T + (s - smin) / (smax - smin) * (H - T - B);
  G = { L, R, W, x0, x1 };
  let o = `<rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" style="fill:color-mix(in srgb,var(--agua) 40%,var(--bg))"/>`;
  if (A.w) o += `<rect x="${X(A.w[0])}" y="${T}" width="${Math.max(0, X(A.w[1]) - X(A.w[0]))}" height="${H - T - B}" fill="var(--agua)"/>`;
  for (let e = Math.floor(x0); e <= x1; e++) for (const m of [1, 3]) { const t = m * 10 ** e, k = Math.log10(t); if (k >= x0 && k <= x1) o += `<line x1="${X(t)}" x2="${X(t)}" y1="${T}" y2="${H - B}" stroke="var(--ink)" opacity=".15"/><text x="${X(t)}" y="${H - B + 18}" text-anchor="middle" fill="var(--ink)" font-size="13">${es(t)}</text>`; }
  const paso = [.01, .02, .05, .1, .2, .5, 1, 2, 5, 10, 20, 50].find(p => (smax - smin) / p <= 7) || 100;
  if (der) { for (let e = Math.floor(y0); e <= y1; e++) for (const m of y1 - y0 > 2.5 ? [1] : [1, 2, 5]) { const v = m * 10 ** e, k = Math.log10(v); if (k >= y0 && k <= y1) o += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--ink)" opacity=".15"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end" fill="var(--ink)" font-size="13">${es(+v.toPrecision(1))}</text>`; } }
  else for (let s = Math.ceil(smin / paso) * paso; s <= smax; s += paso) o += `<line x1="${L}" x2="${W - R}" y1="${Y(s)}" y2="${Y(s)}" stroke="var(--ink)" opacity=".15"/><text x="${L - 6}" y="${Y(s) + 4}" text-anchor="end" fill="var(--ink)" font-size="13">${es(Math.abs(s) < 1e-9 ? 0 : s, paso < 1 ? (paso < .1 ? 2 : 1) : 0)}</text>`;
  o += `<text x="${(L + W) / 2}" y="${H - 6}" text-anchor="middle" fill="var(--ink)" font-size="13">${E.fase === 'b' ? 'Minutos de bombeo' : "Tiempo total / tiempo desde el apagado"}</text><text x="${W - R - 8}" y="${T + 18}" text-anchor="end" fill="var(--ink)" font-size="13">${der ? 'Abatimiento ○ y derivada ◆ (m)' : 'Abatimiento (m)'}</text>`;
  if (der) { // línea horizontal sobre el tramo de flujo radial, y la derivada en rombos
    if (A.rad) o += `<line x1="${X(A.radial[0])}" x2="${X(A.radial[1])}" y1="${Y(A.rad.d)}" y2="${Y(A.rad.d)}" stroke="var(--ink)" stroke-width="2.5"/>`;
    for (const p of A.D) if (p.d > 0) { const x = X(p.x), y = Y(p.d); o += `<path d="M${x} ${y - 6}L${x + 6} ${y}L${x} ${y + 6}L${x - 6} ${y}Z" fill="var(--act)" stroke="var(--bg)"/>`; }
  } else if (A.r) {
    const f = k => A.r.a + A.r.b * k; let c = '';
    if (A.modelo) for (let i = 0; i <= 60; i++) { const k = x0 + (x1 - x0) * i / 60, s = A.modelo.s(10 ** k); if (isFinite(s)) c += `${c ? 'L' : 'M'}${X(10 ** k).toFixed(1)} ${Y(s).toFixed(1)}`; }
    o += `<svg x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" viewBox="${L} ${T} ${W - L - R} ${H - T - B}"><line x1="${L}" x2="${W - R}" y1="${Y(f(x0))}" y2="${Y(f(x1))}" stroke="var(--ink)" stroke-width="2.5"/>${c ? `<path d="${c}" fill="none" stroke="var(--act)" stroke-width="2.5" stroke-dasharray="7 5"/>` : ''}</svg>`;
  }
  for (const p of otros) o += `<rect x="${X(p.x) - 3.5}" y="${Y(p.s) - 3.5}" width="7" height="7" fill="var(--act)"/>`;
  $('gp').textContent = (der ? 'Círculos: abatimiento. Rombos: derivada. Donde los rombos forman una línea horizontal hay flujo radial y vale el cálculo; arrastra las barras para elegir ese tramo.' : 'Arrastra las dos barras para elegir el tramo recto que se usa en el cálculo.' + (A.modelo ? ` Línea punteada: modelo de ${A.modelo.nombre}.` : '')) + (A.norm ? ' Abatimientos corregidos al caudal medio.' : '') + (otros.length ? ' Cuadros: pozos de observación.' : '');
  for (const p of A.P) { if (der && !(p.s > 0)) continue; const m = A.idm.has(p.id); o += `<circle cx="${X(p.x)}" cy="${Y(p.s)}" r="${m ? 7 : 4.5}" style="fill:${m ? 'var(--bad)' : p.off ? 'none' : 'var(--bg)'};stroke:${m ? 'var(--bad)' : 'var(--ink)'};stroke-width:2" opacity="${p.off ? .45 : 1}"/>`; }
  if (!xs.length) o += `<text x="${(L + W) / 2}" y="${H / 2}" text-anchor="middle" fill="var(--ink)" font-size="16">Aún no hay lecturas en esta fase</text>`;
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
  const { cifras, alertas, notas } = evaluar(Z(), A);
  $('cifras').innerHTML = cifras.map(x => `<div><b>${x[0]}</b><span>${x[1]}</span></div>`).join('');
  $('avisos').innerHTML = alertas.map(t => `<p class="m">${t}</p>`).join('') + notas.map(t => `<p>${t}</p>`).join('');
}

function escalones() {
  const X = analizarEscalonada(E);
  $('esr').innerHTML = (X.cifras.length ? `<div class="cf">${X.cifras.map(x => `<div><b>${x[0]}</b><span>${x[1]}</span></div>`).join('')}</div>` : '') + `<div class="av">${X.notas.map(t => `<p>${t}</p>`).join('')}</div>`
    + (X.pasos.length ? '<div class="l h e"><span>L/s</span><span>Nivel m</span><span>Abat. m</span><span>m por L/s</span><span>Eficiencia</span></div>' + X.pasos.map(p => `<div class="l e"><span>${es(p.q)}</span><span>${es(p.n, 2)}</span><span>${es(p.s, 2)}</span><span>${es(p.s / p.q)}</span><span>${p.ef ? es(p.ef) + ' %' : ''}</span></div>`).join('') : '');
}
function ver() {
  const A = analizar(Z()), n0 = num(Z().p.n0); dibujar(A); comparar(); resultados(A); escalones();
  $('vs').setAttribute('aria-pressed', vista === 's'); $('vd').setAttribute('aria-pressed', vista === 'd');
  lec().forEach((l, i) => { const f = $('f' + i); if (!f) return; f.classList.toggle('mal', A.idm.has(i)); f.classList.toggle('no', !!l.off); $('s' + i).textContent = es(num(l.n) - n0, 2); });
}
// Tabla que compara el pozo bombeado con los de observación
function comparar() {
  const F = [-1, ...E.pozos.keys()].map(k => { const z = vistaPozo(E, k), A = analizar(z, 'b'); return { n: k < 0 ? 'Bombeado' : z.p.nombre || 'Sin nombre', d: k < 0 ? '' : es(num(z.p.r)), s: es(A.B.at(-1)?.sr ?? NaN, 2), T: A.r ? es(A.r.T) : '', S: A.r?.S ? A.r.S.toExponential(1).replace('.', ',') : '' }; });
  $('comp-p').innerHTML = E.pozos.length ? '<div class="l h e"><span>Pozo</span><span>Distancia m</span><span>Abat. final m</span><span>T m²/día</span><span>S</span></div>' + F.map(x => `<div class="l e"><span>${esc(x.n)}</span><span>${x.d || '-'}</span><span>${x.s || '-'}</span><span>${x.T || '-'}</span><span>${x.S || '-'}</span></div>`).join('') : '';
}
// Botones para cambiar de pozo y datos del pozo de observación abierto
function pozos() {
  if (pz >= E.pozos.length) pz = -1;
  $('pozos').innerHTML = (E.pozos.length ? ['Pozo bombeado', ...E.pozos.map(o => o.nombre || 'Sin nombre')].map((n, i) => `<button data-pz="${i - 1}" aria-pressed="${pz === i - 1}">${esc(n)}</button>`).join('') : '') + '<button id="mas">Agregar pozo de observación</button>';
  const o = E.pozos[pz]; $('dpz').hidden = !o; $('cq').hidden = !!o;
  if (o) $('dpz').innerHTML = `<label for="z-nombre">Nombre<input id="z-nombre" data-z="nombre" value="${esc(o.nombre)}"></label><label for="z-r">Distancia al bombeado, m<input id="z-r" data-z="r" inputmode="decimal" value="${esc(o.r)}"></label><button id="qp">Quitar este pozo</button>`;
}
function lista() {
  const z = Z();
  const I = z.L.map((l, i) => [l, i]).filter(([l]) => l.f === E.fase).sort((a, b) => (num(b[0].t) || 0) - (num(a[0].t) || 0));
  $('tl').textContent = (E.fase === 'b' ? 'Lecturas de bombeo' : 'Lecturas de recuperación') + (z.esObs ? `, ${z.p.nombre || 'sin nombre'}` : ''); $('ejn').hidden = !E.ej;
  $('fb').setAttribute('aria-pressed', E.fase === 'b'); $('fr').setAttribute('aria-pressed', E.fase === 'r');
  // El minuto 0 es el nivel estático: es la primera medida, justo antes de encender
  const cero = E.fase === 'b' && hayN0(z) ? `<div class="l"><span>0</span><input id="c-n0" inputmode="decimal" aria-label="Nivel estático, minuto 0" value="${esc(String(z.p.n0).replace('.', ','))}"><span class="est">Nivel estático</span></div>` : '';
  $('lista').innerHTML = I.length || cero ? '<div class="l h"><span>Minuto</span><span>Nivel m</span><span>L/s</span><span>Abat. m</span><span>Usar</span></div>' + I.map(([l, i]) => `<div class="l" id="f${i}">${['t', 'n', 'q'].map(k => `<input id="c-${k}-${i}" data-k="${k}" data-i="${i}" inputmode="decimal" aria-label="${{ t: 'Minuto', n: 'Nivel', q: 'Caudal' }[k]}" value="${esc(String(l[k]).replace('.', ','))}">`).join('')}<b id="s${i}"></b><button data-u="${i}" aria-pressed="${!l.off}" aria-label="Usar lectura del minuto ${esc(l.t)}">${l.off ? 'No' : 'Sí'}</button></div>`).join('') + cero : '';
}
const sub = () => $('sub').textContent = [E.p.nombre, E.p.lugar].filter(Boolean).join(', ') || 'Pozo sin nombre';
const datos = () => { $('datos').innerHTML = DATOS.map(([k, n, txt, ancho]) => `<label for="d-${k}"${ancho ? ' style="grid-column:1/-1"' : ''}>${n}<input id="d-${k}" data-d="${k}" ${txt ? '' : 'inputmode="decimal"'} value="${esc(E.p[k])}"></label>`).join(''); sub(); };
const INF = [['cliente', 'Cliente'], ['fecha', 'Fecha de la prueba', 'date'], ['coord', 'Coordenadas'], ['prof', 'Profundidad del pozo, m'], ['equipo', 'Bomba utilizada'], ['resp', 'Responsable']];
const datosInf = () => { $('dinf').innerHTML = INF.map(([k, n, t]) => `<label for="d-${k}">${n}<input id="d-${k}" data-d="${k}" type="${t || 'text'}" value="${esc(E.p[k])}"></label>` + (k === 'coord' && navigator.geolocation ? '<button type="button" id="gps">Usar mi ubicación</button>' : '')).join('') + `<label for="d-obs" style="grid-column:1/-1">Observaciones<textarea id="d-obs" data-d="obs">${esc(E.p.obs)}</textarea></label>`; };
const todo = () => { pozos(); lista(); verAforo(1); datos(); datosInf(); $('ept').value = E.p.esc ?? ''; ver(); reloj(); guardar(); $('ant').hidden = !leer(ANTERIOR); historial(); };
// Aforo con recipiente: volumen y varios tiempos de llenado
const calcAforo = () => aforo(num(E.p.afv), String(E.p.aft ?? '').split(/[\s;]+/).map(num));
function verAforo(campos) {
  if (campos) { $('afv').value = E.p.afv ?? ''; $('aft').value = E.p.aft ?? ''; }
  const a = calcAforo(); $('afu').disabled = !a;
  $('afr').textContent = a ? `${es(a.q, 2)} L/s en promedio, ${a.n} ${a.n === 1 ? 'llenado' : 'llenados'}` + (a.n > 1 ? `, entre ${es(a.min, 2)} y ${es(a.max, 2)}.` : '.') + (a.max / a.min > 1.1 ? ' Varían más de 10 %: repite el aforo.' : '') : '';
}
const hoy = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
const di = t => $('msg').textContent = t;

// ---------- cronómetro ----------
const hms = m => { const s = Math.max(0, Math.floor(m * 60)), h = Math.floor(s / 3600); return (h ? h + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') : Math.floor(s / 60)) + ':' + String(s % 60).padStart(2, '0'); };
function pitar() { try { const o = audio.createOscillator(), g = audio.createGain(); o.connect(g).connect(audio.destination); o.frequency.value = 880; g.gain.value = .3; o.start(); o.stop(audio.currentTime + .6); } catch {} navigator.vibrate?.([200, 100, 200]); }
function proxima(m) { // ignora minutos futuros mal digitados para no silenciar la alarma
  const f = E.t1 ? 'r' : 'b';
  return lecturaPendiente(Math.max(0, ...E.L.filter(l => l.f === f).map(l => num(l.t)).filter(t => t <= m + 1)), m, f);
}
// Al pasar una planilla, el minuto vacío toma el siguiente del horario
const sugerido = () => {
  const T = lec().filter(l => l.f === E.fase).map(l => num(l.t)).filter(isFinite);
  return (E.fase === 'b' ? !hayN0(Z()) : !T.length) ? 0 : siguienteLectura(Math.max(0, ...T), E.fase);
};
const enVivo = () => enCurso() && E.fase === (E.t1 ? 'r' : 'b');
function reloj() {
  $('xt').placeholder = enVivo() ? 'ahora' : String(sugerido());
  $('on').hidden = !!E.t0 || !!E.ej || E.listo; $('off').hidden = !enCurso() || !!E.t1; $('fin').hidden = !enCurso() || !E.t1;
  if (!enCurso()) { $('reloj').textContent = hms(tb(E)); $('estado').textContent = E.ej ? 'Prueba de ejemplo, terminada' : E.listo ? 'Prueba terminada' : 'Lista para empezar'; $('falta').textContent = $('faltaT').textContent = ''; $('falta').className = ''; return; }
  const m = minutos(), p = proxima(m), d = p - m;
  $('reloj').textContent = hms(m); $('estado').textContent = E.t1 ? 'desde el apagado' : 'bombeando';
  $('falta').textContent = d > 0 ? hms(d) : 'Mide ya'; $('falta').className = d > 0 ? '' : 'ya'; $('faltaT').textContent = `lectura del minuto ${es(p)}`;
  const k = (E.t1 ? 'r' : 'b') + p; if (d <= 0 && ultimoAviso !== k) { ultimoAviso = k; pitar(); }
}
// Mantiene la pantalla encendida. Si el teléfono no lo permite, lo avisa: sin pantalla no suenan las alarmas.
async function despierto() { let ok = false; try { candado = await navigator.wakeLock.request('screen'); ok = true; } catch {} $('pant').hidden = ok || !enCurso(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (pendiente) alHistorial(); } else if (enCurso()) { despierto(); reloj(); } });
const prepararAudio = () => { try { audio ??= new AudioContext(); audio.resume(); } catch {} };
document.addEventListener('pointerdown', prepararAudio, { once: true });
let sinEstatico = 0;
$('on').onclick = () => {
  if (!hayN0() && Date.now() - sinEstatico > 15000) { sinEstatico = Date.now(); di('Falta el minuto 0. Mide el nivel estático antes de encender y guárdalo aquí. Si la bomba ya está encendida, toca otra vez «Encendí la bomba».'); $('msg').scrollIntoView({ block: 'center' }); return $('xn').focus({ preventScroll: true }); }
  marca(); prepararAudio(); E.t0 = Date.now(); E.fase = 'b'; pz = -1; pozos(); despierto(); navigator.storage?.persist?.().catch(() => {}); if (!E.p.fecha) { E.p.fecha = hoy(); datosInf(); } lista(); ver(); reloj(); guardar(); di('Bomba encendida. Deja la pantalla prendida para oír los avisos.'); $('xn').focus(); };
$('off').onclick = () => { marca(); E.t1 = Date.now(); E.p.tb = ((E.t1 - E.t0) / 60000).toFixed(1); E.fase = 'r'; todo(); di('Bomba apagada. Sigue con las lecturas de recuperación.'); };
$('fin').onclick = () => { marca(); E.listo = true; candado?.release?.(); $('pant').hidden = true; reloj(); guardar(); di('Prueba terminada. Descarga una copia.'); };

// ---------- eventos ----------
$('nl').onsubmit = e => {
  e.preventDefault(); const n = num($('xn').value), vivo = enVivo(); let t = num($('xt').value);
  if (!isFinite(t)) t = vivo ? +minutos().toFixed(2) : sugerido();
  if (t === 0 && E.fase === 'b') {
    if (!isFinite(n)) return di('Escribe el nivel estático: la profundidad del agua antes de encender la bomba.');
    marca(); ponerN0(String(n).replace('.', ',')); E.ej = false; $('xt').value = $('xn').value = $('xq').value = ''; todo(); $('xn').focus();
    return di(`Minuto 0 guardado: nivel estático ${es(n, 2)} m.` + (E.t0 || pz >= 0 || E.L.length ? '' : ' Ya puedes encender la bomba.'));
  }
  if (vivo && t > minutos() + 1) return di(`El minuto ${es(t)} todavía no ha pasado. Revisa el número o déjalo vacío para usar la hora actual.`);
  if (!(t > 0 || t === 0 && E.fase === 'r')) return di('Escribe el minuto de la lectura.'); if (!isFinite(n)) return di('Escribe el nivel del agua en metros.');
  marca(); lec().push({ f: E.fase, t, n, q: pz < 0 && num($('xq').value) > 0 ? num($('xq').value) : '', off: false }); E.ej = false;
  $('xt').value = $('xn').value = $('xq').value = ''; lista(); ver(); reloj(); guardar(); di(`Guardada: minuto ${es(t)}, nivel ${es(n, 2)} m.`); $('xn').focus();
};
for (const [b, f] of [['fb', 'b'], ['fr', 'r']]) $(b).onclick = () => { E.fase = f; lista(); ver(); guardar(); };
for (const [b, v] of [['vs', 's'], ['vd', 'd']]) $(b).onclick = () => { vista = v; ver(); };
$('ept').addEventListener('focusin', marca);
$('ept').addEventListener('input', e => { E.p.esc = e.target.value; E.ej = false; escalones(); guardar(); });
$('dinf').addEventListener('click', e => {
  if (e.target.id !== 'gps') return;
  $('gmsg').textContent = 'Buscando la ubicación…';
  navigator.geolocation.getCurrentPosition(p => { marca(); E.p.coord = `${p.coords.latitude.toFixed(6)}, ${p.coords.longitude.toFixed(6)} (±${Math.round(p.coords.accuracy)} m)`; datosInf(); guardar(); $('gmsg').textContent = 'Coordenadas guardadas.'; },
    () => $('gmsg').textContent = 'No pude leer la ubicación. Revisa el permiso y que el GPS esté encendido.', { enableHighAccuracy: true, timeout: 20000 });
});
$('lista').addEventListener('focusin', e => { if (e.target.dataset.k || e.target.id === 'c-n0') marca(); });
$('lista').addEventListener('input', e => { if (e.target.id !== 'c-n0') return; ponerN0(e.target.value.trim()); E.ej = false; $('ejn').hidden = true; $('d-n0').value = E.p.n0 ?? ''; ver(); reloj(); guardar(); });
$('lista').addEventListener('input', e => { const { k, i } = e.target.dataset; if (!k) return; lec()[i][k] = e.target.value.trim(); E.ej = false; $('ejn').hidden = true; ver(); reloj(); guardar(); });
$('lista').addEventListener('click', e => { const i = e.target.dataset.u; if (i == null) return; marca(); const l = lec()[i]; l.off = !l.off; e.target.textContent = l.off ? 'No' : 'Sí'; e.target.setAttribute('aria-pressed', !l.off); ver(); guardar(); });
for (const c of ['datos', 'dinf']) $(c).addEventListener('focusin', e => { if (e.target.dataset.d) marca(); });
for (const c of ['datos', 'dinf']) $(c).addEventListener('input', e => { if (!e.target.dataset.d) return; E.p[e.target.dataset.d] = e.target.value; if (e.target.id === 'd-n0') lista(); sub(); ver(); reloj(); guardar(); });
$('undo').onclick = () => {
  const actual = JSON.stringify(E); while (atras.length && atras.at(-1) === actual) atras.pop();
  if (atras.length) {
    const q = JSON.parse(atras.at(-1));
    if (enCurso() && q.t0 !== E.t0 && (E.pozos.some((o, k) => o.L.length > (q.pozos?.[k]?.L.length ?? 0)) || E.L.some(l => !q.L.some(x => x.f === l.f && x.t === l.t && x.n === l.n)))) return di('No deshago el encendido porque la prueba en curso ya tiene lecturas.');
    atras.pop(); E = q; todo();
  }
  $('undo').disabled = !atras.length;
};
$('nueva').onclick = () => { if (reemplazar(vacia())) di('Prueba nueva. Empieza por el minuto 0: mide el nivel estático antes de encender. La anterior queda en «Recuperar anterior».'); };
$('ej').onclick = () => reemplazar(ejemplo());
$('ant').onclick = () => { const q = leer(ANTERIOR); if (q && !enCurso()) { try { localStorage.removeItem(ANTERIOR); } catch {} } if (q && reemplazar(q)) di('Recuperé la prueba anterior.'); };
$('pbt').onclick = () => {
  const F = $('pst').value.split('\n').map(l => l.trim().split(l.includes('\t') ? /\t/ : /[;\s]+/).map(num)).filter(c => c[0] >= 0 && isFinite(c[1]));
  if (!F.length) return di('No encontré lecturas. Pega al menos dos columnas: minuto y nivel.');
  marca(); const cero = E.fase === 'b' && F.find(c => c[0] === 0); if (cero) ponerN0(String(cero[1]).replace('.', ','));
  const z = pz < 0 ? E : E.pozos[pz];
  z.L = z.L.filter(l => l.f !== E.fase).concat(F.filter(c => c[0] > 0 || E.fase === 'r').map(c => ({ f: E.fase, t: c[0], n: c[1], q: pz < 0 && c[2] > 0 ? c[2] : '', off: false }))); E.ej = false; delete z.win[E.fase]; $('pst').value = ''; todo(); di(`Cargué ${F.length} lecturas.`);
};
$('pozos').addEventListener('click', e => {
  if (e.target.id === 'mas') { if (E.pozos.length >= 10) return di('Máximo 10 pozos de observación.'); marca(); E.pozos.push(pozoNuevo(E.pozos.length + 1)); E.ej = false; pz = E.pozos.length - 1; todo(); di('Pozo agregado. Escribe su distancia y guarda su minuto 0.'); return $('z-r').focus(); }
  if (e.target.dataset.pz != null) { pz = +e.target.dataset.pz; pozos(); lista(); ver(); reloj(); }
});
$('dpz').addEventListener('focusin', e => { if (e.target.dataset.z) marca(); });
$('dpz').addEventListener('input', e => { const k = e.target.dataset.z; if (!k) return; E.pozos[pz][k] = e.target.value; if (k === 'nombre') { $('pozos').querySelector(`[data-pz="${pz}"]`).textContent = e.target.value || 'Sin nombre'; lista(); } ver(); guardar(); });
$('dpz').addEventListener('click', e => { if (e.target.id !== 'qp') return; marca(); E.pozos.splice(pz, 1); pz = -1; todo(); di('Pozo quitado. Si fue por error, toca Deshacer.'); });
for (const k of ['afv', 'aft']) { $(k).addEventListener('focusin', marca); $(k).addEventListener('input', e => { E.p[k] = e.target.value; E.ej = false; verAforo(); guardar(); }); }
$('afu').onclick = () => { const a = calcAforo(); if (!a) return; marca(); E.p.q = es(a.q, 2); E.ej = false; todo(); };
let arr = null; const fig = $('fig');
$('hs').addEventListener('pointerdown', e => { const g = e.target.closest('g[data-i]'); if (!g) return; e.preventDefault(); marca(); arr = { i: +g.dataset.i, w: [...analizar(Z()).w], fijo: [...(Z().win[E.fase] ?? [null, null])] }; fig.setPointerCapture(e.pointerId); });
fig.addEventListener('pointermove', e => { if (!arr) return; const x = e.clientX - fig.getBoundingClientRect().left, v = 10 ** (G.x0 + Math.max(0, Math.min(1, (x - G.L) / (G.W - G.L - G.R))) * (G.x1 - G.x0)); const { i, w, fijo } = arr; w[i] = i ? Math.max(v, w[0] * 1.5) : Math.min(v, w[1] / 1.5);
  // Si la barra llega al extremo donde entran lecturas nuevas, vuelve a seguirlas
  const X = puntos(Z()).filter(p => !p.off).map(p => p.x), sigue = E.fase === 'b' ? i === 1 && w[1] >= Math.max(...X) * .97 : i === 0 && w[0] <= Math.min(...X) * 1.03;
  fijo[i] = sigue ? null : w[i]; Z().win[E.fase] = [...fijo]; ver(); });
for (const t of ['pointerup', 'pointercancel']) fig.addEventListener(t, () => { if (arr) { arr = null; guardar(); } });

// ---------- archivos ----------
const archivo = sufijo => (E.p.nombre || 'prueba').replace(/[^\p{L}\d _-]/gu, '') + sufijo;
async function bajar(nombre, texto, tipo) {
  const data = texto instanceof Blob ? texto : new Blob([texto], { type: tipo }), filename = archivo(nombre);
  try { if (dl) await dl.save({ filename, data }); else { const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } $('gmsg').textContent = 'Archivo listo.'; } catch { $('gmsg').textContent = 'No se guardó el archivo.'; }
}
// jsPDF pesa 400 KB: se carga solo al pedir el informe
let cargaPdf = null;
const jsPDF = () => cargaPdf ??= new Promise((ok, mal) => { const e = document.createElement('script'); e.src = 'vendor/jspdf.umd.min.js'; e.onload = () => ok(window.jspdf.jsPDF); e.onerror = () => { cargaPdf = null; e.remove(); mal(); }; document.head.append(e); });
$('pdf').onclick = async () => {
  if (!puntos(E, 'b').length) return $('gmsg').textContent = 'Para el informe hacen falta el nivel estático y las lecturas de bombeo.';
  $('gmsg').textContent = 'Preparando el informe…';
  let doc; try { doc = crearInforme(await jsPDF(), E); } catch (x) { console.error(x); return $('gmsg').textContent = 'No se pudo crear el informe. Revisa la conexión e intenta de nuevo.'; }
  await bajar(' - informe.pdf', doc.output('blob'), 'application/pdf');
};
// Compartir el informe por WhatsApp, correo o lo que tenga el teléfono
const dePrueba = () => new File(['%PDF'], 'a.pdf', { type: 'application/pdf' });
try { $('comp').hidden = !navigator.canShare?.({ files: [dePrueba()] }); } catch {}
$('comp').onclick = async () => {
  if (!puntos(E, 'b').length) return $('gmsg').textContent = 'Para el informe hacen falta el nivel estático y las lecturas de bombeo.';
  $('gmsg').textContent = 'Preparando el informe…';
  let f; try { f = new File([crearInforme(await jsPDF(), E).output('blob')], archivo(' - informe.pdf'), { type: 'application/pdf' }); } catch (x) { console.error(x); return $('gmsg').textContent = 'No se pudo crear el informe. Revisa la conexión e intenta de nuevo.'; }
  try { await navigator.share({ files: [f], title: 'Prueba de bombeo ' + (E.p.nombre || '') }); $('gmsg').textContent = 'Informe compartido.'; }
  catch (x) { $('gmsg').textContent = x?.name === 'AbortError' ? 'No se compartió el informe.' : 'Este teléfono no dejó compartir el archivo. Usa «Informe PDF» para descargarlo.'; }
};
$('csv').onclick = () => {
  const c = v => String(v ?? '').replace(/[;\n\r]/g, ' '), n = v => c(v).replace('.', ',');
  const filas = [-1, ...E.pozos.keys()].flatMap(k => { const z = vistaPozo(E, k), nombre = k < 0 ? 'Bombeado' : c(z.p.nombre), n0 = num(z.p.n0);
    return [...(isFinite(n0) ? [[nombre, 'estatico', 0, es(n0, 2), '', '0,00', 'si']] : []), ...z.L.map(l => [nombre, l.f === 'b' ? 'bombeo' : 'recuperacion', n(l.t), n(l.n), n(l.q), es(num(l.n) - n0, 2), l.off ? 'no' : 'si'])]; });
  bajar('.csv', '\ufeffpozo;fase;minuto;nivel_m;caudal_ls;abatimiento_m;usada\n' + filas.map(f => f.join(';')).join('\n'), 'text/csv');
};
$('json').onclick = () => bajar('.json', JSON.stringify(E, null, 1), 'application/json');
$('abrir').onchange = async e => { try { const q = normalizar(JSON.parse(await e.target.files[0].text())); if (!q) throw 0; $('gmsg').textContent = reemplazar(q) ? 'Copia abierta.' : 'Termina la prueba en curso antes de abrir una copia.'; } catch { $('gmsg').textContent = 'Ese archivo no es una copia de Bombeo en vivo.'; } e.target.value = ''; };

// ---------- historial ----------
async function historial() {
  let P; try { P = await listarPruebas(); } catch { return $('hist').hidden = true; }
  $('hist').hidden = !P.length;
  $('hl').innerHTML = P.map(x => `<div class="hp"><div><b>${esc(x.nombre || 'Pozo sin nombre')}</b><span class="s">${esc([x.lugar, x.fecha, x.n === 1 ? '1 lectura' : x.n + ' lecturas'].filter(Boolean).join(' · '))}</span></div>${x.id === E.id ? '<span class="s">Abierta</span>' : `<button data-a="${esc(x.id)}">Abrir</button><button data-b="${esc(x.id)}">Borrar</button>`}</div>`).join('');
}
$('hl').addEventListener('click', async e => {
  const { a, b, ok } = e.target.dataset;
  try {
    if (a) { const q = normalizar((await listarPruebas()).find(x => x.id === a)?.E); $('gmsg').textContent = !q ? 'No pude abrir esa prueba.' : reemplazar(q) ? 'Prueba abierta.' : 'Termina la prueba en curso antes de abrir otra.'; }
    else if (b && !ok) { e.target.dataset.ok = 1; e.target.textContent = '¿Borrar?'; setTimeout(() => { if (e.target.isConnected) { delete e.target.dataset.ok; e.target.textContent = 'Borrar'; } }, 4000); }
    else if (b) { await borrarPrueba(b); historial(); $('gmsg').textContent = 'Prueba borrada de este teléfono.'; }
  } catch { $('gmsg').textContent = 'No pude leer las pruebas guardadas.'; }
});

// ---------- arranque ----------
function arrancar(d) { E = normalizar(d?.E) ?? leer(CLAVE) ?? ejemplo(); todo(); if (enCurso()) despierto(); setInterval(reloj, 500); new ResizeObserver(() => dibujar(analizar(Z()))).observe(fig); }
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ E })); hot?.ready ? hot.ready(arrancar) : arrancar(hot?.data);
window.claude?.use?.('downloads').then(x => dl = x).catch(() => {});
// En localhost no se guarda la app, para que al recargar se vean los cambios del código
if (!window.claude && 'serviceWorker' in navigator) {
  if (['localhost', '127.0.0.1'].includes(location.hostname)) {
    navigator.serviceWorker.getRegistrations().then(R => R.forEach(r => r.unregister())).catch(() => {});
    window.caches?.keys().then(K => K.filter(k => k.startsWith('bombeo-')).forEach(k => caches.delete(k))).catch(() => {});
  } else navigator.serviceWorker.register('sw.js').catch(() => {});
}
