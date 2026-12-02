import { describe, it, expect, beforeEach } from 'vitest';
import { Contacto } from '../../../src/domain/models/Contacto';
import { Correo } from '../../../src/domain/models/Correo';
import { Borrador } from '../../../src/domain/models/Borrador';
import { TipoBandeja } from '../../../src/domain/bandejas/Bandeja';
import { ServidorCorreos } from '../../../src/servicios/ServidorCorreos';
import { GestorCorreos } from '../../../src/servicios/GestorCorreos';

describe('ServidorCorreos - Reglas de negocio del envio', () => {
  let servidor: ServidorCorreos;
  let ana: Contacto;
  let beto: Contacto;
  let gestorAna: GestorCorreos;
  let gestorBeto: GestorCorreos;

  beforeEach(() => {
    servidor = new ServidorCorreos();
    ana = new Contacto('Ana', 'ana@x.com');
    beto = new Contacto('Beto', 'beto@x.com');
    gestorAna = servidor.registrarUsuario(ana);
    gestorBeto = servidor.registrarUsuario(beto);
  });

  it('impide que un usuario envie un correo en nombre de otro', () => {
    const correo = new Correo({ id: 'c1', asunto: 'Hola', cuerpo: '', remitente: beto, destinatarios: [beto] });

    expect(() => servidor.enviar('ana@x.com', correo)).toThrow('no puede enviar un correo cuyo remitente es');
    expect(gestorAna.obtenerBandeja(TipoBandeja.ENVIADOS)).toHaveLength(0);
    expect(gestorBeto.obtenerBandeja(TipoBandeja.ENTRADA)).toHaveLength(0);
  });

  it('acepta la direccion del remitente sin distinguir mayusculas', () => {
    const correo = new Correo({ id: 'c1', asunto: 'Hola', cuerpo: '', remitente: ana, destinatarios: [beto] });

    servidor.enviar(' ANA@x.com ', correo);

    expect(gestorBeto.obtenerBandeja(TipoBandeja.ENTRADA)).toHaveLength(1);
  });

  it('si el remitente se incluye como destinatario, conserva una unica copia en Enviados', () => {
    const correo = new Correo({ id: 'c1', asunto: 'Hola', cuerpo: '', remitente: ana, destinatarios: [beto, ana] });

    const resultado = servidor.enviar(ana.correo, correo);

    expect(resultado.entregados).toEqual(['beto@x.com']);
    expect(gestorAna.obtenerUbicacion('c1')).toBe(TipoBandeja.ENVIADOS);
    expect(gestorAna.obtenerBandeja(TipoBandeja.ENTRADA)).toHaveLength(0);
    expect(gestorBeto.obtenerBandeja(TipoBandeja.ENTRADA)).toHaveLength(1);
  });

  it('un destinatario repetido recibe el correo una sola vez', () => {
    const correo = new Correo({ id: 'c1', asunto: 'Hola', cuerpo: '', remitente: ana, destinatarios: [beto, beto] });

    const resultado = servidor.enviar(ana.correo, correo);

    expect(resultado.entregados).toEqual(['beto@x.com']);
    expect(gestorBeto.obtenerBandeja(TipoBandeja.ENTRADA)).toHaveLength(1);
  });

  it('el envio es atomico: si un destinatario ya tiene ese id, no se modifica ninguna bandeja', () => {
    const carla = new Contacto('Carla', 'carla@x.com');
    const gestorCarla = servidor.registrarUsuario(carla);
    servidor.enviar(
      carla.correo,
      new Correo({ id: 'c1', asunto: 'Previo', cuerpo: '', remitente: carla, destinatarios: [beto] })
    );

    const conflicto = new Correo({ id: 'c1', asunto: 'Nuevo', cuerpo: '', remitente: ana, destinatarios: [carla, beto] });

    expect(() => servidor.enviar(ana.correo, conflicto)).toThrow('ya existe en su bandeja');
    expect(gestorAna.obtenerBandeja(TipoBandeja.ENVIADOS)).toHaveLength(0);
    expect(gestorCarla.obtenerBandeja(TipoBandeja.ENTRADA)).toHaveLength(0);
    expect(gestorBeto.obtenerBandeja(TipoBandeja.ENTRADA).map((c) => c.asunto)).toEqual(['Previo']);
  });

  describe('enviarBorrador', () => {
    it('falla si el borrador no existe', () => {
      expect(() => servidor.enviarBorrador(ana.correo, 'no-existe')).toThrow('No se encontro el borrador');
    });

    it('un borrador invalido no se envia y permanece en Borradores', () => {
      gestorAna.guardarBorrador(new Borrador({ id: 'b1', asunto: 'Sin destinatarios', remitente: ana }));

      expect(() => servidor.enviarBorrador(ana.correo, 'b1')).toThrow('no es valido');
      expect(gestorAna.obtenerUbicacion('b1')).toBe(TipoBandeja.BORRADORES);
      expect(gestorAna.obtenerBorradores()).toHaveLength(1);
    });

    it('un borrador con remitente ajeno no se envia y permanece en Borradores', () => {
      gestorAna.guardarBorrador(new Borrador({ id: 'b1', asunto: 'Hola', remitente: beto, destinatarios: [beto] }));

      expect(() => servidor.enviarBorrador(ana.correo, 'b1')).toThrow('no puede enviar');
      expect(gestorAna.obtenerUbicacion('b1')).toBe(TipoBandeja.BORRADORES);
      expect(gestorBeto.obtenerBandeja(TipoBandeja.ENTRADA)).toHaveLength(0);
    });
  });
});

