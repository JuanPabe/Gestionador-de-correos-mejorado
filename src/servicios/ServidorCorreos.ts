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

  enviar(emailRemitente: string, correo: Correo): ResultadoEnvio {
    const gestorRemitente = this.obtenerGestor(emailRemitente);
    gestorRemitente.enviar(correo);
    return this.distribuirADestinatarios(correo);
  }

  enviarBorrador(emailRemitente: string, idBorrador: string): ResultadoEnvio {
    const gestorRemitente = this.obtenerGestor(emailRemitente);
    const correoEnviado = gestorRemitente.enviarBorrador(idBorrador);
    return this.distribuirADestinatarios(correoEnviado);
  }

  private distribuirADestinatarios(correo: Correo): ResultadoEnvio {
    const entregados: string[] = [];
    const noRegistrados: string[] = [];

    for (const destinatario of correo.destinatarios) {
      const clave = destinatario.correo.toLowerCase();
      const cuentaDestino = this.cuentas.get(clave);

      if (cuentaDestino) {
        // Entrega una copia independiente para que las acciones de un usuario no afecten a los demas
        cuentaDestino.gestor.recibir(correo.clonar());
        entregados.push(destinatario.correo);
      } else {
        noRegistrados.push(destinatario.correo);
      }
    }

    return {
      correoEnviado: correo,
      entregados,
      noRegistrados,
    };
  }
}
