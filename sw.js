// Guarda la app para usarla sin señal. Sube VERSION cuando cambies archivos.
const VERSION = 'bombeo-2', ARCHIVOS = ['./', 'index.html', 'manifest.json', 'icono.svg', 'src/estilos.css', 'src/app.js', 'src/calculo.js', 'src/ejemplo.js', 'src/estado.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method === 'GET' && new URL(e.request.url).origin === location.origin) e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request))); });
