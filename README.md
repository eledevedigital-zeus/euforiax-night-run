# EFX Night Run

Minijuego 3D web de EuforiaX (euforiax.com.ar, +18). En 60 segundos hay que juntar las letras E, F y X bailando por la noche. Si lo lográs, te llevás el cupón **EFX15** (15% OFF, compra mínima $50.000, válido hasta el 28/02/2027).

Flujo: control de edad (+18) -> datos (nombre, mail, edad, consentimiento único que incluye uso de marketing) -> personaje (4 cuerpos, 5 tonos, 6 estilos, color) -> cómo se juega -> partida -> final con cupón y productos de la tienda.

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

## Legales (bases y condiciones, privacidad, pie del juego)
- `legal/bases-y-condiciones.html` es la versión con diseño propio de las bases. La que se publica es `legal/tiendanube-pagina.html`, pegada como página de Tiendanube en **https://euforiax.com.ar/bases-y-condiciones-efx-night-run/** (pasos en `legal/COMO-PUBLICAR.md`; marco legal en `docs/MARCO-LEGAL.md`). La sección de privacidad tiene `id="privacidad"`; `VS_CONFIG.termsUrl` y `privacyUrl` ya apuntan a esa URL.
- Antes de publicar: completar `[RAZÓN SOCIAL]`, `[CUIT]`, `[DOMICILIO]`, `[EMAIL DE CONTACTO]`, `[CIUDAD]` y `[FECHA]`; confirmar los supuestos marcados en el comentario HTML del archivo (un uso por persona/email, no acumulable, sin canje por dinero); y sacar el aviso «Borrador para revisión legal» cuando el asesor legal lo apruebe.
- El juego muestra un pie legal (Eledeve Digital, © 2026, Ley 11.723, Bases y condiciones, Privacidad) en las pantallas de menú (edad, datos, personaje, cómo se juega, final).
- Consentimiento: hay una sola casilla obligatoria (bases + privacidad, incluye uso de los datos para novedades, promociones y ofertas). Se eliminó el opt-in opcional; el lead se guarda con `marketingOptIn = true` (columna «acepta_novedades» = si en el CSV). Cada mail o notificación de marketing debe llevar link de baja.
