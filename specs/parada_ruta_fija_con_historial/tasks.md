# Requisitos EARS por tarea — Mensaje al quitar parada de ruta fija con historial

Spec: [`spec.md`](./spec.md) · Plan: [`plan.md`](./plan.md)

Plantillas usadas:

- **Ubicuo:** El sistema deberá …
- **Evento:** Cuando <evento>, el sistema deberá …
- **Estado:** Mientras <estado>, el sistema deberá …
- **No deseado:** Si <condición>, entonces el sistema deberá …
- **Opcional:** Donde <característica>, el sistema deberá …

---

## Fase 1 — Contrato compartido

### T1.1 Mensaje

- **T1.1-R1** (Ubicuo) `@repo/shared` deberá exportar una función que arme el mensaje con los nombres de los clientes, en singular o plural.
- **T1.1-R2** (Ubicuo) El prefijo del mensaje deberá estar en `SCHEDULED_SERVICE_MESSAGE_PREFIXES` para que el frontend lo muestre sin traducir.

## Fase 2 — API

### T2.1 Repositorio

- **T2.1-R1** (Ubicuo) El repositorio deberá devolver los ids de las paradas que tienen al menos un servicio o una exclusión.
- **T2.1-R2** (No deseado) Si el borrado de paradas viola una llave foránea, entonces el repositorio deberá lanzar un error de dominio en vez del error de Prisma.

### T2.2 Servicio

- **T2.2-R1** (No deseado) Si una parada que se quita tiene historial, entonces el sistema deberá responder 409 con el mensaje y los nombres de los clientes, sin modificar la ruta.
- **T2.2-R2** (Estado) Mientras las paradas que se quitan no tengan historial, el sistema deberá guardar la ruta como hoy.
- **T2.2-R3** (No deseado) Si el repositorio lanza el error de dominio, entonces el sistema deberá responder 409 con el mensaje sin nombres.

## Fase 3 — Verificación

- **T3.1-R1** (Ubicuo) `pnpm check-types`, lint api y `pnpm --filter api test` deberán terminar sin errores nuevos.
- **T3.2-R1** (Evento) Cuando el usuario revise la funcionalidad, los criterios 1–3 del spec deberán cumplirse.
