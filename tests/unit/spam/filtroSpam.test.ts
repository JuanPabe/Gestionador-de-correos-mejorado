import { describe, it, expect, beforeEach } from 'vitest';
import { Contacto } from '../../../src/domain/models/Contacto';
import { Correo } from '../../../src/domain/models/Correo';
import { TipoBandeja } from '../../../src/domain/bandejas/Bandeja';
import { FiltroSpam } from '../../../src/domain/spam/FiltroSpam';
import { GestorCorreos } from '../../../src/servicios/GestorCorreos';
import { asuntoContiene, contenidoContiene } from '../../../src/domain/filtros/PredicadosCorreo';

const ana = new Contacto('Ana', 'ana@ucp.edu.ar');
const spammer = new Contacto('Ofertas', 'ofertas@publicidad.com');
const otroDePublicidad = new Contacto('Ventas', 'ventas@publicidad.com');

const correoDe = (id: string, remitente: Contacto): Correo =>
  new Correo({ id, asunto: 'Asunto ' + id, cuerpo: 'Cuerpo', remitente, destinatarios: [ana] });

describe('FiltroSpam (clase separada del gestor)', () => {
  let filtro: FiltroSpam;

  beforeEach(() => {
    filtro = new FiltroSpam();
  });

  it('bloquea remitentes sin distinguir mayusculas ni espacios', () => {
    filtro.bloquearRemitente('  OFERTAS@publicidad.com ');

    expect(filtro.estaBloqueado('ofertas@publicidad.com')).toBe(true);
    expect(filtro.estaBloqueado('ventas@publicidad.com')).toBe(false);
    expect(filtro.remitentesBloqueados()).toEqual(['ofertas@publicidad.com']);
  });

  it('bloquea un dominio completo, con o sin @ adelante', () => {
    filtro.bloquearDominio('@Publicidad.com');

    expect(filtro.estaBloqueado('ofertas@publicidad.com')).toBe(true);
    expect(filtro.estaBloqueado('ventas@publicidad.com')).toBe(true);
    expect(filtro.estaBloqueado('ana@ucp.edu.ar')).toBe(false);
    expect(filtro.dominiosBloqueados()).toEqual(['publicidad.com']);
  });

  it('desbloquear quita el bloqueo', () => {
    filtro.bloquearRemitente('ofertas@publicidad.com');
    filtro.bloquearDominio('publicidad.com');

    filtro.desbloquearRemitente('ofertas@publicidad.com');
    filtro.desbloquearDominio('publicidad.com');

    expect(filtro.estaBloqueado('ofertas@publicidad.com')).toBe(false);
  });

  it('rechaza bloquear valores vacios', () => {
    expect(() => filtro.bloquearRemitente('   ')).toThrow('no puede estar vacia');
    expect(() => filtro.bloquearDominio('@')).toThrow('no puede estar vacio');
  });

  it('esSpam funciona como predicado sobre un correo', () => {
    filtro.bloquearDominio('publicidad.com');

    expect(filtro.esSpam(correoDe('1', spammer))).toBe(true);
    expect(filtro.esSpam(correoDe('2', ana))).toBe(false);
    expect(filtro.estaBloqueado('')).toBe(false);
  });

  it('el gestor acepta un FiltroSpam inyectado por constructor', () => {
    filtro.bloquearRemitente(spammer.correo);
    const gestor = new GestorCorreos({ filtroSpam: filtro });

    gestor.recibir(correoDe('1', spammer));

    expect(gestor.obtenerUbicacion('1')).toBe(TipoBandeja.SPAM);
  });
});

describe('GestorCorreos - reclasificacion al bloquear y desbloquear', () => {
  let gestor: GestorCorreos;

  beforeEach(() => {
    gestor = new GestorCorreos();
    gestor.recibir(correoDe('s1', spammer));
    gestor.recibir(correoDe('s2', otroDePublicidad));
    gestor.recibir(correoDe('a1', ana));
  });

  it('bloquear un remitente mueve a Spam los correos suyos que ya estaban en Entrada', () => {
    gestor.bloquearRemitente(spammer.correo);

    expect(gestor.obtenerUbicacion('s1')).toBe(TipoBandeja.SPAM);
    expect(gestor.obtenerUbicacion('s2')).toBe(TipoBandeja.ENTRADA);
    expect(gestor.obtenerUbicacion('a1')).toBe(TipoBandeja.ENTRADA);
  });

  it('desbloquear un remitente devuelve sus correos de Spam a Entrada', () => {
    gestor.bloquearRemitente(spammer.correo);

    gestor.desbloquearRemitente(spammer.correo);

    expect(gestor.obtenerUbicacion('s1')).toBe(TipoBandeja.ENTRADA);
    expect(gestor.obtenerBandeja(TipoBandeja.SPAM)).toHaveLength(0);
  });

  it('desbloquear un remitente no saca de Spam si su dominio sigue bloqueado', () => {
    gestor.bloquearRemitente(spammer.correo);
    gestor.bloquearDominio('publicidad.com');

    gestor.desbloquearRemitente(spammer.correo);

    expect(gestor.obtenerUbicacion('s1')).toBe(TipoBandeja.SPAM);
  });

  it('bloquear y desbloquear un dominio mueve todos los correos de ese dominio', () => {
    gestor.bloquearDominio('publicidad.com');
    expect(gestor.obtenerBandeja(TipoBandeja.SPAM).map((c) => c.id).sort()).toEqual(['s1', 's2']);

    gestor.desbloquearDominio('@publicidad.com');
    expect(gestor.obtenerBandeja(TipoBandeja.SPAM)).toHaveLength(0);
    expect(gestor.obtenerBandeja(TipoBandeja.ENTRADA)).toHaveLength(3);
  });

  it('desbloquear no saca de Spam un correo que el usuario movio a mano', () => {
    gestor.mover('a1', TipoBandeja.SPAM);
    gestor.bloquearRemitente(spammer.correo);

    gestor.desbloquearRemitente(spammer.correo);

    expect(gestor.obtenerUbicacion('a1')).toBe(TipoBandeja.SPAM);
  });

  it('desbloquear un dominio vacio no mueve nada', () => {
    gestor.mover('a1', TipoBandeja.SPAM);

    gestor.desbloquearDominio('');

    expect(gestor.obtenerUbicacion('a1')).toBe(TipoBandeja.SPAM);
  });
});

describe('Predicados de texto con texto vacio', () => {
  it('asuntoContiene y contenidoContiene no coinciden con nada si el texto esta vacio', () => {
    const correo = correoDe('1', ana);

    expect(asuntoContiene('')(correo)).toBe(false);
    expect(asuntoContiene('   ')(correo)).toBe(false);
    expect(contenidoContiene('')(correo)).toBe(false);
    expect(asuntoContiene('  asunto ')(correo)).toBe(true);
  });
});
