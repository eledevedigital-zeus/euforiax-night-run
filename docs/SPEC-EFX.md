# EFX Night Run — especificación v1 (contrato entre módulos)

Juego web 3D de **EuforiaX** (tienda de bienestar sexual, euforiax.com.ar). Base técnica: Vans Spot
(Three.js core, sin build, scripts clásicos, globals `window.VS_*`, Node + SQLite). **Los nombres de los
globals se mantienen `VS_*`** para no romper el motor; la marca visible es EuforiaX.

Público: **solo mayores de 18**. Estética nocturna, neón, sensual y LGBT+ friendly. Provocativo pero
**sin desnudos**: nada de genitales ni pezones descubiertos (pezoneras, lencería, látex, arneses sí).

## Reglas técnicas (heredadas de Vans Spot, no negociables)
- Three.js r15x global `THREE` (solo core: sin GLTFLoader ni addons). Todo modelo es procedural.
- Metros, Y arriba, plano XZ. Rumbo `heading`: adelante = `(sin h, 0, cos h)`; modelos miran a +Z.
- Simulación a paso fijo 1/60 s. 60 fps en celular de gama media, < ~150 draw calls, sombras ≤ 1024.
- Sin dependencias externas en runtime salvo Google Fonts. Textos visibles desde `VS_I18N` (es rioplatense con voseo; en).
- Validar con `node --check archivo.js`. Cada agente toca SOLO sus archivos.

## Dinámica
- La persona deja nombre y apellido, mail y edad (**≥ 18**, bloqueante), acepta bases y privacidad, opt-in opcional.
- Elige **cuerpo** (4 tipos, cualquier género), **tono de piel** (5) y **estilo** (ropa de la tienda, ver abajo).
- Camina/corre por una ciudad de noche con **boliches**. Cada boliche tiene su música (techno/house) que se oye al acercarse.
- **Misión: juntar E → F → X en orden en 60 s.** Cada letra está en la puerta de un boliche; solo la próxima está activa.
- **Al tocar una letra** el personaje queda **bailando en la puerta ~3,5 s** (input bloqueado, cámara orbita), +500 pts, popup «Sentí la libertad de bailar». El reloj NO corre mientras baila la letra.
- **Baile libre:** botones BAILAR 1/2/3 (teclas X/C/Z). Quieto o caminando lento, cada paso de baile completado suma puntos; encadenar sube multiplicador. Cerca de un boliche (< 12 m) los puntos de baile valen ×2.
- Gana si junta EFX antes de que termine el reloj → cupón. Si no, «Jugar de nuevo».

## Cupón y pantalla final (fijo en `js/config.js` → `coupon`)
- Código **EFX15** · 15% OFF · compra mínima **$50.000** · válido hasta el **28/02/2027** · en euforiax.com.ar.
- Ticket con estética EuforiaX: «Copiar código» + «Ir a euforiax.com.ar».
- **Carrusel de productos** (`VS_CONFIG.products`), cada tarjeta enlaza a la ficha con UTM
  `utm_source=efx-night-run&utm_medium=juego&utm_campaign=efx15`. El primero es el producto ligado al estilo elegido.
- Sin cupón (no completó): bloque «Juntá E·F·X a tiempo y ganá 15% OFF» + «Jugar de nuevo» + carrusel igual.
- Botón compartir (Web Share API / WhatsApp).

## Estilos (ropa inspirada en productos reales de la tienda) — `VS_CONFIG.styles`
| id | nombre | se inspira en | productId del carrusel |
|---|---|---|---|
| `fetish` | Fetish | Arnés choker de pecho Afrodita / arnés unisex eco cuero + antifaz | 384068803 |
| `sado` | Sado | Disfraz sado Mordisco (látex negro, tachas, arnés de cintura con esposas) | 384057329 |
| `gatubela` | Gatúbela | Disfraz Catwoman Mordisco (catsuit brillante, orejas de gata, antifaz) | 384069468 |
| `raso` | Raso & puntilla | Antifaz y pezoneras de raso rojo pasión + lencería de puntilla | 384070679 |
| `harness` | Bóxer + arnés | Bóxer + arnés unisex eco cuero (torso al aire) | 384068145 |
| `drag` | Drag Diva | Look drag: plataformas, brillos, peluca voluminosa, guantes largos | — |
Cualquier cuerpo puede usar cualquier estilo. Colores base de cada estilo + 1 acento elegible.

