# SmallWoW · Compañero de mesa

Aplicación en español para acompañar una partida física de **Small World of Warcraft**. Sin cuentas ni backend de datos. Las reglas y las ilustraciones proceden de los PDF incluidos en este proyecto.

## Abrir la aplicación

Requiere Node.js 20 o posterior.

```sh
npm start
```

Abre **http://localhost:5173**. No necesitas instalar dependencias para ejecutar la aplicación. El servidor local únicamente entrega archivos estáticos.

1. Crea una **Nueva partida** con 2–5 jugadores y sus colores.
2. Completa las seis filas del **Mercado** con los selectores visuales.
3. Usa **Tomar combinación** o asigna las razas manualmente en **Jugadores**.
4. Añade los artefactos y lugares revelados en **En juego** y elige sus controladores.
5. Toca cualquier entidad para consultar su ficha. **Reglas** y la búsqueda global también encuentran términos en inglés.

La aplicación comienza con una mesa vacía. No inventa el orden del mazo, posiciones, puntuaciones ni fichas sobre el tablero. Las monedas sobre el mercado se registran; las monedas personales se manejan en la mesa.

## Guardado y copias

- Cada cambio se guarda en `localStorage`, con la clave `smallwow.game.v1`.
- Recargar o cerrar la pestaña conserva la partida dentro del mismo navegador y origen. `localhost` y `127.0.0.1`, por ejemplo, tienen almacenamientos distintos.
- **Gestionar partida → Exportar partida** descarga una copia JSON. **Importar partida** acepta un archivo o texto, valida sus datos y muestra una revisión antes de reemplazar la mesa.
- **Reiniciar partida** conserva nombres y colores; **Nueva partida** permite elegirlos otra vez.
- Los cambios pueden deshacerse desde el aviso inmediato. El historial de deshacer es de un paso y no se conserva al recargar.
- Si un navegador impide guardar, se muestra un aviso para exportar. Los datos guardados que no se puedan leer se conservan para su recuperación.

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
  styles.css             Diseño adaptable a móvil y escritorio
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

Los archivos estáticos nunca se copian dentro del estado guardado. El Declive reemplaza a la raza anterior y solo conserva los poderes marcados explícitamente como persistentes: **Acuartelados** y **De los pantanos**. Las excepciones de raza se explican en su ficha; las Bombas de los Goblins se señalan como un efecto al entrar en Declive.

## Comprobaciones

```sh
npm ci
npm test
npm run test:e2e
npm run format:check
npm run build
```

Las pruebas de navegador usan Chrome instalado en el equipo. Se ejecutan con viewport de escritorio y emulación móvil de Chromium; no equivalen a pruebas en un iPhone físico. La aplicación no necesita estas dependencias para funcionar.

`npm run build` genera `dist/`, listo para un alojamiento estático en la raíz de un dominio. No hay llamadas a servicios externos. Se requiere servir por HTTP; abrir `index.html` directamente con `file://` no carga los módulos y datos JSON correctamente.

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
