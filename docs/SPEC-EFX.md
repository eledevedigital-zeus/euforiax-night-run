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
