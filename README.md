# SmallWoW · Compañero de mesa

Aplicación en español para acompañar una partida física de **Small World of Warcraft**. Sin cuentas ni backend de datos. Las reglas y las ilustraciones proceden de los PDF incluidos en este proyecto.

## Abrir la aplicación

Requiere Node.js 20 o posterior.

```sh
npm start
```

Abre **http://localhost:5173**. No necesitas instalar dependencias para ejecutar la aplicación. El servidor local únicamente entrega archivos estáticos.

La aplicación tiene tres secciones:

- **Mesa**: la partida en curso.
  1. Crea una **Nueva partida**: número de jugadores (2–5), nombres opcionales en orden de turno (se reordenan arrastrando) y cómo se reparte el mercado: **Con las losetas** (robas de las pilas y anotas qué pareja sale) o **Lo reparte la app** (la app baraja y te dice qué pareja poner en la columna).
  2. En **Mercado**, marca **Elegida** la pareja que toma un jugador. La app sabe a quién va según las reglas (primera ronda, quien entró en Declive) y solo pregunta cuando hay varias opciones; las filas inferiores suben y, con las losetas, se pide la pareja nueva.
  3. En **En juego**, cada raza activa puede **Entrar en Declive** y una raza en Declive que pierde su última ficha se marca con **Se extinguió**. Con nombres, se agrupa por jugador; sin nombres, en activas y en Declive.
  4. En **Artefactos y lugares**, añade los que se revelan (uno por tablero).
  5. Las herramientas de la Mesa (en móvil, bajo **⋯**) son **Historial**, **Compartir mesa** y **Configuración**.
- **Turno**: el resumen del turno de la hoja de ayuda; cada punto abre su texto original.
- **Enciclopedia**: razas, poderes, artefactos, lugares, terrenos y símbolos del mapa, con búsqueda (también por su nombre en inglés) y los temas del reglamento.

Toca cualquier raza, poder, artefacto o lugar para consultar su ficha. La aplicación no inventa posiciones, puntuaciones, monedas ni fichas sobre el tablero: solo lleva lo que se consulta durante la partida.

En el móvil puede instalarse desde el navegador (**Añadir a pantalla de inicio**): se abre a pantalla completa, con su icono, y funciona sin conexión. Mientras haya una partida en la mesa, la pantalla no se apaga sola.

## Guardado, historial y enlaces

- La mesa es la configuración más la lista de cambios hechos (cada pareja elegida, cada Declive, cada artefacto revelado…). Todo lo que se ve se calcula repitiendo esa lista.
- Cada cambio se guarda en `localStorage`, con la clave `smallwow.table.v1`. Recargar o cerrar la pestaña conserva la partida en el mismo navegador y origen (`localhost` y `127.0.0.1`, por ejemplo, guardan por separado). Otras pestañas abiertas se actualizan solas.
- **Historial** muestra cada cambio en lenguaje de mesa. **Deshacer** en una fila vuelve hasta ese punto (deshace también los posteriores, que pueden depender de él); **Recuperar** trae de vuelta lo deshecho hasta el siguiente cambio.
- Empezar una nueva partida, guardar nombres o abrir una mesa compartida se puede deshacer desde su aviso. El número de jugadores se fija al elegir la primera pareja, y el modo de mercado al crear la partida.
- **Compartir mesa** genera un QR y un enlace con la configuración y el historial completo (el historial va empaquetado en bits). Al abrirlo en otro dispositivo:
  - si no tiene mesa o va por detrás, se pone al día solo;
  - si ya está al día o va por delante, conserva su progreso;
  - si es otra mesa o los historiales difieren, pregunta antes de reemplazar nada.
- Los enlaces y mesas guardadas de versiones anteriores siguen abriéndose: se convierten en un historial.
- Si el navegador impide guardar, se avisa y la mesa se conserva mientras la pestaña siga abierta. Una mesa guardada que no se pueda leer se conserva hasta el siguiente cambio.

## Organización

