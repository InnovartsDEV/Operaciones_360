# Flujo de estados de la solicitud

> Estado: **aprobado** (2026-10-23). Plan: [`plan.md`](./plan.md) · Requisitos: [`tasks.md`](./tasks.md).
> Origen: validación de flujos de negocio ([`docs/flujos-cliente.md`](../../docs/flujos-cliente.md)) contrastada contra el código el 2026-10-23.

## Historia de usuario

Como Bioger quiero que cada solicitud entre al estado que corresponde según quién es el cliente, para que un cliente nuevo pase por verificación y cotización, un cliente existente al día vaya directo a programación, la mora la decida el comercial con un comentario y una cotización rechazada se pueda renegociar antes de cerrarla.

## Brechas encontradas (estado actual vs acordado)

| # | Acordado | Hoy en el código |
|---|---|---|
| 1 | Cliente nuevo (`siesaVerified = false`) nace `BLOQUEADA` | `resolveStatus` solo bloquea por mora o Siesa caído: nace `PENDIENTE` |
| 2 | Cliente existente al día entra directo a pendiente de programación | Nace `PENDIENTE` |
| 3 | Comercial puede devolver una pendiente de programación a cotización | `PROGRAMADA` solo permite `CERRADA`/`RECHAZADA` |
| 4 | Con mora, comercial mueve a cotización **o programación** con comentario | Solo a cotización (`changeStatus`/`decideCartera`) |
| 5 | Cliente nuevo que acepta queda en "pendiente de creación en Siesa" | Queda `BLOQUEADA` con un motivo de texto |
| 6 | Sync de clientes Siesa automático todos los días a las 6 AM | No existe; el único cron es `CarteraCacheService.refreshDaily` (3 AM, solo cartera). El sync es manual (`GET /siesa/clients/sync`) |
| 7 | Rechazo del cliente renegociable; comercial decide renegociar o cerrar | El rechazo cae directo en `RECHAZADA` |

Lo que ya cumple y no cambia: verificación del comercial con motivo al salir de `BLOQUEADA`, cotización + contrato firmado + aceptación, motivo obligatorio del cliente al rechazar, revalidación tras sync que lleva a `PROGRAMADA` + `pendienteDeProgramacion`.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Pendiente de creación en Siesa | **Estado propio** `PENDIENTE_CREACION_SIESA` en `WasteRequestStatus` |
| Rechazo de la cotización | Cliente rechaza con motivo → **estado nuevo** `RECHAZADA_CLIENTE`. Comercial decide: renegociar (→ `PENDIENTE_COTIZACION`) o cerrar (→ `RECHAZADA`) |
| Cliente existente al día | Entra directo a pendiente de programación, **contado y crédito** |
| Sin cotización | Usa las tarifas ya asignadas/negociadas del cliente y **no genera contrato**. Comercial puede mandarla a cotización si quiere contrato |
| Pendiente de programación | Se mantiene como hoy: `PROGRAMADA` + `pendienteDeProgramacion = true` (sin estado nuevo) |
| Correos a comercial y contabilidad | Destinatarios: `WasteRequestNotificationSettings` (`commercialEmails` + `accountingEmails`). Se avisa en tres momentos: (1) solicitud de cliente nuevo creada `BLOQUEADA`, (2) paso a `PENDIENTE_CREACION_SIESA` (correo actual `sendWasteRequestClientValidationAlert`), (3) sync que encuentra mora y deja la solicitud `BLOQUEADA` (correo actual `sendWasteRequestCarteraRetainedAlert`) |

## Decisiones adicionales (a validar si no convienen)

- **"Cliente nuevo" se decide por `Client.siesaVerified`**, no por `cartera.found`. Un cliente verificado sin registro de cartera se trata como al día.
- **Documentos requeridos** no cambian: cliente nuevo los del borrador; existente solo RUT.
- **`PENDIENTE` deja de ser estado de entrada**. Se conserva en el enum y en las transiciones para solicitudes antiguas; ninguna solicitud nueva nace ahí.
- **`BLOQUEADA` → pendiente de programación** solo si el cliente está verificado en Siesa (mora o Siesa caído). Un cliente nuevo nunca salta a programación sin pasar por Siesa.
- **Devolver a cotización** desde pendiente de programación solo mientras no haya servicio programado (`scheduledServiceId` vacío). Cancela las propuestas de entrega `PENDIENTE` de la solicitud. Motivo obligatorio.
- **`RECHAZADA` pasa a ser final** (hoy permite reabrir a `PENDIENTE`/`PENDIENTE_COTIZACION`). La renegociación se hace desde `RECHAZADA_CLIENTE`.
- **`PENDIENTE_CREACION_SIESA` solo la mueve el sistema** a programación. Manualmente solo se puede cerrar o rechazar, con motivo.
- **El sync (manual o de las 6 AM) solo revalida solicitudes `PENDIENTE_CREACION_SIESA`**. Las `BLOQUEADA` por cliente nuevo que aún no se cotizan quedan para el comercial (no saltan solas a programación).
- **Revalidación con mora**: si al sincronizar el cliente aparece con mora, la solicitud pasa a `BLOQUEADA` (mora) y el comercial decide con comentario.
- **Cron de las 6 AM**: `America/Bogota`, recorre todas las organizaciones con clientes, reutiliza el sync existente y registra en el log; un fallo en una organización no detiene las demás.
- **Sin recogida sin cotización**: el cliente puede proponer su entrega desde el portal y el comercial puede programarla (flujo de aprobación existente). Las reglas de vigencia de contrato no aplican cuando la solicitud no tiene contrato.
- **Avisos**: rechazo del cliente → mismo correo de hoy al comercial. Entrada directa a programación → mismo aviso de "solicitud recibida".
- **Correo de cliente nuevo al crear**: plantilla nueva "Cliente nuevo por verificar" (folio, cliente, documento, organización, enlace a la solicitud), distinta de la de creación en Siesa porque pide verificación del comercial, no creación en el ERP.
- **Sin destinatarios configurados**: no se envía y queda aviso en el log, como hoy.

