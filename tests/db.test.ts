import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { abrirAlmacen, nuevoCodigo, perfilValido, type Almacen } from '../server/db';
import { newProfile, recordSession, type SessionSummary } from '../shared/profile';

const sesion = (id: string): SessionSummary => ({
  id, fecha: '2026-12-01T10:00:00Z', algoritmo: 'heap', ejercicio: 'e20', titulo: 'Torres por apilar', pasos: 12, errores: 1, pistas: 0,
  retrocesos: 0, duracionSeg: 80, completado: true, examen: false, nota: null, animoInicio: 'normal', animoFin: null, erroresPorTipo: { 'hundir-heap': 1 },
});

const dirs: string[] = [];
const abiertos: Almacen[] = [];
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
  describe(`base de datos de perfiles (${json ? 'respaldo JSON' : 'SQLite'})`, () => {
    it('guarda el perfil con sus sesiones y lo recupera por código después de reabrir', () => {
      const dir = mkdtempSync(join(tmpdir(), 'algocity-db-'));
      dirs.push(dir);
      const db = abrir(dir, json);
      if (!json) expect(db.motor).toBe('sqlite');
      let p = newProfile('Ana');
      p = recordSession(p, sesion('s1')).profile;
      const u = db.guardar(p, 'ANA-1234');
      expect(u.codigo).toBe('ANA-1234');
      p = recordSession(p, sesion('s2')).profile;
      db.guardar(p, 'IGNORADO-0000'); // un perfil existente conserva su código
      expect(db.estado()).toMatchObject({ usuarios: 1, sesiones: 2 });
      db.cerrar();
      abiertos.pop();

      // "Reinicio del servidor": se vuelve a abrir el mismo archivo.
      const otra = abrir(dir, json);
      const r = otra.porCodigo('ANA-1234');
      expect(r?.perfil.nombre).toBe('Ana');
      expect(r?.perfil.sesiones.map((s) => s.id)).toEqual(['s1', 's2']);
      expect(r?.perfil.codigo).toBe('ANA-1234');
      expect(otra.codigoLibre('ANA-1234')).toBe(false);

      otra.borrar(p.id);
      expect(otra.porCodigo('ANA-1234')).toBeNull();
      expect(otra.estado()).toMatchObject({ usuarios: 0, sesiones: 0 });
    });
  });
}

describe('códigos personales y validación', () => {
  it('el código usa tres letras del nombre y evita los ocupados', () => {
    const usados = new Set(['ANA-1000']);
    let k = 0;
    const azar = () => [0, 0, 0.5][k++] ?? 0.5;
    const c = nuevoCodigo('Ána', (x) => !usados.has(x), azar);
    expect(c).toMatch(/^ANA-\d{4}$/);
    expect(c).not.toBe('ANA-1000');
    expect(nuevoCodigo('Jo', () => true)).toMatch(/^JQX-\d{4}$/);
  });
  it('rechaza perfiles mal formados', () => {
    expect(perfilValido(newProfile('Luis'))).toBe(true);
    expect(perfilValido({ ...newProfile('Luis'), id: '../../etc' })).toBe(false);
    expect(perfilValido({ nombre: 'x' })).toBe(false);
  });
});
