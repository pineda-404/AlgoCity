import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { createHash, randomBytes } from 'node:crypto';
import type { Profile, SessionSummary } from '../shared/profile';

/**
 * Base de datos de AlgoCity: cuentas (usuario y contraseña cifrada), perfiles, sesiones de
 * práctica y accesos (tokens de sesión iniciada).
 *
 * Usa SQLite integrado en Node (`node:sqlite`, Node 22.5+), sin dependencias nativas. Si
 * la versión de Node no lo trae, guarda lo mismo en un archivo JSON con escritura atómica.
 * En ambos casos los datos sobreviven a reinicios del servidor y se pueden revisar con
 * GET /api/db/estado.
 */
export interface Usuario {
  id: string;
  usuario: string;
  nombre: string;
  rol: string;
  creado: string;
  actualizado: string;
}

/** Cuenta con el hash de la contraseña (nunca sale del servidor). */
export interface Cuenta extends Usuario {
  clave: string;
}

export interface EstadoDb {
  motor: 'sqlite' | 'json';
  archivo: string;
  usuarios: number;
  sesiones: number;
  accesos: number;
  ultimaEscritura: string | null;
}

export interface Almacen {
  readonly motor: 'sqlite' | 'json';
  /** Crea la cuenta con su perfil inicial. Devuelve null si el nombre de usuario ya existe. */
  crearCuenta(usuario: string, claveHash: string, perfil: Profile): Usuario | null;
  cuenta(usuario: string): Cuenta | null;
  usuarioPorId(id: string): Usuario | null;
  perfil(id: string): Profile | null;
  /** Actualiza el perfil y sus sesiones de una cuenta que ya existe. */
  guardar(perfil: Profile): Usuario;
  cambiarClave(id: string, claveHash: string): void;
  /** Abre una sesión: devuelve el token (solo se guarda su hash). */
  crearAcceso(id: string): string;
  /** Id de la cuenta dueña del token, o null si no existe o venció. */
  idPorToken(token: string): string | null;
  borrarAcceso(token: string): void;
  /** Borra la cuenta, su perfil, sus sesiones y sus accesos (derecho a borrar mis datos). */
  borrar(id: string): void;
  estado(): EstadoDb;
  cerrar(): void;
}

/** Una sesión iniciada dura 30 días sin volver a escribir la contraseña. */
export const DURACION_ACCESO_MS = 30 * 24 * 3600 * 1000;

const ahora = () => new Date().toISOString();
const hashToken = (t: string) => createHash('sha256').update(t).digest('hex');
const nuevoToken = () => randomBytes(32).toString('base64url');
const vigente = (creado: string, t = Date.now()) => t - Date.parse(creado) < DURACION_ACCESO_MS;

// ------------------------------------------------------------------ SQLite

interface SqliteDb {
  exec(sql: string): void;
  prepare(sql: string): { run(...a: unknown[]): unknown; get(...a: unknown[]): unknown; all(...a: unknown[]): unknown[] };
  close(): void;
}

class AlmacenSqlite implements Almacen {
  readonly motor = 'sqlite' as const;
  private db: SqliteDb;
  private ultima: string | null = null;

