# Plan: prellenado de datos del cliente en la solicitud desde el portal

Spec: [spec.md](./spec.md)

## Fase 1 — Contrato compartido
- [x] 1.1 Agregar el tipo del perfil del cliente del portal en `packages/shared/src/entities/waste-request.ts` y reconstruir `@repo/shared`.

## Fase 2 — Backend
- [x] 2.1 Resolver el perfil del cliente por usuario y slug de organización (cuenta de portal → `Client`), devolviendo `null` si no aplica.
- [x] 2.2 Exponer `GET /api/public/waste-requests/:slug/me` con sesión opcional en el controlador público.
- [x] 2.3 Pruebas unitarias del servicio del perfil.

## Fase 3 — Wizard
- [x] 3.1 `WasteRequestWizard` acepta `initialValues` opcional y marca el modo cliente del portal.
- [x] 3.2 `RequesterStep` oculta los mensajes de precheck info/warning y el recuadro "Documento verificado" en modo cliente.

## Fase 4 — Ruta pública
- [x] 4.1 `solicitud.$orgSlug.tsx` consulta el perfil sin disparar la redirección a `/login`, resuelve el id de NIT en el catálogo y pasa `initialValues`.

## Fase 5 — Verificación
- [x] 5.1 `pnpm check-types` y `pnpm lint` sin errores nuevos; pruebas de `apps/api` en verde.
- [ ] 5.2 Revisión manual del usuario: criterios de aceptación 1–8.

## Puntos a verificar durante la implementación
- Que el decorador de sesión opcional de `@thallesp/nestjs-better-auth` exista en la versión instalada; si no, leer la sesión desde el request en el controlador público sin guard.
- Que el precheck público acepte el número tal como lo guarda `Client.documentNumber` (con o sin puntos/guion del NIT).
- Que `Client.documentNumber` sea el valor correcto y no `Client.document`.
