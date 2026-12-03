# Traspaso · estandarización del modelo de datos

Punto de partida para seguir el trabajo en una sesión nueva. Actualizado: 2026-12-02.

## Qué es esto

Operations360 hoy está pensado para la operación de residuos de Bioger. Va a entrar otra empresa que **no** maneja residuos.
Antes de construir funciones de TMS se está **estandarizando la base de datos**: un núcleo genérico de transporte y una extensión de residuos que solo usa la empresa que la necesita.
Bioger 360 no se puede romper.

| Documento | Para qué |
|---|---|
| [plan.md](plan.md) | Plan por dominios (D0 a D6), garantías, controles, riesgos, hallazgos y decisiones abiertas |
| [convenciones-bd.md](convenciones-bd.md) | Estándar de base de datos, medido contra el estado actual |
| [inventario-indices.md](inventario-indices.md) | Índices parciales y CHECK de hoy, a qué tabla van y cómo se recrean (F1.4) |
| [mapa-tablas.md](mapa-tablas.md) | Cada tabla de hoy: a qué tabla va, en qué capa y qué cambio necesita. Sus nombres mandan sobre los del plan y del modelo ER |
| Modelo ER (v4) | https://claude.ai/artifact/XwtBQc27JYtMKz7FtFwJqd |

## Dónde se trabaja

- **Este clon** (`operations360/Operations360-estandar`): repositorio propio con su `.git`, rama `feat/modelo-estandar` y **sin remoto**. El dueño lo subirá después a un repo privado suyo. **Nunca se sube a `InnovartsDEV/Operations-360`.**
- El repo de la empresa (`operations360/AuthModule`) está en `main`. La liquidación en curso quedó en commit local `4cbe062`, en la rama `feat/liquidacion-clientes`. No se toca desde aquí.
- Commits: solo cuando el dueño lo pide. Push: nunca, salvo que lo pida.

## Entorno de pruebas

| Pieza | Cómo |
|---|---|
| Base de pruebas | `docker compose --profile estandar up -d postgres-estandar` · puerto 5433 · usuario, clave y base `estandar` |
| Volver al punto de partida | `powershell -File scripts/modelo-estandar/reset.ps1`: borra el schema, restaura `dumps/estandar-con-casos-2026-11-24.dump` y aplica las migraciones de la rama |
| API de la rama | Desde `apps/api`: `DATABASE_URL=postgresql://estandar:estandar@localhost:5433/estandar?schema=public`, `REDIS_URL=redis://localhost:6379/1`, `PORT=3001`, `pnpm exec nest start`. Redis es el contenedor `authmodule-redis-1` |
| Usuario de prueba | `qa.estandar@local.test` / `Estandar#2026x` (admin de BIOGER y superadmin), **solo en la base de pruebas**. En el dump es `user`; `reset.ps1` lo deja como superadmin |
| Conductores de prueba | `conductor.a@local.test`, `conductor.b@local.test`, `carlos.rojas@example.com`, clave `Conductor#2026x` |
| Casos de prueba | `scripts/modelo-estandar/casos/` (01 a 04 crean datos; 05 comprueba que Siesa sea opcional; 06 comprueba los módulos por organización) |
| Controles | `baseline.sql` (foto de datos), `api-snapshot.sh` (foto de la API, que depende de la fecha: se compara el mismo día) |
| Pruebas | `pnpm --filter api test`: 83 suites, 1027 pruebas en verde al 2026-11-29. Incluye la revisión del SQL escrito a mano contra `schema.prisma` (F1.6): si un renombre deja una consulta con un nombre viejo, falla con archivo y línea |

Nota de Windows: el hook de un plugin exige Git Bash, que no está instalado. Por eso fallan la herramienta Bash, las preguntas con diálogo y a veces Grep. Se trabaja con PowerShell.

## Hecho

| Commit | Qué |
|---|---|
| `dfc9e79` | Entorno de pruebas, plan, scripts de casos y controles |
| `78573ee` | D1: `organization_modules` y `sequence_counter` (consecutivos genéricos, ya usados por el código) |
| `b5c6871` | D1: Siesa **opcional por organización** (`organization_integration`). `service_number` único por organización |
| `9a24cd2` | Estándar de base de datos (`convenciones-bd.md`) |

