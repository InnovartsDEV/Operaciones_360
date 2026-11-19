# Requisitos EARS por tarea — Manual de usuario dentro del aplicativo

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Plantillas: **Ubicuo** (El sistema deberá …), **Evento** (Cuando …), **Estado** (Mientras …), **No deseado** (Si …, entonces …), **Opcional** (Donde …).

---

## Fase 1 — Publicación del manual

### T1.1 Script `publish-manual.mjs`
- **T1.1-R1** (Evento) Cuando se ejecute el script, el sistema deberá reemplazar por completo `apps/web/public/manual/` con `index.html`, `img/`, `videos/` y `fonts/` generados desde `docs/`.
- **T1.1-R2** (Ubicuo) El `index.html` publicado no deberá referenciar `fonts.googleapis.com` ni `fonts.gstatic.com` y deberá declarar Geist con `@font-face` apuntando a `fonts/`.
- **T1.1-R3** (Ubicuo) Las rutas de imágenes, videos y fuentes del `index.html` publicado deberán ser relativas a `/manual/`.
- **T1.1-R4** (No deseado) Si algún `src`, `href` o `poster` del HTML apunta a un archivo que no existe, entonces el script deberá terminar con error y listar los archivos faltantes, sin dejar una publicación a medias.
- **T1.1-R5** (Ubicuo) El script no deberá modificar `docs/manual-usuario.html`, `docs/img/` ni `docs/videos/`.

### T1.2 Primera publicación
- **T1.2-R1** (Ubicuo) `apps/web/public/manual/` deberá contener 1 `index.html`, 70 imágenes webp, 9 videos mp4 y la fuente woff2.

## Fase 2 — Acceso con sesión

### T2.1 Módulo `auth_request`
- **T2.1-R1** (Ubicuo) La imagen `nginx:1.27-alpine` deberá incluir `ngx_http_auth_request_module`.
- **T2.1-R2** (No deseado) Si el módulo no está, entonces la implementación deberá detenerse y consultarse al usuario antes de seguir.

### T2.2 `location /manual/`
- **T2.2-R1** (Evento) Cuando se pida cualquier archivo bajo `/manual/`, nginx deberá validar la sesión con una subpetición interna a `GET /api/me` que reenvíe la cookie del usuario.
- **T2.2-R2** (No deseado) Si la validación responde 401, entonces nginx deberá redirigir con 302 a `/login?redirect=<ruta pedida>`.
- **T2.2-R3** (Evento) Cuando la validación responda 2xx, nginx deberá servir el archivo pedido, o `index.html` al pedir `/manual/`.
- **T2.2-R4** (Ubicuo) La subpetición de validación no deberá ser accesible desde fuera (`internal`).
- **T2.2-R5** (Ubicuo) Las respuestas de `/manual/` deberán llevar los mismos encabezados de seguridad del sitio y `Cache-Control: no-cache`.
- **T2.2-R6** (No deseado) Si se pide un archivo inexistente bajo `/manual/` con sesión válida, entonces nginx deberá responder 404 en lugar de servir la app (`index.html` raíz).

## Fase 3 — PWA

### T3.1 Exclusión del service worker
- **T3.1-R1** (Ubicuo) El precache del service worker no deberá incluir archivos de `manual/`.
- **T3.1-R2** (Evento) Cuando se navegue a `/manual/…`, el service worker no deberá responder con el `index.html` de la app.

## Fase 4 — Botón Ayuda

### T4.1 Mapa ruta → sección
- **T4.1-R1** (Ubicuo) `manualHref(pathname)` deberá devolver `/manual/#<ancla>` para las rutas con sección definida en el plan, también en sus subrutas (por ejemplo `/waste-requests/new`).
- **T4.1-R2** (Ubicuo) Para cualquier otra ruta, `manualHref` deberá devolver `/manual/`.
- **T4.1-R3** (Ubicuo) Toda ancla devuelta deberá existir como `id` en el manual publicado.

### T4.2 `HelpButton` en las barras
- **T4.2-R1** (Ubicuo) Las barras superiores del panel interno, del portal del cliente y del portal del conductor deberán mostrar el botón Ayuda alineado a la derecha.
- **T4.2-R2** (Evento) Cuando el usuario pulse Ayuda, el sistema deberá abrir `manualHref(pathname actual)` en una pestaña nueva, con `rel="noopener"`.
- **T4.2-R3** (Ubicuo) El botón deberá tener nombre accesible "Ayuda", tooltip y ser operable con teclado.
- **T4.2-R4** (Ubicuo) En el portal del cliente, el botón no deberá desplazar ni ocultar la campana de notificaciones.

## Fase 5 — Verificación

### T5.1 Build
- **T5.1-R1** (Ubicuo) `pnpm --filter web build` y `tsc` deberán pasar.
- **T5.1-R2** (Ubicuo) `dist/manual/` deberá contener el manual completo y `dist/sw.js` no deberá referenciar `manual/`.

### T5.2 Prueba con Docker
- **T5.2-R1** (Estado) Mientras no haya sesión, `/manual/` y cualquier imagen o video del manual deberán redirigir al login.
- **T5.2-R2** (Evento) Cuando el usuario inicie sesión desde esa redirección, el sistema deberá llevarlo de vuelta al manual.
- **T5.2-R3** (Estado) Mientras haya sesión, el manual deberá cargar imágenes, videos y la tipografía sin errores de CSP.
- **T5.2-R4** (Evento) Cuando se pulse Ayuda desde Báscula, Solicitudes, el portal del cliente y el del conductor, el manual deberá abrir en la sección correspondiente.
