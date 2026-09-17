Se buscar crear una vista para que los siguientes actores tengan acceso a sus servicios de forma sencilla
(la vista sera la de rutas fijas donde se renderizan todas las rutas o servicios de los vehiculos), esta vista ya es responsive

para que todo se complete se debe quedar el servicio, ruta fija o ruta programada desde una solicitud en estado completado con una hora de finalizacion registrada 

debe poder filtrar los servicios, rutas fijas y programacion de rutas con una pestaña llamada hoy para visualizarlo

el resumen de la recoleccion cuando se complete un servicio adicional, ruta fija o solicitud de recoleccion debe presentar 

## RESUMEN O DETALLE
    Tipo de residuo
    Manifiesto (Codigo escrito a mano por los conductores o quien realice el servicio)
    Foto o imagen en png 

## ACTORES QUE REALIZARAN LA ACCION
    Conductor

los flujos que se van a manejar son los siguientes

## FLUJO 

    El sistema muestra el mapa con el trazado de la ruta hacia el cliente y la línea de tiempo con el estado actual resaltado.

    El conductor se desplaza hacia el punto del cliente y, al llegar, toca el botón de acción principal “Marcar llegada al cliente”.

    El sistema marca como completada la etapa “En ruta hacia el cliente” y activa la etapa “Recolectando”, actualizando el texto del botón a “Iniciar recolección”.

    El conductor toca “Iniciar recolección”, lo que dispara el registro de recolección de residuos.

    Una vez el conductor confirma el registro de recolección, el sistema marca la etapa “Recolectando” como completada y activa automáticamente “Servicio completado”.

    El sistema deshabilita el botón de acción principal, mostrando “Servicio completado ✓”, e informa al conductor que el servicio finalizó.

Reglas de negocio:

    Las etapas del servicio son estrictamente secuenciales: no es posible saltar una etapa ni retroceder a una etapa anterior desde la aplicación móvil(vista responsive).

    El botón de acción principal siempre refleja la siguiente acción disponible según la etapa activa.

    La etapa “Recolectando” no puede marcarse como completada sin haber diligenciado el registro de recolección (tipo de residuo, manifiesto y foto).

    Una vez el servicio llega al estado “Servicio completado”, no se permiten más acciones sobre ese servicio desde esta pantalla.

Criterios de aceptacion:

    Dado un servicio en estado “En ruta hacia el cliente”, cuando el conductor toca “Marcar llegada al cliente”, entonces la etapa se marca como completada y se activa “Recolectando”.

    Dado un servicio en etapa “Recolectando”, cuando el conductor toca “Iniciar recolección”, entonces se abre el formulario de registro de recolección y el servicio no avanza hasta que este se confirme.

    Dado que el registro de recolección fue confirmado, cuando el sistema procesa la confirmación, entonces la etapa “Recolectando” se marca como completada y el servicio pasa a “Servicio completado” sin intervención adicional del conductor.

    Dado un servicio “Completado”, cuando el conductor visualiza el detalle, entonces el botón de acción principal aparece deshabilitado.

    Se debe validar y realizar pruebas de los flujos siguiendo las relgas de negocio, no tocaras otros modulos o moveras nada mas de lo existente en la aplicacion y si se necesita hacer un cambio debes avisar de esto

    Se realizaran test end2end para validar todo y si estos fallan debes hacer un reporte del por que fallaron y norificarme el por que 