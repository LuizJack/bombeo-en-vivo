// Guarda la app para usarla sin señal. Al publicar, GitHub Actions cambia "local" por el commit.
const VERSION = 'bombeo-local', ARCHIVOS = ['./', 'index.html', 'manifest.json', 'icono.svg', 'src/estilos.css', 'src/app.js', 'src/calculo.js', 'src/ejemplo.js', 'src/estado.js', 'src/analisis.js', 'src/informe.js', 'src/historial.js', 'iconos/icono-180.png', 'iconos/icono-192.png', 'iconos/icono-512.png', 'vendor/jspdf.umd.min.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method === 'GET' && new URL(e.request.url).origin === location.origin) e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request))); });
