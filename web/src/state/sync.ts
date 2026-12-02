import type { Profile } from '@shared/profile';

/**
 * Sincronización del perfil con la base de datos del servidor. El dispositivo sigue siendo
 * la copia de trabajo (la app funciona sin conexión); el servidor guarda una copia para no
 * perder el progreso al cerrar sesión o cambiar de equipo.
 */
export type EstadoSync =
  | { estado: 'local' } // perfil simulado: no se sube
  | { estado: 'pendiente' }
  | { estado: 'guardando' }
  | { estado: 'guardado'; cuando: string }
  | { estado: 'error'; mensaje: string };

const TIMEOUT = 6000;

async function pedir(url: string, init: RequestInit = {}): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

export async function subirPerfil(p: Profile): Promise<{ codigo: string; guardado: string }> {
  const r = await pedir(`/api/perfiles/${encodeURIComponent(p.id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...(p.codigo ? { 'x-codigo': p.codigo } : {}) },
    body: JSON.stringify({ perfil: p }),
  });
  const d = (await r.json().catch(() => ({}))) as { codigo?: string; guardado?: string; error?: string };
  if (!r.ok || !d.codigo) throw new Error(d.error ?? `El servidor respondió ${r.status}`);
  return { codigo: d.codigo, guardado: d.guardado ?? new Date().toISOString() };
}

export async function bajarPerfil(codigo: string): Promise<Profile> {
  let r: Response;
  try {
    r = await pedir(`/api/perfiles/codigo/${encodeURIComponent(codigo.trim().toUpperCase())}`);
  } catch {
    throw new Error('No hay conexión con el servidor. Inténtalo cuando vuelvas a estar en línea.');
  }
  const d = (await r.json().catch(() => ({}))) as { perfil?: Profile; codigo?: string; error?: string };
  if (!r.ok || !d.perfil) throw new Error(d.error ?? 'No se pudo recuperar el perfil.');
  return { ...d.perfil, codigo: d.codigo ?? d.perfil.codigo };
}

export async function borrarPerfil(p: Profile): Promise<void> {
  if (!p.codigo || p.simulado) return;
  const r = await pedir(`/api/perfiles/${encodeURIComponent(p.id)}`, { method: 'DELETE', headers: { 'x-codigo': p.codigo } });
  if (!r.ok && r.status !== 204) throw new Error(`El servidor respondió ${r.status}`);
}

/** Contenido que importa para decidir si hay que volver a subir (sin el código). */
export const huella = (p: Profile) => JSON.stringify({ ...p, codigo: undefined });
