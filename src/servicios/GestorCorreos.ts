import { Correo } from '../domain/models/Correo';
import { Contacto } from '../domain/models/Contacto';
import { Borrador } from '../domain/models/Borrador';
import {
  Bandeja,
  BandejaEliminados,
  TipoBandeja,
} from '../domain/bandejas/Bandeja';
import { IBandeja } from '../domain/bandejas/IBandeja';
import { Filtro } from '../domain/filtros/Filtro';
import { RegistroFiltros } from '../domain/filtros/RegistroFiltros';
import { FiltroSpam } from '../domain/spam/FiltroSpam';
import { not, Predicado } from '../domain/filtros/Predicados';
import {
  estaLeido,
  esFavorito,
  textoLibreContiene,
  tieneEtiqueta,
  remitenteEs,
  remitenteConDominio,
} from '../domain/filtros/PredicadosCorreo';
import {
  obtenerAsuntos as extraerAsuntos,
  contarNoLeidos,
  porcentajeLeidos,
  contarPorRemitente,
  ResumenEstadisticas,
} from './Estadisticas';

// Lo que se puede guardar en una bandeja del gestor: correos completos o borradores
export type ElementoBandeja = Correo | Borrador;

export interface OpcionesGestorCorreos {
  bandejaEntrada?: IBandeja<ElementoBandeja>;
  bandejaEnviados?: IBandeja<ElementoBandeja>;
  bandejaBorradores?: IBandeja<ElementoBandeja>;
  bandejaSpam?: IBandeja<ElementoBandeja>;
  bandejaEliminados?: BandejaEliminados<ElementoBandeja>;
  registroFiltros?: RegistroFiltros;
  filtroSpam?: FiltroSpam;
}

// Matriz declarativa de transiciones fisicas permitidas entre bandejas (SOLID: OCP)
const MOVIMIENTOS_PERMITIDOS: ReadonlyMap<TipoBandeja, ReadonlyArray<TipoBandeja>> = new Map([
  [TipoBandeja.ENTRADA, [TipoBandeja.ELIMINADOS, TipoBandeja.SPAM]],
  [TipoBandeja.ENVIADOS, [TipoBandeja.ELIMINADOS]],
  [TipoBandeja.BORRADORES, [TipoBandeja.ELIMINADOS]],
  [TipoBandeja.SPAM, [TipoBandeja.ENTRADA, TipoBandeja.ELIMINADOS]],
  [TipoBandeja.ELIMINADOS, []], // Solo se sale de eliminados mediante restaurar()
]);

export class GestorCorreos {
  private readonly bandejas: Map<TipoBandeja, IBandeja<ElementoBandeja>>;
  private readonly papelera: BandejaEliminados<ElementoBandeja>;
  private readonly registroFiltros: RegistroFiltros;
  private readonly filtroSpam: FiltroSpam;

  // Inyeccion de dependencias desacoplada con valores por defecto (SOLID: DIP)
  constructor(opciones: OpcionesGestorCorreos = {}) {
    this.bandejas = new Map<TipoBandeja, IBandeja<ElementoBandeja>>();
    this.bandejas.set(
      TipoBandeja.ENTRADA,
      opciones.bandejaEntrada ?? new Bandeja<ElementoBandeja>(TipoBandeja.ENTRADA)
    );
    this.bandejas.set(
      TipoBandeja.ENVIADOS,
      opciones.bandejaEnviados ?? new Bandeja<ElementoBandeja>(TipoBandeja.ENVIADOS)
    );
    this.bandejas.set(
      TipoBandeja.BORRADORES,
      opciones.bandejaBorradores ?? new Bandeja<ElementoBandeja>(TipoBandeja.BORRADORES)
    );
    this.bandejas.set(
      TipoBandeja.SPAM,
      opciones.bandejaSpam ?? new Bandeja<ElementoBandeja>(TipoBandeja.SPAM)
    );

    this.papelera = opciones.bandejaEliminados ?? new BandejaEliminados<ElementoBandeja>();
    this.bandejas.set(TipoBandeja.ELIMINADOS, this.papelera);

    this.registroFiltros = opciones.registroFiltros ?? new RegistroFiltros();
    this.filtroSpam = opciones.filtroSpam ?? new FiltroSpam();
  }

  // Devuelve solo los Correo de la bandeja. Los Borrador (aun incompletos) se consultan con
  // obtenerBorradores(), asi las consultas, filtros y estadisticas trabajan siempre sobre
  // objetos con todos sus datos obligatorios (evita errores en tiempo de ejecucion).
  obtenerBandeja(tipo: TipoBandeja): ReadonlyArray<Correo> {
    const bandeja = this.bandejas.get(tipo);
    if (!bandeja) return [];
    return bandeja.obtenerTodos().filter((e): e is Correo => e instanceof Correo);
  }

