import { describe, it, expect, beforeEach } from 'vitest';
import { Contacto } from '../../../src/domain/models/Contacto';
import { Correo } from '../../../src/domain/models/Correo';
import { TipoBandeja } from '../../../src/domain/bandejas/Bandeja';
import { GestorCorreos } from '../../../src/servicios/GestorCorreos';
import { ServidorCorreos } from '../../../src/servicios/ServidorCorreos';

describe('Bandeja de Spam y Bloqueo de Remitentes/Dominios', () => {
  let gestor: GestorCorreos;
  let ana: Contacto;
  let spammer: Contacto;
  let promoEmpresa: Contacto;

  beforeEach(() => {
    gestor = new GestorCorreos();
    ana = new Contacto('Ana', 'ana@ucp.edu.ar');
    spammer = new Contacto('Spammer', 'ofertas@publicidad.com');
    promoEmpresa = new Contacto('Promo', 'ventas@spamdomain.net');
  });

  it('deberia enviar automaticamente a SPAM los correos de un remitente bloqueado', () => {
    gestor.bloquearRemitente('ofertas@publicidad.com');

    const correo = new Correo({
      id: 'spam-1',
      asunto: 'Gana un premio',
      cuerpo: 'Haz clic aqui',
      remitente: spammer,
      destinatarios: [ana],
    });

    gestor.recibir(correo);

    expect(gestor.obtenerBandeja(TipoBandeja.ENTRADA)).toHaveLength(0);
    expect(gestor.obtenerBandeja(TipoBandeja.SPAM)).toHaveLength(1);
    expect(gestor.obtenerUbicacion('spam-1')).toBe(TipoBandeja.SPAM);
  });

  it('deberia enviar automaticamente a SPAM los correos de un dominio bloqueado', () => {
    gestor.bloquearDominio('@spamdomain.net');

    const correo = new Correo({
      id: 'spam-2',
      asunto: 'Descuento imperdible',
      cuerpo: 'Solo por hoy',
      remitente: promoEmpresa,
      destinatarios: [ana],
    });

    gestor.recibir(correo);

    expect(gestor.obtenerBandeja(TipoBandeja.SPAM)).toHaveLength(1);
    expect(gestor.obtenerDominiosBloqueados()).toEqual(['spamdomain.net']);
  });

  it('deberia permitir desbloquear remitentes y dominios para recibir normalmente en ENTRADA', () => {
    gestor.bloquearRemitente('ofertas@publicidad.com');
    gestor.desbloquearRemitente('ofertas@publicidad.com');

    const correo = new Correo({
      id: 'nospam-1',
      asunto: 'Boletin',
      cuerpo: 'Novedades',
      remitente: spammer,
      destinatarios: [ana],
    });

    gestor.recibir(correo);

    expect(gestor.obtenerBandeja(TipoBandeja.ENTRADA)).toHaveLength(1);
    expect(gestor.obtenerBandeja(TipoBandeja.SPAM)).toHaveLength(0);
  });

  it('deberia permitir mover correos manualmente entre ENTRADA y SPAM, y eliminar/restaurar desde SPAM', () => {
    const correo = new Correo({
      id: 'mov-spam-1',
      asunto: 'Sospechoso',
      cuerpo: 'Contenido',
      remitente: spammer,
      destinatarios: [ana],
    });

    gestor.recibir(correo);
    expect(gestor.obtenerUbicacion('mov-spam-1')).toBe(TipoBandeja.ENTRADA);

    // Marcar como spam
    gestor.mover('mov-spam-1', TipoBandeja.SPAM);
    expect(gestor.obtenerUbicacion('mov-spam-1')).toBe(TipoBandeja.SPAM);

    // Eliminar desde spam y restaurar vuelve a SPAM
    gestor.eliminar('mov-spam-1');
    expect(gestor.obtenerUbicacion('mov-spam-1')).toBe(TipoBandeja.ELIMINADOS);
    gestor.restaurar('mov-spam-1');
    expect(gestor.obtenerUbicacion('mov-spam-1')).toBe(TipoBandeja.SPAM);

    // Marcar como no es spam (mover a ENTRADA)
    gestor.mover('mov-spam-1', TipoBandeja.ENTRADA);
    expect(gestor.obtenerUbicacion('mov-spam-1')).toBe(TipoBandeja.ENTRADA);
  });

  it('deberia excluir correos de SPAM en la vista de favoritos', () => {
    gestor.bloquearRemitente('ofertas@publicidad.com');
    const correo = new Correo({
      id: 'spam-fav-1',
      asunto: 'Oferta',
      cuerpo: 'Texto',
      remitente: spammer,
      destinatarios: [ana],
      favorito: true,
    });

    gestor.recibir(correo);

    expect(gestor.obtenerFavoritos()).toHaveLength(0);
  });

  it('en ServidorCorreos, un correo enviado a un usuario que bloqueo al remitente llega a su SPAM', () => {
    const servidor = new ServidorCorreos();
    const gestorSpammer = servidor.registrarUsuario(spammer);
    const gestorAna = servidor.registrarUsuario(ana);

    gestorAna.bloquearRemitente(spammer.correo);

    const correo = new Correo({
      id: 'srv-spam-1',
      asunto: 'Hola Ana',
      cuerpo: 'Mensaje no deseado',
      remitente: spammer,
      destinatarios: [ana],
    });

    servidor.enviar(spammer.correo, correo);

    expect(gestorSpammer.obtenerBandeja(TipoBandeja.ENVIADOS)).toHaveLength(1);
    expect(gestorAna.obtenerBandeja(TipoBandeja.ENTRADA)).toHaveLength(0);
    expect(gestorAna.obtenerBandeja(TipoBandeja.SPAM)).toHaveLength(1);
  });
});
