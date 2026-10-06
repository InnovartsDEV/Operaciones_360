UC-01 · Registrar pesaje lleno (ingreso al parque)
Descripción
Permite al operador de báscula registrar el ingreso de un vehículo al parque ambiental (sitio de disposición final), capturando la información del vehículo, de cada cliente atendido y de cada residuo transportado, y el peso con el que ingresa (peso lleno). El peso se digita manualmente a partir de lo que marca la báscula de entrada; si el vehículo tiene activo "requiere báscula", el formulario ofrece además el botón "Leer báscula" para capturarlo automáticamente. Mientras la integración con la celda de carga no esté disponible, la lectura informa que la báscula no responde y el operador digita el peso.

Actor(es)
Operador de báscula (actor principal, rol de organización "bascula")

Báscula automática de entrada (actor de sistema — provee la lectura del peso cuando está disponible)

Conductor del vehículo (actor secundario — presenta el vehículo y la documentación)

Precondiciones
El vehículo se encuentra físicamente sobre la báscula de entrada.

El vehículo está registrado en la organización y tiene activo "requiere báscula".

El conductor ya registró la recolección: el vehículo tiene hoy al menos un servicio en estado "Pendiente de ingreso". En ese momento el sistema crea automáticamente el viaje del vehículo en estado "Pendiente de ingreso" y aparece en la tabla; un vehículo solo puede tener un viaje abierto a la vez. Al iniciar el API se crean los viajes que hubieran quedado sin registro.

Existe al menos una báscula activa y los catálogos "Origen del Residuo" y tratamientos por residuo están configurados.

Flujo principal
El operador ubica en la tabla el viaje en estado "Pendiente ingreso" (puede filtrar por placa, conductor, cliente o número de manifiesto), da clic en el menú de acciones (⋮) y selecciona "Registrar pesaje lleno".

El sistema abre el formulario, mostrando en el encabezado el resumen del registro: ID, solicitudes atendidas, clientes y báscula; el sitio de disposición (celda) no se toma de la báscula, se deriva de cada residuo.

El operador confirma la placa, el vehículo, el tipo de vehículo y el conductor que muestra el sistema. Si no coinciden con el vehículo en báscula, cancela.

Por cada servicio atendido y por cada residuo declarado por el conductor en la recolección, el operador diligencia el generador (nombre obligatorio, documento opcional; se precargan con el cliente del servicio), el número de manifiesto (se precarga con el que registró el conductor), selecciona el origen/corriente y selecciona el tratamiento entre los permitidos para ese residuo (si solo hay uno, queda preseleccionado). Al elegir el tratamiento, el sistema muestra en solo lectura el sitio de disposición (celda) que corresponde al par residuo + tratamiento. Si el par no tiene celda, el formulario advierte "Sin celda parametrizada" y no permite enviar.

Si el servicio no tiene cliente asignado, el operador puede buscarlo y seleccionarlo; si el servicio ya trae cliente, no se puede cambiar.

Si el conductor no declaró residuos en un servicio, el operador selecciona el residuo que ingresa y su tratamiento.

El operador selecciona la báscula de entrada (solo básculas activas).

El operador digita el peso lleno en kilogramos, o da clic en "Leer báscula" (solo si el vehículo requiere báscula) para capturarlo.

El operador digita observaciones si aplica.

El operador da clic en "Registrar pesaje lleno".

El sistema valida los datos y guarda el registro con la fecha y hora de entrada tomadas del reloj del servidor.

El sistema cambia el estado del viaje a "En planta", guarda la celda de cada residuo (el viaje ya no tiene un único sitio de disposición), guarda la cantidad de solicitudes atendidas (servicios del viaje) y pasa los servicios del viaje a "Ejecutado".

El sistema muestra una confirmación ("Pesaje lleno registrado — el vehículo queda 'En planta'") y cierra el formulario.

Flujos alternativos
A1 — Campos obligatorios incompletos: si falta la báscula, el peso lleno o algún campo obligatorio del residuo, el sistema muestra "Completa los campos obligatorios antes de continuar", marca los campos faltantes y no guarda el registro.

A2 — Residuo peligroso sin número de manifiesto: si el residuo es peligroso (RESPEL), el campo "N.º de manifiesto" es obligatorio y el sistema muestra "Este residuo es peligroso (RESPEL) — el número de manifiesto es obligatorio". Un residuo es peligroso si su parámetro tiene el atributo "Residuo peligroso (RESPEL)" activo o un código RESPEL. El API rechaza el registro sin manifiesto.

A3 — Báscula fuera de línea: si la lectura automática no está disponible, el operador digita manualmente el peso lleno y continúa el flujo con normalidad.

A4 — Cancelar registro: el operador da clic en "Cancelar"; el sistema cierra el formulario sin guardar y el viaje permanece en su estado original.

Validaciones
Todos los servicios pendientes de ingreso del viaje deben quedar registrados, con al menos un residuo por servicio.

Deben registrarse todos los residuos que el conductor declaró en cada servicio. Un residuo no declarado por el conductor se rechaza.

No se puede registrar dos veces el mismo residuo para el mismo servicio.

El tratamiento debe estar asociado al residuo y el origen debe pertenecer al catálogo activo de la organización.

El par residuo + tratamiento debe tener una celda de disposición configurada; si no, el API rechaza el registro con error 400 ("El tratamiento no tiene celda de disposición configurada para este residuo. Configúrala en Tratamientos.").

Un viaje puede mezclar residuos con celdas distintas; es válido y cada residuo guarda su propia celda.

El número de manifiesto es obligatorio para residuos peligrosos.

El peso debe ser mayor a cero y no superar la capacidad máxima de la báscula.

