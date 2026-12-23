# Bombeo en vivo

App de campo para pruebas de bombeo: cronometra las lecturas, dibuja el abatimiento en vivo y calcula la transmisividad mientras la bomba está encendida.

## Usar

```bash
npm run dev    # http://localhost:5173
npm test       # pruebas de los cálculos
```

No necesita compilación. Con HTTPS se instala en el celular y funciona sin señal. En localhost no se guarda, para que veas tus cambios al recargar.

## Horario de lecturas

El minuto 0 es el nivel estático, medido justo antes de encender. Después: 2, 5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 90, 105, 120, 140, 160, 180, 210, 240, 270, 300, 330, 360 y luego cada hora. Se cambia en `HORARIO`, en `src/calculo.js`.

## Archivos

- `src/calculo.js`: Theis, Cooper-Jacob, recuperación y detección de lecturas raras. Sin interfaz.
- `src/app.js`: pantalla, cronómetro, gráfica y archivos.
- `src/estado.js`: estado de la prueba y limpieza de copias dañadas.
- `src/ejemplo.js`: prueba inventada (T = 180 m²/día).
- `src/analisis.js`: une lecturas y fórmulas, y redacta resultados y avisos.
- `src/informe.js`: informe en PDF.
- `vendor/`: jsPDF 4.2.1 (licencia MIT), incluido para que funcione sin señal.
- `sw.js`: uso sin conexión.

## Publicar

`.github/workflows/publicar.yml` corre las pruebas en cada pull request y en la rama principal. Con el repositorio público, también publica la app en GitHub Pages. Antes hay que elegir **Settings > Pages > Source: GitHub Actions**.

## Límites

- Supone acuífero confinado, homogéneo y extenso, con caudal constante.
- En pozos anchos (aljibes) avisa del almacenamiento, pero no lo modela.
- Comparada con una sola prueba real; faltan más.
- Pendiente: pozos de observación simultáneos, prueba escalonada, sensor por Bluetooth y sincronización.
