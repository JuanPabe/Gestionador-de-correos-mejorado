import { describe, it, expect, beforeEach } from 'vitest';
import { Contacto } from '../../../src/domain/models/Contacto';
import { Correo } from '../../../src/domain/models/Correo';
import { Borrador } from '../../../src/domain/models/Borrador';
import { TipoBandeja } from '../../../src/domain/bandejas/Bandeja';
import { Filtro } from '../../../src/domain/filtros/Filtro';
import { esFavorito } from '../../../src/domain/filtros/PredicadosCorreo';
import { GestorCorreos } from '../../../src/servicios/GestorCorreos';
import { ServidorCorreos } from '../../../src/servicios/ServidorCorreos';

const ana = new Contacto('Ana', 'ana@ucp.edu.ar');
const beto = new Contacto('Beto', 'beto@gmail.com');

describe('GestorCorreos - casos borde', () => {
  let gestor: GestorCorreos;

  beforeEach(() => {
    gestor = new GestorCorreos();
    gestor.recibir(new Correo({ id: 'c1', asunto: 'Hola', cuerpo: '', remitente: beto, destinatarios: [ana] }));
  });

  it('editarBorrador sin cambios deja el borrador igual', () => {
    gestor.guardarBorrador(new Borrador({ id: 'b1', asunto: 'Original', destinatarios: [beto] }));

    const borrador = gestor.editarBorrador('b1', {});

    expect(borrador.asunto).toBe('Original');
    expect(borrador.destinatarios).toHaveLength(1);
  });

  it('editarBorrador puede quitar un destinatario', () => {
    gestor.guardarBorrador(new Borrador({ id: 'b1', destinatarios: [ana, beto] }));

    const borrador = gestor.editarBorrador('b1', { quitarDestinatario: 'ANA@ucp.edu.ar' });

    expect(borrador.destinatarios.map((d) => d.correo)).toEqual(['beto@gmail.com']);
  });

  it('mover a la misma bandeja no hace nada', () => {
    gestor.mover('c1', TipoBandeja.ENTRADA);

    expect(gestor.obtenerUbicacion('c1')).toBe(TipoBandeja.ENTRADA);
    expect(gestor.obtenerBandeja(TipoBandeja.ENTRADA)).toHaveLength(1);
  });

  it('mover a Eliminados equivale a eliminar y recuerda el origen', () => {
    gestor.mover('c1', TipoBandeja.ELIMINADOS);
    gestor.restaurar('c1');

    expect(gestor.obtenerUbicacion('c1')).toBe(TipoBandeja.ENTRADA);
  });

  it('eliminar un correo inexistente tira error', () => {
    expect(() => gestor.eliminar('no-existe')).toThrow('No se encontro el correo con id "no-existe" para eliminar.');
  });

  it('eliminar dos veces el mismo correo no lo duplica en la papelera', () => {
    gestor.eliminar('c1');
    gestor.eliminar('c1');

    expect(gestor.obtenerBandeja(TipoBandeja.ELIMINADOS)).toHaveLength(1);
  });

  it('lista los filtros registrados', () => {
    gestor.registrarFiltro(new Filtro('Favoritos', esFavorito));

    expect(gestor.listarFiltros().map((f) => f.nombre)).toEqual(['Favoritos']);
  });

  it('aplicar un filtro que no existe tira error, tambien en favoritos', () => {
    expect(() => gestor.aplicarFiltro('Nada', TipoBandeja.ENTRADA)).toThrow('No se encontro el filtro con nombre "Nada".');
    expect(() => gestor.aplicarFiltroEnFavoritos('Nada')).toThrow('No se encontro el filtro con nombre "Nada".');
  });

  it('informa los remitentes bloqueados y si una direccion esta bloqueada', () => {
    gestor.bloquearRemitente('beto@gmail.com');

    expect(gestor.estaBloqueado('BETO@gmail.com')).toBe(true);
    expect(gestor.estaBloqueado('ana@ucp.edu.ar')).toBe(false);
    expect(gestor.obtenerRemitentesBloqueados()).toEqual(['beto@gmail.com']);
  });
});

describe('ServidorCorreos - casos borde', () => {
  it('una direccion vacia no esta registrada y no tiene gestor', () => {
    const servidor = new ServidorCorreos();
    servidor.registrarUsuario(ana);

    expect(servidor.estaRegistrado('')).toBe(false);
    expect(() => servidor.obtenerGestor('')).toThrow('No existe ningun usuario registrado');
  });
});
