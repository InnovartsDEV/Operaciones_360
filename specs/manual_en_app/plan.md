# Plan de implementación — Manual de usuario dentro del aplicativo

Spec: [`spec.md`](./spec.md) · Requisitos EARS por tarea: [`tasks.md`](./tasks.md)

## Reglas de ejecución

- Claude implementa cada tarea directamente, sin subagentes.
- **Antes de iniciar cada tarea se pregunta al usuario** si se procede (o si hay ajustes), salvo que el usuario pida ejecutar todo seguido.
- Al cerrar una tarea: marcar el checkbox y anotar desvíos en "Notas".
- Durante la implementación solo se verifica con `tsc`. Build, Docker y pruebas manuales van en la fase final. No se escriben specs de test nuevos. Eslint lo corre el usuario.
- **Git lo maneja el usuario**: no se crean ramas ni commits.
- Sin comentarios en el código.

## Decisiones adicionales (plan)

- Orden: publicación → nginx → PWA → botón → verificación. El botón va al final para no mostrar un enlace que todavía no abre nada protegido.
- `docs/manual-usuario.html` sigue siendo la fuente. `apps/web/public/manual/` se regenera siempre con el script; no se edita a mano.
- `docs/videos/` sigue ignorado por git. Los videos entran a git solo como copia en `apps/web/public/manual/videos/`.

---

## Fase 1 — Publicación del manual

- [x] **T1.1 Script `publish-manual.mjs`**
  - `docs/manual-media/scripts/publish-manual.mjs`:
    - Borra `apps/web/public/manual/`.
    - Copia `docs/manual-usuario.html` como `index.html` y copia `docs/img/*.webp` → `img/`, `docs/videos/*.mp4` → `videos/`.
    - Copia el woff2 latino de `@fontsource-variable/geist` → `fonts/`.
    - En el HTML, reemplaza los `<link>` de Google Fonts por un `<style>` con `@font-face` local.
    - Falla con la lista de lo que falte si algún `src`/`href`/`poster` apunta a un archivo inexistente.
  - Hecho cuando: el script corre sin errores y `apps/web/public/manual/index.html` no contiene `fonts.googleapis.com`.
  - Notas:
    - Copia solo los archivos que el HTML referencia (hoy son todos los de `docs/img` y `docs/videos`).
    - Valida todo contra `docs/` antes de escribir, arma la publicación en `manual.tmp` y al final la renombra, para no dejar una publicación a medias.
    - Fuente: se copian los woff2 variables de Geist (latin y latin-ext) con su `unicode-range`. No hay paquete de Geist Mono instalado, así que el texto monoespaciado del manual usa la fuente monoespaciada del sistema.
    - Al probarlo ya quedó hecha la primera publicación (36,8 MB), que es el contenido de T1.2.
    - Verificado: sin referencias a Google Fonts, rutas relativas, Geist cargada sin peticiones externas, error y destino intacto si falta un archivo, `docs/` sin cambios.

- [x] **T1.2 Primera publicación**
  - Correr el script con el manual actual. Revisar que `public/manual/` tenga `index.html`, 70 imágenes, 9 videos y la fuente.
  - Hecho cuando: los conteos coinciden y el tamaño total ronda 37 MB.
  - Notas: Hecha al probar T1.1: `index.html`, 70 imágenes, 9 videos y 2 fuentes, 36,8 MB.

## Fase 2 — Acceso con sesión

- [x] **T2.1 Verificar el módulo `auth_request`**
  - `docker run --rm nginx:1.27-alpine nginx -V` y confirmar `--with-http_auth_request_module`.
  - Hecho cuando: el módulo está presente. Si no está, se detiene el plan y se consulta al usuario.
  - Notas: Presente (`--with-http_auth_request_module`) en la imagen local `nginx:1.27-alpine`, la misma del `Dockerfile` de web.

