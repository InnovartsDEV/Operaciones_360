# Flujos del cliente (Bioger 360)

Documento validado con negocio el 2026-11-03. Describe el flujo tal como funciona hoy en el sistema.

## 1. Cómo llega un cliente al sistema

```mermaid
flowchart TD
    A([Cliente nuevo]) --> B{¿Cómo entra?}
    B -->|Se registra solo| C[/portal/registro<br/>rechaza documento o email ya existente/]
    B -->|Lo crea comercial| D[/clients<br/>alta manual/]
    D --> E[Invitación al portal]
    C --> F[Cliente con cuenta de portal]
    E --> F
    F --> G[Cliente local<br/>sin verificar en Siesa]
    H[(Siesa ERP)] -->|Sync diario 6 AM o manual<br/>por código o documento| I[Cliente verificado<br/>cliente existente]
    G -.->|El sync lo encuentra| I
```

- "Cliente nuevo" = no verificado en Siesa. "Cliente existente" = verificado en Siesa.
- Todo cliente creado en el sistema empieza sin verificar.
- El sync de las 6 AM corre para la organización Bioger. La cartera de los clientes se precarga cada día a las 3 AM.

## 2. Entrada de la solicitud según el cliente

```mermaid
flowchart TD
    A([Cliente o comercial crea la solicitud]) --> B{¿Cliente verificado en Siesa?}
    B -->|No - cliente nuevo| C[BLOQUEADA<br/>motivo: cliente nuevo<br/>sin chequeo de cartera]
    B -->|Sí - cliente existente| D{¿Cartera en Siesa?}
    D -->|Al día| E[PENDIENTE DE PROGRAMACIÓN<br/>sin cotización]
    D -->|Mora| F[BLOQUEADA<br/>motivo: cartera pendiente]
    D -->|Siesa no responde| G[BLOQUEADA<br/>motivo: cartera sin confirmar]
```

| Cliente | Documentos | Aviso |
|---|---|---|
| Nuevo | Borrador obligatorio con los documentos del catálogo | Correo al comercial para verificar |
| Existente al día | RUT | — |
| Existente con mora | RUT | Correo de cartera retenida |
| Existente, Siesa no responde | RUT | Correo de validación pendiente |

- Comercial asignado: en solicitudes internas, quien la crea; en las del portal, el comercial asignado al cliente.
- No hay canal público: el cliente solo crea solicitudes desde el portal.

## 3. Estados de la solicitud

```mermaid
stateDiagram-v2
    [*] --> BLOQUEADA: cliente nuevo, mora o Siesa sin respuesta
    [*] --> PENDIENTE_PROGRAMACION: cliente existente al día
    BLOQUEADA --> PENDIENTE_COTIZACION: comercial, con motivo
    BLOQUEADA --> PENDIENTE_PROGRAMACION: comercial, con motivo<br/>(solo cliente verificado)
    BLOQUEADA --> RECHAZADA
    BLOQUEADA --> CERRADA
    PENDIENTE_COTIZACION --> COTIZADA: se envía cotización y contrato
    PENDIENTE_COTIZACION --> RECHAZADA
    PENDIENTE_COTIZACION --> CERRADA
    COTIZADA --> PENDIENTE_CREACION_SIESA: cliente nuevo acepta
    COTIZADA --> PENDIENTE_PROGRAMACION: cliente existente acepta
    COTIZADA --> RECHAZADA_CLIENTE: cliente rechaza con motivo
    COTIZADA --> RECHAZADA: comercial
    COTIZADA --> CERRADA: comercial
    RECHAZADA_CLIENTE --> PENDIENTE_COTIZACION: comercial renegocia
    RECHAZADA_CLIENTE --> RECHAZADA: no hay acuerdo
    PENDIENTE_CREACION_SIESA --> PENDIENTE_PROGRAMACION: cliente encontrado, al día
    PENDIENTE_CREACION_SIESA --> BLOQUEADA: cliente encontrado, con mora
    PENDIENTE_CREACION_SIESA --> RECHAZADA
    PENDIENTE_CREACION_SIESA --> CERRADA
    PENDIENTE_PROGRAMACION --> PENDIENTE_COTIZACION: manual, sin servicios activos
    PENDIENTE_PROGRAMACION --> EN_EJECUCION: primer viaje finalizado en báscula
    PENDIENTE_PROGRAMACION --> CERRADA: cierre manual
    PENDIENTE_PROGRAMACION --> RECHAZADA
    EN_EJECUCION --> CERRADA: cierre manual
    CERRADA --> [*]
    RECHAZADA --> [*]
```

