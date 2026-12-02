/**
 * Demostracion por consola del Gestor de Correos.
 * Ejecutar con:  npm run demo
 */
import {
  Contacto,
  Correo,
  Borrador,
  ServidorCorreos,
  TipoBandeja,
  Filtro,
  and,
  not,
  remitenteConDominio,
  asuntoContiene,
  estaLeido,
  crearFiltroUCP,
} from '../src';

const titulo = (texto: string) => console.log(`\n=== ${texto} ===`);
const listar = (correos: ReadonlyArray<Correo>) =>
  correos.forEach((c) =>
    console.log(`  [${c.leido ? ' ' : '*'}]${c.favorito ? '★' : ' '} ${c.id.padEnd(10)} ${c.remitente.correo.padEnd(20)} ${c.asunto}`)
  );

// 1. Registro de usuarios: cada uno tiene su propio GestorCorreos con sus bandejas
const servidor = new ServidorCorreos();
const profesor = new Contacto('Jose Fernandez', 'profesor@ucp.edu.ar');
const ana = new Contacto('Ana Gomez', 'ana@gmail.com');
const juan = new Contacto('Juan Lopez', 'juan@gmail.com');
const lucia = new Contacto('Lucia Diaz', 'lucia@ucp.edu.ar');
const gProfesor = servidor.registrarUsuario(profesor);
const gAna = servidor.registrarUsuario(ana);
const gJuan = servidor.registrarUsuario(juan);
servidor.registrarUsuario(lucia);

titulo('Usuarios registrados');
servidor.listarUsuarios().forEach((u) => console.log(`  ${u.nombre} <${u.correo}>`));

// 2. Envio a tres destinatarios
titulo('Envio: profesor -> Ana, Juan, Lucia');
const resultado = servidor.enviar(
  profesor.correo,
  new Correo({
    id: 'tp-final',
    asunto: 'Examen final: fecha confirmada',
    cuerpo: 'La entrega del TP es el jueves.',
    remitente: profesor,
    destinatarios: [ana, juan, lucia],
  })
);
console.log('  Entregado a:', resultado.entregados.join(', '));
console.log('  Enviados del profesor:', gProfesor.obtenerBandeja(TipoBandeja.ENVIADOS).length);

// 3. Borrador incompleto que se completa y se envia
titulo('Borrador de Ana');
gAna.guardarBorrador(new Borrador({ id: 'b-1', asunto: 'Consulta' }));
gAna.editarBorrador('b-1', { remitente: ana, agregarDestinatario: profesor, cuerpo: 'Tengo una duda sobre el TP.' });
servidor.enviarBorrador(ana.correo, 'b-1');
console.log('  Borradores de Ana:', gAna.obtenerBorradores().length, '| Enviados de Ana:', gAna.obtenerBandeja(TipoBandeja.ENVIADOS).length);

// 4. Eliminacion: Juan borra su copia, el resto no se ve afectado
titulo('Juan elimina el correo');
gJuan.eliminar('tp-final');
console.log('  Entrada de Juan:', gJuan.obtenerBandeja(TipoBandeja.ENTRADA).length, '| Eliminados de Juan:', gJuan.obtenerBandeja(TipoBandeja.ELIMINADOS).length);
console.log('  Entrada de Ana :', gAna.obtenerBandeja(TipoBandeja.ENTRADA).length, '| Enviados del profesor:', gProfesor.obtenerBandeja(TipoBandeja.ENVIADOS).length);

// 5. Envio masivo (100 correos) con el mismo mecanismo
for (let i = 0; i < 100; i++) {
  const remitente = i % 3 === 0 ? profesor : juan;
  servidor.enviar(
    remitente.correo,
    new Correo({
      id: `m-${i}`,
      asunto: i % 5 === 0 ? `Examen parcial ${i}` : `Comunicado ${i}`,
      cuerpo: `Mensaje ${i}`,
      remitente,
      destinatarios: [ana],
    })
  );
}
gAna.marcarComoLeido('m-0');
gAna.marcarComoFavorito('m-15');

titulo('Entrada de Ana (primeros 6 de ' + gAna.obtenerBandeja(TipoBandeja.ENTRADA).length + ')');
listar(gAna.obtenerBandeja(TipoBandeja.ENTRADA).slice(0, 6));

titulo('Busqueda "examen"');
console.log('  Resultados:', gAna.buscar('examen').length);

titulo('Filtros dinamicos');
gAna.registrarFiltro(crearFiltroUCP());
gAna.registrarFiltro(
  new Filtro('Examenes UCP sin leer', and(remitenteConDominio('ucp.edu.ar'), asuntoContiene('Examen'), not(estaLeido)))
);
gAna.listarFiltros().forEach((f) =>
  console.log(`  ${f.nombre.padEnd(25)} -> ${gAna.aplicarFiltro(f.nombre, TipoBandeja.ENTRADA).length} correos`)
);

titulo('Favoritos de Ana');
listar(gAna.obtenerFavoritos());

titulo('Estadisticas de la Entrada de Ana (map / filter / reduce)');
const est = gAna.obtenerEstadisticas(TipoBandeja.ENTRADA);
console.log(`  Total: ${est.total} | No leidos: ${est.noLeidos} | % leidos: ${est.porcentajeLeidos}`);
est.porRemitente.forEach((cantidad, remitente) => console.log(`  ${remitente.padEnd(22)} ${cantidad}`));
