# Vans Spot

Juego web 3D de skate y BMX por ciudades para **vans.com.ar**. Versión 2.5 (diciembre 2026).

**Objetivo de negocio:** generar **leads interesados en la marca**. Para jugar, cada persona deja nombre y apellido, mail y edad (con consentimiento). Si forma VANS dentro del 1:30 gana un cupón de **envío gratis** (`VANS-GAME`), y la experiencia la lleva a la tienda online con un carrusel de modelos clásicos.

- Demo para mirar (sin servidor, no guarda datos): https://eledevedigital-zeus.github.io/vans-spot-demo/
- Código completo: este repositorio.

## Empezá por acá

| Documento | Para qué |
|---|---|
| [docs/DESPLIEGUE-AZURE.md](docs/DESPLIEGUE-AZURE.md) (también en Word: `docs/Vans-Spot-entrega-Azure.docx`) | **Documento principal de entrega.** Qué es, objetivo, reglas de la campaña, datos que se guardan, arquitectura en Azure, pasos de publicación, operación y criterios de aceptación. |
| [docs/backend.md](docs/backend.md) | Detalle del servidor y la API. En esta campaña el panel de administración está apagado. |
| `docs/SPEC.md`, `docs/ETAPAS.md` | Contrato entre módulos e historial de versiones. |

## Probarlo en una compu (2 minutos)

Requisito: Node 22.13 o más nuevo (recomendado Node 24 LTS). No hace falta `npm install`.

```
node server/server.cjs        # juego + API en http://localhost:4180
node server/test.cjs          # pruebas del servidor: tiene que decir OK
```

## Mapa del repositorio

| Carpeta / archivo | Qué hay |
|---|---|
| `index.html`, `style.css`, `three.min.js`, `js/`, `assets/` | El juego (archivos estáticos, sin build). |
| `js/config.js` | Configuración de la campaña, incluido el **cupón** (`coupon`). |
| `server/` | Servidor Node sin dependencias: API, base SQLite y copias de seguridad. |
| `data/` | Base de datos real. Se crea sola y **nunca** va al repositorio. |
| `dev/` | Herramientas de prueba (capturas, carga 4G, prueba de carga). No se publica. |
| `admin/` | Panel de administración. **Apagado** en esta campaña (solo se activa con `VS_ADMIN=1`). |
| `_original/` | Base histórica del proyecto. No se publica. |
