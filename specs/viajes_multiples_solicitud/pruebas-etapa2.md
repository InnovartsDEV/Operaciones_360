# Matriz de escenarios — Etapa 2

Spec: [spec.md § Etapa 2](./spec.md) · Plan: [plan.md fase 13](./plan.md)

Se recorre en local con `pnpm --filter api db:seed:etapa2` (T13.1). Tolerancia por defecto 5 %. Marcar **Resultado** con OK o la falla observada.

Recorrido automático por HTTP del 2026-10-27 (corrida `3MRM`): 21 escenarios OK. Las filas sin resultado quedan para la revisión manual en la interfaz (T13.4).

Datos base del script (`apps/api/scripts/seed-etapa2.ts`). Cada corrida usa un código nuevo (p. ej. `NMU5`) en placas, folios y clientes y archiva la corrida anterior (servicios cancelados, vehículos/solicitudes/rutas con baja lógica). La tabla final de la consola muestra los datos de la corrida.
- Báscula **E2-BASC** (80.000 kg), celda **E2-CELDA**, tratamiento **E2-TRAT** para un residuo RESPEL y uno no peligroso; tarifas asignadas a los clientes.
- Clientes: **C1** (contrato de A, D y E: hoy − 30 d → hoy + 60 d), **C2** (sin contrato), **C3** (solo la solicitud **F** CERRADA con contrato vencido hace 10 días).
- Solicitudes en `PROGRAMADA`: **A** (C1, 10.000 kg = 6.000 kg RESPEL + 4 t no peligroso), **B** (C2, 3.000 kg), **D** (C1, 20 bolsas: sin kg), **E** (C1 sin transporte, 5 t).
- Vehículos con servicios de hoy:
  - **V1** (pesaje de salida): A vehículo 1 (2.000 kg RESPEL, manifiesto) + B (3.000 kg), en `PENDIENTE_INGRESO`.
  - **V2** (tara 8.000 kg): A vehículo 2 (6 t), en `PENDIENTE_INGRESO`.
  - **V3** (pesaje de salida): A vehículo 3 (1.000 kg RESPEL, manifiesto) + parada de la ruta fija **R1** (C1, 1.000 kg), en `PENDIENTE_INGRESO`.
  - **V4** (pesaje de salida): D (20 bolsas), en `PENDIENTE_INGRESO`. Es también el vehículo de la ruta **R2** (parada de C3, fuera de vigencia).
  - **VC1** (flota de C1): entrega de E (2 t declaradas) + entrega adicional de E (1.000 kg), en `PROGRAMADO` para registrar la llegada.
- Si el API ya estaba corriendo, los viajes de báscula se abren al buscar la placa en báscula (o al reiniciar el API).

## Reparto en báscula

| # | Escenario | Pasos | Esperado | Resultado |
|---|---|---|---|---|
| R-02 | Viaje compartido | V1: entrada 21.000, salida 16.500 (neto 4.500) | A 1.800, B 2.700; suma 4.500; A y B pasan a `EN_EJECUCION` con el tiquete en el motivo | OK (API, corrida 3MRM) |
| R-08 | Vehículo con tara | V2: entrada 14.000 | Neto 6.000 al ingreso; reparto (A 6.000) al confirmar descarga | OK (API, corrida 3MRM) |
| R-03 | Con ruta fija | V3: neto 1.800 | A 900, R1 900; A suma solo 900 | OK (API, corrida 3MRM) |
| R-04 | Entrega del cliente + adicional | Registrar llegada de VC1; neto 2.700 | Fuente `CLIENTE`; E 1.800, adicional 900; E suma solo 1.800 | OK (API, corrida 3MRM) |
| R-05 | Sin kg convertibles | V4: ingreso de D sin digitar kg | Rechazado con "Digita los kg declarados…"; al digitar 450 se registra con fuente `BASCULA` | OK (API, corrida 3MRM) |
| R-06 | Operador corrige | En otro ingreso, cambiar el sugerido (p. ej. 2.000 → 2.500) | Fuente `BASCULA`; auditoría `declaredKgOverrides` con sugerido y digitado | OK (API, corrida 3MRM) |
| R-07 | Varias entradas mismo día | Tras R-02, agregar a A otro vehículo en V1 para hoy, recolectar y pesar | `tripNumber` 2 para V1, tiquete distinto, reparto solo de ese viaje | OK (API, corrida 3MRM) |
| R-09 | Redondeo | Viaje con tres entradas de 1.000 kg declarados; neto 1.000 | 333,33 / 333,33 / 333,34 (cubierto también por pruebas Jest) | |
| R-10 | Neto 0 | Entrada = salida | Todas las entradas 0; sin error | |
| R-11 | Tiquete y exportación | PDF del viaje R-02 y exportación Excel del día | Fila "Reparto neto" en el tiquete; columnas `kg_declarados`, `fuente_kg_declarados`, `peso_neto_asignado` al final del Excel | OK (API, corrida 3MRM) |

## Avance, estado y avisos

