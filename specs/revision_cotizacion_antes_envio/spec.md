# Revisión de la cotización antes de enviarla al cliente

Plan: [`plan.md`](./plan.md) · Requisitos EARS por tarea: [`tasks.md`](./tasks.md)

## Problema

Hoy `PATCH /api/waste-requests/:id/quote` (`WasteRequestsService.generateQuote`) hace todo en un solo paso: genera la cotización y el contrato en el motor de plantillas (TE), guarda los PDF, pasa la solicitud a `COTIZADA` y envía el correo "cotización lista" al cliente. El comercial nunca ve los PDF antes de que lleguen al cliente.

## Objetivo

Antes de enviar, el comercial previsualiza en un visor los PDF tal como saldrán, y decide si los envía o vuelve a corregir. La previsualización no genera documentos ni consume consecutivos.

## Decisiones

- **Se reutiliza el preview del TE.** `POST /plantillas/:id/versiones/:numero/preview-pdf` (TE, `plantillas.leer`) imprime la versión con Gotenberg con el mismo render, márgenes, encabezado y pie del documento real, sin crear documento ni consumir consecutivo. Valida el payload contra el `inputsSchema` (422 `PAYLOAD_INVALIDO`).
- **El navegador llama al TE directamente** por `/plantillas-api/` (nginx / proxy de Vite) con `credentials: 'include'`. El `SessionGuard` del TE reconoce la cookie de better-auth y los permisos se resuelven contra este API (`/api/permissions/check`, permiso `plantillas:read` → `plantillas.leer`). Como el preview es `POST`, el TE exige dependencia: el web la toma de `GET /plantillas-api/auth/me` (`dependenciaActivaId`, la primera por código) y la envía en `X-Dependencia-Id`; no hace falta variable de entorno.
- **El payload lo arma este API.** Nuevo `POST /api/waste-requests/:id/quote/preview` con el mismo cuerpo `GenerateQuote`. Corre las mismas validaciones que `generateQuote` (estado `PENDIENTE_COTIZACION`, acceso al portal, precios/negociación, observación obligatoria si se ajusta el total, datos de cliente/contrato faltantes → 422) **sin persistir nada**, y devuelve por cada documento `{ templateCode, label, templateId, versionNumber, payload }` con los mismos `QUOTE_TEMPLATE_PAYLOAD_BUILDERS` de hoy.
- **Sin consecutivo en la vista previa.** El contrato referencia el número de la cotización (`numeroPropuesta`); en el preview va `POR ASIGNAR` porque el consecutivo solo existe al generar y la plantilla exige `minLength: 1`. El visor lo indica ("Vista previa — el consecutivo se asigna al enviar").
- **Enviar = flujo actual sin cambios.** "Enviar al cliente" llama al `PATCH /api/waste-requests/:id/quote` de hoy con el mismo cuerpo que se previsualizó: genera en el TE, guarda los PDF, pasa a `COTIZADA` y envía el correo.
- **No enviar = volver al formulario.** No hay nada que limpiar: nada se guardó. El formulario conserva lo escrito.
- **Sin cambios de datos ni de portal.** No hay estado nuevo, ni campos de borrador, ni migración; el portal no cambia.
- **Permisos.** El comercial necesita `plantillas:read`: se agrega a `comercialPermissions` (`admin` ya lo tiene). Cada comercial debe existir como `Usuario` activo en plantillas con el mismo correo y pertenecer a la Entidad de la organización (requisito vigente de la integración); si no, el TE responde 403 y el visor lo muestra.

## Fuera de alcance

- Cambios en el Template Engine.
- Guardar previsualizaciones o borradores.
- Alta automática de usuarios en plantillas.
- Nuevas pruebas unitarias (verificación con check-types, lint, suite existente y revisión manual).

## Flujo resultante

```
Formulario ──"Previsualizar"──▶ API arma payloads ──▶ navegador → TE preview-pdf (cookie)
    ▲                                                        │
    └────────────── "Volver a editar" ◀── Visor (Cotización / Contrato)
                                                             │
                                          "Enviar al cliente" ▼
                                    PATCH :id/quote (actual) ──▶ COTIZADA + correo
```
