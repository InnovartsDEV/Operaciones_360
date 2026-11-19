# Manual de usuario dentro del aplicativo

## Historia de usuario

Hoy el manual de usuario (HTML con capturas y videos de los 9 flujos) se entrega al cliente como un ZIP que tiene que descomprimir y abrir a mano. Un usuario no técnico se pierde en ese paso. Se necesita que el manual viva **dentro del aplicativo**: cualquier usuario con sesión pulsa **Ayuda** en la barra superior y lo abre en el navegador, siempre en su versión más reciente, sin descargar nada.

## Contexto técnico (estado actual)

- **Fuente del manual**: `docs/manual-usuario.html` + `docs/img/*.webp` (en git) + `docs/videos/*.mp4` (ignorados por git, ~35 MB). El paquete ZIP lo arma `docs/manual-media/scripts/build-entrega.mjs`, que ya reescribe las rutas de imágenes y videos.
- **El HTML carga la tipografía Geist desde Google Fonts** (`fonts.googleapis.com`). El resto (CSS y el script del visor de imágenes) va en línea.
- **Servidor web**: `apps/web/nginx.conf` sobre `nginx:1.27-alpine` (`apps/web/Dockerfile`). Sirve `/usr/share/nginx/html` con `try_files $uri $uri/ /index.html` y hace proxy de `/api/` a la API.
- **CSP de nginx**: `style-src 'self' 'unsafe-inline'` y `font-src 'self' data:`, así que Google Fonts queda bloqueado. Además `media-src 'self'`, `img-src 'self'`, `script-src 'self' 'unsafe-inline'`, `frame-ancestors 'none'` y `X-Frame-Options DENY`.
- **Sesión**: better-auth con cookie. `GET /api/me` (`apps/api/src/modules/auth/auth.controller.ts`) ya exige sesión por el guard global y responde 401 sin ella. Los tres tipos de usuario (interno, cliente del portal, conductor) usan la misma sesión.
- **Login**: `/login?redirect=<ruta>` ya existe (`safeRedirect` en `apps/web/src/lib/safe-redirect.ts`) y vuelve a la ruta pedida con `window.location.assign`.
- **PWA**: `vite-plugin-pwa` en `apps/web/vite.config.ts`. El precache usa `globPatterns: ['**/*.{js,css,html,svg,png,webp,ico,woff2}']` (incluiría el HTML y los webp del manual) y `navigateFallback: 'index.html'` con `navigateFallbackDenylist` para `/api/`, `/public/` y `/plantillas-api/`.
- **Barras superiores** (`<header>` con `bg-topbar`):
  - Panel interno: `apps/web/src/components/AppLayout.tsx`.
  - Portal del cliente: `apps/web/src/routes/portal.tsx`, con `PortalNotificationsBell` dentro de un `div.ml-auto`.
  - Portal del conductor: `apps/web/src/routes/conductor.tsx`.
- **Secciones del manual** (anclas `id`):
  - Empezar: `ingreso`, `menu`.
  - Flujos: `clientes`, `solicitud`, `estados`, `bloqueada`, `cotizacion`, `programacion`, `conductor`, `bascula`, `cierre`.
  - Por perfil: `portal`, `admin`.
  - Referencia de pantallas: `r-comercial`, `r-solicitudes`, `r-rutas`, `r-bascula`, `r-admin`, `r-config`, `r-plataforma`, `r-portal`, `r-conductor`.
  - Otras: `glosario`, `faq`.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Dónde vive | Archivos estáticos en `apps/web/public/manual/`. Vite los copia al build y nginx los sirve en `/manual/` |
| Acceso | Solo con sesión. nginx valida la sesión con `auth_request` antes de servir cualquier archivo de `/manual/` |
| Videos | Dentro de `public/manual/videos/`, en git normal (sin LFS) |
| PWA | `/manual/` queda fuera del precache y del `navigateFallback` del service worker |
| Entrada | Botón **Ayuda** en la barra superior |
| Forma de trabajo | Spec primero, tarea por tarea |

