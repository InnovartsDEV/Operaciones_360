Se han encontrado los siguientes bugs

---
El sistema no esta seleccionando por defecto el tratamiento que tiene configurado el tipo de residuo
Cuando se configura un tratamiento para un tipo de residuo, en la tabla no se esta seleccionando de forma automatica el tratamiento que se le asigno al tipo de residuo
---

---
Ajustar para que el sistema liste solo los usuarios con rol comercial

Se tiene que crear un rol comercial con permisos necesarios para que puedan gestionar los recursos de las solicitudes para los clientes y en la vista de solicitudes poder filtrar por el rol comercial en vez de los miembros de la aplicacion
---

---
Se debe dejar un historial del envío de notificaciones realizadas a los clientes, tanto si son nuevos como si son existentes.

Contexto
El objetivo es registrar las notificaciones enviadas a los clientes.

Criterios de aceptación
Debe existir un historial del envío de notificaciones.

El historial debe incluir notificaciones realizadas a clientes nuevos.

El historial debe incluir notificaciones realizadas a clientes existentes.

Nombre del cliente, fecha y hora de envió, si el cliente lo recibió, o si revoto el correo.


actualmente el envio de correos se realiza y se tienen logs pero no hay forma desde la aplicacion revisar si se realizo el envio o no
se requiere dejar una vista de historial de envio de correos por clientes 
---

---

El sistema está colocando la programación un día después. No está tomando el día en el que se programa la solicitud.

Contexto
Las opciones afectadas son:

Programación

Correo al conductor

Criterios de aceptación
La programación debe tomar el día en el que se programa la solicitud.

No debe programarse para el día siguiente.

en la vista de programacion, se esta renderizando un dia despues la programacion que se realiza desde la solicitud
---

---

el envio de correo no esta soportando el webp del logo para los correos y es muy lento el envio de correos, llega a demorar bastante

y hay que validar los templates que se estan enviando en las acciones por que estoy dando acceso al portal de clientes y esta mandando el template de solicitudes
---