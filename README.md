# Gestor de Correos Electrónicos

Trabajo integrador de **Paradigmas y Lenguajes de Programación II** (UCP).
Hecho en **TypeScript** con tests en **Vitest**.

## Cómo usarlo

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

- `IBandeja`: el gestor usa esta interfaz en vez de la clase concreta, así se pueden pasarle otras bandejas por constructor.
- `ElementoConId`: la implementan `Correo` y `Borrador`, para que los dos se puedan guardar en una bandeja.
- `BandejaEliminados` hereda de `Bandeja` y además recuerda de qué bandeja vino cada correo, para poder restaurarlo.

## Tests de la cátedra

En `tests/integracion/escenariosCatedra.test.ts`:

1. **Envío**: un correo a 3 destinatarios llega a la Entrada de cada uno y a Enviados del remitente.
2. **Eliminación**: un destinatario lo borra, va a sus Eliminados y los demás no se ven afectados.
3. **100 correos**: se envían 100 correos y se prueban búsquedas por asunto y filtros compuestos.
