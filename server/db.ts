import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import type { Profile, SessionSummary } from '../shared/profile';

/**
 * Base de datos de AlgoCity (entrega final, observación "verificar que los datos se guarden").
 *
 * Usa SQLite integrado en Node (`node:sqlite`, Node 22.5+), sin dependencias nativas. Si
 * la versión de Node no lo trae, guarda lo mismo en un archivo JSON con escritura atómica.
 * En ambos casos los datos sobreviven a reinicios del servidor y se pueden revisar con
 * GET /api/db/estado.
 */
export interface Usuario {
  id: string;
  codigo: string;
  nombre: string;
  rol: string;
  creado: string;
  actualizado: string;
}

export interface EstadoDb {
  motor: 'sqlite' | 'json';
  archivo: string;
  usuarios: number;
  sesiones: number;
  ultimaEscritura: string | null;
}

export interface Almacen {
  readonly motor: 'sqlite' | 'json';
  usuario(id: string): Usuario | null;
  porCodigo(codigo: string): { usuario: Usuario; perfil: Profile } | null;
  /** Inserta o actualiza el perfil y sus sesiones. Devuelve el usuario guardado. */
  guardar(perfil: Profile, codigo: string): Usuario;
  codigoLibre(codigo: string): boolean;
  /** Borra el usuario, su perfil y sus sesiones (derecho a borrar mis datos). */
  borrar(id: string): void;
  estado(): EstadoDb;
  cerrar(): void;
}

const ahora = () => new Date().toISOString();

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
        codigo TEXT NOT NULL UNIQUE,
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
    `);
  }

  usuario(id: string): Usuario | null {
    return (this.db.prepare('SELECT * FROM usuarios WHERE id = ?').get(id) as Usuario | undefined) ?? null;
  }

  porCodigo(codigo: string) {
    const u = this.db.prepare('SELECT * FROM usuarios WHERE codigo = ?').get(codigo) as Usuario | undefined;
    if (!u) return null;
    const p = this.db.prepare('SELECT datos FROM perfiles WHERE usuario_id = ?').get(u.id) as { datos: string } | undefined;
    return p ? { usuario: { ...u }, perfil: JSON.parse(p.datos) as Profile } : null;
  }

  codigoLibre(codigo: string) {
    return !this.db.prepare('SELECT 1 FROM usuarios WHERE codigo = ?').get(codigo);
  }

  guardar(perfil: Profile, codigo: string): Usuario {
    const t = ahora();
    const previo = this.usuario(perfil.id);
    this.db.exec('BEGIN');
    try {
      if (previo) this.db.prepare('UPDATE usuarios SET nombre = ?, rol = ?, actualizado = ? WHERE id = ?').run(perfil.nombre, perfil.rol, t, perfil.id);
      else this.db.prepare('INSERT INTO usuarios (id, codigo, nombre, rol, creado, actualizado) VALUES (?, ?, ?, ?, ?, ?)').run(perfil.id, codigo, perfil.nombre, perfil.rol, t, t);
      this.db.prepare('INSERT INTO perfiles (usuario_id, datos) VALUES (?, ?) ON CONFLICT(usuario_id) DO UPDATE SET datos = excluded.datos').run(perfil.id, JSON.stringify({ ...perfil, codigo: previo?.codigo ?? codigo }));
      const ins = this.db.prepare(`INSERT INTO sesiones (id, usuario_id, fecha, algoritmo, ejercicio, titulo, pasos, errores, pistas, duracion_seg, completado, examen, nota)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(usuario_id, id) DO NOTHING`);
      for (const s of perfil.sesiones as SessionSummary[]) {
        ins.run(s.id, perfil.id, s.fecha, s.algoritmo, s.ejercicio, s.titulo, s.pasos, s.errores, s.pistas, Math.round(s.duracionSeg), s.completado ? 1 : 0, s.examen ? 1 : 0, s.nota);
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    this.ultima = t;
    return this.usuario(perfil.id)!;
  }

  borrar(id: string) {
    this.db.prepare('DELETE FROM usuarios WHERE id = ?').run(id); // perfiles y sesiones caen en cascada
    this.ultima = ahora();
  }

  estado(): EstadoDb {
    const n = (sql: string) => (this.db.prepare(sql).get() as { n: number }).n;
    return { motor: 'sqlite', archivo: this.archivo, usuarios: n('SELECT COUNT(*) AS n FROM usuarios'), sesiones: n('SELECT COUNT(*) AS n FROM sesiones'), ultimaEscritura: this.ultima };
  }

  cerrar() {
    this.db.close();
  }
}

// ------------------------------------------------------------------ JSON (respaldo)

interface DatosJson {
  usuarios: Record<string, Usuario>;
  perfiles: Record<string, Profile>;
}

class AlmacenJson implements Almacen {
  readonly motor = 'json' as const;
  private datos: DatosJson = { usuarios: {}, perfiles: {} };
  private ultima: string | null = null;

  constructor(private archivo: string) {
    if (existsSync(archivo)) this.datos = JSON.parse(readFileSync(archivo, 'utf8')) as DatosJson;
  }

  private escribir() {
    const tmp = `${this.archivo}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.datos));
    renameSync(tmp, this.archivo); // escritura atómica: nunca queda un archivo a medias
  }

  usuario(id: string) {
    return this.datos.usuarios[id] ?? null;
  }

  porCodigo(codigo: string) {
    const u = Object.values(this.datos.usuarios).find((x) => x.codigo === codigo);
    return u && this.datos.perfiles[u.id] ? { usuario: u, perfil: this.datos.perfiles[u.id] } : null;
  }

  codigoLibre(codigo: string) {
    return !Object.values(this.datos.usuarios).some((x) => x.codigo === codigo);
  }

  guardar(perfil: Profile, codigo: string) {
    const t = ahora();
    const previo = this.datos.usuarios[perfil.id];
    const u: Usuario = previo
      ? { ...previo, nombre: perfil.nombre, rol: perfil.rol, actualizado: t }
      : { id: perfil.id, codigo, nombre: perfil.nombre, rol: perfil.rol, creado: t, actualizado: t };
    this.datos.usuarios[perfil.id] = u;
    this.datos.perfiles[perfil.id] = { ...perfil, codigo: u.codigo } as Profile;
    this.escribir();
    this.ultima = t;
    return u;
  }

  borrar(id: string) {
    delete this.datos.usuarios[id];
    delete this.datos.perfiles[id];
    this.escribir();
    this.ultima = ahora();
  }

  estado(): EstadoDb {
    const sesiones = Object.values(this.datos.perfiles).reduce((n, p) => n + p.sesiones.length, 0);
    return { motor: 'json', archivo: this.archivo, usuarios: Object.keys(this.datos.usuarios).length, sesiones, ultimaEscritura: this.ultima };
  }

  cerrar() {
    /* nada que cerrar */
  }
}