```text
src/
  main.js                Arranque, secciones (#mesa, #turno, #enciclopedia) y despacho de data-action
  lib/                   Ayudantes puros: HTML (esc, sheet, tabBar), DOM, texto, iconos
  ui/                    Componentes genéricos: diálogo, buscador, scroll, avisos
  game/                  Contenido del juego usado por todas las secciones: símbolos y facciones
  features/
    consult/             Consulta de reglas desde cualquier sección (vistas, piezas, acciones)
    table/               La Mesa
      model/             Mesa como historial de cambios, enlaces, versiones antiguas, catálogo
      views.js           Pantalla: mercado, en juego, artefactos y lugares, herramientas
      sheets.js          Diálogos: pareja, ¿quién la elige?, historial
      forms.js           Nueva partida y configuración
      controller.js      Acciones y formularios de la Mesa
      store.js           Guardado y sincronización entre pestañas
      share.js           QR y enlaces compartidos
    turn/                Resumen del turno
    encyclopedia/        Enciclopedia
  vendor/                qrcode-generator, SortableJS
  data/
    entities.json        Razas, poderes, artefactos, lugares, terrenos y símbolos
    rules.json           Temas generales y relaciones entre reglas
    aid.json             Hoja de ayuda: turno y tablero
  styles/                Variables (tokens.css), base, marco de la app y piezas comunes
assets/
  races/                 16 ilustraciones de raza
  powers/                20 marcadores de poder
  artifacts/             5 artefactos
  places/                7 lugares legendarios
  branding/              Recortes de la portada
  manifest.json          PDF, página e identificador de cada imagen original
scripts/
  extract_content.py     Extracción reproducible de datos e ilustraciones
  build.mjs              Generación de la distribución estática
tests/
  *.test.mjs             Unitarias (node:test): mesa, contenido, símbolos, HTML
  browser/               Flujos reales en escritorio y móvil (Playwright)
```

Cada feature exporta sus acciones por nombre (`data-action`) y `main.js` solo las combina. Una acción nueva se agrega a su feature; no requiere ampliar una cadena central de `if / else if`.

La mesa guarda solo identificadores; textos e imágenes salen siempre de `src/data/` y `assets/`. El número de cada pieza en los enlaces está en `features/table/model/catalog.js`: nunca se reordena, las piezas nuevas van al final. Una pareja en Declive conserva su raza y su poder; un **!** marca las que aún tienen efecto en Declive, y su ficha explica cuál.

## Comprobaciones

```sh
npm ci
npm test
npm run test:e2e
npm run format:check
npm run build
```

Las pruebas de navegador usan Chrome instalado en el equipo. Se ejecutan con viewport de escritorio y emulación móvil de Chromium; no equivalen a pruebas en un iPhone físico. La aplicación no necesita estas dependencias para funcionar.

`npm run build` genera `dist/`, listo para un alojamiento estático; `BASE_PATH` fija la ruta base (por ejemplo `/smallwow/` en GitHub Pages, que el flujo `deploy.yml` publica en cada push a `master`). Un service worker (`sw.js`) guarda la aplicación y sus imágenes la primera vez que se abre, así funciona sin conexión; el build le añade la lista de archivos y un hash de su contenido, y cada despliegue se usa desde la carga siguiente. En `localhost` no se registra, para que la recarga en vivo muestre siempre los archivos editados. No hay llamadas a servicios externos. Se requiere servir por HTTP; abrir `index.html` directamente con `file://` no carga los módulos y datos JSON correctamente.

## Fuentes y extracción

Los PDF originales se conservan sin cambios:

- `sb_rules_es.pdf`: reglamento y apéndice. Sus páginas PDF contienen dobles páginas impresas; las fichas indican ambas referencias.
- `sb_helper_es.pdf`: hoja de ayuda en español, usada para cotejar el contenido.

Para regenerar los recursos, instala **PyMuPDF** y **Pillow**, y ejecuta:

```sh
python scripts/extract_content.py
npm run format
```

Las imágenes se extraen conservando la transparencia original. El manifiesto registra su procedencia. Los resúmenes se redactaron para consulta rápida; el texto original completo y su enlace al PDF están disponibles en cada ficha. Los valores se tomaron de los marcadores: por ejemplo, **Orcos (6) + Forestales (4) = 10 fichas**.

Reglas e ilustraciones © Days of Wonder / Blizzard Entertainment, 2020. Ilustraciones de Miguel Coimbra. La inclusión de los PDF y sus imágenes no concede una licencia para redistribuirlos.