## Archivos y dueños
| Archivo | Global | Dueño |
|---|---|---|
| `js/config.js`, `js/i18n.js`, `js/ui.js`, `js/leads.js`, `js/api.js`, `style.css`, `index.html`, `manifest.json`, `server/*`, `README.md` | `VS_CONFIG`, `VS_I18N`, `VS_UI`, `VS_Leads` | UI (Sonnet) |
| `js/audio.js` | `VS_Audio` | Audio (Sonnet) |
| `js/render/riders.js`, `js/render/camera.js` | `VS_Riders`, `VS_Camera` | Personajes (Fable) |
| `js/render/world.js`, `js/render/fx.js`, `js/render/texturas.js`, `js/render/crowd.js`, `js/levels/efx-night.js`, `js/sim.js`, `js/main.js`, `js/ground.js` | `VS_World`, `VS_LEVELS`, `VS_Sim` | Mundo + juego (Opus) |
Archivos que se borran: `js/render/shoe-*.js` (no hay zapatillas Vans), `js/levels/buenos-aires.js` (reemplazado por `efx-night.js`, puede tomarse de base).

## Nivel `VS_LEVELS['efx-night']` (js/levels/efx-night.js)
Igual formato que Vans (`spawn`, `session`, `playArea`, `surfaces`, `blocks`, `colliders`, `decor`) **sin** rails/ledges/ramps, más:
```js
session: { seconds: 60 },
clubs: [ { id:'club-efx'|'pride-room'|'latex-bar'|'velvet', name:'CLUB EFX', music:'techno'|'house'|'disco'|'deep',
           x, z, rot, w, d, h,              // edificio (sólido)
           door:{ x, z },                   // punto en la vereda frente a la puerta
           palette:{ neon:'#ff2bd6', alt:'#7b2cff' } } ],
pickups: [ { x, y, z, letter:'E'|'F'|'X', clubId } ],   // una por boliche, en la puerta (uno queda sin letra)
landmarks: [], decor: { lamps, trees, billboards, pride:[{x,z,rot,kind:'crosswalk'|'flag'|'mural'}] }
```
Distancia spawn → letras pensada para que una persona promedio complete en ~40–50 s.

## VS_Sim (js/sim.js) — personaje a pie
```js
VS_Sim.create(level, { character }) -> state
VS_Sim.step(state, input, dt)   // input = {steer:-1..1 (+izq), drive:-1..1, jumpHeld, trick1Held (X), trick2Held (C), trick3Held (Z)}
```
`state` que leen render, audio y UI:
```
x,y,z, heading, speed (m/s, caminar ~2.2, correr máx ~6), vy, grounded, moving:bool,
dance: null | { kind:'door'|'free1'|'free2'|'free3', t:0..1, elapsed, clubId|null },
score, combo:{count, multiplier, pending}, timeLeft, done, completed,
letters:'' ('E','EF','EFX'), mission:{ next:'E'|'F'|'X'|null, elapsed, completed },
nearClub: { id, dist } | null,      // boliche más cercano a < 30 m
events: []   // se vacía cada step:
  {type:'pickup', letter, clubId} | {type:'letterNext', letter} | {type:'efx'} (misión cumplida)
  {type:'danceStart', kind} | {type:'danceMove', kind, points, multiplier} | {type:'combo', points, multiplier}
  {type:'jump'} | {type:'land'} | {type:'timeUp'}
```
Puntaje: paso de baile libre completado = 60 (×2 cerca de boliche) × multiplicador de combo (sube 0,25 por paso encadenado < 1,2 s, tope ×4); letra = +500; EFX completo = +1500 + (segundos sobrantes × 25).
Tocar la letra activa: `dance={kind:'door', ...}` durante 3,5 s. El personaje queda fijo en `door` y se gira hacia la calle (de espaldas a la puerta), para que la cámara lo vea bailar con el cartel de neón detrás.

## VS_Riders (js/render/riders.js)
```js
VS_Riders.create(scene, { character }) -> rider
  character = { body:'curvy'|'slim'|'athletic'|'broad', skin:0..4, style:'fetish'|..., accent:'#hex', hair:{style,color} }
rider.update(simState, dt)   // idle, caminar, correr, salto, baile door (coreografía de 3,5 s) y free1/free2/free3 (loops ~1 s)
rider.root, rider.dispose()
VS_Riders.preview(container, character) -> { set(character), dispose() }   // personaje girando/bailando en la pantalla de selección (canvas propio)
VS_Riders.randomCharacter(seed) -> character
```

## VS_Camera (js/render/camera.js)
`VS_Camera.create(camera) -> cam; cam.reset(simState); cam.update(simState, dt)` — tercera persona; durante `dance.kind==='door'` orbita lento al frente del personaje.

