# Cómo publicar las bases y condiciones en euforiax.com.ar (Tiendanube)

Objetivo: que las bases queden en **https://euforiax.com.ar/bases-y-condiciones-efx-night-run/**, que es la URL a la que enlaza el juego (`termsUrl`) y, con `#privacidad`, la política de privacidad (`privacyUrl`) (ver `js/config.js`).

Archivos:
- `legal/tiendanube-pagina.html`: contenido listo para pegar: h2, h3, p, ul, ol, li, hr, strong, em, a y algunos `style=` en línea (recuadro violeta del cupón y aviso legal gris, con los colores de la tienda: violeta #7547E7). Sin `<style>` ni scripts. Si Tiendanube quita los `style=`, el texto se sigue viendo bien, solo sin recuadros.
- `legal/bases-y-condiciones.html`: versión con diseño propio, con la estética de euforiax.com.ar (fondo blanco, tipografía Outfit, header negro con logo, violeta y amarillo). **No sirve para pegar en Tiendanube**, porque su editor elimina `<style>` y los scripts. Sirve de referencia, para imprimir o para alojarla fuera de Tiendanube.

> Lo que dice el Centro de Ayuda de Tiendanube (consultado por buscador; no pude abrir la guía "Reglas para ingresar HTML en las páginas de contenido"): la ruta es **Tienda online > Páginas**, hay un botón **Fuente HTML** en el editor, se bloquean scripts e iframes, y se admiten etiquetas básicas (a, b, br, div, em, h1 a h6) y estilos en línea con `style=`. Los nombres de menús pueden variar un poco según tu plan o la versión del administrador: si algo no coincide, buscá la opción equivalente.
> Fuentes: [Cómo crear una página de contenido](https://ayuda.tiendanube.com/123233-paginas/como-crear-una-pagina-de-contenido), [Reglas para ingresar HTML en las páginas de contenido](https://ayuda.tiendanube.com/es_AR/123233-paginas/reglas-para-ingresar-html-en-las-paginas-de-contenido).

## Antes de empezar
1. Completá los datos entre corchetes en `tiendanube-pagina.html` (buscá `[`): (CUIT, domicilio y email ya están cargados) fecha de inicio, fecha de última actualización, ciudad de los tribunales, plazo de conservación, inscripción en el Registro de Bases de Datos y países/proveedores si hay transferencia internacional.
2. Que el abogado/a de EuforiaX revise el texto (ver `docs/MARCO-LEGAL.md`). Recién entonces borrá el primer párrafo "Borrador para revisión legal".

## Crear la página
1. Entrá a tu administrador de Tiendanube (`https://euforiax.mitiendanube.com/admin` o desde tu cuenta).
2. Andá a **Tienda online > Páginas** y hacé clic en **Crear página**.
3. **Título**: `Bases y condiciones EFX Night Run`. (El título se muestra arriba del contenido; por eso el HTML no trae un título propio.)
4. En el editor, tocá el botón **Fuente HTML** (o `<>`) para pasar a modo código.
5. Abrí `legal/tiendanube-pagina.html`, **copiá todo** y pegalo en el editor en modo HTML. Si querés, no copies la primera línea (el comentario `<!-- ... -->`).
6. Volvé al modo visual y revisá que se vean los títulos, listas y el índice. Probá los enlaces del índice (`#organizador`, etc.).
7. **Dirección (URL / slug)**: en la sección **SEO** o **Editar URL** de la página, ponelo exactamente así: `bases-y-condiciones-efx-night-run`. Tiendanube arma `https://euforiax.com.ar/<slug>/`, que debe quedar `https://euforiax.com.ar/bases-y-condiciones-efx-night-run/`.
   - Si el slug ya existe (por ejemplo una página vieja), Tiendanube le agrega un número: cambiá o borrá la otra página y reintentá.
   - Sugerencia SEO: título SEO "Bases y condiciones EFX Night Run | EuforiaX"; descripción: "Bases y condiciones, cupón EFX15 y privacidad del juego EFX Night Run de EuforiaX." Marcá la página como visible.
8. Guardá y publicá.

## Verificar
1. Abrí `https://euforiax.com.ar/bases-y-condiciones-efx-night-run/` en una ventana privada y en el celular.
2. Confirmá que se vea todo el texto, sin etiquetas sueltas.
3. **Anclas**: probá `https://euforiax.com.ar/bases-y-condiciones-efx-night-run/#privacidad`. Debe saltar a "Datos personales y privacidad". Si Tiendanube eliminó los `id` de los títulos y no salta, el enlace igualmente abre las bases (el juego sigue funcionando); avisanos para ajustar `privacyUrl` o probar otra forma de ancla.
4. Abrí el juego, tocá "bases y condiciones" y "política de privacidad" y verificá que lleven a la página.

## Agregarla al menú del pie de la tienda (footer)
1. **Tienda online > Menús** (o **Diseño > Menús**, según el administrador).
2. Elegí el menú **Contactanos** (es el que tiene "Preguntas Frecuentes", "Como Comprar", "Cambios y devoluciones", etc.).
3. **Agregar ítem** > tipo **Página** > elegí "Bases y condiciones EFX Night Run". Texto del ítem: `Bases y condiciones EFX Night Run` (o solo `Bases y condiciones` si ya hay otras bases; en ese caso conviene dejar el nombre completo).
4. Guardá y revisá el pie de la tienda en el sitio.

## Mantenimiento
- Cada vez que cambie el texto: editá la página, actualizá la **Fecha de última actualización** y, si cambian condiciones, avisalo en el juego.
- Si cambian los textos del sitio y de `legal/bases-y-condiciones.html`, mantené ambos iguales: el contenido de `tiendanube-pagina.html` es el mismo texto sin diseño.
- Mantené guardada una copia del HTML y de la versión vigente (fecha), para poder probar qué bases aceptó cada persona.
- Recordatorio (ver `docs/MARCO-LEGAL.md`): inscribir la base en la AAIP y poner el número de inscripción; y que cada email de marketing lleve link de baja.

## Ojo con el mail
En la página "Política de Cambios y Devoluciones" de la tienda figura `hola.euforia@gmail.com` (sin la x). Las bases usan `hola.euforiax@gmail.com`. Conviene que sea el mismo en todo el sitio.