- "Pendiente de programación" es la solicitud `PROGRAMADA` que aún tiene entregas por programar. Cuando ya tiene sus servicios se muestra como "Programada".
- `COTIZADA`, `PENDIENTE_CREACION_SIESA` y `EN_EJECUCION` solo los pone el sistema o el cliente, nunca el cambio manual.
- Todo cambio manual de estado exige motivo y queda en el historial.
- El estado `PENDIENTE` existe pero ningún flujo lo usa.

## 4. Solicitud bloqueada

```mermaid
flowchart TD
    A[Solicitud BLOQUEADA] --> B{¿Motivo?}
    B -->|Cliente nuevo| C[Comercial verifica datos y documentos]
    C --> D[Mueve a PENDIENTE DE COTIZACIÓN<br/>con motivo]
    B -->|Mora| E{Comercial decide}
    E -->|Decisión de cartera: aprobar| D
    E -->|Decisión de cartera: rechazar| F[RECHAZADA]
    E -->|Cambio manual con motivo| G[PENDIENTE DE COTIZACIÓN,<br/>PENDIENTE DE PROGRAMACIÓN,<br/>CERRADA o RECHAZADA]
    B -->|Siesa no respondió| H[Comercial actualiza la cartera<br/>y mueve el estado a mano]
```

- Un cliente nuevo no puede pasar a programación hasta estar creado en Siesa.
- Aprobar una solicitud con mora deja marcado que la mora fue aprobada.
- La solicitud bloqueada porque Siesa no respondió no se revalida sola: "Actualizar cartera" refresca el dato, pero el estado lo cambia el comercial.

## 5. Cotización y respuesta del cliente

```mermaid
sequenceDiagram
    actor Com as Comercial
    participant S as Sistema
    participant TE as Motor de plantillas
    actor Cli as Cliente (portal)

    Com->>S: Prepara la cotización (PENDIENTE DE COTIZACIÓN)
    S->>S: Valida cuenta de portal y tarifas vigentes
    Com->>TE: Previsualiza cotización y contrato (PDF)
    Com->>S: Envía al cliente
    S->>TE: Genera cotización y contrato
    TE-->>S: PDFs
    S-->>Cli: Correo con enlace a la solicitud (COTIZADA)
    Cli->>S: Descarga el contrato, lo firma y lo sube
    alt Acepta
        Cli->>S: Acepta (sin recogida: indica fecha, hora, vehículo y conductor)
        S->>S: Guarda tarifas negociadas y versiones de tarifa del cliente
        S->>S: Cliente nuevo: PENDIENTE DE CREACIÓN EN SIESA<br/>Cliente existente: PENDIENTE DE PROGRAMACIÓN
    else Rechaza
        Cli->>S: Rechaza con motivo obligatorio
        S->>S: RECHAZADA POR EL CLIENTE
        S-->>Com: Correo con el motivo
    end
```

- Requisitos para cotizar: el cliente tiene cuenta de portal; cada residuo tiene tarifa vigente con valor mayor a 0; si hay recogida, hay tarifa de vehículo.
- Si el comercial ajusta el total, debe explicar el ajuste en las observaciones.
- Motor de plantillas caído o con timeout: el estado no cambia. Datos del cliente faltantes (dirección, teléfono, correo): no se cotiza.
- Cada nueva cotización reemplaza los documentos generados antes.
- Al aceptar un cliente nuevo se avisa por correo a comercial y contabilidad.
- El cliente solo tiene un tipo de rechazo (renegociable). El rechazo definitivo (`RECHAZADA`) lo decide el comercial.
- Renegociación: comercial lleva la solicitud de `RECHAZADA_CLIENTE` a pendiente de cotización y envía una nueva cotización, o la cierra como `RECHAZADA`.

## 6. Pendiente de creación en Siesa

```mermaid
flowchart TD
    A[PENDIENTE DE CREACIÓN EN SIESA] -->|Se crea el cliente en Siesa fuera del sistema| B[Sync 6 AM, sync manual<br/>o botón Revalidar cliente]
    B --> C{¿Cliente encontrado?}
    C -->|No| A
    C -->|Sí| D{Cartera consultada en ese momento}
    D -->|Al día| E[PENDIENTE DE PROGRAMACIÓN]
    D -->|Mora| F[BLOQUEADA<br/>correo de cartera retenida]
    D -->|Siesa no responde| A
```

