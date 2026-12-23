// Historial de pruebas en IndexedDB: cada prueba queda guardada en el teléfono aunque se empiece otra.
const BD = 'bombeo', ALM = 'pruebas';
const abrir = () => new Promise((ok, mal) => { const r = indexedDB.open(BD, 1); r.onupgradeneeded = () => r.result.createObjectStore(ALM, { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });
const op = async (modo, f) => { const bd = await abrir(); return new Promise((ok, mal) => { const tx = bd.transaction(ALM, modo), r = f(tx.objectStore(ALM)); tx.oncomplete = () => { bd.close(); ok(r.result); }; tx.onerror = tx.onabort = () => { bd.close(); mal(tx.error); }; }); };

// Lo que se guarda de cada prueba: el estado completo y lo necesario para mostrarla en la lista
export const resumen = (E, ahora = Date.now()) => ({ id: E.id, nombre: E.p.nombre ?? '', lugar: E.p.lugar ?? '', fecha: E.p.fecha ?? '', n: E.L.length, act: ahora, E: JSON.parse(JSON.stringify(E)) });
export const guardarPrueba = E => op('readwrite', s => s.put(resumen(E)));
export const listarPruebas = () => op('readonly', s => s.getAll()).then(P => P.sort((a, b) => b.act - a.act));
export const borrarPrueba = id => op('readwrite', s => s.delete(id));
