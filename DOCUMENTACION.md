# Documentación de Bombeo en vivo

App de campo para pruebas de bombeo en pozos de agua. Cronometra las lecturas, dibuja el abatimiento mientras la bomba está encendida, calcula la transmisividad y avisa cuando algo no cuadra.

Este documento explica cómo se usa, qué calcula cada parte y dónde está en el código. El `README.md` solo trae el arranque rápido.

## Contenido

1. [Uso en campo](#1-uso-en-campo)
2. [Qué calcula y cómo](#2-qué-calcula-y-cómo)
3. [Avisos y qué significan](#3-avisos-y-qué-significan)
4. [Guardado de datos](#4-guardado-de-datos)
5. [Funciones del teléfono](#5-funciones-del-teléfono)
6. [Código](#6-código)
7. [Pruebas](#7-pruebas)
8. [Límites y pendientes](#8-límites-y-pendientes)
9. [Referencias](#9-referencias)

## 1. Uso en campo

1. **Nueva prueba.** Escribe el nombre del pozo y, si los tienes, el diámetro y la profundidad de la bomba.
2. **Minuto 0.** Mide el nivel estático antes de encender y guárdalo.
3. **Encendí la bomba.** Empieza el cronómetro. La app pita y vibra cuando toca cada lectura del horario.
4. **Lecturas.** Escribe el nivel y, cuando lo midas, el caudal. Si dejas el minuto vacío, toma la hora actual.
5. **Apagué la bomba.** Empieza la recuperación, con su propio horario contado desde el apagado. El minuto 0 es el nivel al apagar.
6. **Terminar prueba.** Descarga o comparte el informe y guarda una copia.

Mientras tanto, la gráfica y los resultados se actualizan con cada lectura.

### Las dos gráficas

| Vista | Qué muestra | Para qué sirve |
|---|---|---|
| **Semilog** | Abatimiento contra el logaritmo del tiempo, con la recta de ajuste. | Ver el tramo recto y leer la transmisividad. |
| **Derivada** | Abatimiento (círculos) y su derivada (rombos), en escala log-log. | Saber qué tramo es válido para el cálculo y qué pasa antes y después. |

En las dos, las barras verticales marcan el tramo que entra al cálculo. Si no las mueves, la app las pone sola y siguen a las lecturas nuevas. Si arrastras una, queda fija; al llevarla al extremo vuelve a ser automática.

En la vista Semilog puede aparecer una **línea punteada**: es la curva teórica del modelo (ver [2.6](#26-curva-del-modelo)).

### Prueba escalonada

En «Prueba escalonada» se escribe un escalón por línea: caudal en L/s y nivel al final del escalón, en m. Sirve pegar desde Excel. El abatimiento se mide desde el nivel estático del minuto 0. Hacen falta al menos 3 escalones, todos de la misma duración.

## 2. Qué calcula y cómo

Unidades internas: metros, minutos, caudal en L/s y transmisividad en m²/día. Todas las fórmulas están en `src/calculo.js`, sin nada de interfaz.

### 2.1 Transmisividad

| Fase | Método | Fórmula |
|---|---|---|
| Bombeo | Cooper-Jacob | T = 0,183·Q / Δs, con Δs el cambio de abatimiento por ciclo logarítmico de tiempo. |
| Recuperación | Recuperación de Theis | Lo mismo, con el abatimiento residual contra t/t' (tiempo total sobre tiempo desde el apagado). |

Con pozo de observación (distancia r), Cooper-Jacob también da el almacenamiento: S = 2,2458·T·t₀ / r², donde t₀ es el tiempo en que la recta cruza el abatimiento cero. En el pozo bombeado no se calcula, porque las pérdidas de carga lo falsean.

Funciones: `cooperJacob`, `recuperacion`.

### 2.2 Rango de incertidumbre de T

Junto a T aparece el **rango al 95 %**. Sale del error estándar de la pendiente de la recta y de la t de Student con n − 2 grados de libertad. Se muestra desde 4 lecturas.

Qué dice y qué no:

- Dice cuánto puede moverse T por la dispersión de las lecturas alrededor de la recta.
- No dice nada sobre si el modelo es el correcto. Un tramo mal elegido puede dar un rango estrecho alrededor de un valor equivocado.

Funciones: `recta` (campo `eb`), `t95`, `rangoT`.

### 2.3 Derivada de Bourdet

La derivada es cuánto cambia el abatimiento por cada unidad de logaritmo natural del tiempo. Se calcula con el algoritmo de Bourdet: para cada lectura se toman una vecina a cada lado, separadas al menos 0,5 en ln(t), y se promedian las dos pendientes con peso cruzado. Esa separación suaviza el ruido de las lecturas hechas a mano.

Cómo se lee en la gráfica log-log:

| Forma de la derivada | Qué indica |
|---|---|
| Sube pegada al abatimiento, con pendiente 1 | El agua sale de la guardada en el pozo. |
| Joroba antes de aplanarse | Final del efecto del pozo. |
| **Plana** | **Flujo radial: aquí vale Cooper-Jacob.** |
| Sube después del tramo plano | Barrera, acuífero limitado o cambio de caudal. |
| Cae después del tramo plano | Recarga, goteo desde otra capa o baja de caudal. |

En el tramo plano, la derivada vale Δs / 2,303.

**Tramo automático.** La app busca el tramo más largo donde la derivada se mantiene a ±30 % de su mediana, con al menos 4 puntos y medio ciclo logarítmico. Ese tramo pasa a ser el de cálculo. Si todavía no hay un tramo así (al principio de la prueba), usa la regla anterior: desde el minuto 10, o un tercio de la duración, hasta el final.

**Diagnóstico.** Con el tramo plano como referencia, se compara la mediana de la derivada antes y después: más de 1,3 veces antes es efecto del pozo; más de 1,5 veces después es barrera; menos de 0,6 es recarga.

En recuperación la derivada se dibuja, pero el tramo automático y el diagnóstico solo se aplican al bombeo.

Funciones: `derivada`, `tramoRadial`, `regimen`, `tramo`.

### 2.4 Caudal variable

Si hay al menos dos lecturas de caudal y alguna se aparta más de 5 % del caudal de la prueba, cada abatimiento se corrige antes del cálculo:

s corregido = s medido · Q / Qᵢ

Q es el caudal de la prueba (el del campo «Caudal» o, si está vacío, el promedio de las lecturas). Qᵢ es el caudal de la última lectura que lo trae.

La corrección es válida cuando el caudal cambia despacio. No reemplaza un análisis de caudal variable por superposición. La gráfica muestra los valores corregidos y lo dice debajo; la tabla y el informe conservan los medidos.

Funciones: `caudalEn` y `analizar` en `src/analisis.js` (cada punto lleva `s`, corregido, y `sr`, medido).

### 2.5 Pozos anchos (aljibes)

Al principio, parte del agua bombeada no viene del acuífero sino de la que estaba dentro del pozo. Con el diámetro del pozo, la app lo mide de dos formas y usa la más exigente:

| Criterio | Cálculo | Cuándo deja de influir |
|---|---|---|
| Por volúmenes | Agua que salió del pozo (π·rc²·s) entre agua bombeada (Q·t). | Cuando esa parte baja de 5 %. |
| Por teoría | Tiempo crítico de Papadopulos-Cooper. | t > 25·rc² / T. |

El resultado «Del agua bombeada salió del propio pozo» muestra la proporción a la última lectura. Si el tramo de cálculo empieza antes de que el efecto termine, la app avisa que la transmisividad es solo orientativa.

El criterio por volúmenes es más conservador que el teórico: es acumulado y además cuenta el abatimiento por pérdidas en el pozo.

Funciones: `fraccionAlmacenada`, `finAlmacenamiento`, `tiempoAlmacenamiento`.

### 2.6 Curva del modelo

La línea punteada de la vista Semilog (y del informe) es la curva teórica con la transmisividad calculada:

- **Pozo de observación:** curva de Theis con T y S.
- **Pozo bombeado con diámetro:** curva de Papadopulos-Cooper, que incluye el agua guardada en el pozo.

Si las lecturas siguen la curva, el modelo explica la prueba. Si se separan al principio pero coinciden al final, el tramo recto está bien elegido y la diferencia inicial es otro efecto.

La curva de Papadopulos-Cooper se calcula con la solución en el espacio de Laplace y la inversión numérica de Stehfest (10 términos). Se ancla a la recta de Cooper-Jacob: a tiempos largos llega exactamente a ella. Así no hace falta conocer S ni el radio efectivo, que en el pozo bombeado no se pueden separar de las pérdidas de carga.

Funciones: `abatimientoTheis`, `abatimientoPozo`, `besselK`.

### 2.7 Prueba escalonada (Hantush-Bierschenk)

Se ajusta una recta a s/Q contra Q:

s = B·Q + C·Q²

| Resultado | Significado |
|---|---|
| B, m por L/s | Pérdida en el acuífero. |
| C, m por (L/s)² | Pérdida en el pozo: rejilla, filtro y entrada a la bomba. |
| Eficiencia | B·Q / (B·Q + C·Q²). Baja al subir el caudal. |

La eficiencia se informa al caudal de la prueba y para cada escalón. Por debajo de 60 % la app avisa.

La app usa el abatimiento total al final de cada escalón, que es la forma simple del método. Funciona cuando todos los escalones duran lo mismo. El método completo usa los incrementos de abatimiento de cada escalón extrapolados a un tiempo fijo; eso no está implementado.

Funciones: `escalonada`; `analizarEscalonada` en `src/analisis.js`.

### 2.8 Lecturas raras

Una lectura es sospechosa si se sale de la línea entre sus dos vecinas (en log t) más que el umbral. El umbral es el mayor entre 6 veces el desvío mediano de las lecturas de la prueba y un piso. El piso es el 10 % del abatimiento total, entre 3 y 50 cm; así se detecta un error pequeño en un pozo que abate poco, sin marcar lecturas válidas en uno que abate mucho.

Las lecturas sospechosas se marcan en rojo y no entran al cálculo. Función: `sospechosas`.

### 2.9 Otros cálculos

| Cálculo | Detalle |
|---|---|
| T con todas las lecturas | Línea de tendencia de todas las lecturas usadas, como en la planilla de Excel. Sirve para comparar: si la curva se aplana al final, da una T mayor que la del tramo radial. |
| Radio de influencia | √(2,2458·T·t/S), con t en días. Solo con pozo de observación. |
| Aforo | Promedio de volumen / tiempo de cada llenado. |
| Capacidad específica | Q / s a la última lectura. |
| Conductividad hidráulica | T / b, si se escribe el espesor saturado. |
| Acuífero libre | Corrección de Jacob, s − s²/2b, cuando el abatimiento pasa del 10 % del espesor. |
| Estabilización | El nivel deja de bajar (1 cm de tolerancia, medio ciclo logarítmico). El tramo de cálculo termina ahí. |
| Nivel y bomba | Avisa a menos de 2 m de la bomba y proyecta cuándo llegaría. |

### 2.10 Pozos de observación

Cada prueba tiene el pozo bombeado y hasta 10 de observación. Cada uno guarda su distancia, su nivel estático, sus lecturas y su tramo de cálculo; el caudal y la duración son los del bombeado. `vistaPozo`, en `src/analisis.js`, presenta un pozo como si fuera la prueba completa, así que se analiza con las mismas funciones. Si el nivel baja menos de 2 cm en toda la prueba, avisa que el bombeo no llegó a ese pozo.

## 3. Avisos y qué significan

Los avisos en rojo piden hacer algo ahora. Los demás son notas.

| Aviso | Qué hacer |
|---|---|
| «No pude guardar en este teléfono» | Descarga una copia ya. El navegador no dejó guardar (memoria llena o modo privado). |
| «Este teléfono no deja mantener la pantalla encendida» | Desactiva el bloqueo automático del teléfono. Con la pantalla apagada no suenan las alarmas. |
| «El nivel está X m más profundo que sus vecinos» | Repite la medida o corrígela. |
| «El caudal se apartó más de 5 %» | Ajusta la válvula. El cálculo ya corrigió esos abatimientos. |
| «El agua guardada en el pozo influye hasta…» | Toma T como orientativa o mueve la barra izquierda después de ese tiempo. |
| «El nivel está a X m de la bomba» | Riesgo de trabajar en seco. |
| «El tramo que elegiste se sale de donde la derivada es plana» | Abre la vista Derivada y ajusta las barras. |

## 4. Guardado de datos

Todo queda en el teléfono. No hay servidor ni cuenta.

| Dónde | Qué guarda | Cuándo |
|---|---|---|
| `localStorage` (`bombeo1`) | La prueba abierta. | En cada cambio. |
| `localStorage` (`bombeo1-anterior`) | La prueba que estaba antes de «Nueva prueba». | Al cambiar de prueba. |
| IndexedDB (`bombeo` / `pruebas`) | **Historial:** todas las pruebas con datos. | Menos de un segundo después de cada cambio, y al salir de la app. |
| Archivo `.json` | Copia completa de una prueba. | Con «Descargar copia». |

El historial está en «Pruebas guardadas en este teléfono», dentro de «Guardar». Desde ahí se abre o se borra una prueba; borrar pide tocar dos veces. La prueba de ejemplo no se guarda mientras no se edite.

Al encender la bomba, la app pide al navegador almacenamiento persistente (`navigator.storage.persist()`), para que no borre los datos si falta espacio. El navegador puede negarlo sin avisar.

**El navegador puede borrar los datos** si se desinstala la app, se limpian los datos del sitio o, en iPhone sin instalar la app en la pantalla de inicio, tras varios días sin usarla. Por eso conviene descargar la copia al terminar.

### Estructura de una prueba

```js
{
  id: 'm4x…',            // identifica la prueba en el historial
  p: { nombre, lugar, n0, q, bomba, tb, d, b, r,          // datos de la prueba (texto)
       cliente, fecha, coord, prof, equipo, resp, obs,    // datos del informe
       afv, aft,                                          // aforo: litros y tiempos de llenado
       esc },                                             // escalones: «caudal nivel» por línea
  L: [{ f: 'b' | 'r', t, n, q, off }],  // lecturas: fase, minuto, nivel, caudal, excluida
  pozos: [{ nombre, r, n0, L, win }],   // pozos de observación
  fase: 'b' | 'r',       // fase que se está viendo
  win: { b: [izq, der], r: [izq, der] },  // barras fijas; null = automática
  t0, t1,                // hora de encendido y de apagado (ms)
  listo                  // prueba terminada
}
```

`normalizar`, en `src/estado.js`, limpia cualquier copia antes de usarla: una copia dañada nunca bloquea la app.

## 5. Funciones del teléfono

| Función | Cómo se usa | Si el teléfono no la tiene |
|---|---|---|
| Pantalla encendida (Wake Lock) | Sola, al encender la bomba. | Aviso en rojo. |
| Alarma | Pitido y vibración a la hora de cada lectura. | Solo suena con la app a la vista. |
| Compartir informe | Botón «Compartir informe»: WhatsApp, correo, etc. | El botón no aparece; queda «Informe PDF». |
| Ubicación | «Usar mi ubicación», en «Datos para el informe». Guarda latitud, longitud y precisión. | El botón no aparece. |
| Sin señal | La app completa queda guardada tras la primera visita con HTTPS. | — |
| Instalar | Menú del navegador, «Agregar a pantalla de inicio». | — |

Los íconos de instalación están en `iconos/` (180, 192 y 512 px), generados desde `icono.svg`. Si cambia el SVG hay que volver a generarlos.

## 6. Código

Sin compilación ni dependencias de ejecución, salvo jsPDF, que va incluido en `vendor/`.

| Archivo | Qué hace |
|---|---|
| `src/calculo.js` | Fórmulas. Sin interfaz ni estado. |
| `src/analisis.js` | Une lecturas y fórmulas; redacta resultados y avisos. |
| `src/app.js` | Pantalla, cronómetro, gráficas, archivos, historial. |
| `src/estado.js` | Estado de una prueba y limpieza de copias. |
| `src/historial.js` | Historial en IndexedDB. |
| `src/informe.js` | Informe en PDF. |
| `src/ejemplo.js` | Prueba inventada (T = 180 m²/día). |
| `sw.js` | Uso sin conexión. |

El flujo es siempre el mismo: `analizar(E, fase)` devuelve los puntos, el tramo, la recta, la derivada y el modelo; `evaluar(E, A)` devuelve cifras, alertas, notas y los textos del informe. La pantalla y el PDF usan esas dos funciones, así que siempre dicen lo mismo.

**Al agregar un archivo a `src/`**, hay que sumarlo a `ARCHIVOS` en `sw.js`; si no, no funciona sin señal. Una prueba verifica que todo lo listado exista. Si es una carpeta nueva, también va en el `cp` de `.github/workflows/publicar.yml`.

## 7. Pruebas

```bash
npm test
```

Son 33 pruebas con el corredor de Node, sin dependencias. Cubren las fórmulas contra valores de tabla, el análisis completo con la prueba de ejemplo, el informe PDF y los archivos que se guardan sin señal.

La pantalla no tiene pruebas automáticas. Esta versión se revisó a mano en Chrome de escritorio con tamaño de celular: las dos gráficas, una prueba en vivo, el historial, el aviso de guardado fallido y el informe.

## 8. Límites y pendientes

**Supuestos de los métodos**

- Acuífero confinado, homogéneo y extenso. Para acuífero libre solo está la corrección de Jacob.
- Los resultados son preliminares. El caudal de explotación debe definirlo un profesional.
- Comparada con una sola prueba real; faltan más.

**Sin verificar en un teléfono real**

- Pantalla encendida en iPhone con la app instalada. En versiones de iOS anteriores a 18.4 fallaba.
- «Compartir informe» y «Usar mi ubicación» en Android y iPhone.
- Que iPhone use el ícono PNG al instalar.

**Pendiente**

- Hardware: sensor de nivel por Bluetooth e importación de archivos de sensores. Se dejó para después. Web Bluetooth solo funciona en navegadores basados en Chromium, no en Safari de iPhone.
- Análisis distancia-abatimiento con varios pozos de observación.
- Prueba escalonada con incrementos por escalón (método completo).
- Caudal variable por superposición.
- Tramo automático y diagnóstico por derivada en la recuperación.
- Sincronización entre equipos.
- Revisar los requisitos de la autoridad ambiental de cada región (duración mínima, recuperación) antes de adaptar el informe a un trámite de concesión.

## 9. Referencias

- Renard, Glenz y Mejías (2009). *Understanding diagnostic plots for well-test interpretation*. Hydrogeology Journal 17. [Texto](https://libra.unine.ch/bitstreams/270f3385-2558-4462-ac6f-588f660f275f/download)
- Bourdet, Ayoub y Pirard (1989). *Use of pressure derivative in well-test interpretation*. Algoritmo de la derivada. Resumen en [PetroWiki: Diagnostic plots](https://petrowiki.spe.org/Diagnostic_plots).
- Papadopulos y Cooper (1967). *Drawdown in a well of large diameter*. Resumen en [LANL: soluciones analíticas](https://wells.lanl.gov/confined.html).
- Criterio de volumen almacenado contra volumen bombeado: [Revista Geológica de América Central, UCR](https://archivo.revistas.ucr.ac.cr/index.php/geologica/article/download/7807/7454/10591).
- Hantush (1964) y Bierschenk (1963), prueba escalonada. Resumen en [Wikipedia: Well test](https://en.wikipedia.org/wiki/Well_test).
- Kruseman y de Ridder (1994). *Analysis and Evaluation of Pumping Test Data*. Referencia general de los métodos.
- Stehfest (1970). *Numerical inversion of Laplace transforms*.
- [caniuse: Screen Wake Lock](https://caniuse.com/wake-lock) y [MDN: cuotas y borrado de almacenamiento](https://developer.mozilla.org/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria).