  constructor(private archivo: string, Database: new (f: string) => SqliteDb) {
    this.db = new Database(archivo);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS usuarios (
        id TEXT PRIMARY KEY,
        usuario TEXT NOT NULL UNIQUE,
        clave TEXT NOT NULL,
        nombre TEXT NOT NULL,
        rol TEXT NOT NULL,
        creado TEXT NOT NULL,
        actualizado TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS perfiles (
        usuario_id TEXT PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
        datos TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sesiones (
        id TEXT NOT NULL,
        usuario_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        fecha TEXT NOT NULL,
        algoritmo TEXT NOT NULL,
        ejercicio TEXT NOT NULL,
        titulo TEXT NOT NULL,
        pasos INTEGER NOT NULL,
        errores INTEGER NOT NULL,
        pistas INTEGER NOT NULL,
        duracion_seg INTEGER NOT NULL,
        completado INTEGER NOT NULL,
        examen INTEGER NOT NULL,
        nota INTEGER,
        PRIMARY KEY (usuario_id, id)
      );
      CREATE INDEX IF NOT EXISTS sesiones_algoritmo ON sesiones(algoritmo);
      CREATE TABLE IF NOT EXISTS accesos (
        token_hash TEXT PRIMARY KEY,
        usuario_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        creado TEXT NOT NULL
      );
    `);
  }

  private tx<T>(fn: () => T): T {
    this.db.exec('BEGIN');
    try {
      const r = fn();
      this.db.exec('COMMIT');
      this.ultima = ahora();
      return r;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  private sinClave(c: Cuenta | undefined): Usuario | null {
    if (!c) return null;
    const { clave: _c, ...u } = c;
    return { ...u };
  }

  private escribirPerfil(perfil: Profile) {
    this.db.prepare('INSERT INTO perfiles (usuario_id, datos) VALUES (?, ?) ON CONFLICT(usuario_id) DO UPDATE SET datos = excluded.datos').run(perfil.id, JSON.stringify(perfil));
    const ins = this.db.prepare(`INSERT INTO sesiones (id, usuario_id, fecha, algoritmo, ejercicio, titulo, pasos, errores, pistas, duracion_seg, completado, examen, nota)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(usuario_id, id) DO NOTHING`);
    for (const s of perfil.sesiones as SessionSummary[]) {
      ins.run(s.id, perfil.id, s.fecha, s.algoritmo, s.ejercicio, s.titulo, s.pasos, s.errores, s.pistas, Math.round(s.duracionSeg), s.completado ? 1 : 0, s.examen ? 1 : 0, s.nota);
    }
  }

  crearCuenta(usuario: string, claveHash: string, perfil: Profile): Usuario | null {
    if (this.cuenta(usuario) || this.usuarioPorId(perfil.id)) return null;
    const t = ahora();
    this.tx(() => {
      this.db.prepare('INSERT INTO usuarios (id, usuario, clave, nombre, rol, creado, actualizado) VALUES (?, ?, ?, ?, ?, ?, ?)').run(perfil.id, usuario, claveHash, perfil.nombre, perfil.rol, t, t);
      this.escribirPerfil(perfil);
    });
    return this.usuarioPorId(perfil.id);
  }

  cuenta(usuario: string): Cuenta | null {
    return (this.db.prepare('SELECT * FROM usuarios WHERE usuario = ?').get(usuario) as Cuenta | undefined) ?? null;
  }

  usuarioPorId(id: string): Usuario | null {
    return this.sinClave(this.db.prepare('SELECT * FROM usuarios WHERE id = ?').get(id) as Cuenta | undefined);
  }

  perfil(id: string): Profile | null {
    const p = this.db.prepare('SELECT datos FROM perfiles WHERE usuario_id = ?').get(id) as { datos: string } | undefined;
    return p ? (JSON.parse(p.datos) as Profile) : null;
  }

  guardar(perfil: Profile): Usuario {
    this.tx(() => {
      this.db.prepare('UPDATE usuarios SET nombre = ?, rol = ?, actualizado = ? WHERE id = ?').run(perfil.nombre, perfil.rol, ahora(), perfil.id);
      this.escribirPerfil(perfil);
    });
    return this.usuarioPorId(perfil.id)!;
  }

  cambiarClave(id: string, claveHash: string) {
    this.tx(() => {
      this.db.prepare('UPDATE usuarios SET clave = ?, actualizado = ? WHERE id = ?').run(claveHash, ahora(), id);
      this.db.prepare('DELETE FROM accesos WHERE usuario_id = ?').run(id); // cierra las demás sesiones
    });
  }

  crearAcceso(id: string): string {
    const token = nuevoToken();
    this.tx(() => {
      this.db.prepare('DELETE FROM accesos WHERE usuario_id = ? AND creado < ?').run(id, new Date(Date.now() - DURACION_ACCESO_MS).toISOString());
      this.db.prepare('INSERT INTO accesos (token_hash, usuario_id, creado) VALUES (?, ?, ?)').run(hashToken(token), id, ahora());
    });
    return token;
  }

  idPorToken(token: string): string | null {
    const a = this.db.prepare('SELECT usuario_id, creado FROM accesos WHERE token_hash = ?').get(hashToken(token)) as { usuario_id: string; creado: string } | undefined;
    return a && vigente(a.creado) ? a.usuario_id : null;
  }

  borrarAcceso(token: string) {
    this.db.prepare('DELETE FROM accesos WHERE token_hash = ?').run(hashToken(token));
    this.ultima = ahora();
  }

  borrar(id: string) {
    this.db.prepare('DELETE FROM usuarios WHERE id = ?').run(id); // perfil, sesiones y accesos caen en cascada
    this.ultima = ahora();
  }

  estado(): EstadoDb {
    const n = (sql: string) => (this.db.prepare(sql).get() as { n: number }).n;
    return {
      motor: 'sqlite', archivo: this.archivo, usuarios: n('SELECT COUNT(*) AS n FROM usuarios'), sesiones: n('SELECT COUNT(*) AS n FROM sesiones'),
      accesos: n('SELECT COUNT(*) AS n FROM accesos'), ultimaEscritura: this.ultima,
    };
  }

  cerrar() {
    this.db.close();
  }
}

// ------------------------------------------------------------------ JSON (respaldo)

interface DatosJson {
  usuarios: Record<string, Cuenta>;
  perfiles: Record<string, Profile>;
  accesos: Record<string, { usuario: string; creado: string }>;
}

class AlmacenJson implements Almacen {
  readonly motor = 'json' as const;
  private datos: DatosJson = { usuarios: {}, perfiles: {}, accesos: {} };
  private ultima: string | null = null;

  constructor(private archivo: string) {
    if (existsSync(archivo)) this.datos = { usuarios: {}, perfiles: {}, accesos: {}, ...(JSON.parse(readFileSync(archivo, 'utf8')) as Partial<DatosJson>) };
  }

  private escribir() {
    const tmp = `${this.archivo}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.datos));
    renameSync(tmp, this.archivo); // escritura atómica: nunca queda un archivo a medias
    this.ultima = ahora();
  }

