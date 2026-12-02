import { describe, it, expect, beforeEach } from 'vitest';
import { Contacto } from '../../../src/domain/models/Contacto';
import { Correo } from '../../../src/domain/models/Correo';
import { Filtro } from '../../../src/domain/filtros/Filtro';
import { and, not } from '../../../src/domain/filtros/Predicados';
import { tieneEtiqueta, estaLeido } from '../../../src/domain/filtros/PredicadosCorreo';
import { TipoBandeja } from '../../../src/domain/bandejas/Bandeja';
import { GestorCorreos } from '../../../src/servicios/GestorCorreos';

describe('Etiquetas personalizadas y filtrado por etiquetas', () => {
  let remitente: Contacto;
  let destinatario: Contacto;
  let correo: Correo;

  beforeEach(() => {
    remitente = new Contacto('Profesor', 'profesor@ucp.edu.ar');
    destinatario = new Contacto('Juan', 'juan@ucp.edu.ar');
    correo = new Correo({
      id: 'etq-1',
      asunto: 'Entrega final',
      cuerpo: 'Adjunto consignas',
      remitente,
      destinatarios: [destinatario],
    });
  });

  it('deberia agregar, consultar y quitar etiquetas sin duplicar por mayusculas/minusculas', () => {
    correo.agregarEtiqueta('Facultad');
    correo.agregarEtiqueta('  facultad ');
    correo.agregarEtiqueta('Importante');

    expect(correo.etiquetas).toEqual(['Facultad', 'Importante']);
    expect(correo.tieneEtiqueta('FACULTAD')).toBe(true);
    expect(correo.tieneEtiqueta('Trabajo')).toBe(false);

    correo.quitarEtiqueta('facultad');
    expect(correo.etiquetas).toEqual(['Importante']);
    expect(correo.tieneEtiqueta('Facultad')).toBe(false);
  });

  it('deberia rechazar etiquetas vacias', () => {
    expect(() => correo.agregarEtiqueta('   ')).toThrow(
      'El nombre de la etiqueta no puede estar vacio.'
    );
  });

  it('deberia filtrar correos combinando tieneEtiqueta con predicados compuestos', () => {
    const correo2 = new Correo({
      id: 'etq-2',
      asunto: 'Factura',
      cuerpo: 'Pago mensual',
      remitente,
      destinatarios: [destinatario],
      leido: true,
      etiquetas: ['Trabajo'],
    });
    correo.agregarEtiqueta('Trabajo');

    const filtroTrabajoNoLeido = new Filtro(
      'Trabajo pendiente',
      and(tieneEtiqueta('trabajo'), not(estaLeido))
    );

    const resultado = filtroTrabajoNoLeido.aplicar([correo, correo2]);
    expect(resultado).toHaveLength(1);
    expect(resultado[0].id).toBe('etq-1');
  });

  it('deberia permitir etiquetar y consultar correos por etiqueta desde GestorCorreos', () => {
    const gestor = new GestorCorreos();
    const correo2 = new Correo({
      id: 'etq-env-1',
      asunto: 'Consulta',
      cuerpo: 'Duda sobre el parcial',
      remitente: destinatario,
      destinatarios: [remitente],
    });

    gestor.recibir(correo);
    gestor.enviar(correo2);

    gestor.etiquetarCorreo('etq-1', 'Facultad');
    gestor.etiquetarCorreo('etq-env-1', 'Facultad');

    expect(gestor.obtenerPorEtiqueta('facultad')).toHaveLength(2);
    expect(gestor.obtenerPorEtiqueta('facultad', TipoBandeja.ENTRADA)).toHaveLength(1);

    gestor.quitarEtiquetaCorreo('etq-1', 'Facultad');
    expect(gestor.obtenerPorEtiqueta('facultad')).toHaveLength(1);
  });
});