describe('GestorCorreos - Operaciones de estado y borradores', () => {
  let gestor: GestorCorreos;
  const ana = new Contacto('Ana', 'ana@x.com');
  const beto = new Contacto('Beto', 'beto@x.com');

  beforeEach(() => {
    gestor = new GestorCorreos();
    gestor.recibir(new Correo({ id: 'c1', asunto: 'Hola', cuerpo: '', remitente: ana, destinatarios: [beto] }));
  });

  it('marca y desmarca leido mediante el gestor', () => {
    gestor.marcarComoLeido('c1');
    expect(gestor.obtenerNoLeidos(TipoBandeja.ENTRADA)).toHaveLength(0);

    gestor.marcarComoNoLeido('c1');
    expect(gestor.obtenerNoLeidos(TipoBandeja.ENTRADA)).toHaveLength(1);
  });

  it('marca y desmarca favorito mediante el gestor sin moverlo de bandeja', () => {
    gestor.marcarComoFavorito('c1');
    expect(gestor.obtenerFavoritos().map((c) => c.id)).toEqual(['c1']);
    expect(gestor.obtenerUbicacion('c1')).toBe(TipoBandeja.ENTRADA);

    gestor.desmarcarComoFavorito('c1');
    expect(gestor.obtenerFavoritos()).toHaveLength(0);
  });

  it('falla al operar sobre un id inexistente', () => {
    expect(() => gestor.marcarComoLeido('nada')).toThrow('No se encontro el correo');
  });

  it('falla al marcar como leido un borrador (no es un correo)', () => {
    gestor.guardarBorrador(new Borrador({ id: 'b1' }));
    expect(() => gestor.marcarComoLeido('b1')).toThrow('no es un correo');
  });

  it('las estadisticas y filtros de Borradores no fallan con borradores incompletos', () => {
    gestor.guardarBorrador(new Borrador({ id: 'b1' }));

    const estadisticas = gestor.obtenerEstadisticas(TipoBandeja.BORRADORES);

    expect(estadisticas.total).toBe(0);
    expect(gestor.obtenerBorradores().map((b) => b.id)).toEqual(['b1']);
  });
});
