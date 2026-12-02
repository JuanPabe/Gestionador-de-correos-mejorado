import { Contacto } from '../domain/models/Contacto';
import { Correo } from '../domain/models/Correo';
import { GestorCorreos } from './GestorCorreos';

export interface ResultadoEnvio {
  correoEnviado: Correo;
  entregados: ReadonlyArray<string>;
  noRegistrados: ReadonlyArray<string>;
}

interface CuentaUsuario {
  usuario: Contacto;
  gestor: GestorCorreos;
}

/**
 * Coordina el intercambio real de correos entre usuarios registrados dentro del sistema.
 * Cada usuario posee su propio GestorCorreos independiente y recibe copias aisladas.
 */
export class ServidorCorreos {
  private readonly cuentas: Map<string, CuentaUsuario>;

  constructor() {
    this.cuentas = new Map<string, CuentaUsuario>();
  }

  registrarUsuario(
    usuario: Contacto,
    gestorPersonalizado?: GestorCorreos
  ): GestorCorreos {
    const clave = usuario.correo.toLowerCase();
    if (this.cuentas.has(clave)) {
      throw new Error(`El usuario con correo "${usuario.correo}" ya esta registrado en el servidor.`);
    }

    const gestor = gestorPersonalizado ?? new GestorCorreos();
    this.cuentas.set(clave, { usuario, gestor });
    return gestor;
  }

  estaRegistrado(email: string): boolean {
    if (!email) return false;
    return this.cuentas.has(email.trim().toLowerCase());
  }

  obtenerGestor(email: string): GestorCorreos {
    const clave = email ? email.trim().toLowerCase() : '';
    const cuenta = this.cuentas.get(clave);
    if (!cuenta) {
      throw new Error(`No existe ningun usuario registrado con el correo "${email}".`);
    }
    return cuenta.gestor;
  }

  listarUsuarios(): ReadonlyArray<Contacto> {
    return Array.from(this.cuentas.values()).map((c) => c.usuario);
  }

  // RF-02: el remitente guarda el correo en Enviados y el servidor entrega una copia
  // independiente en la bandeja de Entrada de cada destinatario registrado.
  enviar(emailRemitente: string, correo: Correo): ResultadoEnvio {
    const gestorRemitente = this.obtenerGestor(emailRemitente);
    this.validarRemitente(emailRemitente, correo);
    this.validarEntregaPosible(correo);
    gestorRemitente.enviar(correo);
    return this.distribuirADestinatarios(correo);
  }

  enviarBorrador(emailRemitente: string, idBorrador: string): ResultadoEnvio {
    const gestorRemitente = this.obtenerGestor(emailRemitente);
    const borrador = gestorRemitente.obtenerBorrador(idBorrador);
    if (!borrador) {
      throw new Error(`No se encontro el borrador con id "${idBorrador}".`);
    }
    // Se valida sobre una conversion previa para no mover el borrador si el envio va a fallar
    const previo = borrador.aCorreo();
    this.validarRemitente(emailRemitente, previo);
    this.validarEntregaPosible(previo);

    const correoEnviado = gestorRemitente.enviarBorrador(idBorrador);
    return this.distribuirADestinatarios(correoEnviado);
  }

  // Impide enviar un correo en nombre de otro usuario
  private validarRemitente(emailRemitente: string, correo: Correo): void {
    if (correo.remitente.correo !== emailRemitente.trim().toLowerCase()) {
      throw new Error(
        `El usuario "${emailRemitente}" no puede enviar un correo cuyo remitente es "${correo.remitente.correo}".`
      );
    }
  }

  // Direcciones de destino sin repetir y sin el propio remitente (su copia queda en Enviados)
  private direccionesDestino(correo: Correo): string[] {
    const remitente = correo.remitente.correo;
    const unicas = new Set(correo.destinatarios.map((d) => d.correo.toLowerCase()));
    unicas.delete(remitente);
    return Array.from(unicas);
  }

  // Verifica ANTES de modificar cualquier bandeja que todas las entregas sean posibles,
  // para que el envio sea atomico (o se entrega a todos o no se modifica nada).
  private validarEntregaPosible(correo: Correo): void {
    for (const direccion of this.direccionesDestino(correo)) {
      const cuenta = this.cuentas.get(direccion);
      const ubicacion = cuenta?.gestor.obtenerUbicacion(correo.id);
      if (ubicacion) {
        throw new Error(
          `No se puede entregar el correo "${correo.id}" a "${direccion}": ya existe en su bandeja ${ubicacion}.`
        );
      }
    }
  }

  private distribuirADestinatarios(correo: Correo): ResultadoEnvio {
    const entregados: string[] = [];
    const noRegistrados: string[] = [];

    for (const direccion of this.direccionesDestino(correo)) {
      const cuentaDestino = this.cuentas.get(direccion);
      if (cuentaDestino) {
        // Copia independiente: las acciones de un usuario no afectan a los demas
        cuentaDestino.gestor.recibir(correo.clonar());
        entregados.push(direccion);
      } else {
        noRegistrados.push(direccion);
      }
    }

    return {
      correoEnviado: correo,
      entregados,
      noRegistrados,
    };
  }
}
