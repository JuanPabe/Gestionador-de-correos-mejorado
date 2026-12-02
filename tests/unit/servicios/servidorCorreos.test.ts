import { describe, it, expect, beforeEach } from 'vitest';
import { Contacto } from '../../../src/domain/models/Contacto';
import { Correo } from '../../../src/domain/models/Correo';
import { Borrador } from '../../../src/domain/models/Borrador';
import { TipoBandeja } from '../../../src/domain/bandejas/Bandeja';
import { ServidorCorreos } from '../../../src/servicios/ServidorCorreos';
import { GestorCorreos } from '../../../src/servicios/GestorCorreos';

describe('ServidorCorreos - Envio real entre usuarios', () => {
  let servidor: ServidorCorreos;
  let pepito: Contacto;
  let ana: Contacto;
  let juan: Contacto;
  let gestorPepito: GestorCorreos;
  let gestorAna: GestorCorreos;
  let gestorJuan: GestorCorreos;

  beforeEach(() => {
    servidor = new ServidorCorreos();
    pepito = new Contacto('Pepito', 'pepito@ucp.edu.ar');
    ana = new Contacto('Ana', 'ana@ucp.edu.ar');
    juan = new Contacto('Juan', 'juan@gmail.com');

    gestorPepito = servidor.registrarUsuario(pepito);
    gestorAna = servidor.registrarUsuario(ana);
    gestorJuan = servidor.registrarUsuario(juan);
  });

  it('deberia registrar usuarios y rechazar correos duplicados', () => {
    expect(servidor.estaRegistrado('pepito@ucp.edu.ar')).toBe(true);
    expect(servidor.estaRegistrado('noexiste@gmail.com')).toBe(false);
    expect(servidor.listarUsuarios()).toHaveLength(3);

    expect(() => servidor.registrarUsuario(new Contacto('Otro', 'PEPITO@ucp.edu.ar'))).toThrow(
      'ya esta registrado'
    );
  });

  it('deberia entregar un correo enviado por Pepito en la bandeja de entrada de Ana y Juan', () => {
    const correo = new Correo({
      id: 'srv-1',
      asunto: 'Trabajo Practico',
      cuerpo: 'Hola equipo, les envio el avance.',
      remitente: pepito,
      destinatarios: [ana, juan],
    });

    const resultado = servidor.enviar(pepito.correo, correo);

    expect(resultado.entregados).toEqual(['ana@ucp.edu.ar', 'juan@gmail.com']);
    expect(resultado.noRegistrados).toHaveLength(0);

    expect(gestorPepito.obtenerBandeja(TipoBandeja.ENVIADOS)).toHaveLength(1);
    expect(gestorAna.obtenerBandeja(TipoBandeja.ENTRADA)).toHaveLength(1);
    expect(gestorJuan.obtenerBandeja(TipoBandeja.ENTRADA)).toHaveLength(1);
    expect(gestorAna.obtenerBandeja(TipoBandeja.ENTRADA)[0].asunto).toBe('Trabajo Practico');
  });

  it('deberia enviar un borrador y distribuirlo a los destinatarios registrados', () => {
    const borrador = new Borrador({
      id: 'borr-srv-1',
      asunto: 'Aviso importante',
      cuerpo: 'Mañana hay reunion.',
      remitente: pepito,
      destinatarios: [ana],
    });
    gestorPepito.guardarBorrador(borrador);

    const resultado = servidor.enviarBorrador(pepito.correo, 'borr-srv-1');

    expect(resultado.entregados).toEqual(['ana@ucp.edu.ar']);
    expect(gestorPepito.obtenerBandeja(TipoBandeja.BORRADORES)).toHaveLength(0);
    expect(gestorPepito.obtenerBandeja(TipoBandeja.ENVIADOS)).toHaveLength(1);
    expect(gestorAna.obtenerBandeja(TipoBandeja.ENTRADA)).toHaveLength(1);
  });

  it('deberia informar destinatarios no registrados sin fallar la entrega a los registrados', () => {
    const externo = new Contacto('Externo', 'externo@yahoo.com');
    const correo = new Correo({
      id: 'srv-2',
      asunto: 'Invitacion',
      cuerpo: 'Estan invitados.',
      remitente: pepito,
      destinatarios: [ana, externo],
    });

    const resultado = servidor.enviar(pepito.correo, correo);

    expect(resultado.entregados).toEqual(['ana@ucp.edu.ar']);
    expect(resultado.noRegistrados).toEqual(['externo@yahoo.com']);
    expect(gestorAna.obtenerBandeja(TipoBandeja.ENTRADA)).toHaveLength(1);
  });

  it('deberia mantener copias independientes: si Juan borra, lee o etiqueta, no afecta a Ana ni a Pepito', () => {
    const correo = new Correo({
      id: 'srv-3',
      asunto: 'Reunion',
      cuerpo: 'Nos vemos a las 18.',
      remitente: pepito,
      destinatarios: [ana, juan],
    });

    servidor.enviar(pepito.correo, correo);

    const copiaJuan = gestorJuan.obtenerBandeja(TipoBandeja.ENTRADA)[0];
    copiaJuan.marcarComoLeido();
    copiaJuan.marcarComoFavorito();
    copiaJuan.agregarEtiqueta('Urgente');
    gestorJuan.eliminar('srv-3');

    // Juan lo tiene en eliminados
    expect(gestorJuan.obtenerBandeja(TipoBandeja.ENTRADA)).toHaveLength(0);
    expect(gestorJuan.obtenerBandeja(TipoBandeja.ELIMINADOS)).toHaveLength(1);

    // Ana conserva su copia sin leer, sin favorito y sin etiquetas en ENTRADA
    const copiaAna = gestorAna.obtenerBandeja(TipoBandeja.ENTRADA)[0];
    expect(copiaAna).toBeDefined();
    expect(copiaAna.leido).toBe(false);
    expect(copiaAna.favorito).toBe(false);
    expect(copiaAna.etiquetas).toHaveLength(0);

    // Pepito conserva su correo en ENVIADOS
    expect(gestorPepito.obtenerBandeja(TipoBandeja.ENVIADOS)).toHaveLength(1);
  });

  it('deberia lanzar error si el remitente no esta registrado en el servidor', () => {
    const noRegistrado = new Contacto('Desconocido', 'desconocido@gmail.com');
    const correo = new Correo({
      id: 'srv-err',
      asunto: 'Hola',
      cuerpo: 'Cuerpo',
      remitente: noRegistrado,
      destinatarios: [ana],
    });

    expect(() => servidor.enviar(noRegistrado.correo, correo)).toThrow('No existe ningun usuario');
  });
});