## Decisiones adicionales (a validar si no convienen)

- **Endpoint de validación**: `auth_request` reutiliza `GET /api/me`, que ya responde 200 con sesión y 401 sin ella. No se crea un endpoint nuevo. nginx descarta el cuerpo de la respuesta.
- **Sin sesión**: nginx redirige (302) a `/login?redirect=/manual/`. Al iniciar sesión, el login vuelve al manual.
- **En desarrollo** (`vite dev`), `public/manual/` se sirve sin validar sesión. La protección vive solo en nginx (Docker, QA y producción).
- **Tipografía local**: la publicación quita el enlace a Google Fonts y agrega `@font-face` con el woff2 de Geist de `@fontsource-variable/geist`, copiado a `public/manual/fonts/`. Así el manual cumple la CSP sin cambiarla.
- **Script de publicación**: `docs/manual-media/scripts/publish-manual.mjs` copia `docs/manual-usuario.html` como `apps/web/public/manual/index.html`, junto con `img/`, `videos/` y `fonts/`. Antes borra la carpeta destino, verifica que exista todo archivo referenciado y deja las rutas relativas (`img/…`, `videos/…`). `docs/` sigue siendo la fuente; `public/manual/` es una copia generada.
- **Abrir en pestaña nueva**: el botón es un enlace `target="_blank"` a `/manual/` (no un iframe, por `frame-ancestors 'none'` y `X-Frame-Options DENY`). Así el usuario no pierde la pantalla en la que estaba.
- **Ayuda según la pantalla**: el enlace lleva el ancla de la sección que corresponde a la ruta actual (por ejemplo `/weighing` → `/manual/#bascula`). Las rutas sin sección propia abren el inicio del manual. El mapa ruta → ancla vive en `apps/web/src/lib/manual-links.ts`.
- **Mismo botón en las tres barras**, con ícono `CircleHelp` (lucide), texto accesible "Ayuda" y tooltip.
- **Caché**: nginx sirve `/manual/` con `Cache-Control: no-cache`, para que una nueva versión publicada se vea al recargar.
- **Peso**: la imagen Docker de web crece ~37 MB. El bundle JS de la app no cambia: el manual se descarga solo cuando alguien lo abre.

## Alcance funcional

### 1. Publicación del manual en `public/`
- Script `publish-manual.mjs` como se describe arriba.
- Primera publicación con el manual actual (flujos 1–9 y pantallas de referencia).

### 2. Acceso solo con sesión (nginx)
- `location /manual/` con `auth_request` a una `location = /_manual_auth` interna, que hace proxy a `GET /api/me` reenviando la cookie.
- `error_page 401 = @manual_login` → `return 302 /login?redirect=$request_uri`.
- La validación aplica a todo lo que esté bajo `/manual/`, incluidos imágenes y videos.
- Mantiene los mismos encabezados de seguridad que el resto del sitio.

### 3. Exclusión del PWA
- `globIgnores` agrega `manual/**`.
- `navigateFallbackDenylist` agrega `/^\/manual\//`.

### 4. Botón Ayuda en la barra superior
- Componente `HelpButton` que calcula el ancla según la ruta actual.
- Se monta en las barras de `AppLayout.tsx`, `portal.tsx` y `conductor.tsx`, alineado a la derecha.

## Fuera de alcance

- Filtrar el contenido del manual por rol (cliente, conductor, interno). Puede ser una segunda etapa.
- Buscador dentro del manual.
- Cambiar la CSP de nginx.
- Regenerar capturas o videos: se publica el manual tal como está hoy.

## Riesgos

- Si la imagen de nginx no trae el módulo `ngx_http_auth_request_module`, hay que cambiar de imagen o de estrategia. La tarea T2.1 lo verifica primero con `nginx -V`.
- El repositorio crece ~35 MB cada vez que se regeneren y publiquen los videos (git normal).
- Desde la app instalada (PWA), según el sistema operativo el enlace puede abrirse en el navegador del sistema. Si ese navegador no comparte la sesión, el usuario verá el login una vez. Se revisa en la verificación manual.
