# Flujos del cliente (Bioger 360)

Documento para revisión. Refleja el flujo **acordado** con negocio. Donde difiere de lo que hace hoy el código se marca con 🔶 (pendiente de implementar).

## 1. Cómo llega un cliente al sistema

```mermaid
flowchart TD
    A([Cliente nuevo]) --> B{¿Cómo entra?}
    B -->|Se registra solo| C[/portal/registro<br/>rechaza documento o email ya existente/]
    B -->|Lo crea comercial| D[/clients<br/>alta manual/]
    D --> E[Invitación al portal<br/>POST clients/:id/portal-access]
    C --> F[Cliente con cuenta de portal]
    E --> F
    F --> G[Cliente local<br/>siesaVerified = false]
    H[(Siesa ERP)] -->|🔶 Sync diario 6 AM (por crear)<br/>por código o documentNumber| I[siesaVerified = true<br/>cliente existente]
    G -.->|El sync lo encuentra| I
```

- "Cliente nuevo" = `siesaVerified = false`. "Cliente existente" = `siesaVerified = true`.
- Los clientes creados localmente siempre empiezan sin verificar.

## 2. Entrada de la solicitud según el cliente

```mermaid
flowchart TD
    A([Cliente crea la solicitud y envía los datos]) --> B{¿Cliente verificado en Siesa?}
    B -->|No - cliente nuevo| C[BLOQUEADA<br/>motivo: cliente nuevo sin validar en Siesa<br/>sin chequeo de cartera]
    B -->|Sí - cliente existente| D{¿Cartera en Siesa?}
    D -->|Al día| E[PENDIENTE DE PROGRAMACIÓN<br/>entra directo, sin cotización]
    D -->|Mora confirmada| F[BLOQUEADA<br/>motivo: mora]
    D -->|Siesa no responde| G[BLOQUEADA<br/>motivo: Siesa inaccesible]
    C --> H[Comercial verifica los datos]
    H --> I[Comercial la mueve a<br/>PENDIENTE DE COTIZACIÓN]
    E -.->|Opcional, manual| J[Comercial la mueve a<br/>PENDIENTE DE COTIZACIÓN u otro estado]
```

- Cliente nuevo: documentos requeridos RUT y los demás del flujo de borrador.
- Cliente existente: documento requerido RUT.
- 🔶 Hoy el cliente nuevo nace PENDIENTE (no BLOQUEADA) y el existente al día nace PENDIENTE (no pendiente de programación).

## 3. Estados de la solicitud

```mermaid
stateDiagram-v2
    [*] --> BLOQUEADA: cliente nuevo, mora o Siesa caído
    [*] --> PENDIENTE_PROGRAMACION: cliente existente al día
    BLOQUEADA --> PENDIENTE_COTIZACION: comercial verifica y mueve
    BLOQUEADA --> RECHAZADA
    PENDIENTE_COTIZACION --> COTIZADA: se genera cotización y contrato
    PENDIENTE_PROGRAMACION --> PENDIENTE_COTIZACION: manual, si hace falta
    COTIZADA --> PENDIENTE_CREACION_SIESA: cliente acepta y sube contrato<br/>(cliente nuevo)
    COTIZADA --> PENDIENTE_PROGRAMACION: cliente acepta<br/>(cliente existente)
    COTIZADA --> RECHAZADA_CLIENTE: cliente rechaza y explica el motivo
    COTIZADA --> RECHAZADA: cliente rechaza definitivamente
    RECHAZADA_CLIENTE --> PENDIENTE_COTIZACION: comercial renegocia
    RECHAZADA_CLIENTE --> RECHAZADA: no hay acuerdo
    PENDIENTE_CREACION_SIESA --> PENDIENTE_PROGRAMACION: sync 6 AM encuentra al cliente
    PENDIENTE_PROGRAMACION --> CERRADA: pesaje / cierre automático
    PENDIENTE_PROGRAMACION --> RECHAZADA
    CERRADA --> [*]
    RECHAZADA --> [*]
```

- "PENDIENTE_CREACION_SIESA" es nombre provisional (el negocio recuerda algo como "pendiente de creación y validación").
- 🔶 Hoy "pendiente de programación" se representa como `PROGRAMADA` + `pendienteDeProgramacion`, y "pendiente de creación en Siesa" como `BLOQUEADA` con un motivo.
- `COTIZADA` y el paso a programación solo los mueve el sistema o el cliente, no el cambio manual.

