# Recursos visuales originales

Cada carpeta contiene únicamente recursos utilizados por la aplicación:

| Carpeta | Contenido | Fuente |
| --- | --- | --- |
| `races/` | 16 retratos de raza | Reglamento, PDF pp. 6–7 |
| `powers/` | 20 marcadores con su valor | Reglamento, PDF p. 7 |
| `artifacts/` | 5 artefactos | Reglamento, PDF p. 8 |
| `places/` | 7 lugares legendarios | Reglamento, PDF p. 8 |
| `branding/` | Logotipo, escena de portada e icono de la app (cabeza del orco de la portada; 512, 192, 180 y 32 px) | Reglamento, PDF p. 1 |
| `icons/` | Estandartes de Alianza y Horda; ficha azul en blanco | Reglamento, PDF p. 4; hoja de ayuda, PDF p. 1 |
| `tokens/` | Fichas especiales de razas y poderes: Objetivos militares, Muros de fuegos fatuos, Torres, Fuertes, Armonía, Campeón, Bestias, Bombas | Reglamento, PDF p. 2 |

`manifest.json` relaciona cada archivo con su página PDF y su referencia interna de imagen (`xref`), o con el rectángulo usado para recortar la portada. Los números de página PDF difieren de los números impresos porque el archivo contiene páginas dobles.

Regenera estas carpetas desde la raíz con `python scripts/extract_content.py`. No se usan imágenes generadas ni imágenes descargadas de otras fuentes. Las vistas de inspección y archivos temporales se guardan en `.tools/extraction/`, fuera de los recursos de distribución.

Ilustraciones: Miguel Coimbra. © Days of Wonder / Blizzard Entertainment, 2020.
