# Gestor de Correos Electrónicos

Trabajo integrador de **Paradigmas y Lenguajes de Programación II** (UCP).
Hecho en **TypeScript** con tests en **Vitest**.

El informe, el diagrama de clases y las capturas están en la carpeta [docs](docs/).

## Correcciones para el recuperatorio

| Observación de la cátedra | Qué cambié | Dónde verlo |
|---|---|---|
| El envío y el reparto estaban en los tests | Ahora los hace `ServidorCorreos.enviar()`; los tests solo lo llaman | `src/servicios/ServidorCorreos.ts` |
| Las bandejas no eran por usuario | Cada usuario tiene su `GestorCorreos` y recibe su propia copia del correo | `ServidorCorreos`, `Correo.clonar()` |
| Los tests no comprobaban estados | Cada test revisa en qué bandeja quedó cada correo, cuántos hay y si está leído | `tests/` |
| Faltaban los 3 tests pedidos | Envío a 3, eliminación en uno y 100 correos con filtros | `tests/integracion/escenariosCatedra.test.ts` |
| Los 10 RF con cobertura ≥90 % | 199 tests, cobertura mínima de 90 % configurada (si baja, falla) | `vitest.config.mts`, [captura](docs/capturas/tests-y-cobertura.png) |
| Interfaces | `IBandeja` y `ElementoConId` | `src/domain/bandejas/IBandeja.ts` |

## Cómo usarlo

Necesita **Node.js 22.12 o más nuevo**.

```bash
npm ci                 # instalar
npm test               # correr los tests
npm run test:coverage  # tests + cobertura (mínimo 90 %)
npm run demo           # ver el sistema funcionando por consola
```

## Cómo funciona

- `ServidorCorreos` registra a los usuarios. Cada uno tiene su propio `GestorCorreos` con sus bandejas: Entrada, Enviados, Borradores, Spam y Eliminados.
- Cuando alguien envía un correo, queda en sus **Enviados** y cada destinatario recibe una **copia** en su **Entrada**.
- Como cada usuario tiene su propia copia, si uno lo elimina o lo marca como leído, a los demás no les cambia nada.
- Los **filtros** no guardan correos: guardan una función (predicado) que se evalúa cada vez que se consulta.
- `FiltroSpam` decide qué remitentes y dominios están bloqueados. Si bloqueás a alguien, sus correos pasan a Spam.

## Requerimientos

| RF | Qué hace | Dónde |
|---|---|---|
| 01 | Crear correos | `Correo`, `Contacto` |
| 02 | Enviar correos | `ServidorCorreos.enviar` |
| 03 | Agenda de contactos | `AgendaContactos` |
| 04 | Búsqueda de texto | `GestorCorreos.buscar` |
| 05 | Filtros (máx. 5, AND/OR/NOT) | `Filtro`, `RegistroFiltros`, `Predicados` |
| 06 | Bandejas, eliminar y restaurar | `Bandeja`, `BandejaEliminados`, `GestorCorreos` |
| 07 | Borradores | `Borrador`, `GestorCorreos.enviarBorrador` |
| 08 | Leído / no leído | `GestorCorreos.marcarComoLeido` |
| 09 | Favoritos | `GestorCorreos.obtenerFavoritos` |
| 10 | Estadísticas (map, filter, reduce) | `Estadisticas.ts` |

Extras: Spam con bloqueo de remitentes y dominios, y etiquetas.

## Interfaces

- `IBandeja`: el gestor usa esta interfaz en vez de la clase concreta, así se le pueden pasar otras bandejas por constructor.
- `ElementoConId`: la implementan `Correo` y `Borrador`, para que los dos se puedan guardar en una bandeja.
- `BandejaEliminados` hereda de `Bandeja` y además recuerda de qué bandeja vino cada correo, para poder restaurarlo.

## Patrones de diseño

- **Strategy**: cada predicado es una forma distinta de decidir si un correo cumple una condición. `Filtro` la aplica sin saber cuál es.
- **Composite**: `and`, `or` y `not` arman un predicado a partir de otros, y se usa igual que uno simple.
- **Factory**: `FiltrosPredefinidos` tiene funciones que crean filtros listos para usar.
- **Prototype**: `Correo.clonar()` hace la copia que recibe cada destinatario.

## Tests de la cátedra

En `tests/integracion/escenariosCatedra.test.ts`:

1. **Envío**: un correo a 3 destinatarios llega a la Entrada de cada uno y a Enviados del remitente.
2. **Eliminación**: un destinatario lo borra, va a sus Eliminados y los demás no se ven afectados.
3. **100 correos**: se envían 100 correos y se prueban búsquedas por asunto y filtros compuestos.