## Decisiones tomadas

- Núcleo genérico más extensión de residuos 1:1, módulos activables por empresa.
- `Trip` = jornada de un vehículo en una fecha, con varias paradas de descarga, cada una con su pesaje.
- Documentos de vehículo, conductor y transportadora: 3 llaves foráneas opcionales con un CHECK que exige exactamente una.
- Propuestas de entrega → `ScheduleProposal` genérica. Ventanas de entrega → `ReceivingWindow`.
- `Party` separado de `Client`.
- Modelos en inglés y en singular; columnas en snake_case.
- Se conservan los ids, la API no cambia y las pruebas de dominio no se modifican.
- Siesa es una integración opcional para todas las empresas. Las credenciales siguen en variables de entorno.

## Siguiente paso

1. E1 a E4 aprobados el 2026-11-27 (`convenciones-bd.md` §10): tablas en plural, enums en inglés con traducción en la API, `timestamptz`, `organization_id` a UUID ya.
2. D1 terminado el 2026-11-29 (F1.1 a F1.6 y D1.7, ver `plan.md`). Queda:
   - Contracción de D1: hecha el 2026-12-02 (ver item 29).
   - Pantalla de módulos: hecha el 2026-12-02 (ver item 31).
3. D2 terminado el 2026-11-29 (F2.0 a F2.7, ver `plan.md`): `item_types`, `waste_treatments`, `parties`, `clients` + `client_waste_profiles`, `locations`. H8 corregido.
4. D3 terminado el 2026-11-30 (F3.1 a F3.7 y H11, ver `plan.md`): `carriers` (+ `is_own_fleet`), `crew_members`, `vehicle_assignments`, `resource_documents` (el JSON `vehicles.documents` desaparece), equipos sin placa en `vehicles` (`internal_code`, `usage_unit`, capacidades, `owner_party_id`), `scales.location_id`. Catálogos de flota en `GET /api/vehicles/catalogs`. Placa, configuración de ejes y tara son exigencias por empresa (`organization_fleet_settings`): Bioger las tiene todas activas, una empresa nueva ninguna; el superadmin las cambia con `PATCH /api/admin/organizations/:id/fleet-settings`. Queda:
   - Pantalla de superadmin para módulos y configuración de flota: hecha el 2026-12-02 (ver item 31).
   - Pantalla de documentos de conductores y transportadoras (la tabla ya los admite). El dueño todavía no sabe qué documentos controla Gan Dynamic (2026-11-30): se deja como está.
   - Combinaciones de tractocamión con remolque, en D5 con los viajes.