- [x] **T2.2 `location /manual/` en `nginx.conf`**
  - `location = /_manual_auth` (`internal`): `proxy_pass` a `$api_upstream/api/me` con `proxy_pass_request_body off`, `Content-Length ""` y los mismos `X-Forwarded-*`. Reenvía la cookie (`proxy_set_header Cookie $http_cookie`).
  - `location /manual/`: `auth_request /_manual_auth`, `error_page 401 = @manual_login`, `try_files $uri $uri/index.html =404`, `Cache-Control: no-cache` y los mismos encabezados de seguridad del sitio.
  - `location @manual_login`: `return 302 /login?redirect=$request_uri`.
  - Hecho cuando: `nginx -t` pasa dentro del contenedor.
  - Notas:
    - Se agregó `location = /manual` → 301 a `/manual/`.
    - Se agregó `absolute_redirect off` en los tres bloques: sin eso, el `Location` salía absoluto con el host interno y sin puerto (`http://localhost/login…`). Detrás del proxy HTTPS de QA podría haber mandado a `http://`. Ahora es relativo (`/login?redirect=/manual/`).
    - `try_files $uri $uri/ =404` (en vez de `$uri/index.html`): `/manual/` usa el `index` del servidor y vuelve a pasar por `auth_request`.
    - Probado con contenedores temporales (nginx 1.27-alpine con este `nginx.conf` + una API falsa `ops360-api` en una red Docker propia, ya borrados):
      - Sin sesión o con cookie inválida: `/manual/` y el video → 302 a `/login?redirect=<ruta>`.
      - Con sesión: HTML, imagen y fuente → 200, con `no-cache` y todos los encabezados de seguridad. Un archivo inexistente → 404 (no la app).
      - `/_manual_auth` desde fuera → 404.

## Fase 3 — PWA

- [x] **T3.1 Excluir `/manual/` del service worker**
  - `vite.config.ts`: `globIgnores` + `'manual/**'`; `navigateFallbackDenylist` + `/^\/manual\//`.
  - Hecho cuando: tras `pnpm --filter web build`, `dist/sw.js` no lista ningún archivo de `manual/`.
  - Notas:
    - La regla del denylist quedó `/^\/manual(\/|$)/` para cubrir también `/manual` sin barra final.
    - Verificado con `pnpm --filter web build`: precache de 334 entradas (4,45 MB) sin ningún archivo de `manual/`, denylist presente en `dist/sw.js` y `dist/manual/` completo (70 imágenes, 9 videos).
    - El service worker no corre en `vite dev` (solo con `VITE_PWA_DEV=true`), así que esto se ve en el build y en Docker, no en el preview.

## Fase 4 — Botón Ayuda

- [x] **T4.1 Mapa ruta → sección**
  - `apps/web/src/lib/manual-links.ts`: `manualHref(pathname)` devuelve `/manual/` o `/manual/#<ancla>` según prefijos de ruta, por ejemplo:
    - `/login` → `#ingreso`; `/clients` → `#r-comercial`; `/tariffs` → `#r-comercial`.
    - `/waste-requests` y `/delivery-proposals` → `#r-solicitudes`; `/route-schedule` → `#programacion`.
    - `/vehicles`, `/drivers`, `/transportation-companies`, `/forms`, `/fixed-routes` → `#r-rutas`.
    - `/weighing` y `/scales` → `#bascula`.
    - `/members`, `/roles`, `/waste-types`, `/axle-configurations`, `/reports`, `/audit-log` → `#r-admin`.
    - `/disposal-sites`, `/treatments`, `/areas`, `/zones`, `/parameters` → `#r-config`.
    - `/users`, `/system-settings` → `#r-plataforma`.
    - `/portal` → `#portal`; `/conductor` → `#conductor`.
  - Hecho cuando: `tsc` pasa.
  - Notas:
    - Se agregó `/settings/security` → `#ingreso`, porque esa sección explica Seguridad.
    - Una ruta coincide si es igual al prefijo o empieza por `prefijo/`. Así `/waste-requests/new` → `#r-solicitudes`, pero `/waste-requests-x` no.
    - Exporta `manualHref` y `MANUAL_BASE_PATH`.
    - Verificado: las 11 anclas existen como `id` en `public/manual/index.html`; muestras con `tsx` (`/weighing` → `#bascula`, `/conductor/vehiculo` → `#conductor`, `/organizations` y `/` → `/manual/`); `tsc -b` pasa.