## 4. Cliente nuevo: de punta a punta

```mermaid
sequenceDiagram
    actor Cli as Cliente nuevo (portal)
    participant S as Sistema
    actor Com as Comercial
    participant TE as Motor de plantillas
    participant Siesa as Siesa (sync 6 AM)

    Cli->>S: Crea la solicitud y envía datos y documentos
    S->>S: BLOQUEADA (cliente nuevo, sin chequeo de cartera)
    Com->>S: Verifica datos y documentos
    Com->>S: Mueve a PENDIENTE DE COTIZACIÓN
    Com->>S: Genera cotización (requiere cuenta de portal)
    S->>TE: Cotización + contrato
    TE-->>S: PDFs generados
    S-->>Cli: Correo con enlace a /portal/:id, estado COTIZADA
    Cli->>S: Descarga contrato, lo firma y lo sube
    Cli->>S: Acepta la cotización
    S->>S: PENDIENTE DE CREACIÓN EN SIESA
    Note over S,Siesa: Se crea el cliente en Siesa fuera del sistema
    Siesa-->>S: 🔶 Cron diario 6 AM (aún no existe) sincroniza clientes
    S->>S: El cliente aparece, siesaVerified = true
    S->>S: PENDIENTE DE PROGRAMACIÓN
    Note over S: Sigue el flujo de programación (sección 7)
```

- Rechazo del cliente: ver sección 4.1.

### 4.1 Rechazo de la cotización y renegociación

```mermaid
flowchart TD
    A[COTIZADA<br/>cliente revisa cotización y contrato] --> B{Decisión del cliente}
    B -->|Acepta| C[Sigue el flujo de la sección 4]
    B -->|Rechaza, pero se puede negociar| D[RECHAZADA_CLIENTE<br/>motivo obligatorio escrito por el cliente]
    B -->|Rechaza definitivamente| E[RECHAZADA<br/>motivo obligatorio]
    D --> F[Comercial lee el motivo<br/>y contacta al cliente]
    F --> G{¿Hay forma de renegociar?}
    G -->|Sí| H[PENDIENTE DE COTIZACIÓN]
    H --> I[Comercial genera nueva cotización<br/>reemplaza la anterior]
    I --> A
    G -->|No| E
```

- El cliente siempre dice por qué rechaza. Comercial ve ese motivo antes de renegociar.
- Cada nueva cotización reemplaza los documentos generados antes.
- Rechazo definitivo (`RECHAZADA`) es estado final: no se renegocia.
- Motor de plantillas caído o con timeout: 503 y el estado no cambia. Datos faltantes del cliente (dirección, teléfono, correo): 422.

## 5. Cliente existente: de punta a punta

```mermaid
flowchart TD
    A([Cliente existente crea la solicitud]) --> B[Chequeo de cartera en Siesa]
    B -->|Al día| C[PENDIENTE DE PROGRAMACIÓN]
    B -->|Mora confirmada| D[BLOQUEADA]
    B -->|Siesa no responde| E[BLOQUEADA]
    C --> F{¿Hay recogida de Bioger?}
    F -->|Sin recogida| G[Comercial programa directo<br/>sin cotización ni contrato]
    F -->|Con recogida| H[Programación de Bioger<br/>sección 7]
    C -.->|Manual si hace falta| I[PENDIENTE DE COTIZACIÓN<br/>cotización, contrato y aceptación]
    I --> C
    D --> J[Comercial valida y decide<br/>con comentario obligatorio]
    J --> K[PENDIENTE DE COTIZACIÓN<br/>o PENDIENTE DE PROGRAMACIÓN]
    E --> M[Revalidar cliente]
    M -->|Cartera limpia| C
    M -->|Sigue fallando| E
```

🔶 Punto abierto: cómo se aplica a clientes a crédito y a solicitudes sin recogida (se asumió: pago de contado, programación directa por comercial).

## 6. Cliente con mora o Siesa inaccesible

```mermaid
flowchart TD
    A[Solicitud BLOQUEADA<br/>cliente existente] --> B{¿Motivo?}
    B -->|Mora confirmada| C[Comercial valida la situación]
    C --> D{Comercial decide moverla}
    D -->|Seguir con cotización| E[PENDIENTE DE COTIZACIÓN]
    D -->|Ya está acordado| F[PENDIENTE DE PROGRAMACIÓN]
    E -.->|Comentario obligatorio:<br/>por qué la mueve| G[(Queda en el historial<br/>de estados)]
    F -.-> G
    B -->|Siesa no responde| H[Revalidar cliente]
    H --> I{¿Cartera limpia?}
    I -->|Sí| J[PENDIENTE DE PROGRAMACIÓN]
    I -->|No| A
```