5. D4 terminado el 2026-11-30 (F4.1 a F4.5, ver `plan.md`): `orders` + `order_wastes`, `order_lines` + `order_line_wastes`, `order_documents` (H10 corregido), `order_drafts`, `order_notification_settings`, `order_waste_generators` y `order_status_changes` (historial con trigger). Estados sin cambio (P3). Las direcciones de recolección pasan a `locations` en D5.
6. D5 va por pasos (ver `plan.md`). D5.1 terminado el 2026-11-30: rutas fijas → `route_templates` (+ paradas, líneas, tripulación), `route_exceptions`, `receiving_windows` (+ líneas) y `schedule_proposals` (+ ítems y líneas), con llaves nuevas a clientes, pedidos y unidades de medida. La foto de la API ahora cubre 507 rutas (incluido el portal del conductor) y crea los servicios automáticos en orden; `compare-snapshots.py` compara. El "antes" se saca con el código de D4 en un worktree y solo vale el mismo día. Hallazgo H13 (ruta del servidor en un error de fotos) anotado, sin corregir.
7. D5.2 terminado el 2026-11-30: `trips` (uno por vehículo y día, fecha de fin opcional para viajes de varios días) y `scheduled_services` → `trip_stops` (mismos ids, `trip_id` y `kind`), con resultados, evidencias y tripulación renombrados. Un trigger pone cada parada en su viaje y otro borra el viaje que queda vacío, así que el código que crea o mueve servicios no cambió. La API agrega `kind` y `tripId` a los servicios.
8. D5.3 terminado el 2026-11-30: `disposal_trips` → `weighings` (mismos ids) colgados del viaje de su vehículo y día. **Decisión del dueño:** no se crean paradas `UNLOAD` desde la báscula (evita filtrar 80 consultas de servicios); la parada de descargue llega cuando un flujo la use. También se corrigió H14: la auditoría había dejado de guardar qué cambió en los modelos renombrados (D2 a D5) y en los campos de perfiles de residuos.
9. D5.4 va en 4 fases por decisión del dueño (ver `plan.md`); cada fase con su commit y revisión antes de seguir. D5.4a terminada el 2026-11-30: lo programado (`scheduled_service_waste_types`) → `trip_stop_lines`, mismos ids.
10. D5.4a en commit `eed8518`. D5.4b terminada el 2026-11-30: lo recolectado (`scheduled_service_discharges`) → `stop_collections`, mismos ids, amarrado por la base a su línea con `trip_stop_line_id`. **Decisión del dueño: amarre opcional**, lo no programado queda sin línea hasta D5.4d/D6.
11. D5.4b en commit `6fc8b70`. D5.4c terminada el 2026-12-01: lo pesado (`disposal_trip_entries`) → `weighing_entries`, mismos ids, amarrado por la base a su línea igual que lo recolectado; `client_id` con llave a `clients`.
12. D5.4c en commit `ce77187`. **Orden acordado con el dueño (2026-12-01):** D5.4d va después de traer la liquidación (F6.0), justo antes de D6. Mientras tanto, D5.5 en fases.
13. D5.5a terminada el 2026-12-01: salidas (`vehicle_departures`) e inicios de ruta fija (`route_departures` → `route_template_runs`) colgados del viaje, **sin juntarlos** (decisión del dueño: un vehículo puede iniciar varias rutas el mismo día); `trip_positions` vacía.
14. D5.5a en commit `131b9de`. D5.5b terminada el 2026-12-01: direcciones de recolección de pedidos y paradas de ruta fija → sedes del cliente en `locations` (`CLIENT_SITE`, con `city` y `department`), creadas y amarradas por la base (`orders.pickup_location_id`, `route_template_stops.location_id`). El código sigue leyendo el texto; solo dos mapeos dejan fuera la llave nueva para que la API no cambie.
15. D5.5b en commit `415664e`. P2 respondida (2026-12-01): la liquidación es por ahora un estudio; D6 no la espera y D5.4d se hace ya.
16. D5.4d-1 terminada el 2026-12-01: datos de residuos de lo pesado copiados a `weighing_entry_wastes` (1:1 con la entrada de báscula, decisión del dueño), mantenida por la base; sin cambio de código.
17. D5.4d-1 en commit `a94b861`. D5.4d-2 terminada el 2026-12-01: báscula, reportes del portal, portal del conductor y evidencias leen y escriben `weighing_entry_wastes` (ayuda `lib/weighing-entry-waste.ts`); columnas viejas borradas; API idéntica. D5 queda completa salvo el cambio de código a ubicaciones (con los flujos de Gan Dynamic).
18. D5.4d-2 en commit `e322d65`. D6 en fases aprobadas por el dueño (ver `plan.md`): D6.1 limpieza, D6.2a/b tarifas, D6.3a/b tarifas de cliente, D6.4 historial. `basis` arranca con los dos usos de Bioger.
19. D6.1 terminada el 2026-12-01: borradas `tariffs`, `client_tariffs`, `tarifa_migracion_pendiente` y `order_lines.tariff_id` (todas vacías). Diferencia aprobada: las líneas de solicitudes ya no traen `tariffId` (siempre `null`). G7 en 38.
20. D6.1 en commit `587f5bc`. D6.2a terminada el 2026-12-01: tabla única `tariffs` (`basis` `ITEM_UNIT` / `VEHICLE_TYPE`, CHECK) + `tariff_waste_dimensions` (tratamiento), 43 tarifas con los mismos ids, mantenidas por triggers desde `tarifa_residuo` y `tarifa_vehiculo`; sin código. G7 en 41.
21. D6.2a en commit `123eaf1`. D6.2b terminada el 2026-12-01: el código usa `tariffs` (ayuda `lib/tariff-rows.ts`); pedidos, líneas, tarifas de cliente e historial apuntan a ella; triggers `tariffs_assert_basis` y `tariffs_assert_unique_item_unit`; `tarifa_residuo` y `tarifa_vehiculo` borradas; API idéntica y huella del flujo comercial (`casos/21`) idéntica. G7 en 37.
22. D6.2b en commit `4bc2562`. D6.3a terminada el 2026-12-01: tabla única `client_tariffs` (empresa, cliente, tarifa, valor negociado y vigencia), 9 asignaciones con los mismos ids, mantenidas por triggers desde `cliente_tarifa_residuo` y `cliente_tarifa_vehiculo`; trigger `client_tariffs_assert_org`; sin código. `casos/22-d6-tarifas-cliente.mjs` 11 de 11. G7 en 37.
23. D6.3a en commit `81ae339`. D6.3b terminada el 2026-12-01: el código usa `client_tariffs` (ayuda `lib/client-tariff-rows.ts`); el historial apunta a ella (trigger `client_tariffs_assert_basis`); tablas viejas borradas. Se corrigió la auditoría de tarifas (perdía el detalle de cambios desde D6.2b, H14 otra vez). Hallazgo H15 sin corregir: editar una tarifa con solo algunos campos pone el incremento anual en 0. `casos/23` prueba la aceptación de una cotización desde el portal de punta a punta (solicitud puesta en COTIZADA por SQL). API idéntica, huellas de los casos 21 y 23 iguales. G7 en 37.
24. D6.3b en commit `448bea7`. D6.4 terminada el 2026-12-01 (cierra D6): `cliente_tarifa_generacion` → `client_tariff_generations` y `cliente_tarifa_version` → `client_tariff_versions`, mismos ids, en inglés; el historial con una sola `tariff_id` y una sola `client_tariff_id` (`tipo` borrado); trigger `client_tariff_versions_assert_assignment`. Solo cambió el repositorio del historial. API idéntica, huellas de los casos 21 y 23 iguales. G7 en 36 (`out/indices-d64.txt` es la nueva referencia).
25. D6.4 en commit `9db7317` (cierra D6). H15 corregido el 2026-12-01: editar una tarifa con solo algunos campos ya no pone el incremento en 0 ni reactiva una tarifa inactiva. Ayuda nueva `patchSchemaOf` en `@repo/shared`; prueba `tarifa-update.schema.spec.ts`; `casos/23` 12 de 12. API idéntica.
26. H15 en commit `fa0b217`. Ediciones parciales corregidas el 2026-12-01 en los otros 10 esquemas de edición (incluye H12): ruta fija, tipo de parámetro, parámetro, cliente, tipo de residuo, área, zona, sitio de disposición, báscula y tratamiento usan `patchSchemaOf`; `updateTariffSchema` borrado. Prueba `src/lib/update-schemas.spec.ts` vigila todos los esquemas de edición; `casos/24` 6 de 6 (las 6 fallaban con el código viejo). API idéntica.
27. Ediciones parciales en commit `7a32d05`. H13 corregido el 2026-12-01: las 11 rutas que entregan archivos usan `common/http/stream-file.ts`; un archivo que falta responde 404 `El archivo no está disponible.` sin la ruta del servidor (antes 400 con `ENOENT` y la ruta). Diferencia aprobada: las 8 fotos de pesaje sin archivo de la base de pruebas. `casos/25` 4 de 4.
28. H13 en commit `a93da80`.
29. Contracción de D1 hecha el 2026-12-02 (commit `11d9e58`): borradas las 5 tablas de contadores viejos y las 3 columnas `siesa_last_sync_*` de `system_settings`; la migración `20261202040000_estandar_d1_contraccion` se detiene si algún contador viejo va por delante de `sequence_counters`. Diferencia aprobada: esos 3 campos salen de `GET` y `PATCH /api/admin/system-settings`. `casos/26` 7 de 7; la foto de la API ahora incluye `admin/system-settings`. Foto de la API de referencia: `out/snapshots/despues-d1c` (otro día hay que sacarla de nuevo con el código del último commit, y las huellas de los casos 21 y 23 también). Se encontró que `configuracion_ejes` no se había renombrado en D3 (ver item 30).
30. `configuracion_ejes` → `axle_configurations` el 2026-12-02 (pendiente de D3, aprobado por el dueño): mismos ids, columnas en inglés y fechas en `timestamptz`; modelo de Prisma `AxleConfiguration` con los mismos campos, así que la API no cambia. `casos/27` 10 de 10. Foto de la API de referencia: `out/snapshots/despues-ejes`; índices: `out/indices-ejes.txt`. El caso 23 se corre una sola vez por base restaurada (cuenta las auditorías de los últimos 5 minutos). Commit `ea2eca2`.
31. Pantallas de configuración por empresa, el 2026-12-02. **Decisión del dueño:** el superadmin ve y cambia todo en `/companies` (Empresas, grupo PLATAFORMA); el administrador de la empresa solo consulta lo suyo en `/my-company` (Mi empresa, grupo ADMINISTRACIÓN, guarda nueva `requireOrgAdmin`); un miembro no ve ninguna. No cambió la API. `TMS_CORE` no se puede apagar; `BILLING` y `CARRIER_SETTLEMENT` no se muestran porque no tienen funciones, y su valor se conserva. Probado en el navegador con los tres roles. Commit `c935756`.
32. H16 corregido el 2026-12-02: la auditoría de módulos y flota se guardaba con la empresa activa del superadmin (o sin empresa) y sin el valor anterior; ahora queda en la empresa configurada (`@Audited(..., { organizationParam: 'id' })`) y con el cambio de qué a qué. La API responde 400 si se intenta apagar `TMS_CORE`. Prueba `audit.interceptor.spec.ts`; `casos/28` 9 de 9; casos 05 a 28 en verde; 88 suites y 1092 pruebas; foto de la API, 485 archivos con 0 diferencias contra `despues-ejes`. Foto de referencia: `out/snapshots/despues-auditoria`. Commit `62bf2ea`.
33. Modo soporte, el 2026-12-02 (decisión del dueño): la entrada de un superadmin se audita en la empresa visitada, no en la que tenía activa, así que sus administradores la ven. `casos/28` 12 de 12. Commit `5ee9997`.
34. Una sola pantalla para las empresas, el 2026-12-02 (decisión del dueño): `/companies` y `/my-company` se quitan y todo queda en `/organizations`. El superadmin ve todas y las configura (o entra en modo soporte a las que no pertenece); el administrador consulta la configuración de la activa con "Ver configuración"; el miembro solo activa. Palabra única: Organización. Sin cambios en la API. Probado en el navegador con los tres roles. Siguiente: preguntas de Gan Dynamic y paso del código a las sedes del cliente (liquidación y cobros son estudio, P2).
35. Llaves, índices y maquinaria, el 2026-12-03 (decisiones del dueño): 7 llaves foráneas nuevas (`client_id` en `vehicles`, `drivers`, `route_templates`, `receiving_windows` y `client_portal_notifications`; `trip_stops.completed_by_driver_id`; `orders.delivery_principal_vehicle_id`) e índice en todas las llaves. `vehicles.kind` (`VEHICLE` / `MACHINERY`): el vehículo exige placa y no lleva código interno; la maquinaria exige `internal_code`, alfanumérico y único por empresa, con placa opcional. Cambia la decisión de F3.7: `requires_plate` se borra de `organization_fleet_settings` y de la API, y los vehículos responden `kind`. `casos/29` 10 de 10; 88 suites y 1096 pruebas. El caso 12 fallaba solo por los datos acumulados: en una base restaurada pasa 12 de 12. Sin foto de la API. Diseño de estados por empresa en [flujos-de-estado.md](flujos-de-estado.md), pendiente de aprobar. Siguen (ejes y tara, ver item 36): sidebar por módulos, tipos y `timestamptz` (guardar el instante y mostrar en `America/Bogota`; la base sigue en UTC porque el adaptador de Prisma cambia `-05` por `+00:00`), `order_id` en paradas, solicitudes para cualquier ítem y nombres en español (los estados de solicitudes se quedan).
36. Ejes y tara solo con báscula, el 2026-12-03 (decisión del dueño). Con `WEIGHING` son visibles y obligatorios para los vehículos y opcionales para la maquinaria; sin él se ocultan, la API ignora los que lleguen, `axle-configurations` responde 403 y la capacidad sale de `vehicles.capacity_kg`. Los datos guardados no se borran al apagar el módulo. `organization_fleet_settings` se borra, con sus rutas (`organization/fleet-settings` y `admin/organizations/:id/fleet-settings`) y su parte en Organizaciones. Sin báscula, los viajes de una solicitud se escriben a mano: campo en la edición y `PATCH waste-requests/:id/trips` en la cotización. `casos/30` 10 de 10; casos 05 a 30 en verde en una base restaurada aparte (`CASOS_DB` elige la base en `casos/lib.mjs`); 88 suites y 1099 pruebas. Formulario y lista de vehículos probados en el navegador con y sin báscula; las pantallas de solicitudes sin báscula, no. Sin foto de la API.
37. Items 35 y 36 en commit `0c5d9cc` (con ejes y tara opcionales para maquinaria). Menú para cualquier empresa, el 2026-12-03: el menú ya filtraba por módulo (`RESOURCE_MODULE`); ahora, sin `WASTE`, "Residuos" es "Productos" y "Celdas de disposición" es "Lugares" (`withoutWaste` en `nav-links.ts`), con sus pantallas y formularios (`lib/business-terms.ts`), y se ocultan RESPEL, clasificación y tratamientos. El filtro Propietario muestra el nombre de la organización. La pantalla pasa de `/waste-types` a `/items` (la vieja redirige y el menú personalizado se conserva); la API sigue en `/api/waste-types`. Solicitudes pasa de `/waste-requests` a `/orders` (con `/new`, `/settings` y `/$id/edit`), también con redirección que conserva los parámetros; los correos enlazan a `/orders` y la API sigue en `/api/waste-requests`. Probado en el navegador con BIOGER y una empresa solo con Transporte. Pendiente para la fase de solicitudes: "residuo" en rutas, programación y tarifas (la tarifa por ítem exige tratamiento, así que una empresa sin `WASTE` no puede crearla). Marca Bioger en login, pestaña, app instalable y correos: la decide el dueño.

## Pendiente de responder por el dueño

- M1 a M4 aprobadas el 2026-11-29 (`mapa-tablas.md` §9). P4 queda respondida por M4.
- P1, P2, P3, P5 y P6: ver `plan.md` §10. Datos sensibles; cuándo se mezcla la liquidación; estados de las solicitudes; columnas en snake_case; credenciales de Siesa por empresa; qué pasa con los clientes al activar Siesa.
- Empresa nueva (respuesta del dueño, 2026-11-30): **Gan Dynamic S.A.S.** Actividad principal: transporte de carga por carretera. También hace obras civiles, preparación de terrenos y alquiler de maquinaria o vehículos. **Decisión del 2026-11-30: entran el transporte de carga y el alquiler de maquinaria y vehículos; las obras civiles quedan fuera por ahora.** D3 tiene que modelar recursos generales (tractocamión, remolque, volqueta, máquina), con placa opcional y medidos por kilómetros o por horas. Mientras tanto **las solicitudes se quedan como están**: no se construye todavía el catálogo de estados por empresa. Puede cambiar la definición de `trips` (viajes de varios días) y obliga a pensar remolques y propietarios en D3.
