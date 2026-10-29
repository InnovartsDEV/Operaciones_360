para los clientes nuevos en el formato de aceptacion publico que tienen actualmente deben realizar lo siguiente


## Contexto

para dar por aceptada la cotización, se requiere que el sistema le pida de forma obligatoria anexar los documentos firmados, cotizacion, contrato y otros documentos que son parametrizables en documentos al cliente, cuando este adjunte toda la documentación, el sistema habilita la opcion Autorizar cotizacion.

Se debe añadir un estado nuevo a los clientes nuevos 'Pendiente de validacion y creacion'

en este nuevo estado se debe enviar un correo a contabilidad para que realicen la creacion del cliente nuevo en siesa, una vez creado se podra realizar el movimiento del cliente al estado de pendiente de programacion de forma automatica

en la autorizacion publica tambien se debe realizar una validacion en el aceptar la cotizacion, se debe validar si el cliente escribe el mismo correo con el que se realizo la solicitud, te pase un ejemplo de como podria realizarse esta validacion

La validacion debe realizarse tanto para autorizar como para rechazar la solcitud del cliente

    'const isEqual = this.prisma.clients.findByUnique({
        where: email
    });

    if (isEqual === email){
        # codigo de validacion
    }'

## Criterios de aceptacion

En la solicitud del cliente en la sección de documentos se debe visualizar los documentos cargados y firmados por el cliente

Se debe validar que se puedan subir los documentos del cliente de forma sencilla en la autorizacion publica

Delegaras esta tarea a sonnet-5 como un sub agente y tu auditaras el codigo que escribio para mantener claridad de esto y corregir errores que pueda presentar 