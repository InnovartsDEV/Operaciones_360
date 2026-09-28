UC-01 · Registrar pesaje lleno (ingreso al parque)
Descripción
Permite al operador de báscula registrar el ingreso de un vehículo al parque ambiental (sitio de disposición final), capturando la información del vehículo, de cada cliente atendido y de cada residuo transportado, y el peso con el que ingresa (peso lleno). El peso lo digita manualmente el operador a partir de lo que marca la báscula de entrada; no hay lectura automática de la celda de carga.

Actor(es)
Operador de báscula (actor principal, rol de organización "bascula")

Conductor del vehículo (actor secundario — presenta el vehículo y la documentación)

Precondiciones
El vehículo se encuentra físicamente sobre la báscula de entrada.

El vehículo está registrado en la organización con la placa que presenta (la búsqueda ignora mayúsculas, espacios y guiones).

El vehículo tiene hoy al menos un servicio en estado "Pendiente de ingreso" (el conductor ya registró la recolección). Con esos servicios el sistema toma o crea el viaje del vehículo en estado "Pendiente de ingreso"; un vehículo solo puede tener un viaje abierto a la vez.

Existe al menos una báscula activa y los catálogos "Origen del Residuo" y tratamientos por residuo están configurados.

Flujo principal
El operador busca la placa del vehículo en "Pesaje en báscula" (o ubica en la tabla la fila del viaje en estado "Pendiente de ingreso", da clic en el menú de acciones (⋮) y selecciona "Registrar pesaje lleno").

El sistema abre el formulario, mostrando en el encabezado el resumen del registro: ID, servicios atendidos, clientes y sitio de disposición (el sitio se toma de la báscula seleccionada).

El operador confirma la placa, el vehículo, el tipo de vehículo y el conductor que muestra el sistema. Si no coinciden con el vehículo en báscula, cancela y vuelve a buscar la placa.

Por cada servicio atendido y por cada residuo declarado por el conductor en la recolección, el operador diligencia el generador (nombre obligatorio, documento opcional; se precargan con el cliente del servicio), selecciona el origen/corriente y selecciona el tratamiento entre los permitidos para ese residuo (si solo hay uno, queda preseleccionado).

Si el servicio no tiene cliente asignado, el operador puede buscarlo y seleccionarlo; si el servicio ya trae cliente, no se puede cambiar.

Si el conductor no declaró residuos en un servicio, el operador selecciona el residuo que ingresa y su tratamiento.

El operador selecciona la báscula de entrada (solo básculas activas).

El operador digita el peso lleno en kilogramos.

El operador digita observaciones si aplica.

El operador da clic en "Registrar pesaje lleno".

El sistema valida los datos y guarda el registro con la fecha y hora de entrada tomadas del reloj del servidor.

El sistema cambia el estado del viaje a "En planta", fija el sitio de disposición del viaje con el de la báscula de entrada y pasa los servicios del viaje a "Ejecutado".

El sistema muestra una confirmación ("Pesaje lleno registrado — el vehículo queda 'En planta'") y cierra el formulario.

Validaciones
Todos los servicios pendientes de ingreso del viaje deben quedar registrados, con al menos un residuo por servicio.

Deben registrarse todos los residuos que el conductor declaró en cada servicio. Un residuo no declarado por el conductor se rechaza.

No se puede registrar dos veces el mismo residuo para el mismo servicio.

El tratamiento debe estar asociado al residuo y el origen debe pertenecer al catálogo activo de la organización.

El peso debe ser mayor a cero y no superar la capacidad máxima de la báscula.

Si otro operador registró el ingreso del mismo viaje, o los servicios del viaje cambiaron mientras se diligenciaba el formulario, el sistema rechaza el registro, informa al operador y refresca la tabla.

UC-02 · Registrar salida (pesaje vacío)
Descripción
Permite al operador de báscula registrar la salida del vehículo después de descargar, capturando el peso vacío digitado manualmente, y calcular el peso neto del viaje.

Actor(es)
Operador de báscula (actor principal)

Precondiciones
El viaje está en estado "En planta" (se registró su pesaje lleno).

El vehículo se encuentra sobre una báscula activa del mismo sitio de disposición donde ingresó.

Flujo principal
El operador busca la placa del vehículo, o ubica en la tabla la fila del viaje en estado "En planta", da clic en el menú de acciones (⋮) y selecciona "Registrar salida".

El sistema abre el formulario con el resumen del viaje: placa, sitio de disposición, hora y peso de ingreso.

El operador selecciona la báscula de salida (solo básculas activas del mismo sitio del ingreso).

El operador digita el peso vacío en kilogramos.

El sistema muestra en vivo el peso lleno, el peso vacío y el peso neto (peso lleno − peso vacío).

El operador ajusta las observaciones del viaje si aplica.

El operador da clic en "Registrar salida".

El sistema valida los datos y guarda la salida con la fecha y hora tomadas del reloj del servidor y el peso neto calculado.

El sistema cambia el estado del viaje a "Finalizado" y muestra una confirmación con el peso neto.

Validaciones
El peso vacío debe ser mayor a cero y no superar la capacidad máxima de la báscula.

El peso vacío no puede ser mayor al peso lleno (el peso neto no puede ser negativo).

La báscula de salida debe pertenecer al mismo sitio de disposición de la báscula de entrada.

Si la salida ya fue registrada por otro operador, el sistema rechaza el registro, informa al operador y refresca la tabla.

Estados del viaje
Pendiente de ingreso: el viaje existe pero aún no se registra el pesaje lleno.

En planta: se registró el pesaje lleno; falta la salida.

Finalizado: se registró la salida y el peso neto.

Tabla del operador
Muestra por defecto los viajes de hoy y los viajes abiertos de días anteriores; se puede filtrar por estado y por fecha.

Por viaje muestra placa y número de viaje, estado, fecha, generadores y cantidad de servicios, sitio y báscula(s), peso y hora de entrada, peso y hora de salida y peso neto.

Las acciones del menú (⋮) solo aparecen para quien tiene el permiso correspondiente: "Registrar pesaje lleno" (solo viajes "Pendiente de ingreso") y "Registrar salida" (solo viajes "En planta").

Fuera de alcance
Lectura automática del peso desde la celda de carga de la báscula (el peso siempre se digita).

Crear un registro para un vehículo que no tiene servicios pendientes de ingreso.

Contador de "solicitudes atendidas".

Editar desde el pesaje la placa, el tipo de vehículo o el conductor (solo se confirman).

Repartir el peso neto entre clientes o residuos.

Tiquete impreso y notificaciones al conductor.
