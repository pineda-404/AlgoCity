import type { Profile } from '@shared/profile';

/**
 * Cuenta y sincronización del perfil con la base de datos del servidor. El dispositivo sigue
 * siendo la copia de trabajo (la app funciona sin conexión); el servidor guarda una copia para
 * no perder el progreso al cerrar sesión o cambiar de equipo.
 *
 * La sesión iniciada es un token que da el servidor al crear la cuenta o al iniciar sesión.
 * Se guarda aparte del perfil (no aparece en "Descargar mis datos").
 */
export type EstadoSync =
  | { estado: 'local' } // perfil simulado: no se sube
  | { estado: 'sin-cuenta' } // perfil solo en este dispositivo
  | { estado: 'pendiente' }
  | { estado: 'guardando' }
  | { estado: 'guardado'; cuando: string }
  | { estado: 'vencida' } // el servidor ya no reconoce la sesión
  | { estado: 'error'; mensaje: string };

const KEY_TOKEN = 'algocity.token.v1';
const TIMEOUT = 8000;

export function leerToken(): string | null {
  try {
    return localStorage.getItem(KEY_TOKEN);
  } catch {
    return null;
  }
}

export function guardarToken(t: string | null) {
  try {
    if (t) localStorage.setItem(KEY_TOKEN, t);
    else localStorage.removeItem(KEY_TOKEN);
  } catch {
    /* sin almacenamiento */
  }
}

/** Error del servidor con el campo del formulario al que se refiere (para marcarlo). */
export class ErrorCuenta extends Error {
  constructor(mensaje: string, readonly status: number, readonly campo?: string) {
    super(mensaje);
  }
}

async function pedir<T>(url: string, init: RequestInit & { token?: string | null } = {}): Promise<T> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT);
  let r: Response;
  try {
    r = await fetch(url, {
      ...init,
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}), ...init.headers },
    });
  } catch {
    throw new ErrorCuenta('No hay conexión con el servidor. Inténtalo cuando vuelvas a estar en línea.', 0);
  } finally {
    clearTimeout(t);
  }
  if (r.status === 204) return undefined as T;
  const d = (await r.json().catch(() => ({}))) as T & { error?: string; campo?: string };
  if (!r.ok) throw new ErrorCuenta(d.error ?? `El servidor respondió ${r.status}`, r.status, d.campo);
  return d;
}

interface Acceso {
  token: string;
  usuario: string;
  perfil: Profile;
  guardado: string;
}

/** Crea la cuenta con el perfil dado (uno nuevo o el que ya se usaba en este dispositivo). */
export const crearCuenta = (usuario: string, clave: string, perfil: Profile) =>
  pedir<Acceso>('/api/cuentas', { method: 'POST', body: JSON.stringify({ usuario, clave, perfil }) });

export const iniciarSesion = (usuario: string, clave: string) =>
  pedir<Acceso>('/api/sesion', { method: 'POST', body: JSON.stringify({ usuario, clave }) });

/** Avisa al servidor que se cierra la sesión (invalida el token). Si falla, no importa: el token se borra igual. */
export const cerrarSesionServidor = (token: string) => pedir<void>('/api/sesion', { method: 'DELETE', token }).catch(() => undefined);

export const subirPerfil = (p: Profile, token: string) =>
  pedir<{ usuario: string; guardado: string }>('/api/perfil', { method: 'PUT', token, body: JSON.stringify({ perfil: p }) });

export const borrarCuenta = (token: string) => pedir<void>('/api/perfil', { method: 'DELETE', token });

export const cambiarClave = (token: string, actual: string, nueva: string) =>
  pedir<{ token: string }>('/api/cuenta/clave', { method: 'PUT', token, body: JSON.stringify({ actual, nueva }) });

/** Mismas reglas que el servidor (server/db.ts), para avisar antes de enviar. */
export const USUARIO_VALIDO = /^[a-z0-9._-]{3,20}$/;
export function problemaClave(clave: string): string | null {
  if (clave.length < 8) return 'La contraseña debe tener al menos 8 caracteres.';
  if (clave.length > 128) return 'La contraseña es demasiado larga (máximo 128 caracteres).';
  if (!/[A-Za-zÁÉÍÓÚÑáéíóúñ]/.test(clave) || !/\d/.test(clave)) return 'La contraseña debe tener al menos una letra y un número.';
  return null;
}

/** Contenido que importa para decidir si hay que volver a subir. */
export const huella = (p: Profile) => JSON.stringify(p);
