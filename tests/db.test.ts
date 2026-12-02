import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import { abrirAlmacen, perfilValido, problemaClave, USUARIO_VALIDO, type Almacen } from '../server/db';
import { cifrarClave, comprobarClave, Freno } from '../server/claves';
import { rutasCuentas } from '../server/cuentas';
import { newProfile, recordSession, type SessionSummary } from '../shared/profile';

const sesion = (id: string): SessionSummary => ({
  id, fecha: '2026-12-01T10:00:00Z', algoritmo: 'heap', ejercicio: 'e20', titulo: 'Torres por apilar', pasos: 12, errores: 1, pistas: 0,
  retrocesos: 0, duracionSeg: 80, completado: true, examen: false, nota: null, animoInicio: 'normal', animoFin: null, erroresPorTipo: { 'hundir-heap': 1 },
});

const dirs: string[] = [];
const abiertos: Almacen[] = [];
const nuevoDir = () => {
  const d = mkdtempSync(join(tmpdir(), 'algocity-db-'));
  dirs.push(d);
  return d;
};
const abrir = (dir: string, json: boolean) => {
  const a = abrirAlmacen(dir, { forzarJson: json });
  abiertos.push(a);
  return a;
};
afterEach(() => {
  for (const a of abiertos.splice(0)) a.cerrar();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

for (const json of [false, true]) {
  describe(`base de datos de cuentas (${json ? 'respaldo JSON' : 'SQLite'})`, () => {
    it('guarda la cuenta, el perfil y sus sesiones, y los recupera después de reabrir', () => {
      const dir = nuevoDir();
      const db = abrir(dir, json);
      if (!json) expect(db.motor).toBe('sqlite');
      let p = newProfile('Ana');
      p = recordSession(p, sesion('s1')).profile;
      const u = db.crearCuenta('ana.quispe', 'hash-de-prueba', p);
      expect(u?.usuario).toBe('ana.quispe');
      expect(u).not.toHaveProperty('clave'); // el hash nunca sale con el usuario
      expect(db.crearCuenta('ana.quispe', 'otro', newProfile('Otra'))).toBeNull(); // usuario repetido
      p = recordSession(p, sesion('s2')).profile;
      db.guardar(p);
      const token = db.crearAcceso(p.id);
      expect(db.estado()).toMatchObject({ usuarios: 1, sesiones: 2, accesos: 1 });
      db.cerrar();
      abiertos.pop();

      // "Reinicio del servidor": se vuelve a abrir el mismo archivo.
      const otra = abrir(dir, json);
      expect(otra.cuenta('ana.quispe')?.clave).toBe('hash-de-prueba');
      expect(otra.perfil(p.id)?.sesiones.map((s) => s.id)).toEqual(['s1', 's2']);
      expect(otra.idPorToken(token)).toBe(p.id);
      expect(otra.idPorToken('token-inventado')).toBeNull();

      otra.borrarAcceso(token);
      expect(otra.idPorToken(token)).toBeNull();
      const t2 = otra.crearAcceso(p.id);
      otra.cambiarClave(p.id, 'hash-nuevo'); // cierra las sesiones abiertas
      expect(otra.idPorToken(t2)).toBeNull();
      expect(otra.cuenta('ana.quispe')?.clave).toBe('hash-nuevo');

      otra.borrar(p.id);
      expect(otra.cuenta('ana.quispe')).toBeNull();
      expect(otra.estado()).toMatchObject({ usuarios: 0, sesiones: 0, accesos: 0 });
    });
  });
}

describe('contraseñas y validación', () => {
  it('cifra con scrypt y sal: nunca guarda la contraseña ni repite el hash', async () => {
    const a = await cifrarClave('ciudad2026');
    const b = await cifrarClave('ciudad2026');
    expect(a).toMatch(/^scrypt\$16384\$8\$1\$/);
    expect(a).not.toContain('ciudad2026');
    expect(a).not.toBe(b);
    expect(await comprobarClave('ciudad2026', a)).toBe(true);
    expect(await comprobarClave('Ciudad2026', a)).toBe(false);
  });
  it('reglas de usuario, contraseña y perfil', () => {
    expect(USUARIO_VALIDO.test('ana.quispe')).toBe(true);
    expect(USUARIO_VALIDO.test('Ana Quispe')).toBe(false);
    expect(USUARIO_VALIDO.test('ab')).toBe(false);
    expect(problemaClave('corta1')).toMatch(/8 caracteres/);
    expect(problemaClave('solotexto')).toMatch(/letra y un número/);
    expect(problemaClave('ciudad2026')).toBeNull();
    expect(perfilValido(newProfile('Luis'))).toBe(true);
    expect(perfilValido({ ...newProfile('Luis'), id: '../../etc' })).toBe(false);
    expect(perfilValido({ nombre: 'x' })).toBe(false);
  });
  it('el freno bloquea tras 5 fallos y crece el tiempo de espera', () => {
    const f = new Freno(5, 60_000);
    const k = ['u:ana'];
    for (let i = 0; i < 4; i++) f.fallo(k, 0);
    expect(f.espera(k, 0)).toBe(0);
    f.fallo(k, 0);
    expect(f.espera(k, 0)).toBe(60_000);
    f.fallo(k, 0);
    expect(f.espera(k, 0)).toBe(120_000);
    f.exito(k);
    expect(f.espera(k, 0)).toBe(0);
  });
});

describe('API de cuentas (registro, inicio y cierre de sesión)', () => {
  let srv: Server;
  let base = '';
  let db: Almacen;
  const dir = mkdtempSync(join(tmpdir(), 'algocity-api-'));
  beforeAll(async () => {
    db = abrirAlmacen(dir);
    const app = express();
    app.use(rutasCuentas(db));
    await new Promise<void>((ok) => { srv = app.listen(0, ok); });
    base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
  });
  afterAll(() => {
    srv.close();
    db.cerrar();
    rmSync(dir, { recursive: true, force: true });
  });
  const pedir = async (ruta: string, metodo: string, cuerpo?: unknown, token?: string) => {
    const r = await fetch(base + ruta, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    });
    return { status: r.status, body: r.status === 204 ? {} : ((await r.json()) as Record<string, unknown>) };
  };

  it('crea la cuenta, guarda el perfil y vuelve a entrar con usuario y contraseña', async () => {
    const perfil = newProfile('Ana');
    const r = await pedir('/api/cuentas', 'POST', { usuario: 'Ana.Quispe', clave: 'ciudad2026', perfil });
    expect(r.status).toBe(201);
    expect(r.body.usuario).toBe('ana.quispe'); // se normaliza a minúsculas
    const token = r.body.token as string;

    expect((await pedir('/api/cuentas', 'POST', { usuario: 'ana.quispe', clave: 'ciudad2026', perfil: newProfile('B') })).status).toBe(409);
    expect((await pedir('/api/cuentas', 'POST', { usuario: 'otra', clave: 'corta', perfil: newProfile('B') })).body.campo).toBe('clave');

    const conSesion = recordSession(perfil, sesion('s1')).profile;
    expect((await pedir('/api/perfil', 'PUT', { perfil: conSesion }, token)).status).toBe(200);
    expect((await pedir('/api/perfil', 'PUT', { perfil: conSesion })).status).toBe(401); // sin sesión no se escribe
    expect((await pedir('/api/perfil', 'PUT', { perfil: { ...conSesion, id: 'u-ajeno-123' } }, token)).status).toBe(400); // ni el perfil de otro

    expect((await pedir('/api/sesion', 'DELETE', undefined, token)).status).toBe(204);
    expect((await pedir('/api/perfil', 'GET', undefined, token)).status).toBe(401); // el token ya no sirve

    const mal = await pedir('/api/sesion', 'POST', { usuario: 'ana.quispe', clave: 'equivocada1' });
    expect(mal.status).toBe(401);
    expect(mal.body.error).toBe('Usuario o contraseña incorrectos.');
    expect((await pedir('/api/sesion', 'POST', { usuario: 'nadie', clave: 'ciudad2026' })).body.error).toBe('Usuario o contraseña incorrectos.');

    const ok = await pedir('/api/sesion', 'POST', { usuario: 'ana.quispe', clave: 'ciudad2026' });
    expect(ok.status).toBe(200);
    const p = ok.body.perfil as { nombre: string; usuario: string; sesiones: { id: string }[] };
    expect(p.nombre).toBe('Ana');
    expect(p.usuario).toBe('ana.quispe');
    expect(p.sesiones.map((s) => s.id)).toEqual(['s1']);
    expect(JSON.stringify(ok.body)).not.toContain('scrypt'); // el hash nunca viaja al cliente

    // Cambiar la contraseña: pide la actual, entrega un token nuevo y la anterior deja de servir.
    const t2 = ok.body.token as string;
    expect((await pedir('/api/cuenta/clave', 'PUT', { actual: 'mala12345', nueva: 'nueva2027' }, t2)).status).toBe(403);
    const cc = await pedir('/api/cuenta/clave', 'PUT', { actual: 'ciudad2026', nueva: 'nueva2027' }, t2);
    expect(cc.status).toBe(200);
    expect((await pedir('/api/perfil', 'GET', undefined, t2)).status).toBe(401);
    expect((await pedir('/api/perfil', 'GET', undefined, cc.body.token as string)).status).toBe(200);
    expect((await pedir('/api/sesion', 'POST', { usuario: 'ana.quispe', clave: 'nueva2027' })).status).toBe(200);
  });

  it('bloquea tras 5 contraseñas equivocadas seguidas', async () => {
    await pedir('/api/cuentas', 'POST', { usuario: 'luis', clave: 'ciudad2026', perfil: newProfile('Luis') });
    for (let i = 0; i < 5; i++) expect((await pedir('/api/sesion', 'POST', { usuario: 'luis', clave: `mala${i}xyz` })).status).toBe(401);
    const r = await pedir('/api/sesion', 'POST', { usuario: 'luis', clave: 'ciudad2026' });
    expect(r.status).toBe(429);
  });
});
