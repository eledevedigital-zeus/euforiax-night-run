# EFX Night Run

Minijuego 3D web de EuforiaX (euforiax.com.ar, +18). En 60 segundos hay que juntar las letras E, F y X bailando por la noche. Si lo lográs, te llevás el cupón **EFX15** (15% OFF, compra mínima $50.000, válido hasta el 28/02/2027).

Flujo: control de edad (+18) -> datos (nombre, mail, edad, consentimiento) -> personaje (4 cuerpos, 5 tonos, 6 estilos, color) -> cómo se juega -> partida -> final con cupón y productos de la tienda.

## Cómo correrlo

Requiere Node 22 o superior (usa `node:sqlite`, sin dependencias).

    node server/server.cjs        # http://localhost:4180
    node server/test.cjs          # tests del servidor (debe decir OK)

Sin build: scripts clásicos con globals `window.VS_*`, Three.js incluido en `vendor/`.

## Datos que se guardan

SQLite en `data/efx-night-run.db`: leads (nombre, mail, edad, consentimiento, opt-in, personaje elegido, mejor puntaje, partidas, cupón mostrado), partidas y un registro de auditoría. Se exportan con `node server/export-leads.cjs [archivo.csv]`. No hay panel de admin.

## Configuración

`js/config.js` define cupón, estilos, personajes y productos (completar `img` de cada producto con la URL de la foto). Variable `VS_COUPON_CODE` para cambiar el código del cupón en el servidor. Más detalle en `docs/DESPLIEGUE.md` y el contrato técnico en `docs/SPEC-EFX.md`.