## VS_World (js/render/world.js)
`init(canvas)`, `load(level)`, `update(dt, simState)`, `render()`, `showcase(t)`, `setPlayer(rider)` como en Vans.
Noche: cielo azul profundo/violeta, niebla suave, calles mojadas con reflejos de neón, faroles. Boliches con fachada,
cartel de neón con el nombre, puerta iluminada, cola de gente (crowd.js) y luces que laten. **Letras E/F/X**: grandes (~1,6 m),
estilo EuforiaX (neón fucsia/violeta, borde cromado, brillo), flotando y girando en la puerta; la activa brilla y late, las demás translúcidas.
Guiños LGBT+: senda peatonal arcoíris, bandera del orgullo en Pride Room, mural. Pulso de luces de cada boliche sincronizable con `VS_Audio.beat(clubId)` si existe (0..1).

## VS_Audio (js/audio.js)
Misma API que Vans (`init, menu, play(level), pause, update(simState, dt, camHeading), event(ev), setMuted, toggle, muted, setVolume, ui`) + `beat(clubId)->0..1`.
Música ORIGINAL procedural: un tema por boliche (`techno`, `house`, `disco`, `deep`), ~124–128 BPM, mezclados por distancia
(audible a < 30 m, plena en la puerta) + un groove de calle suave de fondo; durante el baile de puerta ese boliche sube.
**Calidad: cálida, no metálica.** Bombo sinusoidal con barrido de tono + click corto, bajos filtrados, pads con sierras desafinadas
por filtro pasa-bajos, hats de ruido filtrado suave (nada de FM/ring-mod estridente), sidechain, reverb por convolución con
IR generada, saturación suave y EQ de master que recorta 2,5–5 kHz.

## Identidad visual EuforiaX
Negro profundo, fucsia neón `#ff2bd6`, violeta `#7b2cff`, rosa suave `#ffd1f3`, cromo. Tipografía display gruesa (Google Font
"Unbounded" o "Archivo Black") + "Inter". Wordmark tipográfico «EUFORIA**X**» hasta tener el logo oficial.

---

# v2 — cambios pedidos tras probar la v1 (esto manda sobre lo de arriba si choca)

Feedback de la dueña: le gustó la v1. Pide personajes mejores y más distintos entre sí, calles y tiendas más lindas,
**más presencia de carteles EuforiaX**, **música techno SOLO cerca de los boliches** (no en toda la ciudad), baile de puerta
un poco más largo y con más estilo, **juego menos oscuro**, una **tienda física EuforiaX** con vidriera llamativa
(productos reales Infarta y una «máquina sexual» funcionando), mejor usabilidad y **mensajes correctos basados en el blog**
(`docs/blog-euforiax.md`), con consejos de cuidado de juguetes.

## Ambientación (Mundo)
- Ya no es noche cerrada: **«hora rosa» / anochecer** — cielo degradé violeta→rosa→durazno en el horizonte, luz ambiente y
  hemisférica bastante más alta, exposición más alta, niebla menos densa. Los neones siguen brillando pero el suelo, fachadas y
  personajes se leen bien. Objetivo: luminancia media de un frame de juego ≈ 2× la de la v1.
- Calles: veredas con baldosas visibles, cordones, canteros con plantas, bancos, paradas de colectivo con publicidad EuforiaX,
  guirnaldas de luces cruzando la calle, banderines EFX en los faroles, charcos con reflejo. Fachadas con más detalle (ventanas
  iluminadas cálidas, toldos, balcones, persianas, graffiti EuforiaX/«AMOR ES AMOR»).
- **Branding EuforiaX en todos lados**: cartel de techo gigante «EUFORIAX» con neón, pantallas LED animadas («EFX15 · 15% OFF»,
  «SENTÍ LA LIBERTAD», «euforiax.com.ar»), logo en las sendas, banners verticales. Al menos 1 cartel EuforiaX visible desde
  cualquier punto del recorrido.

## Tienda física EuforiaX (nuevo, Mundo)
`level.store = { id:'efx-store', name:'EUFORIAX', x, z, rot, w, d, h, window:{x,z}, door:{x,z} }` — en la calle principal,
lado oeste, entre el spawn y la transversal (visible apenas arranca el juego).
- Fachada premium: negro + fucsia + cromo, marquesina con wordmark «EUFORIA**X**» en neón, toldo, puerta de vidrio.
- **Vidriera grande iluminada (blanca/rosada, se ve el interior)** con: tarjetas/cajas con las **fotos reales** de productos
  (`assets/productos/<id>.webp`, texturas, 6–8 productos: succionador Amouva, rabbit Stellar, multifuncional USB, lubricante neutro,
  toy cleaner, arnés, antifaz de raso, cartas kamasutra), en estantes con spots; maniquí con el arnés.