  obtenerBorradores(): ReadonlyArray<Borrador> {
    return this.bandejas
      .get(TipoBandeja.BORRADORES)!
      .obtenerTodos()
      .filter((e): e is Borrador => e instanceof Borrador);
  }

  obtenerUbicacion(idCorreo: string): TipoBandeja | undefined {
    for (const [tipo, bandeja] of this.bandejas.entries()) {
      if (bandeja.contiene(idCorreo)) {
        return tipo;
      }
    }
    return undefined;
  }

  recibir(correo: Correo): void {
    const ubicacion = this.obtenerUbicacion(correo.id);
    if (ubicacion) {
      throw new Error(
        `El correo con ID "${correo.id}" ya existe en el sistema (bandeja ${ubicacion}).`
      );
    }
    const bandejaDestino = this.filtroSpam.esSpam(correo)
      ? this.bandejas.get(TipoBandeja.SPAM)!
      : this.bandejas.get(TipoBandeja.ENTRADA)!;
    bandejaDestino.agregar(correo);
  }

  // Guarda en Borradores un Borrador (incompleto) o un Correo ya armado que todavia no se envio
  guardarBorrador(elemento: ElementoBandeja): void {
    const ubicacion = this.obtenerUbicacion(elemento.id);
    if (ubicacion) {
      throw new Error(
        `El elemento con ID "${elemento.id}" ya existe en el sistema (bandeja ${ubicacion}).`
      );
    }
    this.bandejas.get(TipoBandeja.BORRADORES)!.agregar(elemento);
  }

  obtenerBorrador(id: string): Borrador | undefined {
    const bandejaBorradores = this.bandejas.get(TipoBandeja.BORRADORES)!;
    const elemento = bandejaBorradores.obtenerPorId(id);
    return elemento instanceof Borrador ? elemento : undefined;
  }

  editarBorrador(
    id: string,
    cambios: {
      asunto?: string;
      cuerpo?: string;
      remitente?: Contacto;
      agregarDestinatario?: Contacto;
      quitarDestinatario?: string;
    }
  ): Borrador {
    const borrador = this.obtenerBorrador(id);
    if (!borrador) {
      throw new Error(`No se encontro el borrador con id "${id}".`);
    }

    if (cambios.asunto !== undefined) {
      borrador.editarAsunto(cambios.asunto);
    }
    if (cambios.cuerpo !== undefined) {
      borrador.editarCuerpo(cambios.cuerpo);
    }
    if (cambios.remitente !== undefined) {
      borrador.definirRemitente(cambios.remitente);
    }
    if (cambios.agregarDestinatario !== undefined) {
      borrador.agregarDestinatario(cambios.agregarDestinatario);
    }
    if (cambios.quitarDestinatario !== undefined) {
      borrador.quitarDestinatario(cambios.quitarDestinatario);
    }

    return borrador;
  }

  enviarBorrador(id: string): Correo {
    const borrador = this.obtenerBorrador(id);
    if (!borrador) {
      throw new Error(`No se encontro el borrador con id "${id}".`);
    }

    // Valida y convierte a Correo inmutable (RF-02 y RF-07)
    const correo = borrador.aCorreo();

    const bandejaBorradores = this.bandejas.get(TipoBandeja.BORRADORES)!;
    bandejaBorradores.quitar(id);

    const bandejaEnviados = this.bandejas.get(TipoBandeja.ENVIADOS)!;
    bandejaEnviados.agregar(correo);

    return correo;
  }

  enviar(correo: Correo): void {
    const ubicacion = this.obtenerUbicacion(correo.id);
    if (ubicacion && ubicacion !== TipoBandeja.BORRADORES) {
      throw new Error(
        `No se puede enviar el correo con ID "${correo.id}" porque ya pertenece a la bandeja ${ubicacion}.`
      );
    }

    const bandejaBorradores = this.bandejas.get(TipoBandeja.BORRADORES)!;
    if (bandejaBorradores.contiene(correo.id)) {
      bandejaBorradores.quitar(correo.id);
    }

    const bandejaEnviados = this.bandejas.get(TipoBandeja.ENVIADOS)!;
    bandejaEnviados.agregar(correo);
  }

  mover(idCorreo: string, destino: TipoBandeja): void {
    const ubicacionActual = this.obtenerUbicacion(idCorreo);
    if (!ubicacionActual) {
      throw new Error(`No se encontro el correo con id "${idCorreo}" en ninguna bandeja.`);
    }

    if (ubicacionActual === destino) {
      return;
    }

    if (destino === TipoBandeja.ELIMINADOS) {
      this.eliminar(idCorreo);
      return;
    }

    const permitidos = MOVIMIENTOS_PERMITIDOS.get(ubicacionActual) ?? [];
    if (!permitidos.includes(destino)) {
      throw new Error(
        `Movimiento no permitido: no se puede mover un correo desde ${ubicacionActual} hacia ${destino}.`
      );
    }

    const bandejaOrigen = this.bandejas.get(ubicacionActual)!;
    const correo = bandejaOrigen.quitar(idCorreo)!;

    const bandejaDestino = this.bandejas.get(destino)!;
    bandejaDestino.agregar(correo);
  }