## 7. Programación

```mermaid
flowchart TD
    A[PENDIENTE DE PROGRAMACIÓN] --> B{¿Quién transporta?}
    B -->|Bioger recoge| C[Comercial confirma vehículo,<br/>conductor, fecha y hora]
    C --> D[Servicio programado]
    D -.-> D2[Añadir, reprogramar<br/>o cancelar vehículos]
    B -->|Cliente entrega con su flota| F[Cliente propone la entrega<br/>al aceptar o desde el portal]
    F --> G[Propuesta PENDIENTE]
    G --> H{¿Cliente verificado en Siesa?}
    H -->|No| I[Espera la creación en Siesa]
    I --> J
    H -->|Sí| J[Revisión de comercial]
    J -->|Aprueba, puede ajustar| K[Servicio creado<br/>correo y campana al cliente]
    J -->|Rechaza con motivo| L[Propuesta RECHAZADA<br/>el cliente puede proponer otra]
    G -.->|El cliente la cancela| M[Propuesta CANCELADA]
```

- Recogida Bioger: solo vehículos de Bioger activos, fecha desde hoy, dentro de la vigencia del contrato (si tiene fechas) y sin choque de horario. La cartera se actualiza al programar, pero la mora no impide programar.
- Una solicitud sin fechas de contrato se puede programar sin límite de vigencia.
- Una sola propuesta pendiente por solicitud, servicio o ruta.
- La solicitud vuelve a pendiente de cotización solo si no tiene servicios activos.
- Rutas fijas de Bioger: las paradas de clientes fuera de la vigencia de su contrato se excluyen y se marcan.

## 8. Servicios después de aprobar (flota propia)

```mermaid
flowchart TD
    A([Cliente con entrega aprobada]) --> B{¿Qué quiere hacer?}
    B -->|Entrega adicional| C[Propuesta de entrega adicional]
    B -->|Entrega recurrente| D[Propuesta recurrente<br/>días de la semana y vigencia]
    B -->|Cambiar fecha, vehículo o conductor| E[Propuesta de reemplazo]
    B -->|Pausar, reanudar o terminar recurrente| F[Se aplica de inmediato<br/>correo informativo al comercial]
    C --> G[Revisión de comercial]
    D --> G
    E --> G
    G -->|Aprueba| H[Servicio o ruta creada o reprogramada]
    G -->|Rechaza| I[Cliente notificado con el motivo]
```

- Las entregas adicionales y recurrentes solo se permiten dentro de la vigencia del contrato y con los residuos de la solicitud de referencia.

## 9. Ejecución y cierre

```mermaid
flowchart TD
    A[Servicio programado] --> B[Báscula: pesaje de entrada]
    B --> C[Descarga en celda de disposición]
    C --> D[Pesaje de salida o tara]
    D --> E[Tiquete de pesaje<br/>PDF y QR en el portal]
    E --> F[Primer viaje finalizado:<br/>EN EJECUCIÓN]
    F --> G{Avance en kg<br/>entregado vs solicitado}
    G -->|Dentro de la tolerancia| H[Aviso al comercial:<br/>se sugiere cerrar]
    G -->|Se entregó de más| I[Aviso de exceso]
    G -->|Todo pesado y falta| J[Vuelve a pendiente de programación<br/>aviso de faltante]
    H --> K[Comercial cierra a mano<br/>con motivo: CERRADA]
```

- El cierre nunca es automático. La tolerancia solo sirve para sugerir el cierre.
- No se puede cerrar mientras un vehículo esté en ruta o en báscula. Al cerrar se cancelan los servicios programados o confirmados.
- Si no quedan servicios activos, la solicitud vuelve a pendiente de programación.
- Al pasar a `RECHAZADA` se cancelan todas las propuestas pendientes; al pasar a `CERRADA` o volver a pendiente de cotización, solo las de entrega de la solicitud.
- El cliente ve el avance en la línea de tiempo del portal.

## 10. Decisiones confirmadas

1. El estado `PENDIENTE` se mantiene aunque ningún flujo lo use.
2. Una solicitud bloqueada porque Siesa no respondió no se revalida sola; la mueve el comercial.
3. Para la mora conviven la decisión de cartera y el cambio manual de estado.
4. La mora no impide confirmar la programación.
5. El rechazo definitivo es solo del comercial; el cliente rechaza con motivo y se puede renegociar.