- **«Máquina del placer» funcionando** en el centro de la vidriera: pedestal cromado + brazo con pistón que entra/sale rítmicamente
  y una punta redondeada rosa (forma de varita/vibrador estilizado, NO anatómica), luz que late y cartelito «NUEVO · MÁQUINA
  DEL PLACER». Llamativa pero sin nada gráfico.
- Al acercarse a < 5 m de la vidriera: el sim emite `{type:'storeVisit'}` **una vez por partida** (+100 pts) → la UI muestra una
  tarjeta de consejo de cuidado. Pasar de nuevo vuelve a mostrar un consejo distinto (sin puntos).

## Guía y jugabilidad (Mundo + Sim)
- `state.mission.target = { letter, x, z, dist, angle } | null` (angle = rumbo hacia la letra, misma convención que heading).
- Flecha 3D flotante sobre el personaje apuntando a la próxima letra + **haz de luz vertical** en la letra activa visible de lejos.
- Baile de puerta: **5 s** (antes 3,5). El reloj sigue pausado durante ese baile.
- Mantener: caminar 2,2 / correr 6, baile libre X/C/Z, combos.

## Audio
- **Sin groove de calle.** Lejos de los boliches no suena música: solo un ambiente de ciudad suave (murmullo, viento, autos
  lejanos muy bajos). Cada boliche se oye < 30 m con fade, pleno en la puerta (sin cambios en la calidad «cálida, no metálica»).
- Música de menú se mantiene en las pantallas.
- La tienda puede tener un lounge muy suave (< 8 m) opcional.

## Personajes (Fable)
- Más calidad: siluetas más trabajadas, manos con dedos simples, cara con rasgos (cejas, labios con color, delineado), pelo con
  más volumen, materiales de látex/cuero/raso diferenciados (brillo, rugosidad).
- **Más distintos entre sí**: alturas y proporciones bien marcadas por cuerpo; detalles por estilo (tachas, hebillas, orejas, guantes,
  medias de red, plataformas). Mismo presupuesto aprox. (≤ 12 draw calls por personaje).
- **Baile de puerta de 5 s con más estilo**: entrada con giro, 2–3 frases de coreografía (voguing de manos, hair flip, body roll,
  caída/pose), cierre con pose final marcada en el último 0,4 s. Bailes libres un poco más largos (~1,3 s) y expresivos.

## UI y textos (Sonnet)
- Consejos de cuidado (12–16) en `VS_I18N` (`tips`), **todos sacados de `docs/blog-euforiax.md`** sin inventar datos: limpieza
  antes y después con agua tibia y jabón neutro o toy cleaner, compatibilidad lubricante (base agua sirve para todo; siliconado no con
  juguetes de silicona; aceite rompe el látex), guardar cada juguete por separado en bolsita de tela, cargar y no dejar baterías
  puestas, preservativo en juguetes compartidos, consentimiento (palabra de seguridad, se puede retirar en cualquier momento), etc.
  Mostrar: en la pantalla de carga/cómo jugar, en la tarjeta de la vidriera (`VS_UI.showTip()`), en la pantalla final.
- Carrusel con **imágenes reales** (`img: 'assets/productos/<id>.webp'`) y sumar rabbit Stellar (264931874) y multifuncional
  USB (248942806).
- Usabilidad: HUD con «Próxima: F · 34 m» + mini brújula (de `state.mission.target`), botones táctiles grandes, tutorial
  de 3 pasos en los primeros segundos (moverse / seguí la flecha / bailá), pausa con mute y volumen.

## v2.1 — ajustes de la dueña (mandan sobre lo anterior)
- **Menos fucsia.** Estética EuforiaX real: **negro, rojo profundo (#e0102a / #b0001c), fueguitos/llamas, cromo**; fucsia/rosa solo como acento.
- **Baile de puerta con varias cámaras**: 3–4 planos que cortan/funden siguiendo la coreografía (general con el neón, contrapicado, primer plano lateral, frontal para la pose final).
- **Los consejos se dan al agarrar cada letra** (E = cuidado/limpieza, F = lubricantes/materiales, X = consentimiento/placer seguro); la vidriera de la tienda queda como consejo extra.
