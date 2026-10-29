Se solicito un cambio de ultimo momento en la vista de creacion de tarifas

Al crear las tarifas el sistema debe asociar la celda de disposicion final de esa tarifa, al estar la tarifa asociada al tratamiento, lo unico que deberia hacer es traer el sitio de disposicion final de ese tratamiento para que sea mas claro al usuario y hacerlo de forma automatica

## Contexto
Se requiere que, al seleccionar el tipo de residuo, el sistema use la parametrización existente para traer la celda de disposición correspondiente y dejarla por defecto en la tarifa

## Criterios de aceptación
Al seleccionar un tipo de residuo, el sistema debe asignar automáticamente la celda de disposición configurada para ese tipo.

La celda de disposición debe quedar cargada por defecto en la tarifa.

La asignación debe respetar la parametrización definida.

Delegaras esta tarea a sonnet-5 como un sub agente y tu auditaras el codigo que escribio para mantener claridad de esto y corregir errores que pueda presentar 