/** Abre la base de datos en `dir` (por defecto data/db). `forzarJson` sirve para las pruebas. */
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
      return new AlmacenSqlite(join(dir, 'algocity.sqlite'), mod.DatabaseSync);
    } catch {
      /* Node sin node:sqlite: se usa el respaldo JSON */
    }
  }
  const archivo = join(dir, 'algocity.json');
  mkdirSync(dirname(archivo), { recursive: true });
  return new AlmacenJson(archivo);
}

// ------------------------------------------------------------------ códigos personales

const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

/** Código para volver a entrar desde otro dispositivo: tres letras del nombre + cuatro cifras (ANA-4821). */
export function nuevoCodigo(nombre: string, libre: (c: string) => boolean, azar = Math.random): string {
  const base = nombre.normalize('NFD').replace(/[^A-Za-z]/g, '').toUpperCase().replace(/[IO]/g, (c) => (c === 'I' ? 'J' : 'Q'));
  const pref = (base + 'XYZ').slice(0, 3).split('').map((c) => (LETRAS.includes(c) ? c : 'X')).join('');
  for (let k = 0; k < 200; k++) {
    const c = `${pref}-${String(Math.floor(azar() * 9000) + 1000)}`;
    if (libre(c)) return c;
  }
  // Muy improbable: se cambia el prefijo.
  for (;;) {
    const c = `${Array.from({ length: 3 }, () => LETRAS[Math.floor(azar() * LETRAS.length)]).join('')}-${Math.floor(azar() * 9000) + 1000}`;
    if (libre(c)) return c;
  }
}

/** Revisión mínima del perfil que llega del cliente (nunca se confía a ciegas). */
export function perfilValido(p: unknown): p is Profile {
  const x = p as Partial<Profile>;
  return !!x && typeof x === 'object' && x.version === 1 && typeof x.id === 'string' && /^u-[\w-]{3,60}$/.test(x.id)
    && typeof x.nombre === 'string' && x.nombre.length <= 40 && (x.rol === 'estudiante' || x.rol === 'docente')
    && Array.isArray(x.sesiones) && x.sesiones.length <= 2000 && typeof x.prefs === 'object' && typeof x.progreso === 'object';
}