  // Eliminacion logica: traslada el elemento a Eliminados recordando su bandeja de origen (RF-06).
  // Como cada usuario tiene su propio gestor y recibe una copia del correo, eliminar aqui
  // no afecta las bandejas de los demas destinatarios ni los Enviados del remitente.
  eliminar(idCorreo: string): void {
    const ubicacionActual = this.obtenerUbicacion(idCorreo);
    if (!ubicacionActual) {
      throw new Error(`No se encontro el correo con id "${idCorreo}" para eliminar.`);
    }

    if (ubicacionActual === TipoBandeja.ELIMINADOS) {
      return;
    }

    const bandejaOrigen = this.bandejas.get(ubicacionActual)!;
    const elementoRemovido = bandejaOrigen.quitar(idCorreo)!;
    this.papelera.agregarConOrigen(elementoRemovido, ubicacionActual);
  }

  restaurar(idCorreo: string): void {
    const restaurado = this.papelera.restaurar(idCorreo);
    if (!restaurado) {
      throw new Error(`No se puede restaurar el correo "${idCorreo}" porque no esta en Eliminados.`);
    }

    const bandejaDestino = this.bandejas.get(restaurado.bandejaOrigen)!;
    bandejaDestino.agregar(restaurado.correo);
  }

  // --- Estado de lectura y favoritos mediante operaciones del gestor (RF-08 y RF-09) ---

  marcarComoLeido(idCorreo: string): void {
    this.buscarCorreoPorId(idCorreo).marcarComoLeido();
  }

  marcarComoNoLeido(idCorreo: string): void {
    this.buscarCorreoPorId(idCorreo).marcarComoNoLeido();
  }

  marcarComoFavorito(idCorreo: string): void {
    this.buscarCorreoPorId(idCorreo).marcarComoFavorito();
  }

  desmarcarComoFavorito(idCorreo: string): void {
    this.buscarCorreoPorId(idCorreo).desmarcarComoFavorito();
  }

  // Refactor funcional: filtra correos no leidos usando combinador not(estaLeido) (RF-08)
  obtenerNoLeidos(tipo: TipoBandeja): ReadonlyArray<Correo> {
    const correos = this.obtenerBandeja(tipo);
    return correos.filter(not(estaLeido));
  }

  // Refactor funcional: filtra favoritos activos usando predicado puro esFavorito (RF-09)
  obtenerFavoritos(): ReadonlyArray<Correo> {
    const bandejasActivas: TipoBandeja[] = [
      TipoBandeja.ENTRADA,
      TipoBandeja.ENVIADOS,
      TipoBandeja.BORRADORES,
    ];

    const todosLosActivos: Correo[] = [];
    for (const tipo of bandejasActivas) {
      todosLosActivos.push(...this.obtenerBandeja(tipo));
    }

    return todosLosActivos.filter(esFavorito);
  }

  // Busqueda libre funcional e inmutable sobre la Bandeja de Entrada (RF-04)
  buscar(texto: string): ReadonlyArray<Correo> {
    if (!texto || texto.trim().length === 0) {
      return [];
    }
    const correosEntrada = this.obtenerBandeja(TipoBandeja.ENTRADA);
    const predicado = textoLibreContiene(texto);
    return correosEntrada.filter(predicado);
  }

  // Registro y aplicacion dinamica de filtros sobre cualquier bandeja (RF-05)
  registrarFiltro(filtro: Filtro): void {
    this.registroFiltros.registrar(filtro);
  }

  obtenerFiltro(nombre: string): Filtro | undefined {
    return this.registroFiltros.obtener(nombre);
  }

  listarFiltros(): ReadonlyArray<Filtro> {
    return this.registroFiltros.listar();
  }

  aplicarFiltro(nombre: string, tipoBandeja: TipoBandeja): ReadonlyArray<Correo> {
    const filtro = this.registroFiltros.obtener(nombre);
    if (!filtro) {
      throw new Error(`No se encontro el filtro con nombre "${nombre}".`);
    }
    const correos = this.obtenerBandeja(tipoBandeja);
    return filtro.aplicar(correos);
  }

  // Permite combinar filtros dinamicamente dentro de la vista de favoritos (RF-09)
  aplicarFiltroEnFavoritos(nombre: string): ReadonlyArray<Correo> {
    const filtro = this.registroFiltros.obtener(nombre);
    if (!filtro) {
      throw new Error(`No se encontro el filtro con nombre "${nombre}".`);
    }
    const favoritos = this.obtenerFavoritos();
    return filtro.aplicar(favoritos);
  }