| # | Escenario | Pasos | Esperado | Resultado |
|---|---|---|---|---|
| P-01 | Primer pesaje | Tras R-02 | A `EN_EJECUCION`; avance 1.800/10.000 (18 %) en detalle, lista y portal | OK (API, corrida 3MRM) |
| P-04 | Faltante sin vehículos | Tras R-02, R-08 y R-03 | A = 8.700 (87 %), sin vehículos pendientes: pendiente de programación + correo `SHORTFALL`; banner rojo | OK (API, corrida 3MRM) |
| P-05 | Reactivar tras faltante | Agregar vehículo a A | Pendiente de programación en falso; diálogo muestra "Faltan 1.300 kg" y capacidad | OK (API, corrida 3MRM) |
| P-02 | Sugerencia de cierre | Pesar ese vehículo con neto ≥ 800 | ≥ 95 %: correo `CLOSE_SUGGESTED` una vez; banner verde; **no** cierra | OK (API, corrida 3MRM) |
| P-03 | Excedente | Seguir pesando hasta superar 10.000 | Correo `OVERAGE` una vez; excedente en panel | OK (API, corrida 3MRM) |
| P-06 | Solicitado nulo | Tras R-05 | D sin % ni sugerencia; correo `ALL_WEIGHED` | OK (API, corrida 3MRM) |
| P-07 | Tolerancia 0 % | Configurar 0 % en ajustes y repetir P-02 | Sin sugerencia hasta llegar al 100 % | |
| P-08 | Avisos repetidos | Otro pesaje tras P-02 | No reenvía `CLOSE_SUGGESTED` | OK (API, corrida 3MRM) |
| P-09 | Sin correos comerciales | Vaciar correos comerciales y provocar un aviso | Log de omisión; el flujo sigue | |
| P-10 | Residuo fuera de solicitud | En un ingreso libre, registrar un residuo que no esté en A | Suma al total como "Otros residuos" | |
| P-11 | Entrega del cliente | Tras R-04 | E `EN_EJECUCION` 1.800/5.000; portal muestra avance | OK (API, corrida 3MRM) |

## Cierre manual

| # | Escenario | Pasos | Esperado | Resultado |
|---|---|---|---|---|
| C-01 | Con vehículo en báscula | Cerrar A con V1 `PENDIENTE_INGRESO` | 409 indicando el vehículo | |
| C-02 | Con vehículos programados | Cerrar A con V3 `PROGRAMADO` | `CERRADA` con motivo; V3 `CANCELADO`; propuestas pendientes canceladas | OK (API, corrida 3MRM) |
| C-03 | Sin motivo | Cerrar sin motivo | 400 | OK (API, corrida 3MRM) |
| C-04 | Permiso | Usuario sin `wasteRequest:update` | Botón oculto; API 403 | |
| C-05 | Sin cierre automático | Pesar todos los vehículos de B al 100 % | B sigue `EN_EJECUCION` hasta cierre manual | OK (API, corrida 3MRM) |
| C-06 | Cancelar último vehículo | En A con todo pesado, cancelar un vehículo pendiente | No cierra; recalcula pendiente/avisos | |

## `EN_EJECUCION` en el resto del sistema

| # | Escenario | Esperado | Resultado |
|---|---|---|---|
| X-01 | Agregar, reprogramar y cancelar vehículo en `EN_EJECUCION` | Permitido | |
| X-02 | Cliente propone entrega de E en `EN_EJECUCION`; comercial aprueba | Permitido | |
| X-03 | Entrega adicional/recurrente con referencia a A en `EN_EJECUCION` | Permitido | |
| X-04 | Atraso de un vehículo en `EN_EJECUCION` | Badge de atraso | |
| X-05 | Lista, filtro y badge interno | "En ejecución" + % | |
| X-06 | Portal: lista, detalle, línea de tiempo, campana | "En ejecución" + avance | |
| X-07 | Herramientas de IA y exportaciones | Reconocen el estado | |
| X-08 | Cambio de estado manual a `EN_EJECUCION` | No ofrecido; API 400 | |

## Vigencia del contrato

| # | Escenario | Esperado | Resultado |
|---|---|---|---|
| V-01 | Programar A con fecha > fin de contrato | 400 en la fila con la vigencia | |
| V-02 | Agregar vehículo a A fuera de vigencia | 400 | OK (API, corrida 3MRM) |
| V-03 | Reprogramar vehículo de A fuera de vigencia | 400 | |
| V-04 | Aprobar propuesta de E ajustando fecha fuera | 400, ningún servicio creado | |
| V-05 | Reprogramar entrega del cliente fuera | 400 | |
| V-06 | Programar B (C2 sin contrato) en cualquier fecha | Permitido | |
| V-07 | Abrir la programación del día (ruta R2, parada de C3) | Sin servicio para C3; log; aviso "Fuera de vigencia del contrato" en la programación | OK (API, corrida 3MRM) |
| V-08 | Editar R1 sin fecha de fin (o más allá de hoy + 60 d) | Guarda y muestra toast de advertencia por C1 | |

## Regresión rápida (Etapa 1 y báscula)

| # | Escenario | Esperado | Resultado |
|---|---|---|---|
| G-01 | Criterios 1–10 de la Etapa 1 | Siguen cumpliéndose salvo cierre automático (ahora manual) | |
| G-02 | Llegada de vehículo del cliente a báscula | Abre viaje y pesa igual | |
| G-03 | Portal del conductor: salida, recolección, descarga | Sin cambios | |
| G-04 | Tiquete con QR del portal | Sigue funcionando | |
