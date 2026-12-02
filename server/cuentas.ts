import express, { type Request, type Response } from 'express';
import type { Profile } from '../shared/profile';
import { type Almacen, normalizarUsuario, perfilValido, problemaClave, USUARIO_VALIDO } from './db';
import { CLAVE_FICTICIA, cifrarClave, comprobarClave, Freno } from './claves';

/**
 * Cuentas de AlgoCity: crear cuenta, iniciar y cerrar sesión con usuario y contraseña, y
 * guardar el perfil. La sesión iniciada es un token aleatorio que el cliente envía en
 * `Authorization: Bearer …`; el servidor solo guarda su hash.
 *
 *   POST   /api/cuentas         { usuario, clave, perfil }  → crea la cuenta y abre sesión
 *   POST   /api/sesion          { usuario, clave }          → inicia sesión
 *   DELETE /api/sesion                                      → cierra sesión (borra el token)
 *   GET    /api/perfil                                      → perfil de la sesión
 *   PUT    /api/perfil          { perfil }                  → guarda el perfil
 *   DELETE /api/perfil                                      → borra la cuenta y todos sus datos
 *   PUT    /api/cuenta/clave    { actual, nueva }           → cambia la contraseña
 */
export function rutasCuentas(almacen: Almacen) {
  const r = express.Router();
  const json = express.json({ limit: '1mb' });
  // 5 fallos seguidos por usuario; por IP se permiten más (en un aula muchos comparten la misma IP).
  const frenoUsuario = new Freno(5);
  const frenoIp = new Freno(20);

  const token = (req: Request) => /^Bearer (.+)$/.exec(req.header('authorization') ?? '')?.[1] ?? '';
  /** Id de la cuenta con sesión iniciada; si no hay, responde 401 y devuelve null. */
  const autenticado = (req: Request, res: Response): string | null => {
    const id = token(req) ? almacen.idPorToken(token(req)) : null;
    if (!id) res.status(401).json({ error: 'Tu sesión venció o se cerró. Vuelve a iniciar sesión.' });
    return id;
  };
  const conUsuario = (p: Profile, usuario: string): Profile => ({ ...p, usuario, simulado: undefined });

  r.post('/api/cuentas', json, async (req, res) => {
    const usuario = normalizarUsuario(req.body?.usuario);
    const clave = req.body?.clave;
    const perfil = req.body?.perfil;
    if (!USUARIO_VALIDO.test(usuario)) return res.status(400).json({ error: 'El usuario debe tener de 3 a 20 caracteres: letras minúsculas, números, punto, guion o guion bajo.', campo: 'usuario' });
    const malaClave = problemaClave(clave);
    if (malaClave) return res.status(400).json({ error: malaClave, campo: 'clave' });
    if (!perfilValido(perfil)) return res.status(400).json({ error: 'Perfil no válido.' });
    if (almacen.cuenta(usuario)) return res.status(409).json({ error: `El usuario “${usuario}” ya existe. Elige otro o inicia sesión.`, campo: 'usuario' });
    if (almacen.usuarioPorId(perfil.id)) return res.status(409).json({ error: 'Este perfil ya tiene una cuenta. Inicia sesión.' });
    const p = conUsuario(perfil, usuario);
    const u = almacen.crearCuenta(usuario, await cifrarClave(clave), p);
    if (!u) return res.status(409).json({ error: `El usuario “${usuario}” ya existe.`, campo: 'usuario' });
    res.status(201).json({ token: almacen.crearAcceso(u.id), usuario: u.usuario, perfil: p, guardado: u.actualizado });
  });

  r.post('/api/sesion', json, async (req, res) => {
    const usuario = normalizarUsuario(req.body?.usuario);
    const clave = String(req.body?.clave ?? '');
    const ku = [`u:${usuario}`];
    const ki = [`ip:${req.ip}`];
    const espera = Math.max(frenoUsuario.espera(ku), frenoIp.espera(ki));
    if (espera) return res.status(429).json({ error: `Demasiados intentos fallidos. Espera ${Math.ceil(espera / 60000)} min y vuelve a intentarlo.` });
    const c = almacen.cuenta(usuario);
    // Si el usuario no existe se comprueba igual una clave ficticia: tarda lo mismo y no revela qué usuarios existen.
    const ok = await comprobarClave(clave, c?.clave ?? CLAVE_FICTICIA);
    if (!c || !ok) {
      frenoUsuario.fallo(ku);
      frenoIp.fallo(ki);
      return res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
    }
    frenoUsuario.exito(ku);
    frenoIp.exito(ki);
    const perfil = almacen.perfil(c.id);
    if (!perfil) return res.status(500).json({ error: 'La cuenta no tiene perfil guardado.' });
    res.json({ token: almacen.crearAcceso(c.id), usuario: c.usuario, perfil: conUsuario(perfil, c.usuario), guardado: c.actualizado });
  });

  r.delete('/api/sesion', (req, res) => {
    if (token(req)) almacen.borrarAcceso(token(req));
    res.status(204).end();
  });

  r.get('/api/perfil', (req, res) => {
    const id = autenticado(req, res);
    if (!id) return;
    const u = almacen.usuarioPorId(id)!;
    res.json({ usuario: u.usuario, perfil: conUsuario(almacen.perfil(id)!, u.usuario), guardado: u.actualizado });
  });

  r.put('/api/perfil', json, (req, res) => {
    const id = autenticado(req, res);
    if (!id) return;
    const perfil = req.body?.perfil;
    if (!perfilValido(perfil) || perfil.id !== id) return res.status(400).json({ error: 'Perfil no válido.' });
    try {
      const u = almacen.usuarioPorId(id)!;
      const guardado = almacen.guardar(conUsuario(perfil, u.usuario));
      res.json({ usuario: guardado.usuario, guardado: guardado.actualizado });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  r.delete('/api/perfil', (req, res) => {
    const id = autenticado(req, res);
    if (!id) return;
    almacen.borrar(id);
    res.status(204).end();
  });

  r.put('/api/cuenta/clave', json, async (req, res) => {
    const id = autenticado(req, res);
    if (!id) return;
    const u = almacen.usuarioPorId(id)!;
    const c = almacen.cuenta(u.usuario)!;
    if (!(await comprobarClave(String(req.body?.actual ?? ''), c.clave))) return res.status(403).json({ error: 'La contraseña actual no es correcta.', campo: 'actual' });
    const mala = problemaClave(req.body?.nueva);
    if (mala) return res.status(400).json({ error: mala, campo: 'nueva' });
    almacen.cambiarClave(id, await cifrarClave(req.body.nueva));
    // Cambiar la contraseña cierra las demás sesiones; esta recibe un token nuevo.
    res.json({ token: almacen.crearAcceso(id) });
  });

  r.get('/api/db/estado', (_req, res) => res.json(almacen.estado()));
  return r;
}
