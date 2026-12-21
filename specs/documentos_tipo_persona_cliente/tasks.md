# Requisitos EARS por tarea — Documentos del cliente según tipo de persona

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Requisitos transversales

- **TX-R1** (Estado) Mientras un cliente no tenga tipo de persona o sea `JURIDICA`, el sistema deberá pedirle exactamente los mismos documentos que antes de esta spec.
- **TX-R2** (Estado) Mientras un documento no tenga `cuandoPersonaNatural`, el sistema deberá aplicar su `cuando` a ambos tipos de persona.
- **TX-R3** (Estado) Mientras el cliente esté verificado en Siesa, el sistema deberá pedir al solicitar solo el RUT, sin importar el tipo de persona.

---

## Fase 1 — Datos y contratos

### T1. Schema Prisma + migración

- **T1-R1** (Ubicuo) La base de datos deberá tener el enum `TipoPersona` con `NATURAL` y `JURIDICA`.
- **T1-R2** (Ubicuo) `clients` deberá tener `person_type` nullable, sin valor por defecto.
- **T1-R3** (Ubicuo) La migración no deberá borrar ni cambiar ninguna columna existente.

### T2. Shared

- **T2-R1** (Ubicuo) `@repo/shared` deberá exportar `TIPO_PERSONA` y sus etiquetas ("Persona natural", "Persona jurídica").
- **T2-R2** (Ubicuo) Los schemas de crear y editar cliente deberán aceptar `personType` opcional y nullable; el de registro del portal deberá exigirlo.
- **T2-R3** (Ubicuo) `@repo/shared` deberá exportar `effectiveCuandoFor`, que devuelva `cuandoPersonaNatural` cuando el tipo sea `NATURAL` y ese atributo tenga valor, y `cuando` en cualquier otro caso, respetando la regla del RUT.
- **T2-R4** (Ubicuo) El valor `NO_APLICA` deberá existir solo como opción de `cuandoPersonaNatural`.

### T3. Catálogo: atributo nuevo

- **T3-R1** (Ubicuo) El tipo de parámetro `DOCUMENTO_REQUERIDO` deberá tener el atributo SELECT opcional `cuandoPersonaNatural`, y `cuando` deberá rotularse "¿Cuándo se pide? (persona jurídica)".
- **T3-R2** (Evento) Cuando se ejecute el script de actualización, el sistema deberá agregar la definición del atributo a toda organización que no la tenga, sin cambiar valores de parámetros.
- **T3-R3** (Ubicuo) El seed deberá dejar `CAMARA_COMERCIO` y `CEDULA_REP_LEGAL` en `NO_APLICA` para persona natural.

---

## Fase 2 — API

### T4. Clientes

- **T4-R1** (Evento) Cuando se cree o edite un cliente desde `/clients` o el asistente IA, el sistema deberá guardar `personType` si llega.
- **T4-R2** (Evento) Cuando un cliente se registre en el portal, el sistema deberá guardar el tipo de persona elegido.
- **T4-R3** (Ubicuo) La sincronización con Siesa no deberá modificar `personType`.
- **T4-R4** (Ubicuo) Las respuestas de cliente deberán incluir `personType`.

### T5. Derivación del catálogo por tipo

- **T5-R1** (Opcional) Donde se indique tipo de persona, la derivación del catálogo deberá usar el "cuándo" efectivo de ese tipo; sin tipo, deberá usar `cuando`.
- **T5-R2** (No deseado) Si el "cuándo" efectivo es `NO_APLICA`, entonces la derivación deberá excluir el documento.

### T6. Solicitud y cotización

- **T6-R1** (Evento) Cuando se haga el precheck de un cliente no verificado, el sistema deberá devolver los documentos obligatorios según su tipo de persona y el `personType`.
- **T6-R2** (No deseado) Si al enviar la solicitud falta un documento obligatorio para el tipo de persona del cliente, entonces el sistema deberá responder 400 como hoy.
- **T6-R3** (Evento) Cuando el cliente autorice una cotización, el sistema deberá exigir los documentos de cotización obligatorios según su tipo de persona.

---

## Fase 3 — Web

### T7. Cliente

- **T7-R1** (Ubicuo) El formulario de cliente deberá tener un selector de tipo de persona, obligatorio al guardar, y mostrar "Sin definir — se trata como jurídica" en clientes que no lo tengan.
- **T7-R2** (Ubicuo) El registro del portal deberá pedir el tipo de persona.
- **T7-R3** (Ubicuo) La tabla de clientes, la ficha del cliente y el detalle de la solicitud deberán mostrar el tipo de persona.

### T8. Documentos en wizard, panel y edición

- **T8-R1** (Ubicuo) El wizard (interno y portal) deberá mostrar documentos obligatorios y de apoyo según el tipo de persona devuelto por el precheck.
- **T8-R2** (Ubicuo) El panel de documentos, la edición de documentos y la autorización de cotización del portal deberán clasificar los documentos según el tipo de persona del cliente de la solicitud.
- **T8-R3** (Ubicuo) La pantalla de parámetros deberá permitir configurar `cuandoPersonaNatural`, incluida la opción "No se pide".

---

## Fase 4 — Verificación

### T9. Verificación final

- **T9-R1** (Ubicuo) shared, api y web deberán compilar sin errores de tipos.
- **T9-R2** (Ubicuo) La suite jest existente de api deberá pasar.
- **T9-R3** (Ubicuo) La revisión manual deberá cubrir: cliente sin tipo, natural nuevo, jurídico nuevo, verificado en Siesa, autorización de cotización por tipo y configuración del atributo.
