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

## UI v2 (consejos, brújula, tutorial)
- Consejos de cuidado: `VS_I18N.tips(lang)` (16, todos del blog; `th` = letra E/F/X con la que salen, `src` = slug). Se muestran en «Cómo se juega», al agarrar cada letra (`pickup`), en `storeVisit` (+100 si `first`) y en la pantalla final. `VS_UI.showTip(i?)` muestra uno a mano.
- HUD: «Próxima: F · 34 m» + flecha (usa `sim.mission.target` y `sim.heading`). Tutorial de 3 pasos la primera vez (`localStorage efx.tutorial`). La pausa tiene sonido y volumen (`VS_Audio`).
- Carrusel: fotos en `assets/productos/<id>.webp`; si una no carga, vuelve a la tarjeta ilustrada. Los productos con `price: null` no muestran precio.
- Paleta: negro, rojo fuego (#e0102a / #b0001c), llama (#ff6a1a) y cromo; el fucsia queda como acento chico.
