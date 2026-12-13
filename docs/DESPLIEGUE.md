# Despliegue de EFX Night Run

Requisitos: Node 22+ (por `node:sqlite`). No hay dependencias que instalar.

    NODE_ENV=production PORT=4180 node server/server.cjs

## Variables de entorno

- `PORT` / `HOST`: puerto y dirección (por defecto 4180).
- `VS_DATA_DIR`: carpeta de la base (por defecto `data/`). Persistirla entre despliegues.
- `VS_COUPON_CODE`: código del cupón (por defecto `EFX15`).
- `VS_TRUST_PROXY` y `VS_CLIENT_IP_HEADER`: si va detrás de un proxy/CDN, para el rate limit por IP.
- `VS_TLS_CERT` / `VS_TLS_KEY`: HTTPS directo (opcional; normalmente lo hace el proxy).
- `VS_FRAME_ANCESTORS`: sitios que pueden embeber el juego en un iframe.
- `NODE_ENV=production`: oculta `dev/` y endurece el servidor.

## Datos y mantenimiento

- Base: `data/efx-night-run.db` (leads, partidas, auditoría). Contiene datos personales: no exponer ni commitear `data/`.
- Backup: `node server/backup.cjs`.
- Exportar leads a CSV: `node server/export-leads.cjs leads.csv`.
- Tests: `node server/test.cjs`.

## Cupón

EFX15: 15% OFF, compra mínima $50.000, válido hasta el 28/02/2027 en euforiax.com.ar. Solo se entrega si el servidor valida la partida completada (anti-trampa y mayoría de edad 18+ verificada en `/api/lead`). El código debe existir en Tienda Nube.