- [x] **T4.2 Componente `HelpButton` en las tres barras**
  - `apps/web/src/components/HelpButton.tsx`: `Button` ghost tamaño icono con `asChild` sobre `<a target="_blank" rel="noopener">`, ícono `CircleHelp`, `aria-label="Ayuda"` y `Tooltip` "Ayuda". Usa `useRouterState` para el `pathname`.
  - Montarlo a la derecha en `AppLayout.tsx` (con `ml-auto`), en `portal.tsx` (junto a `PortalNotificationsBell`) y en `conductor.tsx`.
  - Hecho cuando: `tsc` pasa.
  - Notas:
    - `size-11`, igual que la campana del portal, para tener un área táctil cómoda.
    - Tooltip: "Ayuda · abre el manual en otra pestaña". Nombre accesible: "Ayuda".
    - Portal del cliente: el contenedor de la derecha pasó a `flex items-center gap-1` con Ayuda antes de la campana. La campana no cambia.
    - `tsc -b` pasa. La revisión visual queda para T5.2 (no se abre el navegador durante la implementación).

## Fase 5 — Verificación

- [x] **T5.1 Build y revisión del paquete**
  - `pnpm --filter web build`: `dist/manual/` existe con todo y `dist/sw.js` no incluye `manual/`.
  - `tsc` de web.
  - Notas:
    - `pnpm --filter web build` (incluye `tsc -b`) pasa.
    - `dist/manual/` es idéntico a `public/manual/`: `index.html`, 70 imágenes, 9 videos y 2 fuentes, 38 MB en disco.
    - `dist/sw.js`: precache de 334 entradas (4.454 KiB, +1,7 KiB por el botón) sin ninguna URL de `manual/`; el denylist incluye `manual(\/|$)`.
    - El botón Ayuda está en el bundle.

- [x] **T5.2 Prueba con Docker (manual)**
  - Levantar web + api con Docker Compose.
  - Sin sesión: `/manual/` y `/manual/videos/01-ingreso.mp4` redirigen a `/login?redirect=…`.
  - Con sesión: abren el manual, las imágenes, los videos y la tipografía, sin errores de CSP en la consola.
  - Probar el botón Ayuda desde el panel interno, el portal del cliente y el del conductor, y el ancla según la pantalla.
  - Notas:
    - Entorno de prueba: imagen de producción de web (`apps/web/Dockerfile`, `VITE_API_URL=http://localhost:8080`) en el puerto 8080. Un contenedor `ops360-api` reenvía a la API local con los datos demo. Para iniciar sesión desde el 8080 se agregó `http://localhost:8080` a `TRUSTED_ORIGINS` en `apps/api/.env` (local).
    - Hallazgo del usuario: el manual mostraba los acentos mal ("QuÃ© es"). El HTML no declaraba codificación; en claude.ai la agregaba el envoltorio del artifact. Se agregaron `<meta charset="utf-8">` y `<meta name="viewport">` al inicio de `docs/manual-usuario.html` (sin viewport, en el celular se veía a tamaño de escritorio) y `charset utf-8;` en `location /manual/`. Se republicó `public/manual/`, se regeneró el ZIP de entrega (tenía el mismo problema) y se reconstruyó la imagen. Ahora `/manual/` responde `text/html; charset=utf-8` y el texto sale correcto.
    - El usuario revisó en el 8080 y confirmó que se ve bien (2026-11-19).