Si otro operador registró el ingreso del mismo viaje, o los servicios del viaje cambiaron mientras se diligenciaba el formulario, el sistema rechaza el registro, informa al operador y refresca la tabla.

UC-02 · Registrar pesaje vacío (salida)
Descripción
Permite al operador de báscula registrar la salida del vehículo después de descargar, capturando el peso vacío (digitado o leído de la báscula de salida), y calcular el peso neto del viaje.

Actor(es)
Operador de báscula (actor principal)

Báscula automática de salida (actor de sistema)

Conductor del vehículo (actor secundario)

Precondiciones
El viaje está en estado "En planta" (se registró su pesaje lleno).

El vehículo se encuentra sobre una báscula activa (puede ser cualquier báscula activa de la organización).

Flujo principal
El operador ubica en la tabla el viaje en estado "En planta", da clic en el menú de acciones (⋮) y selecciona "Registrar pesaje vacío".

El sistema abre el formulario con el resumen del viaje: ID, solicitudes atendidas, clientes, sitios de disposición (celdas) de los residuos, conductor, residuos, fecha y hora de entrada y peso lleno.

El operador selecciona la báscula de salida (cualquier báscula activa).

El operador digita el peso vacío en kilogramos, o da clic en "Leer báscula" (solo si el vehículo requiere báscula).

El sistema muestra en vivo el peso lleno, el peso vacío y el peso neto (peso lleno − peso vacío).

La fecha y hora de salida se proponen con el reloj actual y el operador puede ajustarlas. El sistema muestra en vivo si la salida es igual o posterior a la entrada.

El operador ajusta las observaciones del viaje si aplica.

El operador da clic en "Registrar pesaje vacío".

El sistema valida los datos y guarda el peso vacío, el peso neto calculado y la fecha y hora de salida (las del reloj del servidor si el operador no las ajustó).

El sistema cambia el estado del viaje a "Finalizado" y muestra una confirmación ("Pesaje vacío registrado — peso neto calculado correctamente").

Flujos alternativos
A1 — Peso vacío no ingresado: el sistema muestra "Ingresa el peso vacío registrado por la báscula" y no guarda el registro.

A2 — Báscula fuera de línea: el operador digita manualmente el peso vacío; el peso neto se calcula igual.

A3 — Validación de fechas fallida: si la fecha y hora de salida es anterior a la de entrada, el sistema guarda el registro como "Finalizado" y lo marca con el indicador "Revisar fechas" en la tabla y en el detalle, para que un supervisor lo valide.

A4 — Cancelar registro: el operador da clic en "Cancelar"; el sistema cierra el formulario sin guardar y el viaje permanece en "En planta".

Validaciones
El peso vacío debe ser mayor a cero y no superar la capacidad máxima de la báscula.

El peso vacío no puede ser mayor al peso lleno (el peso neto no puede ser negativo).

La fecha y hora de salida no puede ser futura.

Si la salida ya fue registrada por otro operador, el sistema rechaza el registro, informa al operador y refresca la tabla.

UC-03 · Consultar detalle de un registro
Descripción
Permite a cualquier usuario del módulo consultar, en solo lectura, la información completa de un viaje sin importar su estado.

Flujo principal
El usuario da clic en el menú de acciones (⋮) del viaje y selecciona "Ver detalle".

El sistema despliega la ficha: estado, conductor, tipo de vehículo, sitio y báscula(s), solicitudes atendidas, fechas, horas y pesos de entrada y salida, peso neto, observaciones y, por servicio, cliente, generador, residuo, número de manifiesto, origen y tratamiento.

Si el viaje quedó marcado con "Revisar fechas", el sistema muestra el aviso correspondiente.

El usuario cierra la ficha con el botón "Cerrar".

Flujos alternativos
A1 — Registro incompleto: los campos sin dato (salida, peso vacío, peso neto) se muestran como "—".

UC-04 · Buscar y filtrar registros
Descripción
Permite ubicar viajes en la tabla por texto libre y por estado.

Flujo principal
El usuario escribe en el campo de búsqueda: el sistema filtra en vivo por placa, conductor, cliente, generador o número de manifiesto, ignorando mayúsculas, tildes, espacios y guiones.

El usuario puede combinarlo con los chips de estado: "Todos", "Pendiente ingreso", "En planta" y "Finalizado", y con el filtro de fecha (por defecto, los viajes de hoy y los abiertos de días anteriores).

Flujos alternativos
A1 — Sin resultados: el sistema muestra un mensaje de que ningún registro coincide.

Estados del viaje
Pendiente de ingreso: el viaje existe pero aún no se registra el pesaje lleno.

En planta: se registró el pesaje lleno; falta la salida.

Finalizado: se registró la salida y el peso neto.

Tabla del operador
Por viaje muestra placa y número de viaje, estado (y "Revisar fechas" si aplica), fecha, clientes y solicitudes atendidas, sitio y báscula(s), peso y hora de entrada, peso y hora de salida y peso neto.

Las acciones del menú (⋮) solo aparecen para quien tiene el permiso correspondiente: "Registrar pesaje lleno" (solo viajes "Pendiente ingreso") y "Registrar pesaje vacío" (solo viajes "En planta").

Fuera de alcance
Integración real con la celda de carga: por ahora "Leer báscula" responde que la báscula no está disponible y el peso se digita.

Crear un viaje para un vehículo que no tiene servicios pendientes de ingreso.

Editar desde el pesaje la placa, el tipo de vehículo o el conductor (solo se confirman).

Repartir el peso neto entre clientes o residuos.

Tiquete impreso y notificaciones al conductor.
