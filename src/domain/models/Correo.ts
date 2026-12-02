import { Contacto } from './Contacto';

export interface PropiedadesCorreo {
  id: string;
  asunto: string;
  cuerpo: string;
  remitente: Contacto;
  destinatarios: Contacto[];
  leido?: boolean;
  favorito?: boolean;
  fechaCreacion?: Date;
  eliminadoPor?: string[]; // Para mantener compatibilidad con instancias existentes o persistencia
  etiquetas?: string[];
}

export class Correo {
  private readonly _id: string;
  private readonly _asunto: string;
  private readonly _cuerpo: string;
  private readonly _remitente: Contacto;
  private readonly _destinatarios: Contacto[];
  private readonly _fechaCreacion: Date;
  private _leido: boolean;
  private _favorito: boolean;
  private _eliminadoPor: Set<string>; //  Control de eliminación independiente por usuario
  private _etiquetas: Map<string, string>; // clave normalizada -> nombre visible

  constructor(propiedades: PropiedadesCorreo) {
    this.validar(propiedades);

    this._id = propiedades.id.trim();
    this._asunto = propiedades.asunto.trim();
    this._cuerpo = propiedades.cuerpo;
    this._remitente = propiedades.remitente;
    // Copia defensiva para proteger el encapsulamiento
    this._destinatarios = [...propiedades.destinatarios];
    this._leido = propiedades.leido ?? false;
    this._favorito = propiedades.favorito ?? false;
    this._fechaCreacion = propiedades.fechaCreacion ?? new Date();
    this._eliminadoPor = new Set(propiedades.eliminadoPor ?? []);
    this._etiquetas = new Map<string, string>();
    for (const etiqueta of propiedades.etiquetas ?? []) {
      this.agregarEtiqueta(etiqueta);
    }
  }

  get id(): string {
    return this._id;
  }

  get asunto(): string {
    return this._asunto;
  }

  get cuerpo(): string {
    return this._cuerpo;
  }

  get remitente(): Contacto {
    return this._remitente;
  }

  /**
   * Retorna una copia de la colección de destinatarios
   * para prevenir modificaciones externas directas.
   */
  get destinatarios(): ReadonlyArray<Contacto> {
    return [...this._destinatarios];
  }

  get leido(): boolean {
    return this._leido;
  }

  get favorito(): boolean {
    return this._favorito;
  }

  get fechaCreacion(): Date {
    return this._fechaCreacion;
  }

  get eliminadoPor(): string[] {
    return Array.from(this._eliminadoPor);
  }

  get etiquetas(): ReadonlyArray<string> {
    return Array.from(this._etiquetas.values());
  }

  agregarEtiqueta(etiqueta: string): void {
    const nombreLimpio = etiqueta ? etiqueta.trim() : '';
    if (nombreLimpio.length === 0) {
      throw new Error('El nombre de la etiqueta no puede estar vacio.');
    }
    const clave = nombreLimpio.toLowerCase();
    if (!this._etiquetas.has(clave)) {
      this._etiquetas.set(clave, nombreLimpio);
    }
  }

  quitarEtiqueta(etiqueta: string): void {
    if (!etiqueta) return;
    this._etiquetas.delete(etiqueta.trim().toLowerCase());
  }

  tieneEtiqueta(etiqueta: string): boolean {
    if (!etiqueta || etiqueta.trim().length === 0) return false;
    return this._etiquetas.has(etiqueta.trim().toLowerCase());
  }

  // Crea una copia independiente del correo para entregar a cada destinatario (estado inicial limpio)
  clonar(): Correo {
    return new Correo({
      id: this._id,
      asunto: this._asunto,
      cuerpo: this._cuerpo,
      remitente: this._remitente,
      destinatarios: [...this._destinatarios],
      fechaCreacion: new Date(this._fechaCreacion.getTime()),
    });
  }

  marcarComoLeido(): void {
    this._leido = true;
  }

  marcarComoNoLeido(): void {
    this._leido = false;
  }

  marcarComoFavorito(): void {
    this._favorito = true;
  }

  desmarcarComoFavorito(): void {
    this._favorito = false;
  }

  /**
   * Marca el correo como eliminado para un usuario específico (por su email o identificador)
   * sin alterar la visibilidad para los demás participantes.
   */
  marcarComoEliminadoPara(emailUsuario: string): void {
    if (emailUsuario && emailUsuario.trim().length > 0) {
      this._eliminadoPor.add(emailUsuario.trim());
    }
  }

  /**
   * Verifica si el correo fue eliminado por un usuario específico.
   */
  estaEliminadoPara(emailUsuario: string): boolean {
    if (!emailUsuario) return false;
    return this._eliminadoPor.has(emailUsuario.trim());
  }

  private validar(propiedades: PropiedadesCorreo): void {
    if (!propiedades.id || propiedades.id.trim().length === 0) {
      throw new Error('El identificador del correo no puede estar vacío.');
    }
    if (!propiedades.asunto || propiedades.asunto.trim().length === 0) {
      throw new Error('El asunto del correo no puede estar vacío.');
    }
    if (!propiedades.remitente) {
      throw new Error('El correo debe tener un remitente válido.');
    }
    if (!propiedades.destinatarios || propiedades.destinatarios.length === 0) {
      throw new Error('El correo debe tener al menos un destinatario.');
    }
  }
}
