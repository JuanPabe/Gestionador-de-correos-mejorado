# Historias de usuario

Las armamos a partir del escenario y los requerimientos de la consigna.

| RF | Historia | Cómo lo comprobamos |
|---|---|---|
| 01 | Como usuario quiero crear correos con asunto, cuerpo, remitente y destinatarios, para poder mandar mensajes. | Un correo sin asunto o sin destinatarios no se puede crear. |
| 02 | Como usuario quiero enviar un correo a una o varias personas, y que me quede guardado en Enviados. | Le llega a cada destinatario y queda una sola vez en mis Enviados. |
| 03 | Como usuario quiero tener una agenda de contactos para agregarlos, buscarlos, cambiarlos y borrarlos. | No se repiten emails y borrar un contacto no borra los correos viejos. |
| 04 | Como usuario quiero buscar un texto en mi bandeja de entrada sin importar mayúsculas. | Encuentra por asunto, cuerpo, remitente o destinatarios, sin repetir correos. |
| 05 | Como usuario quiero guardar hasta 5 filtros con condiciones combinadas (y, o, no). | El sexto filtro se rechaza y los filtros no cambian los correos. |
| 06 | Como usuario quiero que mis correos estén ordenados en bandejas, poder borrarlos y recuperarlos. | Un correo está en una sola bandeja; al restaurarlo vuelve a donde estaba. |
| 07 | Como usuario quiero guardar un correo a medio escribir y terminarlo después. | Un borrador incompleto no se puede enviar; uno completo pasa a Enviados. |
| 08 | Como usuario quiero marcar correos como leídos o no leídos. | Se pueden listar los no leídos y los filtros lo reflejan enseguida. |
| 09 | Como usuario quiero marcar favoritos y verlos todos juntos. | No se mueven de su bandeja y los eliminados no aparecen hasta restaurarlos. |
| 10 | Como usuario quiero ver un resumen de mis correos (cuántos hay, cuántos sin leer, de quién). | Se calcula con map, filter y reduce sin modificar nada. |

## Extras

- Como usuario quiero bloquear a un remitente o a un dominio para que sus correos vayan a Spam.
- Como usuario quiero ponerle etiquetas a mis correos y filtrar por ellas.
- Como usuario quiero mandarle correos a otros usuarios del sistema y que cada uno tenga su propia copia.
