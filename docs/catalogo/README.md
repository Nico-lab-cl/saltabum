# Catálogo en PDF

Fuente del catálogo que se descarga en saltabum.cl/catalogo.pdf (y que Sali envía en el chat).

- `catalogo.html`: el diseño, 8 páginas tamaño carta (portada, promo de verano, un juego o grupo por página, despacho, reservar y contacto).
- `img/`: fotos reales de los juegos, logos, QR, mapa y fondos.
- `fondo.mjs` y `fondo-verano.py`: generan `img/fondo.jpg` y `img/fondo-verano.jpg`. Solo hay que correrlos si cambia el fondo.

Para publicar un cambio:

1. Edita `catalogo.html`. Los precios se escriben a mano: revisa que calcen con `src/design/data.ts`.
2. Corre `node docs/catalogo/exportar.mjs` (usa Edge y escribe `public/catalogo.pdf`).
3. Revisa el PDF, haz commit y push a `main`.
