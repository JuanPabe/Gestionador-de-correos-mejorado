/**
 * Escenarios de verificacion definidos por la catedra.
 *
 * Todas las operaciones se realizan a traves de los objetos del negocio
 * (ServidorCorreos -> GestorCorreos de cada usuario -> Bandejas). Los tests
 * NO arman bandejas ni distribuyen correos manipulando arreglos: solo invocan
 * el mecanismo de envio y luego comprueban el estado resultante.
 *
 *   1. Envio a tres destinatarios.
 *   2. Eliminacion en un destinatario sin afectar a los demas ni al remitente.
 *   3. Envio de 100 correos con el mismo mecanismo + busquedas y filtros compuestos.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { Contacto } from '../../src/domain/models/Contacto';
import { Correo } from '../../src/domain/models/Correo';
import { TipoBandeja } from '../../src/domain/bandejas/Bandeja';
import { Filtro } from '../../src/domain/filtros/Filtro';
import { and, or, not } from '../../src/domain/filtros/Predicados';
import {
  asuntoContiene,
  estaLeido,
  remitenteConDominio,
} from '../../src/domain/filtros/PredicadosCorreo';
import { ServidorCorreos } from '../../src/servicios/ServidorCorreos';
import { GestorCorreos } from '../../src/servicios/GestorCorreos';

describe('Escenarios de la catedra', () => {
  let servidor: ServidorCorreos;
  let pepito: Contacto;
  let ana: Contacto;
  let juan: Contacto;
  let lucia: Contacto;
  let gestorPepito: GestorCorreos;
  let gestorAna: GestorCorreos;
  let gestorJuan: GestorCorreos;
  let gestorLucia: GestorCorreos;

  beforeEach(() => {
    servidor = new ServidorCorreos();
    pepito = new Contacto('Pepito Perez', 'pepito@ucp.edu.ar');
    ana = new Contacto('Ana Gomez', 'ana@gmail.com');
    juan = new Contacto('Juan Lopez', 'juan@gmail.com');
    lucia = new Contacto('Lucia Diaz', 'lucia@ucp.edu.ar');

    gestorPepito = servidor.registrarUsuario(pepito);
    gestorAna = servidor.registrarUsuario(ana);
    gestorJuan = servidor.registrarUsuario(juan);
    gestorLucia = servidor.registrarUsuario(lucia);
  });

  const enviarCorreoATres = (): Correo => {
    const correo = new Correo({
      id: 'tp-final',
      asunto: 'Entrega del TP Final',
      cuerpo: 'Les recuerdo que la entrega es el jueves.',
      remitente: pepito,
      destinatarios: [ana, juan, lucia],
    });
    servidor.enviar(pepito.correo, correo);
    return correo;
  };

  // ---------------------------------------------------------------------------
  // 1. ENVIO
  // ---------------------------------------------------------------------------
  describe('1. Envio a tres destinatarios', () => {
    it('el correo aparece en la Entrada de cada destinatario y en Enviados del remitente', () => {
      const resultado = servidor.enviar(
        pepito.correo,
        new Correo({
          id: 'tp-final',
          asunto: 'Entrega del TP Final',
          cuerpo: 'Les recuerdo que la entrega es el jueves.',
          remitente: pepito,
          destinatarios: [ana, juan, lucia],
        })
      );

      expect(resultado.entregados).toEqual(['ana@gmail.com', 'juan@gmail.com', 'lucia@ucp.edu.ar']);
      expect(resultado.noRegistrados).toEqual([]);

      // Remitente: exactamente un correo, en Enviados y en ninguna otra bandeja
      expect(gestorPepito.obtenerBandeja(TipoBandeja.ENVIADOS).map((c) => c.id)).toEqual(['tp-final']);
      expect(gestorPepito.obtenerUbicacion('tp-final')).toBe(TipoBandeja.ENVIADOS);
      expect(gestorPepito.obtenerBandeja(TipoBandeja.ENTRADA)).toHaveLength(0);

      // Cada destinatario: exactamente un correo en su Entrada, con los datos originales
      for (const gestor of [gestorAna, gestorJuan, gestorLucia]) {
        const entrada = gestor.obtenerBandeja(TipoBandeja.ENTRADA);
        expect(entrada).toHaveLength(1);
        expect(entrada[0].id).toBe('tp-final');
        expect(entrada[0].asunto).toBe('Entrega del TP Final');
        expect(entrada[0].remitente.correo).toBe('pepito@ucp.edu.ar');
        expect(entrada[0].destinatarios.map((d) => d.correo)).toEqual([
          'ana@gmail.com',
          'juan@gmail.com',
          'lucia@ucp.edu.ar',
        ]);
        expect(entrada[0].leido).toBe(false);
        expect(gestor.obtenerBandeja(TipoBandeja.ENVIADOS)).toHaveLength(0);
      }
    });

    it('cada usuario recibe un objeto distinto (copia), no una referencia compartida', () => {
      enviarCorreoATres();

      const enviado = gestorPepito.obtenerBandeja(TipoBandeja.ENVIADOS)[0];
      const copiaAna = gestorAna.obtenerBandeja(TipoBandeja.ENTRADA)[0];
      const copiaJuan = gestorJuan.obtenerBandeja(TipoBandeja.ENTRADA)[0];

      expect(copiaAna).not.toBe(enviado);
      expect(copiaAna).not.toBe(copiaJuan);
    });

    it('volver a enviar el mismo correo no genera registros duplicados', () => {
      const correo = enviarCorreoATres();

      expect(() => servidor.enviar(pepito.correo, correo)).toThrow();

      expect(gestorPepito.obtenerBandeja(TipoBandeja.ENVIADOS)).toHaveLength(1);
      expect(gestorAna.obtenerBandeja(TipoBandeja.ENTRADA)).toHaveLength(1);
      expect(gestorJuan.obtenerBandeja(TipoBandeja.ENTRADA)).toHaveLength(1);
      expect(gestorLucia.obtenerBandeja(TipoBandeja.ENTRADA)).toHaveLength(1);
    });
  });

  // ---------------------------------------------------------------------------
  // 2. ELIMINACION
  // ---------------------------------------------------------------------------
  describe('2. Eliminacion en uno de los destinatarios', () => {
    it('pasa a Eliminados de Juan sin afectar a Ana, Lucia ni a Enviados de Pepito', () => {
      enviarCorreoATres();

      gestorJuan.eliminar('tp-final');

      // Juan: sale de Entrada y queda en Eliminados recordando su origen
      expect(gestorJuan.obtenerBandeja(TipoBandeja.ENTRADA)).toHaveLength(0);
      expect(gestorJuan.obtenerBandeja(TipoBandeja.ELIMINADOS).map((c) => c.id)).toEqual(['tp-final']);
      expect(gestorJuan.obtenerUbicacion('tp-final')).toBe(TipoBandeja.ELIMINADOS);

      // Ana y Lucia: siguen teniendolo en Entrada y su papelera esta vacia
      for (const gestor of [gestorAna, gestorLucia]) {
        expect(gestor.obtenerBandeja(TipoBandeja.ENTRADA).map((c) => c.id)).toEqual(['tp-final']);
        expect(gestor.obtenerBandeja(TipoBandeja.ELIMINADOS)).toHaveLength(0);
      }

      // Pepito: conserva el correo en Enviados
      expect(gestorPepito.obtenerBandeja(TipoBandeja.ENVIADOS).map((c) => c.id)).toEqual(['tp-final']);
      expect(gestorPepito.obtenerBandeja(TipoBandeja.ELIMINADOS)).toHaveLength(0);
    });

    it('el estado del correo eliminado (leido, favorito) no se propaga a las demas copias', () => {
      enviarCorreoATres();

      gestorJuan.marcarComoLeido('tp-final');
      gestorJuan.marcarComoFavorito('tp-final');
      gestorJuan.eliminar('tp-final');

      const eliminadoJuan = gestorJuan.obtenerBandeja(TipoBandeja.ELIMINADOS)[0];
      expect(eliminadoJuan.leido).toBe(true);
      expect(eliminadoJuan.favorito).toBe(true);

      const copiaAna = gestorAna.obtenerBandeja(TipoBandeja.ENTRADA)[0];
      expect(copiaAna.leido).toBe(false);
      expect(copiaAna.favorito).toBe(false);
    });

    it('el correo eliminado puede restaurarse a la Entrada de Juan', () => {
      enviarCorreoATres();
      gestorJuan.eliminar('tp-final');

      gestorJuan.restaurar('tp-final');

      expect(gestorJuan.obtenerUbicacion('tp-final')).toBe(TipoBandeja.ENTRADA);
      expect(gestorJuan.obtenerBandeja(TipoBandeja.ELIMINADOS)).toHaveLength(0);
      expect(gestorJuan.obtenerBandeja(TipoBandeja.ENTRADA)).toHaveLength(1);
    });

    it('si el remitente elimina de Enviados, los destinatarios conservan su copia', () => {
      enviarCorreoATres();

      gestorPepito.eliminar('tp-final');

      expect(gestorPepito.obtenerBandeja(TipoBandeja.ENVIADOS)).toHaveLength(0);
      expect(gestorPepito.obtenerBandeja(TipoBandeja.ELIMINADOS)).toHaveLength(1);
      expect(gestorAna.obtenerBandeja(TipoBandeja.ENTRADA)).toHaveLength(1);
      expect(gestorJuan.obtenerBandeja(TipoBandeja.ENTRADA)).toHaveLength(1);
      expect(gestorLucia.obtenerBandeja(TipoBandeja.ENTRADA)).toHaveLength(1);
    });
  });

  // ---------------------------------------------------------------------------
  // 3. ENVIO MULTIPLE Y FILTROS
  // ---------------------------------------------------------------------------
  describe('3. Envio de 100 correos, busquedas y filtros compuestos', () => {
    /*
     * Se envian 100 correos a Ana usando servidor.enviar (mismo mecanismo de envio).
     *   - indice multiplo de 3 -> remitente Pepito (@ucp.edu.ar), si no -> Juan (@gmail.com)
     *   - indice multiplo de 5 -> asunto "Examen parcial N", si no -> "Comunicado N"
     *
     *   UCP            : multiplos de 3 en 0..99           -> 34
     *   Examen         : multiplos de 5 en 0..99           -> 20
     *   UCP AND Examen : multiplos de 15                   ->  7
     *   UCP OR Examen  : 34 + 20 - 7                       -> 47
     *   UCP AND NOT Ex.: 34 - 7                            -> 27
     */
    const TOTAL = 100;

    const enviarCienCorreos = (): void => {
      for (let i = 0; i < TOTAL; i++) {
        const remitente = i % 3 === 0 ? pepito : juan;
        const correo = new Correo({
          id: `masivo-${i}`,
          asunto: i % 5 === 0 ? `Examen parcial ${i}` : `Comunicado ${i}`,
          cuerpo: `Contenido numero ${i}`,
          remitente,
          destinatarios: [ana],
        });
        servidor.enviar(remitente.correo, correo);
      }
    };

    beforeEach(() => {
      enviarCienCorreos();
    });

    it('los 100 correos llegan a la Entrada de Ana y quedan en Enviados de cada remitente', () => {
      expect(gestorAna.obtenerBandeja(TipoBandeja.ENTRADA)).toHaveLength(100);
      expect(gestorPepito.obtenerBandeja(TipoBandeja.ENVIADOS)).toHaveLength(34);
      expect(gestorJuan.obtenerBandeja(TipoBandeja.ENVIADOS)).toHaveLength(66);
      // Lucia no participo
      expect(gestorLucia.obtenerBandeja(TipoBandeja.ENTRADA)).toHaveLength(0);
    });

    it('busqueda por asunto (case-insensitive y parcial) devuelve 20 correos de examen', () => {
      const resultado = gestorAna.buscar('examen');

      expect(resultado).toHaveLength(20);
      expect(resultado.every((c) => c.asunto.startsWith('Examen parcial'))).toBe(true);
      expect(gestorAna.buscar('EXAM')).toHaveLength(20);
    });

    it('busqueda por un asunto especifico devuelve exactamente ese correo', () => {
      const resultado = gestorAna.buscar('Comunicado 42');

      expect(resultado.map((c) => c.id)).toEqual(['masivo-42']);
    });

    it('busqueda sin coincidencias devuelve una coleccion vacia', () => {
      expect(gestorAna.buscar('inexistente-xyz')).toEqual([]);
    });

    it('filtro simple registrado en el gestor: correos de la UCP -> 34', () => {
      gestorAna.registrarFiltro(new Filtro('UCP', remitenteConDominio('ucp.edu.ar')));

      const resultado = gestorAna.aplicarFiltro('UCP', TipoBandeja.ENTRADA);

      expect(resultado).toHaveLength(34);
      expect(resultado.every((c) => c.remitente.correo === 'pepito@ucp.edu.ar')).toBe(true);
    });

    it('filtros compuestos AND / OR / AND NOT devuelven 7 / 47 / 27', () => {
      const ucp = remitenteConDominio('ucp.edu.ar');
      const examen = asuntoContiene('Examen');
      gestorAna.registrarFiltro(new Filtro('UCP y Examen', and(ucp, examen)));
      gestorAna.registrarFiltro(new Filtro('UCP o Examen', or(ucp, examen)));
      gestorAna.registrarFiltro(new Filtro('UCP sin Examen', and(ucp, not(examen))));

      const yFiltro = gestorAna.aplicarFiltro('UCP y Examen', TipoBandeja.ENTRADA);
      expect(yFiltro.map((c) => c.id).sort()).toEqual(
        [0, 15, 30, 45, 60, 75, 90].map((i) => `masivo-${i}`).sort()
      );
      expect(gestorAna.aplicarFiltro('UCP o Examen', TipoBandeja.ENTRADA)).toHaveLength(47);
      expect(gestorAna.aplicarFiltro('UCP sin Examen', TipoBandeja.ENTRADA)).toHaveLength(27);
    });

    it('marcar como leidos desde el gestor se refleja en el filtro sin volver a almacenar', () => {
      gestorAna.registrarFiltro(
        new Filtro('Examenes UCP pendientes', and(remitenteConDominio('ucp.edu.ar'), asuntoContiene('Examen'), not(estaLeido)))
      );
      expect(gestorAna.aplicarFiltro('Examenes UCP pendientes', TipoBandeja.ENTRADA)).toHaveLength(7);

      gestorAna.marcarComoLeido('masivo-0');
      gestorAna.marcarComoLeido('masivo-15');

      expect(gestorAna.aplicarFiltro('Examenes UCP pendientes', TipoBandeja.ENTRADA)).toHaveLength(5);
      expect(gestorAna.obtenerNoLeidos(TipoBandeja.ENTRADA)).toHaveLength(98);
    });

    it('el mismo filtro se reutiliza sobre la Entrada de Ana y los Enviados de Pepito', () => {
      gestorAna.registrarFiltro(new Filtro('UCP y Examen', and(remitenteConDominio('ucp.edu.ar'), asuntoContiene('Examen'))));
      const filtro = gestorAna.obtenerFiltro('UCP y Examen')!;

      expect(filtro.aplicar(gestorAna.obtenerBandeja(TipoBandeja.ENTRADA))).toHaveLength(7);
      expect(filtro.aplicar(gestorPepito.obtenerBandeja(TipoBandeja.ENVIADOS))).toHaveLength(7);
      expect(filtro.aplicar(gestorJuan.obtenerBandeja(TipoBandeja.ENVIADOS))).toHaveLength(0);
    });

    it('aplicar filtros y busquedas no modifica la bandeja ni el estado de los correos', () => {
      gestorAna.registrarFiltro(new Filtro('UCP', remitenteConDominio('ucp.edu.ar')));
      gestorAna.aplicarFiltro('UCP', TipoBandeja.ENTRADA);
      gestorAna.buscar('examen');

      const entrada = gestorAna.obtenerBandeja(TipoBandeja.ENTRADA);
      expect(entrada).toHaveLength(100);
      expect(entrada.every((c) => !c.leido && !c.favorito)).toBe(true);
    });

    it('las estadisticas de la Entrada reflejan los 100 correos recibidos', () => {
      gestorAna.marcarComoLeido('masivo-1');
      gestorAna.marcarComoLeido('masivo-2');

      const estadisticas = gestorAna.obtenerEstadisticas(TipoBandeja.ENTRADA);

      expect(estadisticas.total).toBe(100);
      expect(estadisticas.noLeidos).toBe(98);
      expect(estadisticas.porcentajeLeidos).toBe(2);
      expect(estadisticas.porRemitente.get('pepito@ucp.edu.ar')).toBe(34);
      expect(estadisticas.porRemitente.get('juan@gmail.com')).toBe(66);
    });
  });
});
