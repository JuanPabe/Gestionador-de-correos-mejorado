import { Correo } from '../models/Correo';

// Se encarga solo de decidir que remitentes y dominios estan bloqueados.
// Antes esta logica estaba dentro de GestorCorreos; se separo para que cada
// clase tenga una sola responsabilidad (SOLID: SRP).
export class FiltroSpam {
  private readonly remitentes = new Set<string>();
  private readonly dominios = new Set<string>();

  bloquearRemitente(direccion: string): void {
    const normalizada = this.normalizarDireccion(direccion);
    if (normalizada.length === 0) {
      throw new Error('La direccion de correo a bloquear no puede estar vacia.');
    }
    this.remitentes.add(normalizada);
  }

  desbloquearRemitente(direccion: string): void {
    this.remitentes.delete(this.normalizarDireccion(direccion));
  }

  bloquearDominio(dominio: string): void {
    const normalizado = this.normalizarDominio(dominio);
    if (normalizado.length === 0) {
      throw new Error('El dominio a bloquear no puede estar vacio.');
    }
    this.dominios.add(normalizado);
  }

  desbloquearDominio(dominio: string): void {
    this.dominios.delete(this.normalizarDominio(dominio));
  }

  estaBloqueado(direccion: string): boolean {
    const normalizada = this.normalizarDireccion(direccion);
    if (normalizada.length === 0) return false;
    if (this.remitentes.has(normalizada)) return true;
    const dominio = normalizada.split('@')[1];
    return dominio !== undefined && this.dominios.has(dominio);
  }

  // Predicado: indica si un correo debe ir a Spam segun su remitente
  esSpam = (correo: Correo): boolean => this.estaBloqueado(correo.remitente.correo);

  remitentesBloqueados(): ReadonlyArray<string> {
    return Array.from(this.remitentes);
  }

  dominiosBloqueados(): ReadonlyArray<string> {
    return Array.from(this.dominios);
  }

  private normalizarDireccion(direccion: string): string {
    return direccion ? direccion.trim().toLowerCase() : '';
  }

  private normalizarDominio(dominio: string): string {
    return dominio ? dominio.trim().toLowerCase().replace(/^@+/, '') : '';
  }
}