- La mora no se rechaza ni aprueba con un flujo aparte: comercial la mueve manualmente a pendiente de cotización o de programación, y siempre debe dejar un comentario con el motivo.
- Revalidación automática tras el sync de Siesa: hoy el sync es manual (🔶 el cron de las 6 AM no existe).

## 7. Programación: recogida Bioger vs entrega propia del cliente

```mermaid
flowchart TD
    A[Solicitud en PENDIENTE DE PROGRAMACIÓN] --> B{¿Quién transporta?}
    B -->|Bioger recoge| C[Comercial confirma programación<br/>confirmScheduling]
    C --> D[Re-chequea cartera<br/>calcula carga]
    D --> E[Servicio programado<br/>vehículo y conductor de Bioger]
    B -->|Cliente entrega con su flota| F[Cliente propone fecha, vehículo y conductor<br/>desde el portal]
    F --> G[Propuesta PRG-NNNNNN PENDIENTE]
    G --> H{¿Cliente verificado en Siesa?}
    H -->|No| I[Propuesta en espera<br/>solicitud en pendiente de creación en Siesa]
    H -->|Sí| J[Revisión de comercial / admin]
    I -->|Sync 6 AM| J
    J -->|Aprueba| K[Se crea servicio o ruta<br/>correo + campana al cliente]
    J -->|Rechaza con motivo| L[Propuesta RECHAZADA<br/>cliente puede proponer otra]
    F -.->|El cliente la cancela| M[Propuesta CANCELADA]
```

- Una sola propuesta pendiente por objetivo (solicitud, servicio o ruta).
- Si la solicitud pasa a RECHAZADA se cancelan todas las propuestas pendientes; si pasa a CERRADA solo las de entrega de solicitud.

## 8. Servicios después de aprobar (flota propia)

```mermaid
flowchart TD
    A([Cliente con servicio aprobado]) --> B{¿Qué quiere hacer?}
    B -->|Entrega adicional| C[Nueva propuesta ENTREGA_ADICIONAL]
    B -->|Entrega recurrente| D[Propuesta ENTREGA_RECURRENTE<br/>días de la semana + vigencia]
    B -->|Cambiar fecha, vehículo o conductor| E[Propuesta de reemplazo]
    B -->|Pausar, reanudar o terminar ruta recurrente| F[Se aplica sin aprobación<br/>correo informativo a comercial]
    C --> G[Revisión y aprobación]
    D --> G
    E --> G
    G -->|Aprueba| H[Servicio o ruta creada / reprogramada]
    G -->|Rechaza| I[Cliente notificado con el motivo]
```

## 9. Ejecución y cierre

```mermaid
flowchart LR
    A[Servicio programado] --> B[Llega a báscula<br/>pesaje de entrada]
    B --> C[Descarga en celda de disposición]
    C --> D[Pesaje de salida / tara<br/>si el vehículo lo requiere]
    D --> E[Tiquete de pesaje<br/>PDF + QR en el portal]
    E --> F[Cierre automático<br/>solicitud CERRADA]
    F --> G[Cliente ve el avance en la línea de tiempo del portal]
```

## 10. Qué falta validar

0. Rechazo de cotización: ¿el cliente elige entre "rechazar y renegociar" y "rechazar definitivamente", o solo rechaza y comercial decide si lo cierra como RECHAZADA? ¿Se guarda historial de cotizaciones anteriores?
1. Nombre exacto del estado "pendiente de creación (y validación) en Siesa". ¿Estado propio o BLOQUEADA con motivo?
2. Cliente existente a crédito: ¿entra igual directo a pendiente de programación o conserva el camino con estudio de crédito?
3. Cliente existente sin recogida: ¿programa comercial directo, sin cotización ni contrato?
4. Cliente con mora: ¿comercial también puede rechazarla (RECHAZADA) o solo moverla hacia adelante con comentario?
5. Cron de sync Siesa a las 6 AM: no existe, hay que crearlo (hoy el sync es manual, `GET /siesa/clients/sync`).
6. Cliente nuevo con entrega propia: ¿puede proponer entrega antes de estar en Siesa o solo después?
