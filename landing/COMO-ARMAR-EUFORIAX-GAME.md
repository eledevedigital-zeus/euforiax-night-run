# Cómo armar euforiax.com.ar/euforiax-game/ con Tailform

Flujo: el cliente entra a **euforiax.com.ar/euforiax-game/** → completa el formulario de Tailform → Tailform lo redirige al juego en GitHub Pages con `?via=efx` → el juego pide confirmar +18 y pasa directo a elegir personaje.
El juego **no recibe ni guarda datos personales**: quedan en Tailform (panel de leads, exportable) dentro de la tienda.

## 1. Crear el formulario en Tailform
Admin de Tiendanube → **Mis aplicaciones → Tailform** → **Crear formulario** (plantilla en blanco o "Contacto"). Nombre interno: `EFX Night Run`.

Campos (todos obligatorios):
| # | Tipo | Etiqueta | Notas |
|---|------|----------|-------|
| 1 | Texto | Nombre y apellido | |
| 2 | Email | Email | |
| 3 | Número | Edad | mínimo 18 si Tailform permite validar; si no, dejarlo en número |
| 4 | Casilla (checkbox) | Soy mayor de 18 años y acepto las bases y condiciones y la política de privacidad de EuforiaX, que incluyen el uso de mis datos para recibir novedades y promociones (puedo darme de baja cuando quiera). | obligatoria. Si deja poner link en la etiqueta: https://euforiax.com.ar/bases-y-condiciones-efx-night-run/ |

Botón: **Jugar ahora 🔥**

Estilo (para que combine con la tienda): fuente Outfit, botón amarillo **#FFD300** con texto negro, acentos violeta **#7547E7**, fondo blanco, bordes redondeados.

## 2. Qué pasa al enviar (lo más importante)
Buscá en la configuración del formulario la opción de **acción al enviar / después del envío / redirección / página de agradecimiento**:
- **Si permite redirigir a una URL**: poné exactamente
  `https://juego.euforiax.com.ar/?via=efx`
- **Si solo permite un mensaje de agradecimiento**: escribí "¡Listo! Ya podés jugar 👉" y agregá un botón o link a esa misma URL (con `?via=efx`).
- Si no hay ninguna de las dos, avisame y lo resolvemos de otra forma.

> El juego está publicado en Vercel (proyecto `efx-night-run`, equipo `euforiax-game`) con el dominio juego.euforiax.com.ar. Las direcciones .vercel.app piden iniciar sesión en Vercel (solo el equipo); el público entra por juego.euforiax.com.ar.

## 3. Crear la página en la tienda
1. **Tienda online → Páginas → Crear página**. Título: `EFX Night Run`.
2. Botón **<>** (Fuente HTML) → pegá el contenido de `euforiax-game-pagina.html` → guardar.
3. URL / SEO: slug **`euforiax-game`** → queda `https://euforiax.com.ar/euforiax-game/`.
4. Insertá el formulario de Tailform en esa página, en el lugar del comentario «ACÁ VA EL FORMULARIO». En Tailform: **Publicar → Incrustado → elegir la página "EFX Night Run"** (o el modo que ofrezca; si da un código, probá pegarlo en la Fuente HTML, aunque Tiendanube suele borrar scripts: en ese caso usá la opción de la app para mostrarlo en una página).

## 4. Probar
1. Abrí `https://euforiax.com.ar/euforiax-game/` en el celular, completá con datos de prueba y enviá.
2. Tiene que abrirse el juego, pedir +18 y pasar directo a "Armá tu personaje" (sin pantalla de registro).
3. Revisá que el lead aparezca en el panel de Tailform.
4. Si abrís el juego directo (sin pasar por el formulario), tiene que mostrar "Registrate para jugar" con un botón que vuelve a euforiax.com.ar/euforiax-game/.

## 5. Después
- Conectá Tailform con tu herramienta de mailing (Mailchimp, MailerLite, etc.) o exportá los leads para tus campañas. Cada mail de marketing tiene que llevar link de baja.
- Agregá la página al menú principal o a un banner del home para que la gente la encuentre.