  // Obtiene la lista de asuntos de una bandeja mediante map funcional (RF-10)
  obtenerAsuntos(tipo: TipoBandeja): ReadonlyArray<string> {
    const correos = this.obtenerBandeja(tipo);
    return extraerAsuntos(correos);
  }

  // Genera metricas estadisticas sobre la bandeja usando reduce funcional (RF-10)
  obtenerEstadisticas(tipo: TipoBandeja): ResumenEstadisticas {
    const correos = this.obtenerBandeja(tipo);
    return {
      total: correos.length,
      noLeidos: contarNoLeidos(correos),
      porcentajeLeidos: porcentajeLeidos(correos),
      porRemitente: contarPorRemitente(correos),
    };
  }

  // --- Gestion de Spam y Bloqueo de Remitentes/Dominios ---

  // Bloquear mueve a Spam los correos de ese remitente que ya estaban en Entrada
  bloquearRemitente(direccionCorreo: string): void {
    this.filtroSpam.bloquearRemitente(direccionCorreo);
    this.moverEntre(TipoBandeja.ENTRADA, TipoBandeja.SPAM, this.filtroSpam.esSpam);
  }

  // Desbloquear devuelve a Entrada los correos de ese remitente que estaban en Spam
  desbloquearRemitente(direccionCorreo: string): void {
    this.filtroSpam.desbloquearRemitente(direccionCorreo);
    this.moverEntre(TipoBandeja.SPAM, TipoBandeja.ENTRADA, (c) =>
      remitenteEs(direccionCorreo)(c) && !this.filtroSpam.esSpam(c)
    );
  }

  bloquearDominio(dominio: string): void {
    this.filtroSpam.bloquearDominio(dominio);
    this.moverEntre(TipoBandeja.ENTRADA, TipoBandeja.SPAM, this.filtroSpam.esSpam);
  }

  desbloquearDominio(dominio: string): void {
    this.filtroSpam.desbloquearDominio(dominio);
    const limpio = dominio ? dominio.trim().replace(/^@+/, '') : '';
    this.moverEntre(TipoBandeja.SPAM, TipoBandeja.ENTRADA, (c) =>
      limpio.length > 0 && remitenteConDominio(limpio)(c) && !this.filtroSpam.esSpam(c)
    );
  }

  estaBloqueado(direccionCorreo: string): boolean {
    return this.filtroSpam.estaBloqueado(direccionCorreo);
  }

  obtenerRemitentesBloqueados(): ReadonlyArray<string> {
    return this.filtroSpam.remitentesBloqueados();
  }

  obtenerDominiosBloqueados(): ReadonlyArray<string> {
    return this.filtroSpam.dominiosBloqueados();
  }

  // Mueve de una bandeja a otra los correos que cumplen el predicado
  private moverEntre(origen: TipoBandeja, destino: TipoBandeja, predicado: Predicado): void {
    this.obtenerBandeja(origen)
      .filter(predicado)
      .forEach((correo) => this.mover(correo.id, destino));
  }

  // --- Gestion de Etiquetas Personalizadas ---

  // Busca un Correo en cualquier bandeja del usuario (incluida Eliminados)
  private buscarCorreoPorId(idCorreo: string): Correo {
    const ubicacion = this.obtenerUbicacion(idCorreo);
    if (!ubicacion) {
      throw new Error(`No se encontro el correo con id "${idCorreo}" en ninguna bandeja.`);
    }
    const elemento = this.bandejas.get(ubicacion)!.obtenerPorId(idCorreo);
    if (!(elemento instanceof Correo)) {
      throw new Error(`El elemento con id "${idCorreo}" no es un correo (es un borrador).`);
    }
    return elemento;
  }

  etiquetarCorreo(idCorreo: string, etiqueta: string): void {
    const correo = this.buscarCorreoPorId(idCorreo);
    correo.agregarEtiqueta(etiqueta);
  }

  quitarEtiquetaCorreo(idCorreo: string, etiqueta: string): void {
    const correo = this.buscarCorreoPorId(idCorreo);
    correo.quitarEtiqueta(etiqueta);
  }

  obtenerPorEtiqueta(etiqueta: string, tipoBandeja?: TipoBandeja): ReadonlyArray<Correo> {
    const predicado = tieneEtiqueta(etiqueta);
    if (tipoBandeja !== undefined) {
      return this.obtenerBandeja(tipoBandeja).filter(predicado);
    }

    const bandejasActivas: TipoBandeja[] = [
      TipoBandeja.ENTRADA,
      TipoBandeja.ENVIADOS,
    ];
    const resultados: Correo[] = [];
    for (const tipo of bandejasActivas) {
      resultados.push(...this.obtenerBandeja(tipo).filter(predicado));
    }
    return resultados;
  }
}