## Estados y transiciones (resultado)

```mermaid
stateDiagram-v2
    [*] --> BLOQUEADA: cliente nuevo, mora o Siesa caído
    [*] --> PROGRAMADA: cliente existente al día (pendiente de programación)
    BLOQUEADA --> PENDIENTE_COTIZACION: comercial, con motivo
    BLOQUEADA --> PROGRAMADA: comercial, con motivo (solo cliente verificado)
    BLOQUEADA --> RECHAZADA
    BLOQUEADA --> CERRADA
    PENDIENTE_COTIZACION --> COTIZADA: genera cotización
    PROGRAMADA --> PENDIENTE_COTIZACION: comercial, con motivo (sin servicio programado)
    COTIZADA --> PROGRAMADA: acepta (cliente existente)
    COTIZADA --> PENDIENTE_CREACION_SIESA: acepta (cliente nuevo)
    COTIZADA --> RECHAZADA_CLIENTE: rechaza con motivo
    RECHAZADA_CLIENTE --> PENDIENTE_COTIZACION: comercial renegocia
    RECHAZADA_CLIENTE --> RECHAZADA: comercial cierra
    PENDIENTE_CREACION_SIESA --> PROGRAMADA: sync encuentra al cliente al día
    PENDIENTE_CREACION_SIESA --> BLOQUEADA: sync encuentra mora
    PROGRAMADA --> CERRADA
    PROGRAMADA --> RECHAZADA
    CERRADA --> [*]
    RECHAZADA --> [*]
```

Tabla de transiciones manuales (`WASTE_REQUEST_STATUS_TRANSITIONS`):

| Desde | Hacia (manual) |
|---|---|
| `PENDIENTE` (antiguas) | `BLOQUEADA`, `PENDIENTE_COTIZACION`, `CERRADA`, `RECHAZADA` |
| `BLOQUEADA` | `PENDIENTE_COTIZACION`, `PROGRAMADA`*, `CERRADA`, `RECHAZADA` |
| `PENDIENTE_COTIZACION` | `CERRADA`, `RECHAZADA` (`COTIZADA` la pone el sistema) |
| `COTIZADA` | `CERRADA`, `RECHAZADA` |
| `PROGRAMADA` | `PENDIENTE_COTIZACION`*, `CERRADA`, `RECHAZADA` |
| `PENDIENTE_CREACION_SIESA` | `CERRADA`, `RECHAZADA` |
| `RECHAZADA_CLIENTE` | `PENDIENTE_COTIZACION`, `RECHAZADA` |
| `CERRADA`, `RECHAZADA` | — |

\* Con las condiciones de "Decisiones adicionales". Todo cambio manual exige motivo salvo `PENDIENTE` → `PENDIENTE_COTIZACION` (como hoy).

## Criterios de aceptación

1. Un cliente nuevo crea una solicitud desde el portal: queda `BLOQUEADA` con motivo "cliente nuevo" y sin chequeo de cartera.
2. El comercial la mueve a `PENDIENTE_COTIZACION` con comentario; sin comentario se rechaza el cambio. No puede moverla a programación.
3. Se cotiza, el cliente firma y acepta: queda `PENDIENTE_CREACION_SIESA` (badge y línea de tiempo propios en interno y portal).
4. Tras sincronizar clientes (manual o cron), si el cliente aparece al día la solicitud queda `PROGRAMADA` + pendiente de programación; si aparece con mora, `BLOQUEADA` por mora.
5. El cron corre todos los días a las 6 AM hora Colombia y sincroniza clientes de todas las organizaciones.
6. Un cliente existente al día (contado o crédito) crea una solicitud: queda directo en `PROGRAMADA` + pendiente de programación con sus tarifas y sin contrato.
7. El comercial devuelve esa solicitud a `PENDIENTE_COTIZACION` con comentario mientras no tenga servicio programado; con servicio programado no se permite.
8. Un cliente existente con mora: el comercial la mueve a cotización o a programación, siempre con comentario.
9. El cliente rechaza la cotización con motivo: queda `RECHAZADA_CLIENTE`, el comercial ve el motivo y puede renegociar (nueva cotización que reemplaza la anterior) o cerrarla como `RECHAZADA`.
10. `RECHAZADA` ya no se puede reabrir.
11. Sin recogida, cliente existente al día: el cliente puede proponer su entrega desde el portal sin haber aceptado cotización, y el comercial puede aprobarla.
12. Con correos configurados en la organización, llegan avisos al crear una solicitud de cliente nuevo, al pasar a `PENDIENTE_CREACION_SIESA` y cuando el sync bloquea por mora.
13. Las solicitudes existentes `BLOQUEADA` de cliente nuevo que ya aceptaron cotización quedan migradas a `PENDIENTE_CREACION_SIESA`.