  private sinClave(c: Cuenta | undefined): Usuario | null {
    if (!c) return null;
    const { clave: _c, ...u } = c;
    return { ...u };
  }

  crearCuenta(usuario: string, claveHash: string, perfil: Profile) {
    if (this.cuenta(usuario) || this.datos.usuarios[perfil.id]) return null;
    const t = ahora();
    this.datos.usuarios[perfil.id] = { id: perfil.id, usuario, clave: claveHash, nombre: perfil.nombre, rol: perfil.rol, creado: t, actualizado: t };
    this.datos.perfiles[perfil.id] = perfil;
    this.escribir();
    return this.usuarioPorId(perfil.id);
  }

  cuenta(usuario: string) {
    return Object.values(this.datos.usuarios).find((x) => x.usuario === usuario) ?? null;
  }

  usuarioPorId(id: string) {
    return this.sinClave(this.datos.usuarios[id]);
  }

  perfil(id: string) {
    return this.datos.perfiles[id] ?? null;
  }

  guardar(perfil: Profile) {
    const u = this.datos.usuarios[perfil.id];
    this.datos.usuarios[perfil.id] = { ...u, nombre: perfil.nombre, rol: perfil.rol, actualizado: ahora() };
    this.datos.perfiles[perfil.id] = perfil;
    this.escribir();
    return this.usuarioPorId(perfil.id)!;
  }

  cambiarClave(id: string, claveHash: string) {
    this.datos.usuarios[id] = { ...this.datos.usuarios[id], clave: claveHash, actualizado: ahora() };
    for (const [h, a] of Object.entries(this.datos.accesos)) if (a.usuario === id) delete this.datos.accesos[h];
    this.escribir();
  }

  crearAcceso(id: string) {
    const token = nuevoToken();
    for (const [h, a] of Object.entries(this.datos.accesos)) if (!vigente(a.creado)) delete this.datos.accesos[h];
    this.datos.accesos[hashToken(token)] = { usuario: id, creado: ahora() };
    this.escribir();
    return token;
  }

  idPorToken(token: string) {
    const a = this.datos.accesos[hashToken(token)];
    return a && vigente(a.creado) && this.datos.usuarios[a.usuario] ? a.usuario : null;
  }

  borrarAcceso(token: string) {
    delete this.datos.accesos[hashToken(token)];
    this.escribir();
  }

  borrar(id: string) {
    delete this.datos.usuarios[id];
    delete this.datos.perfiles[id];
    for (const [h, a] of Object.entries(this.datos.accesos)) if (a.usuario === id) delete this.datos.accesos[h];
    this.escribir();
  }

  estado(): EstadoDb {
    const sesiones = Object.values(this.datos.perfiles).reduce((n, p) => n + p.sesiones.length, 0);
    return {
      motor: 'json', archivo: this.archivo, usuarios: Object.keys(this.datos.usuarios).length, sesiones,
      accesos: Object.keys(this.datos.accesos).length, ultimaEscritura: this.ultima,
    };
  }

  cerrar() {
    /* nada que cerrar */
  }
}

/**
 * Abre la base de datos en `dir` (por defecto data/db). `forzarJson` sirve para las pruebas.
 * El archivo es `algocity-cuentas.*`: el de la versión anterior (`algocity.sqlite`, con
 * códigos personales) se deja intacto y ya no se usa.
 */
export function abrirAlmacen(dir: string, opciones: { forzarJson?: boolean } = {}): Almacen {
  mkdirSync(dir, { recursive: true });
  if (!opciones.forzarJson) {
    try {
      // createRequire evita que el empaquetador intente resolver un módulo que puede no existir.
      const req = createRequire(import.meta.url);
      const silenciar = process.emitWarning;
      process.emitWarning = (() => undefined) as typeof process.emitWarning; // "SQLite is an experimental feature"
      let mod: { DatabaseSync: new (f: string) => SqliteDb };
      try {
        mod = req('node:sqlite') as typeof mod;
      } finally {
        process.emitWarning = silenciar;
      }
      return new AlmacenSqlite(join(dir, 'algocity-cuentas.sqlite'), mod.DatabaseSync);
    } catch {
      /* Node sin node:sqlite: se usa el respaldo JSON */
    }
  }
  return new AlmacenJson(join(dir, 'algocity-cuentas.json'));
}

// ------------------------------------------------------------------ validación

/** Nombre de usuario: 3 a 20 caracteres, minúsculas, números, punto, guion o guion bajo. */
export const USUARIO_VALIDO = /^[a-z0-9._-]{3,20}$/;
export const normalizarUsuario = (u: unknown) => String(u ?? '').trim().toLowerCase();

/** Contraseña: al menos 8 caracteres, con al menos una letra y un número (máximo 128). */
export function problemaClave(clave: unknown): string | null {
  if (typeof clave !== 'string' || clave.length < 8) return 'La contraseña debe tener al menos 8 caracteres.';
  if (clave.length > 128) return 'La contraseña es demasiado larga (máximo 128 caracteres).';
  if (!/[A-Za-zÁÉÍÓÚÑáéíóúñ]/.test(clave) || !/\d/.test(clave)) return 'La contraseña debe tener al menos una letra y un número.';
  return null;
}

/** Revisión mínima del perfil que llega del cliente (nunca se confía a ciegas). */
export function perfilValido(p: unknown): p is Profile {
  const x = p as Partial<Profile>;
  return !!x && typeof x === 'object' && x.version === 1 && typeof x.id === 'string' && /^u-[\w-]{3,60}$/.test(x.id)
    && typeof x.nombre === 'string' && x.nombre.length <= 40 && (x.rol === 'estudiante' || x.rol === 'docente')
    && Array.isArray(x.sesiones) && x.sesiones.length <= 2000 && typeof x.prefs === 'object' && typeof x.progreso === 'object';
}
